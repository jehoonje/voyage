// The sharks of the sea's dangerous waters and the harpoon (seaLife.js, hunting.js, main.js):
//   · a shark stays the same shark: the scan that keeps the sea's life about you no longer throws the zone's sharks
//     away and makes them again every half second (they jumped back to where they started, and a hit never stuck)
//   · so it circles in, bites, turns away (swung round, not snapped) and a few spears take it
//   · under water the hunt goes on: Aim comes first, the eye at the diver's head, breath and health over the scope,
//     the red marks no bigger through the glass
//   node tools/shark-hunt-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});
const THREE = await import('three');
const { zonesNear } = await import('../src/zones.js');
const { createSeaLife, SHARK } = await import('../src/seaLife.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const zn = zonesNear(0, 0, 9000).filter((z) => z.kind === 'sea')[0];
const box = new THREE.Box3(new THREE.Vector3(-0.5, -0.12, -0.15), new THREE.Vector3(0.5, 0.12, 0.15));
const models = { want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 0.24, 0.3), material: new THREE.MeshLambertMaterial() }], box }) };
const dt = 1 / 60;

function run(mode) {
  const life = createSeaLife(new THREE.Scene(), models, { spray: noop, heightAt: () => 0 });
  const px = zn.x + 10, pz = zn.z;
  let now = 1000, jumps = 0, bites = 0, maxTurn = 0, most = 0;
  const seen = new Set(), prev = new Map();
  const c = () => ({ py: mode === 'dive' ? -5 : -1.1, swimming: mode !== 'dive', diving: mode === 'dive', atSea: true, inSeaZone: zn, harpoon: true, down: false, onBite: () => bites++, onNotice: noop, onSting: noop });
  const step = (secs, cc = c(), x = px, z = pz) => { for (let f = 0; f < secs / dt; f++) {
    now += dt * 1000; life.update(dt, now, x, z, cc, true);
    for (const a of life.list) if (a.sp.predator) {
      seen.add(a);
      const p = prev.get(a);
      if (p) { if (Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]) > 0.5) jumps++; maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(a.yaw - p[3]), Math.cos(a.yaw - p[3])))); }
      prev.set(a, [a.x, a.y, a.z, a.yaw]);
    }
    most = Math.max(most, life.list.filter((a) => /^(stalk|charge|back)$/.test(a.state)).length);
  } };
  step(40);
  const all = life.list.filter((a) => a.sp.predator), sharks = all.filter((a) => a.kind === 'shark');
  ok(`${mode}: ${SHARK.kinds.length} sharks, great whites among them, the same ones all along`, all.length === SHARK.kinds.length && seen.size === all.length && all.length - sharks.length === 2, `${seen.size} made in 40 s`);
  ok(`${mode}: three at most come at once`, most <= SHARK.atOnce && most > 0, `${most}`);
  ok(`${mode}: big ones: none under 3.8 m, the great whites over 5`, all.every((a) => a.len >= (a.kind === 'greatWhite' ? 5.2 : 3.8)), all.map((a) => a.len.toFixed(1)).join(' '));
  ok(`${mode}: none jumps from place to place`, jumps === 0, `${jumps} jumps`);
  ok(`${mode}: they come in and bite`, bites >= 1, `${bites} bites in 40 s`);
  ok(`${mode}: turning away after a bite is a swing, not a snap`, maxTurn < 0.1, `${maxTurn.toFixed(3)} rad in a frame at most`);
  const s0 = sharks[0];
  life.hurt(s0, 2); life.hurt(s0, 2);
  step(3);
  ok(`${mode}: a hit stays with the shark`, life.list.includes(s0) && s0.hp === 2, `hp ${s0.hp}`);
  ok(`${mode}: and the third spear takes it`, life.hurt(s0, 2) === true && s0.dead);
  step(3);
  ok(`${mode}: the carcass waits to be dressed`, life.list.includes(s0) && !!life.nearestCarcass(s0.x, s0.z, 2.8));
  // far off and long after: the dead one is cleared away too
  step(2, c(), zn.x + 5000, zn.z);
  s0.deadAt -= 100000; step(1, c(), zn.x + 5000, zn.z);
  ok(`${mode}: once you are far away, the sharks (dead or alive) are let go`, !life.list.some((a) => a.sp.predator));
}
run('swim');
run('dive');

const sea = read('src/seaLife.js'), hunt = read('src/hunting.js'), main = read('src/main.js'), css = read('src/style.css');
ok('the scan leaves a dangerous water\'s sharks to their own reach', /if \(a\.sp && a\.sp\.predator && a\.zone\) continue;/.test(sea));
ok('the eye under water is at the diver\'s head', /const DIVE_EYE = 0\.55/.test(hunt) && /const eyeY = \(\) => P\.y \+ \(P\.dive \? DIVE_EYE : EYE\)/.test(hunt) && (hunt.match(/eyeY\(\)/g) || []).length >= 3);
ok('diving, Aim the harpoon comes first (Surface beside it)', /if \(P\.dive && mode === 'surface' && alt === 'aim'\) \{ mode = 'aim';[^}]*alt = 'surface'/.test(main));
ok('breath and health show over the scope under water', /body\.scoped\.diving #leftStack\{z-index:31\}/.test(css) && /body\.scoped\.diving #leftStack :is\(#breath,#hp\)\{visibility:visible!important\}/.test(css));
ok('the red marks are no bigger through the harpoon\'s glass', /markK: hunting\.seaGun \? 1 \/ HARPOON\.zoom : 1/.test(main) && /0\.055 \* k \* zk/.test(sea));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
