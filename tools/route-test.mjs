// The arrow of the early goals leads along a way one can walk (src/route.js): from every plaza to what lies near it, followed
// step by step as somebody new would, with no wall to climb, no edge to fall from, and round by the bridges.
//   node tools/route-test.mjs
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { meetingCamps } = await import('../src/hubs.js'), { sample } = await import('../src/world.js'), { sitesWithin } = await import('../src/landmarks.js'), { bridgeList, bridgesAt, toBridge, HALF, RAMP } = await import('../src/bridgeSites.js');
const { createRoute, ahead, straight, STEEP } = await import('../src/route.js');
let bad = 0, n = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const deck = (x, z) => { for (const b of bridgesAt(x, z)) { const b_ = b.ax === undefined ? bridgeList()[b] : b, [s, v] = toBridge(b_, x, z); if (s > -RAMP && s < b_.L + RAMP && Math.abs(v) < (b_.half || HALF) + 0.6) { const y = b_.ya + (b_.yb - b_.ya) * Math.max(0, Math.min(1, s / b_.L)); return s < 0 ? b_.ga + (y - b_.ga) * (1 + s / RAMP) : s > b_.L ? b_.gb + (y - b_.gb) * (1 - (s - b_.L) / RAMP) : y; } } return null; };
const H = (x, z) => sample(x, z).h, land = { h: H, bridges: bridgeList(), deck }, top = (x, z) => Math.max(H(x, z), deck(x, z) ?? -99);
const find = (l, a, b) => { const R = createRoute(l, a, b); let c = 0; while (!R.step(60)) c++; return { path: R.path, steps: c, seen: R.seen }; };

/* ---------- made-up ground ---------- */
{ const wall = { h: (x, z) => (Math.abs(x - 50) < 6 && Math.abs(z) < 60 ? 20 : 0), slick: () => false, bridges: [] }, a = { x: 0, z: 0 }, b = { x: 100, z: 0 }, r = find(wall, a, b);
  ok('round a wall, not over it', r.path.whole && r.path.every((p) => wall.h(p.x, p.z) === 0) && r.path.some((p) => Math.abs(p.z) >= 60) && !straight(wall, a, b));
  const gorge = { h: (x) => (Math.abs(x - 50) < 10 ? -9 : 5), bridges: [{ ax: 38, az: 40, bx: 62, bz: 40, L: 24 }] }, g = find(gorge, a, b); ok('over the bridge, where the ground is cut in two', g.path.whole && g.path.some((p) => Math.abs(p.z - 40) < 1) && g.path.every((p) => gorge.h(p.x) > 0 || Math.abs(p.z - 40) < 0.1));
  const none = find({ ...gorge, bridges: [], h: (x, z) => (Math.hypot(x - 100, z) < 40 && Math.hypot(x - 100, z) > 25 ? 40 : 0) }, a, b); ok('no way in: as near as one can get, and it says so', none.path.whole === false && none.seen <= 26000);
  const hill = { h: (x) => x * 0.6, bridges: [] }; ok('a snowy slope that slips is no way', find(hill, a, b).path.whole && !find({ ...hill, h: (x, z) => (Math.hypot(x - 100, z) < 60 ? 60 - Math.hypot(x - 100, z) * 0.6 : 0) , slick: () => true }, a, b).path.whole); }

/* ---------- from the plazas ---------- */
for (const c of meetingCamps()) {
  const why = []; let most = 0, wet = 0, m = 0;
  const list = ['mine', 'lookout', 'ruin'].flatMap((kind) => sitesWithin(kind, c.x, c.z, 900).slice(0, 3).map((s) => ({ kind, s })));
  for (const { kind, s } of list) {
    const off = kind === 'mine' ? 6.5 : 0, to = { x: s.x + Math.sin(s.face || 0) * off, z: s.z + Math.cos(s.face || 0) * off }, r = find(land, { x: c.x + 6, z: c.z }, to); most = Math.max(most, r.seen);
    if (!r.path.whole) { why.push(`${kind} ${s.key}: no way`); continue; }
    const p = { x: c.x + 6, z: c.z }; let far = 0, steep = 0; // now after the arrow, 1.6 m at a time
    for (let k = 0; k < 1600; k++) { const A = ahead(land, r.path, p); far = Math.max(far, A.off); const t = A.last ? to : A, d = Math.hypot(t.x - p.x, t.z - p.z); if (A.last && d < 10) break; const h0 = top(p.x, p.z); p.x += (t.x - p.x) / d * Math.min(1.6, d); p.z += (t.z - p.z) / d * Math.min(1.6, d); const h1 = top(p.x, p.z); if (h0 > -1 && h1 > -1) steep = Math.max(steep, Math.abs(h1 - h0) / 1.6); else wet += 1.6; m += 1.6; }
    if (Math.hypot(to.x - p.x, to.z - p.z) > 12) why.push(`${kind} ${s.key}: never there`); if (steep > 2) why.push(`${kind} ${s.key}: ${steep.toFixed(1)} steep`); if (far > 30) why.push(`${kind} ${s.key}: ${far.toFixed(0)} m off the way`);
  }
  ok(`from the plaza at (${c.x}, ${c.z}): ${list.length} places, each walked to after the arrow`, list.length > 3 && !why.length, why.join(', ') || `${Math.round(m)} m, ${Math.round(wet)} of it swum, at most ${most} squares`);
}
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
