// Headless checks for how the wild animals look and move (src/animalRig.js, src/animalCoat.js, src/gulls.js):
//   · every kind is there with its three levels, a body that is closed over its bones, and coats of solid hair on the nearest;
//   · a foot put down stays put, at every pace, going straight and turning; nothing sinks into the ground or comes apart;
//   · legs are not left far behind by a turn; the mouth comes to the grass, the bear and the hare rear up;
//   · farther off it is lighter, out of view it is not drawn, and twenty of them take little to draw;
//   · the gulls keep above the ground and beat their wings; the coat's and the gulls' shaders find all the places they change.
//
//   node tools/animals-look-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'fs';
globalThis.self = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { createRig, gaitAt } = await import('../src/animalRig.js');
const { coatGeometry, coatMaterial, stretchFor, ownStretch, COATS, NEAR_M, MID_M } = await import('../src/animalCoat.js');
const { createAnimals } = await import('../src/animals.js');
const { createGulls } = await import('../src/gulls.js');
const { sample } = await import('../src/world.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const file = readFileSync(new URL('../public/assets/models/animals.glb', import.meta.url));
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '', res, rej));
const KINDS = ['deer', 'wolf', 'bear', 'boar', 'rabbit'], TOP = { deer: 10.5, wolf: 11, bear: 8.5, boar: 7.5, rabbit: 8 }, WALK = { deer: 1.3, wolf: 1.5, bear: 1.1, boar: 1, rabbit: 0.7 };

/* the bodies */
const levels = {};
for (const k of KINDS) { levels[k] = []; const o = gltf.scene.getObjectByName(k); o && o.traverse((m) => { if (m.isMesh) levels[k][+m.name.slice(-1)] = m; }); }
ok('every kind has three levels, each lighter than the last', KINDS.every((k) => levels[k].length === 3 && levels[k].every((m, i) => !i || m.geometry.index.count < levels[k][i - 1].geometry.index.count * 0.7)),
  KINDS.map((k) => k + ' ' + levels[k].map((m) => m.geometry.index.count / 3 | 0).join('/')).join(', '));
ok('the file is small', file.length < 1.7e6, `${(file.length / 1e6).toFixed(2)} MB`);
ok('every corner belongs to its bones in full', KINDS.every((k) => { const w = levels[k][0].geometry.attributes.skinWeight; for (let i = 0; i < w.count; i++) if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.02) return false; return true; }));

/* the feet: put down, they stay there */
const skeletonOf = (kind) => {
  const s = levels[kind][0].skeleton.bones, L = s.map((b) => { const c = new THREE.Bone(); c.position.copy(b.position); return c; }), B = {};
  s.forEach((b, i) => { const p = s.indexOf(b.parent); if (p >= 0) L[p].add(L[i]); B[b.name.slice(kind.length + 1)] = L[i]; });
  return B;
};
const beast = (kind, o = {}) => ({ kind, scale: 1.15, x: 0, z: 0, y: 0, hdg: 0, want: 0, speed: 0, state: 'walk', seed: 3, side: 1, biteT: 0, t: 9, flinch: 0, dead: false, antler: 1, ...o });
/** goes along at v for six seconds: how far its feet slide while down (cm a second), how low anything of a leg gets */
function travel(kind, v, turn, ground = () => 0) {
  const rig = createRig(kind, skeletonOf(kind)), a = beast(kind, { state: v > 3 ? 'flee' : 'walk' }), dt = 1 / 60, prev = [], tip = new THREE.Vector3(); let slip = 0, low = 0, sound = true, lag = 0;
  for (let i = 0; i < 360; i++) {
    a.speed = v; a.hdg += turn * dt; a.want = a.hdg + turn * 0.3; a.x += Math.sin(a.hdg) * v * dt; a.z += Math.cos(a.hdg) * v * dt; rig.update(a, dt, i * dt, ground);
    if (i < 90) continue;
    const c = Math.cos(a.hdg), s = Math.sin(a.hdg);
    rig.shape.legs.forEach((L, j) => {
      const f = rig.feet[j], M = rig.model[L.names[3]]; tip.copy(L.fet).negate().applyQuaternion(M.q).add(M.p); if (!Number.isFinite(tip.x + tip.y + tip.z)) sound = false;
      const x = a.x + (tip.x * c + tip.z * s) * a.scale, z = a.z + (tip.z * c - tip.x * s) * a.scale, y = a.y + tip.y * a.scale;
      if (f.down) { if (prev[j]) slip += Math.hypot(x - prev[j][0], z - prev[j][1]); prev[j] = [x, z]; } else prev[j] = null;
      low = Math.min(low, y - ground(x, z)); lag = Math.max(lag, Math.hypot(f.fx - a.x - (L.tip.x * c + L.tip.z * s) * a.scale, f.fz - a.z - (L.tip.z * c - L.tip.x * s) * a.scale) / (L.max * a.scale));
    });
  }
  return { slip: slip / 4.5 * 100, low: low * 100, sound, lag };
}
{
  const walk = KINDS.map((k) => travel(k, WALK[k], 0)), turn = KINDS.map((k) => travel(k, WALK[k], 1.3)), run = KINDS.map((k) => travel(k, TOP[k], 0)), show = (r) => KINDS.map((k, i) => `${k} ${r[i].slip.toFixed(1)}`).join(', ') + ' cm/s';
  ok('walking, a foot on the ground stays where it was put', walk.every((r) => r.slip < 8), show(walk));
  ok('and through a turn', turn.every((r) => r.slip < 11), show(turn));
  ok('running flat out it slides a thirtieth of the way at most', run.every((r, i) => r.slip / 100 < TOP[KINDS[i]] / 28), show(run));
  ok('no foot goes into the ground, no leg comes apart', [...walk, ...turn, ...run].every((r) => r.low > -3 && r.sound), `lowest ${Math.min(...[...walk, ...turn, ...run].map((r) => r.low)).toFixed(1)} cm`);
  ok('a turn leaves no leg far behind', turn.every((r) => r.lag < 0.9), KINDS.map((k, i) => `${k} ${turn[i].lag.toFixed(2)}`).join(', ') + ' of a leg');
  const hill = KINDS.map((k) => travel(k, WALK[k], 0, (x, z) => z * 0.3)); ok('up a slope too', hill.every((r) => r.slip < 18 && r.low > -6 && r.sound), show(hill));
}
{
  const s = KINDS.map((k) => { let far = 0; for (let v = 0.5; v < 12; v += 0.05) { const a = gaitAt(k, v, {}), b = gaitAt(k, v + 0.05, {}); far = Math.max(far, Math.abs(a.stride - b.stride) / a.stride); } return far; });
  ok('one gait grows out of another, no jump between them', s.every((x) => x < 0.25), s.map((x) => x.toFixed(2)).join(' '));
}
/* standing about */
const pose = (kind, o, secs = 3) => { const rig = createRig(kind, skeletonOf(kind)), a = beast(kind, o); for (let i = 0; i < secs * 60; i++) rig.update(a, 1 / 60, i / 60, () => 0); return rig; };
{
  const heads = KINDS.map((k) => [pose(k, { state: 'alert', seed: 5 }).model.head.p.y, Math.min(...[0, 2, 4, 6].map((x) => pose(k, { state: 'graze', seed: x }, 4).model.head.p.y))]);
  ok('its head goes down to the grass, and up when it looks about', heads.every(([up, down]) => down < up * 0.72), heads.map(([u, d], i) => `${KINDS[i]} ${u.toFixed(2)} → ${d.toFixed(2)}`).join(', ') + ' m');
  ok('a hare sits up when it is wary, a bear stands to look round', heads[4][0] > 0.3 && pose('bear', { state: 'rest', seed: 0, t: 5 }).model.head.p.y > 1.5, `${heads[4][0].toFixed(2)}, ${pose('bear', { state: 'rest', seed: 0, t: 5 }).model.head.p.y.toFixed(2)} m`);
}
/* the coats */
{
  const geo = Object.fromEntries(KINDS.map((k) => [k, coatGeometry(levels[k].map((m) => m.geometry), COATS[k])]));
  const tris = (k, d) => { stretchFor(geo[k], d); return geo[k].drawRange.count / 3; };
  ok('near ones have a coat of solid hair', KINDS.every((k) => tris(k, 5) > levels[k][0].geometry.index.count / 3 * 1.3), KINDS.map((k) => `${k} ${tris(k, 5) | 0}`).join(', '));
  ok('lighter farther off, lighter still beyond', KINDS.every((k) => tris(k, NEAR_M + 15) < tris(k, 5) * 0.5 && tris(k, MID_M * 1.6) < tris(k, NEAR_M + 15)), KINDS.map((k) => `${k} ${tris(k, 5) | 0}/${tris(k, NEAR_M + 15) | 0}/${tris(k, MID_M * 1.6) | 0}`).join(', '));
  ok('no corner of a coat is out of place', KINDS.every((k) => { const p = geo[k].attributes.position.array; for (let i = 0; i < p.length; i++) if (!(Math.abs(p[i]) < 3)) return false; const n = geo[k].attributes.position.count, ix = geo[k].index.array; for (let i = 0; i < ix.length; i++) if (ix[i] >= n) return false; return true; }));
  for (const k of KINDS) ownStretch(geo[k]);
}
/* in the game: what twenty of them take */
{
  const scene = new THREE.Scene(), life = createAnimals(scene, { protos: Object.fromEntries(KINDS.map((k) => [k, gltf.scene.getObjectByName(k)])) }), cam = new THREE.PerspectiveCamera(60, 2, 0.3, 900);
  for (let i = 0; i < 20; i++) life.spawnHere(KINDS[i % 5], -1800 + (i % 5) * 9 - 18, 1140 + 20 + (i / 5 | 0) * 16, 1);
  const y = sample(-1800, 1140).h + 2; cam.position.set(-1800, y, 1140); cam.lookAt(-1800, y, 1200); cam.updateMatrixWorld();
  const step = (n = 5) => { for (let i = 0; i < n; i++) life.update(1 / 60, i * 16, -1800, 1100, { camera: cam }); };
  const F = new THREE.Frustum(), count = () => { let t = 0, n = 0; scene.updateMatrixWorld(true); F.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const a of life.list) if (!a.mesh.frustumCulled || F.intersectsObject(a.mesh)) { // (as three leaves them out)
      n++; stretchFor(a.mesh.geometry, Math.hypot(a.x + 1800, a.z - 1140)); t += a.mesh.geometry.drawRange.count / 3; } return [n, t]; };
  step(); const [n, t] = count(); ok('twenty before you are not much to draw', n > 5 && t < 90000, `${n} drawn, ${t | 0} triangles`);
  cam.lookAt(-1800, y, 1000); cam.updateMatrixWorld(); step(); ok('behind you they are not drawn', count()[0] === 0, `${count()[0]}`);
}
/* the gulls */
{
  const scene = new THREE.Scene(), g = createGulls(scene, (x) => Math.max(0, x * 0.05), 6), wing = []; let low = 99, sound = true, far = 0;
  for (let i = 0; i < 3600; i++) { g.update(1 / 60, i / 60, 10, 0, 1); for (const b of g.birds) { low = Math.min(low, b.y - Math.max(0, b.x * 0.05)); far = Math.max(far, Math.hypot(b.x - 10, b.z)); if (!Number.isFinite(b.x + b.y + b.z)) sound = false; } wing.push(g.birds[0].amp); }
  ok('the gulls keep up in the air, round you', sound && low > 2 && far < 70, `lowest ${low.toFixed(1)} m, farthest ${far.toFixed(0)} m`);
  ok('and beat their wings and glide by turns', Math.max(...wing) > 0.8 && Math.min(...wing.slice(60)) < 0.15);
  g.update(1 / 60, 61, 10, 0, 0); ok('away from the shore there are none', g.mesh.visible === false);
}
/* the shaders: every place they change is there in three's own */
{
  const missing = [];
  for (const [name, mat] of [['coat', coatMaterial()], ['gulls', createGulls(new THREE.Scene(), () => 0, 1).mesh.material]]) {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    for (const k of ['vertexShader', 'fragmentShader']) { let s = new String(sh[k]); const watch = (str) => { const o = Object(str); o.replace = (a, b) => { const src = String(o); if (typeof a === 'string' ? !src.includes(a) : !a.test(src)) missing.push(`${name}: ${String(a).slice(0, 50)}`); return watch(String.prototype.replace.call(src, a, b)); }; return o; }; sh[k] = watch(String(s)); }
    mat.onBeforeCompile(sh); if (String(sh.vertexShader) === THREE.ShaderLib.lambert.vertexShader && String(sh.fragmentShader) === THREE.ShaderLib.lambert.fragmentShader) missing.push(name + ': nothing changed');
  }
  ok('the coat and the gulls change the shader where they mean to', !missing.length, missing.join('; '));
}
console.log(failed ? `${failed} check(s) failed` : 'all passed'); process.exit(failed ? 1 : 0);
