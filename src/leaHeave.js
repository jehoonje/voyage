// The great meadows heave (초원이 파도친다; jehoon, Jan 1): by day, two hours of the game's clock on and two off (eighty
// seconds each), the whole land there goes in great waves like the sea, the grass, the trees and whoever stands on it with it. Then it lies still again.
//
// Nothing is moved on the map: the ground's own height stays what it was, for walking, walls and everyone's places. Each thing is drawn so much
// higher or lower by where it stands (curl/bend.js, the one door all shaders go through), and the eye goes along (HEAVE.eye). What the
// waves do to one's feet is worked out from the same sums (leaRide.js). By the shared clock: everyone rides the same wave.
import { sstep } from './noise.js';
import { LEA_FIELDS, basinTree } from './greatMeadows.js';

export const TALL = 4.6; // m: from the land's own height up to a crest, and as far down
/** the waves: how long (m), how long one takes to pass (s), their share of TALL, how far turned from the wind's way (radians) */
export const WAVES = [[74, 4.7, 0.62, 0], [47, 3.8, 0.28, 0.45], [30, 3.0, 0.15, -0.6]].map(([l, t, a, r]) => ({ k: (2 * Math.PI) / l, w: (2 * Math.PI) / t, a, c: Math.cos(r), s: Math.sin(r) }));
const WINDS = [[0.8, 0.6], [-0.42, 0.907], [0.94, -0.341], [-0.7, -0.714]]; // (each field's: meadowBlades.js leaLay)
const INNER = 1600, OUTER = 2080, NEAR = 330, FAR = 640; // m: from a field's middle, where they die away; and from the eye: the land out there is drawn too coarse for them
/** m from the lone tree in its basin: its hill lies still, and the waves begin round its foot (jehoon: "나무 한그루 있는 분지는 계속 그대로") */
export const STILL = [215, 360];
export const SWELL = 3.5, HOUR = 40, LASTS = 2 * HOUR; // s: how long they take to rise (and to lie down); an hour of the game's clock; how long it goes on, and then is still

/** 0..1: how high they go at a time of day (0..1): from six to eight, ten to twelve and two to four, and never by night */
export function heaveAt(tod) {
  const h = tod * 24; if (h < 6 || h >= 18) return 0;
  const s = ((h - 6) % 4) * HOUR; return sstep(0, SWELL, s) * (1 - sstep(LASTS - SWELL, LASTS, s));
}

const v4 = () => ({ x: 0, y: 0, z: 0, w: 0 });
/** amp: m, 0 asleep; eye: m, how far the eye is carried up; the rest for the shaders: A the three phases where the eye is, and amp; B the wind's way, and from the eye to the field's middle */
export const HEAVE = { amp: 0, eye: 0, T: 0, wx: 0.8, wz: 0.6, cx: 0, cz: 0, ex: 0, ez: 0, tx: 0, tz: 0, A: v4(), B: v4(), C: v4(), /** m: how far anything may be drawn from where it is */ get slack() { return this.amp > 0 ? this.amp * 1.1 + Math.abs(this.eye) : 0; } };

const out = { h: 0, up: 0, gx: 0, gz: 0 };
/** at (x, z): h how much higher (m), up how fast it rises (m/s), gx, gz its slope */
export function heave(x, z, o = out) {
  o.h = o.up = o.gx = o.gz = 0; const H = HEAVE; if (!(H.amp > 0)) return o;
  const m = H.amp * (1 - sstep(INNER, OUTER, Math.hypot(x - H.cx, z - H.cz))) * sstep(STILL[0], STILL[1], Math.hypot(x - H.tx, z - H.tz)); if (m <= 0) return o;
  for (const W of WAVES) { const kx = (H.wx * W.c - H.wz * W.s) * W.k, kz = (H.wx * W.s + H.wz * W.c) * W.k, p = kx * (x - H.cx) + kz * (z - H.cz) - ((W.w * H.T) % (2 * Math.PI)), a = W.a * m, c = Math.cos(p) * a; o.h += Math.sin(p) * a; o.up -= W.w * c; o.gx += kx * c; o.gz += kz * c; }
  return o;
}
/** how much higher it is drawn from where the eye is */
export const drawnUp = (x, z) => (HEAVE.amp > 0 ? heave(x, z).h * (1 - sstep(NEAR, FAR, Math.hypot(x - HEAVE.ex, z - HEAVE.ez))) - HEAVE.eye : 0);

/** each frame, before anyone moves. T: the shared clock (s); k: 0..1 how much of it there is; x, z: where you are */
export function setHeave(T, k, x, z) {
  const H = HEAVE; H.amp = k > 0.002 ? TALL * k : 0; H.T = T; if (!(H.amp > 0)) return;
  const i = x > 0 ? (z > 0 ? 0 : 1) : z < 0 ? 2 : 3, f = LEA_FIELDS[i]; H.cx = f.x; H.cz = f.z; { const t = basinTree(i); H.tx = t.x; H.tz = t.z; } [H.wx, H.wz] = WINDS[i];
}
/** once the eye stands where it will: what the shaders are told. (x, z): the eye */
export function tellHeave(x, z) {
  const H = HEAVE, A = H.A, B = H.B; A.w = H.amp; H.ex = x; H.ez = z; if (!(H.amp > 0)) return;
  WAVES.forEach((W, i) => { const kx = (H.wx * W.c - H.wz * W.s) * W.k, kz = (H.wx * W.s + H.wz * W.c) * W.k, p = kx * (x - H.cx) + kz * (z - H.cz) - ((W.w * H.T) % (2 * Math.PI)); A['xyz'[i]] = p % (2 * Math.PI); });
  B.x = H.wx; B.y = H.wz; B.z = H.cx - x; B.w = H.cz - z; H.C.x = H.tx - x; H.C.y = H.tz - z;
}

/** Whoever stands there is carried up and down whole, and a step or two of ground with them: each point of a body went by the wave just where it was, and
 *  on a slope a figure was pulled askew (jehoon: "캐릭터가 찌그러지고"). x, z from the eye, how high, how wide (m; the land goes over into the wave by WIDE times that) */
export const BODIES = 6, WIDE = 2.8, carried = new Float32Array(BODIES * 4);
/** who: [[x, z, m], …], oneself first; the nearest to the eye are taken */
export function carry(who) { carried.fill(0); let n = 0; for (const [x, z, m] of who) { if (n >= BODIES) break; if (Math.hypot(x - HEAVE.ex, z - HEAVE.ez) > 90) continue; carried.set([x - HEAVE.ex, z - HEAVE.ez, heave(x, z).h, m], n++ * 4); } }

const f = (v) => v.toFixed(6);
/** the same sums in a shader: q: from the eye over the map (m); A, B: HEAVE's; g: its slope */
export const HEAVE_GLSL = /* glsl */ `
#ifndef HEAVE_SUM
#define HEAVE_SUM
float heaveSum(vec2 q, vec4 A, vec4 B, vec4 C, out vec2 g){
  float m = A.w * (1. - smoothstep(${f(INNER)}, ${f(OUTER)}, distance(q, B.zw))) * smoothstep(${f(STILL[0])}, ${f(STILL[1])}, distance(q, C.xy)) * (1. - smoothstep(${f(NEAR)}, ${f(FAR)}, length(q)));
  vec2 X = vec2(-B.y, B.x);
  vec2 ${WAVES.map((W, i) => `k${i} = (B.xy * ${f(W.c)} + X * ${f(W.s)}) * ${f(W.k)}`).join(', ')};
  vec3 p = vec3(dot(k0, q), dot(k1, q), dot(k2, q)) + A.xyz, a = vec3(${WAVES.map((W) => f(W.a)).join(', ')}) * m, c = cos(p) * a;
  g = k0 * c.x + k1 * c.y + k2 * c.z; return dot(sin(p), a);
}
#endif
`;
/** and the light on them: 1 on the level, less in a trough and on the side turned from the sun. uHvA, uHvB: HEAVE's A and B (airlight.js) */
export const HEAVE_LIGHT = /* glsl */ `
uniform vec4 uHvA, uHvB, uHvC;
${HEAVE_GLSL}
float heaveLit(float h, vec2 g, vec3 sun){ return clamp(1. + h * .045 - dot(g, sun.xz) * .95, .45, 1.5); }
/** (for the ground: and on a slope that stands up to the eye one looks in between the blades, where it is dark) */
float heaveLight(vec2 p, vec3 sun){ if (uHvA.w <= 0.) return 1.; vec2 g, q = p - cameraPosition.xz; float h = heaveSum(q, uHvA, uHvB, uHvC, g); return heaveLit(h, g, sun) * (1. - .55 * smoothstep(.04, .34, dot(g, normalize(q + 1e-3)))); }
`;
