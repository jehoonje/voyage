// Headless collision sweep (src/mines.js, src/ruins.js, src/vehicles.js, src/camp.js), against the real
// terrain: every solid thing the game adds to the walker is walked into, and the walker must not get
// inside it. The mine's own doorway must stay open: straight down the face line, and a little to
// either side of it, you end up standing in the tunnel.
//
//   node tools/collision-test.mjs
import * as THREE from 'three';
import { createMines, sitesNear as mineSites } from '../src/mines.js';
import { createRuins, sitesNear as ruinSites } from '../src/ruins.js';
import { createVehicles, VEHICLE_ORDER } from '../src/vehicles.js';
import { createPhysics, WALK } from '../src/physics.js';
import { models } from '../src/glb.js';
import { sample } from '../src/world.js';

/* ---------- a DOM just big enough for the modules' HUD bits ---------- */
const els = new Map();
const stubEl = () => ({
  hidden: true, innerHTML: '', textContent: '', dataset: {},
  classList: { toggle() {}, add() {}, remove() {} },
  addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
  closest() { return null; }, querySelector() { return null; },
});
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stubEl()); return els.get(id); } };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- stand-in models (no network in the test) ---------- */
function standIn() {
  const box = (key, x, y, z) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshLambertMaterial()));
    models.install(key, g);
  };
  box('boulderLarge', 1.6, 1.0, 1.4);
  box('rockLichen', 1.3, 0.8, 1.05);
  box('mineTimber', 2.4, 1.3, 1.8);
  box('mineEntrance', 5.6, 4.4, 1.2);
  box('oreCart', 1.4, 1.1, 2.3);
  box('trackPanel', 1.0, 0.12, 4);
  box('brazier', 0.9, 0.9, 0.9);
  box('oreMetal', 1.1, 0.8, 0.9);
  box('oreStone', 1.1, 0.8, 0.9);
  box('crystalCluster', 1.1, 0.9, 0.9);
  box('column', 0.7, 2.6, 0.7);
  box('altarStone', 1.6, 1.0, 1.2);
  box('glyphPanel', 0.9, 1.4, 0.2);
  box('rubblePile', 1.2, 0.5, 1.2);
  box('lintel', 2.2, 0.6, 0.8);
  box('standingStone', 0.6, 1.8, 0.5);
  box('scooter', 0.63, 1.26, 1.1);
  box('quadBike', 1.11, 1.26, 1.95);
  box('hovercraft', 2.34, 1.44, 4.4);
  box('domeTent', 4.3, 1.85, 3.9);
  box('telescope', 1.5, 2.6, 1.1);
}
standIn();

const DH = 1 / 60;
const toasts = [];
const progress = {
  state: { lvl: 6, items: {}, name: 'Tester', craft: {} },
  count: () => 0, addItem: () => true, takeItem: () => true,
  gain() {}, toast(k, t, x) { toasts.push([k, t, x]); }, findMine() { return true; }, findRuin() { return true; },
};
const world = { nearestTree: () => null, hideTreesNear() {}, solidsNear(x, z, out) { out.length = 0; } };
const fx = { chips() {}, sparkle() {}, smoke() {}, splash() {}, steam() {} };
const fires = { colliders: () => [] };
const scene = new THREE.Scene();
const phys = createPhysics(world, fires);

/** a walker on the ground at (x, z) */
function walker(x, z) {
  return { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
}
/**
 * Walk from `from` straight at `to` for `secs` and report the closest the walker came to `to`,
 * where it ended, and the deepest it ever got inside the target circle.
 */
function walkAt(from, to, secs = 3.5) {
  const p = walker(from.x, from.z);
  const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
  let best = Infinity;
  for (let t = 0; t < secs; t += DH) {
    phys.step(p, DH, dx / l, dz / l, false);
    best = Math.min(best, Math.hypot(p.x - to.x, p.z - to.z));
  }
  return { p, best, d: Math.hypot(p.x - to.x, p.z - to.z) };
}
/** the closest approach to a point over a walk in a given direction */
function walkRay(from, dir, secs = 5) {
  const p = walker(from.x, from.z);
  let best = Infinity;
  for (let t = 0; t < secs; t += DH) {
    phys.step(p, DH, dir.x, dir.z, false);
    best = Math.min(best, Math.hypot(p.x - from.x, p.z - from.z) === 0 ? 0 : 1e9);
  }
  return { p, best };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ================= 1. the mine, and every solid piece of it ================= */
let mine = null, mines = null;
{
  let site = null;
  for (let i = 0; i < 6000 && !site; i++) {
    const a = Math.random() * 6.283, r = 200 + Math.random() * 5000;
    site = mineSites(Math.cos(a) * r, Math.sin(a) * r, 1)[0] || null;
  }
  const P = walker(site.x, site.z);
  mines = createMines({ scene, world, P, progress, fx, hero: { lantern() {} }, hasGear: () => false });
  mines.update(DH, 0);
  mine = mines.list.find((m) => m.key === site.key);
  ok('a mine is built for the sweep', !!mine, mine ? `${mine.key} at ${mine.x.toFixed(0)},${mine.z.toFixed(0)}` : 'none');
}
phys.setStatics(() => [...mines.colliders()]);

{
  const kinds = mine.solids.reduce((a, s) => { a[s.kind] = (a[s.kind] || 0) + 1; return a; }, {});
  ok('the ore cart is solid', (kinds.cart || 0) >= 2, JSON.stringify(kinds));
  ok('each brazier is solid', (kinds.brazier || 0) === 4, `${kinds.brazier || 0} braziers`);
  ok('the two door posts are solid', (kinds.post || 0) === 2);
  ok('every boulder on the skirt is solid', (kinds.skirt || 0) >= 6, `${kinds.skirt || 0} boulders`);
  ok('the outcrop is solid', (kinds.outcrop || 0) === 1);
  ok('the wall is still a wall', (kinds.wall || 0) >= 20, `${kinds.wall || 0} wall circles`);
}

/* every named prop: walk straight at it, and never get inside */
{
  const byKind = {};
  for (const s of mine.solids) (byKind[s.kind] = byKind[s.kind] || []).push(s);
  const groups = [
    ['cart', byKind.cart], ['brazier', byKind.brazier], ['post', byKind.post],
    ['outcrop', byKind.outcrop], ['skirt', byKind.skirt], ['wall', byKind.wall],
  ];
  let checked = 0, worst = '';
  for (const [kind, list] of groups) {
    if (!list) continue;
    const sampleOf = kind === 'wall' || kind === 'skirt' ? list.filter((_, i) => i % 3 === 0) : list;
    for (const s of sampleOf) {
      const from = { x: s.x + s.r * 4, z: s.z + 0.001 };
      const got = walkAt(from, s);
      checked++;
      if (got.best < s.r * 0.92) worst = `${kind} at ${s.x.toFixed(1)},${s.z.toFixed(1)} got to ${got.best.toFixed(2)} m from a ${s.r.toFixed(2)} m circle`;
    }
  }
  ok('walking at any solid prop never gets inside it', !worst, worst || `${checked} props walked into`);
}

/* the ore cart in particular, from both sides and both ends */
{
  const cart = mine.solids.filter((s) => s.kind === 'cart');
  let bad = '';
  for (const s of cart) {
    for (const ang of [0, 1.6, 3.1, 4.7]) {
      const from = { x: s.x + Math.sin(ang) * s.r * 3.4, z: s.z + Math.cos(ang) * s.r * 3.4 };
      const got = walkAt(from, s, 3);
      if (got.best < s.r * 0.9) bad = `inside from ${ang} rad (${got.best.toFixed(2)} m)`;
    }
  }
  ok('the cart cannot be walked through from any side', !bad, bad || 'blocked on all four approaches');
}

/* the doorway: straight in, and a step to either side */
{
  const dir = { x: -Math.sin(mine.face), z: -Math.cos(mine.face) };
  const tan = { x: Math.cos(mine.face), z: -Math.sin(mine.face) };
  const out = { x: mine.x + Math.sin(mine.face) * 8.5, z: mine.z + Math.cos(mine.face) * 8.5 };
  const straights = [0, -0.85, 0.85];
  const results = straights.map((off) => {
    const from = { x: out.x + tan.x * off, z: out.z + tan.z * off };
    const p = walker(from.x, from.z);
    let near = Infinity;
    for (let t = 0; t < 5; t += DH) {
      phys.step(p, DH, dir.x, dir.z, false);
      near = Math.min(near, Math.hypot(p.x - mine.x, p.z - mine.z));
    }
    return { off, near, end: Math.hypot(p.x - mine.x, p.z - mine.z), p };
  });
  ok('the mouth is open: you walk in on the face line', results[0].near < 1.2, `came within ${results[0].near.toFixed(2)} m`);
  ok('and a step to either side of the line', results[1].near < 1.4 && results[2].near < 1.4,
    results.slice(1).map((r) => `${r.off.toFixed(2)} → ${r.near.toFixed(2)} m`).join(' · '));
  const inside = results.every((r) => !!mines.inside(r.p.x, r.p.z));
  ok('and you stand inside the tunnel at the end', inside, results.map((r) => r.end.toFixed(2)).join(' / ') + ' m from the middle');
  const back = { x: Math.sin(mine.face), z: Math.cos(mine.face) };
  const p = results[0].p;
  for (let t = 0; t < 5; t += DH) phys.step(p, DH, back.x, back.z, false);
  ok('and can walk straight back out again', Math.hypot(p.x - mine.x, p.z - mine.z) > 6.5, `${Math.hypot(p.x - mine.x, p.z - mine.z).toFixed(1)} m out`);
}

/* the stone to either side of the mouth is not a way in */
{
  let through = '';
  for (const off of [0.62, 1.2, -0.62, -1.2, 2.6]) {
    const a = mine.face + off;
    const from = { x: mine.x + Math.sin(a) * 8.5, z: mine.z + Math.cos(a) * 8.5 };
    const to = { x: mine.x, z: mine.z };
    const got = walkAt(from, to, 4);
    if (got.d < 3.2) through = `walked through the hillside at ${off} rad (ended ${got.d.toFixed(2)} m from the middle)`;
  }
  ok('the hillside around the mouth is closed', !through, through || 'stopped by stone on every bearing');
}

/* ================= 2. the ruins: columns, altar, rune pillars ================= */
{
  let site = null, fallback = null;
  for (let i = 0; i < 6000 && !site; i++) {
    const a = Math.random() * 6.283, r = 200 + Math.random() * 5000;
    const c = ruinSites(Math.cos(a) * r, Math.sin(a) * r, 1)[0];
    if (!c) continue;
    if (!fallback) fallback = c;
    // the doorway has to stand on ground you could walk up to: a ruin on a cliff face proves nothing
    const h0 = sample(c.x, c.z).h;
    let rough = 0;
    for (const d of [5, 9]) rough = Math.max(rough, Math.abs(sample(c.x + Math.sin(c.face) * d, c.z + Math.cos(c.face) * d).h - h0));
    if (rough < 1.2) site = c;
  }
  site = site || fallback;
  const P = walker(site.x, site.z);
  const ruins = createRuins({ scene, world, P, progress, fx });
  ruins.update(DH, 0);
  const solids = ruins.colliders();
  ok('a ruin is built, with its stones solid', solids.length >= 8, `${solids.length} circles at ${site.key}`);

  phys.setStatics(() => [...mines.colliders(), ...ruins.colliders()]);
  let worst = '', n = 0;
  for (const s of solids) {
    const from = { x: s.x + s.r * 4, z: s.z + 0.001 };
    const got = walkAt(from, s, 3);
    n++;
    if (got.best < s.r * 0.9) worst = `got inside a ${s.r.toFixed(2)} m stone (${got.best.toFixed(2)} m) at ${s.x.toFixed(1)},${s.z.toFixed(1)}`;
  }
  ok('no column, altar or rune pillar can be walked through', !worst, worst || `${n} stones walked into`);

  // the way in (the gap the ring leaves) is open
  const P2 = walker(site.x + Math.sin(site.face) * 9, site.z + Math.cos(site.face) * 9);
  for (let t = 0; t < 5; t += DH) phys.step(P2, DH, -Math.sin(site.face), -Math.cos(site.face), false);
  ok('the ring still has its doorway', Math.hypot(P2.x - site.x, P2.z - site.z) < 2.5,
    `${Math.hypot(P2.x - site.x, P2.z - site.z).toFixed(2)} m from the altar`);
}

/* ================= 3. a parked ride is a solid thing ================= */
{
  let flat = null;
  for (let r = 40; r < 4000 && !flat; r += 30) for (let a = 0; a < 6.283; a += 0.2) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (sample(x, z).h < 3 || sample(x, z).h > 12) continue;
    const e = 1.2, g = Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
    if (g < 0.06) { flat = { x, z }; break; }
  }
  const P = walker(flat.x, flat.z);
  P.face = 1.1;
  const vehicles = createVehicles({ scene, P, progress, world, fires, fx });
  vehicles.syncLevel();
  const put = VEHICLE_ORDER.map((k) => vehicles.summon(k));
  const ride = vehicles.vehicle;
  ok('a ride can be parked for the sweep', !!ride && put.some(Boolean), ride ? ride.kind : 'none');
  phys.setHulls(() => vehicles.colliders());
  phys.setStatics(() => []);
  const hull = vehicles.colliders();
  let worst = '';
  for (const s of hull) {
    for (const ang of [0, 2.1, 4.2]) {
      const from = { x: s.x + Math.sin(ang) * (s.r + 2.6), z: s.z + Math.cos(ang) * (s.r + 2.6) };
      const got = walkAt(from, s, 3.5);
      if (got.best < s.r * 0.75) worst = `walked into a parked ${ride.kind} (${got.best.toFixed(2)} m of a ${s.r.toFixed(2)} m hull)`;
    }
  }
  ok('a parked ride cannot be walked through', hull.length > 0 && !worst, worst || `${hull.length} hull circles blocked`);
}

/* ================= 4. the camp: tent and telescope ================= */
let createCamp = null;
try { ({ createCamp } = await import('../src/camp.js')); } catch { /* not in this build yet */ }
if (createCamp) {
  const { createCamp } = await import('../src/camp.js');
  let flat = null;
  for (let r = 40; r < 4000 && !flat; r += 30) for (let a = 0; a < 6.283; a += 0.2) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (sample(x, z).h < 3 || sample(x, z).h > 12) continue;
    const e = 1.2, g = Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
    if (g < 0.08) { flat = { x, z }; break; }
  }
  const P = walker(flat.x, flat.z);
  P.face = 0.5;
  // a camper with the wood, iron and crystal to build both
  const bag = { wood: 40, iron: 4, quartz: 4 };
  const camper = {
    state: { stars: [], tent: null, scope: null, restAt: 0 },
    count: (id) => bag[id] || 0,
    takeItem(id, n) { bag[id] = (bag[id] || 0) - n; return true; },
    gain() {}, toast() {}, addBuff() {},
  };
  const camp = createCamp({ scene, world, P, progress: camper, fx, time: () => 0 });
  ok('a tent can be pitched', camp.pitchTent() === true);
  ok('a telescope can be set up', camp.setTelescope() === true);
  const solids = camp.colliders();
  ok('the tent and the telescope are solid', solids.length >= 2, JSON.stringify(solids.map((s) => s.kind)));
  phys.setStatics(() => camp.colliders());
  phys.setHulls(() => []);
  let worst = '';
  for (const s of solids) {
    for (const ang of [0, 1.9]) {
      const from = { x: s.x + Math.sin(ang) * (s.r + 2.2), z: s.z + Math.cos(ang) * (s.r + 2.2) };
      const got = walkAt(from, s, 3.5);
      if (got.best < s.r * 0.85) worst = `walked into the ${s.kind} (${got.best.toFixed(2)} m of a ${s.r.toFixed(2)} m circle)`;
    }
  }
  ok('neither the tent nor the telescope can be walked through', !worst, worst || `${solids.length} camp circles blocked`);
} else {
  console.log('SKIP  tent and telescope (src/camp.js not built yet)');
}

console.log(failed === 0 ? '\ncollision sweep passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
