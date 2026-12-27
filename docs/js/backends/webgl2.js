// Backend: glslViewer WASM on WebGL2. One sandboxed iframe (runner/webgl2.html) per run, so every example
// starts from a clean GL context and a crash/context loss cannot affect the next one.
//
// Backend contract (keep this when adding e.g. a WebGPU/WGSL backend):
//   id, label, languages[]                       -> what the UI shows and which examples (ex.language) it can run
//   run(job, opts)  -> Promise<Result>           -> job = { example, frag, vert, assets, ... }; never rejects
//   mount(parent, job, opts) -> { frame, result, send(cmd), dispose() }  -> interactive viewer; opts.onLog(stream, text) gets the
//                                  engine console output ('out' | 'err' | 'in')
//   Result = { ok, problems[], errors, warnings, diagnostics[], image(dataURL), stats, timings, env }
import { assetList } from '../examples.js';

const DEFAULT_VERT = `#ifdef GL_ES
precision mediump float;
#endif
attribute vec4 a_position;
varying vec4 v_position;
varying vec2 v_texcoord;
void main() {
    v_position = a_position;
    v_texcoord = a_position.xy * 0.5 + 0.5;
    gl_Position = a_position;
}
`;

function makeFrame(parent, { width, height, visible, fixedDpr }) {
    const frame = document.createElement('iframe');
    frame.src = 'runner/webgl2.html' + (fixedDpr ? '#dpr=1' : '');
    frame.width = width; frame.height = height;
    frame.setAttribute('allow', 'fullscreen');
    frame.style.cssText = visible ? 'border:0;width:100%;height:100%;display:block'
                                  : `border:0;position:fixed;left:-${width + 10}px;top:0;width:${width}px;height:${height}px`;
    parent.appendChild(frame);
    const ready = new Promise((resolve) => {
        const on = (ev) => { if (ev.source === frame.contentWindow && ev.data && ev.data.type === 'ready') { window.removeEventListener('message', on); resolve(ev.data.env); } };
        window.addEventListener('message', on);
    });
    return { frame, ready };
}

let nextId = 1;
function request(frame, req, timeoutMs) {
    const id = nextId++;
    return new Promise((resolve) => {
        const timer = setTimeout(() => { window.removeEventListener('message', on); resolve({ ok: false, problems: ['timeout after ' + timeoutMs + 'ms'], stage: 'timeout' }); }, timeoutMs);
        const on = (ev) => {
            if (ev.source !== frame.contentWindow || !ev.data || ev.data.type !== 'result' || ev.data.id !== id) return;
            clearTimeout(timer); window.removeEventListener('message', on); resolve(ev.data.result);
        };
        window.addEventListener('message', on);
        frame.contentWindow.postMessage({ type: 'run', id, request: req }, '*');
    });
}

function buildRequest(job, opts) {
    const ex = job.example;
    return {
        frag: job.frag,
        vert: job.vert || null,
        defaultVert: DEFAULT_VERT,
        hasModel: ex.models.length > 0,
        assets: (job.assets || assetList(ex)).map((a) => ({ ...a, url: new URL(a.url, document.baseURI).href })),
        commands: ex.commands,
        width: opts.width || ex.size.width, height: opts.height || ex.size.height,
        settleFrames: opts.settleFrames ?? 30,
        capture: opts.capture !== false,
        thumb: opts.thumb || 256,
    };
}

export const webgl2 = {
    id: 'webgl2',
    label: 'WebGL 2 (glslViewer WASM)',
    languages: ['glsl'],
    available: () => !!document.createElement('canvas').getContext('webgl2'),

    async run(job, opts = {}) {
        const size = opts.thumb || 256;
        const holder = opts.holder || document.body;
        const { frame, ready } = makeFrame(holder, { width: size, height: size, visible: !!opts.visible, fixedDpr: true });
        try {
            const env = await Promise.race([ready, new Promise((r) => setTimeout(() => r(null), opts.loadTimeout || 60000))]);
            if (!env) return { ok: false, problems: ['runner did not start (wasm failed to load)'], stage: 'load' };
            const req = buildRequest(job, { ...opts, width: size, height: size });
            return await request(frame, req, opts.timeout || 60000);
        } finally {
            frame.contentWindow.postMessage({ type: 'dispose' }, '*');
            await new Promise((r) => setTimeout(r, 20));
            frame.remove();
        }
    },

    // Interactive viewer: keeps the iframe so mouse/keyboard work. Resolves with the first result.
    async mount(parent, job, opts = {}) {
        const { frame, ready } = makeFrame(parent, { width: 512, height: 512, visible: true });
        await ready;
        const req = buildRequest(job, { ...opts, width: opts.width || 512, height: opts.height || 512 });
        req.capture = false;
        req.settleFrames = 5;
        req.live = true;
        if (opts.onLog) {
            window.addEventListener('message', (ev) => {
                if (ev.source === frame.contentWindow && ev.data && ev.data.type === 'log') opts.onLog(ev.data.stream, ev.data.text);
            });
        }
        const result = await request(frame, req, opts.timeout || 60000);
        // glslViewer console input: any command line (e.g. "camera_position,1,2,3"); its output arrives through onLog
        const send = (text) => frame.contentWindow.postMessage({ type: 'command', text }, '*');
        return { frame, result, send, dispose: () => { frame.contentWindow.postMessage({ type: 'dispose' }, '*'); setTimeout(() => frame.remove(), 50); } };
    },
};
