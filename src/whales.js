// The memory sea (기억의 바다): whales that swim over the dry land at dusk, at dawn, and faintly all night.
//
// All of this was sea floor once. The ring heard that sea for a very long time (heavens.js), and in the hour of echoes
// it plays it back: whales come over the hills, big as they were, slow, a hundred metres up where the water was, and
// under them the light of the old waves moves over the ground again (terrainMaterial.js). They do not know the sea is
// gone. They sing.
//
// Where they are is worked out from the world's clock alone (podAt): a pod to most stretches of country each night,
// going round it in one long loop, so two people standing together look up at the same whale. Light only: nothing to
// bump into, nothing to hunt.
import * as THREE from 'three';
import { gltfLoader } from './glb.js';
import { hash2 } from './noise.js';
import { sample } from './world.js';
import { echoHour } from './heavens.js';
import { DAY_LENGTH } from './sky.js';
import { ATMOS } from './atmos.js';
import { carried, whaleSong, SOUND_SPEED } from './echoVoice.js';

export const COUNTRY = 2600; // m: a stretch of country, with its own pod
const SHOW = 1700, SPEED = 5.2; // how far off one is drawn (m); m/s

/** Which night of the world this is (it turns a little after dawn), from the world's seconds */
export const nightOf = (secs) => Math.floor(secs / DAY_LENGTH);

/** the pod of country (ci, cj) on a night, or null: { x, z the middle of its loop, r, w (rad/s), a0, alt, n } */
export function podAt(ci, cj, night) {
  const h = (k) => hash2(ci * 71 + k * 13 + night * 3.7, cj * 57 - k * 29 + night * 1.3);
  if (h(1) > 0.78) return null; // (some stretches keep still tonight)
  const r = 420 + h(4) * 460;
  return { x: (ci + 0.5 + (h(2) - 0.5) * 0.5) * COUNTRY, z: (cj + 0.5 + (h(3) - 0.5) * 0.5) * COUNTRY, r, w: (SPEED / r) * (h(5) < 0.5 ? 1 : -1), a0: h(6) * 6.283, alt: 62 + h(7) * 46, n: h(8) < 0.55 ? 2 : h(8) < 0.8 ? 1 : 3, squash: 0.62 + h(9) * 0.38, turn: h(10) * 3.14 };
}
/** where whale i of a pod is at the world's second s: { x, z, yaw (which way it swims, atan2(dx, dz)), dy, len } */
export function whaleAt(p, i, s) {
  const back = [0, 0.055, -0.13][i] * Math.sign(p.w) * -1, out = [0, 24, -52][i], a = p.a0 + p.w * s + back;
  const at = (q) => { const c = Math.cos(q) * (p.r + out), d = Math.sin(q) * (p.r + out) * p.squash; return [p.x + c * Math.cos(p.turn) - d * Math.sin(p.turn), p.z + c * Math.sin(p.turn) + d * Math.cos(p.turn)]; };
  const [x, z] = at(a), [x2, z2] = at(a + p.w * 0.6);
  return { x, z, yaw: Math.atan2(x2 - x, z2 - z), dy: Math.sin(s * 0.07 + i * 1.7) * 9 + [0, -9, 14][i], len: [44, 21, 38][i] };
}

const VERT = /* glsl */ `
uniform float uT, uLen;
varying vec3 vN, vV; varying vec3 vP;
void main(){
  vec3 p = position; float x = p.x + .5; // 0 at the nose … 1 at the flukes
  // it swims as whales do, up and down, the wave growing toward the tail; the long flippers trail and beat slowly
  float amp = .006 + .075 * x * x * x, ph = uT * 1.05 - x * 2.6;
  float dy = sin(ph) * amp, sl = cos(ph) * -2.6 * amp + sin(ph) * .225 * x * x;
  float fl = smoothstep(.1, .26, abs(p.z)) * (1. - smoothstep(.4, .62, x));
  dy += sin(uT * .8 - 1.) * .07 * fl * fl; p.x += fl * .03 * sin(uT * .8);
  p.y += dy;
  vec3 n = normalize(vec3(normal.x - sl * normal.y, normal.y + sl * normal.x, normal.z));
  vec4 wp = modelMatrix * vec4(p, 1.);
  vN = normalize(mat3(modelMatrix) * n); vV = wp.xyz - cameraPosition; vP = position;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = /* glsl */ `
uniform float uT, uK, uSeed;
varying vec3 vN, vV, vP;
float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  float d = length(vV); vec3 v = vV / d, n = normalize(vN);
  float rim = pow(max(1. - abs(dot(n, v)), 0.), 2.2);
  // the old sea's light still playing over its back
  vec2 q = vP.xz * vec2(16., 22.) + vP.y * 7. + uSeed;
  float cs = abs(sin(q.x + sin(q.y * .8 + uT * .7) * 1.7) + sin(q.y * 1.1 + sin(q.x * .9 - uT * .6) * 1.6));
  float net = pow(1. - smoothstep(0., .5, cs), 3.) * smoothstep(-.2, .7, n.y);
  // and stars in it: it is made of what the ring kept
  vec3 c = floor(vP * 120.); float st = step(.985, h(c)) * (.5 + .5 * sin(uT * 2. + h(c + 3.) * 40.));
  // the grooves under its throat
  float gr = smoothstep(.55, 1., sin(vP.z * 260.)) * smoothstep(-.02, -.06, vP.y) * smoothstep(.1, -.15, vP.x);
  vec3 col = mix(vec3(.2, .55, .8), vec3(.55, .9, .95), rim) * (rim * .8 + .075) + vec3(.5, .85, .85) * net * .3 + vec3(1., .95, .85) * st * .7 + vec3(.6, .85, 1.) * gr * .12;
  col *= uK * exp(-d / 1000.) * (1. - smoothstep(${(SHOW * 0.8).toFixed(1)}, ${SHOW.toFixed(1)}, d));
  gl_FragColor = vec4(col, 1.);
}`;
const MOTE_VERT = /* glsl */ `
attribute vec4 aS; uniform float uT, uPx, uLen; varying float vA;
void main(){
  // bubbles of light it leaves: let go along its side, rising and falling behind
  float life = fract(aS.w + uT * .045); vec3 p = vec3((aS.x - .5) * uLen * .9 + life * 34., aS.y * uLen * .1 + life * life * 26. - 2., (aS.z - .5) * uLen * .3 * (1. + life * 1.6));
  p.y += sin(uT * .7 + aS.w * 40.) * 1.2;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vA = smoothstep(0., .1, life) * (1. - life); gl_PointSize = clamp(uPx * 900. * (.25 + aS.x * .5) / -mv.z, 1., 14.);
  gl_Position = projectionMatrix * mv;
}`;
const MOTE_FRAG = /* glsl */ `
uniform float uK; varying float vA;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d * d * 5.) + .5 * smoothstep(.75, .9, d) * smoothstep(1., .92, d); gl_FragColor = vec4(vec3(.5, .85, .95) * a * vA * uK, 1.); }`;

export function createWhales({ scene, onSee = () => {}, file = 'assets/models/echo-whale.glb' }) {
  let geo = null, asked = false;
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const pool = [], motes = new Float32Array(90 * 4); for (let i = 0; i < motes.length; i++) motes[i] = hash2(i * 3.1, 7.7 - i);
  function ask() {
    if (asked) return; asked = true;
    gltfLoader().load(file, (g) => { let m = null; g.scene.traverse((o) => { if (o.isMesh) m = o; }); if (!m) return; m.updateWorldMatrix(true, false); geo = m.geometry.clone().applyMatrix4(m.matrixWorld); }, undefined, () => { asked = false; });
  }
  function body(i) {
    if (pool[i]) return pool[i];
    const U = { uT: { value: 0 }, uK: { value: 0 }, uSeed: { value: i * 3.7 }, uLen: { value: 40 }, uPx: { value: 1 } };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.FrontSide, ...add }));
    mesh.frustumCulled = false; mesh.renderOrder = 904;
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3)); mg.setAttribute('aS', new THREE.BufferAttribute(motes, 4));
    const pts = new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, ...add })); pts.frustumCulled = false; pts.renderOrder = 904;
    const g = new THREE.Group(), turn = new THREE.Group(); turn.add(mesh); g.add(turn, pts); g.visible = false; scene.add(g);
    return (pool[i] = { g, turn, mesh, pts, U, ground: null });
  }
  let near = [], lookT = 0, songT = 6, seen = 0, staged = null;
  const M = ATMOS.memory.value;
  return {
    /** the whales in sight now: [{ x, y, z, d }], nearest first */
    get near() { return near; },
    /** one pod and no other, wherever the rest are tonight (the first-visit walk's own whale: tourView.js); null: the country's again */
    stage(p) { staged = p; near = []; lookT = 0; },
    /** call every frame. secs: the world's own seconds (clock.js serverNow / 1000); t: its time of day; k: 0 hides them (under a roof, under the sea); side(a): how far to the right a direction lies, −1..1;
     *  mute: seen only, no song and nobody there to have met them (behind the title) */
    update(dt, now, px, pz, secs, t, k = 1, side = () => 0, mute = false) {
      const hour = echoHour(t) * k;
      if (hour > 0.01 || echoHour(t + 0.02) > 0.01) ask();
      if (!geo || hour < 0.01) { for (const b of pool) if (b) b.g.visible = false; near = []; M.w = 0; return; }
      if (staged) { if (!near.length) for (let q = 0; q < staged.n; q++) near.push({ p: staged, q, d: 0, key: 'staged,' + q }); }
      else if ((lookT -= dt) <= 0 || !near.length) {
        lookT = 0.5; near = [];
        const ci = Math.floor(px / COUNTRY), cj = Math.floor(pz / COUNTRY), night = nightOf(secs);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const p = podAt(ci + i, cj + j, night); if (!p) continue;
          for (let q = 0; q < p.n; q++) { const w = whaleAt(p, q, secs), d = Math.hypot(w.x - px, w.z - pz); if (d < SHOW) near.push({ p, q, d, key: `${ci + i},${cj + j},${q}` }); }
        }
        near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, 4);
      }
      const T = now / 1000;
      for (let i = 0; i < Math.max(near.length, pool.length); i++) {
        const n = near[i]; if (!n) { if (pool[i]) pool[i].g.visible = false; continue; }
        const b = body(i), w = whaleAt(n.p, n.q, secs);
        // over the land as it rises and falls, taking its time about it
        const g = Math.max(0, sample(w.x, w.z).h); if (b.key !== n.key) { b.key = n.key; b.ground = g; } b.ground += (g - b.ground) * Math.min(1, dt * 0.12);
        n.x = w.x; n.z = w.z; n.y = b.ground + n.p.alt + w.dy; n.len = w.len; n.d = Math.hypot(w.x - px, w.z - pz);
        b.g.visible = true; b.g.position.set(n.x, n.y, n.z); b.g.rotation.y = w.yaw + Math.PI / 2; // (its nose is at −x)
        b.turn.scale.setScalar(w.len); b.turn.rotation.set(Math.sign(n.p.w) * 0.12, 0, Math.sin(secs * 0.07 + n.q * 1.7 + 1.57) * -0.1);
        b.U.uT.value = T * (w.len < 30 ? 1.6 : 1) + n.q * 2; b.U.uK.value = hour * 1.05; b.U.uLen.value = w.len; b.U.uPx.value = Math.min(devicePixelRatio || 1, 2);
      }
      // the old light on the ground under the nearest
      const a = near[0];
      if (a) { M.x = a.x; M.y = a.z; M.z = 150; M.w = hour * 0.5 * Math.max(0, 1 - Math.max(0, a.d - 260) / 260); } else M.w = 0;
      if (a && !staged && !mute && a.d < 700) { seen += dt; if (seen > 3) { seen = -1e9; onSee(a); } }
      if (a && !staged && !mute && (songT -= dt) <= 0) {
        songT = 13 + Math.random() * 16;
        const s = near[Math.floor(Math.random() * Math.min(2, near.length))], d = Math.hypot(s.d, s.y || 80), c = carried(d * 0.6);
        if (d < 1300) whaleSong({ delay: d / SOUND_SPEED, gain: 1.5 * c.gain * (0.4 + 0.6 * hour), cut: c.cut, pan: side(Math.atan2(s.x - px, s.z - pz)), young: s.len < 30 });
      }
    },
  };
}
