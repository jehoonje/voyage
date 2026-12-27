// Headless checks for the rope bridges (src/bridgeSites.js, bridgeShape.js, bridges.js):
// (The timber ones by the plazas: tools/plaza-bridges-test.mjs.)
//  - where they hang: within 10 km of the middle, both ends on firm level ground, a deep gorge between, clear of mines,
//    ruins, treehouses, camps, hunting grounds and autumn walks; the ground as it is drawn never comes up through the deck,
//  - walked with the game's own physics, there and back, at 60 and at 20 frames a second, in fair weather and a storm:
//    the feet always on the planks as they lie, between the ropes whatever the stick says, and off at the far end,
//  - a jump comes down on the planks; a jump over the ropes is a fall into the gorge; under it nothing is in the way,
//  - the sway: the same for everyone at the same moment, dying away once you are off, never past what ropes allow,
//  - the shape: nothing missing, the far one light, everything faced outward.
//
//   node tools/bridges-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});

const THREE = await import('three');
const { sample, biome } = await import('../src/world.js');
const S = await import('../src/bridgeSites.js');
const { buildWhole } = await import('../src/bridgeShape.js');
const { createBridges, windMove } = await import('../src/bridges.js');
const { createPhysics } = await import('../src/physics.js');
const { ChunkManager, CHUNK } = await import('../src/chunks.js');
const { sitesWithin } = await import('../src/landmarks.js');
const { campsNear } = await import('../src/hubs.js');
const { zonesNear } = await import('../src/zones.js');
const { walkAt } = await import('../src/walks.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const list = S.bridgeList().filter((b) => !b.timber), h = (x, z) => sample(x, z).h;

/* ---------- where they hang ---------- */
{
  const bad = [];
  let deep = Infinity, far = 0;
  for (const b of list) {
    const say = (w) => bad.push(b.i + ': ' + w);
    far = Math.max(far, Math.hypot(b.ax, b.az), Math.hypot(b.bx, b.bz));
    if (Math.abs(b.ya - b.yb) > 0.07 * b.L) say('ends not level');
    for (const [x, z, o] of [[b.ax, b.az, -1], [b.bx, b.bz, 1]]) {
      const s = sample(x, z), k = biome(s); if (s.h < 2.6 || k === 'beach' || k === 'sea' || k === 'river' || k === 'swamp') say('soft ground ' + k);
      for (let r = 0; r < 14; r += 2) { const g = Math.abs(h(x + b.dx * o * (r + 2), z + b.dz * o * (r + 2)) - h(x + b.dx * o * r, z + b.dz * o * r)) / 2; if (g > 0.75) say('steep way on ' + g.toFixed(2)); }
      for (const kind of ['mine', 'ruin', 'lookout']) if (sitesWithin(kind, x, z, 30).length) say(kind + ' too close');
      if (campsNear(x, z, 60).length) say('camp too close'); if (zonesNear(x, z, 20).length) say('hunting ground'); if (walkAt(x, z)) say('autumn walk');
    }
    let max = 0, min = Infinity;
    for (let s = 0.5; s < b.L; s += 0.5) for (const v of [-0.95, 0, 0.95]) { const c = S.restY(b, s) - h(...S.fromBridge(b, s, v)); max = Math.max(max, c); if (s > 1 && s < b.L - 1) min = Math.min(min, c); }
    if (min < 0.3) say('ground through the deck ' + min.toFixed(2)); deep = Math.min(deep, max);
    for (const [p, q] of [[b.ya, b.ga], [b.yb, b.gb]]) if ((p - q) / S.RAMP > 0.55 || q > p) say('ramp ' + ((p - q) / S.RAMP).toFixed(2));
  }
  ok(`${list.length} bridges on firm, level, clear ground`, !bad.length, bad.join('; '));
  ok('all within 10 km of the middle', far < 10000, (far / 1000).toFixed(1) + ' km');
  ok('every gorge at least 25 m deep', deep > 25, deep.toFixed(0) + ' m');
}

/* ---------- the ground as it is drawn (the chunks' own mesh, cliffs pushed out), and what grows ---------- */
{
  const world = new ChunkManager(new THREE.Scene()), poke = [], grown = [];
  for (const b of list) {
    const keys = new Set();
    for (let s = -6; s <= b.L + 6; s += 6) for (const v of [-8, 0, 8]) { const [x, z] = S.fromBridge(b, s, v); keys.add(Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK)); }
    for (const k of keys) { const [i, j] = k.split(',').map(Number); world.build(i, j); }
    for (const k of keys) {
      const c = world.chunks.get(k), p = c.geo.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) { const [s, v] = S.toBridge(b, p[i] + c.group.position.x, p[i + 2] + c.group.position.z); if (s > 0.6 && s < b.L - 0.6 && Math.abs(v) < 1.6 && p[i + 1] + c.group.position.y > S.restY(b, s) - 0.12) poke.push(`${b.i}@${s.toFixed(1)}`); }
      for (const t of c.trees.values()) { const [s, v] = S.toBridge(b, t.x, t.z); if (s > -5 && s < b.L + 5 && Math.abs(v) < 2 && t.y + 9 > S.restY(b, s)) grown.push(`${b.i}@${s.toFixed(1)} ${t.type}`); }
      for (const q of c.solids) { const [s, v] = S.toBridge(b, q.x, q.z); if ((s < 1 || s > b.L - 1) && s > -4.5 && s < b.L + 4.5 && Math.abs(v) < 1.2) grown.push(`${b.i}@${s.toFixed(1)} solid`); }
    }
    for (const k of keys) { const c = world.chunks.get(k); c.group.clear(); } world.chunks.clear();
  }
  ok('the drawn ground stays under every deck', !poke.length, poke.slice(0, 6).join(' '));
  ok('no tree, rock or cactus through a deck or in the way onto it', !grown.length, grown.slice(0, 6).join(' '));
}

/* ---------- walked ---------- */
const fires = { colliders: () => [] }, bare = { solidsNear: (x, z, out) => { out.length = 0; return out; }, groundAt: () => null };
function game() {
  const br = createBridges(new THREE.Scene()), ph = createPhysics(bare, fires);
  ph.setStatics(() => br.colliders(P.x, P.z)); ph.setCeilings((x, z) => br.ceilingAt(x, z)); ph.setRoofs((x, z) => br.roofsAt(x, z)); ph.setDecks(br);
  const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false };
  let t = 1000;
  return { br, ph, P, get t() { return t; },
    put(b, s, v = 0) { [P.x, P.z] = S.fromBridge(b, s, v); P.y = br.standY(P.x, P.z) ?? Math.max(h(P.x, P.z), -1.1); P.vx = P.vz = P.vy = 0; P.grounded = true; P.swim = false; },
    frame(dt, wx, wz, run, gust = 1) { t += dt; br.update(dt, t, P.x, P.z, gust); br.carry(P); const o = ph.step(P, dt, wx, wz, run); br.feel(P, dt, true, o.impact); return o; } };
}
{
  const off = [], out = [], slow = []; let gap = 0, big = 0, side = 0, times = [];
  for (const b of list) for (const [dt, back, run, gust, veer] of [[1 / 60, false, false, 1, 0], [1 / 60, true, true, 2.2, 0.55], [1 / 20, false, true, 1, -0.55]]) {
    const G = game(), { P, br } = G, dir = back ? -1 : 1; G.put(b, back ? b.L + 5 : -5);
    let k = 0, done = false; const max = Math.ceil((b.L + 14) / (run ? 3 : 1.5) / dt);
    for (; k < max && !done; k++) {
      const [s] = S.toBridge(b, P.x, P.z), steer = s > 2 && s < b.L - 3 ? veer * Math.sin(k * dt * 0.4) : 0; // (veering into the ropes all the way over)
      let wx = b.dx * dir + b.dz * steer, wz = b.dz * dir - b.dx * steer;
      if (!steer) { const [, v] = S.toBridge(b, P.x, P.z); wx -= b.dz * v * 0.6; wz += b.dx * v * 0.6; }
      const l = Math.hypot(wx, wz); G.frame(dt, wx / l, wz / l, run, gust);
      const [s1, v1] = S.toBridge(b, P.x, P.z);
      if (s1 > 0.3 && s1 < b.L - 0.3) {
        const top = S.deckAt(b, b.move, s1, v1);
        if (top === null || !P.grounded) { off.push(`${b.i} s${s1.toFixed(1)} v${v1.toFixed(2)}`); break; }
        gap = Math.max(gap, Math.abs(P.y - top)); side = Math.max(side, Math.abs(v1 - S.sway(b.move, s1 / b.L)));
        big = Math.max(big, Math.abs(S.heave(b, b.move, s1 / b.L)));
        if (!br.on) out.push(b.i);
      }
      done = back ? s1 < -3.5 : s1 > b.L + 3.5;
    }
    if (!done) slow.push(`${b.i}${back ? ' back' : ''} at ${S.toBridge(b, P.x, P.z).map((q) => q.toFixed(1))}`); else if (!veer) times.push((k * dt).toFixed(0));
    if (done && Math.abs(P.y - h(P.x, P.z)) > 0.05) off.push(b.i + ' not on the ground after');
  }
  ok('every bridge walked across, there and back', !slow.length && !off.length, [...slow, ...off].slice(0, 5).join('; ') || 'at a walk: ' + times.join(' ') + ' s');
  ok('the feet on the planks every frame (within 1 mm)', gap < 0.001, (gap * 1000).toFixed(2) + ' mm');
  ok('held between the ropes whatever the stick says', side < S.WALK + 0.03, side.toFixed(2) + ' m');
  ok('known to be on it all the way', !out.length);
  ok('the planks give under you, but not wildly', big > 0.08 && big < 0.8, big.toFixed(2) + ' m at most');
}
{ // a jump comes down on it; the bridge answers, and swings itself out
  const b = list[1], G = game(), { P, ph } = G; G.put(b, b.L * 0.3);
  for (let k = 0; k < 60; k++) G.frame(1 / 60, 0, 0, false, 0);
  const at = () => S.heave(b, b.move, 0.3), still = at(); ph.jump(P); let top = 0, k = 0;
  do { G.frame(1 / 60, 0, 0, false, 0); top = Math.max(top, P.y - S.restY(b, b.L * 0.3)); } while (!P.grounded && ++k < 200);
  let lo = 0, hi = -1, prev = P.y, jolt = 0; for (let i = 0; i < 90; i++) { G.frame(1 / 60, 0, 0, false, 0); lo = Math.min(lo, at() - still); hi = Math.max(hi, at() - still); jolt = Math.max(jolt, Math.abs(P.y - prev)); prev = P.y; }
  ok('a jump on it lands on it, and it bounces', top > 1.4 && G.br.on && lo < -0.05 && hi > 0.01 && lo > -0.5, `down ${(-lo * 100).toFixed(0)} cm, up ${(hi * 100).toFixed(0)} cm`);
  ok('without a jolt (under 5 cm a frame)', jolt < 0.05, (jolt * 100).toFixed(1) + ' cm');
  P.x += 400; let n = 0; while (b.live && n < 60 * 90) { G.frame(1 / 60, 0, 0, false, 0); n++; }
  ok('left alone, it swings itself still', !b.live && Math.abs(at()) < 0.01, (n / 60).toFixed(0) + ' s');
}
{ // over the ropes: down into the gorge
  const b = list[1], G = game(), { P, ph } = G; let mid = 0; for (let s = 5; s < b.L - 5; s++) if (S.restY(b, s) - h(...S.fromBridge(b, s, 0)) > S.restY(b, mid || 5) - h(...S.fromBridge(b, mid || 5, 0))) mid = s; // (over the deepest of it)
  G.put(b, mid, 0.5); const from = P.y;
  let fell = false; ph.jump(P); for (let k = 0; k < 60 * 8; k++) { G.frame(1 / 60, b.dz, -b.dx, true); if (from - P.y > 25) fell = true; if (fell && (P.swim || P.grounded)) break; }
  ok('a jump over the ropes is a fall into the gorge', fell && !G.br.on && (P.swim || Math.abs(P.y - h(P.x, P.z)) < 0.1), `${(from - P.y).toFixed(0)} m down, ${P.swim ? 'into the river' : 'on the ground'}`);
  // and swimming the river right under it, nothing is overhead
  const [x, z] = S.fromBridge(b, mid); let stuck = 0; P.x = x + b.dz * 6; P.z = z - b.dx * 6; P.y = -1.1; P.vx = P.vz = P.vy = 0;
  for (let k = 0; k < 60 * 14; k++) { G.frame(1 / 60, -b.dz, b.dx, true); if (G.br.on) stuck++; }
  ok('under it nothing is in the way', S.toBridge(b, P.x, P.z)[1] < -4 && !stuck, 'v ' + S.toBridge(b, P.x, P.z)[1].toFixed(1));
  ok('a wire through the deck is stopped, one beside it is not', G.br.crosses(x, S.restY(b, mid) - 8, z, x + b.dx * 4, S.restY(b, mid) + 8, z + b.dz * 4) && !G.br.crosses(x + b.dz * 5, 5, z - b.dx * 5, x + b.dz * 6, 60, z - b.dx * 6));
}
{ // from the side, at the deck's height: the net is a wall; from above, onto the planks
  const b = list[1], G = game(), { P } = G; G.put(b, b.L / 2, 0); const y = S.restY(b, b.L / 2);
  [P.x, P.z] = S.fromBridge(b, b.L / 2, 2.2); P.y = y + 0.9; P.grounded = false; P.jumping = true; P.vx = -b.dz * 6; P.vz = b.dx * 6; P.vy = 0;
  let inside = false; for (let k = 0; k < 40; k++) { G.frame(1 / 60, -b.dz, b.dx, true); if (G.br.on) inside = true; }
  ok('flung at its side: the net stops you', !inside && P.y < y - 3);
  [P.x, P.z] = S.fromBridge(b, b.L / 2, 0.2); P.y = y + 22; P.vx = P.vz = P.vy = 0; P.grounded = false; P.swim = false;
  let hit = 0; for (let k = 0; k < 200 && !hit; k++) hit = G.frame(1 / 30, 0, 0, false).impact;
  ok('fallen onto from above: it catches you', G.br.on && hit > 25, `at ${hit.toFixed(0)} m/s`);
}
{ // on the wing: down onto the planks; and at its side, along it instead of through
  globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {}, visibilityState: 'visible' }; globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { createGlider } = await import('../src/glider.js');
  const b = list[1], G = game(), { P, br } = G; Object.assign(P, { riding: false, jumpReach: 2 });
  const gl = createGlider({ scene: new THREE.Scene(), P, progress: { state: { lvl: 20 } }, models: { make: () => new THREE.Group() }, fx: { splash() {}, smoke() {} }, deck: br });
  G.put(b, b.L / 2); ok('standing on it or in a jump the wing stays shut (a second press is the flash jump)', !gl.canDeploy() && (() => { P.grounded = false; P.y += 1.7; return !gl.canDeploy(); })());
  [P.x, P.z] = S.fromBridge(b, b.L * 0.35, 0); P.y = S.restY(b, b.L * 0.35) + 6; P.vy = -7; P.grounded = false; P.face = Math.atan2(b.dx, b.dz);
  const open = gl.deploy(); let k = 0; for (; gl.active && k < 600; k++) { br.update(1 / 60, k / 60, P.x, P.z, 1); gl.update(1 / 60, k * 16.7, null, false); }
  const top = br.standY(P.x, P.z);
  ok('a wing comes down onto the planks', open && top !== null && Math.abs(P.y - top) < 0.01, `after ${(k / 60).toFixed(1)} s`);
  [P.x, P.z] = S.fromBridge(b, b.L / 2, 9); P.y = S.restY(b, b.L / 2) + 1.5; P.vx = P.vz = 0; P.vy = -4; P.grounded = false; { const [ax, az] = S.fromBridge(b, b.L / 2, 0); P.face = Math.atan2(ax - P.x, az - P.z); } gl.deploy();
  let thru = 0, near = 9; for (k = 0; gl.active && k < 240; k++) { br.update(1 / 60, k / 60, P.x, P.z, 1); gl.update(1 / 60, k * 16.7, null, false); const [s, v] = S.toBridge(b, P.x, P.z), y = S.restY(b, Math.max(0, Math.min(b.L, s))); if (s > 0 && s < b.L) { near = Math.min(near, v); if (Math.abs(v) < 0.9 && P.y < y - 0.6 && P.y + 2.4 > y) thru++; } }
  ok('flown at its side: along it, not through', !thru && near < 2, `${near.toFixed(1)} m off its middle`);
  gl.reset();
}
{ // the wingsuit (main.js gives it the planks as ground, and the deck's side): from above it lands on them, at its side it goes along
  const { flySuit, opened } = await import('../src/wingsuitFlight.js');
  const b = list[4], { br, P } = game(); [P.x, P.z] = S.fromBridge(b, b.L / 2, 0); P.y = 500; br.update(1 / 60, 1, P.x, P.z, 1);
  const world = { ground: (x, z, y = -1e9) => Math.max(sample(x, z).h, br.floorAt(x, z, y, 0.1) ?? -1e9), sea: () => 0, clear(o) { const q = br.bump(o.x, o.z, o.y, 1.35); if (!q) return null; o.x = q[2]; o.z = q[3]; return [q[0], q[1]]; } };
  let landed = 0, n = 0, thru = 0, m = 0;
  for (const look of [-1, -0.5, 0]) for (const v of [20, 45]) { n++; const [x, z] = S.fromBridge(b, b.L * 0.3, 0), o = opened(x, S.restY(b, b.L * 0.3) + (look ? 6 : 1.5), z, Math.atan2(b.dx, b.dz), v, -9, false); let r = null; for (let k = 0; k < 400 && !r; k++) { br.update(1 / 60, k / 60, o.x, o.z, 1); r = flySuit(o, 1 / 60, { x: b.dx, z: b.dz, look, bar: false }, world); } const top = br.standY(o.x, o.z); if (r && !r.water && top !== null && Math.abs(o.y - top) < 0.6) landed++; }
  ok('a wingsuit comes down onto the planks', landed >= n - 1, `${landed} of ${n}`); // (one may fly on past the end)
  for (const dy of [-3, -1.6, -1.2, -0.9, -0.6]) for (const v of [25, 60, 85]) for (const side of [-1, 1]) { m++; const [x, z] = S.fromBridge(b, b.L / 2, side * 25), o = opened(x, S.restY(b, b.L / 2) + dy, z, Math.atan2(-b.dz * -side, b.dx * -side), v, 0, false); { const [ax, az] = S.fromBridge(b, b.L / 2, 0); o.hdg = Math.atan2(ax - x, az - z); } o.pitch = 0;
    for (let k = 0; k < 90; k++) { br.update(1 / 60, k / 60, o.x, o.z, 1); const r = flySuit(o, 1 / 60, { x: 0, z: 0, look: 0, bar: false }, world), [s2, v2] = S.toBridge(b, o.x, o.z), top = S.restY(b, Math.max(0, Math.min(b.L, s2))); if (r) break; if (Math.abs(v2) < 0.8 && s2 > 0 && s2 < b.L && o.y < top - 0.7 && o.y + 1.3 > top) { thru++; break; } } }
  ok('…and at its side goes along it or under, never through', !thru, `${thru} of ${m}`);
}
{ // someone else on it
  const b = list[1], G = game(); G.put(b, 5); for (let k = 0; k < 30; k++) G.frame(1 / 60, 0, 0, false);
  const [x, z] = S.fromBridge(b, b.L / 2), q = { x, z, y: S.restY(b, b.L / 2) - 0.25 }; let far = 0;
  for (let k = 0; k < 90; k++) { G.frame(1 / 60, 0, 0, false); q.y = S.restY(b, b.L / 2) - 0.25; G.br.peer('p1', q, 3, 1 / 60); far = Math.max(far, Math.abs(q.y - G.br.standY(x, z))); }
  ok('another player stands on the planks as they hang here, and weighs on them', far < 0.001 && S.heave(b, b.move, 0.5) < -0.08, (S.heave(b, b.move, 0.5) * 100).toFixed(0) + ' cm');
  const low = { x, z, y: 2 }; G.br.peer('p2', low, 3, 1 / 60); ok('one swimming below is left alone', low.y === 2);
}
{ // the wind's part: a sum of the shared clock, the same for all
  const a = S.stillness(), c = S.stillness(); let same = true, wide = 0, fast = 0;
  for (const b of list) { let was = null; for (let t = 1.79e9; t < 1.79e9 + 120; t += 1 / 30) { windMove(b, t, 2.2, a); windMove(b, t, 2.2, c); if (JSON.stringify(a) !== JSON.stringify(c)) same = false; const s = S.sway(a, 0.5); wide = Math.max(wide, Math.abs(s)); if (was !== null) fast = Math.max(fast, Math.abs(s - was) * 30); was = s; } }
  ok('the wind swings it the same for everyone, a storm no more than 70 cm to the side', same && wide > 0.1 && wide < 0.7, `${wide.toFixed(2)} m, ${fast.toFixed(2)} m/s`);
}

/* ---------- the shape ---------- */
{
  let bad = 0, flip = 0, near = [], far = [];
  for (const b of list) for (const light of [false, true]) {
    const g = buildWhole(b, { far: light, ground: (s, v) => h(...S.fromBridge(b, s, v)) }), p = g.position, n = g.normal, ix = g.index;
    (light ? far : near).push(ix.length / 3);
    for (const a of [p, n, g.uv, g.color, g.move]) for (const v of a) if (!Number.isFinite(v)) bad++;
    for (let i = 0; i < ix.length; i += 3) {
      const [a, c, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], e = [0, 1, 2].map((k) => p[c + k] - p[a + k]), f = [0, 1, 2].map((k) => p[d + k] - p[a + k]);
      const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...x);
      if (l > 1e-8 && x.reduce((s, q, k) => s + q * (n[a + k] + n[c + k] + n[d + k]), 0) / l < -0.05) flip++;
    }
  }
  ok('the shape is whole and faces outward', !bad && !flip, `${bad} bad, ${flip} turned`);
  ok('far off it is a twelfth of the triangles or less', Math.max(...near) < 30000 && near.every((v, i) => far[i] < v / 12), `near ${Math.min(...near)}–${Math.max(...near)}, far ${Math.min(...far)}–${Math.max(...far)}`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
