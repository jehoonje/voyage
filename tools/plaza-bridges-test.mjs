// The timber bridges by the starting plazas (src/plazaCrossings.js, timberBridge.js, and bridges.js which walks them):
//  - flush with level ground at both ends, nothing of the bank up through the planks, clear of what stands about,
//  - walked at level 1 from every plaza's fire over each of its bridges, by the paths, with the game's own physics,
//  - held by the rails, a jump lands on the planks, one swims under them,
//  - the trail buggy and the scooter drive over, kept in by the rails; a hovercraft passes under a high one,
//  - the gorge by the plaza at (-484, -271): to the mine over the bridge, and down and up the slopes too,
//  - the shape whole, facing outward, the far one light; and what the land costs with all this in it.
//
//   node tools/plaza-bridges-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: () => null, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});

const THREE = await import('three');
const { sample } = await import('../src/world.js');
const S = await import('../src/bridgeSites.js');
const { TRAILS, TIMBER, crossings, crossingAside } = await import('../src/plazaCrossings.js');
const { BANK_WAYS } = await import('../src/bankWays.js');
const { buildTimberWhole, bents, bridgeLow } = await import('../src/timberBridge.js');
const { createBridges } = await import('../src/bridges.js');
const { createPhysics, RUN } = await import('../src/physics.js');
const { createVehicles, VEHICLES } = await import('../src/vehicles.js');
const { ChunkManager, CHUNK } = await import('../src/chunks.js');
const { sitesWithin } = await import('../src/landmarks.js');
const { meetingCamps } = await import('../src/hubs.js');
const { PEOPLE } = await import('../src/folk/people.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const list = S.bridgeList().filter((b) => b.timber), h = (x, z) => sample(x, z).h, name = (b) => `(${b.ax}, ${b.az})`;

/* ---------- where they stand ---------- */
{
  const bad = []; let most = 0;
  for (const b of list) {
    const say = (w) => bad.push(name(b) + ' ' + w);
    for (const [s0, o] of [[0, -1], [b.L, 1]]) for (const v of [-2.2, -1.1, 0, 1.1, 2.2]) {
      for (const d of [0, 1, 2, 4]) { const y = h(...S.fromBridge(b, s0 + o * d, v)), top = o < 0 ? b.ya : b.yb; if (Math.abs(top - y - 0.07) > 0.06) say(`not flush ${(top - y).toFixed(2)} at ${d}, ${v}`); }
      for (let d = 4; d < 18; d += 2) { const g = Math.abs(h(...S.fromBridge(b, s0 + o * (d + 2), v)) - h(...S.fromBridge(b, s0 + o * d, v))) / 2; if (g > 0.6) say(`steep way on ${g.toFixed(2)} at ${o * d}`); }
    }
    let min = Infinity, max = 0; for (let s = 0.6; s < b.L - 0.6; s += 0.4) for (const v of [-2.2, 0, 2.2]) { const c = S.restY(b, s) - h(...S.fromBridge(b, s, v)); min = Math.min(min, c); max = Math.max(max, c); }
    if (min < 0.05) say('ground through it ' + min.toFixed(2)); if (max < 3) say('nothing under it');
    for (let s = 0; s < b.L; s += 0.5) most = Math.max(most, Math.abs(S.restY(b, s + 0.5) - S.restY(b, s)) / 0.5);
    for (const [x, z] of [[b.ax, b.az], [b.bx, b.bz], [b.x, b.z]]) {
      for (const kind of ['mine', 'ruin', 'lookout']) if (sitesWithin(kind, x, z, 9).length) say(kind + ' too close');
      for (const p of PEOPLE) { const q = p.house || p; if (Math.hypot(q.x - x, q.z - z) < 14) say('somebody too close'); }
    }
    if (!meetingCamps().some((c) => Math.hypot(c.x - b.ax, c.z - b.az) < 270)) say('far from a plaza');
  }
  ok(`${list.length} bridges, flush with level ground at both ends, clear of everything`, list.length === TIMBER.length && !bad.length, bad.slice(0, 5).join('; '));
  ok('gentle to walk up', most < 0.36, most.toFixed(2) + ' at the steepest');
  ok('one or more by every plaza', meetingCamps().every((c) => list.some((b) => Math.hypot(c.x - b.ax, c.z - b.az) < 125)));
  ok('no plaza changed by them', meetingCamps().every((c) => { for (let a = 0; a < 16; a++) for (const r of [0, 6, 12]) { const x = c.x + Math.cos(a * 0.3927) * r, z = c.z + Math.sin(a * 0.3927) * r, o = { h: 9.123, way: 0 }; crossings(x, z, o); if (o.h !== 9.123) return false; } return true; }));
}

/* ---------- the ground as it is drawn, and what grows ---------- */
{
  const world = new ChunkManager(new THREE.Scene()), poke = [], grown = [];
  const keys = new Set(), add = (x, z) => keys.add(Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK));
  for (const b of list) for (let s = -6; s <= b.L + 6; s += 6) for (const v of [-8, 0, 8]) add(...S.fromBridge(b, s, v));
  for (const k of keys) { const [i, j] = k.split(',').map(Number); world.build(i, j); }
  for (const c of world.chunks.values()) {
    const p = c.geo.attributes.position.array, X = c.group.position.x, Y = c.group.position.y, Z = c.group.position.z;
    const near = list.filter((b) => Math.hypot(b.x - X, b.z - Z) < b.L + CHUNK * 1.5);
    for (const b of near) {
      for (let i = 0; i < p.length; i += 3) { const [s, v] = S.toBridge(b, p[i] + X, p[i + 2] + Z); if (s > 0.6 && s < b.L - 0.6 && Math.abs(v) < 2.1 && p[i + 1] + Y > S.restY(b, s) + 0.02) poke.push(`${name(b)}@${s.toFixed(1)}`); }
      for (const t of c.trees.values()) { const [s, v] = S.toBridge(b, t.x, t.z); if (s > -5 && s < b.L + 5 && Math.abs(v) < 3.2 && t.y + 9 > S.restY(b, s)) grown.push(`${name(b)}@${s.toFixed(1)} ${t.type}`); }
      for (const q of c.solids) { const [s, v] = S.toBridge(b, q.x, q.z); if ((s < 1 || s > b.L - 1) && s > -5 && s < b.L + 5 && Math.abs(v) < 2.2) grown.push(`${name(b)}@${s.toFixed(1)} solid`); }
    }
    for (const q of c.solids) if (crossingAside(q.x, q.z) < 0.2) grown.push(`on a path ${q.x.toFixed(0)}, ${q.z.toFixed(0)}`);
  }
  ok('the drawn ground stays under every deck', !poke.length, [...new Set(poke)].slice(0, 6).join(' '));
  ok('nothing grows through a deck, on the way onto it or on the paths', !grown.length, grown.slice(0, 6).join(' '));
}

/* ---------- walked, at level 1 ---------- */
const fires = { colliders: () => [] }, bare = { solidsNear: (x, z, out) => { out.length = 0; return out; }, groundAt: () => null };
function game() {
  const br = createBridges(new THREE.Scene()), ph = createPhysics(bare, fires);
  ph.setStatics(() => br.colliders(P.x, P.z)); ph.setCeilings((x, z) => br.ceilingAt(x, z)); ph.setRoofs((x, z) => br.roofsAt(x, z)); ph.setDecks(br);
  const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, pace: 1, runPace: 1 };
  let t = 1000;
  return { br, ph, P,
    put(x, z) { P.x = x; P.z = z; P.y = Math.max(h(x, z), br.standY(x, z) ?? -1.1, -1.1); P.vx = P.vz = P.vy = 0; P.grounded = true; P.swim = false; },
    frame(dt, wx, wz, run) { t += dt; br.update(dt, t, P.x, P.z, 1); br.carry(P); const o = ph.step(P, dt, wx, wz, run); br.feel(P, dt, true, o.impact); return o; } };
}
/** run the way through these points: seconds, and what happened on it */
function run(G, way, { dt = 1 / 30, max = 240 } = {}) {
  const { P } = G; G.put(...way[0]); let t = 0, k = 1, slid = 0, swam = 0, fell = 0, deck = 0, low = P.y;
  while (k < way.length && t < max) {
    const dx = way[k][0] - P.x, dz = way[k][1] - P.z, l = Math.hypot(dx, dz); if (l < 1.2) { k++; continue; }
    G.frame(dt, dx / l, dz / l, true); t += dt; low = Math.min(low, P.y);
    if (P.sliding) slid++; if (P.swim) swam++; if (!P.grounded) fell++; if (P.deck) deck++;
  }
  return { t, there: k === way.length, slid, swam, fell, deck, low };
}
{
  const G = game(), hubs = meetingCamps(), bad = [], times = [];
  for (const b of list) {
    const hub = hubs.slice().sort((p, q) => Math.hypot(p.x - b.ax, p.z - b.az) - Math.hypot(q.x - b.ax, q.z - b.az))[0];
    const trail = TRAILS.find((q) => Math.hypot(q.at(-1)[0] - b.ax, q.at(-1)[1] - b.az) < 1), [bx, bz] = S.fromBridge(b, b.L + 5), [ax, az] = S.fromBridge(b, -5);
    const there = [...(trail ? trail.slice(0, -1) : []), [ax, az], [b.ax, b.az], [b.bx, b.bz], [bx, bz]]; // (one with no path of its own: walked from the near end)
    for (const way of [there, there.slice().reverse()]) { const r = run(G, way); if (!r.there || r.slid || r.swam || r.fell || r.deck < 10) bad.push(`${name(b)} ${JSON.stringify(r)}`); else if (way === there && trail) times.push(`${hub.x}: ${r.t.toFixed(0)} s`); }
  }
  ok('each one walked there and back, never off the ground, never sliding or swimming', !bad.length, bad.slice(0, 3).join('; ') || 'from the fire to over there: ' + times.join(', '));
}
{ // the plaza at (-484, -271) and its mine: over the bridge; and, for whoever is down there, up either side
  const G = game(), over = run(G, [[-489, -275], ...TRAILS[0].slice(1, 3), S.fromBridge(list[0], -4), [-545, -295], ...TRAILS[1].slice(1)]);
  ok('from the fire to the mine at level 1, running', over.there && over.t < 24 && !over.swam && !over.fell, `${over.t.toFixed(0)} s, never lower than ${over.low.toFixed(0)} m`);
  const mid = (w, s) => { const u = Math.min(1, Math.max(0, s / w[4])), t = w[6] * 4 * u * (1 - u); return [w[0] + w[2] * s - w[3] * t, w[1] + w[3] * s + w[2] * t]; }, up = (w) => [0, 0.25, 0.5, 0.75, 1, 1.15].map((q) => mid(w, q * w[4]));
  const near = BANK_WAYS.find((w) => w[0] === -487), far = BANK_WAYS.find((w) => w[0] === -566);
  const down = run(G, [...up(near).reverse(), [-505, -306], [-530, -283], [-550, -262], ...up(far), [-600, -285], [-560, -305]]);
  ok('or down the broad slope, along the floor and up the far one', down.there && !down.slid && !down.swam, `${down.t.toFixed(0)} s`);
}
{ // the rails; a jump; under it
  const b = list[2], G = game(), { P, ph } = G; let side = 0, off = 0;
  for (const q of [-1, 1]) { G.put(...S.fromBridge(b, 4)); for (let k = 0; k < 60 * 12; k++) { const s = S.toBridge(b, P.x, P.z)[0]; if (s > b.L - 3) break; const wx = b.dx * 0.5 + b.dz * q, wz = b.dz * 0.5 - b.dx * q, l = Math.hypot(wx, wz); G.frame(1 / 60, wx / l, wz / l, true); side = Math.max(side, Math.abs(S.toBridge(b, P.x, P.z)[1])); if (!P.deck) off++; } }
  ok('the rails hold whoever runs into them', side < b.walk + 0.03 && !off, side.toFixed(2) + ' m');
  G.put(...S.fromBridge(b, b.L / 2)); const y = P.y; ph.jump(P); let top = 0, n = 0; do { G.frame(1 / 60, 0, 0, false); top = Math.max(top, P.y - y); } while (!P.grounded && ++n < 200);
  ok('a jump lands on the planks', top > 1.5 && Math.abs(P.y - y) < 0.01 && P.deck === 'timber');
  const [x, z] = S.fromBridge(b, b.L / 2, 7); P.x = x; P.z = z; P.y = -1.1; let on = 0; for (let k = 0; k < 60 * 12; k++) { G.frame(1 / 60, -b.dz, b.dx, true); if (P.deck) on++; }
  ok('one swims under it', S.toBridge(b, P.x, P.z)[1] < -5 && !on);
  ok('nothing there moves', b.move.v.every((v) => v === 0) && G.br.bob === 0);
}

ok('a boat goes under the arched one in its middle, not through its legs', !bridgeLow(...S.fromBridge(list[6], list[6].L / 2)) && bridgeLow(...S.fromBridge(list[6], bents(list[6])[1])) && bridgeLow(...S.fromBridge(list[6], 3)) && !bridgeLow(...S.fromBridge(list[2], 14)));

/* ---------- ridden ---------- */
{
  const { models } = await import('../src/glb.js'); models.make = () => new THREE.Group(); models.parts = () => []; models.has = () => true;
  const br = createBridges(new THREE.Scene()), P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, face: 0, grounded: true };
  const v = createVehicles({ scene: new THREE.Scene(), P, progress: { state: { lvl: 9, craft: {} }, toast: noop, gain: noop }, world: bare, fires, fx: { splash: noop, smoke: noop } });
  v.setGate((x, z, y) => br.gate(x, z, y)); v.setDecks((x, z, y) => br.rideAt(x, z, y));
  const bad = [], wide = [];
  const go = (kind, b, veer, back = false) => {
    if (v.riding) v.dismount(); const dir = back ? -1 : 1, s0 = back ? b.L + 6 : -6; [P.x, P.z] = S.fromBridge(b, s0); P.y = h(P.x, P.z); P.face = Math.atan2(b.dx * dir, b.dz * dir); P.swim = false;
    v.summon(kind); const r = v.vehicle; if (!r) return 'not called'; [r.x, r.z] = S.fromBridge(b, s0); r.hdg = P.face; r.y = h(r.x, r.z) + 0.02; v.board(r); let side = 0;
    for (let k = 0; k < 60 * 40; k++) {
      const [s, q] = S.toBridge(b, r.x, r.z); if (back ? s < -4 : s > b.L + 4) { wide.push(side); return ''; }
      const on = s > 2 && s < b.L - 2; if (on) { side = Math.max(side, Math.abs(q)); if (Math.abs(r.y - S.restY(b, s)) > 1) return `at ${r.y.toFixed(1)} over a deck at ${S.restY(b, s).toFixed(1)}`; }
      const w = on ? veer : -q * 0.4, wx = b.dx * dir + b.dz * w, wz = b.dz * dir - b.dx * w, l = Math.hypot(wx, wz); v.update(1 / 60, k * 16.7, { x: wx / l, z: wz / l, mag: 1 });
    }
    return 'stuck at ' + S.toBridge(b, r.x, r.z).map((q) => q.toFixed(1)) + ' ' + r.lastReason;
  };
  for (const b of list) for (const [kind, veer, back] of [['buggy', 0, false], ['buggy', 0, true], ['buggy', 0.12, false], ['scooter', 0, false], ['hover', 0, true]]) { const r = go(kind, b, veer, back); if (r) bad.push(`${kind} ${name(b)}${back ? ' back' : ''}${veer ? ' veering' : ''}: ${r}`); }
  ok('the buggy, the scooter and the hovercraft drive over each, there and back', !bad.length, bad.slice(0, 5).join('; '));
  ok('and stay within the rails', Math.max(...wide) < S.bridgeList().at(-1).half - 0.6, Math.max(...wide).toFixed(2) + ' m');
  { const b = list[0]; go('buggy', b, 0); const r = v.vehicle; [r.x, r.z] = S.fromBridge(b, b.L / 2, 0.9); r.y = S.restY(b, b.L / 2); r.spd = 0; v.dismount(); const [s, q] = S.toBridge(b, P.x, P.z);
    ok('stepping off on it, one stands on the planks', Math.abs(P.y - S.restY(b, s)) < 0.05 && Math.abs(q) < b.half && !P.swim, `${q.toFixed(1)} m off the middle`); }
  ok('under a high one a hovercraft passes, in under a low end it does not', br.gate(...S.fromBridge(list[2], list[2].L / 2), 0.26) === '' && br.gate(...S.fromBridge(list[6], 4), 0.26) === 'rail' && br.gate(...S.fromBridge(list[6], list[6].L / 2), 0.26) === '');
}

/* ---------- the shape; the cost ---------- */
{
  let bad = 0, flip = 0; const near = [], far = [];
  for (const b of list) for (const light of [false, true]) {
    const g = buildTimberWhole(b, { far: light, snow: 1, ground: (s, v) => h(...S.fromBridge(b, s, v)) }), p = g.position, n = g.normal, ix = g.index; (light ? far : near).push(ix.length / 3);
    for (const a of [p, n, g.uv, g.color, g.move]) for (const v of a) if (!Number.isFinite(v)) bad++;
    for (let i = 0; i < ix.length; i += 3) {
      const [a, c, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], e = [0, 1, 2].map((k) => p[c + k] - p[a + k]), f = [0, 1, 2].map((k) => p[d + k] - p[a + k]);
      const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...x); if (l > 1e-8 && x.reduce((s, q, k) => s + q * n[a + k], 0) / l < 0.5) flip++;
    }
    if (!light) for (const s of bents(b)) if (s < 3 || s > b.L - 3) bad++;
  }
  ok('the shape is whole and faces outward', !bad && !flip, `${bad} bad, ${flip} turned`);
  ok('light: fewer triangles than a rope bridge, far off a fraction', Math.max(...near) < 9000 && near.every((v, i) => far[i] < v / 3), `near ${Math.min(...near)}–${Math.max(...near)}, far ${Math.min(...far)}–${Math.max(...far)}`);
  const o = { h: 10, way: 0 }; let t = performance.now(); for (let k = 0; k < 200000; k++) { o.h = 10; o.way = 0; crossings(k % 400 - 200, k / 500 + 400, o); } const here = (performance.now() - t) / 200; t = performance.now(); for (let k = 0; k < 60000; k++) sample(3000 + (k % 300), 3000 + k / 300); const land = (performance.now() - t) / 60;
  ok('hardly any time', here < land * 0.25, `${here.toFixed(2)} µs a point near them, the land itself ${land.toFixed(2)}`);
}
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
