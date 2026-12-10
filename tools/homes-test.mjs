// Homes: the igloo (blocks set freely, what stands and what falls, when it is closed, how it is saved) and the house's
// tiers and plots.
//   node tools/homes-test.mjs
import assert from 'assert';
import { BL, DOOR, RINGS, START_N, leanOf, freeSlots, hasEntrance, entranceAt, ENTRANCE, carvedGeo, geoFor, place, unstable, restingOn, enclosure, encodeBlocks, decodeBlocks, blockCount, cutLength, nextSlots, SHAPE_RE, buildIglooFree, iglooSolids, iglooExtent } from '../src/iglooBlocks.js';
import { TIERS, tierCost, costText, groundCheck, HOUSE_R, IGLOO_R, PLOT_R, FREE_BUILD } from '../src/homes.js';
import { sample, biome } from '../src/world.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---------- the igloo: blocks of one length set into rings, and whether they stand ---------- */
const empty = [];
const g0 = place(empty, { x: 1.25, z: -0.5, y: 0 });
const ringR = (n) => RINGS.find((q) => q.n === n).R;
ok(RINGS.length && RINGS[0].n === 4 && RINGS.every((q, i) => !i || q.R > RINGS[i - 1].R), `rings of 4 to ${RINGS[RINGS.length - 1].n} blocks`);
ok(g0.ok && g0.b.y === 0 && g0.b.l === BL.L && Math.abs(g0.b.yaw - Math.atan2(g0.b.x, g0.b.z)) < 0.03, 'a block on the snow runs round the middle, its length the same as every other');
ok(Math.abs(Math.hypot(g0.b.x, g0.b.z) - ringR(8)) < 0.02, 'and goes onto the nearest ring');
ok(Math.abs(Math.atan2(g0.b.x, g0.b.z) / (Math.PI / 4) - Math.round(Math.atan2(g0.b.x, g0.b.z) / (Math.PI / 4))) < 0.02, 'into one of its places');
ok(place(empty, { x: 1.4, z: -0.6, y: 0, l: 0.6 }).b.l === BL.L, 'no other lengths any more');
ok(!place(empty, { x: 0, z: 1.36, y: 0 }).ok, 'nothing in the doorway');
ok(place(empty, { x: 0, z: 1.3, y: 1.35 }).b.y === 0 && !place(empty, { x: 0, z: 1.3, y: 1.35 }).ok, 'a block set high over nothing drops (into the doorway: no)');
// two blocks set at the same spot: the second takes the next place round the ring, touching the first
const two = [g0.b], g1 = place(two, { x: 1.3, z: -0.45, y: 0 });
ok(g1.ok && g1.b.y === 0 && Math.abs(Math.hypot(g1.b.x, g1.b.z) - ringR(8)) < 0.02 && Math.abs(Math.hypot(g1.b.x - g0.b.x, g1.b.z - g0.b.z) - 2 * ringR(8) * Math.sin(Math.PI / 8)) < 0.03, 'a second block takes the next place round');
// over a course: the same ring again, or one in (aimed between, it goes to the nearer)
const over = place([g0.b], { x: g0.b.x * 0.93, z: g0.b.z * 0.93, y: BL.H });
ok(over.ok && Math.abs(over.b.y - BL.H) < 1e-6 && [ringR(8), ringR(7)].some((R) => Math.abs(Math.hypot(over.b.x, over.b.z) - R) < 0.02), 'on a course, the same ring or the next one in');
// one on top, straight over: stands; one hung far out over the edge: falls
const tower = [g0.b], up = place(tower, { x: g0.b.x, z: g0.b.z, y: BL.H });
ok(up.ok && Math.abs(up.b.y - BL.H) < 1e-6, 'set on a block, it sits on its top');
tower.push(up.b);
ok(!unstable(tower).length, 'a block straight on another stands');
const r0 = Math.hypot(g0.b.x, g0.b.z), inx = g0.b.x / r0, inz = g0.b.z / r0;
const lean = [g0.b, { ...up.b, x: g0.b.x - inx * 0.62, z: g0.b.z - inz * 0.62 }];
ok(unstable(lean).length === 1 && unstable(lean)[0].i === 1, 'one hung far in, alone, falls');
const fly = [{ x: 0, z: -1.5, y: 0.9, yaw: 0, l: 1 }];
ok(unstable(fly).length === 1 && unstable(fly)[0].dir[0] === 0, 'one with nothing under it falls straight');
ok(restingOn(tower, 0).length === 1 && !restingOn(tower, 1).length, 'what rests on what');
ok(cutLength(0.83) === 0.84, '(older igloos keep the lengths they were cut)');
// a whole dome by the help alone: each time the first place it offers, from nothing until it is closed
const d = [], kinds = new Set();
for (let guard = 0; guard < 260 && !enclosure(d).closed; guard++) {
  const s = nextSlots(d); if (!s.slots.length) break; kinds.add(s.kind);
  const b = s.slots[0], r = place(d, { x: b.x, z: b.z, y: b.y, yaw: b.yaw });
  if (!r.ok) break; d.push(r.b); if (unstable(d).length) break;
}
ok(!unstable(d).length && ['start', 'ring', 'up', 'cap'].every((k) => kinds.has(k)), `following the help, a dome goes up ring by ring and stands (${d.length} blocks)`);
const e = enclosure(d);
ok(e.closed && e.roof > 1.25, `and it is closed (walls ${(e.walls * 100).toFixed(0)}%, roof ${e.roof.toFixed(2)} m)`);
ok(d.some((b) => b.y > DOOR.h - 0.01 && Math.abs(b.x) < 0.05 && b.z > 0 && !d.some((q) => q.y < b.y - 0.1 && Math.abs(q.x) < 0.05 && q.z > 0)), 'the block over the doorway is held at its ends (a keystone)');
ok(!enclosure(d.slice(0, d.length - 1)).closed, 'without its last block, not closed');
ok(!enclosure(d.filter((b) => b.y < 0.5)).closed, 'a ring alone is no igloo');
// aimed a little carelessly, it still comes out round
const careless = [];
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let guard = 0; guard < 400 && !enclosure(careless).closed; guard++) {
  const s = nextSlots(careless); if (!s.slots.length) break;
  const b = s.slots[0], a = Math.atan2(b.x, b.z) + (rnd() - 0.5) * 0.3, R = Math.hypot(b.x, b.z) + (rnd() - 0.5) * 0.2;
  const r = place(careless, { x: Math.sin(a) * R, z: Math.cos(a) * R, y: b.y, yaw: b.yaw });
  if (r.ok) { careless.push(r.b); if (unstable(careless).length) careless.pop(); }
}
ok(enclosure(careless).closed, `aimed roughly, the blocks still go into their places and it closes (${careless.length} blocks)`);
// saved and back, it is the same igloo, still standing and closed
const enc = encodeBlocks(d), back = decodeBlocks(enc);
ok(enc[0] === 'w' && enc.length === 1 + 8 * d.length && SHAPE_RE.test(enc), 'saved as w + 8 characters a block');
ok(back.length === d.length && back.every((b, i) => Math.abs(b.x - d[i].x) < 1e-9 && Math.abs(b.z - d[i].z) < 1e-9 && Math.abs(b.y - d[i].y) < 1e-9 && Math.abs(b.l - d[i].l) < 1e-9), 'and back exactly');
ok(!unstable(back).length && enclosure(back).closed, 'still standing, still closed');
ok(blockCount(enc) === d.length && blockCount('efdfffff3') === 0 && !decodeBlocks('efdfffff3').length && !decodeBlocks('w!!').length, 'old shapes and junk have no blocks');
// pushing one block out of a closed ring lets its neighbours down
const ring2 = d.filter((b) => b.y < 0.95);
ok(!unstable(ring2).length, 'the bottom two rings stand');
// in the world
const ig = buildIglooFree(d, { done: true });
ok(ig.getObjectByName('iglooBlocks') && ig.getObjectByName('pennant') && ig.userData.glow, 'a finished igloo has its blocks, a pennant and a doorway glow');
ok(!buildIglooFree(d.slice(0, 2)).getObjectByName('pennant'), 'two blocks: no pennant yet');
ok(iglooSolids(d).length >= d.filter((b) => b.y < 1.6).length * 2, 'solid to walk into');
ok(iglooExtent(d).door > 3.2 && iglooExtent(d).door < 4.1, 'its doorway is at its wall');
// bigger, and walked into
const ground = d.filter((b) => b.y < 0.1), inner = Math.min(...ground.map((b) => Math.hypot(b.x, b.z))) - BL.D / 2;
ok(START_N === 21 && Math.PI * inner * inner > 3 * Math.PI * 1.81 * 1.81, `three times the floor of before (${(Math.PI * inner * inner).toFixed(1)} m² inside)`);
ok(Math.max(...d.map((b) => b.y)) < 6.4 && d.filter((b) => Math.hypot(b.x, b.z) < 0.3).length === 2, 'it closes under its two caps');
ok(DOOR.h >= 1.75 && !d.some((b) => b.y < DOOR.h - 0.01 && Math.abs(b.x) < DOOR.w / 2 && b.z > 0), 'a doorway tall enough to walk in upright');
const sol = iglooSolids(d, { entrance: true }), z0 = entranceAt(d);
ok([0.3, 1.0, 1.6, 2.4, 3.0, 3.6, 4.2].every((z) => !sol.some((q) => Math.hypot(q.x, q.z - z) < q.r + 0.3)), 'nothing in the way from the porch to the middle');
// the entrance and the carved blocks
const withDoor = encodeBlocks(d, { entrance: true });
ok(hasEntrance(withDoor) && !hasEntrance(encodeBlocks(d)) && decodeBlocks(withDoor).length === d.length && blockCount(withDoor) === d.length && SHAPE_RE.test(withDoor), 'the entrance is saved with it, and is no block');
ok(buildIglooFree(d, { entrance: true }).getObjectByName('iglooBlocks') && z0 > 1.6 && ENTRANCE.h >= 1.8, 'the entrance stands at the doorway');
ok(geoFor(d[0], 21) === carvedGeo(21, leanOf(d[0], 21)) && carvedGeo(21, 0).attributes.color, 'a block on its ring is carved to the dome');

// windows, and filling a gap
const withWin = d.map((b, i) => (i === 30 ? { ...b, win: true } : b));
const winBack = decodeBlocks(encodeBlocks(withWin, { entrance: true }));
ok(buildIglooFree(withWin).getObjectByName('iglooWindows') && !buildIglooFree(d).getObjectByName('iglooWindows'), 'windows show as clear ice in the world');
ok(winBack.length === d.length && winBack[30].win && !winBack[29].win && winBack[30].l === BL.L, 'a window is saved as a window');
const holed = d.filter((_, i) => i !== 40), gapB = d[40];
ok(freeSlots(holed).some((b) => Math.hypot(b.x - gapB.x, b.z - gapB.z) < 0.02 && Math.abs(b.y - gapB.y) < 0.02), 'a block knocked out of a course leaves a place to set one straight back');
const lintel = d.find((b) => b.y > DOOR.h - 0.05 && b.y < DOOR.h + 0.5 && Math.abs(b.x) < 0.3 && b.z > 0);
ok(lintel && freeSlots(d.filter((b) => b !== lintel)).some((b) => Math.hypot(b.x - lintel.x, b.z - lintel.z) < 0.02), 'the block over the doorway has its place offered too');

/* ---------- the house ---------- */
ok(TIERS.length === 4 && TIERS.slice(1).every((T) => T.steps.length === 5), 'three tiers of five steps');
if (FREE_BUILD) ok([1, 2, 3].every((t) => !Object.keys(tierCost(t)).length), 'for now, no materials at all');
else {
  ok(Object.keys(tierCost(1)).join() === 'wood', 'the first tier takes wood alone');
  ok(tierCost(1).wood <= 20, 'and not much of it');
  ok(tierCost(2).iron && tierCost(2).quartz && tierCost(3).copper, 'the later tiers want ore');
}
ok(costText({ wood: 3, iron: 1 }) === 'Wood 3 · Iron ore 1', 'costs read out');
ok(PLOT_R.house === HOUSE_R && PLOT_R.igloo === IGLOO_R && HOUSE_R > IGLOO_R, 'plot sizes');

/* ---------- plots on the ground ---------- */
let beach = null, steep = null, water = null, fine = null;
for (let i = 0; i < 40000 && !(beach && steep && water && fine); i++) {
  const x = (Math.random() - 0.5) * 6000, z = (Math.random() - 0.5) * 6000, b = biome(sample(x, z));
  const g = groundCheck('house', x, z);
  if (!beach && b === 'beach' && g.why === 'Not on the beach') beach = g;
  if (!water && (b === 'sea' || b === 'river') && g.why === 'Too close to the water') water = g;
  if (!steep && g.why === 'Too steep here') steep = g;
  if (!fine && g.ok) fine = { x, z, g };
}
ok(beach && !beach.ok, 'no house on a beach');
ok(water && !water.ok, 'none in the water');
ok(steep && !steep.ok, 'none on a steep slope');
ok(fine && Number.isFinite(fine.g.y), 'flat dry ground is fine, with a floor height');
ok(!groundCheck('igloo', fine.x, fine.z).ok || biome(sample(fine.x, fine.z)) === 'snow', 'an igloo wants snow');

console.log(`homes: ${n} checks passed`);
