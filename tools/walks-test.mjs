// Headless checks for the autumn walks (src/walks.js): there are some, always the same, on gentle dry meadow or
// forest ground clear of the landmarks; it is autumn along them and not far off; the path is bare (or deep in
// leaves) and no tree stands on it; the metasequoias stand in two rows.
//
//   node tools/walks-test.mjs
import { walkOf, walkAt, walkPath, walkAutumn, walksNear, featuredWalks, WALK_CELL } from '../src/walks.js';
import { meetingCamps } from '../src/hubs.js';
import { autumnAt, winterAt, reedDrift, pathAt, sample, biome } from '../src/world.js';
import { sitesWithin } from '../src/landmarks.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const walks = [];
for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const w = walkOf(i, j); if (w) walks.push(w); }
const kinds = new Set(walks.map((w) => w.kind));
ok('there are walks out in the world, of all three kinds', walks.length >= 3 && kinds.size === 3, `${walks.length}: ${[...kinds]}`);
ok('the same for everyone', walks.every((w) => { const ci = Math.floor(w.mid.x / WALK_CELL), cj = Math.floor(w.mid.z / WALK_CELL); return walkOf(ci, cj) === w; }));
ok('each stays inside its own cell (with its autumn)', walks.every((w) => Math.floor(w.bx0 / WALK_CELL) === Math.floor(w.bx1 / WALK_CELL) && Math.floor(w.bz0 / WALK_CELL) === Math.floor(w.bz1 / WALK_CELL)));
ok('a good long walk', walks.every((w) => w.length >= 300), walks.map((w) => w.length).join(','));
ok('on dry meadow or forest ground (a little jungle at most)', walks.every((w) => { for (let i = 0; i < w.n; i++) { const s = sample(w.pts[i * 2], w.pts[i * 2 + 1]); const b = biome(s); if (s.riv || s.h < 2 || (b !== 'meadow' && b !== 'forest' && b !== 'jungle')) return false; } return true; }));
ok('clear of mines, ruins and lookouts', walks.every((w) => !['mine', 'ruin', 'lookout'].some((k) => sitesWithin(k, w.mid.x, w.mid.z, 25).length)));
const w = walks[0], mid = w.mid;
ok('autumn on the path', autumnAt(mid.x, mid.z) === 1 && walkAutumn(mid.x, mid.z) === 1);
ok('the path itself', pathAt(mid.x, mid.z) > 0.9 && walkPath(mid.x, mid.z) > 0.9);
ok('summer again well away from it', autumnAt(mid.x + 400, mid.z + 400) === 0 || !walkAt(mid.x + 400, mid.z + 400));
ok('no tree on any path', walks.every((q) => q.trees.every((t) => pathAt(t.x, t.z) < 0.05)));
const reeds = walks.find((q) => q.kind === 'reeds');
ok('a silver-grass walk is a field of it, bar the path', reeds && reedDrift(reeds.pts[20] + 12, reeds.pts[21]) > 0.4 && reedDrift(reeds.mid.x, reeds.mid.z) < 0.05);
const seq = walks.find((q) => q.kind === 'sequoia');
ok('the metasequoias stand in two rows either side of the path', seq && seq.trees.length > 20 && seq.trees.every((t) => { const h = walkAt(t.x, t.z); if (h && (h.u < 16 || h.u > seq.length - 16)) return true; /* d grows over the faded ends */ return h && h.d > seq.K.path + 1.5; }));
ok('one of each kind is always on the map, out past the snow', (() => { const f = featuredWalks(); return f.length === 3 && new Set(f.map((q) => q.kind)).size === 3 && f.every((q) => winterAt(q.mid.x, q.mid.z) === 0); })());
ok('no walk is in the snow round the plazas', walks.every((q) => { for (let i = 0; i < q.n; i += 3) if (winterAt(q.pts[i * 2], q.pts[i * 2 + 1]) > 0) return false; return true; }));
ok('the plazas are in December snow', meetingCamps().every((h) => winterAt(h.x, h.z) === 1));
ok('walks near a point are found', walksNear(mid.x, mid.z, 50).includes(w));
{
  const t0 = performance.now();
  for (let k = 0; k < 100000; k++) autumnAt(mid.x + (k % 300) - 150, mid.z + ((k / 300) | 0) % 300 - 150);
  const ms = performance.now() - t0;
  ok('cheap to ask (it is asked for every blade and vertex)', ms < 400, `${ms.toFixed(0)} ms / 100k`);
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
