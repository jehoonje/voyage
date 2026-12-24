# python3 tools/sea/build.py public/assets/models [kind,kind|fish|pack]     (numpy scipy scikit-image meshoptimizer xatlas pillow)
# each animal is worked out on its own and kept (build/<kind>.pkl beside this file, untracked), so changing one is quick
import sys, os, pickle
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sculpt as S
import kinds as K
HERE = os.path.dirname(os.path.abspath(__file__)); KEEP = os.environ.get('KEEP') or os.path.join(HERE, 'build')
def one(k):
    r = S.make(K.KINDS[k]()); os.makedirs(KEEP, exist_ok=True); pickle.dump(r, open(f'{KEEP}/{k}.pkl', 'wb')); return k
def fish(out):
    """the fish: drawn and painted by fish.mjs, packed here"""
    import subprocess, json, numpy as np
    d = KEEP + '/fish'; subprocess.run(['node', os.path.join(HERE, 'fish.mjs'), d], check=True); A = []
    for f in sorted(os.listdir(d)):
        if not f.endswith('.json'): continue
        J = json.load(open(f'{d}/{f}')); im = np.fromfile(f"{d}/{J['name']}.rgb", 'u1').reshape(J['h'], J['w'], 3); L = []
        for l in J['lods']:
            F = np.array(l['idx'], np.uint32); n = len(l['pos']) // 3; i = np.zeros(F.size, np.uint32); S.mo.optimize_vertex_cache(i, F, F.size, n); u, ff = np.unique(i, return_index=True); o = u[np.argsort(ff)]; inv = np.zeros(n, np.uint32); inv[o] = np.arange(len(o))
            g = lambda k, m: np.array(l[k], float).reshape(-1, m)[o]; L.append(dict(P=g('pos', 3), N=g('nor', 3), U=g('uv', 2), R=g('rig', 4), F=inv[i].reshape(-1, 3)))
        A.append(dict(name=J['name'], lods=L, image=im, info=dict(shine=J['shine']), quality=80))
    print(S.write_glb(out, A) // 1024, 'KB')
if __name__ == '__main__':
    # build.py <folder> [animals,…|fish|pack]: works out the ones named (all, if none) and writes sea-animals.glb and sea-fish.glb there
    out, only = sys.argv[1], (sys.argv[2].split(',') if len(sys.argv) > 2 else [*K.KINDS, 'fish']); todo = [k for k in only if k in K.KINDS]
    with ProcessPoolExecutor(4) as ex: list(ex.map(one, todo))
    if 'fish' in only: fish(out + '/sea-fish.glb')
    if todo or 'pack' in only: print(S.write_glb(out + '/sea-animals.glb', [pickle.load(open(f'{KEEP}/{k}.pkl', 'rb')) for k in K.KINDS]) // 1024, 'KB')
