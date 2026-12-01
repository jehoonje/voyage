#!/usr/bin/env python3
"""Print the size and per-node bounds of a .glb, straight from the file (no three.js needed).

    python3 tools/glb-info.py public/assets/models/scooter.glb [...]
"""
import json, struct, sys

def read_glb(path):
    with open(path, 'rb') as f:
        magic, version, length = struct.unpack('<4sII', f.read(12))
        assert magic == b'glTF', path
        jlen, jtype = struct.unpack('<II', f.read(8))
        doc = json.loads(f.read(jlen).decode('utf-8'))
        blen, btype = struct.unpack('<II', f.read(8))
        bin_ = f.read(blen)
    return doc, bin_

def mat_mul(a, b):
    return [sum(a[i * 4 + k] * b[k * 4 + j] for k in range(4)) for i in range(4) for j in range(4)]

def node_matrix(n):
    if 'matrix' in n:
        m = n['matrix']  # column-major
        return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]]
    t = n.get('translation', [0, 0, 0]); r = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1])
    x, y, z, w = r
    m = [
        1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0,
        2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0,
        2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0,
        0, 0, 0, 1,
    ]
    for i in range(3):
        for j in range(3):
            m[i * 4 + j] *= s[j]
    m[3], m[7], m[11] = t[0], t[1], t[2]
    return m

def apply(m, p):
    return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
            m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
            m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]]

def main(paths):
    for path in paths:
        doc, _ = read_glb(path)
        acc = doc.get('accessors', [])
        meshes = doc.get('meshes', [])
        nodes = doc.get('nodes', [])
        rows = []
        def walk(i, parent):
            n = nodes[i]
            m = mat_mul(parent, node_matrix(n))
            if 'mesh' in n:
                lo = [1e9] * 3; hi = [-1e9] * 3
                for prim in meshes[n['mesh']]['primitives']:
                    a = acc[prim['attributes']['POSITION']]
                    mn, mx = a.get('min'), a.get('max')
                    if not mn:
                        continue
                    for cx in (mn[0], mx[0]):
                        for cy in (mn[1], mx[1]):
                            for cz in (mn[2], mx[2]):
                                p = apply(m, [cx, cy, cz])
                                for k in range(3):
                                    lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k])
                if lo[0] < 1e8:
                    rows.append((n.get('name') or meshes[n['mesh']].get('name') or '?', lo, hi))
            for c in n.get('children', []):
                walk(c, m)
        scene = doc.get('scenes', [{}])[doc.get('scene', 0)]
        for r in scene.get('nodes', []):
            walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
        lo = [min(r[1][k] for r in rows) for k in range(3)]
        hi = [max(r[2][k] for r in rows) for k in range(3)]
        print('### %s   size %.2f x %.2f x %.2f m   min y %.2f' % (path, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], lo[1]))
        for name, l, h in sorted(rows, key=lambda r: -r[2][1]):
            print('   %-26s y %6.2f..%6.2f  x %6.2f..%6.2f  z %6.2f..%6.2f' % (name, l[1], h[1], l[0], h[0], l[2], h[2]))

if __name__ == '__main__':
    main(sys.argv[1:])
