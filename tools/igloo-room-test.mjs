// Homes, 1.2: inside an igloo the snow is solid overhead too (a jump, even the highest with the air jump on top, stops
// under the blocks, and nobody leaves but by the door), and the camera stays in the room (never in a block or out past
// one); no plot goes inside the metasequoia avenue; and a plot may go on a gentle hillside or a broad ridge (only what
// the home stands on has to be even enough: its plinth, or the igloo's buried course), steep ground still turned away.
//   node tools/igloo-room-test.mjs
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener = noop;

const THREE = await import('three');
const { createHomes, groundCheck, PLOT_R, inAvenue } = await import('../src/homes.js');
const { place, unstable, enclosure, nextSlots, encodeBlocks, footprint, BL, ENTRANCE, entranceSpan } = await import('../src/iglooBlocks.js');
const { createPhysics, jumpFor } = await import('../src/physics.js');
const { sample } = await import('../src/world.js');
const { featuredWalks, walkAt } = await import('../src/walks.js');

let n = 0, bad = 0; globalThis.DBG = process.env.DBG;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

/* ---------- an igloo, built by the help, with its porch ---------- */
const d = [];
for (let g = 0; g < 260 && !enclosure(d).closed; g++) {
  const s = nextSlots(d); if (!s.slots.length) break;
  const b = s.slots[0], r = place(d, { x: b.x, z: b.z, y: b.y, yaw: b.yaw });
  if (!r.ok) break; d.push(r.b); if (unstable(d).length) break;
}
const shape = encodeBlocks(d, { entrance: true });
const top = Math.max(...d.map((b) => b.y));
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true };
// somewhere on dry land and level under the dome (as a plot for an igloo is), turned
let IX = 0, IZ = 0; const FACE = 0.7;
for (let i = 0; i < 4000; i++) {
  const x = 37 + (i % 60) * 23, z = -31 + Math.floor(i / 60) * 23;
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 25; k++) { const a = k * 2.4, r = Math.sqrt(k / 25) * 3.6, h = sample(x + Math.sin(a) * r, z + Math.cos(a) * r).h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
  if (lo > 3 && hi - lo < 0.2) { IX = x; IZ = z; break; }
}
const progress = { state: { igloo: { x: IX, z: IZ, face: FACE, shape, done: true } }, touch: noop, toast: noop, gain: noop, count: () => 0, addBuff: noop };
const homes = createHomes({ scene: new THREE.Scene(), world: { treesWithin: () => [], solidsNear: noop }, P, progress, fx: { smoke: noop } });
homes.restore();
const rec = homes.igloo;
ok('the igloo is up', !!rec && rec.shape === shape && enclosure(d).closed, `${d.length} blocks, top course at ${top.toFixed(2)} m`);

const c = Math.cos(FACE), s = Math.sin(FACE);
const toWorld = (lx, lz) => [IX + lx * c + lz * s, IZ - lx * s + lz * c];
const toLocal = (x, z) => { const dx = x - IX, dz = z - IZ; return [dx * c - dz * s, dx * s + dz * c]; };
const span = entranceSpan(d), baseR = Math.max(...d.filter((b) => b.y < 0.1).map((b) => Math.hypot(b.x, b.z)));
const inRoom = (x, z) => { const [lx, lz] = toLocal(x, z); return Math.hypot(lx, lz) < baseR - BL.D / 2 + 0.05 || (Math.abs(lx) < ENTRANCE.w / 2 + 0.05 && lz > 0); };
const polys = d.map((b) => ({ y: b.y, p: footprint(b, 0) }));
const inside = (p, x, z) => { for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][0] - p[j][0]) * (z - p[j][1]) - (p[i][1] - p[j][1]) * (x - p[j][0]) < 0) return false; return true; };
/** is (x, y, z) in a block (as drawn, no margin) */
const inBlock = (x, y, z) => {
  const [lx, lz] = toLocal(x, z), ly = y - rec.y;
  if (lz > span.z0 && lz < span.front && Math.abs(lx) < ENTRANCE.w / 2 + ENTRANCE.wall && ly < ENTRANCE.h + ENTRANCE.wall && (Math.abs(lx) > ENTRANCE.w / 2 || ly > ENTRANCE.h)) return true; // (the porch)
  return polys.some((b) => ly > b.y + 0.02 && ly < b.y + BL.H - 0.02 && inside(b.p, lx, lz));
};
/** the underside of the lowest block over (x, z) above height y (world), or Infinity */
const snowAbove = (x, z, y) => { const [lx, lz] = toLocal(x, z), ly = y - rec.y; let best = Infinity; for (const b of polys) if (b.y > ly - 0.05 && b.y < best && inside(b.p, lx, lz)) best = b.y; return rec.y + best; };

/* ---------- jumping in it ---------- */
const physics = createPhysics({ solidsNear: (x, z, out) => { out.length = 0; } }, { colliders: () => [] });
physics.setStatics(() => homes.colliders());
physics.setCeilings((x, z) => homes.ceilingAt(x, z));
physics.setRoofs((x, z) => homes.roofsAt(x, z));
physics.setIndoors(() => homes.indoorSolids());
let jumps = 0, poked = 0, worst = -Infinity, left = 0, outTop = 0;
const spots = [];
for (let lx = -2.6; lx <= 2.6; lx += 0.65) for (let lz = -2.6; lz <= 2.6; lz += 0.65) if (Math.hypot(lx, lz) < baseR - 0.75) spots.push([lx, lz]);
spots.push([0, span.z0 + 0.3], [0, span.z0 + 0.7]); // (in the porch)
// (only where you can stand: clear of the walls' circles)
for (let i = spots.length - 1; i >= 0; i--) {
  const [x, z] = toWorld(...spots[i]);
  P.x = x; P.z = z;
  if (homes.colliders().some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.36)) spots.splice(i, 1);
}
for (const [lx, lz] of spots) {
  for (const dir of [0, 1.6, 3.1, 4.7]) {
    const [x, z] = toWorld(lx, lz);
    Object.assign(P, { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, grounded: true, swim: false, jumpH: jumpFor(20), face: dir });
    physics.jump(P); jumps++;
    const wx = Math.sin(dir), wz = Math.cos(dir);
    let flashed = false;
    for (let t = 0; t < 2.4; t += 1 / 60) {
      if (!flashed && P.vy < 2) flashed = physics.flash(P, wx, wz); // (the air jump at the top)
      physics.step(P, 1 / 60, wx, wz, true);
      const headTop = P.y + 1.72, over = headTop - snowAbove(P.x, P.z, P.y + 1.2), under = inRoom(P.x, P.z) && toLocal(P.x, P.z)[1] < span.front; // (out of the door, the sky's the limit)
      if (under && over > 0.12) poked++;
      if (under) worst = Math.max(worst, over);
      if (under && headTop > rec.y + top + 0.02) outTop++;
      if (!inRoom(P.x, P.z) && !(toLocal(P.x, P.z)[1] > span.front - 0.2)) { left++; if (globalThis.DBG && left < 3) console.log('left at', toLocal(P.x, P.z).map((v) => v.toFixed(2)), 'y', (P.y - rec.y).toFixed(2), 'from', lx, lz, dir, 't', t.toFixed(2)); }
      if (globalThis.DBG && under && over > 0.12 && poked < 4) console.log('over top at', toLocal(P.x, P.z).map((v) => v.toFixed(2)), 'head', (headTop - rec.y).toFixed(2), 'ceil', (homes.ceilingAt(P.x, P.z) - rec.y).toFixed(2), 'from', lx, lz, dir);
    }
  }
}
ok('a jump in the igloo (the highest, with the air jump) stops under the snow: the head never goes up through a block',
  poked === 0, `${jumps} jumps, worst ${(worst * 100).toFixed(0)} cm into the snow over it`);
ok('…and never out of the top of the dome', outTop === 0, `${outTop} frames over the top`);
ok('…and never out through a wall (only by the door)', left === 0, `${left} frames outside`);
// standing still under the lowest part of the dome: nothing pushes you down (the bump only comes on the way up)
{
  const [x, z] = toWorld(0, -(baseR - 0.8));
  Object.assign(P, { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, grounded: true, jumpH: 1 });
  const y0 = P.y; for (let i = 0; i < 60; i++) physics.step(P, 1 / 60, 0, 0, false);
  ok('standing by the wall, you stay standing', Math.abs(P.y - y0) < 0.01 && P.grounded);
}

/* ---------- the camera in it ---------- */
// as main.js places it in an igloo: no further back than 2.3 m, its pitch held under 0.38, and under the snow
let views = 0, inSnow = 0, outside = 0, tooClose = 0;
for (const [lx, lz] of spots) {
  const [x, z] = toWorld(lx, lz);
  Object.assign(P, { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, grounded: true });
  homes.update(1 / 60, 0);
  if (!homes.inIgloo) continue;
  for (let yaw = 0; yaw < 6.28; yaw += 0.35) for (const pitch of [-0.05, 0.2, 0.38]) {
    for (const lift of [0, 0.9]) { // (and in the air, mid-jump: as high as the snow over you lets you)
      const py = P.y + Math.max(0, Math.min(lift, homes.ceilingAt(P.x, P.z) - 1.72 - P.y)), orbit = pitch > 0 ? pitch : pitch * 0.25;
      const ox = Math.sin(yaw) * Math.cos(orbit), oy = Math.sin(orbit), oz = Math.cos(yaw) * Math.cos(orbit);
      const keepY = P.y; P.y = py;
      const cur = Math.min(2.3, homes.cameraMax(P.x, P.z, ox, oz));
      const cx = P.x + ox * cur, cz = P.z + oz * cur;
      const cy = Math.max(Math.min(py + 1.3 + oy * cur, homes.roomCeil(cx, cz)), Math.max(sample(cx, cz).h, 0) + 0.6);
      P.y = keepY;
      views++;
      const sn = inBlock(cx, cy, cz) || cy > snowAbove(cx, cz, cy) - 0.05, out = !inRoom(cx, cz) || cy > rec.y + top;
      if (sn) inSnow++;
      if (out) outside++;
      if (globalThis.DBG && (sn || out) && inSnow + outside < 8) console.log('cam', sn ? 'snow' : '', out ? 'out' : '', 'from', lx.toFixed(2), lz.toFixed(2), 'lift', lift, 'yaw', yaw.toFixed(2), 'pitch', pitch, 'cur', cur.toFixed(2), 'cam l', toLocal(cx, cz).map((v) => v.toFixed(2)), 'cy', (cy - rec.y).toFixed(2), 'inBlock', inBlock(cx, cy, cz), 'above', (snowAbove(cx, cz, cy) - rec.y).toFixed(2), 'roomCeil', (homes.roomCeil(cx, cz) - rec.y).toFixed(2), 'ground', (sample(cx, cz).h - rec.y).toFixed(2));
      if (cur < 0.45) tooClose++;
    }
  }
}
ok('the camera in the igloo is never in the snow (in a block or up through the dome)', inSnow === 0, `${inSnow} of ${views} views`);
ok('…and never out past its walls', outside === 0, `${outside} of ${views} views`);
ok('…and never jammed into your head', tooClose === 0, `${tooClose} of ${views} views`);

/* ---------- the metasequoia avenue is kept open ---------- */
const avenue = featuredWalks().find((w) => w.kind === 'sequoia');
let inAv = 0, inAvRefused = 0, outside2 = 0, outsideRefused = 0;
for (let i = 4; i < avenue.n - 4; i += 6) {
  const x0 = avenue.pts[i * 2], z0 = avenue.pts[i * 2 + 1], x1 = avenue.pts[i * 2 + 2], z1 = avenue.pts[i * 2 + 3];
  const l = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / l, nz = -(x1 - x0) / l;
  for (const off of [0, 12, -25, 40, -45]) {
    const x = x0 + nx * off, z = z0 + nz * off, h = walkAt(x, z);
    if (!h || h.w !== avenue || h.d > avenue.K.half) continue;
    inAv++; if (groundCheck('house', x, z).why === 'Not in the metasequoia avenue' && groundCheck('igloo', x, z).why === 'Not in the metasequoia avenue') inAvRefused++;
  }
  for (const off of [avenue.K.half + PLOT_R.house + 6, -(avenue.K.half + PLOT_R.house + 6)]) {
    const x = x0 + nx * off, z = z0 + nz * off, h = walkAt(x, z);
    if (h && h.w === avenue && h.d < avenue.K.half + PLOT_R.house + 3) continue;
    outside2++; if (groundCheck('house', x, z).why === 'Not in the metasequoia avenue') outsideRefused++;
  }
}
ok('no home inside the metasequoia avenue (its path, rows and lawns)', inAv > 50 && inAvRefused === inAv, `${inAvRefused}/${inAv} spots refused`);
ok('…while just outside it, it is up to the ground as anywhere', outside2 > 20 && outsideRefused === 0, `${outsideRefused}/${outside2} refused`);
ok('…and a plot reaching in from beside it is refused too', inAvenue(avenue.pts[40], avenue.pts[41], 0) && (() => {
  const x0 = avenue.pts[40], z0 = avenue.pts[41], x1 = avenue.pts[42], z1 = avenue.pts[43], l = Math.hypot(x1 - x0, z1 - z0);
  const off = avenue.K.half + PLOT_R.house - 2, x = x0 + (z1 - z0) / l * off, z = z0 - (x1 - x0) / l * off;
  return inAvenue(x, z, PLOT_R.house);
})());

/* ---------- gentle ground: hillsides and ridges ---------- */
// the plane through the plot's samples: how steep the ground is, and whether the middle stands up over it (a crest)
function lie(x, z, R) {
  const pts = [];
  for (const [rr, k] of [[0, 1], [0.35, 8], [0.7, 12], [1, 16]]) for (let i = 0; i < k; i++) { const a = i / k * 6.283, px = Math.sin(a) * rr * R, pz = Math.cos(a) * rr * R; pts.push([px, pz, sample(x + px, z + pz).h]); }
  let sxx = 0, szz = 0, sxh = 0, szh = 0, sh = 0; for (const [a, b, h] of pts) { sxx += a * a; szz += b * b; sxh += a * h; szh += b * h; sh += h; }
  // (and the steepest way down from the middle to 0.7 of the plot: a ridge's sides)
  const side = Math.max(...pts.slice(9, 21).map(([a, b, h]) => Math.abs(pts[0][2] - h) / Math.hypot(a, b)));
  return { grade: Math.hypot(sxh / sxx, szh / szz), crest: pts[0][2] - sh / pts.length, side };
}
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const gentle = { n: 0, ok: 0 }, ridge = { n: 0, ok: 0 }, steep = { n: 0, ok: 0 }, flat = { n: 0, ok: 0 };
for (let i = 0; i < 16000; i++) {
  const x = (rnd() - 0.5) * 14000, z = (rnd() - 0.5) * 14000;
  if (sample(x, z).h < 3) continue;
  const g = groundCheck('house', x, z);
  if (g.why && g.why !== 'Too steep here') continue; // (water, beach, the avenue: not about the slope)
  const L = lie(x, z, PLOT_R.house), b = L.grade < 0.04 ? flat : L.grade < 0.09 ? gentle : L.grade > 0.2 ? steep : null;
  if (b) { b.n++; if (g.ok) b.ok++; }
  if (L.crest > 0.3 && L.side < 0.16) { ridge.n++; if (g.ok) ridge.ok++; } // (the middle up, its sides under 9°)
}
const pc = (b) => `${b.ok}/${b.n}`;
ok('flat ground: a house goes up', flat.n > 50 && flat.ok / flat.n > 0.97, pc(flat));
ok('a gentle hillside (2–5°): a house goes up nearly everywhere', gentle.n > 100 && gentle.ok / gentle.n > 0.9, pc(gentle));
ok('a ridge or knoll with gentle sides (under 9°): a house goes up', ridge.n > 40 && ridge.ok / ridge.n > 0.9, pc(ridge));
ok('steep ground (over 11°) is still turned away', steep.n > 100 && steep.ok === 0, pc(steep));
// and what stands there stands right: the floor on the highest ground under the house, its plinth (1.4 m) reaching
// the lowest; the igloo's buried course (0.7 m) under its low side
let badFoot = 0, sites = 0;
for (let i = 0; i < 6000 && sites < 300; i++) {
  const x = (rnd() - 0.5) * 14000, z = (rnd() - 0.5) * 14000, g = groundCheck('house', x, z);
  if (!g.ok) continue; sites++;
  for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, r = 4.4; if (g.y - sample(x + Math.sin(a) * r, z + Math.cos(a) * r).h > 1.4) { badFoot++; break; } }
}
ok('wherever a house may go, its plinth reaches the ground all round the cabin', sites > 100 && badFoot === 0, `${badFoot} of ${sites} sites short`);

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
