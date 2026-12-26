// The two things the first-visit walk (tour.js) only shows. The screen is given over to them, not a button left on it:
//   · the view from a mountain top in the late sun, before you go off it on a wing (createVista)
//   · dusk by the fire: the eye goes up to the sky, there is nothing there yet, and then a whale swims over from behind
//     you, its calf at its side, and away over the land (createWhaleSight). The very whales that go over the country at
//     every dusk (whales.js): this one is only asked to come by, so nobody's first evening is an empty sky.
// Each: start(), update(dt) → true once it is over, shot(dt, eye, look) → the camera, pose(p) → the walker's, stop().
import * as THREE from 'three';
import { sample } from './world.js';
import { carried, whaleSong, SOUND_SPEED } from './echoVoice.js';

/** where the wing is opened: a snowy top over the jungle, looking into the low sun, with the sky lens hanging in the air
 *  before it (lens.js, 900 m off). tools/first-days-test.mjs holds it to it: high, a clear drop before you, nothing in
 *  the way of the flight, and the lens where the wing points */
export const PEAK = { x: 1677, z: 2508.5, face: -1.36 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

/** the way (rad) from (x, z) with the most sky over it, within `spread` of `around`; the west, where the sun has just gone, a little before the rest */
export function openWay(x, z, around = 0, spread = Math.PI, h = (a, b) => Math.max(0, sample(a, b).h)) {
  const y = h(x, z) + 2; let best = around, bs = Infinity;
  for (let k = -8; k <= 8; k++) {
    const a = around + (k / 8) * spread, s = Math.sin(a); let up = 0;
    for (let d = 15; d <= 320; d += 15) for (const q of [-0.2, 0, 0.2]) up = Math.max(up, (h(x + Math.sin(a + q) * d, z + Math.cos(a + q) * d) - y) / d);
    const score = up + 0.05 * (1 + s) + 0.02 * Math.abs(k / 8); if (score < bs) { bs = score; best = a; }
  }
  return best;
}

export const VISTA = 7.5; // s: the view, the way back to behind the walker counted in
export function createVista({ P, camera }) {
  const eyeAt = new THREE.Vector3(), lookAt = new THREE.Vector3(); let t = 0, face = 0;
  return {
    set(at) { face = at.face; },
    start() { t = 0; }, stop() {}, pose: (p) => p,
    update(dt) { t += dt; return t >= VISTA; },
    shot(dt, eye, look) {
      // from beside the walker round to behind, drawing off a little, the land opening out as it goes
      const k = ease(t / (VISTA - 0.6)), a = face + mix(0.4, 0.05, k), d = mix(3.8, 7.6, k), tall = camera.aspect < 1 ? 1.15 : 1;
      eyeAt.set(P.x - Math.sin(a) * d * tall, 0, P.z - Math.cos(a) * d * tall);
      eyeAt.y = Math.max(P.y + mix(1.9, 3.1, k), sample(eyeAt.x, eyeAt.z).h + 0.9);
      const b = face + mix(0.26, 0, k); lookAt.set(P.x + Math.sin(b) * 60, P.y + mix(1, -7, k), P.z + Math.cos(b) * 60);
      const w = ease((VISTA - t) / 1.1); eye.lerp(eyeAt, w); look.lerp(lookAt, w); return true;
    },
  };
}

export const SIGHT = 17.5;                 // s: from the last button gone to the walker's own camera again
const RISE = [0.9, 3.9], COMES = 4.4;      // s: the eye goes up between these; the whale's nose comes over your head
const HIGH = 44, SWIM = 6.4, LOOP = 420;   // m over the ground, m/s, the round it swims (m)
const DARK = [0.762, 0.806];               // the hour: from the scene's own on into the middle of the whales' (heavens.js echoHour)
/** a pod that comes from behind (x, z) and over it, heading `yaw`, its nose over the spot at the second `at` (as whales.js podAt) */
export function podOver(x, z, yaw, at, { alt = HIGH, side = 9, len = 44 } = {}) {
  const w = SWIM / LOOP, a = -yaw, cx = x + Math.cos(yaw) * side - Math.sin(yaw) * len * 0.5, cz = z - Math.sin(yaw) * side - Math.cos(yaw) * len * 0.5;
  return { x: cx - Math.cos(a) * LOOP, z: cz - Math.sin(a) * LOOP, r: LOOP, w, a0: a - w * at, alt, n: 2, squash: 1, turn: 0 };
}
export function createWhaleSight({ P, camera, whales, setTime, secs, sing = whaleSong }) {
  const eyeAt = new THREE.Vector3(), lookAt = new THREE.Vector3(), up = new THREE.Vector3(), to = new THREE.Vector3(); let t = 0, yaw = 0, sung = 0, set = false;
  const song = (d, gain, young) => { const c = carried(d * 0.6); sing({ delay: d / SOUND_SPEED, gain: gain * c.gain, cut: c.cut, pan: 0, young }); };
  return {
    start() { t = 0; sung = 0; set = false; },
    stop() { if (whales) whales.stage(null); },
    update(dt) {
      if (!set) { set = true; yaw = openWay(P.x, P.z, Math.atan2(P.x - camera.position.x, P.z - camera.position.z), 0.9); if (whales) whales.stage(podOver(P.x, P.z, yaw, secs() + COMES)); }
      t += dt; setTime(mix(DARK[0], DARK[1], ease(t / COMES)));
      if (sung === 0 && t > 1.3) { sung = 1; song(120, 1.5, false); } // (heard before it is seen)
      if (sung === 1 && t > 8.2) { sung = 2; song(70, 1.1, true); }
      return t >= SIGHT;
    },
    shot(dt, eye, look) {
      if (!set) return true;
      // from behind the walker by the fire, over the tall grass, and up: to the empty sky first, then on the whale as it goes
      const s = Math.sin(yaw), c = Math.cos(yaw), k = ease((t - RISE[0]) / (RISE[1] - RISE[0])), d = 4.4;
      eyeAt.set(P.x - s * d, 0, P.z - c * d); eyeAt.y = Math.max(P.y + mix(1.9, 2.1, k), sample(eyeAt.x, eyeAt.z).h + 1.7);
      const el = mix(0.02, 1.02, k); up.set(s * Math.cos(el), Math.sin(el), c * Math.cos(el));
      const n = whales && whales.near[0];
      if (n) { // (the head of it, a little under the middle of the picture, so there is sky before it)
        to.set(n.x + s * n.len * 0.12 - eyeAt.x, n.y - eyeAt.y, n.z + c * n.len * 0.12 - eyeAt.z).normalize();
        const f = ease((t - COMES - 0.6) / 3.2); if (to.y > 0.1) up.lerp(to, f).normalize(); // … and down after it as it goes, till the fire is in the picture too
        const g = ease((t - 10.5) / 4.5), e = Math.asin(clamp(up.y, -1, 1)), e2 = mix(e, 0.2, g), q = Math.cos(e2) / Math.max(0.05, Math.cos(e)); up.set(up.x * q, Math.sin(e2), up.z * q).normalize();
      }
      lookAt.copy(eyeAt).addScaledVector(up, 30);
      const w = ease(t / 1.6) * ease((SIGHT - t) / 1.8); eye.lerp(eyeAt, w); look.lerp(lookAt, w); return true;
    },
    /** the walker looks up too */
    pose(p) { const k = ease((t - RISE[0] - 0.5) / 2) * ease((SIGHT - t) / 1.5); return k > 0 ? { ...p, headX: (p.headX || 0) - 0.62 * k, lean: (p.lean || 0) - 0.1 * k } : p; },
  };
}
