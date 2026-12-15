// Walking in water: every footfall where there is water underfoot splashes a little — a thin wet tap on the salt
// flat's film of water, a splash of droplets and a ring spreading out in the shallows, more and higher at a run,
// a burst when you land in it from a jump. With a sound for each (four recorded splashes, picked at random, louder
// and lower at a run).
//
// How deep the water stands is worked out where the foot comes down: the sea's and the rivers' shallows (the water
// at WATER_LEVEL over ground just below it, not yet deep enough to swim), the river up on the great falls' tableland
// and its wide pool (wonders.js fallsWater), and the salt flat while water lies on it (saltFlood).
//
// Drawn as one Points (the droplets, flying on the GPU from where and when they were thrown) and one instanced
// quad (the rings): two draw calls, with fixed pools that are written only when something is thrown.
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { fallsWater, saltAt, saltFlood } from './wonders.js';
import { sfx } from './sfx.js';

const DROPS = 192, RINGS = 24, G = 9.8;

/** how deep the water stands at (x, z) over the ground there (0: dry) */
export function waterDepth(x, z, t) {
  const g = sample(x, z).h;
  let d = 0;
  if (g < WATER_LEVEL) d = WATER_LEVEL - g; // the sea's and the rivers' own shallows
  const wl = fallsWater(x, z);
  if (wl > 0 && wl > g) d = Math.max(d, wl - g); // up on the falls' tableland
  if (saltAt(x, z) > 0.9) { // the salt flat: a film of water, while it lies there (patchy as it dries)
    const f = saltFlood(t);
    if (f > 0.5 || (f > 0.05 && Math.random() < f * 1.6)) d = Math.max(d, 0.03);
  }
  return d;
}

const DROP_VERT = /* glsl */ `
attribute vec4 aFrom; attribute vec4 aVel; // xyz, the time it was thrown; xyz velocity, its size
uniform float uNow, uPx;
varying float vA;
void main(){
  float t = uNow - aFrom.w;
  vec3 p = aFrom.xyz + aVel.xyz * t + vec3(0., -${G.toFixed(1)} * .5 * t * t, 0.);
  // gone once it falls back below where it started (into the water again), or after a second at most
  vA = (t >= 0. && t < 1.1 && p.y > aFrom.y - .05) ? 1. - smoothstep(.6, 1.1, t) : 0.;
  vec4 mv = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA > 0. ? aVel.w * uPx * 420. / max(.5, -mv.z) : 0.;
}`;
const DROP_FRAG = /* glsl */ `
uniform vec3 uLit; varying float vA;
void main(){
  vec2 c = gl_PointCoord - .5; float d = length(c);
  if (vA <= 0. || d > .5) discard;
  // a bead of water: bright on its upper edge, clear in the middle
  float rim = smoothstep(.5, .32, d) * (.55 + .45 * smoothstep(.1, -.3, c.y));
  gl_FragColor = vec4(uLit * vec3(.9, .96, 1.), rim * .85 * vA);
}`;
const RING_VERT = /* glsl */ `
attribute vec4 aAt; attribute vec2 aSize; // xyz, the time it started; the widest it opens, how long it lasts
uniform float uNow;
varying vec2 vUv; varying float vAge;
void main(){
  vAge = (uNow - aAt.w) / aSize.y;
  float r = (vAge >= 0. && vAge < 1.) ? aSize.x : 0.;
  vUv = position.xz * 2.;
  vec3 p = aAt.xyz + vec3(position.x * r * 2., 0., position.z * r * 2.);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const RING_FRAG = /* glsl */ `
uniform vec3 uLit; varying vec2 vUv; varying float vAge;
void main(){
  if (vAge < 0. || vAge >= 1.) discard;
  float r = length(vUv), at = 1. - (1. - vAge) * (1. - vAge); // opens quickly, then slows
  float band = smoothstep(.07, 0., abs(r - at)) + smoothstep(.05, 0., abs(r - at * .62)) * .45; // a ring, and one inside it
  float a = band * (1. - vAge) * (1. - smoothstep(.9, 1., r)) * .5;
  if (a < .005) discard;
  gl_FragColor = vec4(uLit * vec3(.92, .97, 1.), a);
}`;

export function createWading(scene) {
  // droplets
  const from = new Float32Array(DROPS * 4).fill(-99), vel = new Float32Array(DROPS * 4);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
  const aFrom = new THREE.BufferAttribute(from, 4), aVel = new THREE.BufferAttribute(vel, 4);
  aFrom.setUsage(THREE.DynamicDrawUsage); aVel.setUsage(THREE.DynamicDrawUsage);
  dg.setAttribute('aFrom', aFrom); dg.setAttribute('aVel', aVel);
  const U = { uNow: { value: 0 }, uPx: { value: 1 }, uLit: { value: new THREE.Color(1, 1, 1) } };
  const drops = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, transparent: true, depthWrite: false }));
  drops.frustumCulled = false;
  drops.renderOrder = 6;
  scene.add(drops);
  // rings
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const rg = new THREE.InstancedBufferGeometry();
  rg.index = quad.index; rg.setAttribute('position', quad.getAttribute('position'));
  const at = new Float32Array(RINGS * 4).fill(-99), size = new Float32Array(RINGS * 2);
  const aAt = new THREE.InstancedBufferAttribute(at, 4), aSize = new THREE.InstancedBufferAttribute(size, 2);
  aAt.setUsage(THREE.DynamicDrawUsage); aSize.setUsage(THREE.DynamicDrawUsage);
  rg.setAttribute('aAt', aAt); rg.setAttribute('aSize', aSize);
  rg.instanceCount = RINGS;
  const rings = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  rings.frustumCulled = false;
  rings.renderOrder = 5;
  scene.add(rings);

  let nd = 0, nr = 0, now = 0, walked = 0, foot = 1, wasGrounded = true, active = false;
  function throwDrops(x, y, z, n, up, spread, fx = 0, fz = 0) {
    for (let i = 0; i < n; i++) {
      const k = nd++ % DROPS, a = Math.random() * 6.283, s = spread * (0.4 + Math.random() * 0.6);
      from.set([x + Math.cos(a) * 0.08, y, z + Math.sin(a) * 0.08, now], k * 4);
      vel.set([Math.cos(a) * s + fx * (0.4 + Math.random() * 0.5), up * (0.55 + Math.random() * 0.6), Math.sin(a) * s + fz * (0.4 + Math.random() * 0.5), 0.06 + Math.random() * 0.07], k * 4);
    }
    aFrom.needsUpdate = true; aVel.needsUpdate = true;
  }
  function ring(x, y, z, r, life, delay = 0) {
    const k = nr++ % RINGS;
    at.set([x, y, z, now + delay], k * 4); size.set([r, life], k * 2);
    aAt.needsUpdate = true; aSize.needsUpdate = true;
  }
  /** a foot coming down at (x, z) into water d deep (surface at y). run 0..1 */
  function step(x, z, y, d, run, hard = 0) {
    const film = d < 0.06, deep = Math.min(1, d / 0.5);
    const dirx = Math.sin(face), dirz = Math.cos(face), sp = Math.min(1, speed / 5);
    if (film) { // the salt flat's film: a wet tap, a few beads, a fine ring
      throwDrops(x, y, z, 3 + Math.round(run * 4), 0.9 + run * 0.9, 0.35 + run * 0.4, dirx * sp, dirz * sp);
      ring(x, y + 0.01, z, 0.35 + run * 0.2, 0.9);
    } else {
      const n = Math.round(8 + run * 14 + deep * 8 + hard * 16);
      throwDrops(x, y, z, n, 1.6 + run * 1.6 + deep * 0.8 + hard * 2.2, 0.5 + run * 0.7 + hard * 0.9, dirx * sp * 1.5, dirz * sp * 1.5);
      ring(x, y + 0.01, z, 0.6 + run * 0.4 + deep * 0.4 + hard * 0.7, 1.3);
      if (run > 0.5 || hard) ring(x, y + 0.01, z, 0.9 + hard, 1.6, 0.12);
    }
    const name = 'splash' + (hard || (run > 0.6 && !film && Math.random() < 0.4) ? 4 : 1 + Math.floor(Math.random() * 3));
    sfx.play(name, { vol: film ? 0.32 + run * 0.15 : 0.5 + run * 0.25 + deep * 0.2 + hard * 0.3, rate: film ? 1.15 : 1 - run * 0.06 - deep * 0.08, jitter: 0.1 });
  }
  let face = 0, speed = 0, still = null;
  return {
    waterDepth,
    /** each frame after the walk is worked out. onFoot: on your feet under the physics (not swimming, riding,
     *  flying); t: the world's time of day; impact: how hard you came down this frame (physics) */
    update(dt, nowMs, P, hs, onFoot, t, light, impact = 0) {
      now = nowMs / 1000;
      U.uNow.value = still !== null ? still : now;
      U.uPx.value = Math.min(devicePixelRatio, 2);
      const l = (light.amb.r * 0.3 + light.amb.g * 0.59 + light.amb.b * 0.11) + (light.sun.r * 0.3 + light.sun.g * 0.59 + light.sun.b * 0.11);
      U.uLit.value.setScalar(Math.min(1.3, 0.25 + l * 1.25));
      face = P.face; speed = hs;
      const grounded = onFoot && P.grounded && !P.swim;
      if (grounded && !wasGrounded && impact > 3) { // down from a jump into the shallows
        const d = waterDepth(P.x, P.z, t);
        if (d > 0.005) { step(P.x, P.z, P.y + Math.min(d, 0.6), d, 1, Math.min(1, impact / 10)); walked = 0; }
      }
      wasGrounded = grounded;
      if (!grounded || hs < 0.4) { walked = Math.min(walked, 0.3); return; }
      walked += hs * dt;
      const run = Math.max(0, Math.min(1, (hs - 2.6) / 2));
      const stride = 0.62 + run * 0.42; // a footfall every this far
      if (walked < stride) return;
      walked -= stride;
      foot = -foot;
      const sx = Math.cos(P.face) * 0.13 * foot, sz = -Math.sin(P.face) * 0.13 * foot; // left foot, right foot
      const x = P.x + Math.sin(P.face) * 0.25 + sx, z = P.z + Math.cos(P.face) * 0.25 + sz;
      const d = waterDepth(x, z, t);
      if (d <= 0.005 || d > 1.1) return; // dry, or so deep it is wading, not stepping
      active = true;
      step(x, z, P.y + Math.min(d, 0.7), d, run);
    },
    /** testing aid: throw one footfall's splash where you stand; hold: stop it this many seconds in, for a picture */
    test(P, d = 0.3, run = 1, hold = null) { step(P.x, P.z, P.y + d, d, run); still = hold === null ? null : now + hold; },
    get splashed() { return active; },
  };
}
