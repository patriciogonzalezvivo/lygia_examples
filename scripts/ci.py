#!/usr/bin/env python3
"""CI smoke test for lygia_examples driven through glslViewer's MCP server (stdio).

For every example (config.yaml, plus any *.frag missing there) it starts `glslViewer ... --mcp --headless`, then through MCP tools:
  get_shader_errors   compile errors / warnings mapped to the original file + line (through #includes)
  capture_frame       renders the frame; we reject blank / single-colour / NaN-looking output
  benchmark           short GPU+CPU frame time, to track perf regressions
and writes ci_report.json (+ ci_report.md). Exit code is 1 when any example fails.
"""
import sys, os
_d = os.path.dirname(os.path.abspath(__file__))
sys.path[:] = [p for p in sys.path if os.path.abspath(p or ".") != _d]  # scripts/array.py shadows stdlib array
import argparse, json, shlex, subprocess, time, glob
import numpy as np
import yaml
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')) if '__file__' in globals() else os.getcwd()
sys.path.append(os.path.join(ROOT, "scripts"))
from glslviewer import GlslViewer


class MCP:
    def __init__(self, argv, cwd, env=None, timeout=60):
        self.p = subprocess.Popen(argv, cwd=cwd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.PIPE, text=True, bufsize=1)
        self.n = 0
        self.timeout = timeout
        self.init = self.call_rpc('initialize', {'protocolVersion': '2024-11-05', 'capabilities': {},
                                                 'clientInfo': {'name': 'lygia-ci', 'version': '1'}})
        self.send({'jsonrpc': '2.0', 'method': 'notifications/initialized', 'params': {}})

    def send(self, msg):
        self.p.stdin.write(json.dumps(msg) + '\n')
        self.p.stdin.flush()

    def call_rpc(self, method, params):
        self.n += 1
        self.send({'jsonrpc': '2.0', 'id': self.n, 'method': method, 'params': params})
        deadline = time.time() + self.timeout
        while time.time() < deadline:
            line = self.p.stdout.readline()
            if not line:
                raise RuntimeError('glslViewer exited (rc=%s)' % self.p.poll())
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if r.get('id') == self.n:
                if 'error' in r:
                    raise RuntimeError(r['error'])
                return r['result']
        raise TimeoutError(method)

    def tool(self, name, **args):
        return self.call_rpc('tools/call', {'name': name, 'arguments': args})

    def close(self):
        try:
            self.p.stdin.close()
            self.p.wait(timeout=5)
        except Exception:
            self.p.kill()
        return self.p.stderr.read()


def analyse(png):
    a = np.asarray(Image.open(png).convert('RGB')).astype(np.float32) / 255.0
    lum = a.mean(axis=2)
    return {'mean': float(lum.mean()), 'std': float(lum.std()), 'unique': int(len(np.unique((a * 255).astype(np.uint8).reshape(-1, 3), axis=0))),
            'black': float((lum < 0.004).mean()), 'white': float((lum > 0.996).mean()), 'magenta': float(((a[..., 0] > .95) & (a[..., 1] < .05) & (a[..., 2] > .95)).mean())}


def makefile_cmd(name, args):
    """argv of the `make <name>` recipe (what users actually run), adapted for headless CI; None if there is no such target."""
    try:
        lines = open(os.path.join(ROOT, 'Makefile')).read().split('\n')
    except OSError:
        return None
    for i, l in enumerate(lines):
        if l.startswith(name + ':'):
            for r in lines[i + 1:]:
                if not r.startswith('\t'):
                    break
                if 'glslViewer' in r:
                    t = shlex.split(r.strip())
                    t[0] = args.bin
                    out, skip = [], 0
                    for k, a in enumerate(t):
                        if skip:
                            skip -= 1
                        elif a in ('-w', '--width', '-h', '--height'):
                            skip = 1
                        elif a not in ('-l', '--headless', '--noncurses', '--prime-run'):
                            out.append(a)
                    return out + ['--width', str(args.size), '--height', str(args.size), '--headless', '--noncurses']
            break
    return None


def run_example(name, cfg, args, outdir):
    cfg = dict(cfg)
    cfg.update({'headless': True, 'noncurses': True, 'livecode': False})
    cfg['width'], cfg['height'] = args.size, args.size
    cfg.pop('size', None)
    cmd = (None if args.source == 'config' else makefile_cmd(name, args)) or shlex.split(GlslViewer(name, cfg).getCommand().replace('glslViewer', args.bin, 1))
    cmd = cmd + ['--mcp']
    if args.time is not None:
        cmd += ['--time', '%g' % args.time]
    if args.gpu:
        cmd += ['--gpu', args.gpu]
    res = {'name': name, 'ok': True, 'problems': [], 'cmd': ' '.join(cmd)}
    t0 = time.time()
    m = None
    try:
        m = MCP(cmd, ROOT, timeout=args.timeout)
        # settle: let animation-driven shaders and shadow/IBL passes render a few frames
        m.tool('run_command', commands=['wait,%g' % args.settle])
        e = m.tool('get_shader_errors', wait_for_compile=False, all=False)
        sc = e.get('structuredContent', {})
        res['errors'], res['warnings'] = sc.get('errors', 0), sc.get('warnings', 0)
        res['shaders'] = sc.get('shaders', [])
        if res['errors']:
            res['ok'] = False
            res['problems'].append('shader errors: %d' % res['errors'])
        png = os.path.join(outdir, name + '.png')
        m.tool('capture_frame', path=png)
        st = analyse(png)
        res['image'] = st
        if st['unique'] <= 1 or st['std'] < 1e-4:
            res['ok'] = False
            res['problems'].append('blank/uniform frame (%s)' % ('black' if st['mean'] < 0.01 else 'flat'))
        if st['magenta'] > 0.02:
            res['ok'] = False
            res['problems'].append('%.0f%% magenta pixels (missing texture / error colour)' % (st['magenta'] * 100))
        try:
            b = m.tool('benchmark', duration_ms=args.bench_ms, warmup_ms=200)
            res['benchmark'] = b.get('structuredContent') or {'text': b['content'][0].get('text', '')}
        except RuntimeError as ex:
            if 'Unknown tool' not in str(ex):  # older glslViewer builds don't have the tool
                raise
            res['benchmark'] = {'skipped': 'benchmark tool not available in this glslViewer'}
        golden = os.path.join(ROOT, 'images', name + '.jpg')
        if args.golden and os.path.exists(golden):
            g = os.path.join(outdir, name + '.golden.png')
            Image.open(golden).convert('RGB').resize((args.size, args.size)).save(g)
            try:
                d = m.tool('diff_frames', a=g, b=png, threshold=0.1)
                res['diff'] = d.get('structuredContent') or {}
            except RuntimeError as ex:
                if 'Unknown tool' not in str(ex):
                    raise
    except Exception as ex:
        res['ok'] = False
        res['problems'].append('%s: %s' % (type(ex).__name__, ex))
    finally:
        if m:
            err = m.close()
            res['rc'] = m.p.returncode
            if m.p.returncode not in (0, None, -15, -9) and res['ok']:
                res['ok'] = False
                res['problems'].append('exit code %s' % m.p.returncode)
            res['stderr_tail'] = err[-600:]
    res['secs'] = round(time.time() - t0, 1)
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bin', default='glslViewer')
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--size', type=int, default=256)
    ap.add_argument('--settle', type=float, default=1.0)
    ap.add_argument('--bench-ms', type=int, default=400)
    ap.add_argument('--timeout', type=int, default=60)
    ap.add_argument('--gpu', default='')
    ap.add_argument('--time', type=float, default=None,
                    help='freeze u_time to this many seconds (deterministic frames; use the same value as SCREENSHOT_TIME in the Makefile with --golden)')
    ap.add_argument('--golden', action='store_true')
    ap.add_argument("--config", default="config.yaml")
    ap.add_argument('--source', choices=['makefile', 'config'], default='makefile',
                    help='build each command from the Makefile recipe (default) or from config.yaml')
    ap.add_argument('--out', default='ci_out')
    args = ap.parse_args()

    cfg = yaml.safe_load(open(os.path.join(ROOT, args.config)))
    ex = dict(cfg['examples'])
    for f in sorted(glob.glob(os.path.join(ROOT, '*.frag'))):
        n = os.path.basename(f)[:-5]
        if n not in ex:
            ex[n] = dict(cfg['properties'], frag=n + '.frag')
    names = args.only or list(ex)
    os.makedirs(args.out, exist_ok=True)
    report = []
    for i, n in enumerate(names, 1):
        r = run_example(n, {k: v for k, v in ex[n].items()}, args, args.out)
        report.append(r)
        print('[%3d/%d] %-4s %-48s %5.1fs %s' % (i, len(names), 'ok' if r['ok'] else 'FAIL', n, r['secs'], '; '.join(r['problems'])), flush=True)
    json.dump(report, open(os.path.join(args.out, 'ci_report.json'), 'w'), indent=1)
    bad = [r for r in report if not r['ok']]
    print('\n%d/%d passed' % (len(report) - len(bad), len(report)))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
