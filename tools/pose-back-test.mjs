// Off a ride, the body is as it was (character.js): whatever a pose has turned (a dolphin's rider sits astride, the thighs
// apart), nothing of it stays in how one swims, walks, runs, jumps, sits or stands after. Two bodies side by side: one only
// waited, the other rode; then both do the same, and every joint is compared. The other players' bodies are this same code.
//   node tools/pose-back-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear)/.test(String(k)) ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.addEventListener = noop; globalThis.localStorage = { getItem: () => null, setItem: noop, removeItem: noop }; globalThis.location = { search: '', href: 'http://x/', hostname: 'x', origin: 'http://x' }; globalThis.innerWidth = 400; globalThis.innerHeight = 700;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});
const THREE = await import('three');
const { createCharacter, POSE_KEYS } = await import('../src/character/character.js');
const { ridePose, hopPose } = await import('../src/dolphinRide.js');
const ufo = await import('../src/other/ufo.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const EXTRA = ['hipYaw', 'sway', 'shiftX', 'chestRoll', 'headX', 'headY', 'toeL', 'toeR', 'armLY', 'armRY', 'legLZ', 'legRZ', 'legLY', 'legRY'];
const src = read('src/character/character.js').match(/const KEYS = \[\.\.\.POSE_KEYS, ([^\]]*)\]/)[1].replace(/'/g, '').split(', ');
ok('every joint a pose can turn is tried here', src.join() === EXTRA.join(), src.filter((k) => !EXTRA.includes(k)).join(' '));
const all = Object.fromEntries([...POSE_KEYS, ...EXTRA].map((k, i) => [k, i % 2 ? 0.6 : -0.6]));
const SIT = { drop: -0.44, legL: -1.22, legR: -1.18, kneeL: 1.25, kneeR: 1.2, armLX: -0.55, armRX: -0.55, elbowL: -0.75, elbowR: -0.75 };
const G = (o) => ({ x: 0, y: 0, z: 0, face: 0, swim: false, grounded: true, land: 0, pace: 1, ...o });
const RIDES = { 'a dolphin': (t) => ridePose(t, t % 3 > 2 ? 1 : 0), 'a dolphin, thrown ashore': (t) => (t < 2.6 ? ridePose(t, 0) : hopPose((t - 2.6) / 1.4)), 'any pose at all, every joint turned': () => all, ...(ufo.ridePose ? { 'the saucer': (t) => ufo.ridePose(0.3, 0.2, t * 1000) } : {}) };
const AFTER = { swimming: [G({ swim: true, grounded: false }), 1.6], 'treading water': [G({ swim: true, grounded: false }), 0], walking: [G(), 1.8], running: [G(), 5.5], jumping: [G({ grounded: false }), 3], landing: [G({ land: 0.7 }), 0], sitting: [G(), 0, SIT], standing: [G(), 0] };
const dt = 1 / 60, joints = (c) => { const out = []; c.root.traverse((o) => { if (o.isBone) out.push(o); }); return out; };
const run = (c, p, v, pose, secs, t0 = 0) => { for (let i = 0; i < secs * 60; i++) c.animate(dt, p, v, typeof pose === 'function' ? pose(t0 + i * dt) : pose || null); };
const apart = (a, b) => { let m = 0, who = ''; const B = joints(b); joints(a).forEach((q, i) => { const d = q.quaternion.angleTo(B[i].quaternion) + q.position.distanceTo(B[i].position); if (d > m) { m = d; who = q.name; } }); return [m, who]; };
for (const [ride, pose] of Object.entries(RIDES)) {
  const worst = [];
  for (const [then, [p, v, sit]] of Object.entries(AFTER)) {
    const a = createCharacter(new THREE.Scene()), b = createCharacter(new THREE.Scene()); // (the first only waits)
    run(a, G(), 0, null, 4); run(b, G(), 0, pose, 4);
    const [turned] = apart(a, b);
    run(a, p, v, sit, 4); run(b, p, v, sit, 4); const [m, who] = apart(a, b); worst.push([m, then, who, turned]);
  }
  const bad = worst.filter((w) => w[0] > 0.01), w = worst.sort((x, y) => y[0] - x[0])[0];
  ok(`after ${ride}: swimming, treading water, walking, running, jumping, landing, sitting and standing as before`, !bad.length && w[3] > 0.3, bad.length ? bad.map((q) => `${q[1]} ${q[0].toFixed(2)} rad (${q[2]})`).join(', ') : `at most ${w[0].toFixed(4)} rad off`);
}
{ // and after a run, into the water (a runner's arms turn in too)
  const a = createCharacter(new THREE.Scene()), b = createCharacter(new THREE.Scene()); run(a, G(), 0, SIT, 3); run(b, G(), 0, SIT, 3); run(b, G(), 6, null, 3); run(b, G(), 0, null, 4); run(a, G(), 0, null, 7);
  let m = 0; joints(a).forEach((q, i) => { if (/Arm|thigh|shin/.test(q.name)) m = Math.max(m, q.quaternion.angleTo(joints(b)[i].quaternion)); }); ok('after a run, standing, the arms hang as before', m < 0.05, `${m.toFixed(3)} rad`); }
ok('other players are posed by the same code', /createCharacter\(scene, \{ cull: true \}\)/.test(read('src/net.js')) && /p\.char\.animate\(dt, p\.P, q\.v, pose\)/.test(read('src/net.js')));
console.log(failed ? `${failed} FAILED` : 'all good'); process.exit(failed ? 1 : 0);
