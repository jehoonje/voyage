// Drawing the sky lenses (lens.js has where they are and the optics):
//
//   · the drop: traced through as the ball of water it is. Each point of its skin reflects the sky (and the land, if
//     the reflected ray goes down) by the Fresnel share for water, and passes the rest in, bent by Snell's law; inside,
//     the ray runs straight across to the far side (the chord of the sphere), losing red first, then green, as light
//     does in water; there it bends out again (or, past the critical angle, reflects back in) and the drop shows
//     whatever lies that way: so the world hangs upside down in it, the sky below and the land above, as in a raindrop
//     held up to the eye. Its skin trembles with slow waves. From afar (past the far edge of the view) it is drawn
//     nearer and smaller, at the same size to the eye, through less haze the higher it hangs; further off still it is
//     a glint, the sun's reflection in a convex mirror, which every drop of water shows from anywhere;
//   · on the ground: the drop's shadow and inside it the sun's light gathered into one bright spot (the cone of light
//     leaving the drop, worked out for each point of the ground: brighter the smaller it is, with the bright rim the
//     outer rays leave), and the dry bed's cracked clay;
//   · the line of black glass the spot has burned across the bed, day after day;
//   · the drizzle peeling off its underside, each drop catching the light: a rainbow in it at 42° (and 51°) from the
//     point opposite the sun, for whoever has the sun behind them; by night, a few sparks of light inside it; at first
//     light the dew rising off the bed and up into it (lens.js dewRise).
//
// Nothing near-at-hand is made until you come within ~1.4 km; the glints are always there (a few points).
import * as THREE from 'three';
import { SKY_COLOR } from './sky.js';
import { sample, groundColor } from './world.js';
import { sstep } from './noise.js';
import { LENSES, LENS_R, LENS_N, LENS_F, LENS_DEEP, BED_R, BED_EDGE, lensSpot, glassTrack, lensOf, spotHeat, bedFloor, dewRise, lensStones, glassGlow, bedAt, PRINT_SECS, lensFish } from './lens.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vnoise } from './noise.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const BUILD_AT = 1400, DROP_AT = 1700; // m: the drop and its ground made / let go
const GROUND_AT = 650; // m: the shadow, the spot, the glass and the drizzle drawn within this
const GLINT_TO = 9000; // m: a glint seen this far
const FISH = 11; // the fish circling inside each drop (one of them old and very big)

/* ------------------------------------------------------------------ the drop */

const DROP_VERT = /* glsl */ `
uniform float uT;
varying vec3 vW, vLocal;
// slow waves on its skin: a few low modes of a trembling drop (~0.4 m)
float wob(vec3 n, float t){
  return sin(dot(n, vec3(3.1, 1.7, -2.3)) + t * .55) * .5 + sin(dot(n, vec3(-1.3, 4.1, 2.2)) - t * .43) * .32
       + sin(dot(n, vec3(5.7, -2.9, 1.1)) + t * .9) * .12;
}
void main(){
  vec3 n = normalize(position);
  vec4 wp = modelMatrix * vec4(position * (1. + wob(n, uT) * .018), 1.);
  vW = wp.xyz; vLocal = n;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const DROP_FRAG = /* glsl */ `
uniform float uT, uS, uN, uNight, uHaze, uSunK, uCheap, uAnswer;
uniform vec3 uPC, uTC, uBedCol, uLandCol, uSunCol, uFogCol, uWater;
uniform float uPR, uBedY;
uniform vec4 uFish[${FISH}];   // where each fish is (from the drop's middle, m) and how long it is
uniform vec3 uFishDir[${FISH}]; // the way it swims
varying vec3 vW, vLocal;
${SKY_COLOR}
// a cheaper sky for the ray through the drop (phones): its gradient, the sun and its glow
vec3 skyLite(vec3 d){
  float h = d.y, s = dot(d, uDir);
  vec3 c = mix(uHorizon, uTop, pow(smoothstep(-.02, .65, h), .75));
  c += uHalo * (pow(max(s, 0.), 6.) * .35 + pow(max(s, 0.), 60.) * .6) * uGlow * (1. - uCover * .8);
  return mix(c, uDisc, smoothstep(uDiscCos - .0006, uDiscCos, s) * (1. - smoothstep(.55, .95, uCover)) * uDiscK);
}
// what a ray from o (in the world, m) sees: the sky, or the land under the drop
vec3 world(vec3 o, vec3 d, bool cheap){
  if (d.y > -.015) {
    vec3 dd = normalize(vec3(d.x, max(d.y, 0.), d.z));
    vec3 c = cheap ? skyLite(dd) : skyColor(dd);
    return c + uSunCol * pow(max(dot(dd, uDir), 0.), 900.) * 2. * uSunK; // (the sun itself: brighter than its painted disc)
  }
  float s = (uBedY - o.y) / d.y;
  vec3 g = o + d * s;
  float r = length(g.xz - uTC.xz);
  vec3 land = mix(uBedCol, uLandCol, smoothstep(${BED_R.toFixed(1)}, ${(BED_R + BED_EDGE).toFixed(1)}, r));
  return mix(land, uFogCol, 1. - exp(-s / 240.));
}
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
void main(){
  vec3 v = normalize(vW - cameraPosition);
  vec3 N = normalize(vW - uPC);
  // ripples running over the skin (small, quick) on the slow swell
  vec3 l = vLocal * 9.;
  N = normalize(N + .05 * vec3(sin(l.y * 2.1 + uT * 1.3) + sin(l.z * 3.3 - uT * 1.7), sin(l.z * 2.4 + uT * 1.1) + sin(l.x * 2.9 + uT * 1.9), sin(l.x * 2.6 - uT * 1.2) + sin(l.y * 3.7 + uT * 1.5)) * .5);
  float ci = clamp(dot(-v, N), 0., 1.);
  float F = .02 + .98 * pow(1. - ci, 5.); // Schlick, water's 2 %
  vec3 P = cameraPosition + (vW - cameraPosition) / uS; // (where this point truly is, when the drop is drawn nearer)
  vec3 refl = world(P, reflect(v, N), false);
  // in, across, out
  vec3 t1 = refract(v, N, 1. / uN);
  float L = max(-2. * dot(vW - uPC, t1), 0.);
  vec3 q = vW + t1 * L;
  vec3 Nq = normalize(q - uPC);
  vec3 t2 = refract(t1, -Nq, uN);
  vec3 Q = cameraPosition + (q - cameraPosition) / uS;
  vec3 through = dot(t2, t2) < 1e-4 ? world(Q, reflect(t1, -Nq), true) * .7 : world(Q, t2, uCheap > .5);
  float Lm = L / uS; // m of water crossed
  // the lake's fish, still circling inside: each a slim body along the way it swims, traced where the bent ray meets it
  float fishAt = 1e9; vec3 fishN = vec3(0.);
  vec3 o = (vW - uPC) / uS; // (the ray inside, in metres from the drop's middle)
  for (int i = 0; i < ${FISH}; i++) {
    vec4 f = uFish[i]; vec3 fd = uFishDir[i];
    if (f.w <= 0.) continue;
    vec3 side = normalize(cross(fd, vec3(0., 1., 0.)) + vec3(1e-4)), up = cross(side, fd);
    vec3 sc = vec3(f.w * .14, f.w * .19, f.w * .5); // (half-widths: across, deep, long)
    vec3 ro = o - f.xyz, rl = vec3(dot(ro, side), dot(ro, up), dot(ro, fd)) / sc, dl = vec3(dot(t1, side), dot(t1, up), dot(t1, fd)) / sc;
    float a = dot(dl, dl), b = dot(rl, dl), c = dot(rl, rl) - 1., h = b * b - a * c;
    if (h > 0.) { float tt = (-b - sqrt(h)) / a; if (tt > 0. && tt < fishAt) { fishAt = tt; vec3 hp = (rl + dl * tt); fishN = normalize(side * hp.x / sc.x + up * hp.y / sc.y + fd * hp.z / sc.z); } }
  }
  if (fishAt < Lm) {
    vec3 fc = mix(vec3(.08, .1, .1), vec3(.55, .6, .58), smoothstep(-.2, .6, fishN.y)); // dark backs, pale bellies lit from above
    fc *= (.35 + .65 * (1. - uNight)) * (uBedCol * .6 + .4);
    through = fc; Lm = fishAt;
  }
  vec3 T = exp(-Lm * vec3(.028, .0085, .0042)); // red goes first, then green
  vec3 inscat = uWater * (1. - T) * (.25 + .75 * (1. - uNight)); // the water's own blue-green, lit from all round
  vec3 col = mix(through * T + inscat, refl, F);
  // by night: sparks of light drifting inside (what lived in the lake lives in it still)
  if (uNight > .05) {
    vec3 m = (vW + q) * .5 / uS - uTC;
    vec3 cell = floor(m * .55 + vec3(0., uT * .05, 0.));
    float sp = step(.992, h31(cell)) * (.5 + .5 * sin(uT * (1.5 + h31(cell + 4.) * 3.) + h31(cell) * 40.));
    col += vec3(.25, .75, 1.) * sp * uNight * 1.6 * T.g;
  }
  col = mix(col, uFogCol, uHaze);
  // called to (other/gate.js): for the length of a flash it lets the other side show through — a violet sky, its
  // galaxy's stars, the rim of a planet — and blazes at its edge
  if (uAnswer > .002) {
    vec3 d = normalize(mix(v, -N, .42)); float h = d.y;
    vec3 far = mix(vec3(.62, .42, .92), vec3(.09, .045, .3), smoothstep(-.25, .6, h));
    vec3 sq = d * 58., sc = floor(sq); float sr = h31(sc); far += vec3(.95, .85, 1.2) * step(.93, sr) * smoothstep(.1 + .16 * fract(sr * 77.), 0., length(sq - sc - .5)) * smoothstep(-.1, .25, h);
    vec3 pl = d - normalize(vec3(v.x * .5 - .1, .62, v.z * .5 + .2)); float pd = length(pl); far += vec3(.75, .6, 1.) * smoothstep(.46, .44, pd) * (.12 + .8 * smoothstep(.3, .45, pd));
    far = mix(far, vec3(.16, .13, .4), smoothstep(-.18, -.3, h));
    float k = clamp(uAnswer, 0., 1.);
    col = mix(col, far * 1.15, smoothstep(0., .55, k) * .86);
    col += vec3(1., .82, 1.25) * (pow(1. - ci, 2.4) * 1.7 * k + k * k * .3);
  }
  gl_FragColor = vec4(col, 1.);
}`;

/* ------------------------------------------------------- the ground under it */

const BED_VERT = /* glsl */ `
attribute float aBed;
varying vec3 vW; varying float vBed;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  vW = wp.xyz; vBed = aBed;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const BED_FRAG = /* glsl */ `
uniform vec3 uTC, uLDir, uLCol;
uniform float uR, uF, uLight, uFogNear, uFogFar;
varying vec3 vW; varying float vBed;
vec2 h22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// the cracks of drying clay: the edges of a Voronoi pattern (polygons a metre or two across, finer ones inside)
float cracks(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float d1 = 9., d2 = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = h22(i + g);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return 1. - smoothstep(.0, .06, d2 - d1);
}
void main(){
  // what the land would show here, times this (a multiplier: 0..2, written as add + mul below)
  float m = 1.;
  if (vBed > .01) {
    float c = cracks(vW.xz * .6) * .55 + cracks(vW.xz * 1.9 + 7.) * .25;
    m -= c * vBed * .55;
  }
  // the light: does the ray from here to the light pass through the drop?
  vec3 g = vW - uTC;
  float b = dot(g, uLDir), cc = dot(g, g) - uR * uR, disc = b * b - cc;
  float add = 0.;
  if (b < 0. && disc > 0.) {
    float rho = sqrt(max(cc - b * b + uR * uR, 0.)) / uR; // 0 straight through the middle, 1 at its rim
    // its shadow: soft at the rim (the drop's edge passes some light, bent off sideways)
    float sh = 1. - smoothstep(.9, 1.02, rho);
    // the cone of light coming out of it: how far along it this point lies and how wide the cone is there
    float along = -b, perp = length(g - uLDir * b);
    float rr = max(uR * abs(along - uF) / uF, uR * .06);
    float inside = 1. - smoothstep(.85, 1.08, perp / rr);
    float gain = .72 * (uR / rr) * (uR / rr); // the light it gathers there (energy kept: its whole face into this spot)
    float ring = along > uF ? smoothstep(.7, .97, perp / rr) * inside * .8 : 0.; // past the focus, the outer rays' bright rim
    m *= mix(1., .38, sh * uLight);                 // the shadow
    add = (min(gain, 30.) / 30. * 1.4 + ring) * inside * uLight;
    add = min(add, 1.);
  }
  // far off it fades out as the land does into the haze
  float fz = smoothstep(uFogNear, uFogFar, length(vW - cameraPosition));
  m = mix(m, 1., fz); add *= 1. - fz;
  // (blended as src·dst + dst·srcAlpha: the land's own colour × (rgb + a))
  gl_FragColor = vec4(uLCol * add, m);
}`;

/* --------------------------------------------------------------- the glass */

const GLASS_VERT = /* glsl */ `
attribute vec2 aUV; attribute float aK;
varying vec3 vW; varying vec2 vUV; varying float vK;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vUV = aUV; vK = aK; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const GLASS_FRAG = /* glsl */ `
uniform float uFogNear, uFogFar, uGlassGlow;
uniform vec3 uFogCol, uSunCol;
varying vec3 vW; varying vec2 vUV; varying float vK;
${SKY_COLOR}
void main(){
  // fused glass: flow ridges along the line where the melt ran, bubbles and frit at its ragged edges
  float a = abs(vUV.y);
  float edge = a + (fract(sin(dot(floor(vW.xz * 3.), vec2(12.9898, 78.233))) * 43758.5453) - .5) * .18;
  if (edge > 1.) discard;
  vec3 n = normalize(vec3(sin(vUV.x * 3.1 + vUV.y * 2.) * .08 + sin(vW.x * 2.3) * .03, 1., cos(vUV.x * 2.7) * .08 * vUV.y));
  vec3 v = normalize(vW - cameraPosition);
  vec3 r = reflect(v, n);
  float F = .045 + .955 * pow(1. - max(dot(-v, n), 0.), 5.); // glass: 4.5 %
  vec3 body = mix(vec3(.018, .032, .03), vec3(.05, .07, .045), smoothstep(.55, 1., a)) * (1. - vK * .4); // black-green where it ran hottest
  vec3 col = body + skyColor(normalize(vec3(r.x, max(r.y, .02), r.z))) * F * 1.1 + uSunCol * pow(max(dot(r, uDir), 0.), 300.) * 3.;
  col = mix(col, mix(col, vec3(.55, .5, .44), .6), smoothstep(.72, 1., edge)); // the frit: whitish, half-melted grains
  // after dark it gives the day's sun back: a faint green-blue glow, most where it ran hottest (lens.js glassGlow)
  col += vec3(.18, .85, .62) * uGlassGlow * (.35 + .65 * vK) * (1. - smoothstep(.6, 1., a)) * .55;
  col = mix(col, uFogCol, smoothstep(uFogNear, uFogFar, length(vW - cameraPosition)));
  gl_FragColor = vec4(col, 1.);
}`;

/* ------------------------------------------------------------- the drizzle */

const RAIN_N = touch ? 700 : 1400;
const RAIN_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uT, uR, uPx, uBottom, uRise, uBedY, uDeep, uBedR;
uniform vec3 uTC, uLDir, uWind;
varying vec3 vCol; varying float vA;
const float PI = 3.14159265;
void main(){
  // where it leaves the drop: anywhere on its underside, more near the bottom
  float th = aSeed.x * 6.2832, ph = PI - acos(1. - aSeed.y * .45) ;
  vec3 from = uTC + vec3(sin(ph) * cos(th), cos(ph), sin(ph) * sin(th)) * uR * 1.002;
  // falling at a small drop's slow speed, drifting with the wind, gone (dried in the air) before the ground
  float life = 3.5 + aSeed.z * 4.5, t = fract(uT / life + aSeed.w) * life;
  vec3 p = from + vec3(0., -1., 0.) * (t * (1.6 + aSeed.z * 1.4) + .5 * min(t, .6) * min(t, .6) * 4.) + uWind * t;
  float fall = uTC.y - uR - p.y;
  vA = smoothstep(0., .4, t) * (1. - smoothstep(.55, 1., t / life)) * (1. - smoothstep(uBottom * .55, uBottom * .9, fall));
  float riser = step(aSeed.w, uRise * .85);
  if (riser > .5) {
    // the dew going home: a bead lifts off the clay and rises, drawn in toward the drop's underside
    float rr = sqrt(aSeed.y) * uBedR * .75, a2 = aSeed.x * 6.2832;
    vec3 base = vec3(uTC.x + cos(a2) * rr, 0., uTC.z + sin(a2) * rr);
    base.y = uBedY + uDeep * (rr / uBedR) * (rr / uBedR) + .05;
    vec3 top = uTC - vec3(0., uR * .97, 0.);
    float life2 = 9. + aSeed.z * 7., k = fract(uT / life2 + aSeed.w * 7.31);
    float e = k * k * (3. - 2. * k) * .35 + k * .65;
    p = mix(base, top, e) + vec3(sin(uT * .7 + aSeed.x * 40.), 0., cos(uT * .6 + aSeed.y * 40.)) * .25 * (1. - k);
    vA = smoothstep(0., .08, k) * (1. - smoothstep(.9, 1., k)) * .9;
  }
  // the rainbow: how far this drop is seen from the point straight opposite the light
  vec3 vd = normalize(p - cameraPosition);
  float ang = acos(clamp(dot(vd, -uLDir), -1., 1.)) * 57.29578;
  float x1 = (ang - 40.6) / 1.8, x2 = 1. - (ang - 50.3) / 3.3;
  vec3 bow = vec3(0.); float k = 0.;
  vec3 spec;
  if (x1 >= 0. && x1 <= 1.) { float s = 1. - x1; bow = clamp(vec3(1.5 - abs(4. * s - 1.), 1.5 - abs(4. * s - 2.), 1.5 - abs(4. * s - 3.)), 0., 1.); k = 1.; }
  else if (x2 >= 0. && x2 <= 1.) { float s = 1. - x2; bow = clamp(vec3(1.5 - abs(4. * s - 1.), 1.5 - abs(4. * s - 2.), 1.5 - abs(4. * s - 3.)), 0., 1.); k = .45; }
  float dark = (ang > 42.4 && ang < 50.3) ? .5 : 1.; // Alexander's band: darker between the two bows
  float fwd = pow(max(dot(vd, uLDir), 0.), 6.); // looking toward the light: the drops shine
  vCol = mix(vec3(.75, .8, .85) * dark, bow * 1.6, k) + vec3(1.) * fwd * 1.2;
  vec4 mv = viewMatrix * vec4(p, 1.);
  gl_PointSize = clamp((1.6 + k * 1.4) * uPx * 60. / -mv.z, 1., 6. * uPx);
  gl_Position = projectionMatrix * mv;
}`;
const RAIN_FRAG = /* glsl */ `
uniform float uLight;
varying vec3 vCol; varying float vA;
void main(){
  vec2 q = gl_PointCoord - .5;
  float a = vA * (1. - smoothstep(.15, .5, length(q * vec2(2.2, 1.)))) * uLight; // (drawn as a short streak)
  if (a < .01) discard;
  gl_FragColor = vec4(vCol, a * .7);
}`;

/* ---------------------------------------------------------------- the glints */

const GLINT_VERT = /* glsl */ `
attribute float aK;
uniform float uPx;
varying float vK;
void main(){ vK = aK; vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.); gl_PointSize = (3. + 6. * min(aK, 1.)) * uPx; gl_Position = projectionMatrix * mv; }`;
const GLINT_FRAG = /* glsl */ `
uniform vec3 uCol;
varying float vK;
void main(){
  vec2 q = gl_PointCoord - .5; float d = length(q);
  float a = (exp(-d * d * 40.) + max(0., 1. - abs(q.x) * 14.) * max(0., 1. - abs(q.y) * 2.2) * .35 + max(0., 1. - abs(q.y) * 14.) * max(0., 1. - abs(q.x) * 2.2) * .35) * min(vK, 1.);
  if (a < .01) discard;
  gl_FragColor = vec4(uCol * a, 1.);
}`;

/* ----------------------------------------------------------------- building */

function landColours(L) {
  const s = sample(L.x, L.z), c = [0, 0, 0], bed = new THREE.Color(), land = new THREE.Color();
  groundColor(s, L.x, L.z, c); bed.setRGB(c[0], c[1], c[2]);
  let n = 0; land.setRGB(0, 0, 0);
  for (let a = 0; a < 6.283; a += 0.8) {
    const x = L.x + Math.cos(a) * (BED_R + BED_EDGE + 40), z = L.z + Math.sin(a) * (BED_R + BED_EDGE + 40);
    groundColor(sample(x, z), x, z, c); land.r += c[0]; land.g += c[1]; land.b += c[2]; n++;
  }
  land.multiplyScalar(1 / n);
  return { bed, land };
}

function makeDrop(env, L) {
  const cols = landColours(L);
  const U = {
    ...env.skyUniforms,
    uT: { value: 0 }, uS: { value: 1 }, uN: { value: LENS_N }, uNight: { value: 0 }, uHaze: { value: 0 }, uSunK: { value: 1 }, uCheap: { value: touch ? 1 : 0 }, uAnswer: { value: 0 },
    uPC: { value: new THREE.Vector3() }, uTC: { value: new THREE.Vector3(L.x, L.cy, L.z) }, uPR: { value: LENS_R },
    uBedCol: { value: cols.bed.clone() }, uLandCol: { value: cols.land.clone() }, uSunCol: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() }, uWater: { value: new THREE.Color(0x1d5c62) }, uBedY: { value: bedFloor(L.x, L.z, L) },
    uFish: { value: Array.from({ length: FISH }, () => new THREE.Vector4()) }, uFishDir: { value: Array.from({ length: FISH }, () => new THREE.Vector3(1, 0, 0)) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(LENS_R, touch ? 64 : 96, touch ? 40 : 64), mat);
  mesh.name = 'sky-lens';
  mesh.frustumCulled = false; // (moved nearer each frame when it is far: placed by hand)
  mesh.renderOrder = 880; // (before the sky dome: it hides the sky behind it)
  return { mesh, U, cols };
}

/** the ground's grid under a lens, worked out a few rows a frame (each point asks the land its height): step() until
 *  it returns the geometry */
function bedGrid(L) {
  const SIZE = 2 * (BED_R + 70), n = touch ? 72 : 104, pos = new Float32Array(n * n * 3), bed = new Float32Array(n * n);
  let j = 0;
  return () => {
    for (const end = Math.min(n, j + 10); j < end; j++) for (let i = 0; i < n; i++) {
      const x = L.x - SIZE / 2 + (i / (n - 1)) * SIZE, z = L.z - SIZE / 2 + (j / (n - 1)) * SIZE, s = sample(x, z), o = j * n + i;
      pos[o * 3] = x; pos[o * 3 + 1] = s.h + 0.06; pos[o * 3 + 2] = z; bed[o] = s.bed || 0;
    }
    if (j < n) return null;
    const idx = [];
    for (let jj = 0; jj < n - 1; jj++) for (let i = 0; i < n - 1; i++) { const a = jj * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aBed', new THREE.BufferAttribute(bed, 1));
    geo.setIndex(idx);
    return geo;
  };
}

function makeBed(L, geo) {
  const U = {
    uTC: { value: new THREE.Vector3(L.x, L.cy, L.z) }, uLDir: { value: new THREE.Vector3(0, 1, 0) }, uLCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uR: { value: LENS_R }, uF: { value: LENS_F }, uLight: { value: 1 }, uFogNear: { value: 70 }, uFogFar: { value: 190 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: BED_VERT, fragmentShader: BED_FRAG, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky-lens-bed';
  mesh.renderOrder = 2;
  return { mesh, U };
}

function makeGlass(env, L) {
  const pts = glassTrack(L, 500);
  if (pts.length < 2) return null;
  const pos = [], uv = [], k = [], idx = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    if (i) run += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    for (const side of [-1, 1]) {
      const x = p.x - tz * p.w * side, z = p.z + tx * p.w * side;
      pos.push(x, sample(x, z).h + 0.09, z); uv.push(run, side); k.push(p.k);
    }
    if (i) { const o = (i - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1));
  geo.setIndex(idx);
  const U = { ...env.skyUniforms, uFogNear: { value: 70 }, uFogFar: { value: 190 }, uFogCol: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uGlassGlow: { value: 0 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, fog: false }));
  mesh.name = 'sky-lens-glass';
  return { mesh, U, pts };
}

function makeRain(L) {
  const seeds = new Float32Array(RAIN_N * 4), pos = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < RAIN_N * 4; i++) seeds[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const U = {
    uT: { value: 0 }, uR: { value: LENS_R }, uPx: { value: 1 }, uBottom: { value: L.cy - LENS_R - bedFloor(L.x, L.z, L) },
    uTC: { value: new THREE.Vector3(L.x, L.cy, L.z) }, uLDir: { value: new THREE.Vector3(0, 1, 0) }, uWind: { value: new THREE.Vector3(0.4, 0, 0.2) }, uLight: { value: 1 },
    uRise: { value: 0 }, uBedY: { value: bedFloor(L.x, L.z, L) }, uDeep: { value: LENS_DEEP }, uBedR: { value: BED_R },
  };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, fog: false }));
  pts.frustumCulled = false;
  pts.renderOrder = 885;
  pts.name = 'sky-lens-rain';
  return { pts, U };
}

/* -------------------------------------------------------- the footprints */

const PRINTS = 40;
const PRINT_VERT = /* glsl */ `
varying vec3 vW;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const PRINT_FRAG = /* glsl */ `
uniform vec4 uPrint[${PRINTS}]; // x, z, age (s), the way the foot pointed (rad)
uniform float uNight, uFogFar;
varying vec3 vW;
void main(){
  float g = 0.;
  for (int i = 0; i < ${PRINTS}; i++) {
    vec4 p = uPrint[i];
    if (p.z < 0. || p.z > ${PRINT_SECS.toFixed(1)}) continue;
    vec2 d = vW.xz - p.xy;
    float cs = cos(p.w), sn = sin(p.w);
    vec2 q = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs); // (in the foot's own frame: long along it)
    float foot = exp(-(q.x * q.x / .012 + q.y * q.y / .045));
    float flash = exp(-p.z * .9) * 1.4 + exp(-p.z / 3.) * .35; // a bright flash, then a slow fade
    g += foot * flash;
  }
  float fz = 1. - smoothstep(uFogFar * .4, uFogFar, length(vW - cameraPosition));
  float a = min(g, 1.5) * uNight * fz;
  if (a < .005) discard;
  gl_FragColor = vec4(vec3(.12, .6, 1.) * a, 1.);
}`;
function makePrints(bedGeo) {
  const U = { uPrint: { value: Array.from({ length: PRINTS }, () => new THREE.Vector4(0, 0, -1, 0)) }, uNight: { value: 0 }, uFogFar: { value: 190 } };
  const mesh = new THREE.Mesh(bedGeo, new THREE.ShaderMaterial({
    uniforms: U, vertexShader: PRINT_VERT, fragmentShader: PRINT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, fog: false,
  }));
  mesh.name = 'sky-lens-prints'; mesh.renderOrder = 3;
  return { mesh, U, list: [], last: null, side: 1 };
}

/* ------------------------------------------------------------ the stones */

// each stone turns slowly about its own middle and bobs a little (the same in its shadow: the depth material too)
const STONE_VERT_HEAD = 'attribute vec3 aMid; attribute vec2 aSpin; uniform float uT;';
const STONE_VERT_BODY = `
  { float an = uT * aSpin.x + aSpin.y, cs = cos(an), sn = sin(an);
    vec3 q = transformed - aMid;
    transformed = aMid + vec3(q.x * cs - q.z * sn, q.y, q.x * sn + q.z * cs) + vec3(0., sin(uT * .31 + aSpin.y) * .35, 0.); }`;
function stoneMaterial(base, U) {
  base.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + STONE_VERT_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + STONE_VERT_BODY);
  };
  base.customProgramCacheKey = () => 'lens-stone';
  return base;
}
function makeStones(L) {
  const parts = [], clay = new THREE.Color(0.72, 0.65, 0.55), rock = new THREE.Color(0.36, 0.35, 0.32), moss = new THREE.Color(0.3, 0.36, 0.24);
  for (const st of lensStones(L)) {
    const g = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
    const pos = g.attributes.position, col = [], mid = [], spin = [], c = new THREE.Color(), v = new THREE.Vector3();
    const sx = st.x * 0.13, sz = st.z * 0.13; // (each stone's own lumps)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = vnoise(v.x * 1.7 + sx, v.z * 1.7 + v.y * 2.1 + sz) * 0.22 + vnoise(v.x * 4 + sz, v.y * 4 - sx) * 0.07;
      v.multiplyScalar(st.r * (1 + n)); v.y *= 0.78; // (flattened a little, as boulders are)
      pos.setXYZ(i, st.x + v.x, st.y + v.y, st.z + v.z);
      const up = v.y / st.r;
      c.copy(rock).lerp(moss, Math.max(0, up) * 0.6).lerp(clay, Math.max(0, -up - 0.15) * 1.4); // (the lake's mud still on its underside)
      col.push(c.r, c.g, c.b); mid.push(st.x, st.y, st.z); spin.push(st.spin, st.ph);
    }
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
    g.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 2));
    g.computeVertexNormals();
    parts.push(g);
  }
  const geo = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  const U = { uT: { value: 0 } };
  const mesh = new THREE.Mesh(geo, stoneMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), U));
  mesh.customDepthMaterial = stoneMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'sky-lens-stones';
  return { mesh, U };
}

/* ---------------------------------------------------------------- the lot */

export function createLenses(scene, env) {
  const built = new Map(); // lens → { drop, bed, glass, rain }
  const glintPos = new Float32Array(LENSES.length * 3), glintK = new Float32Array(LENSES.length);
  const glintGeo = new THREE.BufferGeometry();
  glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
  glintGeo.setAttribute('aK', new THREE.BufferAttribute(glintK, 1));
  const glintU = { uPx: { value: 1 }, uCol: { value: new THREE.Color() } };
  const glints = new THREE.Points(glintGeo, new THREE.ShaderMaterial({
    uniforms: glintU, vertexShader: GLINT_VERT, fragmentShader: GLINT_FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false,
  }));
  glints.frustumCulled = false; glints.renderOrder = 902; glints.name = 'sky-lens-glints';
  scene.add(glints);
  const lDir = new THREE.Vector3(), tmp = new THREE.Vector3(), toCam = new THREE.Vector3(), sunCol = new THREE.Color();
  let glare = 0, inSpot = 0;

  function drop(L) {
    const b = built.get(L); if (!b) return;
    for (const part of ['drop', 'bed', 'glass', 'stones']) if (b[part]) { scene.remove(b[part].mesh); b[part].mesh.geometry.dispose(); b[part].mesh.material.dispose(); if (b[part].mesh.customDepthMaterial) b[part].mesh.customDepthMaterial.dispose(); }
    if (b.rain) { scene.remove(b.rain.pts); b.rain.pts.geometry.dispose(); b.rain.pts.material.dispose(); }
    if (b.prints) { scene.remove(b.prints.mesh); b.prints.mesh.material.dispose(); }
    built.delete(L);
  }

  return {
    /** call every frame after env.update: the camera as it will be drawn, the player at (px, py, pz) */
    update(dt, now, camera, px, py, pz) {
      const t = now / 1000, sky = env.skyUniforms, light = env.light, fog = scene.fog;
      lDir.copy(sky.uDir.value); // toward the sun (by night the moon), never under the horizon
      const sunUp = env.waterUniforms.uSunCol.value; // the sun's (or moon's) colour as it shines now, cloud and all
      sunCol.copy(sunUp);
      const sunK = Math.min(1, (sunCol.r + sunCol.g + sunCol.b) / 2.4);
      const far = camera.far * 0.94;
      glare = 0; inSpot = 0;
      for (let i = 0; i < LENSES.length; i++) {
        const L = LENSES[i], dx = L.x - camera.position.x, dz = L.z - camera.position.z, dist = Math.hypot(dx, dz, L.cy - camera.position.y);
        // made or let go
        let b = built.get(L);
        if (!b && Math.hypot(L.x - px, L.z - pz) < BUILD_AT) {
          b = { drop: makeDrop(env, L) }; built.set(L, b); scene.add(b.drop.mesh);
        } else if (b && Math.hypot(L.x - px, L.z - pz) > DROP_AT) { drop(L); b = null; }
        const groundNear = Math.hypot(L.x - px, L.z - pz) < GROUND_AT;
        if (b && groundNear && !b.bed) {
          const geo = (b.grid || (b.grid = bedGrid(L)))(); // (a few rows a frame: no hitch)
          if (geo) { b.grid = null; b.bed = makeBed(L, geo); scene.add(b.bed.mesh); }
        }
        if (b && b.bed && !b.rain) {
          b.glass = makeGlass(env, L); if (b.glass) scene.add(b.glass.mesh);
          b.stones = makeStones(L); scene.add(b.stones.mesh);
          b.prints = makePrints(b.bed.mesh.geometry); scene.add(b.prints.mesh);
          b.rain = makeRain(L); scene.add(b.rain.pts);
        } else if (b && !groundNear && b.bed && Math.hypot(L.x - px, L.z - pz) > GROUND_AT + 150) {
          for (const part of ['bed', 'glass', 'stones']) if (b[part]) { scene.remove(b[part].mesh); b[part].mesh.geometry.dispose(); b[part].mesh.material.dispose(); if (b[part].mesh.customDepthMaterial) b[part].mesh.customDepthMaterial.dispose(); b[part] = null; }
          if (b.rain) { scene.remove(b.rain.pts); b.rain.pts.geometry.dispose(); b.rain.pts.material.dispose(); b.rain = null; }
          if (b.prints) { scene.remove(b.prints.mesh); b.prints.mesh.material.dispose(); b.prints = null; } // (its grid was the bed's)
        }
        // haze: the drop hangs high, above most of it, so it is seen far further than the land at its feet
        const lift = Math.max(0, L.cy - camera.position.y);
        const fogFar = (fog ? fog.far : 190) * (1 + Math.min(6, lift / 18));
        const haze = 0.8 * sstep(fogFar * 0.3, fogFar * 4, dist);
        if (b) {
          const D = b.drop, U = D.U, m = D.mesh;
          // drawn nearer and smaller when past the far edge of the view (the same size to the eye)
          const s = dist > far ? far / dist : 1;
          tmp.set(L.x, L.cy, L.z).sub(camera.position).multiplyScalar(s).add(camera.position);
          m.position.copy(tmp); m.scale.setScalar(s);
          U.uPC.value.copy(tmp); U.uS.value = s; U.uPR.value = LENS_R * s; U.uT.value = t;
          U.uNight.value = light.night; U.uHaze.value = haze; U.uSunK.value = sunK;
          U.uSunCol.value.copy(sunCol);
          if (fog) U.uFogCol.value.copy(fog.color);
          // the land it shows, as lit now
          const lit = 0.28 + 0.85 * light.day;
          U.uBedCol.value.copy(D.cols.bed).multiplyScalar(lit); U.uLandCol.value.copy(D.cols.land).multiplyScalar(lit);
          U.uWater.value.setRGB(0.07, 0.24, 0.26).multiplyScalar(0.35 + 0.65 * light.day);
          // the fish: each on its own slow loop round the inside, tilting up and down (lens.js lensFish)
          for (let j = 0; j < FISH; j++) { const f = lensFish(L, j, t); U.uFish.value[j].set(f.x, f.y, f.z, f.len); U.uFishDir.value[j].set(f.dx, f.dy, f.dz); }
          if (b.bed) {
            const B = b.bed.U;
            B.uLDir.value.copy(lDir); B.uLCol.value.copy(sunCol).multiplyScalar(1.15);
            B.uLight.value = sunK * sstep(0.02, 0.12, lDir.y) * (lDir.y > 0 && sky.uMoon.value > 0 ? 0.35 : 1);
            if (fog) { B.uFogNear.value = fog.near; B.uFogFar.value = fog.far; }
          }
          if (b.glass) {
            const G = b.glass.U;
            if (fog) { G.uFogNear.value = fog.near; G.uFogFar.value = fog.far; G.uFogCol.value.copy(fog.color); }
            G.uSunCol.value.copy(sunCol);
          }
          if (b.stones) b.stones.U.uT.value = t;
          if (b.glass) b.glass.U.uGlassGlow.value = glassGlow(env.time) * light.night;
          if (b.prints) { // footsteps on the dry bed light up by night (lens.js): one every stride while you walk on it
            const P = b.prints, gy = sample(px, pz).h, onBed = bedAt(px, pz) > 0.5 && Math.abs(py - gy) < 0.35;
            if (onBed && (!P.last || Math.hypot(px - P.last.x, pz - P.last.z) > 0.62)) {
              const dx = P.last ? px - P.last.x : 0, dz = P.last ? pz - P.last.z : 1, l = Math.hypot(dx, dz) || 1, face = Math.atan2(dx, dz);
              P.side = -P.side;
              P.list.push({ x: px + (dz / l) * 0.13 * P.side, z: pz - (dx / l) * 0.13 * P.side, t0: t, face });
              if (P.list.length > PRINTS) P.list.shift();
              P.last = { x: px, z: pz };
            } else if (!onBed) P.last = null;
            const arr = P.U.uPrint.value;
            for (let j = 0; j < PRINTS; j++) { const f = P.list[j]; if (f) arr[j].set(f.x, f.z, t - f.t0, f.face); else arr[j].set(0, 0, -1, 0); }
            P.U.uNight.value = light.night; if (fog) P.U.uFogFar.value = fog.far;
          }
          if (b.rain) {
            const R = b.rain.U;
            R.uT.value = t; R.uLDir.value.copy(lDir); R.uPx.value = Math.min(devicePixelRatio, 2);
            R.uLight.value = 0.35 + 0.65 * light.day;
            R.uRise.value = dewRise(env.time);
          }
          // you in the burning spot (the sun's, by day)
          if (b.bed && sky.uMoon.value <= 0) {
            const heat = spotHeat(L, px, pz, [lDir.x, lDir.y, lDir.z]) * sunK;
            if (heat > inSpot) inSpot = heat;
          }
        }
        // the glint: the sun's reflection off the drop (a convex mirror shows it from anywhere), and beyond it the
        // drop all ablaze when you stand inside the cone of light it gathers
        toCam.set(camera.position.x - L.x, camera.position.y - L.cy, camera.position.z - L.z).normalize();
        const half = Math.acos(Math.max(-1, Math.min(1, toCam.dot(lDir)))) / 2; // the angle of incidence where it glints
        const fres = 0.02 + 0.98 * Math.pow(1 - Math.cos(half), 5);
        const beam = sstep(Math.cos(0.5), Math.cos(0.35), -toCam.dot(lDir)); // (inside the gathered light: ~26° round the line from the sun)
        const g = (fres * 6 + beam * 3) * sunK * (1 - sky.uCover.value * 0.85) * (1 - haze * 0.6);
        const show = sstep(500, 900, dist) * (1 - sstep(GLINT_TO * 0.7, GLINT_TO, dist));
        glintK[i] = g * show;
        const s2 = dist > far ? far / dist : 1;
        tmp.set(L.x, L.cy, L.z).sub(camera.position).multiplyScalar(s2).add(camera.position);
        tmp.addScaledVector(lDir, LENS_R * s2 * 0.9); // (on the drop's sun side, not at its middle)
        glintPos[i * 3] = tmp.x; glintPos[i * 3 + 1] = tmp.y; glintPos[i * 3 + 2] = tmp.z;
      }
      glintGeo.attributes.position.needsUpdate = true; glintGeo.attributes.aK.needsUpdate = true;
      glintU.uPx.value = Math.min(devicePixelRatio, 2);
      glintU.uCol.value.copy(sunCol).multiplyScalar(1.2);
      glare = inSpot;
    },
    /** 0..1: how brightly lens L answers a call now (other/gate.js) */
    flash(L, k) { const b = built.get(L); if (b) b.drop.U.uAnswer.value = k; },
    /** 0..1: standing in a lens' burning spot (main.js dazzles the picture) */
    get glare() { return glare; },
    /** testing aid: which lenses are made, and how */
    get built() { return [...built.entries()].map(([L, b]) => ({ id: L.id, ground: !!b.bed, glass: b.glass ? b.glass.pts.length : 0 })); },
    /** the lens nearest (x, z) and the spot it throws now (for the tests and ?lens) */
    spotNow(x, z) { const L = lensOf(x, z); return { L, spot: lensSpot(L, [lDir.x, lDir.y, lDir.z]) }; },
  };
}

/** the shaders' sources (tools/lens-test.mjs compiles them) */
export const STONE_PATCH = { head: STONE_VERT_HEAD, body: STONE_VERT_BODY };
export const LENS_SHADERS = {
  prints: [PRINT_VERT, PRINT_FRAG],
  drop: [DROP_VERT, DROP_FRAG], bed: [BED_VERT, BED_FRAG], glass: [GLASS_VERT, GLASS_FRAG], rain: [RAIN_VERT, RAIN_FRAG], glint: [GLINT_VERT, GLINT_FRAG],
};
