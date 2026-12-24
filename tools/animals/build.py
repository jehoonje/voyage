# The wild animals: python3 tools/animals/build.py public/assets/models/animals.glb   (numpy, scipy, scikit-image, meshoptimizer)
import sys, os, time
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import make, write_glb
from kinds import KINDS

def one(k): return make(KINDS[k]())
if __name__ == '__main__':
    out = sys.argv[1]; which = sys.argv[2].split(',') if len(sys.argv) > 2 else list(KINDS); t = time.time()
    with Pool(min(4, len(which))) as p: a = p.map(one, which, 1)
    print(f'{write_glb(out, a) / 1024:.0f} KB, {time.time() - t:.0f} s')
