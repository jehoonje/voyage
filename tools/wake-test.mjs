// Headless check of the boat wake (src/wake.js): the ribbons follow the path the boat ran (a turn bends them),
// the curl rides on the hull where it is now, nothing is drawn at a crawl, and it all leaves the scene once it fades.
//
//   node tools/wake-test.mjs
import * as THREE from 'three';
import { createWake } from '../src/wake.js';
import { BOATS } from '../src/raft.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const scene = new THREE.Scene();
const wake = createWake(scene);
const K = BOATS.motor, key = {};
const boat = { x: 0, z: 0, hdg: 0, speed: 0 };
const emit = (dt) => wake.emit({ ...boat, halfL: K.halfL, halfW: K.halfW, top: K.speed, turn: boat.turn || 0, motor: true, hull: K.hull }, dt, key);
const dt = 1 / 60;
const meshes = () => scene.children.filter((m) => m.isMesh && !m.isInstancedMesh);
const ribbon = (i) => meshes().find((m) => m.renderOrder === i); // 2 = Kelvin V, 3 = wash, 4 = the curl

// a crawl leaves nothing
boat.speed = 0.5;
for (let i = 0; i < 30; i++) { wake.update(dt); emit(dt); }
ok('a crawl throws no wake', scene.children.length === 0, `children ${scene.children.length}`);

// full speed, straight ahead along +z for 3 s
boat.speed = K.speed;
for (let i = 0; i < 180; i++) { wake.update(dt); boat.z += boat.speed * dt; emit(dt); }
ok('under way: the V, the wash, the curl and the spray are in the scene', meshes().length === 3 && scene.children.some((m) => m.isInstancedMesh));
const wash = ribbon(3), kelvin = ribbon(2), sheet = ribbon(4);
ok('the wash is drawn, within its buffer', wash.geometry.drawRange.count > 6 && wash.geometry.drawRange.count <= wash.geometry.index.count, `range ${wash.geometry.drawRange.count}`);
const wp = wash.geometry.attributes.position.array;
const headZ = (wp[2] + wp[5]) / 2, stern = boat.z - K.halfL * 0.97;
ok('the wash starts at the transom', Math.abs(headZ - stern) < 0.05, `head ${headZ.toFixed(2)} stern ${stern.toFixed(2)}`);
ok('all its numbers are finite', Array.from(wp.slice(0, wash.geometry.drawRange.count)).every(Number.isFinite));
// the V opens at the Kelvin angle: the row ~2 s old is about 0.354 × the distance run wide each side
const kp = kelvin.geometry.attributes.position.array, ka = kelvin.geometry.attributes.aAge.array, kh = kelvin.geometry.attributes.aHalf.array;
let row = 0; while (row < kelvin.geometry.drawRange.count / 6 && ka[row * 2] * 3.4 < 2) row++;
const run = boat.z + K.halfL * 0.45 - (kp[row * 6 + 2] + kp[row * 6 + 5]) / 2, opened = kh[row * 2] - K.halfW * 1.75 / 2;
ok('the V opens at ~19.5°', Math.abs(opened / run - 0.354) < 0.05, `${(Math.atan(opened / run) * 180 / Math.PI).toFixed(1)}°`);
ok('the curl rides on the hull now', Math.abs(sheet.position.z - boat.z) < 1e-6 && sheet.visible);
const sh = sheet.geometry.attributes.position.array;
let lo = 0, hi = 0; for (let i = 1; i < sh.length; i += 3) { lo = Math.min(lo, sh[i]); hi = Math.max(hi, sh[i]); }
ok('the curl stands low on the water (not wings)', hi > 0.1 && hi < 0.45 && lo > -0.1, `height ${hi.toFixed(2)}`);

// a hard turn to starboard: the ribbon bends with the path instead of swinging round with the boat
for (let i = 0; i < 90; i++) {
  wake.update(dt); boat.turn = 1.2; boat.hdg += 1.2 * dt;
  boat.x += Math.sin(boat.hdg) * boat.speed * dt; boat.z += Math.cos(boat.hdg) * boat.speed * dt; emit(dt);
}
const n = wash.geometry.drawRange.count / 6 + 1, wp2 = wash.geometry.attributes.position.array;
const old = [(wp2[(n - 1) * 6] + wp2[(n - 1) * 6 + 3]) / 2, (wp2[(n - 1) * 6 + 2] + wp2[(n - 1) * 6 + 5]) / 2];
ok('after the turn the old wash still lies on the straight run (x ≈ 0)', Math.abs(old[0]) < 1.5, `x ${old[0].toFixed(2)}`);
const sa = sheet.geometry.attributes.position.array;
let cy = 0, cx = 0; // highest point on the port (x < 0) and starboard side
for (let i = 0; i < sa.length; i += 3) { if (sa[i] < 0) cy = Math.max(cy, sa[i + 1]); else cx = Math.max(cx, sa[i + 1]); }
ok('the curl stands higher on the outside of the turn', cy > cx, `port ${cy.toFixed(2)} starboard ${cx.toFixed(2)}`);

// stop: it settles and fades, and everything leaves the scene
boat.speed = 0; boat.turn = 0;
for (let i = 0; i < 60 * 5; i++) { wake.update(dt); emit(dt); }
ok('stopped: the wake fades and leaves the scene', meshes().length === 0, `meshes ${meshes().length}`);

// under way again: the same meshes come back (kept, not made anew)
boat.speed = K.speed;
for (let i = 0; i < 30; i++) { wake.update(dt); boat.z += boat.speed * dt; emit(dt); }
ok('the meshes are reused', ribbon(3) === wash);

// a jump (respawn): the ribbon starts over rather than drawing a line across the water
boat.z += 200;
for (let i = 0; i < 3; i++) { wake.update(dt); boat.z += boat.speed * dt; emit(dt); }
const wp3 = wash.geometry.attributes.position.array, m3 = wash.geometry.drawRange.count / 6 + 1;
ok('a jump starts the wash over', Math.abs((wp3[(m3 - 1) * 6 + 2] + wp3[(m3 - 1) * 6 + 5]) / 2 - boat.z) < 5);

// a hovercraft over water: a ring under its skirt even at rest, a wide lane under way, no hull curl
{
  const sc = new THREE.Scene(), wk = createWake(sc), hk = {};
  const h = { x: 0, z: 0, hdg: 0, speed: 0 };
  const hemit = () => wk.emit({ ...h, halfL: 2.1, halfW: 1.1, top: 10.2, turn: 0, hover: true }, dt, hk);
  for (let i = 0; i < 60; i++) { wk.update(dt); hemit(); }
  const ms = () => sc.children.filter((m) => m.isMesh && !m.isInstancedMesh && m.visible);
  const ring = ms().find((m) => m.renderOrder === 4);
  ok('hovering at rest: the ring under the skirt shows', !!ring, `meshes ${ms().length}`);
  ok('…and no wake is laid while still', sc.children.filter((m) => m.renderOrder === 3)[0]?.geometry.drawRange.count === 0);
  h.speed = 10.2;
  for (let i = 0; i < 120; i++) { wk.update(dt); h.z += h.speed * dt; hemit(); }
  const lane = sc.children.find((m) => m.renderOrder === 3);
  ok('under way: a lane behind it', lane.geometry.drawRange.count > 6);
  ok('…as wide as the skirt (wider than a boat\'s)', lane.geometry.attributes.aHalf.array[0] > 1.1, `half ${lane.geometry.attributes.aHalf.array[0].toFixed(2)}`);
  ok('the ring rides where it is now', Math.abs(ring.position.z - h.z) < 1e-6);
  h.speed = 0;
  for (let i = 0; i < 60 * 5; i++) wk.update(dt); // ashore: no more emits
  ok('ashore: it all fades and leaves the scene', ms().length === 0, `meshes ${ms().length}`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
