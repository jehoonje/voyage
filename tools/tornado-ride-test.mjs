// The whole of being carried off by the tornado (tornadoRide.js), played through on a stand-in page: it takes one who
// comes too near, the controls go and always come back (also after an error on the way), the eye never loses the
// player, never goes under the ground, never jumps, and one stands on one's feet five kilometres and more away; no
// second time straight after.
//   node tools/tornado-ride-test.mjs
const cls = new Set(), noop = () => {}, el = () => ({ style: {}, hidden: false, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { body: { classList: { add: (...a) => a.forEach((c) => cls.add(c)), remove: (...a) => a.forEach((c) => cls.delete(c)), contains: (c) => cls.has(c) } }, getElementById: el, createElement: el, addEventListener: noop, hidden: false };
globalThis.matchMedia = () => ({ matches: true, addEventListener: noop }); globalThis.localStorage ??= { getItem: () => null, setItem: noop }; globalThis.addEventListener ??= noop; globalThis.location ??= { search: '', hostname: '' };
const THREE = await import('three');
const { createTornado, GRACE } = await import('../src/tornadoRide.js');
const T = await import('../src/tornado.js'); const { sample } = await import('../src/world.js');
const { DROP_T } = T;
let failed = 0; const ok = (name, c, extra = '') => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const squares = []; for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) { const A = T.anchorOf(i, j); if (A) squares.push(A); }

export function play(A, { fps = 60, seed = 1, breakAt = 0, force = 200, watch = null } = {}) {
  let q = seed * 7919 + 13; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  cls.clear(); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 0.46, 0.3, 3600), log = { said: [], begun: 0, ended: null, clips: [] };
  const P = { x: A.x, y: sample(A.x, A.z).h, z: A.z, vx: 0, vy: 0, vz: 0, face: 0.6, grounded: true, swim: false, land: 0 }, cam = { yaw: 0.6 + seed, pitch: 0.3, dist: 9, cur: 9 };
  const hero = { root: { visible: true }, play: (n) => { if (breakAt && log.at > breakAt && n === null) return; log.clips.push(n); } };
  const floor = (x, z) => sample(x, z).h;
  const tw = createTornado({ scene, P, camera, cam, hero, fx: { dust: noop }, sfx: { make: noop, thud: noop }, buzz: noop, tt: (s) => s, toast: (k, t) => log.said.push(t), floor, solids: () => [], begin: () => log.begun++, end: (e) => { log.ended = e; }, force, rnd });
  const dt = 1 / fps, day0 = 1000.55, v = new THREE.Vector3(), m = new THREE.Matrix4(), out = { log, P, cam, tw, cls: null, far: 0, near: 1e9, low: 1e9, lost: 0, jump: 0, wait: 0, secs: 0, frames: 0, spin: 0, landAt: null };
  camera.position.set(P.x + 5, P.y + 5, P.z + 7); camera.lookAt(P.x, P.y + 1, P.z); let t = 0, was = null, face = P.face;
  while (!tw.on && t < 200) { tw.update(dt, day0 + t / T.DAY_SECS, { day: 1 }); P.x += tw.wind.x * dt * 0.35; P.z += tw.wind.z * dt * 0.35; P.y = floor(P.x, P.z); t += dt; }
  out.wait = t; out.from = { x: P.x, z: P.z }; out.taken = tw.on; out.hid = cls.has('cinema'); const t0 = t;
  while (tw.on && t - t0 < 90) {
    log.at = t - t0; if (breakAt && t - t0 > breakAt) { tw.abort(); break; }
    tw.step(dt); if (!tw.on) break; tw.aim(dt, (x, z) => Math.max(0, sample(x, z).h)); tw.update(dt, day0 + t / T.DAY_SECS, { day: 1 }); t += dt; out.frames++;
    out.spin += Math.abs(P.face - face); face = P.face;
    const d = camera.position.distanceTo(v.set(P.x, P.y + 0.9, P.z)); out.far = Math.max(out.far, d); out.near = Math.min(out.near, d); out.low = Math.min(out.low, camera.position.y - Math.max(0, sample(camera.position.x, camera.position.z).h));
    m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); v.applyMatrix4(m); if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95 || v.z > 1) out.lost++;
    const o = camera.position.clone().sub(v.set(P.x, P.y, P.z)); if (was) out.jump = Math.max(out.jump, o.distanceTo(was)); was = o;
    if (![P.x, P.y, P.z, P.tiltX, P.tiltZ, P.face, camera.position.x, camera.quaternion.x].every(Number.isFinite)) out.lost += 1e6;
    if (watch) watch(t - t0, tw, camera, P);
  }
  out.secs = t - t0; out.after = { cinema: cls.has('cinema'), fov: camera.fov, on: tw.on }; out.dist = Math.hypot(P.x - out.from.x, P.z - out.from.z); out.up = P.y - floor(P.x, P.z);
  // and again at once?
  let again = false; for (let k = 0; k < 20 * 30; k++) { tw.update(1 / 20, day0 + (t + k / 20) / T.DAY_SECS, { day: 1 }); if (tw.on) again = true; } out.again = again;
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('tornado-ride-test.mjs')) {
  const runs = []; let n = 0; for (const A of squares.filter((_, i) => i % 5 === 0)) for (const fps of [60, 24]) runs.push(play(A, { fps, seed: ++n }));
  const all = (f) => runs.every(f), most = (f) => Math.max(...runs.map(f)), least = (f) => Math.min(...runs.map(f));
  ok('it comes, and takes one who only stands there', all((r) => r.taken), `(after ${least((r) => r.wait).toFixed(0)}–${most((r) => r.wait).toFixed(0)} s from 200 m)`);
  ok('every window put away, the controls gone', all((r) => r.log.begun === 1 && r.hid));
  ok('and there again on the ground', all((r) => !r.after.cinema && !r.after.on && r.log.ended));
  ok('five kilometres and more away', all((r) => r.dist > 5000), `(${(least((r) => r.dist) / 1000).toFixed(1)}–${(most((r) => r.dist) / 1000).toFixed(1)} km)`);
  ok('on one’s feet, upright, on the ground', all((r) => Math.abs(r.up) < 0.05 && r.P.grounded && !r.P.tiltX && !r.P.tiltZ));
  ok('spinning all the while on the way up', all((r) => r.spin > 130), `(${(least((r) => r.spin) / 6.283).toFixed(0)} times round oneself at the least)`);
  ok('all of it seen: the player never out of the picture', all((r) => r.lost === 0), `(${most((r) => r.lost)} frames lost)`);
  ok('the eye neither in one’s face nor lost far off', least((r) => r.near) > 2.2 && most((r) => r.far) < 32, `(${least((r) => r.near).toFixed(1)}–${most((r) => r.far).toFixed(1)} m)`);
  ok('never under the ground', least((r) => r.low) > 0.4, `(${least((r) => r.low).toFixed(1)} m)`); ok('no cut: it never jumps', all((r) => r.jump < 2.6), `(at most ${most((r) => r.jump).toFixed(1)} m between two frames)`);
  ok('the view as wide again as before', all((r) => Math.abs(r.after.fov - 60) < 1e-6)); ok('under 37 s in all', most((r) => r.secs) < 37, `(${least((r) => r.secs).toFixed(0)}–${most((r) => r.secs).toFixed(0)} s)`);
  ok('not a second time straight after', all((r) => !r.again), `(${GRACE} s)`); ok('said when one is near', all((r) => r.log.said.includes('A great sandstorm is whirling over the desert')));
  for (const at of [0.5, 9, 25]) { const r = play(squares[3], { breakAt: at, seed: 9 }); ok(`something wrong ${at} s in: on the ground, the controls back`, !r.after.cinema && !r.after.on && Math.abs(r.up) < 0.05 && r.dist > 5000 && r.log.ended); }
  void DROP_T; console.log(failed ? `\n${failed} FAILED` : '\nall passed'); process.exit(failed ? 1 : 0);
}
