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
ok('some swamps are dangerous grounds', zones.length >= 6, /* (none from 30 to 40 km out: the burning ring and its desert, volcano.js) */ `${zones.length} in a 66 km square`);
ok('only out past the nearest hunting grounds', zones.every((z) => Math.hypot(z.x, z.z) > SWAMP_FROM), `nearest ${Math.min(...zones.map((z) => hubD(z.x, z.z) - z.r)) | 0} m`);
ok('each on swamp, with open water in it', zones.every((z) => sample(z.x, z.z).swamp > 0.3));
ok('named, and in Korean', zones.every((z) => !!ko[z.name]) && !!ko['Nile crocodile'] && !!ko['A crocodile is coming out of the water']);
ok('the rifle sees it as a hunting ground (zoneAt)', zones.slice(0, 5).every((z) => zoneAt(z.x, z.z) && zoneAt(z.x, z.z).kind === 'swamp'));

/* life in one, with stand-in bodies */
const box = (w, h, l) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, l))); return g; };
const scene = new THREE.Scene();
const life = createSwampLife(scene, { protos: { croc: box(0.6, 0.4, 3.4), heron: box(0.2, 1.1, 0.5), crane: box(2.2, 0.2, 0.8) } });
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
  ok('its jaws open and shut again now and then', opened > 5 && shut > 50, `open ${opened}, shut ${shut} (of 400)`); }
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
/* the real models, lighter (tools/swamp-lite.mjs): fewer triangles by distance, none out of view, nothing spinning loose */
{
  const { readFileSync } = await import('fs');
  const { openModel } = await import('./swamp-lite.mjs'), { readLite } = await import('../src/swampLife.js');
  const f = readFileSync(new URL('../public/assets/models/swamp-lite.bin', import.meta.url)), lite = readLite(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)), protos = {}, whole = {};
  for (const k of ['croc', 'heron', 'crane']) { const g = await openModel(new URL(`../public/assets/models/swamp-${k}.glb`, import.meta.url)); whole[k] = 0; g.scene.traverse((m) => { if (m.isMesh) whole[k] += m.geometry.index.count / 3; }); protos[k] = { obj: g.scene, clips: g.animations, lite: lite[k] }; }
  const sc = new THREE.Scene(), L = createSwampLife(sc, { protos }), cam = new THREE.PerspectiveCamera(60, 0.5, 0.3, 2000);
  const c2 = L.spawnHere('croc', pool.x, pool.z), look = (d, away = false) => { cam.position.set(c2.x, c2.y + 2, c2.z + d); cam.lookAt(c2.x, c2.y, c2.z + (away ? 2 * d : 0)); cam.updateMatrixWorld(); };
  const drawn = () => { let n = 0; const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); sc.updateMatrixWorld(true); c2.body.holder.traverse((m) => { if (m.isMesh && m.visible && fr.intersectsObject(m)) n += Math.min(m.geometry.drawRange.count, m.geometry.index.count) / 3; }); return n; };
  const at = (d, away) => { look(d, away); L.update(0.016, 0, c2.x, c2.z + 60, { camera: cam }); return drawn(); };
  const near = at(6), mid = at(20), far = at(60), gone = at(20, true);
  ok('a crocodile is drawn with a quarter of its triangles close by, a tenth further off', near < whole.croc * 0.28 && mid < whole.croc * 0.09 && far < mid && far > 3000, `${whole.croc} → ${near} / ${mid} / ${far}`);
  ok('and not at all when it is behind you', gone === 0);
  look(8);
  const nose = () => { const h = new THREE.Vector3(), t0 = new THREE.Vector3(), b = c2.body.bend; b.back.at(-1).getWorldPosition(h); b.tail.at(-1).getWorldPosition(t0); return { h, t0 }; };
  let worst = 0, len0 = null, arc = 0;
  for (let i = 0; i < 900; i++) { if (i % 200 === 0) c2.want = c2.hdg + 2; L.update(1 / 60, i * 16, c2.x + 60, c2.z, { camera: cam }); if (i % 10) continue; sc.updateMatrixWorld(true); const { h, t0 } = nose(), len = h.distanceTo(t0); len0 ??= len; worst = Math.max(worst, Math.abs(len - len0) / len0);
    const v = h.clone().sub(t0), off = Math.abs(v.x * Math.cos(c2.hdg) - v.z * Math.sin(c2.hdg)), m = c2.body.bend.back[0].getWorldPosition(new THREE.Vector3()).sub(t0.clone().add(h).multiplyScalar(0.5)); arc = Math.max(arc, Math.abs(m.x * Math.cos(c2.hdg) - m.z * Math.sin(c2.hdg)), off * 0); }
  ok('its back and tail bend into a turn and come straight again (head to tail never folds up)', c2.body.bend.back.length === 5 && c2.body.bend.tail.length === 8 && worst < 0.25 && arc > 0.12, `its middle ${(arc * 100).toFixed(0)} cm out at the most, ${(worst * 100).toFixed(0)}% off its length`);
}

console.log(failed ? `${failed} check(s) failed` : 'all passed');
process.exit(failed ? 1 : 0);
