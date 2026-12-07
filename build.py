#!/usr/bin/env python3
"""Baut docs/ (GitHub Pages / PWA) und android/app/src/main/assets/index.html aus src/."""
import os, shutil, hashlib
B = os.path.dirname(os.path.abspath(__file__))
js = '\n'.join(open(os.path.join(B, 'src', f)).read() for f in ['core.js', 'charts.js', 'app.js', 'app2.js'])
assert '</script' not in js
html = open(os.path.join(B, 'src', 'index.html')).read().replace('/*APP*/', js)
docs = os.path.join(B, 'docs'); os.makedirs(docs, exist_ok=True)
for f in os.listdir(docs): os.remove(os.path.join(docs, f))
open(os.path.join(docs, 'index.html'), 'w').write(html)
ver = hashlib.sha1(html.encode()).hexdigest()[:10]
for f in os.listdir(os.path.join(B, 'static')):
    src = os.path.join(B, 'static', f)
    if f == 'sw.js': open(os.path.join(docs, f), 'w').write(open(src).read().replace('__VER__', ver))
    else: shutil.copy(src, os.path.join(docs, f))
open(os.path.join(docs, '.nojekyll'), 'w').close()
assets = os.path.join(B, 'android', 'app', 'src', 'main', 'assets'); os.makedirs(assets, exist_ok=True)
open(os.path.join(assets, 'index.html'), 'w').write(html)
print('built', len(html), 'bytes, sw', ver)
