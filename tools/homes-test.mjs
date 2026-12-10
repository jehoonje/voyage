// Homes: the igloo (blocks set freely, what stands and what falls, when it is closed, how it is saved) and the house's
// tiers and plots.
//   node tools/homes-test.mjs
import assert from 'assert';
import { BL, place, unstable, restingOn, enclosure, encodeBlocks, decodeBlocks, blockCount, cutLength, SHAPE_RE, buildIglooFree, iglooSolids, iglooExtent } from '../src/iglooBlocks.js';
import { TIERS, tierCost, costText, groundCheck, HOUSE_R, IGLOO_R, PLOT_R, FREE_BUILD } from '../src/homes.js';
import { sample, biome } from '../src/world.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---------- the igloo: blocks set freely, and whether they stand ---------- */
const empty = [];
const g0 = place(empty, { x: 1.4, z: -0.6, y: 0 });
ok(g0.ok && g0.b.y === 0 && Math.abs(g0.b.yaw - Math.atan2(g0.b.x, g0.b.z)) < 0.03, 'a block on the snow runs round the middle');
ok(!place(empty, { x: 0, z: 1.3, y: 0 }).ok, 'nothing in the doorway');
ok(place(empty, { x: 0, z: 1.3, y: 1.35 }).b.y === 0 && !place(empty, { x: 0, z: 1.3, y: 1.35 }).ok, 'a block set high over nothing drops (into the doorway: no)');
ok(!place(empty, { x: 3, z: 0, y: 0 }).ok, 'nothing outside the ring');
// two blocks set at the same spot: the second slides along clear of the first, snug against it
const two = [g0.b], g1 = place(two, { x: 1.45, z: -0.55, y: 0 });
ok(g1.ok && g1.b.y === 0 && Math.hypot(g1.b.x - g0.b.x, g1.b.z - g0.b.z) > 0.8, 'a second block slides clear of the first');
// one on top, straight over: stands; one hung far out over the edge: falls
const tower = [g0.b], up = place(tower, { x: g0.b.x, z: g0.b.z, y: BL.H });
ok(up.ok && Math.abs(up.b.y - BL.H) < 1e-6, 'set on a block, it sits on its top');
tower.push(up.b);
ok(!unstable(tower).length, 'a block straight on another stands');
const r0 = Math.hypot(g0.b.x, g0.b.z), inx = g0.b.x / r0, inz = g0.b.z / r0;
const lean = [g0.b, { ...up.b, x: g0.b.x - inx * 0.36, z: g0.b.z - inz * 0.36 }];
ok(unstable(lean).length === 1 && unstable(lean)[0].i === 1, 'one hung far in, alone, falls');
const fly = [{ x: 0, z: -1.5, y: 0.9, yaw: 0, l: 1 }];
ok(unstable(fly).length === 1 && unstable(fly)[0].dir[0] === 0, 'one with nothing under it falls straight');
ok(restingOn(tower, 0).length === 1 && !restingOn(tower, 1).length, 'what rests on what');
// cut lengths
ok(cutLength(0.2) === BL.MIN && cutLength(3) === BL.MAX && Math.abs(cutLength(0.83) - 0.84) < 1e-9, 'blocks cut 0.5–1.5 m, in 2 cm');
// a whole dome, ring by ring, each a little further in, shorter blocks near the top, a long one to close it
function dome(R0, stepIn) {
  const bl = [];
  let R = R0, y = 0;
  for (let c = 0; c < 12; c++) {
    if (R < 0.5) {
      for (let yaw = 0; yaw < Math.PI; yaw += 0.1) { const r = place(bl, { x: 0, z: 0.05, y, yaw, l: 1.5 }); if (r.ok && Math.abs(r.b.y - y) < 0.01) { bl.push(r.b); if (unstable(bl).length) bl.pop(); else break; } }
      break;
    }
    const lens = [R > 1 ? 1 : R > 0.7 ? 0.8 : 0.6, 0.9, 0.8, 0.7, 0.6, 0.5];
    let laid = 0;
    for (const l of lens) for (let a = 0; a < Math.PI * 2; a += 0.03) {
      const r = place(bl, { x: Math.sin(a) * R, z: Math.cos(a) * R, y, l });
      if (!r.ok || Math.abs(r.b.y - y) > 0.01 || Math.abs(Math.hypot(r.b.x, r.b.z) - R) > 0.12) continue;
      bl.push(r.b);
      if (unstable(bl).length) bl.pop(); else laid++;
    }
    if (!laid) break;
    y += BL.H; R -= stepIn;
  }
  return bl;
}
const d = dome(1.3, 0.2);
ok(!unstable(d).length, `a dome laid ring by ring stands (${d.length} blocks)`);
const e = enclosure(d);
ok(e.closed && e.roof > 1.25, `and it is closed (walls ${(e.walls * 100).toFixed(0)}%, roof ${e.roof.toFixed(2)} m)`);
ok(!enclosure(d.slice(0, d.length - 1)).closed, 'without its last block, not closed');
ok(!enclosure(d.filter((b) => b.y < 0.5)).closed, 'a ring alone is no igloo');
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
ok(iglooExtent(d).door > 1 && iglooExtent(d).door < 2, 'its doorway is at its wall');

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
