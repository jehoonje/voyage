// The ground of the great meadows (greatMeadows.js) as the squares near you wear it, in the place of the common ground's own
// (terrainMaterial.js): one close sward, soft as velvet. Grass over grass over grass: clumps, tufts and blades, each size left out where
// it would be finer than a pixel; where it stands long it is laid over and combed by the wind, in strands
// (which way: meadowBlades.js leaLay), light running along them, and waves over all (the same the blades bow to: leaWave); and out past where the daisies stand one by one (leaFlowers.js) their heads, as specks, down to
// where they are only a paler hillside.
import { GUST_GLSL } from './meadowBlades.js';

/** flowers too far off to be drawn one by one: how much of the ground they cover here (0..1). at: m; n: to the square metre; size: a head's
 *  half-width, m; px: m a pixel covers; low: how flat one looks along the ground (0 straight down .. 1), where their heads close up */
export const SPECKS_GLSL = /* glsl */ `
float specks(vec2 at, float n, float size, float px, float low, float cell, vec2 way){
  vec2 q = at / cell, i = floor(q), f = fract(q); float s = 0.;
  float see = 1. - smoothstep(cell * .22, cell * .7, px); // (each a dot while it can be told apart; the same white, spread out, past that)
  float all = clamp(n * 3.14 * size * size * mix(1.2, 5., low), 0., .75);
  if (see > .01) {
    float r = max(size, px * .75), k = min(1., size * size / (r * r)) * mix(1., 2.2, low);
    vec2 c = i + .5 * step(vec2(.5), f); // (the four corners round it: a dot may lie across)
    float e = gustH(i), g = gustH(i + 57.); vec2 o = .3 + .4 * vec2(gustH(i + 13.), gustH(i + 29.));
    vec2 e2 = (f - o) * cell; e2 -= way * dot(e2, way) * low * .72; float d = length(e2); // (a head stands up over the grass: seen along the ground it is no flat dash)
    s = step(e, n * cell * cell) * (1. - smoothstep(r * .7, r * 1.15, d)) * k * (.75 + .5 * g);
  }
  return mix(all, min(s, 1.), see);
}`;

export const LEA_HEAD = /* glsl */ `
varying vec4 vL; varying float vHeave; uniform float uLeaB; // (uAirNoise: the common ground has it already, terrainMaterial.js)
float leaN(vec2 p){ vec2 i = mod(floor(p), 256.), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; } // (farland.js has the very same: the strands run on from the one into the other)
${GUST_GLSL.replace(/uniform vec4 uPet;[\s\S]*$/, '')}
${SPECKS_GLSL}
`;
export const LEA_FRAG = /* glsl */ `
if (vL.x > .004) {
  vec2 p = vWP.xz; float d = vDist;
  float px = max(length(dFdx(p)), length(dFdy(p))) * .6, low = 1. - clamp(abs(dot(normalize(vWP - cameraPosition), normalize(vWN))) * 1.6, 0., 1.);
  vec3 c = vColor.rgb; vec2 way = normalize(p - cameraPosition.xz + 1e-3);
  float a0 = vn(p * .19), a = vn(p * 1.1), b = vn(p * 3.7 + 5.), e = vn(p * 11. - 3.), g = vn(p * vec2(31., 27.));
  float kb = 1. - smoothstep(.09, .3, px), ke = 1. - smoothstep(.03, .1, px), kg = 1. - smoothstep(.011, .035, px);
  float nap = mix(1., .35, vL.z) * ((a0 - .5) * .1 + (a - .5) * .12 + (b - .5) * .2 * kb + (e - .5) * .34 * ke + (g - .5) * .36 * kg);
  // among the blades: their shade, old leaves; and out where they thin away the field as it looks from here
  vec3 field = c * vec3(.8, .82, .62) * (1. + nap), under = c * mix(vec3(.6, .66, .4), vec3(.42, .48, .26), vL.z) * (1. + nap * 1.2);
  vec3 lea = mix(under, field, smoothstep(9., 30., d));
  float rough = 0., wv = .6;
  if (vL.z > .01) { // long grass, laid over by the wind: combed in strands along its way, each as fine as can still be told apart from here
    vec2 D, f = leaLay(p, D); vec3 N = normalize(vWN); D += N.xz / max(N.y, .3) * .5; D /= max(length(D), .35);
    float fx = fwidth(f.x), fy = fwidth(f.y), w = leaWave(f, uTime); wv = mix(wv, w, vL.z);
    float s0 = leaN(vec2(f.x * .026, f.y * .3)) - .5, s1 = leaN(vec2(f.x * .09 + s0 * .6, f.y * 1.1 + 7.)) - .5, s2 = leaN(vec2(f.x * .32 + s1 * .5, f.y * 3.9)) - .5, s3 = leaN(vec2(f.x * .8, f.y * 12.)) - .5;
    s0 *= 1. - smoothstep(.4, 1.1, max(fy * .3, fx * .026)); s1 *= 1. - smoothstep(.4, 1.1, max(fy * 1.1, fx * .09)); s2 *= 1. - smoothstep(.4, 1.1, max(fy * 3.9, fx * .32)); s3 *= 1. - smoothstep(.4, 1.1, max(fy * 12., fx * .8));
    float tuft = (leaN(vec2(f.x * .3 + s2, f.y * 2.2)) - .5) * (1. - smoothstep(.4, 1.1, max(fy * 2.2, fx * .3))), comb = s0 * .3 + s1 * .36 + s2 * .5 + s3 * .6 + tuft * .5;
    vec3 T = normalize(vec3(D.x, .28 - dot(N.xz, D) / max(N.y, .3) + s0 * .8 + s1 * 1.1 + s2 * .7 - .3 * w, D.y));
    float sheen = leaSheen(T, uSunDir, normalize(cameraPosition - vWP)), out2 = smoothstep(6., 26., d);
    lea *= mix(vec3(1.), LEA_FAR * (.6 + .62 * w) * (.76 + .36 * leaMound(f)) * (.8 + .5 * sheen) * (1. + comb), vL.z * out2) * mix(1., 1. + comb, vL.z * (1. - out2));
    rough = (s1 * .16 + s2 * .07 + s3 * .02) * vL.z;
  }
  { // where the far blades stand (sheetBlades.js) it is what shows between them: their shade
    float G = uLeaB * smoothstep(8., 22., d) * (1. - smoothstep(300., 460., d));
    lea = mix(lea, c * LEA_FOOT * vec3(.8, .82, .62) * (.8 + .3 * wv) * (1. + nap), G); rough *= 1. - .6 * G;
  }
  float white = vL.y > .01 ? specks(p, vL.y * 12., .034, px, low, .25, way) * smoothstep(13., 25., d) : 0.;
  if (vL.y > .01) white = max(white, specks(p * 1.07 + 33., vL.y * .8, .12, px, low, .9, way) * smoothstep(.035, .1, px) * .85); // (too far for one head to show: where a few stand together)
  if (vL.y > .01) white = max(white, vL.y * mix(smoothstep(.56, .74, vn(p * 2.7) * .66 + vn(p * 1.1 + 9.) * .34), .2 + .1 * vn(p * .06), smoothstep(.12, .5, max(px * 1.7, d * .0015))) * .75 * smoothstep(32., 80., d)); // (and further, as the far land has them: farland.js)
  float gold = vL.w > .01 ? specks(p + 71., vL.w * 7., .017, px, low, .33, way) * smoothstep(9., 19., d) : 0.;
  lea = mix(lea, vec3(.93, .93, .88), white); lea = mix(lea, vec3(.95, .74, .1) * .9, gold);
  lea *= (1. - .22 * uWet) * vHeave;
  lea = mix(lea, vec3(.84, .89, .95), uFrost * uDew * (.3 + .35 * b));
  diffuseColor.rgb = mix(diffuseColor.rgb, lea, vL.x);
  tBump = mix(tBump, ((a - .5) * .16 + (b - .5) * .1 * kb + (e - .5) * .05 * ke + rough) * (1. - smoothstep(60., 170., d)), vL.x);
  tWet *= 1. - vL.x; tPud *= 1. - vL.x; tRockW *= 1. - vL.x;
}
`;
