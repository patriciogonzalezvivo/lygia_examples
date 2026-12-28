// WebGL2 runner: lives inside runner/webgl2.html, drives the glslViewer WASM module.
// Protocol (postMessage with the parent):
//   child  -> parent: { type: 'ready', env }
//   parent -> child : { type: 'run', id, request }
//   child  -> parent: { type: 'result', id, result }      (request/result shapes documented in js/backends/webgl2.js)
(function () {
    // Tests render at a fixed 1:1 pixel ratio so results do not depend on the screen; the interactive viewer keeps the real one.
    if (/[#&]dpr=1\b/.test(location.hash)) Object.defineProperty(window, 'devicePixelRatio', { get: () => 1 });
    const canvas = document.getElementById('canvas');
    const stdout = [];
    const stderr = [];
    // Everything glslViewer prints, forwarded to the parent when it asks for a live console (interactive viewer).
    const history = [];
    let live = false;
    const emit = (stream, text) => {
        history.push({ stream, text });
        if (history.length > 2000) history.shift();
        if (live) parent.postMessage({ type: 'log', stream, text }, '*');
    };
    let moduleReady = null;

    // We create the context ourselves so we can read pixels back at any time and report the GL version/driver.
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    const env = gl ? {
        webgl: 2,
        version: gl.getParameter(gl.VERSION),
        glsl: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
        vendor: gl.getParameter(gl.VENDOR),
        renderer: (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })(),
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    } : { webgl: 0 };

    const ready = new Promise((resolve) => {
        window.Module = {
            canvas,
            preinitializedWebGLContext: gl,
            print: (t) => { stdout.push(t); emit('out', t); },
            printErr: (t) => { stderr.push(t); emit('err', t); },
            postRun: [() => resolve()],
            onRuntimeInitialized: () => setTimeout(resolve, 0),
        };
    });
    moduleReady = ready;

    const call = (fn, ret, types, args) => Module.ccall(fn, ret, types, args);
    const command = (c) => call('command', null, ['string'], [c]);
    const query = (c) => call('query', 'string', ['string'], [c]);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const frames = (n) => new Promise((resolve) => {
        const step = () => (--n <= 0 ? resolve() : requestAnimationFrame(step));
        requestAnimationFrame(step);
    });
    const ext = (name) => name.split('.').pop().toLowerCase();
    const base = (name) => name.split('/').pop();

    async function fetchBytes(url) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status + ' ' + url);
        return new Uint8Array(await res.arrayBuffer());
    }

    // glslViewer's own report (query 'errors,all') plus the raw WebGL driver log, which is where
    // things like unsupported `#version` directives show up.
    function parseErrors(text, log) {
        const out = { errors: 0, warnings: 0, diagnostics: [], raw: text };
        const m = /\/\/\s*(\d+)\s+error\(s\),\s*(\d+)\s+warning\(s\)/.exec(text);
        if (m) { out.errors = +m[1]; out.warnings = +m[2]; }
        for (const line of text.split('\n')) {
            const d = /^(.*?:\d+:\s*)?(error|warning):\s*(.*)$/.exec(line.trim());
            if (d) out.diagnostics.push({ severity: d[2], where: (d[1] || '').replace(/:\s*$/, ''), message: d[3] });
        }
        if (!out.diagnostics.length) {
            let stage = '';
            for (const line of log) {
                const s = /Found error while compiling (\w+) shader/.exec(line);
                if (s) { stage = s[1]; continue; }
                const e = /^(ERROR|WARNING):\s*(\d+):(\d+):\s*(.*)$/.exec(line.trim());
                if (e) out.diagnostics.push({ severity: e[1].toLowerCase(), stage, where: stage + ':' + e[3], line: +e[3], message: e[4] });
                else if (/Error linking|link.*fail/i.test(line)) out.diagnostics.push({ severity: 'error', stage: 'link', message: line.trim() });
            }
            out.errors = out.diagnostics.filter((d) => d.severity === 'error').length;
            out.warnings = out.diagnostics.filter((d) => d.severity === 'warning').length;
        }
        return out;
    }

    // NUL-terminated copy of `text` in the wasm heap (leaked on purpose: a run lives in a throwaway iframe)
    function heapString(path, text) {
        const bytes = new TextEncoder().encode(text);
        const buf = new Uint8Array(bytes.length + 1);
        buf.set(bytes);
        Module.FS.writeFile(path, buf);
        const stream = Module.FS.open(path, 'r');
        return Module.FS.mmap(stream, buf.length, 0, 1, 2).ptr;
    }

    // glslViewer's WASM build compiles sources as GLSL ES 1.00, where derivatives (dFdx, dFdy, fwidth) don't exist in
    // a WebGL2 context. Single-pass shaders that need them are converted to GLSL ES 3.00 so they can run.
    // Scenes with models stay on 1.00: glslViewer's internal passes use its own 1.00 vertex shaders.
    const USES_DERIVATIVES = /\b(dFdx|dFdy|fwidth)\b/;
    const MULTI_PASS = /\b(DOUBLE_BUFFER|BUFFER|PYRAMID|FLOOD|SCENE_BUFFER)_\d/;
    function toEssl300(frag, vert) {
        const common = (s) => s.replace(/^[ \t]*#extension\s+GL_OES_standard_derivatives.*$/gm, '')
            .replace(/\btexture2D\b/g, 'texture').replace(/\btextureCube\b/g, 'texture').replace(/\btexture2DLod\b/g, 'textureLod');
        return {
            frag: '#version 300 es\nprecision highp float;\nprecision highp int;\nout vec4 fragColor;\n' +
                common(frag).replace(/\bvarying\b/g, 'in').replace(/\bgl_FragColor\b/g, 'fragColor'),
            vert: '#version 300 es\n' + common(vert).replace(/\battribute\b/g, 'in').replace(/\bvarying\b/g, 'out'),
        };
    }

    async function run(req) {
        const t0 = performance.now();
        const res = { ok: true, problems: [], stage: 'init', timings: {}, env };
        try {
            if (!gl) throw new Error('WebGL2 is not available in this browser');
            await moduleReady;
            res.stage = 'assets';

            // glslViewer sizes its viewport and mouse mapping from the canvas CSS size and devicePixelRatio, so the
            // canvas buffer must not be resized by hand: the iframe size is the render size.
            window.dispatchEvent(new Event('resize'));
            await frames(2);

            // assets, in command-line order: they become u_tex0, u_tex1... or models
            const write = async (a) => {
                const name = base(a.file);
                Module.FS.writeFile(name, await fetchBytes(a.url));
                return name;
            };
            for (const a of req.assets) {
                const name = await write(a);
                if (a.uniform) call('loadTexture', null, ['string', 'string'], [a.uniform, name]);
                else call('loadAsset', null, ['string', 'string'], [name, ext(name)]);
                if (a.kind === 'cubemap') command('cubemap,on');
            }
            await frames(10);
            res.timings.assets = Math.round(performance.now() - t0);

            res.stage = 'compile';
            let vert = req.vert;
            if (!vert) {
                vert = req.hasModel ? call('getDefaultSceneVert', 'string', [], []) : req.defaultVert;
            }
            const tc = performance.now();
            stderr.length = 0; stdout.length = 0;
            for (const c of req.commands) command(c);
            await frames(2);
            // ccall('string') copies arguments onto the small wasm stack, which overflows (memory access out of
            // bounds) with big resolved shaders. Instead the sources go through MEMFS and are mapped into the
            // heap, and setShaders receives raw pointers.
            // desktop-only `#version 110..150` lines (kept in the examples for native GL 2.1 drivers like the Pi's) can't be
            // used by WebGL, where glslViewer's WASM prefixes its own GLSL ES version
            let fragSrc = req.frag.replace(/^[ \t]*#version[ \t]+1\d0[ \t]*(core|compatibility)?[ \t]*$/m, '');
            if (!req.hasModel && !req.vert && USES_DERIVATIVES.test(fragSrc) && !MULTI_PASS.test(fragSrc) && !/^\s*#version/m.test(fragSrc)) {
                const up = toEssl300(fragSrc, vert);
                fragSrc = up.frag; vert = up.vert;
                res.upgraded = 'GLSL ES 3.00 (derivatives)';
            }
            const fragPtr = heapString('example.frag', fragSrc);
            const vertPtr = heapString('example.vert', vert);
            // test runs freeze u_time (same value as SCREENSHOT_TIME in the Makefile) so frames match the reference images
            if (req.capture) command('time,3');
            call('setShaders', null, ['number', 'number'], [fragPtr, vertPtr]);
            await frames(req.settleFrames);
            res.timings.compile = Math.round(performance.now() - tc);

            res.stage = 'diagnostics';
            const errors = parseErrors(query('errors,all'), stderr.concat(stdout));
            Object.assign(res, errors);
            res.log = stderr.concat(stdout).slice(-30);
            if (errors.errors > 0) { res.ok = false; res.problems.push(errors.errors + ' shader error(s)'); }
            else if (errors.warnings > 0) res.problems.push(errors.warnings + ' warning(s)');

            res.stage = 'capture';
            await frames(2);
            if (req.capture) {
                const t = document.createElement('canvas');
                t.width = req.thumb; t.height = req.thumb;
                const c2 = t.getContext('2d');
                c2.drawImage(canvas, 0, 0, t.width, t.height);
                res.image = t.toDataURL('image/png');
                const px = c2.getImageData(0, 0, t.width, t.height).data;
                let min = 255, max = 0, sum = 0, magenta = 0;
                for (let i = 0; i < px.length; i += 4) {
                    const l = (px[i] + px[i + 1] + px[i + 2]) / 3;
                    min = Math.min(min, l); max = Math.max(max, l); sum += l;
                    if (px[i] > 240 && px[i + 1] < 15 && px[i + 2] > 240) magenta++;
                }
                const n = px.length / 4;
                res.stats = { min, max, mean: sum / n, magenta: magenta / n };
                if (max - min < 1) { res.ok = false; res.problems.push('blank frame'); }
                if (res.stats.magenta > 0.5) { res.ok = false; res.problems.push('error screen (magenta)'); }
            }
            res.stage = 'done';
        } catch (e) {
            res.ok = false;
            res.problems.push(String(e && e.message || e));
            res.log = stderr.concat(stdout).slice(-40);
            Object.assign(res, parseErrors('', res.log));
        }
        res.timings.total = Math.round(performance.now() - t0);
        return res;
    }

    window.addEventListener('message', async (ev) => {
        const m = ev.data;
        if (m && m.type === 'dispose') {
            // free the context right away: browsers cap live WebGL contexts and drop new ones with "not available"
            const lose = gl && gl.getExtension('WEBGL_lose_context');
            if (lose) lose.loseContext();
            return;
        }
        if (m && m.type === 'command') {
            emit('in', m.text);
            try { command(m.text); } catch (e) { emit('err', String(e && e.message || e)); }
            return;
        }
        if (!m || m.type !== 'run') return;
        if (m.request.live) { live = true; history.forEach((l) => parent.postMessage({ type: 'log', stream: l.stream, text: l.text }, '*')); }
        const result = await run(m.request);
        ev.source.postMessage({ type: 'result', id: m.id, result }, '*');
    });

    window.addEventListener('error', (e) => stderr.push(String(e.message)));
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stderr.push('webgl context lost'); });

    ready.then(() => parent.postMessage({ type: 'ready', env }, '*'));
})();
