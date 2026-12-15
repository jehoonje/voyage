// Walking in water: every footfall where there is water underfoot splashes a little — a thin wet tap on the salt
// flat's film of water, a splash of droplets and a ring spreading out in the shallows, more and higher at a run,
// a burst when you land in it from a jump. With a sound for each (four recorded splashes, picked at random, louder
// and lower at a run).
//
// How deep the water stands is worked out where the foot comes down: the sea's and the rivers' shallows (the water
// at WATER_LEVEL over ground just below it, not yet deep enough to swim), the river up on the great falls' tableland
// and its wide pool (wonders.js fallsWater), and the salt flat while water lies on it (saltFlood).
//
// The water itself moves as it does round a boat (wake.js, the same ribbons, curl and spray at a walker's size): a
// little V of ripples opening behind you and a wash in your track, water curling up round your legs, spray torn
// off it at a run, and at each footfall a burst of spray and a ring spreading out (one instanced quad, its own pool).
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { fallsWater, saltAt, saltFlood } from './wonders.js';
import { sfx } from './sfx.js';
import { createWake } from './wake.js';

const RINGS = 24, SPLASH_VOL = 0.15; // the splashes are quiet: under everything, just there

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
  const wake = createWake(scene), KEY = {};
  const U = { uNow: { value: 0 }, uLit: { value: new THREE.Color(1, 1, 1) } };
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

  let nr = 0, now = 0, walked = 0, foot = 1, wasGrounded = true, active = false;
  const throwDrops = (x, y, z, n, up, spread, fx = 0, fz = 0, size = 1) => wake.burst(x, y, z, n, up, spread, fx, fz, size);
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
      throwDrops(x, y, z, 3 + Math.round(run * 4), 0.9 + run * 0.9, 0.35 + run * 0.4, dirx * sp, dirz * sp, 0.55);
      ring(x, y + 0.01, z, 0.35 + run * 0.2, 0.9);
    } else {
      const n = Math.round(4 + run * 8 + deep * 5 + hard * 12);
      throwDrops(x, y, z, n, 1.4 + run * 1.5 + deep * 0.6 + hard * 2.2, 0.5 + run * 0.8 + hard * 0.9, dirx * sp * 1.5, dirz * sp * 1.5, 0.75 + run * 0.35 + hard * 0.5);
      ring(x, y + 0.01, z, 0.6 + run * 0.4 + deep * 0.4 + hard * 0.7, 1.3);
      if (run > 0.5 || hard) ring(x, y + 0.01, z, 0.9 + hard, 1.6, 0.12);
    }
    const name = 'splash' + (hard || (run > 0.6 && !film && Math.random() < 0.4) ? 4 : 1 + Math.floor(Math.random() * 3));
    sfx.play(name, { vol: SPLASH_VOL * (film ? 0.32 + run * 0.15 : 0.5 + run * 0.25 + deep * 0.2 + hard * 0.3), rate: film ? 1.15 : 1 - run * 0.06 - deep * 0.08, jitter: 0.1 });
  }
  let face = 0, speed = 0, still = null;
  return {
    waterDepth,
    /** each frame after the walk is worked out. onFoot: on your feet under the physics (not swimming, riding,
     *  flying); t: the world's time of day; impact: how hard you came down this frame (physics) */
    update(dt, nowMs, P, hs, onFoot, t, light, impact = 0) {
      now = nowMs / 1000;
      U.uNow.value = still !== null ? still : now;
      wake.update(still !== null ? 0 : dt);
      const l = (light.amb.r * 0.3 + light.amb.g * 0.59 + light.amb.b * 0.11) + (light.sun.r * 0.3 + light.sun.g * 0.59 + light.sun.b * 0.11);
      U.uLit.value.setScalar(Math.min(1.3, 0.25 + l * 1.25));
      face = P.face; speed = hs;
      const grounded = onFoot && P.grounded && !P.swim;
      if (grounded && !wasGrounded && impact > 3) { // down from a jump into the shallows
        const d = waterDepth(P.x, P.z, t);
        if (d > 0.005) { step(P.x, P.z, P.y + Math.min(d, 0.6), d, 1, Math.min(1, impact / 10)); walked = 0; }
      }
      wasGrounded = grounded;
      // the water round your legs as you go: the boat's wake (wake.js) at a walker's size
      if (grounded && hs > 0.9) {
        const d = waterDepth(P.x, P.z, t);
        if (d > 0.005 && d < 1.2) {
          const deep = Math.min(1, d / 0.6), film = d < 0.06;
          wake.emit({ x: P.x, z: P.z, hdg: P.face, speed: hs * (film ? 0.6 : 1), halfL: 0.18 + 0.12 * deep, halfW: film ? 0.09 : 0.14 + 0.12 * deep,
            top: 5.5, turn: 0, motor: false, y: P.y + Math.min(d, 0.7), scale: film ? 0.45 : 0.65 + 0.3 * deep }, dt, KEY);
        }
      }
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
