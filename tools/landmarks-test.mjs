// Headless checks for the map's landmarks (src/landmarks.js) against the real world:
// a map rectangle names exactly the mines, ruins and lookouts whose hash places them inside it, nearest-first
// searches come back sorted and inside their radius, and both grids are reachable from the map.
//
//   node tools/landmarks-test.mjs
import { landmarksIn, sitesWithin, MINE_CELL, RUIN_CELL, KINDS } from '../src/landmarks.js';
import { site as mineSite } from '../src/mines.js';
import { site as ruinSite } from '../src/ruins.js';
import { site as lookoutSite, LOOKOUT_CELL } from '../src/lookouts.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- 1. a map rectangle names exactly what is in it ---------- */
{
  const x0 = -3000, x1 = 3000, z0 = -3000, z1 = 3000;
  const found = landmarksIn(x0, x1, z0, z1);
  ok('landmarks stand in the map rectangle', found.length > 10, `${found.length} landmarks in 36 km²`);
  ok('every one of them is inside it', found.every((s) => s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1));
  ok('none stands there twice', new Set(found.map((s) => s.kind + ':' + s.key)).size === found.length);
  // brute force over the same grids, with the sites' own functions
  const brute = new Set();
  for (const [kind, cell, site] of [['mine', MINE_CELL, mineSite], ['ruin', RUIN_CELL, ruinSite], ['lookout', LOOKOUT_CELL, lookoutSite]]) {
    for (let cj = Math.floor(z0 / cell); cj <= Math.floor(z1 / cell); cj++)
      for (let ci = Math.floor(x0 / cell); ci <= Math.floor(x1 / cell); ci++) {
        const s = site(ci, cj);
        if (s && s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1) brute.add(kind + ':' + s.key);
      }
  }
  ok('the same set as asking every grid cell', brute.size === found.length && found.every((s) => brute.has(s.kind + ':' + s.key)),
    `${brute.size} by brute force`);
  ok('every kind turns up', KINDS.every((k) => found.some((s) => s.kind === k)),
    KINDS.map((k) => k + ' ' + found.filter((s) => s.kind === k).length).join(', '));
  ok('a landmark keeps its place', (() => {
    const again = landmarksIn(x0, x1, z0, z1);
    return again.length === found.length && again.every((s, i) => s.kind === found[i].kind && s.key === found[i].key && s.x === found[i].x && s.z === found[i].z);
  })());
  ok('a site carries its kind', found.every((s) => KINDS.includes(s.kind)));
}

/* ---------- 2. the hint search: nearest first, inside its radius ---------- */
{
  let got = null;
  for (let i = 0; i < 40 && !got; i++) {
    const a = i * 0.7, r = 400 + i * 220;
    const list = sitesWithin('mine', Math.cos(a) * r, Math.sin(a) * r, 2800);
    if (list.length >= 3) got = { x: Math.cos(a) * r, z: Math.sin(a) * r, list };
  }
  ok('a mine can be found within the hint radius', !!got, got ? `${got.list.length} mines near ${got.x.toFixed(0)},${got.z.toFixed(0)}` : 'none');
  if (got) {
    ok('all of them inside the radius', got.list.every((s) => s.d <= 2800));
    ok('nearest first', got.list.every((s, i) => i === 0 || got.list[i - 1].d <= s.d + 1e-9));
    const brute = landmarksIn(got.x - 2800, got.x + 2800, got.z - 2800, got.z + 2800)
      .filter((s) => s.kind === 'mine' && Math.hypot(s.x - got.x, s.z - got.z) <= 2800).length;
    ok('the same mines as a square query then a radius', brute === got.list.length, `${got.list.length} vs ${brute}`);
    const ruinList = sitesWithin('ruin', got.x, got.z, 2800);
    ok('ruins answer the same way', ruinList.every((s) => s.kind === 'ruin' && s.d <= 2800)
      && ruinList.every((s, i) => i === 0 || ruinList[i - 1].d <= s.d + 1e-9), `${ruinList.length} ruins`);
  }
}

/* ---------- 3. a rectangle smaller than a grid cell ---------- */
{
  const only = landmarksIn(-30, 30, -30, 30);
  ok('a tiny rectangle names only what stands in it', only.every((s) => Math.abs(s.x) <= 30 && Math.abs(s.z) <= 30),
    `${only.length} landmarks within 30 m of the middle`);
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
