// The open sea's waves (FFT 바다 파도) and its spray (물보라).
//
// A Tessendorf FFT swell, after forbiddenlink/ocean-simulator's OceanCascade (MIT, see public/assets/LICENSES.md):
// a wind-blown Phillips spectrum on a 64 × 64 grid over a 64 m patch, turned back into heights and sideways (choppy)
// displacements by an inverse FFT on the CPU about 30 times a second, and handed to the water's shader as one small
// half-float texture (r: dx, g: height, b: dz, a: foam where the crests fold over). The water's plane (sky.js) gets a
// grid dense near the eye, lifted by that texture at two scales (so the patch does not show as a tiling), and its
// normals and whitecaps from it too. The waves stand only on open water: a mask of how deep and how open the sea is,
// worked out round the eye a few rows a frame, eases them out toward the shore, and rivers, swamps and the shallows
// stay flat. Swimmers bob on the same heights (heightAt, physics.js), and seen from below the surface is a bright
// Snell's window ringed by the dark of the water (underwater.js sets that colour).
//
// The spray: soft white specks thrown up where a crest folds over near the eye, along the surf at the shore, and on
// demand (a dolphin's leap, a whale blowing, a swimmer diving in: spray(x, y, z, n, power)).
import * as THREE from 'three';
import { sample, biome } from './world.js';
import { ATMOS } from './atmos.js';
import { SURF_GLSL, SURF_T, SURF_FAR } from './surf.js';

export const FFT_N = 64, PATCH = 64;
const GRAV = 9.81, CHOP = 1.25, RMS = 0.12; // the calm sea's height spread (m): crests ±0.2 or so; a storm about doubles it
const OCT2 = 0.41, OCT2_H = 0.3, OCT2_D = 0.4; // the second, smaller scale of the same waves (turned and shrunk)
const MASK_N = 64, MASK_SPAN = 400, MASK_MOVE = 40, MASK_ROWS = 4; // the open-sea mask round the eye (6 m a texel)
const FADE = [120, 170]; // the waves die away this far from the eye (the far water is a speck in the haze)

/** in-place inverse FFT of an n × n grid of interleaved complex numbers (unscaled), radix 2 */
export function makeFFT(n) {
  const bits = Math.round(Math.log2(n));
  const rev = new Uint16Array(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const cs = new Float64Array(n / 2), sn = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / n); sn[i] = Math.sin(2 * Math.PI * i / n); }
  const re = new Float64Array(n), im = new Float64Array(n);
  function line(a, off, step) {
    for (let i = 0; i < n; i++) { const k = off + rev[i] * step * 2; re[i] = a[k]; im[i] = a[k + 1]; }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, ts = n / size;
      for (let s = 0; s < n; s += size) for (let j = 0; j < half; j++) {
        const wr = cs[j * ts], wi = sn[j * ts], a1 = s + j, b1 = a1 + half;
        const tr = re[b1] * wr - im[b1] * wi, ti = re[b1] * wi + im[b1] * wr;
        re[b1] = re[a1] - tr; im[b1] = im[a1] - ti; re[a1] += tr; im[a1] += ti;
      }
    }
    for (let i = 0; i < n; i++) { const k = off + i * step * 2; a[k] = re[i]; a[k + 1] = im[i]; }
  }
  return {
    inverse2D(a) {
      for (let r = 0; r < n; r++) line(a, r * n * 2, 1);
      for (let c = 0; c < n; c++) line(a, c * 2, n);
    },
  };
}

/** a seeded generator (every player's sea is the same sea) */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** how white the water is where the surface folds by f (1 − the Jacobian, at the swell's height k: a storm folds more) */
export const foamOf = (f, k = 1) => Math.max(0, Math.min(1, (f * k - 0.1) * 6));

/** The swell itself: step(t) works out the surface at time t into h (heights), dx, dz (sideways), and how far it
 *  folds (foam: 1 − the Jacobian), each n × n. */
export function createSwell({ n = FFT_N, L = PATCH, wind = 7.5, dir = [0.84, 0.54], seed = 1207 } = {}) {
  const fft = makeFFT(n);
  const N2 = n * n;
  const h0 = new Float64Array(N2 * 2), om = new Float64Array(N2), kx = new Float64Array(N2), kz = new Float64Array(N2), kl = new Float64Array(N2);
  const H = new Float64Array(N2 * 2), DX = new Float64Array(N2 * 2), DZ = new Float64Array(N2 * 2);
  const h = new Float32Array(N2), dx = new Float32Array(N2), dz = new Float32Array(N2), foam = new Float32Array(N2);
  const rand = rng(seed);
  const gauss = () => { const u = Math.max(1e-9, rand()), v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const Lw = wind * wind / GRAV, small = Lw * 0.001;
  const dl = Math.hypot(dir[0], dir[1]), wx = dir[0] / dl, wz = dir[1] / dl;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = j * n + i;
    const a = (i < n / 2 ? i : i - n) * 2 * Math.PI / L, b = (j < n / 2 ? j : j - n) * 2 * Math.PI / L;
    const k = Math.hypot(a, b);
    kx[q] = a; kz[q] = b; kl[q] = k; om[q] = Math.sqrt(GRAV * k);
    const g1 = gauss(), g2 = gauss();
    if (k < 1e-6) continue;
    const c = (a * wx + b * wz) / k;
    let P = Math.exp(-1 / ((k * Lw) ** 2)) / k ** 4 * c * c * Math.exp(-((k * small) ** 2));
    if (c < 0) P *= 0.07; // little runs against the wind
    const s = Math.sqrt(P / 2);
    h0[q * 2] = g1 * s; h0[q * 2 + 1] = g2 * s;
  }
  let norm = 1;
  function step(t) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i, m = ((n - j) % n) * n + ((n - i) % n); // (-k)
      const c = Math.cos(om[q] * t), s = Math.sin(om[q] * t);
      const ar = h0[q * 2], ai = h0[q * 2 + 1], pr = h0[m * 2], pi = h0[m * 2 + 1];
      const re = ar * c - ai * s + pr * c - pi * s, im = ar * s + ai * c - pr * s - pi * c;
      H[q * 2] = re; H[q * 2 + 1] = im;
      const k = kl[q];
      if (k < 1e-6) { DX[q * 2] = DX[q * 2 + 1] = DZ[q * 2] = DZ[q * 2 + 1] = 0; continue; }
      DX[q * 2] = im * kx[q] / k; DX[q * 2 + 1] = -re * kx[q] / k;
      DZ[q * 2] = im * kz[q] / k; DZ[q * 2 + 1] = -re * kz[q] / k;
    }
    fft.inverse2D(H); fft.inverse2D(DX); fft.inverse2D(DZ);
    for (let q = 0; q < N2; q++) { h[q] = H[q * 2] * norm; dx[q] = DX[q * 2] * norm * CHOP; dz[q] = DZ[q * 2] * norm * CHOP; }
    // where the sideways squeeze folds the surface over (the Jacobian dips): white water
    const e = L / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i, l = j * n + (i + n - 1) % n, r = j * n + (i + 1) % n, d = ((j + n - 1) % n) * n + i, u = ((j + 1) % n) * n + i;
      const jx = (dx[r] - dx[l]) / (2 * e), jz = (dz[u] - dz[d]) / (2 * e), jxz = (dx[u] - dx[d]) / (2 * e), jzx = (dz[r] - dz[l]) / (2 * e);
      foam[q] = 1 - ((1 + jx) * (1 + jz) - jxz * jzx); // (how far it folds: whitecaps where this runs high, foamOf)
    }
  }
  // scaled once so the calm sea's heights spread RMS metres
  step(0);
  let ss = 0; for (let q = 0; q < N2; q++) ss += h[q] * h[q];
  norm = RMS / Math.max(1e-9, Math.sqrt(ss / N2));
  step(0);
  /** bilinear, as the GPU's linear filter reads it (u in patches) */
  const at = (arr, u, v) => {
    const fx = u * n - 0.5, fz = v * n - 0.5, x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const i0 = ((x0 % n) + n) % n, i1 = (i0 + 1) % n, j0 = ((z0 % n) + n) % n, j1 = (j0 + 1) % n;
    return (arr[j0 * n + i0] * (1 - tx) + arr[j0 * n + i1] * tx) * (1 - tz) + (arr[j1 * n + i0] * (1 - tx) + arr[j1 * n + i1] * tx) * tz;
  };
  return { n, L, h, dx, dz, foam, step, at };
}

const rot2 = (x, z) => [x * 0.8 - z * 0.6, x * 0.6 + z * 0.8];

/** how much swell (0..1) the sea at (x, z) carries: none on dry land, in rivers and swamps, easing in from the shallows */
export function openSea(x, z) {
  const s = sample(x, z);
  if (s.h > -0.4 || biome(s) !== 'sea') return 0;
  const d = -s.h, t = Math.min(1, Math.max(0, (d - 0.6) / 6.4));
  return t * t * (3 - 2 * t);
}

/** one texel of the sea mask at (x, z): [how open (openSea), the sea itself here (0/1), how deep (m)] */
export function seaTexel(x, z) {
  const s = sample(x, z), sea = biome(s) === 'sea';
  if (!sea || s.h > -0.4) return [0, sea ? 1 : 0, sea ? Math.max(0, -s.h) : 0];
  const d = -s.h, t = Math.min(1, Math.max(0, (d - 0.6) / 6.4));
  return [t * t * (3 - 2 * t), 1, d];
}
/** spread the sea out over the land beside it (g: 1 on the sea, falling off over ~3 texels, ~18 m, inland): the beach
 *  the surf can reach. In place on g (n × n). */
export function spreadShore(g, n, passes = 3) {
  const t = new Float32Array(g.length);
  for (let k = 0; k < passes; k++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i;
      let m = g[q];
      if (i > 0) m = Math.max(m, g[q - 1] * 0.72); if (i < n - 1) m = Math.max(m, g[q + 1] * 0.72);
      if (j > 0) m = Math.max(m, g[q - n] * 0.72); if (j < n - 1) m = Math.max(m, g[q + n] * 0.72);
      t[q] = m;
    }
    g.set(t);
  }
  return g;
}

/** a texel of the fine depth map at (x, z): m below the sea's level (the beach beside it below 0), −2 elsewhere;
 *  shore(x, z): the coarse mask's beach (0 off it) */
export function fineDepth(x, z, shore) {
  const s = sample(x, z);
  if (biome(s) === 'sea') return Math.min(14, Math.max(-2, -s.h));
  if (s.h < 3 && shore(x, z) > 0.02) return Math.max(-2, -s.h);
  return -2;
}

const OCEAN_VERT = /* glsl */ `
#include <fog_pars_vertex>
uniform sampler2D tWave, tMask;
uniform vec4 uMask;
uniform vec3 uEye;
uniform vec4 uCalm;
uniform float uL, uAmp;
varying vec3 vWorld;
varying float vAmp, vShoal, vSurfE, vSeaD;
${SURF_GLSL}
vec2 rot2(vec2 p){ return vec2(p.x * .8 - p.y * .6, p.x * .6 + p.y * .8); }
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  vec2 m = (wp.xz - uMask.xy) / uMask.z;
  float inside = step(0., m.x) * step(m.x, 1.) * step(0., m.y) * step(m.y, 1.);
  vec4 mk = texture2D(tMask, m) * inside;
  float a = mk.r * uAmp * (1. - smoothstep(${FADE[0]}., ${FADE[1]}., distance(wp.xz, uEye.xz)));
  a *= 1. - uCalm.w * (1. - smoothstep(uCalm.z * .5, uCalm.z, distance(wp.xz, uCalm.xy))); // (the boat you are on rides a calm patch)
  if (a > .001) {
    vec3 w = texture2D(tWave, wp.xz / uL).rgb + texture2D(tWave, rot2(wp.xz) / (uL * ${OCT2})).rgb * vec3(${OCT2_D}, ${OCT2_H}, ${OCT2_D});
    wp.xyz += w * a;
  }
  // the waves in the shallows (surf.js): crests heaping up as they come in and breaking, then the bore running on to
  // the beach, where the same wave runs up the sand (terrainMaterial.js)
  float near = 1. - smoothstep(${FADE[0]}., ${FADE[1]}., distance(wp.xz, uEye.xz));
  vSeaD = seaD(wp.xz); vShoal = 0.; vSurfE = .5;
  near *= 1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., distance(wp.xz, uEye.xz)); // (the fine depth map reaches only so far)
  if (vSeaD > -1.5 && vSeaD < 11. && near > 0.) {
    float e;
    vShoal = shoalWave(wp.xz, vSeaD, e) * near * (1. - uCalm.w * (1. - smoothstep(uCalm.z * .5, uCalm.z, distance(wp.xz, uCalm.xy))));
    vSurfE = e;
    wp.y += vShoal;
  }
  vWorld = wp.xyz; vAmp = a;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG_HEAD = /* glsl */ `
uniform sampler2D tWave;
uniform float uL, uSeaGlow; // (uSeaGlow: the glowing sea, glowSea.js; not the sky's own uGlow, which the whole-sky reflection reads)
uniform vec3 uDeep;
varying float vAmp, vShoal, vSurfE, vSeaD;
${SURF_GLSL}
vec2 rot2(vec2 p){ return vec2(p.x * .8 - p.y * .6, p.x * .6 + p.y * .8); }
float wh(vec2 p){ return texture2D(tWave, p / uL).g + texture2D(tWave, rot2(p) / (uL * ${OCT2})).g * ${OCT2_H}; }
vec2 waveSlope(vec2 p){ float e = .45; return vec2(wh(p + vec2(e, 0.)) - wh(p - vec2(e, 0.)), wh(p + vec2(0., e)) - wh(p - vec2(0., e))) / (2. * e); }
float waveFoam(vec2 p){ return texture2D(tWave, p / uL).a + texture2D(tWave, rot2(p) / (uL * ${OCT2})).a * .4; }
`;

// seen from below: Snell's window (the sky squeezed into a bright circle overhead, ~97° across), dark water round
// it, and the sun through the moving surface — not one disc but a dancing glitter, with light rippling across the
// whole underside (fine ripples on the swell break it up), brightest toward the sun
const UNDERSIDE = /* glsl */ `
  if (!gl_FrontFacing) {
    vec2 sl0 = waveSlope(p) * vAmp;
    vec2 rp = vec2(0.);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 dr = vec2(cos(fi * 2.4 + .3), sin(fi * 2.4 + .3));
      float k = 1.4 + fi * 1.35;
      rp += dr * cos(dot(p, dr) * k - uTime * (1.1 + fi * .5)) * (.06 / (1. + fi * .45));
    }
    vec3 nu = normalize(vec3(g.x * .05 - sl0.x * 2.2 + rp.x, 1., g.y * .05 - sl0.y * 2.2 + rp.y));
    vec3 vu = normalize(vWorld - cameraPosition);
    float cu = dot(vu, nu);
    vec3 tu = refract(vu, -nu, 1.333);
    float win = smoothstep(.6, .72, cu);
    vec3 skyU = mix(uHorizon, uTop, pow(clamp(tu.y, 0., 1.), .6)) * (.6 + .5 * uDay);
    skyU = mix(skyU, vec3(dot(skyU, vec3(.33))) * 1.15, .3);
    float sd = max(dot(normalize(tu + vec3(0., 1e-4, 0.)), uDir), 0.);
    float glit = pow(sd, 300.) * 9. + pow(sd, 50.) * 1.1 + pow(sd, 12.) * .16;
    // the light's net across the underside (the same moving lines the floor gets)
    vec2 q1 = p * .8 + rp * 6. + vec2(uTime * .09, uTime * .05), q2 = p * 1.5 - rp * 5. + vec2(-uTime * .12, uTime * .08);
    float n1 = abs(sin(q1.x * 2.1 + sin(q1.y * 1.7 + uTime * .6) * 1.6) + sin(q1.y * 2.4 + sin(q1.x * 1.9 - uTime * .5) * 1.6));
    float n2 = abs(sin(q2.x * 2.1 + sin(q2.y * 1.7 - uTime * .7) * 1.6) + sin(q2.y * 2.4 + sin(q2.x * 1.9 + uTime * .4) * 1.6));
    float net = pow(1. - smoothstep(0., .3, n1), 3.) * .7 + pow(1. - smoothstep(0., .3, n2), 3.) * .45;
    float toSun = pow(max(dot(normalize(vec3(vu.x, 0., vu.z) + 1e-4), normalize(vec3(uDir.x, 0., uDir.z) + 1e-4)), 0.), 2.);
    vec3 cu3 = mix(uDeep * 1.15 * (.85 + rp.x * 3.), skyU, win);
    cu3 += uSunCol * glit * win * uDay;
    cu3 += uSunCol * net * (.18 + .55 * win) * (.35 + .65 * toSun) * uDay;
    cu3 += uSunCol * .22 * (1. - abs(win * 2. - 1.)) * uDay; // the window's rim glitters
    gl_FragColor = vec4(cu3, .97);
    #include <fog_fragment>
    return;
  }
`;

/** the water's fragment shader (sky.js WATER_FRAG) with the waves put in: their slope, foam, the shallows' breakers
 *  and the view from below; null if that shader no longer has the lines this hooks onto */
export function patchWater(fs) {
  const ok = fs.includes('varying vec3 vWorld;') && fs.includes('vec3 n = normalize(vec3(g.x * .07, 1., g.y * .07));') && fs.includes('gl_FragColor = vec4(c, mix(.4, .95, fres));');
  if (!ok) return null;
  return fs.replace('varying vec3 vWorld;', 'varying vec3 vWorld;\n' + FRAG_HEAD)
        .replace('vec3 n = normalize(vec3(g.x * .07, 1., g.y * .07));', `${UNDERSIDE}
  vec2 sl = waveSlope(p) * vAmp;
  float dF = seaD(p); // (worked out here, not carried from the corners: smooth, with no grid in it)
  if (dF > -1.5 && dF < 11. && abs(vShoal) > .0005) { // the shallows' crests tilt the surface too: a lit back, a shaded front
    float e1, e2, e0; float h0 = shoalWave(p, dF, e0);
    sl += vec2(shoalWave(p + vec2(.5, 0.), dF, e1) - h0, shoalWave(p + vec2(0., .5), dF, e2) - h0) / .5 * 1.4;
  }
  vec3 n = normalize(vec3(g.x * .07 - sl.x * 2.2, 1., g.y * .07 - sl.y * 2.2));`)
        .replace('gl_FragColor = vec4(c, mix(.4, .95, fres));', `float fo = clamp((waveFoam(p) * vAmp - .1) * 6., 0., 1.);
  // whitewater where the shallows' waves break: the crest curling white, a bore of foam behind it thinning out
  if (dF > -1.5 && dF < 11.) {
    float e; shoalWave(p, dF, e);
    float x = e > .5 ? e - 1. : e;
    float brk = 1. - smoothstep(.3, 1.3 * uSurfA, dF); // where it breaks
    float lipF = exp(-pow(x * 18., 2.)) * brk; // the crest curling over, white
    float trail = exp(-max(x, 0.) * 11.) * step(0., x) * brk * .75; // the bore of foam behind it, thinning out
    float edge = (1. - smoothstep(0., .4, dF)) * .45; // a little foam always at the waterline
    // broken up into lace and bubbles, so it melts into the water at its edges, never a cut-out shape
    float lace = sf_n(p * 1.6 + vec2(x * 3., x * -2.)) * .6 + sf_n(p * 5.1 - x * 2.) * .4;
    float sea = (lipF + trail + edge) * smoothstep(.2, .85, lace + (lipF + trail) * .25);
    fo = max(fo, clamp(sea, 0., .9) * smoothstep(-.3, .05, dF) * (1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., distance(p, cameraPosition.xz))));
  }
  c = mix(c, vec3(.93, .97, .98) * (.3 + .7 * uDay), fo * .85);
  // by night, where it is stirred, the sea shines blue (glowSea.js): the folding crests, in clumps
  if (uSeaGlow > .01) c += vec3(.1, .62, 1.) * fo * uSeaGlow * (.55 + .45 * sin(p.x * .7 + uTime * 1.3) * sin(p.y * .9 - uTime)) * 1.4;
  gl_FragColor = vec4(c, mix(mix(.4, .95, fres), .92, fo * .85));`);
}
/** the shaders as the water uses them (tools/lens-glsl-check.mjs builds them) */
export const OCEAN_SHADERS = { vert: OCEAN_VERT, patchWater };

/** a grid 700 m across, dense in the middle (≈0.8 m) and coarse at the rim: the waves are only near the eye */
function oceanGrid(size = 700, seg = 220) {
  const half = size / 2, f = (u) => half * (0.18 * u + 0.82 * u * u * u);
  const pos = new Float32Array((seg + 1) * (seg + 1) * 3), idx = [];
  for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
    const k = (j * (seg + 1) + i) * 3;
    pos[k] = f(i / seg * 2 - 1); pos[k + 1] = -f(j / seg * 2 - 1); pos[k + 2] = 0; // (in the plane's own xy, as PlaneGeometry)
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** soft round specks for the spray */
function speckTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext && c.getContext('2d');
  if (x && x.createRadialGradient) {
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * env: the sky (sky.js), whose water plane this takes over. Returns { update, heightAt, foamAt, spray, uniforms, swell }.
 */
export function createOcean(env, scene) {
  const swell = createSwell();
  const { n } = swell;
  // the wave texture (half floats: filtered on every phone)
  const texData = new Uint16Array(n * n * 4);
  const tWave = new THREE.DataTexture(texData, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  tWave.wrapS = tWave.wrapT = THREE.RepeatWrapping;
  tWave.magFilter = tWave.minFilter = THREE.LinearFilter; tWave.generateMipmaps = false;
  const toHalf = THREE.DataUtils.toHalfFloat;
  function upload() {
    for (let q = 0; q < n * n; q++) {
      texData[q * 4] = toHalf(swell.dx[q]); texData[q * 4 + 1] = toHalf(swell.h[q]); texData[q * 4 + 2] = toHalf(swell.dz[q]); texData[q * 4 + 3] = toHalf(swell.foam[q]);
    }
    tWave.needsUpdate = true;
  }
  upload();

  // the open-sea mask round the eye: two buffers, the next built a few rows a frame while the last one shows
  // (r: how open the sea is, the swell's own mask; g: the sea and the beach beside it; b: how deep, /8 m)
  const maskBytes = new Uint8Array(MASK_N * MASK_N * 4);
  const tMask = new THREE.DataTexture(maskBytes, MASK_N, MASK_N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tMask.magFilter = tMask.minFilter = THREE.LinearFilter; tMask.generateMipmaps = false; tMask.needsUpdate = true;
  let mask = new Float32Array(MASK_N * MASK_N), next = new Float32Array(MASK_N * MASK_N);
  let shoreNext = new Float32Array(MASK_N * MASK_N), depthNext = new Float32Array(MASK_N * MASK_N), shoreCur = new Float32Array(MASK_N * MASK_N);
  // the fine depth map for the surf (surf.js seaD): how deep the sea is, ~1.6 m a texel round the eye, smooth when
  // filtered (the coarse mask's 6 m texels showed as steps); the beach beside the sea goes below 0, all else −2
  const FINE_N = 128, FINE_SPAN = 280, FINE_ROWS = 2; // (2.2 m a texel; two rows a frame, ~4 ms on a fast machine)
  const fineHalf = new Uint16Array(FINE_N * FINE_N).fill(THREE.DataUtils.toHalfFloat(-2)), fineNext = new Float32Array(FINE_N * FINE_N);
  const tSea = new THREE.DataTexture(fineHalf, FINE_N, FINE_N, THREE.RedFormat, THREE.HalfFloatType);
  tSea.magFilter = tSea.minFilter = THREE.LinearFilter; tSea.generateMipmaps = false; tSea.needsUpdate = true;
  const fineAt = { x: 1e9, z: 1e9 }, fineB = { x: 0, z: 0, row: -1 };
  ATMOS.seaDepth.value = tSea;
  const coarseShore = (x, z) => { // the beach the surf can reach, from the coarse mask (0 off it)
    const i = Math.floor((x - maskAt.x) / MASK_SPAN * MASK_N), j = Math.floor((z - maskAt.z) / MASK_SPAN * MASK_N);
    return i < 0 || j < 0 || i >= MASK_N || j >= MASK_N ? 0 : shoreCur[j * MASK_N + i];
  };
  const maskAt = { x: 1e9, z: 1e9 }, building = { x: 0, z: 0, row: -1 };
  let seaNear = 0; // the most swell anywhere in the mask (0: no sea about, nothing to work out)

  const U = {
    tWave: { value: tWave }, tMask: { value: tMask }, uMask: { value: new THREE.Vector4(1e9, 1e9, MASK_SPAN, 0) },
    uEye: { value: new THREE.Vector3() }, uCalm: { value: new THREE.Vector4(0, 0, 7, 0) }, uL: { value: swell.L }, uAmp: { value: 1 }, uDeep: { value: new THREE.Color(0x0b3a46) },
    uSeaGlow: ATMOS.glow, // (the glowing sea: glowSea.js)
    uSurfT: ATMOS.surfT, uSurfA: ATMOS.surfA, tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt, // (the surf: surf.js)
  };

  // take over the water plane: a dense grid, lifted by the waves, seen from both sides
  const water = env.water;
  if (water) {
    const mat = water.material;
    water.geometry.dispose();
    water.geometry = oceanGrid();
    water.frustumCulled = false;
    Object.assign(mat.uniforms, U);
    const fs = patchWater(mat.fragmentShader);
    if (fs) {
      mat.fragmentShader = fs;
      mat.vertexShader = OCEAN_VERT;
      mat.side = THREE.DoubleSide;
      mat.needsUpdate = true;
    } else console.warn('[ocean] the water shader has changed: waves left off');
  }

  /* ---------- spray ---------- */
  const SPRAY = 700;
  const sp = { p: new Float32Array(SPRAY * 3), v: new Float32Array(SPRAY * 3), life: new Float32Array(SPRAY), max: new Float32Array(SPRAY), col: new Float32Array(SPRAY * 4), size: new Float32Array(SPRAY) };
  let spNext = 0;
  const spGeo = new THREE.BufferGeometry();
  const spPos = new THREE.BufferAttribute(sp.p, 3), spCol = new THREE.BufferAttribute(sp.col, 4);
  spPos.setUsage(THREE.DynamicDrawUsage); spCol.setUsage(THREE.DynamicDrawUsage);
  spGeo.setAttribute('position', spPos); spGeo.setAttribute('color', spCol);
  const spMat = new THREE.PointsMaterial({ size: 0.42, map: speckTexture(), transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true });
  const sprayPts = new THREE.Points(spGeo, spMat);
  sprayPts.frustumCulled = false; sprayPts.renderOrder = 3;
  scene.add(sprayPts);
  for (let i = 0; i < SPRAY; i++) sp.p[i * 3 + 1] = -9999;
  /** throw up n specks of spray at (x, y, z); power ~ how hard (m/s up) */
  function spray(x, y, z, count = 12, power = 3, spread = 0.6) {
    for (let k = 0; k < count; k++) {
      const i = spNext; spNext = (spNext + 1) % SPRAY;
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      sp.p[i * 3] = x + Math.cos(a) * r; sp.p[i * 3 + 1] = y; sp.p[i * 3 + 2] = z + Math.sin(a) * r;
      const out = power * (0.25 + Math.random() * 0.5);
      sp.v[i * 3] = Math.cos(a) * out * 0.6 + wind.x * 0.8; sp.v[i * 3 + 1] = power * (0.55 + Math.random() * 0.6); sp.v[i * 3 + 2] = Math.sin(a) * out * 0.6 + wind.z * 0.8;
      sp.life[i] = sp.max[i] = 0.6 + Math.random() * 0.8;
    }
  }
  const wind = { x: 0.84, z: 0.54 };

  /* ---------- the surface's height where the game needs it (swimmers, leaping dolphins) ---------- */
  function maskValue(x, z) {
    const fx = (x - maskAt.x) / MASK_SPAN * MASK_N - 0.5, fz = (z - maskAt.z) / MASK_SPAN * MASK_N - 0.5;
    if (fx < 0 || fz < 0 || fx > MASK_N - 1 || fz > MASK_N - 1) return 0;
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0, x1 = Math.min(MASK_N - 1, x0 + 1), z1 = Math.min(MASK_N - 1, z0 + 1);
    return (mask[z0 * MASK_N + x0] * (1 - tx) + mask[z0 * MASK_N + x1] * tx) * (1 - tz) + (mask[z1 * MASK_N + x0] * (1 - tx) + mask[z1 * MASK_N + x1] * tx) * tz;
  }
  const eye = U.uEye.value;
  function ampAt(x, z) {
    const d = Math.hypot(x - eye.x, z - eye.z), t = Math.min(1, Math.max(0, (d - FADE[0]) / (FADE[1] - FADE[0])));
    const c = U.uCalm.value, dc = Math.hypot(x - c.x, z - c.y), tc = Math.min(1, Math.max(0, (dc - c.z * 0.5) / (c.z * 0.5)));
    return maskValue(x, z) * U.uAmp.value * (1 - t * t * (3 - 2 * t)) * (1 - c.w * (1 - tc * tc * (3 - 2 * tc)));
  }
  /** the water's height at (x, z) (0 where it lies flat) */
  function heightAt(x, z) {
    const a = ampAt(x, z);
    if (a < 0.001) return 0;
    const [rx, rz] = rot2(x, z);
    return (swell.at(swell.h, x / swell.L, z / swell.L) + swell.at(swell.h, rx / (swell.L * OCT2), rz / (swell.L * OCT2)) * OCT2_H) * a;
  }
  function foamAt(x, z) {
    const a = ampAt(x, z);
    if (a < 0.001) return 0;
    const [rx, rz] = rot2(x, z);
    return foamOf(swell.at(swell.foam, x / swell.L, z / swell.L) + swell.at(swell.foam, rx / (swell.L * OCT2), rz / (swell.L * OCT2)) * 0.4, a);
  }

  let t = 0, waveT = 0, sprayT = 0, surfT = 0;
  return {
    swell, uniforms: U, heightAt, foamAt, spray, openSea,
    /** a calm patch round (x, z) (the boat you are on: no swell through its deck), or none */
    calm(x, z) { const c = U.uCalm.value; if (x === null || x === undefined) c.w = Math.max(0, c.w - 0.05); else { c.x = x; c.y = z; c.w = Math.min(1, c.w + 0.05); } },
    /** the most swell anywhere near the eye (0: no sea about) */
    get seaNear() { return seaNear; },
    /** wx: the weather (weather.js) — a storm heaps the waves up; rain a little */
    update(dt, now, camera, wx) {
      t += dt;
      eye.copy(camera.position);
      // the mask: start a new one once the eye has gone on a way, and build it a few rows a frame
      if (building.row < 0 && Math.hypot(eye.x - (maskAt.x + MASK_SPAN / 2), eye.z - (maskAt.z + MASK_SPAN / 2)) > MASK_MOVE) {
        building.x = Math.round(eye.x / 8) * 8 - MASK_SPAN / 2; building.z = Math.round(eye.z / 8) * 8 - MASK_SPAN / 2; building.row = 0;
      }
      if (building.row >= 0) {
        const cell = MASK_SPAN / MASK_N;
        for (let r = 0; r < MASK_ROWS && building.row < MASK_N; r++, building.row++) {
          const j = building.row;
          for (let i = 0; i < MASK_N; i++) {
            const [o, sea, d] = seaTexel(building.x + (i + 0.5) * cell, building.z + (j + 0.5) * cell);
            next[j * MASK_N + i] = o; shoreNext[j * MASK_N + i] = sea; depthNext[j * MASK_N + i] = d;
          }
        }
        if (building.row >= MASK_N) { // done: show it
          [mask, next] = [next, mask];
          maskAt.x = building.x; maskAt.z = building.z; building.row = -1;
          seaNear = 0;
          spreadShore(shoreNext, MASK_N);
          shoreCur.set(shoreNext);
          let shoreAny = 0;
          for (let q = 0; q < mask.length; q++) {
            maskBytes[q * 4] = Math.round(mask[q] * 255); maskBytes[q * 4 + 1] = Math.round(shoreNext[q] * 255);
            maskBytes[q * 4 + 2] = Math.round(Math.min(1, depthNext[q] / 8) * 255); maskBytes[q * 4 + 3] = 255;
            if (mask[q] > seaNear) seaNear = mask[q];
            if (shoreNext[q] > shoreAny) shoreAny = shoreNext[q];
          }
          seaNear = Math.max(seaNear, shoreAny * 0.05); // (a beach with only shallows about: the surf still runs)
          tMask.needsUpdate = true;
          U.uMask.value.set(maskAt.x, maskAt.z, MASK_SPAN, 0);
          fineAt.x = 1e9; // (the fine map: worked out again against this mask)
        }
      }
      const storm = wx ? Math.min(1, (wx.storm || 0) + (wx.rain || 0) * 0.3) : 0;
      U.uAmp.value += ((1 + storm * 1.3) - U.uAmp.value) * Math.min(1, dt * 0.2);
      ATMOS.surfT.value = (now / 1000) % (SURF_T * 4000); // (the surf's clock: the sand and the water keep step on it)
      ATMOS.surfA.value = 0.78 * U.uAmp.value;
      if (seaNear < 0.02) return; // no sea in sight: nothing to work out
      // the fine depth map: a new one once the eye has gone on, a few rows a frame
      if (fineB.row < 0 && Math.hypot(eye.x - (fineAt.x + FINE_SPAN / 2), eye.z - (fineAt.z + FINE_SPAN / 2)) > 30) {
        fineB.x = Math.round(eye.x / 4) * 4 - FINE_SPAN / 2; fineB.z = Math.round(eye.z / 4) * 4 - FINE_SPAN / 2; fineB.row = 0;
      }
      if (fineB.row >= 0) {
        const cell = FINE_SPAN / FINE_N;
        for (let r = 0; r < FINE_ROWS && fineB.row < FINE_N; r++, fineB.row++) {
          const j = fineB.row;
          for (let i = 0; i < FINE_N; i++) fineNext[j * FINE_N + i] = fineDepth(fineB.x + (i + 0.5) * cell, fineB.z + (j + 0.5) * cell, coarseShore);
        }
        if (fineB.row >= FINE_N) {
          for (let q = 0; q < fineNext.length; q++) fineHalf[q] = THREE.DataUtils.toHalfFloat(fineNext[q]);
          tSea.needsUpdate = true;
          fineAt.x = fineB.x; fineAt.z = fineB.z; fineB.row = -1;
          ATMOS.seaDepthAt.value.set(fineAt.x, fineAt.z, FINE_SPAN, 0);
        }
      }
      // the swell, about 30 times a second
      if ((waveT -= dt) <= 0) { waveT = 1 / 30; swell.step(t); upload(); }
      // spray off the crests near the eye, and along the surf
      if ((sprayT -= dt) <= 0) {
        sprayT = 0.07;
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 40, x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r;
          const fo = foamAt(x, z);
          if (fo > 0.45 && Math.random() < fo) spray(x, heightAt(x, z) + 0.05, z, 3 + Math.round(fo * 5), 1.4 + fo * 2.2 * U.uAmp.value, 0.5);
        }
      }
      if ((surfT -= dt) <= 0) {
        surfT = 0.12;
        for (let k = 0; k < 4; k++) { // a wave running up the shallows: a burst where it meets the sand
          const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 45, x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r;
          const s = sample(x, z);
          if (s.h > -0.5 && s.h < 0.15 && biome(s) !== 'river' && maskValue(x, z) > 0.01 && Math.random() < 0.5) {
            const ph = Math.sin(t * 1.3 - (x * 0.07 + z * 0.05) * 6);
            if (ph > 0.85) spray(x, 0.05, z, 4, 1.6 + U.uAmp.value * 0.8, 0.8);
          }
        }
      }
    },
    /** every frame after update: the spray flies and falls */
    tick(dt, light) {
      const day = light ? 0.35 + 0.65 * light.day : 1;
      let any = false;
      for (let i = 0; i < SPRAY; i++) {
        if (sp.life[i] <= 0) { if (sp.col[i * 4 + 3] !== 0) { sp.col[i * 4 + 3] = 0; any = true; } continue; }
        any = true;
        sp.life[i] -= dt;
        sp.v[i * 3 + 1] -= 9.81 * dt * 0.8;
        sp.p[i * 3] += sp.v[i * 3] * dt; sp.p[i * 3 + 1] += sp.v[i * 3 + 1] * dt; sp.p[i * 3 + 2] += sp.v[i * 3 + 2] * dt;
        const k = Math.max(0, sp.life[i] / sp.max[i]);
        sp.col[i * 4] = sp.col[i * 4 + 1] = sp.col[i * 4 + 2] = 0.95 * day; sp.col[i * 4 + 3] = Math.min(1, k * 1.6) * 0.8;
        if (sp.life[i] <= 0) sp.p[i * 3 + 1] = -9999;
      }
      if (any) { spPos.needsUpdate = true; spCol.needsUpdate = true; }
    },
  };
}
