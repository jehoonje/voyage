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
import { LAND_MAP_GLSL, SEA_GLSL, SEA_SHUT } from './landMap.js';
import { CLOUD_FIELD } from './airlight.js';
import { CHUNK } from './reach.js';

export const FFT_N = 64, PATCH = 64;
const GRAV = 9.81, CHOP = 1.25, RMS = 0.12; // the calm sea's height spread (m): crests ±0.2 or so; a storm about doubles it
const OCT2 = 0.41, OCT2_H = 0.3, OCT2_D = 0.4; // the second, smaller scale of the same waves (turned and shrunk)
const MASK_N = 64, MASK_SPAN = 400, MASK_MOVE = 40, MASK_ROWS = 4; // the open-sea mask round the eye (6 m a texel)
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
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

export { openSea, seaTexel, spreadShore, fineDepth } from './seaMap.js';
import { openSea, coarseJob, fineJob } from './seaMap.js';

const OCEAN_VERT = /* glsl */ `
#include <fog_pars_vertex>
uniform sampler2D tWave, tMask;
uniform vec4 uMask;
uniform vec3 uEye;
uniform vec4 uCalm;
uniform float uL, uAmp;
varying vec3 vWorld;
varying float vAmp, vShoal, vSurfE, vSeaD;
varying vec2 vSl; varying float vShade; uniform vec4 uCloudA, uCloudB; uniform sampler2D uAirNoise;
${CLOUD_FIELD}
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
  vec2 dt = seaDT(wp.xz); vSeaD = dt.x; vShoal = 0.; vSurfE = .5; vSl = vec2(0.);
  near *= 1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., distance(wp.xz, uEye.xz)); // (the fine depth map reaches only so far)
  if (vSeaD > -1.5 && vSeaD < 11. && near > 0.) {
    float e;
    float k = near * (1. - uCalm.w * (1. - smoothstep(uCalm.z * .5, uCalm.z, distance(wp.xz, uCalm.xy))));
    vShoal = shoalWave(wp.xz, vSeaD, dt.y, e) * k;
    vSurfE = e;
    // its slope, worked out here at the corners (cheaper than per pixel; the crests are metres across)
    float e1, e2;
    vec2 q1 = wp.xz + vec2(.5, 0.), q2 = wp.xz + vec2(0., .5);
    vSl = vec2(shoalWave(q1, vSeaD, seaDT(q1).y, e1), shoalWave(q2, vSeaD, seaDT(q2).y, e2)) * k - vShoal;
    vSl /= .5;
    vShoal = max(vShoal, -max(vSeaD, 0.) * .5); // (a trough never sinks below the sand: it would leave a patch of the floor bare, edged with a line. Only
    // over water: over a bank, where the depth is below 0, this once lifted the surface by half the bank's height, and
    // the water's triangles stuck up out of the bank in a row of blue teeth)
    wp.y += vShoal;
  }
  vWorld = wp.xyz; vAmp = a; vShade = 1. - uCloudA.w * smoothstep(0., .13, cloudField(wp.xz + uCloudB.xy * (uCloudB.z - wp.y)) - uCloudA.z - .02); // (the clouds' shade, as farland.js vSh)
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG_HEAD = /* glsl */ `
uniform sampler2D tWave;
uniform float uL, uSeaGlow; // (uSeaGlow: the glowing sea, glowSea.js; not the sky's own uGlow, which the whole-sky reflection reads)
uniform vec3 uDeep, uHemiS, uSunL, uLDir; uniform sampler2D tReady;
${LAND_MAP_GLSL}
/** does the real ground stand there (farland.js tReady)? */
float standing(vec2 xz){ return texelFetch(tReady, ivec2(floor(xz / ${CHUNK}.)) & 15, 0).r * step(max(abs(xz.x - cameraPosition.x), abs(xz.y - cameraPosition.z)), ${CHUNK * 7}.); }
varying float vAmp, vShoal, vSurfE, vSeaD, vShade;
varying vec2 vSl;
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
        .replace('// the water\'s skin: small waves', SEA_GLSL + '\n// the water\'s skin: small waves')
        // (past the real ground the far land draws its own water, as clear and as deep: farland.js. This sheet went on over it, a second sea on the first)
        .replace('vec2 p = vWorld.xz; float t = uTime;', `vec2 p = vWorld.xz; float t = uTime, farK = 0., farD = 0.;
  if (uLandMap.w > .5 && gl_FrontFacing) {
    float up = cameraPosition.y; if (standing(up > 1. + vWorld.y ? mix(cameraPosition.xz, p, up / (up - vWorld.y)) : p) < .5) discard; // (by where the look meets the level of the sea, waves or none: as farland.js has it)
    vec2 hB = landNear(p); farD = max(-hB.x, 0.);
    farK = step(.99, hB.y) * max(smoothstep(62., 84., distance(p, cameraPosition.xz) * (1. + farD / max(up, 1.) * smoothstep(10., 30., up))), smoothstep(${SEA_SHUT[0]}., ${SEA_SHUT[1]}., up)) * smoothstep(.03, .3, farD); // (by where the look comes out on the floor: that is what ends)
    if (farK > .998) { vec3 vf = vWorld - cameraPosition; float df = length(vf); gl_FragColor = vec4(farSea(p, vf / df, df, farD, vec3(.74, .69, .5), vShade), 1.);
      #include <fog_fragment>
      return; }
  }`)
        .replace('vec3 n = normalize(vec3(g.x * .07, 1., g.y * .07));', `${UNDERSIDE}
  vec2 sl = waveSlope(p) * vAmp;
  vec2 dtF = seaDT(p); float dF = dtF.x; // (worked out here, not carried from the corners: smooth, with no grid in it)
  sl += vSl * 1.4; // the shallows' crests tilt the surface too: a lit back, a shaded front
  vec3 n = normalize(vec3(g.x * .07 - sl.x * 2.2, 1., g.y * .07 - sl.y * 2.2));`)
        .replace('gl_FragColor = vec4(c, mix(.4, .95, fres));', `float fo = clamp((waveFoam(p) * vAmp - .1) * 6., 0., 1.);
  // whitewater where the shallows' waves break: the crest curling white, a bore of foam behind it thinning out
  if (dF > -1.5 && dF < 11.) {
    float e; shoalWave(p, dF, dtF.y, e);
    float x = e > .5 ? e - 1. : e;
    float brk = 1. - smoothstep(.3, 1.3 * uSurfA, dF); // where it breaks
    float lipF = exp(-pow(x * 18., 2.)) * brk; // the crest curling over, white
    float trail = exp(-max(x, 0.) * 11.) * step(0., x) * brk * .75; // the bore of foam behind it, thinning out
    float edge = (1. - smoothstep(0., .4, dF)) * .45 * seaW(p); // a little foam always at the waterline (not up a river)
    // drawn as real froth (the foam picture: lace, bubbles, thick patches), so it melts into the water at its edges
    float sea = froth(p, clamp(lipF + trail + edge, 0., 1.));
    fo = max(fo, sea * .9 * smoothstep(-.3, .05, dF) * (1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., distance(p, cameraPosition.xz))));
  }
  // foam is the sea's own water beaten into bubbles: thin, it is the sea's colour made pale and milky; only where it
  // lies thick does it go white (so it grows out of the water rather than sitting on it)
  vec3 foamC = mix(c * 1.25 + vec3(.1, .15, .15) * (.3 + .7 * uDay), vec3(.88, .94, .95) * (.3 + .7 * uDay), smoothstep(.35, .9, fo));
  c = mix(c, foamC, fo * .9);
  // by night, where it is stirred, the sea shines blue (glowSea.js): the folding crests, in clumps
  if (uSeaGlow > .01) c += vec3(.1, .62, 1.) * fo * uSeaGlow * (.55 + .45 * sin(p.x * .7 + uTime * 1.3) * sin(p.y * .9 - uTime)) * 1.4;
  // how see-through it is: from a gentler normal than the light's, so a wave's tilted face doesn't flip the water
  // from clear to mirror in a line (the shallows' crests showed as bands with hard edges)
  vec3 nA = normalize(vec3(n.x * .4, 1., n.z * .4));
  float fresA = .05 + .95 * pow(1. - max(dot(nA, v), 0.), 4.);
  // and thin water is clear: where the sheet of water over the sand is only a few centimetres it fades out, so the water
  // meets the sand softly instead of in a hard line where the two surfaces cross
  float thick = mix(9., dF + vWorld.y, smoothstep(-1.95, -1.7, dF)); // (off the fine map: deep enough)
  gl_FragColor = vec4(c, mix(mix(.4, .95, fresA), .92, fo * .85) * smoothstep(-.02, .35, thick));
  // further off it goes over into the far water, floor and all (landMap.js farSea), before the real sea floor ends: looked through past that end
  // there was nothing behind it, a pale band all along
  if (farK > 0.) { vec3 fs = farSea(p, -v, eye, farD, vec3(.74, .69, .5), vShade); float a1 = gl_FragColor.a * (1. - farK) + farK; gl_FragColor = vec4((gl_FragColor.rgb * gl_FragColor.a * (1. - farK) + fs * farK) / a1, a1); }`);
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

/** (the same, by the name main's tools know it) */
export const seaFragment = (fs) => patchWater(fs);
export const seaVertex = () => OCEAN_VERT; // (tools/lens-glsl-check.mjs compiles the two)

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
  let mask = new Float32Array(MASK_N * MASK_N), shoreCur = new Float32Array(MASK_N * MASK_N);
  // the fine depth map for the surf (surf.js seaD): how deep the sea is, ~1.6 m a texel round the eye, smooth when
  // filtered (the coarse mask's 6 m texels showed as steps); the beach beside the sea goes below 0, all else −2
  const FINE_N = 128, FINE_SPAN = 280, FINE_ROWS = 2; // (2.2 m a texel; two rows a frame, ~4 ms on a fast machine)
  // (r: the depth; g: how long a wave takes from there to the shore, s: its crests are where that is the same)
  // (b: how much surf there is: none up a river)
  const fineHalf = new Uint16Array(FINE_N * FINE_N * 4);
  for (let q = 0; q < FINE_N * FINE_N; q++) { fineHalf[q * 4] = THREE.DataUtils.toHalfFloat(-2); fineHalf[q * 4 + 3] = THREE.DataUtils.toHalfFloat(1); }
  const tSea = new THREE.DataTexture(fineHalf, FINE_N, FINE_N, THREE.RGBAFormat, THREE.HalfFloatType);
  tSea.magFilter = tSea.minFilter = THREE.LinearFilter; tSea.generateMipmaps = false; tSea.needsUpdate = true;
  const fineAt = { x: 1e9, z: 1e9 };
  ATMOS.seaDepth.value = tSea;
  // the foam's own pattern (tools/foam-texture.py): data, not colour; wrapping, mipmapped
  if (typeof document !== 'undefined' && document.createElementNS) { // (not in the tests)
    const ft = new THREE.TextureLoader().load('assets/textures/sea/foam.png');
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.colorSpace = THREE.NoColorSpace;
    ATMOS.foamTex.value = ft;
  }
  // the maps are worked out by a worker (seaMap.js, seaWorker.js), so walking a coast never stalls a frame; where there
  // is no worker, the same jobs run here a few rows a frame
  let worker = null, jobId = 0;
  const jobs = { coarse: null, fine: null };
  function start(kind, x0, z0, c) {
    const id = ++jobId;
    if (worker) {
      worker.postMessage(kind === 'coarse' ? { kind, id, x0, z0, span: MASK_SPAN, n: MASK_N } : { kind, id, x0, z0, span: FINE_SPAN, n: FINE_N, c });
      jobs[kind] = { id, x0, z0, c };
    } else jobs[kind] = { id, x0, z0, c, gen: kind === 'coarse' ? coarseJob(x0, z0, MASK_SPAN, MASK_N) : fineJob(x0, z0, FINE_SPAN, FINE_N, c) };
  }
  function stepJob(kind, rows) {
    const j = jobs[kind];
    if (!j || !j.gen) return;
    for (let r = 0; r < rows; r++) {
      const res = j.gen.next();
      if (res.done) { finish({ kind, id: j.id, x0: j.x0, z0: j.z0, ...res.value }); return; }
    }
  }
  function finish(m) {
    const j = jobs[m.kind];
    if (!j || j.id !== m.id) return;
    jobs[m.kind] = null;
    if (m.kind === 'coarse') {
      mask = m.open; shoreCur = m.shore;
      maskAt.x = m.x0; maskAt.z = m.z0;
      seaNear = 0;
      let shoreAny = 0;
      for (let q = 0; q < mask.length; q++) {
        maskBytes[q * 4] = Math.round(mask[q] * 255); maskBytes[q * 4 + 1] = Math.round(shoreCur[q] * 255);
        maskBytes[q * 4 + 2] = Math.round(Math.min(1, m.depth[q] / 8) * 255); maskBytes[q * 4 + 3] = 255;
        if (mask[q] > seaNear) seaNear = mask[q];
        if (shoreCur[q] > shoreAny) shoreAny = shoreCur[q];
      }
      seaNear = Math.max(seaNear, shoreAny * 0.05); // (a beach with only shallows about: the surf still runs)
      tMask.needsUpdate = true;
      U.uMask.value.set(maskAt.x, maskAt.z, MASK_SPAN, 0);
      fineAt.x = 1e9; // (the fine map: worked out again against this mask)
    } else {
      const H = THREE.DataUtils.toHalfFloat;
      for (let q = 0; q < m.depth.length; q++) { fineHalf[q * 4] = H(m.depth[q]); fineHalf[q * 4 + 1] = H(m.tau[q]); fineHalf[q * 4 + 2] = H(m.wave[q]); }
      tSea.needsUpdate = true;
      fineAt.x = m.x0; fineAt.z = m.z0;
      ATMOS.seaDepthAt.value.set(fineAt.x, fineAt.z, FINE_SPAN, 0);
    }
  }
  try {
    if (typeof Worker !== 'undefined') {
      worker = new Worker(new URL('./seaWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (ev) => finish(ev.data);
      worker.onerror = () => { // (no module workers here: do the work on this thread after all)
        worker = null;
        for (const k of ['coarse', 'fine']) { const j = jobs[k]; jobs[k] = null; if (j) start(k, j.x0, j.z0, j.c); }
      };
    }
  } catch { worker = null; }

  const maskAt = { x: 1e9, z: 1e9 };
  let seaNear = 0; // the most swell anywhere in the mask (0: no sea about, nothing to work out)

  const U = {
    tWave: { value: tWave }, tMask: { value: tMask }, uMask: { value: new THREE.Vector4(1e9, 1e9, MASK_SPAN, 0) },
    uEye: { value: new THREE.Vector3() }, uCalm: { value: new THREE.Vector4(0, 0, 7, 0) }, uL: { value: swell.L }, uAmp: { value: 1 }, uDeep: { value: new THREE.Color(0x0b3a46) },
    uSeaGlow: ATMOS.glow, // (the glowing sea: glowSea.js)
    uSurfT: ATMOS.surfT, uSurfA: ATMOS.surfA, tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt, tFoam: ATMOS.foamTex, // (the surf: surf.js)
  };

  // take over the water plane: a dense grid, lifted by the waves, seen from both sides
  const water = env.water;
  if (water) {
    const mat = water.material;
    water.geometry.dispose();
    water.geometry = oceanGrid(700, PHONE ? 168 : 220); // (a phone: a little coarser, still ~0.8 m round the eye)
    water.frustumCulled = false;
    Object.assign(mat.uniforms, U);
    const fs = patchWater(mat.fragmentShader);
    if (fs) {
      mat.fragmentShader = fs;
      mat.vertexShader = OCEAN_VERT;
      mat.side = THREE.DoubleSide; // (only while the eye is near or under the surface: update() turns the underside off above it)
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
      // the water's underside is drawn only from near or under the surface: from above it is a second pass (three draws
      // a two-sided see-through material twice, back faces first) over the whole sea, for nothing
      if (water) { const side = eye.y < 1.5 ? THREE.DoubleSide : THREE.FrontSide; if (water.material.side !== side) { water.material.side = side; water.material.needsUpdate = true; } }
      // the mask: start a new one once the eye has gone on a way, and build it a few rows a frame
      if (!jobs.coarse && Math.hypot(eye.x - (maskAt.x + MASK_SPAN / 2), eye.z - (maskAt.z + MASK_SPAN / 2)) > MASK_MOVE) {
        start('coarse', Math.round(eye.x / 8) * 8 - MASK_SPAN / 2, Math.round(eye.z / 8) * 8 - MASK_SPAN / 2);
      }
      stepJob('coarse', MASK_ROWS);
      const storm = wx ? Math.min(1, (wx.storm || 0) + (wx.rain || 0) * 0.3) : 0;
      U.uAmp.value += ((1 + storm * 1.3) - U.uAmp.value) * Math.min(1, dt * 0.2);
      ATMOS.surfT.value = (now / 1000) % (SURF_T * 4000); // (the surf's clock: the sand and the water keep step on it)
      ATMOS.surfA.value = 0.78 * U.uAmp.value;
      if (seaNear < 0.02) return; // no sea in sight: nothing to work out
      // the fine depth map: a new one once the eye has gone on (against the coarse mask as it stands)
      if (!jobs.fine && maskAt.x < 1e8 && Math.hypot(eye.x - (fineAt.x + FINE_SPAN / 2), eye.z - (fineAt.z + FINE_SPAN / 2)) > 30) {
        start('fine', Math.round(eye.x / 4) * 4 - FINE_SPAN / 2, Math.round(eye.z / 4) * 4 - FINE_SPAN / 2, { x0: maskAt.x, z0: maskAt.z, span: MASK_SPAN, n: MASK_N, shore: shoreCur.slice() });
      }
      stepJob('fine', FINE_ROWS);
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
