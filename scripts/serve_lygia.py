#!/usr/bin/env python3
"""Local stand-in for lygia.xyz: serves ./lygia files with their #include tree
inlined (dependencies first, each file once). Lets the docs/ site test LYGIA
changes that are not published yet:

    python3 scripts/serve_lygia.py [--port 8001] [--root lygia]
    docs/test.html?base=http://localhost:8001   (or the "LYGIA source" field)
"""
import argparse
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

INCLUDE = re.compile(r'^\s*#include\s*["<]([^">]+)[">]', re.M)


def resolve(root, rel, seen):
    path = os.path.normpath(os.path.join(root, rel))
    if path in seen:
        return ''
    seen.add(path)
    with open(path, encoding='utf-8', errors='replace') as f:
        src = f.read()
    out = []
    for line in src.split('\n'):
        m = INCLUDE.match(line)
        if m:
            dep = m.group(1)
            if dep.startswith('lygia/'):
                dep = dep[len('lygia/'):]
            else:
                dep = os.path.join(os.path.dirname(rel), dep)
            out.append(resolve(root, dep, seen))
        else:
            out.append(line)
    return '\n'.join(out)


def make_handler(root):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            rel = os.path.normpath(self.path.split('?')[0].lstrip('/'))
            full = os.path.join(root, rel)
            if rel.startswith('..') or not os.path.isfile(full):
                return self.reply(404, 'not found: ' + rel)
            try:
                self.reply(200, resolve(root, rel, set()))
            except FileNotFoundError as e:
                self.reply(404, str(e))

        def reply(self, code, text):
            body = text.encode()
            self.send_response(code)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass
    return Handler


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8001)
    ap.add_argument('--root', default='lygia')
    a = ap.parse_args()
    print(f'serving {a.root} on http://localhost:{a.port}')
    ThreadingHTTPServer(('', a.port), make_handler(os.path.abspath(a.root))).serve_forever()
