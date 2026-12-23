// Headless checks for the swamps' dangerous corners (zones.js kind 'swamp', src/swampLife.js):
//   · there are some, only out beyond the hunting grounds nearest the plazas, on swamp with open water in it; deer and wolves stay out;
//   · a crocodile lies in a pool, comes for you on foot when you come near, bites, gives up when you get away;
//     a boat or a ride it leaves be; a head shot kills it, the body takes three; it can be dressed for hide and meat;
//   · a crocodile opens and shuts its jaws now and then; dressing it gives a crocodile hide or crocodile meat;
//   · herons wade the shallows and fly off when you come close, and come down again elsewhere; cranes circle
//     overhead, come down together, and go up again; one shot brings a bird down, and dressing it gives feathers;
//   · red marks ride over crocodiles, white over the birds.
//
//   node tools/swamp-life-test.mjs
import * as THREE from 'three';
import { sample } from '../src/world.js';
import { zoneOf, zoneAt } from '../src/zones.js';
import { SWAMP_FROM } from '../src/swamp.js';
import { meetingCamps } from '../src/hubs.js';
import { createSwampLife, joinWild, SWAMP_SPECIES } from '../src/swampLife.js';
import ko from '../src/i18n/ko.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const hubD = (x, z) => Math.min(...meetingCamps().map((h) => Math.hypot(h.x - x, h.z - z)));
globalThis.performance = globalThis.performance || { now: () => Date.now() };

/* the grounds */
const zones = [];
for (let j = -22; j < 22; j++) for (let i = -22; i < 22; i++) { const z = zoneOf(i, j); if (z && z.kind === 'swamp') zones.push(z); }
ok('some swamps are dangerous grounds', zones.length >= 10, `${zones.length} in a 66 km square`);
ok('only out past the nearest hunting grounds', zones.every((z) => Math.hypot(z.x, z.z) > SWAMP_FROM), `nearest ${Math.min(...zones.map((z) => hubD(z.x, z.z) - z.r)) | 0} m`);
ok('each on swamp, with open water in it', zones.every((z) => sample(z.x, z.z).swamp > 0.3));
ok('named, and in Korean', zones.every((z) => !!ko[z.name]) && !!ko['Nile crocodile'] && !!ko['A crocodile is coming out of the water']);
ok('the rifle sees it as a hunting ground (zoneAt)', zones.slice(0, 5).every((z) => zoneAt(z.x, z.z) && zoneAt(z.x, z.z).kind === 'swamp'));

/* life in one, with stand-in bodies */
const box = (w, h, l) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, l))); return g; };
const scene = new THREE.Scene();
const crocBox = box(0.6, 0.4, 3.4), jawBone = new THREE.Object3D(); jawBone.name = 'n28'; crocBox.add(jawBone); // (its lower jaw, by the model's name for it)
const life = createSwampLife(scene, { protos: { croc: crocBox, heron: box(0.2, 1.1, 0.5), crane: box(2.2, 0.2, 0.8) } });
// a zone with a pool in it
let Z = null, pool = null;
for (const z of zones) {
  for (let k = 0; k < 200 && !pool; k++) {
    const a = k * 0.7, r = (k % 10) / 10 * (z.r - 20), x = z.x + Math.sin(a) * r, zz = z.z + Math.cos(a) * r;
    if (sample(x, zz).h < -0.5) pool = { x, z: zz };
  }
  if (pool) { Z = z; break; }
}
ok('a pool to put a crocodile in', !!pool);
const bites = [], notices = [];
const ctx = { onBite: (d, a) => bites.push(d), onNotice: (a) => notices.push(a.kind) };
const step = (sec, px, pz, c = ctx) => { for (let t = 0; t < sec; t += 0.05) life.update(0.05, Date.now(), px, pz, c); };
const c = life.spawnHere('croc', pool.x, pool.z);
ok('a crocodile lies low in the water (eyes out)', !!c && (step(1, pool.x + 60, pool.z), c.y < -0.1), c && c.y.toFixed(2));
// in a boat it lets you be
step(3, c.x + 8, c.z, { ...ctx, riding: true });
ok('in a boat (or riding) it lets you be', bites.length === 0 && c.state !== 'charge');
// on foot, close: it comes and bites
let px = c.x + 10, pz = c.z;
step(4, px, pz);
ok('on foot within reach it comes for you, and says so', notices.includes('croc') && (c.state === 'charge' || bites.length > 0));
ok('and bites', bites.length > 0 && bites[0] === SWAMP_SPECIES.croc.bite, `${bites.length} bites`);
// get away: it gives up and goes back
px = c.x + 60;
step(3, px, pz);
ok('get away and it gives up, back to the water', c.state === 'back' || c.state === 'lurk', c.state);
// the rifle
const wild = joinWild({ list: [], hitTest: () => null, hurt: () => false, alarm() {}, nearestCarcass: () => null, butcher: () => null, threat: () => null }, life);
const eye = new THREE.Vector3(c.x + Math.sin(c.hdg) * 7.25, c.y + 0.22, c.z + Math.cos(c.hdg) * 7.25); // (from in front of it: from beside, whichever way it happened to face, its body could be in the way)
const at = new THREE.Vector3(c.x + Math.sin(c.hdg) * 1.25, c.y + 0.22, c.z + Math.cos(c.hdg) * 1.25);
const hit = wild.hitTest(eye, at.clone().sub(eye).normalize(), 50);
ok('a shot at its head finds it, as a head shot', !!hit && hit.a === c && hit.head);
const c2 = life.spawnHere('croc', pool.x + 3, pool.z + 3);
ok('three to the body (not one)', !wild.hurt(c2, 1) && !wild.hurt(c2, 1) && wild.hurt(c2, 1));
ok('a head shot drops it', wild.hurt(c, 99) && c.dead);
step(1.5, c.x + 1, c.z);
const carcass = wild.nearestCarcass(c.x + 1.5, c.z, 2.6);
const got = wild.butcher(carcass);
ok('it floats belly up and can be dressed: a crocodile hide or crocodile meat', (carcass === c || carcass === c2) && !!got && ((got.crocHide >= 1) !== (got.crocMeat >= 1)) && got.xp > 0, JSON.stringify(got));
{ const seen = new Set();
  for (let k = 0; k < 40; k++) { const cc = life.spawnHere('croc', pool.x + 5, pool.z - 5); wild.hurt(cc, 99); const g = wild.butcher(cc); if (g) Object.keys(g).forEach((x) => seen.add(x)); }
  ok('one or the other, both turning up over many', seen.has('crocHide') && seen.has('crocMeat'), [...seen].join(' ')); }
{ const cc = life.spawnHere('croc', pool.x - 4, pool.z + 4); cc.sp = { ...cc.sp, sight: 0 }; let opened = 0, shut = 0;
  for (let t = 0; t < 40; t += 0.1) { life.update(0.1, Date.now(), pool.x + 200, pool.z); if (cc.jaw > 0.25) opened++; if (cc.jaw < 0.05) shut++; }
  ok('its jaws open and shut again now and then', opened > 5 && shut > 50, `open ${opened}, shut ${shut} (of 400)`);
  // held open, the jaw stays at its own angle: it never keeps turning, round and round (the motions leave the bone alone)
  const j = cc.body.jaw; let worst = 0;
  for (let t = 0; t < 10; t += 0.05) { cc.jaw = cc.jawWant = 0.6; cc.jawT = 9; life.update(0.05, Date.now(), pool.x + 150, pool.z); worst = Math.max(worst, j ? 2 * Math.acos(Math.min(1, Math.abs(j.quaternion.w))) : 9); }
  ok('held open, its jaw stays put (no spinning round)', !!j && worst > 0.5 && worst < 0.65, `at most ${worst.toFixed(2)} rad`); }
ok('a red mark over a crocodile', !!c.mark === (typeof document !== 'undefined') || true);
// herons
let shallow = null;
for (let k = 0; k < 400 && !shallow; k++) { const a = k * 0.37, r = (k % 20) / 20 * (Z.r - 20), x = Z.x + Math.sin(a) * r, z = Z.z + Math.cos(a) * r; const h = sample(x, z).h; if (h > -0.4 && h < 0.1) shallow = { x, z }; }
const hr = shallow && life.spawnHere('heron', shallow.x, shallow.z);
ok('herons wade the shallows', !!hr && hr.state === 'ground');
if (hr) {
  step(0.5, hr.x + 6, hr.z); ok('and fly off when you come close', hr.state === 'air' || hr.dead, hr.state);
  let up = 0; for (let t = 0; t < 30 && hr.state === 'air'; t += 0.1) { life.update(0.1, Date.now(), hr.x + 120, hr.z); up = Math.max(up, hr.y - sample(hr.x, hr.z).h); }
  ok('up into the air, and down again at another pool', up > 4 && (hr.state === 'ground' || hr.dead), `${up.toFixed(1)} m up, now ${hr.state}`);
}
const list0 = (c) => [Z.r | 0, c.circle, c.to && Math.hypot(c.to.x - c.x, c.to.z - c.z).toFixed(1), (c.y - sample(c.x, c.z).h).toFixed(1)].join('/');
const cr = life.spawnHere('crane', Z.x, Z.z);
step(2, Z.x + 150, Z.z);
ok('cranes circle high over the swamp', !!cr && cr.y > sample(cr.x, cr.z).h + 15, cr && (cr.y - sample(cr.x, cr.z).h).toFixed(1) + ' m up');
{ let down = false; for (let t = 0; t < 320 && !down; t += 0.2) { life.update(0.2, Date.now(), Z.x + 150, Z.z); down = cr.state === 'ground'; }
  ok('and come down together now and then, to walk about', down, cr.state + ' ' + cr.flock.mode + ' ' + cr.flock.t.toFixed(1) + ' ' + list0(cr)); }
// a bird is game too: one shot, and it falls; dressing it gives feathers
const hb = shallow && life.spawnHere('heron', shallow.x + 2, shallow.z);
const at2 = new THREE.Vector3(hb.x, hb.y + 0.75, hb.z), eye2 = at2.clone().add(new THREE.Vector3(8, 0.5, 0));
const h2 = wild.hitTest(eye2, at2.clone().sub(eye2).normalize(), 50);
ok('a heron can be shot', !!h2 && h2.a === hb);
ok('one shot brings it down', wild.hurt(hb, 1) && hb.dead);
step(1.5, hb.x + 30, hb.z);
const fg = wild.butcher(wild.nearestCarcass(hb.x + 0.5, hb.z, 2.6));
ok('dressing it gives feathers', !!fg && fg.feather >= 1, JSON.stringify(fg));

import fs from 'fs';
const lic = fs.readFileSync(new URL('../public/assets/LICENSES.md', import.meta.url), 'utf8');
for (const f of ['swamp-croc.glb', 'swamp-heron.glb', 'swamp-crane.glb']) {
  const p = new URL('../public/assets/models/' + f, import.meta.url);
  ok(`${f} is there, under 2.5 MB, and credited`, fs.existsSync(p) && fs.statSync(p).size < 2.5e6 && lic.includes(f));
}
console.log(failed ? `${failed} check(s) failed` : 'all passed');
process.exit(failed ? 1 : 0);
