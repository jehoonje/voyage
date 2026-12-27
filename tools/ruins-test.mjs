// Headless checks for the ruins (src/ruins.js): a ruin sits where the hash says, its three runes
// stand around the altar, touching them in the marks' order opens it and pays out once, the wrong
// rune puts them all out, and the columns are solid.
//
//   node tools/ruins-test.mjs
import * as THREE from 'three';
import { createRuins, site, sitesNear, onRuin } from '../src/ruins.js';
import { sample, biome } from '../src/world.js';
import { createPhysics } from '../src/physics.js';

const els = new Map();
const stub = () => ({ hidden: true, innerHTML: '', textContent: '', dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, closest() { return null; } });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub()); return els.get(id); } };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const items = {}, toasts = {}, logs = [];
let xp = 0;
const opened = new Set();
const progress = {
  state: { lvl: 6 },
  addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
  count: (id) => items[id] || 0,
  gain(n) { xp += n; },
  toast(k, t, x) { (toasts[k] = toasts[k] || []).push([t, x]); },
  findRuin(key) { if (opened.has(key)) return false; opened.add(key); logs.push(key); return true; },
};
const world = { nearestTree: () => null, solidsNear: (x, z, out) => { out.length = 0; }, hideTreesNear() {} };
const fx = { sparkle() {}, chips() {}, smoke() {} };

/* ---------- a ruin to visit ---------- */
let found = null;
for (let i = 0; i < 6000 && !found; i++) {
  const a = Math.random() * 6.283, r = 150 + Math.random() * 5000;
  found = sitesNear(Math.cos(a) * r, Math.sin(a) * r, 1)[0] || null;
}
ok('ruins exist out in the world', !!found, found ? `${found.key} at ${found.x.toFixed(0)},${found.z.toFixed(0)} (${found.biome})` : 'none');
ok('a ruin is always in the same place', (() => {
  const [ci, cj] = found.key.split(',').map(Number);
  const again = site(ci, cj);
  return again && again.x === found.x && again.z === found.z && again.face === found.face;
})());
ok('a ruin stands on desert, jungle or mountain ground', ['desert', 'jungle', 'mountain'].includes(biome(sample(found.x, found.z))), biome(sample(found.x, found.z)));

const P = { x: found.x, y: sample(found.x, found.z).h, z: found.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
const scene = new THREE.Scene();
const ruins = createRuins({ scene, world, P, progress, fx });
ruins.update(1 / 60);
const ruin = ruins.list.find((r) => r.key === found.key);
ok('standing at a ruin builds it', !!ruin, ruin ? `${ruin.solids.length} solid columns/pillars` : 'none built');
ok('it has three runes and an altar', ruin.runes.length === 3 && !!ruin.prize);

/* ---------- the pieces stand where they should ---------- */
{
  const altar = { x: ruin.x, z: ruin.z };
  const ring = ruin.runes.map((r) => r.getWorldPosition(r.position.clone()));
  ok('the runes are around the altar, at arm’s length of walking', ring.every((p) => {
    const d = Math.hypot(p.x - altar.x, p.z - altar.z);
    return d > 4 && d < 7;
  }), ring.map((p) => Math.hypot(p.x - altar.x, p.z - altar.z).toFixed(2)).join(' '));
  ok('the runes are above the ground they stand on', ring.every((p) => p.y > sample(p.x, p.z).h + 0.6));
  ok('the altar slab is above the ground', ruin.altarY > sample(ruin.x, ruin.z).h + 0.5, `${(ruin.altarY - sample(ruin.x, ruin.z).h).toFixed(2)} m`);
}

/* ---------- the order: wrong first, then right ---------- */
const swing = (node) => {
  ok0 = ruins.use(node);
  for (let t = 0; t < 1.2; t += 1 / 60) ruins.update(1 / 60);
  return ok0;
};
let ok0 = false;
{
  // stand at the second rune first: it must put the sequence out, not advance it
  const r2 = ruin.runes[1].getWorldPosition(ruin.runes[1].position.clone());
  P.x = r2.x - 1.2; P.z = r2.z; P.face = Math.PI / 2;
  const node = ruins.nearest(P.x, P.z, 2.7, P.face);
  ok('a rune can be reached from a step away', !!node && node.i === 1, node ? `rune ${node.i}` : 'none');
  swing(node);
  ok('touching the wrong rune first puts the sequence back to nothing', ruin.step === 0 && ruin.runes.every((r) => r.material.color.getHex() !== 0x7fe6c6), `step ${ruin.step}`);
  ok('and says so', !!toasts['The runes fade']);
}

/* now in order */
for (let i = 0; i < 3; i++) {
  const w = ruin.runes[i].getWorldPosition(ruin.runes[i].position.clone());
  P.x = w.x - 1.2; P.z = w.z; P.face = Math.PI / 2;
  const node = ruins.nearest(P.x, P.z, 2.7, P.face);
  ok(`rune ${i + 1} can be touched`, !!node && node.i === i);
  swing(node);
  ok(`rune ${i + 1} advances the altar`, ruin.step === i + 1, `step ${ruin.step}`);
}
ok('the altar opens when all three are lit', ruins.debug().ruins[0].solved === true);
ok('it pays crystal and XP', (items.quartz || 0) === 2 && xp >= 40, `quartz ${items.quartz || 0}, xp ${xp}`);
ok('the prize is shown', ruin.prize.visible === true);
ok('the journal records it once', logs.length === 1 && opened.has(found.key));
{
  const before = xp;
  const r0 = ruin.runes[0].getWorldPosition(ruin.runes[0].position.clone());
  P.x = r0.x - 1.2; P.z = r0.z; P.face = Math.PI / 2;
  const node = ruins.nearest(P.x, P.z, 2.7, P.face);
  ruins.use(node);
  for (let t = 0; t < 1.2; t += 1 / 60) ruins.update(1 / 60);
  ok('an opened altar gives nothing more', xp === before && (items.quartz || 0) === 2);
}

/* ---------- the columns are solid ---------- */
{
  const phys = createPhysics(world, { colliders: () => [] });
  phys.setStatics(() => ruins.colliders());
  const walk = (bearing) => {
    const x = ruin.x + Math.sin(bearing) * 9, z = ruin.z + Math.cos(bearing) * 9;
    const p = { x, y: sample(x, z).h, z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
    for (let t = 0; t < 6; t += 1 / 60) phys.step(p, 1 / 60, -Math.sin(bearing), -Math.cos(bearing), false);
    return Math.hypot(p.x - ruin.x, p.z - ruin.z);
  };
  // walk straight at one of the standing columns
  const col = ruin.solids[ruin.solids.length - 1]; // a rune pillar: the ring columns are pushed out too
  const bx = Math.atan2(col.x - ruin.x, col.z - ruin.z);
  const p = { x: ruin.x + Math.sin(bx) * 9, y: sample(ruin.x + Math.sin(bx) * 9, ruin.z + Math.cos(bx) * 9).h, z: ruin.z + Math.cos(bx) * 9, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
  for (let t = 0; t < 6; t += 1 / 60) phys.step(p, 1 / 60, -Math.sin(bx), -Math.cos(bx), false);
  const gap = Math.hypot(p.x - col.x, p.z - col.z);
  ok('a stone column stops you', gap >= col.r + 0.3, `${gap.toFixed(2)} m from it (needs ${(col.r + 0.3).toFixed(2)})`);
  const throughDoor = walk(ruin.face); // up the path the ruin faces
  ok('and the way in leads to the altar', throughDoor < 2.2, `reached ${throughDoor.toFixed(2)} m from the middle`);
}

/* ---------- built ruins are dropped behind ---------- */
{
  P.x = found.x + 4000; P.z = found.z + 4000;
  for (let i = 0; i < 200; i++) ruins.update(1 / 60);
  ok('ruins far behind are dropped', ruins.list.every((r) => Math.hypot(r.x - P.x, r.z - P.z) < 900), `${ruins.list.length} still built`);
}

/* ---------- opened once is opened, after a reload too ---------- */
{ const Q = { ...P, x: found.x, z: found.z }, gave = []; const R3 = createRuins({ scene: new THREE.Scene(), world, P: Q, fx, progress: { ...progress, hasRuin: (k) => k === found.key, addItem: (...a) => { gave.push(a); return true; }, gain: (v) => gave.push(v) } });
  for (let i = 0; i < 60; i++) R3.update(0.1);
  ok('an altar opened before the game was closed stays open, and gives nothing a second time', R3.debug().ruins.some((r) => r.key === found.key && r.solved) && (R3.nearest(found.x, found.z, 25) || { ruin: {} }).ruin.key !== found.key && !gave.length); }

/* ---------- the woods keep off it ---------- */
{ const cut = [], away = []; const Q = { ...P, x: found.x + 100, z: found.z }, R2 = createRuins({ scene: new THREE.Scene(), world: { ...world, hideTreesNear: (x, z, r) => cut.push([x, z, r]), plantsAway: (k) => away.push(k), plantsBack() {} }, P: Q, progress, fx });
  R2.update(1 / 60); const first = cut.length; cut.length = 0; R2.update(1.6); const mine = cut.filter(([x, z]) => Math.hypot(x - found.x, z - found.z) < 20);
  ok('trees that come in after it are cleared from it too, again and again', first > 0 && mine.some(([x, z, r]) => x === found.x && z === found.z && r > 7) && away.includes('ruin:' + found.key));
  ok('and from before its way in', mine.some(([x, z]) => Math.hypot(x - found.x - Math.sin(found.face) * 12, z - found.z - Math.cos(found.face) * 12) < 1.2));
  const s = Math.sin(found.face), c = Math.cos(found.face); ok('no head-high ferns on it or in the way in', onRuin(found.x, found.z) && onRuin(found.x + 5, found.z) && onRuin(found.x + s * 12, found.z + c * 12) && !onRuin(found.x - s * 12, found.z - c * 12) && !onRuin(found.x + 30, found.z));
  const r = R2.list.find((q) => q.key === found.key), g = r.glyphs.map((m) => m.position); ok('the altar turns its marks to whoever walks up', g.every((q) => q.x * s + q.z * c > 0.5 && q.x * s + q.z * c < 0.8)); }

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
