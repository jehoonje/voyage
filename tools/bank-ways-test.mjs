// The ways up out of the gorges by the starting plazas (src/bankWays.js): each is walked from its foot to the top with the
// real physics at level 1, on foot; then every edge one can walk off within 260 m of a plaza (three metres down or more) is
// looked at: from where you end up, how long till you are back up where you fell from. And the land away from them is as it was.
//
//   node tools/bank-ways-test.mjs
import { sample, biome, groundColor } from '../src/world.js';
import { BANK_WAYS, bankWays, wayAside, onBankWay } from '../src/bankWays.js';
import { createPhysics, SWIM_Y, RUN } from '../src/physics.js';
import { meetingCamps } from '../src/hubs.js';
import { PEOPLE } from '../src/folk/people.js';
import { bridgeList } from '../src/bridgeSites.js';
import { sitesWithin } from '../src/landmarks.js';
import { cliffPush, steepness } from '../src/cliffShape.js';

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const h = (x, z) => sample(x, z).h;
/** the middle of way w's floor, s metres up it */
const mid = (w, s) => { const u = Math.min(1, Math.max(0, s / w[4])), t = w[6] * 4 * u * (1 - u); return [w[0] + w[2] * s - w[3] * t, w[1] + w[3] * s + w[2] * t]; };

/* ---------- each one walked ---------- */
const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
for (const w of BANK_WAYS) {
  const [x0, z0] = mid(w, -5), wet = h(x0, z0) < -1.15;
  const P = { x: x0, z: z0, y: wet ? SWIM_Y : h(x0, z0), vx: 0, vz: 0, vy: 0, grounded: true, swim: wet, pace: 1, runPace: 1 };
  let slid = 0, t = 0, s = -5;
  for (; t < 60 && s < w[4] + 4; t += 1 / 30) {
    const [tx, tz] = mid(w, s + 3), dx = tx - P.x, dz = tz - P.z, l = Math.hypot(dx, dz) || 1;
    phys.step(P, 1 / 30, dx / l, dz / l, true);
    if (P.sliding) slid++;
    s = (P.x - w[0]) * w[2] + (P.z - w[1]) * w[3];
  }
  const up = P.y - (wet ? 0 : h(x0, z0));
  ok(`(${w[0]}, ${w[1]}): ${wet ? 'out of the water' : 'off the gorge\'s floor'} and up`, s >= w[4] + 4 && !slid && t < 24 && up > 5, `${up.toFixed(0)} m up in ${t.toFixed(0)} s`);
  // the path shows all the way up, and no rock is pushed out over it
  let shown = 0, over = 0, k = 0;
  for (let q = 2; q < w[4]; q += 1.5) { const [x, z] = mid(w, q), m = sample(x, z); k++; if (m.way > 0.6) shown++; for (const a of [-2, 2]) { const X = x - w[3] * a, Z = z + w[2] * a; if (Math.abs(cliffPush(X, h(X, Z), Z, steepness(1.5))) > 0.05) over++; } }
  ok('   its path to be seen, the rock kept off it', shown >= k * 0.9 && !over, `${shown}/${k}`);
}

/* ---------- nothing built is touched ---------- */
{
  const far = (x, z) => { const o = { h: 0, way: 0 }; bankWays(x, z, 50, o); return o.h > 49.99 ? 1 : 0; }; // (would ground 50 m high be cut here?)
  const clear = (x, z, r, path = false) => { for (let a = 0; a < 16; a++) for (const q of [0, r * 0.5, r]) { const X = x + Math.cos(a * 0.3927) * q, Z = z + Math.sin(a * 0.3927) * q; const o = { h: 0, way: 0 }, g = h(X, Z); bankWays(X, Z, g + 0.9, o); if (o.h < g + 0.4 || (o.way && !path)) return false; } return true; };
  const hubs = meetingCamps();
  ok('the four plazas are where they were', JSON.stringify(hubs.map((c) => [c.x, c.z])) === '[[197,556],[478,-403],[-484,-271],[-354,428]]' && hubs.every((c) => clear(c.x, c.z, 15)));
  ok('no bridge\'s end cut away', bridgeList().every((b) => clear(b.ax, b.az, 6, b.timber) && clear(b.bx, b.bz, 6, b.timber))); // (a way\'s path may run on to a timber one: plazaCrossings.js)
  ok('nor anybody\'s house or place', PEOPLE.every((p) => { const q = p.house || p; return clear(q.x, q.z, p.house ? 12 : 4); }));
  let L = 0, hit = 0; for (const c of hubs) for (const kind of ['mine', 'ruin', 'lookout']) for (const s of sitesWithin(kind, c.x, c.z, 420)) { L++; if (!clear(s.x, s.z, 10)) hit++; }
  ok('nor a mine, a ruin or a lookout', L > 5 && !hit, `${L} looked at`);
  ok('far from them the land is not asked twice', wayAside(5000, 5000) === 99 && !onBankWay(0, 0) && far(5000, 5000));
}

/* ---------- how long till you're back up ---------- */
const R = 300, W = 2 * R + 1, SW = RUN * 0.55, NEAR = 260;
for (const hub of meetingCamps()) {
  const H = new Float32Array(W * W), G = new Float32Array(W * W).fill(9);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = h(hub.x + i - R, hub.z + j - R);
  for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; G[k] = Math.hypot(H[k + 1] - H[k - 1], H[k + W] - H[k - W]) / 2; }
  const wet = (k) => H[k] < -1.15, walk = (k) => !wet(k) && G[k] <= 1;
  // from everywhere to the plaza's fire: swimming, walking (slower uphill), dropping down what is too steep to climb
  const D = new Float32Array(W * W).fill(Infinity), B = [], put = (k, t) => { D[k] = t; (B[Math.floor(t * 4)] ||= []).push(k); };
  put(R * W + R, 0);
  for (let c = 0; c < B.length; c++) for (let q = 0; B[c] && q < B[c].length; q++) {
    const k = B[c][q], t = D[k], i = k % W, j = (k / W) | 0;
    if (Math.floor(t * 4) < c || i < 2 || j < 2 || i > W - 3 || j > W - 3) continue;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const m = k + dj * W + di, l = Math.hypot(di, dj); let v = SW;
      if (!wet(m)) { if (!(walk(m) && (walk(k) || wet(k))) && H[k] >= H[m]) continue; v = RUN / (1 + Math.max(0, H[k] - H[m]) / l * 1.3); }
      if (t + l / v < D[m] - 1e-4) put(m, t + l / v);
    }
  }
  let edges = 0, sum = 0, worst = 0, at = '', stuck = 0;
  for (let j = 2; j < W - 2; j++) for (let i = 2; i < W - 2; i++) {
    const k = j * W + i, d = Math.hypot(i - R, j - R);
    if (d > NEAR || !walk(k) || H[k] < 3 || H[k] > 30 || D[k] > d / RUN * 2.2 + 5) continue; // (what one strolls to from the fire; not up in the mountains)
    let p = [1, -1, W, -W].map((o) => k + o).find((m) => !walk(m) && !wet(m) && H[m] < H[k] - 0.8);
    for (let c = 0; p && !walk(p) && !wet(p) && c < 200; c++) { let best = p, most = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const m = p + dj * W + di, g = (H[p] - H[m]) / (Math.hypot(di, dj) || 1); if (g > most) { most = g; best = m; } } if (best === p) break; p = best; }
    if (!p || H[k] - H[p] < 3) continue;
    const X = hub.x + i - R, Z = hub.z + j - R;
    if (X < -470 && Z > 420) continue; // (the mountain across the river from the plaza at (-354, 428): a climb of its own)
    const back = D[p] - D[k]; edges++; if (back === Infinity) { stuck++; continue; } sum += Math.max(0, back); if (back > worst) { worst = back; at = `${X}, ${Z}`; }
  }
  ok(`round the plaza at (${hub.x}, ${hub.z}): off any edge, back up before long`, !stuck && worst < 26 && sum / edges < 15, `${edges} edges, ${(sum / edges).toFixed(0)} s on average, ${worst.toFixed(0)} s at the most (${at})`);
}

/* ---------- what it costs ---------- */
{
  const o = [0, 0, 0]; let t = performance.now(); for (let k = 0; k < 60000; k++) sample(3000 + (k % 300), 3000 + k / 300); const away = performance.now() - t;
  const B0 = { h: 0, way: 0 }; t = performance.now(); for (let k = 0; k < 60000; k++) bankWays(k % 300 - 150, k / 300 + 500, 12, B0); const here = performance.now() - t;
  ok('hardly any time', here < away * 0.35, `${(here / 60).toFixed(2)} µs a point near them, the land itself ${(away / 60).toFixed(2)}`);
  const w = BANK_WAYS[2], [x, z] = mid(w, w[4] * 0.6), s = sample(x, z); groundColor(s, x, z, o); const a = o.slice(); groundColor({ ...s, way: 0 }, x, z, o);
  ok('trodden earth, not the ground about it', Math.abs(a[0] - o[0]) + Math.abs(a[1] - o[1]) + Math.abs(a[2] - o[2]) > 0.1 && biome(s) !== 'sea');
}
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
