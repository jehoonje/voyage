// Homes: the igloo's shape (its slots, what holds what up, the hex it is saved as) and the house's tiers and plots.
//   node tools/homes-test.mjs
import assert from 'assert';
import { SLOTS, LAYABLE, DOOR_SLOTS, supported, groundDone, encode, decode, slotFrame, blockGeometry, buildIgloo, IG_R } from '../src/iglooShape.js';
import { TIERS, tierCost, costText, groundCheck, HOUSE_R, IGLOO_R, PLOT_R } from '../src/homes.js';
import { sample, biome } from '../src/world.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---------- the igloo ---------- */
ok(SLOTS.length === 34 && LAYABLE === 32 && DOOR_SLOTS.length === 2, 'slots: 34, two of them the doorway');
ok(SLOTS.every((s, i) => s.id === i), 'a slot is its own index');
// the doorway faces +z: its two slots straddle azimuth 0
for (const id of DOOR_SLOTS) { const s = SLOTS[id]; ok(s.az0 < 0 && s.az1 > 0, 'the doorway slot spans +z'); }
// nothing can go in the doorway, the ground ring always can, a higher block needs one under it
const empty = new Set();
ok(DOOR_SLOTS.every((id) => !supported(SLOTS[id], empty)), 'the doorway stays open');
ok(SLOTS.filter((s) => s.ring === 0 && !s.door).every((s) => supported(s, empty)), 'the ground ring needs nothing under it');
ok(SLOTS.filter((s) => s.ring > 0).every((s) => !supported(s, empty)), 'nothing floats');
// laying ring by ring, each block on what is there, fills the whole dome; the shape round-trips through its hex
const filled = new Set();
for (let pass = 0; pass < 10; pass++) for (const s of SLOTS) if (supported(s, filled)) filled.add(s.id);
ok(filled.size === LAYABLE, 'every block can be laid in turn');
ok(groundDone(filled), 'the ground ring closes');
ok(encode(filled) === 'efdfffff3', 'a whole dome is efdfffff3');
ok([...decode('efdfffff3')].sort((a, b) => a - b).join() === [...filled].sort((a, b) => a - b).join(), 'and decodes back');
ok(decode('zz').size === 0 && decode('').size === 0 && decode(null).size === 0 && decode('f'.repeat(40)).size === 0, 'junk decodes to nothing');
ok(!decode('ffffffffff').has(DOOR_SLOTS[0]) && !decode('ffffffffff').has(DOOR_SLOTS[1]), 'the doorway never comes back from a save');
// the cap needs the whole ring under it
const cap = SLOTS.find((s) => s.cap), under = SLOTS.filter((s) => s.ring === cap.ring - 1);
const most = new Set(filled); most.delete(cap.id); most.delete(under[0].id);
ok(!supported(cap, most), 'the cap needs its whole ring');
// each block's frame: its middle on the dome's wall, outward out
for (const s of SLOTS) {
  const f = slotFrame(s), r = Math.hypot(f.pos.x, f.pos.z);
  ok(s.cap ? r < 1e-6 : r > 0.3 && r < IG_R + 0.05, `slot ${s.id} sits on the wall`);
  const g = blockGeometry(s);
  ok(g.attributes.position.count > 20 && g.index.count % 3 === 0 && g.attributes.color, `slot ${s.id} has a block`);
  g.computeBoundingSphere();
  ok(g.boundingSphere.radius < 1.2, `slot ${s.id}'s block is block-sized`);
}
if (typeof document === 'undefined') { /* buildIgloo makes sprites only through homes.js; its meshes build here */
  const ig = buildIgloo(filled, { flag: true });
  ok(ig.getObjectByName('iglooBlocks') && ig.getObjectByName('pennant') && ig.userData.glow, 'a whole igloo has its blocks, a pennant and a doorway glow');
  ok(!buildIgloo(new Set([1]), { flag: true }).getObjectByName('pennant'), 'one block is no igloo yet: no pennant');
}

/* ---------- the house ---------- */
ok(TIERS.length === 4 && TIERS.slice(1).every((T) => T.steps.length === 5), 'three tiers of five steps');
ok(Object.keys(tierCost(1)).join() === 'wood', 'the first tier takes wood alone');
ok(tierCost(1).wood <= 20, 'and not much of it');
ok(tierCost(2).iron && tierCost(2).quartz && tierCost(3).copper, 'the later tiers want ore');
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
