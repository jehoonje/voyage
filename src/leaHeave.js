// The great meadows heave (초원이 파도친다; jehoon, Jan 1): by day, at every full hour of the game's clock and for half an hour of it (twenty
// seconds), the whole land there goes in great waves like the sea, the grass, the trees and whoever stands on it with it. Then it lies still again.
// And so great that no hill stays one: each wave turns the land over, the hills sink down level with the ground and out of the level ground come
// hills as high ("언덕이 땅으로 꺼지고 평지가 언덕이 될 정도로"). Over that run shorter waves, as on any sea.
//
// Nothing is moved on the map: the ground's own height stays what it was, for walking, walls and everyone's places. Each thing is drawn so much
// higher or lower by where it stands (curl/bend.js, the one door all shaders go through), and the eye goes along (HEAVE.eye). What the
// waves do to one's feet is worked out from the same sums (leaRide.js). By the shared clock: everyone rides the same wave.
import { sstep } from './noise.js';
import { LEA_FIELDS } from './greatMeadows.js';

const F1 = new Float32Array(1), U1 = new Uint32Array(F1.buffer);
/** a number as a half float (as landMapTile.js has it, which needs the whole land) */
function half(v) { F1[0] = v; const b = U1[0], s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 255) - 112; return e <= 0 ? s : s | (e << 10) | ((b >>> 13) & 0x3ff); }

export const TALL = 3.4; // m: the short waves, from the land's own height up to a crest, and as far down
/** turned over: what stands at h (m) comes to stand at turned(h): the low land as high as the hills were, the hills as low as it lay */
export const turned = (h) => 8 + 0.8 * Math.max(0, 70 - h);
/** the two great waves that turn it over, across each other, so that it is hills that rise and not walls: m, s, how far from the wind's way */
export const GREAT = [[250, 10.5, 0.12], [290, 12.5, 1.25]].map(([l, t, r]) => ({ k: (2 * Math.PI) / l, w: (2 * Math.PI) / t, c: Math.cos(r), s: Math.sin(r) }));
export const SWING = 0.3; // (half of it is .25 each: a little over, so that where the two meet it goes all the way, and longer)
export const N = 256, CELL = 8, SPAN = N * CELL, FULL = 760, NONE = 980; // the picture of how far each place goes: m a cell, m across (it goes round and round); m from the eye, where the great waves die away
/** the waves: how long (m), how long one takes to pass (s), their share of TALL, how far turned from the wind's way (radians) */
export const WAVES = [[74, 4.7, 0.62, 0], [47, 3.8, 0.28, 0.45], [30, 3.0, 0.15, -0.6]].map(([l, t, a, r]) => ({ k: (2 * Math.PI) / l, w: (2 * Math.PI) / t, a, c: Math.cos(r), s: Math.sin(r) }));
const WINDS = [[0.8, 0.6], [-0.42, 0.907], [0.94, -0.341], [-0.7, -0.714]]; // (each field's: meadowBlades.js leaLay)
const INNER = 1600, OUTER = 2080, NEAR = 330, FAR = 640; // m: from a field's middle, where they die away; and from the eye: the land out there is drawn too coarse for them
export const SWELL = 3.5, LASTS = 20, HOUR = 40; // s: how long they take to rise (and to lie down); how long it goes on; an hour of the game's clock

/** 0..1: how high they go at a time of day (0..1) */
export function heaveAt(tod) {
  const h = tod * 24; if (h < 6 || h >= 18) return 0;
  const s = (h - Math.floor(h)) * HOUR; return sstep(0, SWELL, s) * (1 - sstep(LASTS - SWELL, LASTS, s));
}

const v4 = () => ({ x: 0, y: 0, z: 0, w: 0 });
/** amp: m, 0 asleep; eye: m, how far the eye is carried up; the rest for the shaders: A the three phases where the eye is, and amp; B the wind's way, and from the eye to the field's middle */
export const HEAVE = { amp: 0, eye: 0, T: 0, wx: 0.8, wz: 0.6, cx: 0, cz: 0, ex: 0, ez: 0, A: v4(), B: v4(), C: v4(), /** m: how far anything may be drawn from where it is */ get slack() { return this.amp > 0 ? this.amp * 17 + 4 : 0; } };
/** how far (m) each place goes when it is turned over, as leaLight.js works out the heights; version goes up with it. half: the same for the graphics chip */
export const LIFT = { m: new Float32Array(N * N), half: new Uint16Array(N * N), version: 1 };
/** h: the height at the middle of cell q, M: what kind of place (greatMeadows.js). Down by the water it stays as it is */
export function setLift(q, h, M) { const v = M.k > 0 ? (turned(h) - h) * sstep(1.5, 9, h) * M.k * sstep(40, 260, M.shore) : 0; LIFT.m[q] = v; LIFT.half[q] = half(v); }
const wrap = (i) => ((i % N) + N) % N, L = { v: 0, gx: 0, gz: 0 };
function lift(x, z) { // (between the cells' middles as the graphics chip has it)
  const u = x / CELL - 0.5, v = z / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, m = LIFT.m, j0 = wrap(j) * N, j1 = wrap(j + 1) * N, i0 = wrap(i), i1 = wrap(i + 1), p = m[j0 + i0], q = m[j0 + i1], r = m[j1 + i0], s = m[j1 + i1];
  L.v = (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + s * a) * b; L.gx = ((q - p) * (1 - b) + (s - r) * b) / CELL; L.gz = ((r - p) * (1 - a) + (s - q) * a) / CELL; return L;
}

const out = { h: 0, up: 0, gx: 0, gz: 0 }, TAU = 2 * Math.PI, from = (W, x, z) => { const H = HEAVE, kx = (H.wx * W.c - H.wz * W.s) * W.k, kz = (H.wx * W.s + H.wz * W.c) * W.k; W.kx = kx; W.kz = kz; return kx * (x - H.cx) + kz * (z - H.cz) - ((W.w * H.T) % TAU); };
/** at (x, z): h how much higher (m), up how fast it rises (m/s), gx, gz its slope. short, great: how much of either kind reaches there */
export function heave(x, z, o = out, short = 1, great = 1) {
  o.h = o.up = o.gx = o.gz = 0; const H = HEAVE; if (!(H.amp > 0)) return o;
  const k = (H.amp / TALL) * (1 - sstep(INNER, OUTER, Math.hypot(x - H.cx, z - H.cz))); if (k <= 0) return o;
  if (short > 0) for (const W of WAVES) { const p = from(W, x, z), a = W.a * k * TALL * short, c = Math.cos(p) * a; o.h += Math.sin(p) * a; o.up -= W.w * c; o.gx += W.kx * c; o.gz += W.kz * c; }
  if (great > 0) { const D = lift(x, z), g = k * great; let m = 0.5, mt = 0, mx = 0, mz = 0; for (const W of GREAT) { const p = from(W, x, z), s = Math.sin(p) * SWING; m -= Math.cos(p) * SWING; mt -= W.w * s; mx += W.kx * s; mz += W.kz * s; }
    o.h += D.v * m * g; o.up += D.v * mt * g; o.gx += (D.v * mx + D.gx * m) * g; o.gz += (D.v * mz + D.gz * m) * g; }
  return o;
}
const o2 = { h: 0, up: 0, gx: 0, gz: 0 };
/** how much higher it is drawn from where the eye is */
export const drawnUp = (x, z) => { if (!(HEAVE.amp > 0)) return 0; const d = Math.hypot(x - HEAVE.ex, z - HEAVE.ez); return heave(x, z, o2, 1 - sstep(NEAR, FAR, d), 1 - sstep(FULL, NONE, d)).h - HEAVE.eye; };

/** each frame, before anyone moves. T: the shared clock (s); k: 0..1 how much of it there is; x, z: where you are */
export function setHeave(T, k, x, z) {
  const H = HEAVE; H.amp = k > 0.002 ? TALL * k : 0; H.T = T; if (!(H.amp > 0)) return;
  const i = x > 0 ? (z > 0 ? 0 : 1) : z < 0 ? 2 : 3, f = LEA_FIELDS[i]; H.cx = f.x; H.cz = f.z; [H.wx, H.wz] = WINDS[i];
}
/** once the eye stands where it will: what the shaders are told. (x, z): the eye */
export function tellHeave(x, z) {
  const H = HEAVE, A = H.A, B = H.B, C = H.C, fr = (v) => v / SPAN - Math.floor(v / SPAN); A.w = H.amp; H.ex = x; H.ez = z; if (!(H.amp > 0)) return;
  WAVES.forEach((W, i) => { A['xyz'[i]] = from(W, x, z) % TAU; }); C.x = fr(x); C.y = fr(z); C.z = from(GREAT[0], x, z) % TAU; C.w = from(GREAT[1], x, z) % TAU;
  B.x = H.wx; B.y = H.wz; B.z = H.cx - x; B.w = H.cz - z;
}

const f = (v) => v.toFixed(6);
/** the same sums in a vertex shader: q: from the eye over the map (m); A, B, C: HEAVE's; g: its slope. hvT: LIFT (curl/bend.js puts it there for every program) */
export const HEAVE_GLSL = /* glsl */ `
#ifndef HEAVE_SUM
#define HEAVE_SUM
uniform highp sampler2D hvT;
float heaveSum(vec2 q, vec4 A, vec4 B, vec4 C, out vec2 g){
  float d = length(q), k = A.w * (1. - smoothstep(${f(INNER)}, ${f(OUTER)}, distance(q, B.zw))), m = k * (1. - smoothstep(${f(NEAR)}, ${f(FAR)}, d)), G = k / ${f(TALL)} * (1. - smoothstep(${f(FULL)}, ${f(NONE)}, d));
  vec2 X = vec2(-B.y, B.x);
  vec2 ${WAVES.map((W, i) => `k${i} = (B.xy * ${f(W.c)} + X * ${f(W.s)}) * ${f(W.k)}`).join(', ')}, ${GREAT.map((W, i) => `K${i} = (B.xy * ${f(W.c)} + X * ${f(W.s)}) * ${f(W.k)}`).join(', ')};
  vec3 p = vec3(dot(k0, q), dot(k1, q), dot(k2, q)) + A.xyz, a = vec3(${WAVES.map((W) => f(W.a)).join(', ')}) * m, c = cos(p) * a;
  vec2 P = vec2(dot(K0, q), dot(K1, q)) + C.zw, S = sin(P) * ${f(SWING)}, uv = q / ${f(SPAN)} + C.xy; const float e = ${f(1 / N)};
  float D = textureLod(hvT, uv, 0.).r, t = .5 - dot(cos(P), vec2(${f(SWING)}));
  g = k0 * c.x + k1 * c.y + k2 * c.z + G * (D * (K0 * S.x + K1 * S.y) + t * (vec2(textureLod(hvT, uv + vec2(e, 0.), 0.).r, textureLod(hvT, uv + vec2(0., e), 0.).r) - D) / ${f(CELL)});
  return dot(sin(p), a) + G * D * t;
}
#endif
`;
/** and the light on them: 1 on the level, more on the side turned to the sun, less on the other. uHvA …: HEAVE's (airlight.js) */
export const HEAVE_LIGHT = /* glsl */ `
uniform vec4 uHvA, uHvB, uHvC;
${HEAVE_GLSL}
float heaveLit(float h, vec2 g, vec3 sun){ return clamp(1. + clamp(h, -12., 12.) * .012 - dot(g, sun.xz) * .8, .42, 1.5); }
/** (for the ground: and on a slope that stands up to the eye one looks in between the blades, where it is dark) */
float heaveLight(vec2 p, vec3 sun){ if (uHvA.w <= 0.) return 1.; vec2 g, q = p - cameraPosition.xz; float h = heaveSum(q, uHvA, uHvB, uHvC, g); return heaveLit(h, g, sun) * (1. - .55 * smoothstep(.04, .34, dot(g, normalize(q + 1e-3)))); }
`;
