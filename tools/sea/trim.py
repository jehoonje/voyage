# python3 tools/sea/trim.py public/assets/models/sea-life.glb whale,seahorse,…   keeps only the named animals of a packed file (its bytes as they are)
import sys, json, struct
f, keep = sys.argv[1], sys.argv[2].split(','); b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
sc = J['scenes'][J.get('scene', 0)]; nodes = []; mp = {}
def node(i):
    if i in mp: return mp[i]
    q = dict(J['nodes'][i]); mp[i] = len(nodes); nodes.append(q); q['children'] = [node(c) for c in q.get('children', [])]
    if not q['children']: del q['children']
    return mp[i]
def named(i): return J['nodes'][i].get('name') in keep or any(named(c) for c in J['nodes'][i].get('children', []))
sc['nodes'] = [node(i) for i in sc['nodes'] if named(i)]; J['nodes'] = nodes
def gather(table, uses):
    """keeps the entries of J[table] that uses() yields holders for: [(dict, key)]"""
    old = J.get(table, []); new = []; m = {}
    for d, k in uses:
        i = d[k]
        if i not in m: m[i] = len(new); new.append(old[i])
        d[k] = m[i]
    J[table] = new
gather('meshes', [(q, 'mesh') for q in nodes if 'mesh' in q]); P = [p for m in J['meshes'] for p in m['primitives']]
gather('materials', [(p, 'material') for p in P if 'material' in p])
def tex(d):
    for v in (d.values() if isinstance(d, dict) else d if isinstance(d, list) else []):
        if isinstance(v, dict) and 'index' in v and isinstance(v['index'], int): yield (v, 'index')
        if isinstance(v, (dict, list)): yield from tex(v)
gather('textures', list(tex(J['materials']))); gather('images', [(t, 'source') for t in J['textures'] if 'source' in t]); gather('samplers', [(t, 'sampler') for t in J['textures'] if 'sampler' in t])
gather('accessors', [(p['attributes'], k) for p in P for k in p['attributes']] + [(p, 'indices') for p in P if 'indices' in p]); gather('bufferViews', [(a, 'bufferView') for a in J['accessors'] if 'bufferView' in a] + [(i, 'bufferView') for i in J['images'] if 'bufferView' in i])
out = bytearray(); full = 0
for v in J['bufferViews']:
    e = v.get('extensions', {}).get('EXT_meshopt_compression'); s = e or v; o = s.get('byteOffset', 0); out += b'\0' * (-len(out) % 8); s2 = B[o:o + s['byteLength']]; s['byteOffset'] = len(out); out += s2
    if e: full += -full % 8; v['byteOffset'] = full; full += v['byteLength']
out += b'\0' * (-len(out) % 4); J['buffers'][0]['byteLength'] = len(out)
if len(J['buffers']) > 1: J['buffers'][1]['byteLength'] = full
js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(f, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)); print(len(b) // 1024, '→', (28 + len(js) + len(out)) // 1024, 'KB')
