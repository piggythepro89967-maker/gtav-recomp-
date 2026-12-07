#!/usr/bin/env python3
"""Build-time guard: fail if the publish directory contains anything that looks like game data or
game-derived artifacts. Not a substitute for care; it catches obvious mistakes before Render publishes."""
import os, sys
BAD_EXT = {'.iso', '.xex', '.xexp', '.rpf', '.xdvdfs', '.god', '.stfs', '.dll', '.so', '.dylib', '.exe',
           '.spv', '.dxbc', '.dxil', '.ipa', '.apk', '.pack', '.zip', '.7z', '.rar', '.cpp', '.cc'}
BAD_NAME = ('tu00000009', 'default.xex', 'update.rpf', 'gtav_game', 'shader_cache')
MAX_BYTES = 8 * 2**20          # a launcher has no business shipping >8 MB files
root = sys.argv[1] if len(sys.argv) > 1 else 'web'
bad = []
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f); ext = os.path.splitext(f)[1].lower()
        if ext in BAD_EXT or any(n in f.lower() for n in BAD_NAME) or os.path.getsize(p) > MAX_BYTES:
            bad.append(p)
if bad:
    print('REFUSING TO PUBLISH. Suspicious files:\n  ' + '\n  '.join(bad)); sys.exit(1)
print(f'guard: {root} clean')
