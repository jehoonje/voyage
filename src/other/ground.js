// The other side's ground (다른 세계의 땅): navy sand, dark rock, the sea round it, and the mist lying on all of it.
//
// One sheet from under your feet to the horizon: squares of land that halve as they come nearer (a quadtree), each
// SEG × SEG steps across, so there are as many near you as far off. A square is worked out once (land.js) and kept a
// while; until its four quarters are ready it stands in for them, and each wears a skirt so no gap shows between
// sizes. The sea is the same squares again, laid flat, with how deep the land lies under each corner.
//
// The sand: three's own Lambert (so it takes the light, the shadows and the air as everything does), its colour and
// its ripples put in here. The rock wears the game's rock texture (textures/rock, terrainMaterial.js TRIPLANAR_GLSL),
// dyed dark. The mist: a few thin sheets over the near squares, each a little higher, following the land; one look at
// a drifting noise says how thick it lies.
import * as THREE from 'three';
import { TRIPLANAR_GLSL, cliffTextures } from '../terrainMaterial.js';
import { noiseTexture } from '../airlight.js';
import { land, LIGHT, CAVE, canyonsNear, shadeAt } from './land.js';
import { NOISE_LOOK, CLOUDS_LOOK } from './sky.js';
import { VALE, GROTTO } from './vale.js';
import { QUALITY } from '../quality.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const SEG = 24, SMALL = touch ? 38 : 30, ROOT = SMALL * 2 ** 9; // m: the smallest square (1.25 m a step; a phone 1.6), the biggest (15 – 19 km)
const SPLIT = QUALITY === 'low' ? 0.95 : touch ? 1.1 : 1.45; // a square is halved within this many of its own widths
export const VIEW = touch ? 7000 : 8800; // m: as far as one sees
const KEEP = 420; // squares kept that aren't being shown

const F = (v) => v.toFixed(4), L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`;
/** what the ground, the rocks and the sea share (one object: every material reads the same) */
export const OU = {
  uT: { value: 0 }, uAirNoise: { value: noiseTexture() }, uEye: { value: new THREE.Vector3() },
  uMistC: { value: new THREE.Color(0.56, 0.42, 0.82) }, uFlash: { value: 0 },
  uGrove: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, // the groves about one (growthView.js): x, z, how far they reach, 1 (0: none)
  uCave: { value: new THREE.Vector4(CAVE.x, CAVE.z, Math.sin(CAVE.yaw), Math.cos(CAVE.yaw)) },
  uCave2: { value: new THREE.Vector4(GROTTO.x, GROTTO.z, Math.sin(GROTTO.yaw) / GROTTO.k, Math.cos(GROTTO.yaw) / GROTTO.k) }, // (the violet vale's: its axes by its own measure)
  uVale: { value: new THREE.Vector4(VALE.x, VALE.z, VALE.ax, VALE.az) },
};

/** the mist lying low, seen from outside it, over anything that stands in it: how much of it at height y over land
 *  whose own height is g, at p */
const LOW_MIST = /* glsl */ `
uniform float uT; uniform vec3 uMistC; uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
float mistAt(vec2 p){ vec2 q = p * .011 + vec2(uT * .012, uT * .007); return mN(q) * .5 + mN(q * 2.7 + 5. - uT * .011) * .32 + mN(q * 6.1 - 2. + uT * .02) * .18; }
`;

/* ---------- the sand and the rock of the land ---------- */
const SAND = /* glsl */ `
vec3 gN = vec3(0., 1., 0.); float gRockW = 0.; vec3 gRockN = vec3(0., 1., 0.);
{
  vec2 p = vWP.xz; float dist = vDist, near = 1. - smoothstep(10., 42., dist), mid = 1. - smoothstep(50., 190., dist);
  vec3 N = normalize(vWN);
  float steep = 1. - smoothstep(.66, .86, N.y), rk = clamp(max(vRock, 0.) * 1.7 - .1 + (mN(p * .21) - .5) * .5, 0., 1.);
  rk = max(rk * smoothstep(.998, .93, N.y), steep * .9);
  // sand: navy; paler and more violet where the wind has sorted it, a dark damp edge at the sea
  float a = mN(p * .017) * .6 + mN(p * .06 + 3.) * .4, b = mN(p * .55);
  vec3 c = mix(vec3(.05, .052, .17), vec3(.098, .083, .235), a) * (.9 + .2 * b);
  // the ripples: crests running across the wind, wandering, forking; big slow ones carrying fine ones
  float w1 = mN(p * .09) * 3.2 + mN(p * .31 + 7.) * 1.1, w2 = mN(p * .4 + 2.) * 1.6 + mN(p * 1.3) * .5;
  float s1 = dot(p, vec2(.83, .56)) * 3.1 + w1 * 3.4, s2 = dot(p, vec2(.76, .65)) * 15. + w2 * 5.2;
  float f1 = 1. - smoothstep(.25, .9, fwidth(s1)), f2 = (1. - smoothstep(.3, .95, fwidth(s2))) * near;
  float calm = 1. - rk, r1 = pow(cos(s1) * .5 + .5, 1.7), r2 = pow(cos(s2) * .5 + .5, 1.6);
  vec2 sl = vec2(.83, .56) * sin(s1) * .26 * f1 * mid * (.35 + .65 * mN(p * .03 + 9.)) + vec2(.76, .65) * sin(s2) * .34 * f2;
  sl *= calm * smoothstep(.55, .9, N.y);
  c *= 1. + ((r1 - .38) * .5 * f1 * mid + (r2 - .4) * .6 * f2) * calm;
  // grains: some of them glass
  vec2 gc = floor(p * 46.); float gr = fract(sin(dot(mod(gc, 289.), vec2(12.9898, 78.233))) * 43758.5453);
  c *= 1. + (gr - .5) * .22 * (1. - smoothstep(3., 13., dist));
  float spark = step(.9984, gr) * step(.55, fract(gr * 91.7 + dot(normalize(vWP - cameraPosition), vec3(3.1, 1.7, 2.3)))) * (1. - smoothstep(4., 15., dist));
  gGlow = vec3(.75, .68, 1.2) * spark * calm;
  float wet = 1. - smoothstep(.15, 1.1, vWP.y); c *= 1. - .42 * wet * calm;
  c = mix(c, vec3(.2, .62, .6) * (.7 + .5 * b), smoothstep(-.1, -2.4, vWP.y) * .55); // (under the sea it takes the sea's colour)
  vec2 cq = p - uCave.xy; float cu = dot(cq, uCave.zw), cv = dot(cq, vec2(uCave.w, -uCave.z)), inC = vWP.y < -20. ? smoothstep(0., 14., cu) * (1. - smoothstep(50., 60., cu)) * (1. - smoothstep(16., 20., abs(cv))) : 0.; // (the floor of the hollow hill: no daylight)
  float dp = -vWP.y; // (with the eye under there too: the light's net, thrown on the floor by the waves)
  if (dp > 0. && uEye.y < 0.) { float ca = abs(mN(p * .5 + uT * .16) - mN(p * .5 - uT * .14 + 5.)), cb = abs(mN(p * 1.1 - uT * .2 + 9.) - mN(p * 1.1 + uT * .17)); gGlow += vec3(.34, .95, .8) * (smoothstep(.13, 0., ca) * .5 + smoothstep(.1, 0., cb) * .28) * exp(-dp / 13.) * smoothstep(0., 1., dp) * (1. - inC); c *= .66; }
  c *= 1. - .4 * inC;
  gLit = 1. - smoothstep(-5., 5., vLit - vWP.y); // (in the shadow of a canyon's walls)
  float vk = inVale(p), inG = 0.; if (vk > .01) { vec2 g = p - uCave2.xy; float gu = dot(g, uCave2.zw), gv2 = dot(g, vec2(uCave2.w, -uCave2.z)); inG = smoothstep(1., 14., gu) * (1. - smoothstep(52., 58., gu)) * (1. - smoothstep(15., 18., abs(gv2))) * smoothstep(38., 36.5, vWP.y); }
  if (inG > .01) { gLit *= 1. - inG; c *= 1. - .35 * inG; float gm = mN(p * .35 + 3.), gd = mN(p * 1.7); gGlow += vec3(.2, .1, .42) * inG * (.12 + .5 * smoothstep(.45, .8, gm) * (.4 + .6 * gd)) * (.85 + .15 * sin(uT * .7 + gm * 9.)); }
  // under the great mushrooms: a carpet of moss, teal and violet, lights in it
  float gv = 0.; for (int i = 0; i < 4; i++) { vec4 g = uGrove[i]; if (g.z > 0.) gv = max(gv, 1. - smoothstep(.3, 1.04, distance(p, g.xy) / g.z)); }
  gv = max(gv, vk * .8 * (1. - inG) * smoothstep(1.2, 3., vWP.y));
  if (gv > .01) {
    float m1 = mN(p * .13 + 3.) * .55 + mN(p * .47) * .3 + mN(p * 1.9) * .15, cover = smoothstep(.68 - gv * .5, .8 - gv * .42, m1) * smoothstep(.55, .85, N.y) * (1. - wet) * calm, tuft = mN(p * 5.3) * .55 + mN(p * 13.) * .45;
    vec3 mc = mix(vec3(.03, .15, .165), vec3(.2, .085, .32), smoothstep(.35, .65, mN(p * .07 + 4.) * .7 + mN(p * .6) * .3)) * (.55 + .95 * mix(.5, tuft, near)) * (.55 + .9 * mN(p * 1.1)) * (1. + .5 * (mN(p * 31.) - .5) * near); c = mix(c, mc, cover * .9); sl = mix(sl, (vec2(mN(p * 1.1 + 1.), mN(p.yx * 1.1 + 6.)) - .5) * .8 * mid + (vec2(mN(p * 4.6 + 1.), mN(p.yx * 4.6 + 6.)) - .5) * .5 * near, cover); gGlow *= 1. - cover;
    vec2 q = p * 1.7, i = floor(q), f = fract(q) - .5; float h = fract(sin(dot(mod(i, 289.), vec2(127.1, 311.7))) * 43758.5453), k = fract(h * 57.31); vec2 o = (vec2(k, fract(h * 13.7)) - .5) * .6; float dd = length(f - o);
    gGlow += mix(vec3(.3, 1., .8), vec3(.8, .45, 1.2), step(.5, k)) * step(.66, h) * (smoothstep(.1, .03, dd) + .16 * smoothstep(.42, 0., dd)) * cover * (.65 + .35 * sin(uT * 1.2 + h * 40.)) * (1. - smoothstep(30., 95., dist)) * .9;
    gGlow += vec3(.05, .16, .15) * gv * gv * (.4 + .6 * tuft) * .5; // (and the light that falls from above)
  }
  gN = normalize(vec3(N.x + sl.x, N.y, N.z + sl.y));
  // rock
  if (rk > .02) {
    vec3 tx = cliffTriplanar(vWP, N, gRockN) / .072; float tl = dot(tx, vec3(.33));
    float bd = mN(vec2(vWP.y * .32 + mN(p * .02) * 3., 4.)), cr = mN(p * .13 + vWP.y * .2);
    vec3 rc = mix(vec3(.082, .06, .152), vec3(.17, .13, .27), bd * .6 + cr * .4) * mix(1., tl, .85 * (1. - smoothstep(90., 420., dist)));
    rc = mix(rc, c * .8, smoothstep(.86, .98, N.y) * .6 * smoothstep(.4, .65, mN(p * .3))); // (sand lying on its ledges)
    float e = smoothstep(.3, .62, rk + (tl - 1.) * .16);
    c = mix(c, rc, e); gRockW = e; gGlow *= 1. - e;
  }
  // the mist round its foot, thicker in the hollows
  float m = mistAt(p), low = smoothstep(.36, .74, m) * smoothstep(14., 90., dist) * (.35 + .65 * smoothstep(.8, 1., N.y));
  gMist = low * .5 * (1. - smoothstep(26., 60., vWP.y)) * smoothstep(-.4, .6, vWP.y);
  diffuseColor.rgb = c;
}`;
const VALE_LOOK = `uniform vec4 uVale; /* how much of the violet vale p is in, 0..1 */ float inVale(vec2 p){ vec2 d = p - uVale.xy; float u = dot(d, uVale.zw), w = abs(dot(d, vec2(-uVale.w, uVale.z))); return smoothstep(-160., 60., min(u, ${VALE.len.toFixed(1)} - u)) * smoothstep(${(VALE.wide + 60).toFixed(1)}, ${(VALE.wide - 90).toFixed(1)}, w); }\n`;
const SAND_HEAD = `${VALE_LOOK}uniform vec4 uCave, uCave2, uGrove[4]; uniform vec3 uEye; varying vec3 vWP, vWN; varying float vRock, vDist, vLit; uniform sampler2D uCliff, uCliffN; vec3 gGlow = vec3(0.); float gMist = 0., gLit = 1.;\n${LOW_MIST}${TRIPLANAR_GLSL}`;

/** our own colours and relief put into three's Lambert. frag: GLSL that sets diffuseColor, gN, gRockN, gRockW, gGlow, gMist, gLit (0: the light does
 *  not get here) */
export function dress(mat, { head, frag, vert, vhead, uniforms = {} }) {
  const cliff = cliffTextures();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, OU, { uCliff: { value: cliff.map }, uCliffN: { value: cliff.nrm } }, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vhead).replace('#include <project_vertex>', '#include <project_vertex>\n' + vert);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + head)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + frag)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize((viewMatrix * vec4(mix(gN, gRockN, gRockW), 0.)).xyz);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= mix(.13, 1., gLit); reflectedLight.indirectDiffuse *= mix(.78, 1., gLit);\n#include <aomap_fragment>')
      // an edge turned to the light glows a little, as everything here does with the light behind it
      .replace('#include <opaque_fragment>', `{
  vec3 V = normalize(vWP - cameraPosition), Nw = mix(gN, gRockN, gRockW);
  float back = pow(max(dot(V, ${L3}), 0.), 3.), rim = pow(1. - clamp(dot(-V, Nw), 0., 1.), 4.);
  outgoingLight += vec3(.62, .46, .92) * rim * (.05 + .3 * back) * (.3 + .7 * clamp(Nw.y + .3, 0., 1.)) * mix(.35, 1., gLit) + gGlow;
  outgoingLight = mix(outgoingLight, uMistC, gMist);
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'other:' + frag.length + ':' + vert.length;
  return mat;
}
export function sandMaterial() {
  return dress(new THREE.MeshLambertMaterial(), {
    head: SAND_HEAD, frag: SAND, vhead: 'attribute float aRock, aLit; varying vec3 vWP, vWN; varying float vRock, vDist, vLit;',
    vert: 'vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = objectNormal; vRock = aRock; vLit = aLit; vDist = -mvPosition.z;',
  });
}

/* ---------- the sheets of mist ---------- */
export const SHEETS = QUALITY === 'low' ? 2 : touch ? 3 : 5;
const MIST_V = /* glsl */ `
#include <fog_pars_vertex>
attribute float aSheet; varying vec3 vW; varying float vK; varying float vD; varying float vUp;
void main(){
  vK = aSheet; vec4 wp = modelMatrix * vec4(position, 1.);
  wp.y = max(wp.y, 0.) + .16 + aSheet * aSheet * 2.6; vW = wp.xyz; vUp = normal.y;
  vec4 mvPosition = viewMatrix * wp; vD = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const MIST_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vW; varying float vK, vD, vUp; uniform float uFar;
${LOW_MIST}
void main(){
  // two drifts of it sliding over each other, torn into wisps; the higher sheets keep only the thickest of it
  vec2 p = vW.xz; float slow = mistAt(p), t = uT;
  vec2 q = p * .055 + vec2(-t * .035, t * .022) + (slow - .5) * 1.6;
  float w = mN(q) * .5 + mN(q * 2.3 + 7. + t * .03) * .3 + mN(q * 5.3 - t * .05) * .2;
  float d = slow * .62 + w * .38, cut = .4 + vK * .16;
  float a = smoothstep(cut, cut + .3, d) * (1. - vK * .35);
  a *= smoothstep(1.2, 7., vD) * (1. - smoothstep(uFar * .62, uFar, vD)) * smoothstep(.72, .95, vUp) * (1. - smoothstep(26., 48., vW.y));
  a *= mix(smoothstep(.12, 1., cameraPosition.y - vW.y), 1., smoothstep(22., 70., vD)); // (a sheet level with the eye would be a line drawn across the view)
  float glow = pow(max(dot(normalize(vW - cameraPosition), ${L3}), 0.), 3.);
  vec3 c = uMistC * (.86 + .5 * w) + vec3(.3, .2, .3) * glow;
  gl_FragColor = vec4(c, a * ${F(1.5 / SHEETS)} * .86);
  if (gl_FragColor.a < .004) discard;
  #include <fog_fragment>
}`;

/* ---------- the sea ---------- */
const SEA_V = /* glsl */ `
#include <fog_pars_vertex>
attribute float aDeep; varying vec3 vW; varying float vDeep;
${NOISE_LOOK}
uniform float uT;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.); vDeep = aDeep;
  float o = smoothstep(.6, 5., aDeep) * (1. - smoothstep(120., 420., distance(wp.xyz, cameraPosition)));
  wp.y += (sin(wp.x * .11 + uT * .9) * .5 + sin(wp.z * .16 - uT * 1.1 + wp.x * .05) * .35 + sin((wp.x + wp.z) * .29 + uT * 1.7) * .15) * .3 * o;
  vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SEA_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vW; varying float vDeep; uniform float uT, uFlash; uniform samplerCube uStill; uniform sampler2D uFoam;
${VALE_LOOK}${NOISE_LOOK}${CLOUDS_LOOK}
vec2 sk(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).gb * 2. - 1.; }
void main(){
  vec2 p = vW.xz; float eye = distance(cameraPosition, vW), d = max(vDeep, 0.);
  vec2 g = sk(p * .19 + vec2(uT * .16, uT * .1)) * .7 + sk(p.yx * .52 + vec2(-uT * .3, uT * .24)) * .5 + sk(p * 1.5 + vec2(uT * .6, -uT * .45)) * .4 / (1. + eye * .02) + sk(p.yx * 3.9 - vec2(uT * 1.1, uT * .8)) * .3 / (1. + eye * .06);
  if (cameraPosition.y < vW.y - .03) { // from beneath: the sky all drawn into one bright round overhead (Snell's window), and past it only the water's own light
    vec3 vd = normalize(vW - cameraPosition), nb = normalize(vec3(g.x * .13, -1., g.y * .13)), rf = refract(vd, nb, 1.33), rl = reflect(vd, nb);
    vec3 c = mix(vec3(.05, .42, .42), vec3(.02, .2, .23), clamp(-rl.y * 1.2, 0., 1.)) * (.8 + .5 * clamp(g.x + .4, 0., 1.));
    if (dot(rf, rf) > .001) { vec3 s = textureLod(uStill, normalize(vec3(rf.x, abs(rf.y) + .02, rf.z)), 1.5).rgb; vec4 k = cloudsIn(normalize(vec3(rf.x, abs(rf.y) + .02, rf.z))); s = s * (1. - k.a) + k.rgb; s /= 1. + .75 * max(s.r, max(s.g, s.b)); // (seen through the water, never glaring)
      float rim = 1. - clamp(dot(vd, -nb), 0., 1.); c = mix(s * vec3(.95, 1.02, 1.05) + vec3(.02, .16, .15), c, smoothstep(.24, .36, rim)); c += vec3(.8, 1., .95) * pow(max(dot(rf, ${L3}), 0.), 40.) * .8; }
    gl_FragColor = vec4(c, .96);
    #include <fog_fragment>
    return;
  }
  vec3 n = normalize(vec3(g.x * .075, 1., g.y * .075)), v = normalize(cameraPosition - vW);
  float nv = clamp(dot(n, v), 0., 1.), rough = 1. + eye * .004, fr = .02 + .98 * pow(1. - nv, 5.) / rough;
  vec3 r = reflect(-v, n); r.y = abs(r.y) + .01; r = normalize(r);
  vec3 sky = textureLod(uStill, r, 2.5).rgb; vec4 k = cloudsIn(r); sky = sky * (1. - k.a) + k.rgb;
  // by depth: glass over the sand, then bright mint, then teal, then a dark blue-green
  vec3 mint = vec3(.3, .96, .8), teal = vec3(.045, .5, .52), deep = vec3(.006, .225, .23);
  vec3 c = mix(mint, teal, smoothstep(1.2, 8.5, d)); c = mix(c, deep, smoothstep(6., 27., d));
  c *= .86 + .2 * mN2(p * .05) ;
  // the light's net on the shallows' floor, and light through the backs of the waves
  float ca = abs(mN2(p * .62 + uT * .18) - mN2(p * .62 - uT * .16 + 5.)); c += vec3(.35, .75, .62) * smoothstep(.12, .0, ca) * .34 * smoothstep(.05, .9, d) * (1. - smoothstep(3., 9., d)) * (1. - smoothstep(60., 160., eye));
  c += vec3(.1, .42, .34) * clamp(g.x * .5 + .2, 0., 1.) * (1. - smoothstep(4., 22., d));
  c = mix(c, sky, clamp(fr * 1.05 + .05, 0., .82));
  // (no sun stands in this sky: only a scatter of sparks where the ripples catch its light)
  vec3 r2 = reflect(-v, normalize(vec3(g.x * .2, 1., g.y * .2))); float sp = pow(max(dot(r2, ${L3}), 0.), 420.) * 1.3 * smoothstep(7., 45., eye) + pow(max(dot(r2, ${L3}), 0.), 24.) * .05; c += vec3(1., .82, 1.05) * sp;
  // the wash: a line of foam running up the sand and drawing back
  float wash = sin(uT * .55 + mN2(p * .03) * 9.) * .5 + .5, f = texture2D(uFoam, p * .24 + vec2(uT * .01, wash * .05)).r * .62 + texture2D(uFoam, p * .097 - uT * .006).r * .53;
  float line = smoothstep(.95 + wash * .75, .0, d) * .8 + exp(-pow((d - 1.5 - wash * 1.1) * 1.9, 2.)) * .75;
  float vk = inVale(p); if (vk > .01) { vec3 vio = mix(vec3(.36, .22, .66), vec3(.1, .055, .3), smoothstep(.2, 2., d)) + vec3(.36, .2, .4) * clamp(g.x * .5 + .18, 0., 1.) * .45; c = mix(c, mix(vio, sky * vec3(1.12, .82, 1.14) + vec3(.1, .03, .08), clamp(fr * 1.7 + .3, 0., .94)) + vec3(1.05, .78, 1.02) * sp * 1.5, vk * .97); } // (the violet vale's river: the sky lying in it)
  float fo = smoothstep(.62, 1.05, f * .75 + line * .7) * smoothstep(0., .5, line) * (1. - .75 * vk);
  c = mix(c, vec3(.9, .95, 1.05), fo * .85);
  float al = mix(.5, .97, smoothstep(.2, 5., d)); al = max(max(al, fo * .9), fr) * smoothstep(-.05, .3, d);
  gl_FragColor = vec4(c + uFlash * .3, al);
  #include <fog_fragment>
}`.replace(/mN2/g, 'airN');

export const OTHER_GROUND_SHADERS = { mist: [MIST_V, MIST_F], sea: [SEA_V, SEA_F] };

/* ---------- the squares ---------- */
const NV = SEG + 1, GN = NV + 2; // corners a side; and with one more all round, for the slopes
let INDEX = null, FLAT = null;
function indices() {
  if (INDEX) return INDEX;
  const idx = [], flat = [];
  for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * NV + i, b = a + 1, c = a + NV, d = c + 1; if ((i + j) & 1) flat.push(a, c, b, b, c, d); else flat.push(a, c, d, a, d, b); }
  idx.push(...flat);
  // the skirt: a copy of the rim, hung down
  const rim = []; for (let i = 0; i < SEG; i++) rim.push(i); for (let j = 0; j < SEG; j++) rim.push(j * NV + SEG); for (let i = SEG; i > 0; i--) rim.push(SEG * NV + i); for (let j = SEG; j > 0; j--) rim.push(j * NV);
  const base = NV * NV;
  for (let q = 0; q < rim.length; q++) { const n = (q + 1) % rim.length; idx.push(rim[q], rim[n], base + q, rim[n], base + n, base + q); }
  INDEX = { full: new THREE.BufferAttribute(new Uint16Array(idx), 1), rim }; FLAT = new THREE.BufferAttribute(new Uint16Array(flat), 1);
  return INDEX;
}
const hs = new Float32Array(GN * GN), rs = new Float32Array(GN * GN), S = {}, CANY = [];
/** a square of land: its middle, its width → { geo, sea (geometry or null), lo, hi } */
export function makeSquare(cx, cz, size) {
  const { full, rim } = indices(), st = size / SEG, half = size / 2, n = NV * NV + rim.length;
  let lo = Infinity, hi = -Infinity, wet = false;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    land(cx - half + (i - 1) * st, cz - half + (j - 1) * st, S);
    const k = j * GN + i; hs[k] = S.h; rs[k] = S.rock;
    if (S.h < lo) lo = S.h; if (S.h > hi) hi = S.h; if (S.h < 0.4) wet = true;
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rock = new Float32Array(n), lit = new Float32Array(n).fill(-1e3), deepIn = size < 1500 && canyonsNear(cx, cz, half * 1.5 + 250, CANY).length > 0;
  let v = 0;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++, v++) {
    const k = (j + 1) * GN + i + 1; let nx = (hs[k - 1] - hs[k + 1]) / (2 * st), nz = (hs[k - GN] - hs[k + GN]) / (2 * st); const l = Math.sqrt(nx * nx + 1 + nz * nz);
    pos[v * 3] = -half + i * st; pos[v * 3 + 1] = hs[k]; pos[v * 3 + 2] = -half + j * st;
    nor[v * 3] = nx / l; nor[v * 3 + 1] = 1 / l; nor[v * 3 + 2] = nz / l; rock[v] = rs[k]; if (deepIn) lit[v] = shadeAt(cx - half + i * st, cz - half + j * st);
  }
  const hang = st * 1.6 + 0.4;
  for (const r of rim) { for (let c = 0; c < 3; c++) { pos[v * 3 + c] = pos[r * 3 + c]; nor[v * 3 + c] = nor[r * 3 + c]; } pos[v * 3 + 1] -= hang; rock[v] = rock[r]; lit[v] = lit[r]; v++; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('aRock', new THREE.BufferAttribute(rock, 1)); geo.setAttribute('aLit', new THREE.BufferAttribute(lit, 1));
  geo.setIndex(full);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, 0), Math.hypot(half * 1.415, (hi - lo) / 2 + hang));
  let sea = null;
  if (wet) {
    const deep = new Float32Array(NV * NV), sp = new Float32Array(NV * NV * 3);
    for (let j = 0, q = 0; j < NV; j++) for (let i = 0; i < NV; i++, q++) { deep[q] = -hs[(j + 1) * GN + i + 1]; sp[q * 3] = -half + i * st; sp[q * 3 + 2] = -half + j * st; }
    sea = new THREE.BufferGeometry(); sea.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sea.setAttribute('aDeep', new THREE.BufferAttribute(deep, 1)); sea.setIndex(FLAT);
    sea.boundingSphere = new THREE.Sphere(new THREE.Vector3(), half * 1.42 + 1);
  }
  return { geo, sea, lo, hi };
}

/** how high the sea stands at (x, z) over a floor `deep` metres down, now (the same swell its shader draws) */
export function swellAt(x, z, deep) {
  const t = OU.uT.value, k = Math.max(0, Math.min(1, (deep - 0.6) / 4.4)), o = k * k * (3 - 2 * k);
  return (Math.sin(x * 0.11 + t * 0.9) * 0.5 + Math.sin(z * 0.16 - t * 1.1 + x * 0.05) * 0.35 + Math.sin((x + z) * 0.29 + t * 1.7) * 0.15) * 0.3 * o;
}

export function createGround(scene, sky) {
  const sand = sandMaterial(), group = new THREE.Group(); group.name = 'other-ground'; scene.add(group);
  const foam = typeof document !== 'undefined' && document.createElementNS ? new THREE.TextureLoader().load('assets/textures/sea/foam.png') : new THREE.Texture();
  foam.wrapS = foam.wrapT = THREE.RepeatWrapping; foam.colorSpace = THREE.NoColorSpace;
  const fogU = () => THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
  const seaMat = new THREE.ShaderMaterial({ uniforms: Object.assign(fogU(), OU, { uStill: sky.uniforms.uStill, uStrip: sky.uniforms.uStrip, uSwing: sky.uniforms.uSwing, uFoam: { value: foam } }), vertexShader: SEA_V, fragmentShader: SEA_F, transparent: true, fog: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const MIST_TO = touch ? 230 : 330;
  const mistMat = new THREE.ShaderMaterial({ uniforms: Object.assign(fogU(), OU, { uFar: { value: MIST_TO } }), vertexShader: MIST_V, fragmentShader: MIST_F, transparent: true, fog: true, depthWrite: false, side: THREE.DoubleSide });

  const nodes = new Map(), todo = []; // key → { key, x, z, size, mesh, sea, mist, at }
  const asked = new Set(); let frame = 0;
  const keyOf = (x, z, s) => s + ':' + x + ':' + z;
  function build(n) {
    const q = makeSquare(n.x, n.z, n.size);
    n.mesh = new THREE.Mesh(q.geo, sand); n.mesh.position.set(n.x, 0, n.z); n.mesh.receiveShadow = true; n.mesh.visible = false; group.add(n.mesh);
    if (q.sea) { n.sea = new THREE.Mesh(q.sea, seaMat); n.sea.position.set(n.x, 0, n.z); n.sea.renderOrder = 2; n.sea.visible = false; group.add(n.sea); }
    if (n.size <= SMALL * 8 && q.hi > -0.5) { // the sheets of mist: the same corners, lifted (drawn from the far sheet in)
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', q.geo.attributes.position); g.setAttribute('normal', q.geo.attributes.normal); g.setIndex(FLAT); g.instanceCount = SHEETS;
      g.setAttribute('aSheet', SHEET_ATT || (SHEET_ATT = new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: SHEETS }, (_, i) => (i + 0.5) / SHEETS)), 1)));
      g.boundingSphere = q.geo.boundingSphere;
      n.mist = new THREE.Mesh(g, mistMat); n.mist.position.set(n.x, 0, n.z); n.mist.renderOrder = 4; n.mist.visible = false; group.add(n.mist);
    }
    n.ready = true;
  }
  let SHEET_ATT = null;
  function node(x, z, size) { const k = keyOf(x, z, size); let n = nodes.get(k); if (!n) nodes.set(k, (n = { key: k, x, z, size, ready: false, at: 0 })); return n; }
  let high = 0; // m over the land, past a few storeys: from up there the near squares need not be so fine
  const gap = (n, x, z) => Math.hypot(Math.max(0, Math.abs(x - n.x) - n.size / 2), Math.max(0, Math.abs(z - n.z) - n.size / 2), high);
  function ask(n, d) { if (!n.ready && !asked.has(n.key)) { asked.add(n.key); n.near = d / n.size; todo.push(n); } }

  const show = [];
  /** what is to be drawn: as finely as what is ready allows. True if all of it here is ready */
  function walk(n, x, z) {
    const d = gap(n, x, z);
    if (d > VIEW) return true;
    n.at = frame; let whole = true;
    if (n.size > SMALL && d < n.size * SPLIT) {
      const h = n.size / 4, kids = [node(n.x - h, n.z - h, n.size / 2), node(n.x + h, n.z - h, n.size / 2), node(n.x - h, n.z + h, n.size / 2), node(n.x + h, n.z + h, n.size / 2)];
      let all = true;
      for (const k of kids) { k.at = frame; const dk = gap(k, x, z); if (!k.ready && dk <= VIEW) { if (!(k.size > SMALL && dk < k.size * SPLIT && kidsReady(k, x, z))) { all = false; ask(k, dk); } } }
      whole = all; // (its quarters still to come: it stands in for them, and the work goes on)
      if (all || !n.ready) { let ok = all; for (const k of kids) if (!walk(k, x, z)) ok = false; return ok; }
    }
    if (n.ready) show.push(n); else { ask(n, d); return false; }
    return whole;
  }
  function kidsReady(n, x, z) { const h = n.size / 4; for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const k = nodes.get(keyOf(n.x + i * h, n.z + j * h, n.size / 2)); if (!k) return false; if (!k.ready && gap(k, x, z) <= VIEW) return false; } return true; }
  let last = [];
  function pick(x, z) {
    frame++; show.length = 0; todo.length = 0; asked.clear();
    let ok = true;
    const i0 = Math.floor((x - VIEW) / ROOT), i1 = Math.floor((x + VIEW) / ROOT), j0 = Math.floor((z - VIEW) / ROOT), j1 = Math.floor((z + VIEW) / ROOT);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!walk(node((i + 0.5) * ROOT, (j + 0.5) * ROOT, ROOT), x, z)) ok = false;
    for (const n of last) { n.mesh.visible = false; if (n.sea) n.sea.visible = false; if (n.mist) n.mist.visible = false; }
    for (const n of show) { n.mesh.visible = true; if (n.sea) n.sea.visible = true; if (n.mist) n.mist.visible = gap(n, x, z) < MIST_TO; n.seen = frame; }
    last = show.slice();
    todo.sort((a, b) => a.near - b.near);
    return ok;
  }
  function drop(n) { for (const m of [n.mesh, n.sea, n.mist]) if (m) { group.remove(m); m.geometry.dispose(); } nodes.delete(n.key); }
  let px = 1e9, pz = 1e9, settled = false;
  return {
    group, materials: [sand, seaMat, mistMat], sea: seaMat, mist: mistMat,
    get waiting() { return todo.length; },
    get shown() { return last.length; },
    /** as many squares as fit in ms milliseconds; true once everything that should be drawn is there */
    update(x, z, ms = 5, up = 0) {
      { const h = Math.max(0, up - 60) * 0.9; if (Math.abs(h - high) > 6 + high * 0.12 || (h === 0 && high)) { high = h; settled = false; } }
      if (settled && Math.hypot(x - px, z - pz) < 4) return true;
      if (settled || Math.hypot(x - px, z - pz) > 4) { px = x; pz = z; settled = pick(x, z); }
      const t0 = performance.now(); let made = 0;
      while (!settled) {
        while (todo.length && (made === 0 || performance.now() - t0 < ms)) { const n = todo.shift(); if (!n.ready) build(n); made++; }
        if (performance.now() - t0 >= ms || !made) { settled = pick(x, z); break; }
        settled = pick(x, z); if (!todo.length && settled) break;
      }
      if (nodes.size > KEEP + last.length) { // the longest unseen go
        const old = [...nodes.values()].filter((n) => n.ready && n.seen !== frame).sort((a, b) => a.at - b.at);
        for (let i = 0; i < old.length - KEEP * 0.7; i++) drop(old[i]);
      }
      return settled;
    },
    /** some of the squares about (x, z), where one is about to be: ms milliseconds of them, none shown. True once all are there */
    ahead(x, z, ms = 6) {
      const h = high; high = 0; frame++; show.length = todo.length = 0; asked.clear(); let ok = true; const t0 = performance.now();
      const i0 = Math.floor((x - VIEW) / ROOT), i1 = Math.floor((x + VIEW) / ROOT), j0 = Math.floor((z - VIEW) / ROOT), j1 = Math.floor((z + VIEW) / ROOT);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!walk(node((i + 0.5) * ROOT, (j + 0.5) * ROOT, ROOT), x, z)) ok = false;
      todo.sort((a, b) => a.near - b.near); while (todo.length && performance.now() - t0 < ms) { const n = todo.shift(); if (!n.ready) build(n); }
      high = h; settled = false; px = 1e9; return ok;
    },
    dispose() { for (const n of [...nodes.values()]) drop(n); settled = false; px = 1e9; },
  };
}
