// Headless checks for the hunting grounds, the animals and hunting (src/zones.js, src/animals.js, src/hunting.js):
// the grounds are the same for everyone and stay clear of the plazas, prey runs from you, a wolf in its ground comes
// for you and bites (but not while you ride), a shot finds what it is aimed at, a carcass dresses into meat, the
// edge of a ground turns back anyone below Lv.6, and going down costs part of the bag.
//
//   node tools/hunting-test.mjs
import { readFileSync } from 'fs';
import * as THREE from 'three';
import { zoneOf, zoneAt, zonesNear, noHunt, HUNT_LVL, ZONE_GRID } from '../src/zones.js';
import { BLOSSOM } from '../src/blossom.js';
import { EDGE } from '../src/curl/loop.js';
import { meetingCamps, campsNear } from '../src/hubs.js';
import { sample } from '../src/world.js';
import { createAnimals, SPECIES } from '../src/animals.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- 1. the hunting grounds ---------- */
const found = [];
for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const z = zoneOf(i, j); if (z && !z.kind) found.push(z); } // (the swamps' grounds: tools/swamp-life-test.mjs; the sea's: tools/sea-life-test.mjs)
ok('hunting grounds exist round the middle', found.length >= 12, `${found.length} in a 13.5 km square`);
ok('the same for everyone (asked twice, the same answer)', JSON.stringify(zoneOf(1, 2)) === JSON.stringify(zoneOf(1, 2)));
ok('each sits inside its own grid cell', found.every((z) => {
  const i = Math.floor(z.x / ZONE_GRID), j = Math.floor(z.z / ZONE_GRID);
  return z.key === i + ',' + j;
}));
ok('all well clear of the plazas', found.every((z) => meetingCamps().every((h) => Math.hypot(h.x - z.x, h.z - z.z) > z.r + 700)));
ok('on dry land', found.every((z) => sample(z.x, z.z).h > 2));
ok('170–300 m across (radius)', found.every((z) => z.r >= 170 && z.r <= 300));
{
  const z = found[0];
  ok('zoneAt finds the one you stand in', zoneAt(z.x + z.r * 0.5, z.z)?.key === z.key && zoneAt(z.x + z.r + 5, z.z)?.key !== z.key);
  ok('zonesNear lists it from outside its edge', zonesNear(z.x + z.r + 40, z.z, 60).some((q) => q.key === z.key));
}
ok('hunting opens at Lv.6', HUNT_LVL === 6);

/* ---------- 2. the animals ---------- */
// the animals themselves, from the file the game loads
globalThis.self ??= globalThis;
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const file = readFileSync(new URL('../public/assets/models/animals.glb', import.meta.url));
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '', res, rej));
const scene = new THREE.Scene();
const animals = createAnimals(scene, { protos: Object.fromEntries(Object.keys(SPECIES).map((k) => [k, gltf.scene.getObjectByName(k)])) });
const G = found.find((z) => { // a hunting ground with open dry ground in its middle
  for (let d = -40; d <= 40; d += 10) if (sample(z.x + d, z.z).h < 1 || sample(z.x, z.z + d).h < 1) return false;
  return true;
}) || found[0];
const P = { x: G.x, z: G.z };
const run = (secs, ctx, dt = 0.05) => { let t = 0; for (; t < secs; t += dt) animals.update(dt, t * 1000, P.x, P.z, ctx); };
const clearAll = () => { for (const a of [...animals.list]) { a.dead = true; a.butchered = true; a.fade = 0; } animals.update(0.016, 0, P.x + 5000, P.z, { }); };

{ // a wolf comes for you, and bites
  const bites = [];
  const [w] = animals.spawnHere('wolf', P.x + 25, P.z, 1);
  let closest = Infinity;
  for (let t = 0; t < 14; t += 0.05) { animals.update(0.05, t * 1000, P.x, P.z, { onBite: (d, a) => { if (a === w) bites.push([d, a.kind]); } }); closest = Math.min(closest, Math.hypot(w.x - P.x, w.z - P.z)); }
  ok('a wolf in its ground comes for you', closest < 3, `${closest.toFixed(1)} m at its closest`);
  ok('and bites', bites.length >= 2 && bites.every(([d]) => d === SPECIES.wolf.bite), `${bites.length} bites`);
  ok('it is on the HUD as a threat', !!animals.threat(P.x, P.z));
  clearAll();
}
{ // a lit lantern: wolves keep off
  const bites = [];
  const [w] = animals.spawnHere('wolf', P.x + 18, P.z, 1);
  run(8, { lamp: true, onBite: (d, a) => { if (a === w) bites.push(d); } });
  ok('a lit lantern sends a wolf off', Math.hypot(w.x - P.x, w.z - P.z) > 40 && bites.length === 0, `${Math.hypot(w.x - P.x, w.z - P.z).toFixed(1)} m away, ${bites.length} bites`);
  clearAll();
}
{ // not while you ride
  const bites = [];
  animals.spawnHere('wolf', P.x + 20, P.z, 1);
  run(10, { riding: true, onBite: () => bites.push(1) });
  ok('no bites while you ride through', bites.length === 0);
  clearAll();
}
{ // prey runs
  const [d] = animals.spawnHere('deer', P.x + 10, P.z, 1);
  run(4, {});
  ok('a deer bolts when you come close', Math.hypot(d.x - P.x, d.z - P.z) > 25, `${Math.hypot(d.x - P.x, d.z - P.z).toFixed(1)} m away after 4 s`);
  clearAll();
}
{ // the shot and the carcass
  const [d] = animals.spawnHere('deer', P.x, P.z + 30, 1);
  d.state = 'graze'; d.t = 99; d.speed = 0;
  animals.update(0.016, 0, P.x + 400, P.z, {}); // you far off: it stays put
  d.x = P.x; d.z = P.z + 30; d.holder.position.set(d.x, d.y, d.z);
  const c = animals.spheres(d)[0].c; // (its chest)
  const eye = new THREE.Vector3(P.x, d.y + 1.0, P.z), dir = c.clone().sub(eye).normalize();
  const hit = animals.hitTest(eye, dir, 400);
  ok('a shot at its chest finds the deer', hit && hit.a === d && !hit.head, hit ? `${hit.dist.toFixed(1)} m` : 'missed');
  const wide = animals.hitTest(eye, dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.08), 400);
  ok('a shot a hand-width wide of it misses', !wide);
  ok('one body shot drops a deer', animals.hurt(d, 1) === true && d.dead);
  animals.update(0.5, 500, d.x, d.z - 1, {});
  ok('it lies there to be dressed', animals.nearestCarcass(d.x, d.z - 1.5, 2.6) === d);
  const loot = animals.butcher(d);
  ok('dressing it gives meat, a hide and antlers', loot && loot.meat === 3 && loot.hide === 1 && loot.antler === 1 && loot.xp > 0, JSON.stringify(loot));
  ok('and it is dressed only once', animals.butcher(d) === null);
  clearAll();
}
{ // a bear takes more than one body shot
  const [b] = animals.spawnHere('bear', P.x, P.z + 60, 1);
  ok('a bear shrugs off one body shot', animals.hurt(b, 1) === false && !b.dead);
  ok('a head shot drops it', animals.hurt(b, 9) === true && b.dead);
  clearAll();
}

{ // a hunting ground is thick with game
  const view = { x: 0, z: 1 };
  run(12, { down: true, view, fogFar: 118 });
  const live = animals.list.filter((a) => !a.dead), n = live.length, prey = live.filter((a) => a.sp.prey).length;
  ok('standing in a hunting ground, plenty of game comes in round you', n >= 10 && prey >= 5, `${n} animals, ${prey} of them prey`);
  const near = live.filter((a) => Math.hypot(a.x - P.x, a.z - P.z) < 80).length;
  ok('and close enough to see through jungle and mist (most within 80 m)', near >= n * 0.6, `${near} of ${n} within 80 m`);
  ok('wolves and bears are few: one pack at a time', live.filter((a) => a.sp.predator).length <= 4, `${live.filter((a) => a.sp.predator).length}`);
  ok('they come in out of shot (beside or behind you)', live.every((a) => { const dx = a.home.x - P.x, dz = a.home.z - P.z, d = Math.hypot(dx, dz) || 1; return (dx * view.x + dz * view.z) / d <= 0.75; }));
  // walk off: herds left past the fog are let go, and new ones come in round where you are now
  const before = new Set(animals.list), bodies = new Set(animals.list.map((a) => a.holder));
  for (let t = 0; t < 30; t += 0.05) { P.z += 0.05 * 4; animals.update(0.05, t * 1000, P.x, P.z, { down: true, view, fogFar: 118 }); }
  P.z = G.z;
  ok('game keeps up with you as you walk the ground', animals.list.some((a) => !before.has(a)) && animals.list.filter((a) => !a.dead).length >= 8, `${animals.list.length} now`);
  ok('the ones let go of come back as the new ones (bodies reused, not copied again)', animals.list.some((a) => !before.has(a) && bodies.has(a.holder)));
  clearAll();
}

{ // the game stays in its hunting ground
  // a stretch of the edge with dry ground along it (no lake to pin it against)
  let ea = 0;
  for (let k = 0; k < 36; k++) {
    const t = k / 36 * Math.PI * 2;
    let ok = true;
    for (let u = -0.25; u <= 0.25 && ok; u += 0.05) for (const rr of [G.r - 30, G.r - 12, G.r - 4]) if (sample(G.x + Math.sin(t + u) * rr, G.z + Math.cos(t + u) * rr).h < 1) ok = false;
    if (ok) { ea = t; break; }
  }
  const ex = Math.sin(ea), ez = Math.cos(ea);
  const [d] = animals.spawnHere('boar', G.x + ex * (G.r - 20), G.z + ez * (G.r - 20), 1); // near the edge, you coming from the middle
  let speed = 0;
  for (let t = 0; t < 8; t += 0.05) { animals.update(0.05, t * 1000, d.x - ex * 10, d.z - ez * 10, { running: true }); speed = Math.max(speed, t > 4 ? d.speed : 0); } // you right behind it
  const out = Math.hypot(d.x - G.x, d.z - G.z) - G.r;
  ok('a boar running from you stops at the edge of its ground and runs along it', out <= 0, `${out.toFixed(1)} m from the edge`);
  ok('and keeps running along it (not stuck)', speed > 3, `${speed.toFixed(1)} m/s`);
  const [w] = animals.spawnHere('wolf', G.x + G.r - 15, G.z, 1);
  for (let t = 0; t < 10; t += 0.05) animals.update(0.05, t * 1000, G.x + G.r + 12, G.z, {}); // you just outside it
  ok('a wolf does not follow you out of its ground', Math.hypot(w.x - G.x, w.z - G.z) <= G.r, `${(Math.hypot(w.x - G.x, w.z - G.z) - G.r).toFixed(1)} m past the edge`);
  clearAll();
  // well away from any ground: nothing comes in, and a stray out there is cleared away
  let ox = G.x + G.r + 600, oz = G.z;
  for (let k = 0; k < 40 && zonesNear(ox, oz, 400).length; k++) { ox += 300; oz += 170; }
  for (let t = 0; t < 10; t += 0.05) animals.update(0.05, t * 1000, ox, oz, {});
  ok('out in the open country no animals come in', animals.list.length === 0, `${animals.list.length} there`);
  animals.spawnHere('boar', ox + 10, oz, 2);
  for (let t = 0; t < 1; t += 0.05) animals.update(0.05, t * 1000, ox, oz, {});
  ok('one that strays out there is cleared away', animals.list.length === 0, `${animals.list.length} left`);
  clearAll();
}

/* ---------- 3. hunting: the gate and going down (with a stand-in page) ---------- */
const els = new Map();
const el = () => ({ hidden: true, style: {}, textContent: '', disabled: false, classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } }, addEventListener() {}, querySelector() { return el(); } });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, el()); return els.get(id); }, body: el() };
globalThis.addEventListener = () => {};
const { createHunting } = await import('../src/hunting.js');
const items = { wood: 10, iron: 3, meat: 2, fish_minnow: 1 };
const toasts = [];
const progress = {
  state: { lvl: 3, craft: {}, items, tent: null },
  takeItem(id, n) { if ((items[id] || 0) < n) return false; items[id] -= n; return true; },
  addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
  toast: (k, t, x) => toasts.push([k, t, x]), gain() {},
};
const W = { x: G.x + G.r - 5, z: G.z, vx: -3, vz: 0, y: 0, swim: false, riding: false, grounded: true };
let respawned = null;
const hunting = createHunting({
  P: W, progress, animals, hero: { root: new THREE.Group() }, fx: { splash() {}, smoke() {} }, work: { start: () => false, anchor() {} }, crafting: null,
  tour: { active: false }, onRespawn: (s) => { respawned = s; }, onChange: { itemName: (id) => id, refresh() {} },
});
hunting.update(0.016);
ok('below Lv.6 the edge turns you back', Math.hypot(W.x - G.x, W.z - G.z) >= G.r, `${Math.hypot(W.x - G.x, W.z - G.z).toFixed(1)} m from the middle, edge at ${G.r.toFixed(0)}`);
ok('and says why', toasts.some(([k]) => k === 'Hunting ground'));
ok('a ride is turned back too', hunting.gate(G.x, G.z) === 'zone' && hunting.gate(G.x + G.r + 30, G.z) === '');
progress.state.lvl = 6;
W.x = G.x; W.z = G.z; hunting.update(0.016);
ok('at Lv.6 you may go in', hunting.zone && hunting.zone.key === G.key && hunting.gate(G.x, G.z) === '');
ok('from Lv.6 everyone carries the rifle', progress.state.craft.rifle === true);
ok('and can raise the scope', hunting.canAim());
progress.state.craft.rifle = false; progress.state.lvl = 5; W.x = G.x + G.r + 40; hunting.update(0.016);
ok('below Lv.6 no rifle is given', !progress.state.craft.rifle);
progress.state.lvl = 6; W.x = G.x; W.z = G.z; hunting.update(0.016);
hunting.bite(40, { kind: 'bear', x: W.x + 1, z: W.z, sp: { name: 'Brown bear' } });
ok('a bite takes health', hunting.hp === 60, `${hunting.hp}`);
hunting.bite(40, { kind: 'bear', x: W.x + 1, z: W.z, sp: { name: 'Brown bear' } });
hunting.bite(40, { kind: 'bear', x: W.x + 1, z: W.z, sp: { name: 'Brown bear' } });
ok('at zero you go down', hunting.down);
ok('and lose part of what you carried', items.wood === 7 && items.iron === 2 && items.meat === 1, JSON.stringify(items));
await new Promise((r) => setTimeout(r, 1600));
ok('and wake somewhere safe (at the nearest meeting camp, one every 10 km)', respawned && campsNear(respawned.x, respawned.z, 20).length > 0, JSON.stringify(respawned));
hunting.heal(100);
ok('food heals (to full at most)', hunting.hp === 100);

{ // the blossom hills: nobody hunts there (jehoon, Dec 30)
  const { sample, biome } = await import('../src/world.js'); let sea = null, open = null, all = true;
  for (let r = 0; r <= EDGE; r += 60) for (let a = 0; a < 6.28; a += 0.1) { const x = BLOSSOM.x + Math.cos(a) * r, z = BLOSSOM.z + Math.sin(a) * r; if (!noHunt(x, z)) all = false; if (!sea && biome(sample(x, z)) === 'sea' && sample(x, z).h < -4) sea = [x, z]; }
  for (const z of zonesNear(0, 0, 9000)) if (z.kind === 'sea') { open = [z.x, z.z]; break; }
  ok('the blossom hills, all of them, are no place to hunt', all && !!sea && !noHunt(G.x, G.z) && zonesNear(BLOSSOM.x, BLOSSOM.z, EDGE).length === 0);
  const at = ([x, z]) => { Object.assign(W, { x, z, y: -1, swim: true, grounded: false }); hunting.update(0.016); return hunting.canAim(); };
  await new Promise((r) => setTimeout(r, 600)); progress.state.craft.rifle = true;
  const there = at(open), here = at(sea); ok('the harpoon in the open sea, not in the hills\u2019 own waters', there && !here, `${there} ${here}`);
  at(open); hunting.enterScope(0); const up = hunting.scoped; at(sea); ok('put down there with the scope up, it comes down', up && !hunting.scoped);
  const { readFileSync } = await import('fs'), read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  ok('no marks over what swims there, and none of it can be struck', /harpoon: hunting\.has\(\) && progress\.state\.lvl >= 6 && !noHunt\(P\.x, P\.z\)/.test(read('src/main.js')) && /&& !noHunt\(a\.x, a\.z\)\)/.test(read('src/seaLife.js')) && (read('src/hunting.js').match(/animals\.hitTest/g) || []).length === 1);
}

console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
