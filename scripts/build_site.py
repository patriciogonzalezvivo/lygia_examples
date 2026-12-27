#!/usr/bin/env python3
"""Generate the GitHub Pages site data under docs/.

Reads the Makefile run targets (the source of truth for how every example is launched), then:
  * writes docs/data/examples.json (the manifest the website loads)
  * copies every example shader, referenced asset and reference image into docs/

glslViewer's WASM build (docs/wasm/glslViewer.{js,wasm}) is copied by hand from the glslViewer repo
(it must export setShaders, so use the build_wasm output, not glslViewer/docs):
    cp <glslViewer>/build_wasm/glslViewer.{js,wasm} docs/wasm/
The GitHub Action in .github/workflows/build-site.yml runs this script on every push to main and deploys docs/ to Pages.
The generated files are git-ignored, so the Action never commits anything.

Usage: python3 scripts/build_site.py [--check]
"""
import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DOCS = os.path.join(ROOT, 'docs')

MODEL_EXT = {'obj', 'ply', 'glb', 'gltf', 'splat'}
IMAGE_EXT = {'png', 'jpg', 'jpeg', 'hdr', 'exr'}
IGNORED_FLAGS = {'--msaa', '-l', '--headless', '--noncurses', '--prime-run'}
SIZE_FLAGS = {'-w': 'width', '--width': 'width', '-h': 'height', '--height': 'height'}


def parse_make_targets():
    """name -> argv (after `glslViewer`) for each interactive recipe (the ones ending in -l)."""
    targets = {}
    lines = open(os.path.join(ROOT, 'Makefile')).read().split('\n')
    for i, line in enumerate(lines):
        if not line or line[0] in '\t #.' or ':' not in line:
            continue
        name = line.split(':')[0].strip()
        if not name or ' ' in name:
            continue
        for recipe in lines[i + 1:]:
            if not recipe.startswith('\t'):
                break
            r = recipe.strip()
            if r.startswith('glslViewer ') and '-E' not in r.split():
                targets[name] = shlex.split(r)[1:]
                break
    return targets


def describe(name, argv):
    ex = {'name': name, 'category': name.split('_')[0], 'language': 'glsl',
          'frag': None, 'vert': None, 'models': [], 'textures': [], 'cubemap': None,
          'commands': [], 'size': {'width': 512, 'height': 512}}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in SIZE_FLAGS:
            ex['size'][SIZE_FLAGS[a]] = int(argv[i + 1])
            i += 2
        elif a == '-e':
            ex['commands'].append(argv[i + 1])
            i += 2
        elif a == '-C':
            ex['cubemap'] = argv[i + 1]
            i += 2
        elif a.startswith('-u_') or a.startswith('-u'):
            # named texture: -u_noise file.png  ->  uniform u_noise
            ex['textures'].append({'file': argv[i + 1], 'uniform': a[1:]})
            i += 2
        elif a.startswith('-I') or a in IGNORED_FLAGS:
            i += 1
        elif a.startswith('-'):
            print('  ! %s: unsupported flag %s' % (name, a), file=sys.stderr)
            i += 1
        else:
            ext = a.rsplit('.', 1)[-1].lower()
            if ext in ('frag', 'fs'):
                ex['frag'] = a
            elif ext in ('vert', 'vs'):
                ex['vert'] = a
            elif ext in MODEL_EXT:
                ex['models'].append(a)
            elif ext in IMAGE_EXT:
                ex['textures'].append({'file': a, 'uniform': None})
            else:
                print('  ! %s: unknown file %s' % (name, a), file=sys.stderr)
            i += 1
    return ex


def copy(src_rel, dst_rel=None):
    src = os.path.join(ROOT, src_rel)
    dst = os.path.join(DOCS, dst_rel or src_rel)
    if not os.path.exists(src):
        return False
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst) or os.path.getmtime(src) > os.path.getmtime(dst) or os.path.getsize(src) != os.path.getsize(dst):
        shutil.copy2(src, dst)
    return True


def git_rev(path):
    try:
        return subprocess.check_output(['git', '-C', path, 'rev-parse', '--short', 'HEAD'], stderr=subprocess.DEVNULL).decode().strip()
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='only report problems, do not write')
    args = ap.parse_args()

    targets = parse_make_targets()
    examples, missing = [], []
    for name, argv in targets.items():
        ex = describe(name, argv)
        if not ex['frag'] or not os.path.exists(os.path.join(ROOT, ex['frag'])):
            missing.append(name)
            continue
        ex['thumbnail'] = 'images/%s.jpg' % name if os.path.exists(os.path.join(ROOT, 'images', name + '.jpg')) else None
        # first comment line of the shader is a decent description
        for l in open(os.path.join(ROOT, ex['frag']), errors='replace'):
            l = l.strip()
            if l.startswith('//') and 'Copyright' not in l and len(l) > 3:
                ex['description'] = l.lstrip('/ ').strip()
                break
        examples.append(ex)

    if missing:
        print('skipped (no frag):', ', '.join(missing), file=sys.stderr)
    if args.check:
        print('%d examples' % len(examples))
        return

    for ex in examples:
        files = [ex['frag'], ex['vert'], ex['cubemap']] + ex['models'] + [t['file'] for t in ex['textures']]
        for f in files:
            if f:
                if not copy(f):
                    print('  ! %s: missing file %s' % (ex['name'], f), file=sys.stderr)
        if ex['thumbnail']:
            copy(ex['thumbnail'])

    examples.sort(key=lambda e: (e['category'], e['name']))
    manifest = {
        'generated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'revision': git_rev(ROOT),
        'lygia_revision': git_rev(os.path.join(ROOT, 'lygia')),
        'categories': sorted({e['category'] for e in examples}),
        'examples': examples,
    }
    os.makedirs(os.path.join(DOCS, 'data'), exist_ok=True)
    with open(os.path.join(DOCS, 'data', 'examples.json'), 'w') as f:
        json.dump(manifest, f, indent=1)
    print('wrote docs/data/examples.json: %d examples, %d categories' % (len(examples), len(manifest['categories'])))


if __name__ == '__main__':
    main()
