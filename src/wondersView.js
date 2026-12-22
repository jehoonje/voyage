// Drawing the wonders (wonders.js shapes them into the land):
//
//   · the salt flat: a sheet laid over its white crust, drawing the crust's polygon ridges, the damp grey where
//     water has stood, and the water itself as a mirror of the whole sky — the same sky the dome draws (sky.js
//     SKY_COLOR), so the clouds, the sunrise, the stars and the Milky Way lie in it exactly as they are overhead.
//     It keeps its own weather: a shower before dark, then clear all night and through the sunrise;
//   · the great falls: the river on the tableland (rapids running down to it, a wide pool above the rim), the
//     falling curtain round the horseshoe, the white water boiling at its foot and drifting off downstream to the
//     sea, and a cloud of spray.
//
// Nothing is made until you come near (within ~1 km), and once made it is a handful of meshes, each one draw call.
import * as THREE from 'three';
import { SKY_COLOR } from './sky.js';
import { sample, biome, groundColor } from './world.js';
import { CHUNK, CHUNK_RADIUS } from './reach.js';
import { sstep, vnoise } from './noise.js';
import {
  saltOf, saltAt, saltNear, saltFlood, saltWeather, fallsUpward,
  fallsOf, useFalls, fallsWorld, fallsFrame, rimSlope, rimEdge, cliffW, lipS, fallsWater, fallsNear, fallsFlow, fallsSpeed, poolSpeed, poolTurn, poolOut, LIP_V, DRAW, DRAW_R,
} from './wonders.js';
import { SKIN, SKIN_HALF, rimOut } from './fallsCliff.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const BUILD_AT = 1150, DROP_AT = 1500; // m: made when you come this near, let go again past the second

/* ------------------------------------------------------------------ salt flat */

const SALT_VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute float aSalt, aFlat;
varying vec3 vW; varying float vSalt, vFlat;
void main(){
  vec3 objectNormal = vec3(0., 1., 0.), transformedNormal = normalMatrix * objectNormal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.);
  vW = worldPosition.xyz; vSalt = aSalt; vFlat = aFlat;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <shadowmap_vertex>
}`;
const SALT_FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
// the sun's (or by night the moon's) shadows, as they fall on the ground now: the two sun lights that take turns
// (sky.js) weighed by how strong each is, so a resting one's old map leaves no mark
float sunShade(){
  float s = 0., w = 0.;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow ls; float wi; // (declared once: three unrolls the loop into one block)
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) {
    ls = directionalLightShadows[ i ];
    wi = dot(directionalLights[ i ].color, vec3(.3, .59, .11));
    s += getShadow(directionalShadowMap[ i ], ls.shadowMapSize, ls.shadowIntensity, ls.shadowBias, ls.shadowRadius, vDirectionalShadowCoord[ i ]) * wi;
    w += wi;
  }
  #pragma unroll_loop_end
  #endif
  return w > 1e-4 ? s / w : 1.;
}
uniform float uFlood, uRain, uT, uNear, uFar, uMirrorOn;
uniform vec3 uAmb, uSunC, uLDir, uFog;
uniform sampler2D uMirror; uniform mat4 uMirrorMat; // the walkers standing in the water, seen upside down in it
varying vec3 vW; varying float vSalt, vFlat;
${SKY_COLOR}
float r21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// the crust's polygons: how near a cell's edge (small on a ridge), and the cell's own shade
vec2 crust(vec2 p){
  vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.; vec2 id = i;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = vec2(h21(i + g), h21(i + g + 17.3)) * .76 + .12, r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
  }
  return vec2(sqrt(d2) - sqrt(d1), h21(id + 5.1));
}
void main(){
  vec2 p = vW.xz;
  float dist = length(cameraPosition - vW);
  float det = 1. - smoothstep(18., 85., dist); // fine detail only near (it would only shimmer far off)
  vec2 cr = crust(p * .6);
  float ridge = (1. - smoothstep(.02, .085, cr.x)) * det;
  float crack = (1. - smoothstep(.02, .07, crust(p * 1.9 + 7.).x)) * det;
  // the light on it: the sky's, and the sun's or moon's where nothing stands in its way
  float shade = sunShade();
  vec3 lit = uAmb * 1.1 + uSunC * max(uLDir.y, 0.) * 1.3 * shade;
  float sunK = mix(clamp(dot(uSunC, vec3(.3, .59, .11)) * 2.6, 0., .75), .8, 1. - uDay) * smoothstep(0., .04, uLDir.y); // how much a shadow shows: long and clear under a low sun; by night the moon's shadow blots out the stars in the water
  // where the water is (it stands in the hollows first and lingers there, the ridges dry first)
  float lvl = uFlood * 1.3 - .2;
  float m = lvl - fbm4(p * .016) * .62 - vn(p * .12) * .1 - ridge * .05;
  float water = smoothstep(0., .035, m) * vFlat * step(.002, uFlood);
  float damp = smoothstep(-.14, 0., m) * vFlat * smoothstep(0., .08, uFlood + .02);
  // the dry crust: bright ridges on the white ground (the terrain draws the white itself), damp grey patches
  // the ridges stand up a little: bright on top, a soft grey shade along their foot
  float foot = (1. - smoothstep(.09, .26, cr.x)) * (1. - ridge) * det;
  vec3 col = mix(vec3(.74, .76, .8) * lit, vec3(1.) * lit * 1.5, ridge / (ridge + foot * .5 + 1e-3));
  float a = max(ridge * .5, foot * .22) * (1. - damp * .6) + crack * .08;
  col = mix(col, vec3(.62, .64, .67) * lit * (.9 + cr.y * .1), damp * (1. - water));
  a = max(a, damp * .5);
  if (water > .001) {
    vec3 v = normalize(cameraPosition - vW);
    // the water is nearly still: a faint stir, and rings where the rain is falling
    vec2 g = vec2(sin(p.x * .7 + uT * .5) * .3 + sin(p.y * 1.3 - uT * .7) * .2 + sin((p.x + p.y) * 3.1 + uT * 1.3) * .08,
                  cos(p.y * .9 + uT * .4) * .3 + cos((p.x - p.y) * 1.7 + uT * .9) * .2) * .12;
    if (uRain > .01) {
      vec2 q = p * 1.3, ci = floor(q), f = fract(q) - .5;
      float ph = fract(uT * .9 + r21(ci));
      vec2 o = vec2(r21(ci + 3.1), r21(ci + 7.7)) - .5;
      float r = length(f - o * .5);
      float ring = sin((r - ph * .6) * 45.) * (1. - ph) * (1. - smoothstep(.0, .45, abs(r - ph * .6) * 3.));
      g += normalize(f - o * .5 + 1e-4) * ring * uRain * 2.2;
    }
    vec3 n = normalize(vec3(g.x * .06, 1., g.y * .06));
    vec3 r = reflect(-v, n);
    r.y = abs(r.y) + .003;
    vec3 sky = skyColor(normalize(r));
    float fres = .62 + .38 * pow(1. - max(dot(n, v), 0.), 2.);
    if (uMirrorOn > .5) { // you (and what you carry), reflected
      vec4 tc = uMirrorMat * vec4(vW, 1.);
      vec4 me = texture2D(uMirror, tc.xy / tc.w + n.xz * .04);
      sky = mix(sky, me.rgb * .92, me.a);
    }
    vec3 wcol = mix(vec3(.55, .58, .62) * lit * .45, sky, fres);
    wcol *= 1. - (1. - shade) * sunK * .75; // a shadow lies on the water too, darker toward the sun's side
    col = mix(col, wcol, water);
    a = mix(a, .97, water);
  }
  // the haze: the crust fades into it, the mirror (it shows the sky) hardly at all
  float ff = smoothstep(uNear, uFar, dist) * (1. - water * .85);
  col = mix(col, uFog, ff);
  gl_FragColor = vec4(col, a * smoothstep(.05, .45, vSalt));
}`;

function makeSalt(env, SALT) { // (SALT: the flat to draw, wonders.js SALTS)
  const R = SALT.r + 70, STEP = 7, n = Math.ceil((R * 2) / STEP) + 1;
  const pos = [], aSalt = [], aFlat = [], idx = [];
  const at = new Int32Array(n * n).fill(-1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = SALT.x - R + i * STEP, z = SALT.z - R + j * STEP;
    const k = saltAt(x, z);
    if (k <= 0) continue;
    at[j * n + i] = pos.length / 3;
    pos.push(x, sample(x, z).h + 0.035, z);
    aSalt.push(k); aFlat.push(sstep(0.92, 1, k));
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = at[j * n + i], b = at[j * n + i + 1], c = at[(j + 1) * n + i], d = at[(j + 1) * n + i + 1];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aSalt', new THREE.Float32BufferAttribute(aSalt, 1));
  geo.setAttribute('aFlat', new THREE.Float32BufferAttribute(aFlat, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const U = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    ...env.skyUniforms,
    uFlood: { value: 0 }, uRain: { value: 0 }, uT: { value: 0 }, uNear: { value: 60 }, uFar: { value: 190 },
    uMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
    uAmb: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uLDir: { value: new THREE.Vector3(0, 1, 0) }, uFog: { value: new THREE.Color() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: SALT_VERT, fragmentShader: SALT_FRAG, transparent: true, depthWrite: false, lights: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1; // over the ground, under everything else that is see-through
  mesh.receiveShadow = true; // (the sun's and the moon's shadows: sunShade)
  mesh.name = 'salt-flat';
  return { mesh, U, S: SALT };
}

/* ---------------------------------------------------------------- great falls */

const LIT = /* glsl */ `uniform vec3 uLit; uniform float uT; uniform vec3 uFog; uniform float uNear, uFar;`;
const FOGGED = /* glsl */ `col = mix(col, uFog, smoothstep(uNear, uFar, length(cameraPosition - vW)));`;

/* How the falls' water is drawn. Everything moves at the pace and the way that wonders.js says the water goes there
   (fallsFlow, fallsSpeed, poolSpeed: the same that carries a swimmer), handed to the vertices as a flow map:

     · the river and the wide pool up top (one grid): the ripples and the foam are carried along the flow map, faded
       over from one stretch of it to the next before they are drawn out of shape (the way of three.js's Water2 and
       Valve's flow maps), and lie along the way the water runs (the picture turned to the nearest of sixteen bearings,
       two of them blended, so it is never sheared as it turns);
     · the last few metres to the lip, the falling water, and the white water in the pool: there the water runs one way
       only, so each point is given the time (s) the water takes to get there. A pattern laid over that time and moved
       on by the clock goes exactly as the water does: drawn out as it hurries to the lip, longer and longer as it
       falls, bunching up again as it slows in the pool.

   One picture (water.jpg) holds both the ripples' slopes and the foam, so each look at it gives both: six looks a
   pixel for the river, four for the falls, five for the pool; no noise worked out in the shader. */
const WATER_LOOK = /* glsl */ `
uniform vec3 uTop, uHorizon, uDir; uniform float uDay; uniform sampler2D uWater; // R G: the ripples' slopes, B: foam
/** clear running water, seen with the slope n: what it shows of the sky, and its own green further down */
vec3 waterCol(vec3 n, vec3 v, float deep, out float fres){
  vec3 r = reflect(-v, n);
  fres = .03 + .97 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
  vec3 sky = mix(uHorizon, uTop, pow(smoothstep(0., .6, max(r.y, 0.)), .7));
  vec3 body = mix(vec3(.012, .035, .06), mix(vec3(.2, .47, .42), vec3(.06, .3, .3), deep), uDay);
  return mix(body, sky, fres) + uLit * pow(max(dot(r, uDir), 0.), 180.) * .55;
}`;

// the river up on the tableland and the wide pool above the rim: running water, white where it hurries
const RIVER_VERT = /* glsl */ `
attribute float aDepth, aRush, aBack; attribute vec2 aFlow, aAt;
varying vec3 vW; varying vec2 vP, vFlow; varying float vDepth, vRush, vBack;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vP = aAt; vFlow = aFlow; vDepth = aDepth; vRush = aRush; vBack = aBack; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const RIVER_FRAG = /* glsl */ `
${LIT}
${WATER_LOOK}
varying vec3 vW; varying vec2 vP, vFlow; varying float vDepth, vRush, vBack;
const float SPAN = 2.6; // s: how long a stretch of the pattern is carried before it is faded over to a fresh one
/** the picture lying along the bearing d, carried by run (m): slopes in the world, foam */
vec3 along(vec2 d, float run, vec2 off){
  vec2 q = vec2(dot(vP, d) - run, dot(vP, vec2(-d.y, d.x)));
  vec3 c = texture2D(uWater, q * vec2(.085, .19) + off).rgb;
  c.rg -= .5;
  return vec3(d * c.r + vec2(-d.y, d.x) * c.g, c.b);
}
void main(){
  if (vBack < 1.) discard; // the strip along the lip has taken over from it by here (CURTAIN: it comes in over it from 9 m back)
  float sp = length(vFlow) + 1e-4;
  float a = atan(vFlow.y, vFlow.x) * 2.5464791, k = floor(a), w = smoothstep(.3, .7, a - k); // sixteen bearings
  vec2 d0 = vec2(cos(k * .3926991), sin(k * .3926991)), d1 = vec2(cos((k + 1.) * .3926991), sin((k + 1.) * .3926991));
  // two stretches of the pattern, half a span apart, each unseen as it starts afresh (and not all of the river at once)
  float t0 = uT / SPAN + dot(vP, vec2(.013, .017)), p0 = fract(t0), p1 = fract(t0 + .5), x = abs(1. - 2. * p0);
  float r0 = (p0 - .5) * SPAN * sp, r1 = (p1 - .5) * SPAN * sp;
  vec2 o0 = vec2(floor(t0) * .37, floor(t0) * .23), o1 = vec2(floor(t0 + .5) * .37 + .5, floor(t0 + .5) * .23 + .31);
  vec3 big = mix(mix(along(d0, r0, o0), along(d1, r0, o0), w), mix(along(d0, r1, o1), along(d1, r1, o1), w), x);
  vec3 f0 = texture2D(uWater, (vP - vFlow * (p0 - .5) * SPAN * 1.15) * .31 + o0).rgb, f1 = texture2D(uWater, (vP - vFlow * (p1 - .5) * SPAN * 1.15) * .31 + o1).rgb;
  vec3 fine = mix(f0, f1, x);
  float glass = smoothstep(4., 17., vBack); // smoothing out as it draws down to the lip
  float far = 1. - smoothstep(40., 260., length(cameraPosition - vW)) * .7; // (far off, the slopes average out)
  vec2 g = (big.xy * 2.6 + (fine.rg - .5) * 1.7) * (.8 + vRush * 1.1) * mix(.35, 1., glass) * far;
  vec3 v = normalize(cameraPosition - vW);
  float fres;
  vec3 col = waterCol(normalize(vec3(g.x, 1., g.y)), v, clamp(smoothstep(0., 1., vDepth) * 1.05 - (big.z - .12) * 1.5, 0., 1.), fres); // (paler where the water is turned up and full of air: the current's own lines)
  // white water: laces of foam where it hurries down the rapids, and a little along the banks
  float lace = big.z * .9 + fine.b * .45;
  float edge = (1. - smoothstep(.02, .3, vDepth)) * .55;
  float foam = smoothstep(.62 - vRush * .5 - edge * .35, 1.12 - vRush * .45 - edge * .3, lace) * mix(.3, 1., glass);
  col = mix(col, vec3(.93, .97, 1.) * uLit * (.82 + lace * .18), clamp(foam, 0., .92));
  ${FOGGED}
  // (no fading by depth toward the shore: that drew the grid's triangles as teeth along the bank; the bank itself
  // cuts the water off where it rises out of it, and the water only thins a little over the shallowest)
  gl_FragColor = vec4(col, clamp(mix(.6, .9, smoothstep(0., .6, vDepth)) + fres * .25 + foam * .4, 0., 1.));
}`;

// The lip and the falling water, one sheet: smooth and glassy as it draws down and bends over, green where it is
// thick, tearing into ropes and veils of white as it drops. aTau: s from the lip (before it: negative).
const CURTAIN_VERT = /* glsl */ `
attribute vec4 aFall; attribute vec2 aSheet; // aFall: m along the lip, s from the lip, 0..1 down the drop, m back from the lip; aSheet: how thick the water runs here, 1 at the horseshoe's middle … 0 at its ends
varying vec3 vW, vN; varying vec4 vFall; varying vec2 vSheet;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vN = normal; vFall = aFall; vSheet = aSheet; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const CURTAIN_FRAG = /* glsl */ `
${LIT}
${WATER_LOOK}
varying vec3 vW, vN; varying vec4 vFall; varying vec2 vSheet;
void main(){
  float x = vFall.x, tau = vFall.y, y = vFall.z, q = tau - uT;
  vec3 c1 = texture2D(uWater, vec2(x * .066, q * .17)).rgb, c2 = texture2D(uWater, vec2(x * .17 + .37, q * .36 + .2)).rgb;
  vec3 c3 = texture2D(uWater, vec2(x * .45 + .11, q * .74)).rgb;
  float thick = vSheet.x; // (ropes and thin places keep to their part of the lip)
  float rope = c1.b * .5 + c2.b * .42 + c3.b * .3; // falling water's own streaks, drawn out as it speeds up
  vec3 v = normalize(cameraPosition - vW);
  vec3 n = normalize(vN); if (dot(n, v) < 0.) n = -n;
  float bend = smoothstep(0., .5, tau);
  float early = smoothstep(2., 9., vFall.w);
  n = normalize(n + vec3((c1.g + c2.g - 1.) * .5, 0., (c1.g - c2.g) * .5) * (.35 + early * 1.4 + bend * .3));
  float fres;
  vec3 glass = waterCol(n, v, clamp(1. - (c1.b - .12) * mix(.6, 1.4, early), 0., 1.), fres);
  glass = mix(glass, mix(vec3(.02, .05, .07), vec3(.2, .5, .44), uDay) * (.65 + rope * .5), bend * .55); // the light coming through it as it stands up
  // torn white: first the thin places, all of it further down
  float torn = smoothstep(.1, 1.2, tau + (rope - .4) * 1.2 - (thick - .5) * .8);
  float white = clamp(torn * (.4 + rope * .8 + thick * .3), 0., 1.);
  vec3 foamy = vec3(.93, .97, 1.) * uLit * (.52 + rope * .5 + thick * .14);
  vec3 col = mix(glass, foamy, white);
  float beaten = smoothstep(.8, .97, y); // where it goes in: all white
  col = mix(col, vec3(.93, .97, 1.) * uLit * (.8 + rope * .22), beaten * .85);
  ${FOGGED}
  float a = mix(.93, clamp(.2 + rope * .75 + thick * .55, 0., 1.), smoothstep(.35, 1.3, tau)); // (the wet rock through the thin places)
  a = max(a, beaten * .96);
  a *= smoothstep(9., 5.5, vFall.w) * smoothstep(0., .22, vSheet.y + (rope - .5) * .13 * bend); // out of the river's sheet; ragged at the horseshoe's ends
  if (a < (tau < 0. ? .02 : .16)) discard; // (it keeps the depth: nothing of it where it can hardly be seen)
  gl_FragColor = vec4(col, a);
}`;

// The pool at its foot: white water boiling up under the falls and streaming away, laces of foam breaking up as it
// slows; and standing over the foot a low bank of beaten spray, that hides where the falling water goes in.
const FOAM_VERT = /* glsl */ `
attribute vec4 aRun; attribute float aBank; // aRun: m along the foot, s from the foot, 0..1 downstream, 0..1 in from either side; aBank: 0..1 up the spray bank (−1: the pool)
uniform float uT;
varying vec3 vW; varying vec4 vRun; varying float vBank;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  if (aBank > 0.) wp.y += aBank * (sin(uT * 1.7 + aRun.x * .21) + sin(uT * 2.9 - aRun.x * .13)) * .55; // heaving
  vW = wp.xyz; vRun = aRun; vBank = aBank;
  // (drawn a hair nearer the eye than it lies: 20 km out a float holds a place to ~2 mm, and the world's water, a
  // hand's breadth under this and bobbing, came up through it in patches)
  vec4 mv = viewMatrix * wp; if (aBank < 0.) mv.xyz *= .997;
  gl_Position = projectionMatrix * mv;
}`;
const FOAM_FRAG = /* glsl */ `
${LIT}
uniform sampler2D uWater; uniform float uDay;
varying vec3 vW; varying vec4 vRun; varying float vBank;
void main(){
  float x = vRun.x, side = smoothstep(0., vBank < 0. ? .4 : .22, vRun.w); // (thinning out past the horseshoe's ends)
  if (vBank >= 0.) { // the spray bank: thick at the water, torn and thin at its top
    float b = texture2D(uWater, vec2(x * .045, vBank * .22 - uT * .16)).b * .6 + texture2D(uWater, vec2(x * .11 + .3, vBank * .5 - uT * .33)).b * .6;
    float a = smoothstep(vBank * .9 - .25, vBank * .9 + .35, b + .1) * (1. - vBank) * (1. - vBank * .4) * side;
    vec3 col = vec3(.93, .97, 1.) * uLit * (.86 + b * .14);
    ${FOGGED}
    gl_FragColor = vec4(col, a * .9);
    return;
  }
  float q = vRun.y - uT, d = vRun.z;
  vec3 c1 = texture2D(uWater, vec2(x * .06, q * .13)).rgb, c2 = texture2D(uWater, vec2(x * .15 + .4, q * .31)).rgb;
  // boiling: two pictures of the foam sliding through each other, seen where they agree
  float boil = texture2D(uWater, vW.xz * .13 + vec2(uT * .21, uT * .13)).b * texture2D(uWater, vW.xz * .17 - vec2(uT * .17, uT * .24)).b * 3.2;
  float near = 1. - smoothstep(.03, .34, d);
  float lace = c1.b * .65 + c2.b * .5 + (c2.g + c1.g - 1.) * .42; // (its fine grain: the ripples' slopes, in the same looks)
  float thin = smoothstep(.06, 1., d);
  float foam = smoothstep(mix(.02, .66, thin), mix(.5, 1.2, thin), lace + boil * near * .8) * (1. - smoothstep(.55, 1., d) * .85);
  foam = max(foam, near * near * (.7 + boil * .3)) * side;
  // the pool under the falls is churned water full of air: milky green-blue, not glass-clear (you don't see down to its
  // rock), clearing as it runs off; no edge anywhere, it thins out to all sides
  float churn = (1. - smoothstep(.1, .85, d)) * side;
  vec3 turbid = mix(vec3(.03, .07, .1), vec3(.2, .47, .48), uDay) * (.8 + lace * .3);
  vec3 col = mix(turbid, vec3(.93, .97, 1.) * uLit * (.8 + lace * .2), clamp(foam, 0., 1.));
  ${FOGGED}
  gl_FragColor = vec4(col, clamp(max(churn * .8, foam * .92), 0., 1.));
}`;

// spray: thrown up off the foot and fallen back (one in three, small and quick), and the cloud of it rising and drifting
// off downstream, thinning as it goes
const MIST_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uT, uPx, uHW, uHS, uNear, uFar; uniform vec3 uC; uniform vec2 uD;
varying float vA, vFog, vThrown;
void main(){
  vThrown = step(aSeed.w, .34);
  float ph = fract(uT * mix(.045 + aSeed.w * .035, .42 + aSeed.y * .3, vThrown) + aSeed.z);
  float t = (aSeed.x * 2. - 1.) * uHW, s = -uHS * (1. - t * t / (uHW * uHW)) + 2.5; // along the foot of the horseshoe
  float up = mix(1.5 + ph * 25. * (.35 + aSeed.y), (3. + aSeed.y * 5.) * 4. * ph * (1. - ph), vThrown);
  s += mix(1. + ph * (16. + aSeed.y * 26.), ph * (2. + aSeed.y * 5.), vThrown);
  t *= 1. - ph * .18 * (1. - vThrown);
  vec3 p = uC + vec3(uD.x * s - uD.y * t, up, uD.y * s + uD.x * t);
  vA = sin(ph * 3.1416) * mix(.5 + aSeed.y * .35, .9, vThrown) * mix(1. - ph * .5, 1., vThrown);
  vec4 mv = viewMatrix * vec4(p, 1.);
  vFog = smoothstep(uNear, uFar, -mv.z);
  vA *= smoothstep(2., 14., -mv.z); // (never a puff filling the whole view)
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(mix(10. + ph * 20., 2.6 + ph * 3.6, vThrown) * uPx * 360. / max(1., -mv.z), 300. * uPx);
}`;
const MIST_FRAG = /* glsl */ `
uniform vec3 uLit, uFog; uniform sampler2D uSpray; varying float vA, vFog, vThrown;
void main(){
  vec2 c = gl_PointCoord; float d = length(c - .5); if (d > .5 || vA < .01) discard;
  float wisp = texture2D(uSpray, vec2(c.x, 1. - c.y)).r; // spray rising in streaks, thinning upward
  float a = mix(.33 * (.55 + wisp * .6), .5 * (.3 + wisp), vThrown) * (1. - smoothstep(.08, .5, d));
  gl_FragColor = vec4(mix(uLit, uFog, vFog), vA * a * (1. - vFog * .7));
}`;

// the cliff's face: wet rock, moss along its ledges and thick near the spray at its foot, dark streaks where water runs
const CLIFF_VERT = /* glsl */ `
attribute float aAlong, aEdge, aWet;
varying vec3 vW, vN; varying float vAlong, vEdge, vWet;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vN = normal; vAlong = aAlong; vEdge = aEdge; vWet = aWet; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const CLIFF_FRAG = /* glsl */ `
${LIT}
uniform sampler2D uRock, uMoss, uSpray; uniform vec3 uAmb, uSunC, uLDir;
varying vec3 vW, vN; varying float vAlong, vEdge, vWet;
void main(){
  vec2 uv = vec2(vAlong, vW.y) * .2;
  vec3 rock = texture2D(uRock, uv).rgb * vec3(.95, .97, 1.);
  vec3 moss = texture2D(uMoss, uv * 1.4 + .37).rgb;
  float ledge = smoothstep(.62, .82, sin(vW.y * 1.15 + sin(vAlong * .09) * 1.6) * .5 + .5);
  float mk = clamp((1. - smoothstep(.5, 9., vW.y)) * .75 + ledge * .45, 0., 1.) * (.55 + vWet * .45);
  vec3 col = mix(rock, moss, mk * .8);
  float streak = texture2D(uSpray, vec2(vAlong * .06, vW.y * .028)).g;
  col *= 1. - streak * (.2 + vWet * .25) - vWet * .1; // wet: darker, running streaks
  col *= 1.25;
  vec3 nn = normalize(vN); if (!gl_FrontFacing) nn = -nn;
  float l = max(dot(nn, uLDir), 0.);
  col *= uAmb * 2.5 + uSunC * l * 1.45 + .07; // (a cliff face is lit by the bright sky and the water's glare too)
  col += uSunC * pow(l, 18.) * vWet * .15; // a wet sheen
  ${FOGGED}
  gl_FragColor = vec4(col, vEdge);
}`;

function fallsUniforms(env) {
  const S = env.skyUniforms;
  return {
    uLit: { value: new THREE.Color(1, 1, 1) }, uT: { value: 0 }, uFog: { value: new THREE.Color() }, uNear: { value: 60 }, uFar: { value: 190 },
    uTop: S.uTop, uHorizon: S.uHorizon, uDir: S.uDir, uDay: S.uDay,
    uWater: { value: fallsTex('water.jpg', false) }, uSpray: { value: fallsTex('spray.jpg', false, false) },
    uRock: { value: fallsTex('wetrock.jpg', true) }, uMoss: { value: fallsTex('mossrock.jpg', true) },
    uAmb: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uLDir: { value: new THREE.Vector3(0, 1, 0) },
  };
}
/* the falls' photographed detail (ambientCG, CC0; tools note in LICENSES.md): ripples and foam (water.jpg: the
   ripple normal in R G, foam in B), wet rock and moss for the cliff, spray shapes (spray.jpg: mist R, wet streaks G) */
const texCache = new Map();
function fallsTex(name, color, repeat = true) {
  if (texCache.has(name)) return texCache.get(name);
  const t = new THREE.TextureLoader().load('assets/textures/falls/' + name);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(name, t);
  return t;
}

function makeFalls(env, G) {
  const U = fallsUniforms(env), group = new THREE.Group();
  group.name = 'great-falls';
  const F = useFalls(G), top = F.lift + 0.4, RIVER = G.river; // (fallsWorld goes by these falls; the rest by the nearest: these)
  /** one sheet of water: its attributes, triangles and shaders → one mesh, one draw call */
  function sheet(name, attrs, idx, vertexShader, fragmentShader, order, more = {}, normals = false) {
    const geo = new THREE.BufferGeometry();
    for (const k in attrs) geo.setAttribute(k, new THREE.Float32BufferAttribute(attrs[k][0], attrs[k][1]));
    geo.setIndex(idx);
    if (normals) geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, depthWrite: false, ...more }));
    m.name = name; m.renderOrder = order;
    group.add(m);
    return m;
  }

  // the river and the pool up top: a grid in the falls' frame, kept only where there is water
  {
    // (the river's whole raised course too, from its mouth on the bay)
    let s0 = -(F.pl + F.upf), t0 = -(F.tn + F.sn), t1 = F.ts + F.ss;
    for (const [rx, rz] of RIVER) { const [rs, rt] = fallsFrame(rx, rz); s0 = Math.min(s0, rs - 90); t0 = Math.min(t0, rt - 90); t1 = Math.max(t1, rt + 90); }
    const STEP = 3.5, s1 = STEP * 2; // (a little past the rim: the edge itself is cut per pixel, see aBack)
    const ni = Math.ceil((s1 - s0) / STEP) + 1, nj = Math.ceil((t1 - t0) / STEP) + 1;
    const pos = [], dep = [], rush = [], flo = [], loc = [], back = [], idx = [], at = new Int32Array(ni * nj).fill(-1), wet = new Uint8Array(ni * nj);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const s = s0 + i * STEP, t = t0 + j * STEP;
      // how far back from where the water must stop (the lip, where the falling sheet takes over; a dry cliff's edge): it is
      // cut off there pixel by pixel (no grid steps), and holds its level up to the cut
      const over = Math.abs(t) < F.hw + 4, lip = over ? lipS(t) : rimEdge(t) - cliffW(t), past = s - lip;
      if (past > STEP * 1.5) continue;
      const [cx, cz] = past > 0 ? fallsWorld(lip - 0.05, t) : [0, 0];
      const [x, z] = fallsWorld(s, t), wl = fallsWater(...(past > 0 ? [cx, cz] : [x, z]));
      if (wl < 0.25) continue;
      const g = sample(x, z).h, d = wl - g; // (where the bank stands above it the ground hides it: the shore is where they meet)
      const [fx, fz] = fallsFlow(x, z), v = fallsSpeed(x, z), quick = Math.max(0, v - 0.5);
      at[j * ni + i] = pos.length / 3;
      wet[j * ni + i] = d > -0.8 ? 1 : 0; // (the sheet runs on a little under the banks: they hide it, no gap shows)
      pos.push(x, wl + 0.02, z); dep.push(d); flo.push(fx * v, fz * v); loc.push(x - F.x, z - F.z);
      // white where it runs down over its bed (the rapids), not where it only draws to the lip, smooth
      const toLip = lipS(Math.max(-F.hw, Math.min(F.hw, t))) - s;
      rush.push(Math.min(1, (quick / 1.7) * (1 - 0.85 * (1 - sstep(8, 40, toLip + Math.max(0, Math.abs(t) - F.hw))))));
      back.push(over ? -past : 1 - past + 0.001); // (by the dry cliffs either side it runs right up to its edge)
    }
    for (let j = 0; j < nj - 1; j++) for (let i = 0; i < ni - 1; i++) {
      const a = at[j * ni + i], b = at[j * ni + i + 1], c = at[(j + 1) * ni + i], d = at[(j + 1) * ni + i + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (!(wet[j * ni + i] | wet[j * ni + i + 1] | wet[(j + 1) * ni + i] | wet[(j + 1) * ni + i + 1])) continue;
      idx.push(a, c, b, b, c, d); // (facing up: the grid's s and t turn the other way from x and z)
    }
    sheet('falls-river', { position: [pos, 3], aDepth: [dep, 1], aRush: [rush, 1], aFlow: [flo, 2], aAt: [loc, 2], aBack: [back, 1] }, idx, RIVER_VERT, RIVER_FRAG, 2);
  }

  // the lip and the falling water: one sheet from ~9 m up the river, over the lip and down to the pool, set out by the
  // time the water takes: evenly spaced moments, so it is fine where it bends over and long where it falls fast
  const COLS = 72, UP = [9, 7, 5, 3.4, 2, 0.9], G9 = 9.8, V0 = 2.4;
  const topAt = (b) => top - DRAW * (1 - Math.min(1, b / DRAW_R)) ** 2 + 0.03; // (the surface b m back from the lip: fallsWater, without the rock's own fall under it)
  const along = (t) => { // the lip at t, and the way out from it (square to the rim, in the falls' frame)
    const k = rimSlope(t), l = Math.hypot(1, k);
    return [lipS(t), t, 1 / l, -k / l];
  };
  // where each column stands along the lip (m)
  const lens = [0];
  for (let c = 1; c <= COLS; c++) {
    const t = -F.hw + (2 * F.hw * c) / COLS, tp = -F.hw + (2 * F.hw * (c - 1)) / COLS;
    lens.push(lens[c - 1] + Math.hypot(lipS(t) - lipS(tp), t - tp));
  }
  const drop = top - DRAW, fallT = Math.sqrt((2 * drop) / G9);
  {
    const FALL = 18, R = UP.length + FALL + 1, pos = [], fall = [], thin = [], idx = [];
    for (let c = 0; c <= COLS; c++) {
      const t = -F.hw + (2 * F.hw * c) / COLS, [s, tt, os, ot] = along(t), y0 = topAt(0);
      const thick = Math.max(0, Math.min(1, 0.55 + vnoise(t * 0.16 + 5, 2.3) * 0.55 + vnoise(t * 0.47 - 3, 7.1) * 0.35)), end = Math.min(1, (1 - Math.abs(t) / F.hw) * 6);
      let tau = 0;
      const ups = UP.map((b, i) => { tau = 0; let d = b; while (d > 0) { const h = Math.min(0.5, d); tau -= h / Math.max(0.8, LIP_V * (1 - (d / 26) * 0.75)); d -= h; } return [b, tau]; });
      for (const [b, tu] of ups) { // up on the river, square back from the lip
        const [x, z] = fallsWorld(s - os * b, tt - ot * b);
        pos.push(x, topAt(b) + 0.01, z); fall.push(lens[c], tu, 0, b); thin.push(thick, end);
      }
      for (let r = 0; r <= FALL; r++) {
        const tu = (fallT * r) / FALL, dy = 0.5 * G9 * tu * tu, [x, z] = fallsWorld(s + os * V0 * tu, tt + ot * V0 * tu);
        pos.push(x, Math.max(0.02, y0 - dy), z); fall.push(lens[c], tu, dy / drop, 0); thin.push(thick, end);
      }
    }
    for (let c = 0; c < COLS; c++) for (let r = 0; r < R - 1; r++) { const a = c * R + r, b = a + 1, d = a + R, e = d + 1; idx.push(a, b, d, b, e, d); }
    sheet('falls-curtain', { position: [pos, 3], aFall: [fall, 4], aSheet: [thin, 2] }, idx, CURTAIN_VERT, CURTAIN_FRAG, 4, { side: THREE.DoubleSide, depthWrite: true }, true); // (it keeps the depth: from upstream the lip hides what falls away behind it)
  }

  // the white water at the foot, streaming off downstream toward the sea at the pool's own pace; and the bank of beaten
  // spray standing over the foot
  {
    const COLS2 = 56, ROWS2 = 14, reach = F.pool * 0.95, W2 = F.hw + 30, pos = [], run = [], bank = [], idx = [], foot = V0 * fallT;
    for (let c = 0; c <= COLS2; c++) {
      const t = -W2 + (2 * W2 * c) / COLS2, tc = Math.max(-F.hw, Math.min(F.hw, t)), s0 = lipS(tc), [os, ot] = poolOut(t); // (the pool's whole width)
      const arc = lens[Math.round(((tc + F.hw) / (2 * F.hw)) * COLS)] + (t - tc), inn = 1 - Math.abs(t) / W2;
      let tau = 0, was = 0, bs = 0, bt = 0;
      for (let r = 0; r <= ROWS2; r++) {
        const f = (r / ROWS2) ** 1.35, out = f * reach, dist = foot + out;
        // close in, it spreads square off the falling water; further off it all runs the river's way
        const mid = (out + was) / 2, k = poolTurn(mid + 3), dq = out - was;
        bs += (os * (1 - k) + k) * dq; bt += ot * (1 - k) * dq * 0.8;
        tau += dq / poolSpeed(mid + 3); was = out;
        const [x, z] = fallsWorld(s0 + os * (foot - 2.8) + bs, t + ot * (foot - 2.8) + bt);
        pos.push(x, 0.09, z); run.push(arc, tau, f, inn); bank.push(-1);
      }
    }
    const R = ROWS2 + 1;
    for (let c = 0; c < COLS2; c++) for (let r = 0; r < ROWS2; r++) { const a = c * R + r, b = a + 1, d = a + R, e = d + 1; idx.push(a, d, b, b, d, e); }
    // the spray bank: two low sheets, one a little further out, leaning away from the falling water
    for (const [out, tall, lean] of [[0.2, 9, 2.4], [2.4, 5, 3.4]]) {
      const B0 = pos.length / 3, N = 40, H = 4;
      for (let c = 0; c <= N; c++) {
        const t = -F.hw + (2 * F.hw * c) / N, [s, tt, os, ot] = along(t), arc = lens[Math.round((c / N) * COLS)];
        for (let h = 0; h <= H; h++) {
          const k = h / H, o = foot + out + lean * k, [x, z] = fallsWorld(s + os * o, tt + ot * o);
          pos.push(x, 0.04 + tall * k, z); run.push(arc + out * 9, 0, 0, (1 - Math.abs(t) / F.hw) * 1.6); bank.push(k);
        }
      }
      for (let c = 0; c < N; c++) for (let h = 0; h < H; h++) { const a = B0 + c * (H + 1) + h, b = a + 1, d = a + H + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
    }
    sheet('falls-pool', { position: [pos, 3], aRun: [run, 4], aBank: [bank, 1] }, idx, FOAM_VERT, FOAM_FRAG, 4.5, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  }

  // the cliff's face: a skin laid over the rim's drop, a hand's breadth out from it, all round the horseshoe and on
  // along the dry cliffs either side for as long as they stand tall. (Its shape is fallsCliff.js SKIN: the walker is
  // stopped by the same face)
  {
    const ROWS = SKIN, half = SKIN_HALF, CW = 2;
    const pos = [], along = [], edge = [], wet = [], idx = [], cols = [];
    let len = 0, prev = null;
    for (let t = -half; t <= half; t += CW) {
      const [ns, nt] = rimOut(t), e = rimEdge(t), cw = cliffW(t);
      const ring = ROWS.map(([f, out]) => { const u = f * cw, [gx, gz] = fallsWorld(e + u, t), [x, z] = fallsWorld(e + u + ns * out, t + nt * out); return [x, Math.max(sample(gx, gz).h, 0.03), z]; }); // (not down under the pool's water: it showed through it as a wall) // (stood out from the face: the ground's own coarser cliff stays behind it)
      const drop = ring[0][1] - ring[ring.length - 1][1], tall = drop > 3;
      if (prev) len += Math.hypot(ring[3][0] - prev[0], ring[3][2] - prev[2]);
      prev = ring[3];
      if (!tall) { cols.push(-1); continue; }
      cols.push(pos.length / 3);
      const w = 1 - sstep(F.hw, F.hw + 30, Math.abs(t));
      const show = sstep(3, 10, drop); // (where the cliff dies away into the slope, the rock goes with it)
      ring.forEach((p, i) => { pos.push(p[0], p[1], p[2]); along.push(len); edge.push((i === 0 || i === ROWS.length - 1 ? 0 : i === 1 ? 0.55 : 1) * show); wet.push(w); });
    }
    const R = ROWS.length;
    for (let c = 0; c < cols.length - 1; c++) {
      const a0 = cols[c], b0 = cols[c + 1];
      if (a0 < 0 || b0 < 0) continue;
      for (let r = 0; r < R - 1; r++) idx.push(a0 + r, b0 + r, a0 + r + 1, b0 + r, b0 + r + 1, a0 + r + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
    geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
    geo.setAttribute('aWet', new THREE.Float32BufferAttribute(wet, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: CLIFF_VERT, fragmentShader: CLIFF_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    m.renderOrder = 1;
    m.name = 'falls-cliff';
    group.add(m);
  }

  // spray
  {
    const N = touch ? 150 : 210, seed = new Float32Array(N * 4); // (each puff lies over the last: the dearest thing here to draw, so fewer of them, thicker)
    for (let i = 0; i < N * 4; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const MU = { uLit: U.uLit, uT: U.uT, uPx: { value: 1 }, uFog: U.uFog, uNear: U.uNear, uFar: U.uFar, uHW: { value: F.hw }, uHS: { value: F.hs },
      uC: { value: new THREE.Vector3(F.x, 0.4, F.z) }, uD: { value: new THREE.Vector2(F.dx, F.dz) }, uSpray: U.uSpray };
    const mist = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: MU, vertexShader: MIST_VERT, fragmentShader: MIST_FRAG, transparent: true, depthWrite: false }));
    mist.frustumCulled = false;
    mist.renderOrder = 5;
    group.add(mist);
    group.userData.mistU = MU;
  }
  return { group, U };
}

/* The salt flat's mirror of the walkers on it: you and the others near you drawn once more, from the camera's reflection in the water's
   plane, into a small picture the water looks up (three.js Reflector's way). Only the people and the lights (a layer of
   their own), only while there is water to see it in and you stand on it: a dozen draw calls. */
const MIRROR_LAYER = 5, MIRROR_REACH = 90; // m: the others further off than this are too small in it to draw
function makeMirror() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(MIRROR_LAYER);
  const n = new THREE.Vector3(0, 1, 0), plane = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  const rot = new THREE.Matrix4(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const size = new THREE.Vector2(), clear = new THREE.Color();
  let lit = false;
  return {
    rt,
    /** draw it; returns false if the camera is under the water's plane */
    render(renderer, scene, camera, hero, y, outMat) {
      if (!lit) { scene.traverse((o) => { if (o.isLight) o.layers.enable(MIRROR_LAYER); }); lit = true; }
      // everyone standing near enough to be seen in it: you, the others online, the wanderers
      for (const c of scene.children) {
        if (!c.userData.walker) continue;
        const near = c === hero || (c.visible && Math.hypot(c.position.x - hero.position.x, c.position.z - hero.position.z) < MIRROR_REACH);
        if (near !== !!c.userData.mirrored) { c.userData.mirrored = near; c.traverse((o) => (near ? o.layers.enable(MIRROR_LAYER) : o.layers.disable(MIRROR_LAYER))); }
        else if (near) c.traverse((o) => o.layers.enable(MIRROR_LAYER)); // (a new outfit brings new pieces)
      }
      plane.set(0, y, 0);
      eye.setFromMatrixPosition(camera.matrixWorld);
      if (eye.y <= y) return false;
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(eye);
      const vx = eye.x, vy = 2 * y - eye.y, vz = eye.z;
      cam.position.set(vx, vy, vz);
      cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
      cam.lookAt(look.x, 2 * y - look.y, look.z);
      cam.far = camera.far; cam.near = camera.near;
      cam.updateMatrixWorld();
      cam.projectionMatrix.copy(camera.projectionMatrix);
      cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      outMat.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      renderer.getDrawingBufferSize(size);
      const w = Math.max(64, (size.x * 0.5) | 0), h = Math.max(64, (size.y * 0.5) | 0);
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, ca = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      const bg = scene.background, fg = scene.fog;
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; // (the sun's shadow maps are drawn for the real view only)
      scene.background = null; scene.fog = null;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(was);
      renderer.setClearColor(clear, ca);
      scene.background = bg; scene.fog = fg;
      renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need;
      return true;
    },
    dispose() { rt.dispose(); },
  };
}

/* The view round the falls: the ground streams in only a little way round you (chunks.js), so here the land out to
   ~700 m is laid once more as one coarse sheet in its own colours (the woods as a dark canopy, the sea flat and
   blue), drawn only beyond the streamed ground, and the haze stands back (sky.js setVista) to let it be seen. */
const VISTA_VERT = /* glsl */ `
attribute vec3 aColor;
varying vec3 vW, vN, vC;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vN = normal; vC = aColor; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const VISTA_FRAG = /* glsl */ `
uniform vec4 uInner; uniform vec3 uAmb, uSunC, uLDir, uFog, uTop, uHorizon; uniform float uNear, uFar, uDay;
varying vec3 vW, vN, vC;
void main(){
  if (vW.x > uInner.x && vW.x < uInner.z && vW.z > uInner.y && vW.z < uInner.w) discard; // the streamed ground is there
  vec3 col;
  col = vC * (uAmb * 1.25 + uSunC * max(dot(normalize(vN), uLDir), 0.) * 1.35);
  col = mix(col, uFog, smoothstep(uNear, uFar, length(cameraPosition - vW)));
  gl_FragColor = vec4(col, 1.);
}`;
function makeVista(env, G) {
  useFalls(G);
  const [ax, az] = fallsWorld(0, 0), [bx, bz] = G.river[G.river.length - 1];
  const cx = (ax + bx) / 2, cz = (az + bz) / 2, H = 760, STEP = 14, n = Math.ceil((2 * H) / STEP) + 1;
  const pos = new Float32Array(n * n * 3), colr = new Float32Array(n * n * 3), c = [0, 0, 0], idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx - H + i * STEP, z = cz - H + j * STEP, q = sample(x, z), k = (j * n + i) * 3;
    if (q.h < -0.3) { pos.set([x, q.h, z], k); const dd = Math.min(1, -q.h / 12); colr.set([0.1 - 0.06 * dd, 0.36 - 0.2 * dd, 0.42 - 0.16 * dd], k); continue; } // the sea's floor, coloured as the near one is under its water
    groundColor(q, x, z, c);
    const b = biome(q), wood = b === 'forest' ? 0.55 : b === 'jungle' ? 0.5 : 1;
    pos.set([x, q.h - 0.35, z], k); colr.set([c[0] * wood, c[1] * wood, c[2] * wood], k);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colr, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const U = {
    uInner: { value: new THREE.Vector4() }, uAmb: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() },
    uLDir: { value: new THREE.Vector3(0, 1, 0) }, uFog: { value: new THREE.Color() }, uNear: { value: 60 }, uFar: { value: 500 },
    uTop: env.skyUniforms.uTop, uHorizon: env.skyUniforms.uHorizon, uDay: env.skyUniforms.uDay,
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VISTA_VERT, fragmentShader: VISTA_FRAG }));
  mesh.name = 'falls-vista';
  return { mesh, U };
}

/* ------------------------------------------------------------------- the lot */

export function createWonders(scene, env, weather, { renderer = null, camera = null, hero = null } = {}) {
  let salt = null, falls = null, want = null, mirror = null, vista = null, vistaK = 0;
  let flowT = 0, lastSecs = null, lastT = 0; // the falls' own clock: it runs backward at first light (wonders.js fallsUpward)
  const tmp = new THREE.Color();
  function light(U, L) { // white water is white: as bright as the light on it, hardly tinted by it
    tmp.copy(L.amb).multiplyScalar(0.95).add(L.sun);
    const l = (tmp.r * 0.3 + tmp.g * 0.59 + tmp.b * 0.11) * 1.3;
    U.uLit.value.setRGB(l * 0.97, l, l * 1.04).lerp(tmp, 0.2);
  }
  function fog(U) {
    if (!scene.fog) return;
    U.uFog.value.copy(scene.fog.color); U.uNear.value = scene.fog.near; U.uFar.value = scene.fog.far;
  }
  return {
    /** 0..1: on or by the salt flat (main.js eases the haze and the sand-storms off there) */
    saltNear,
    /** call every frame, before env.update (the sky it shows is the one it asks for). t: the world's time of day */
    update(dt, now, px, pz, t, wx, L) {
      const secs = now / 1000;
      lastT = t;
      // the salt flat (the nearest of them: wonders.js SALTS; one is drawn at a time, they lie many km apart)
      const SALT = saltOf(px, pz), dSalt = Math.hypot(px - SALT.x, pz - SALT.z);
      if (salt && (salt.S !== SALT || dSalt > SALT.r + DROP_AT)) {
        scene.remove(salt.mesh); salt.mesh.geometry.dispose(); salt.mesh.material.dispose(); salt = null;
        if (mirror) { mirror.dispose(); mirror = null; }
      }
      if (!salt && dSalt < SALT.r + BUILD_AT * 0.6) { salt = makeSalt(env, SALT); scene.add(salt.mesh); }
      const near = saltNear(px, pz);
      env.setGalaxy(near);
      // its own weather: the evening shower, then a clear night and sunrise
      const w = near > 0.35 ? saltWeather(t) : null;
      if (w !== want) { want = w; weather.steer(w); }
      if (salt) {
        const U = salt.U;
        U.uFlood.value = saltFlood(t);
        U.uRain.value = wx ? wx.rain : 0;
        U.uT.value = secs;
        U.uAmb.value.copy(L.amb); U.uSunC.value.copy(L.sun); U.uLDir.value.copy(env.sun.position).sub(env.sun.target.position).normalize();
        if (scene.fog) { U.uFog.value.copy(scene.fog.color); U.uNear.value = scene.fog.near; U.uFar.value = scene.fog.far; }
        // you in the water: while it stands there and you are out on it
        const see = renderer && camera && hero && hero.visible && U.uFlood.value > 0.02 && saltAt(px, pz) > 0.9 && dSalt < SALT.r;
        U.uMirrorOn.value = 0;
        if (see) {
          if (!mirror) mirror = makeMirror();
          if (mirror.render(renderer, scene, camera, hero, SALT.h + 0.035, U.uMirrorMat.value)) { U.uMirror.value = mirror.rt.texture; U.uMirrorOn.value = 1; }
        }
      }
      // the falls (the nearest of them: wonders.js FALLSES; one is drawn at a time, they lie many km apart)
      const G = fallsOf(px, pz), nf = fallsNear(px, pz, BUILD_AT);
      if (!falls && nf > 0) { falls = makeFalls(env, G); falls.G = G; scene.add(falls.group); }
      else if (falls && (falls.G !== G || fallsNear(px, pz, DROP_AT) <= 0)) {
        scene.remove(falls.group);
        falls.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        falls = null;
      }
      // the view round the falls
      vistaK = fallsNear(px, pz, 520);
      env.setVista(vistaK);
      if (!vista && vistaK > 0) { vista = makeVista(env, G); vista.G = G; scene.add(vista.mesh); }
      else if (vista && (vista.G !== G || fallsNear(px, pz, DROP_AT) <= 0)) { scene.remove(vista.mesh); vista.mesh.geometry.dispose(); vista.mesh.material.dispose(); vista = null; }
      if (vista) {
        const V = vista.U, ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), r = CHUNK_RADIUS;
        V.uInner.value.set((ccx - r) * CHUNK + 2, (ccz - r) * CHUNK + 2, (ccx + r + 1) * CHUNK - 2, (ccz + r + 1) * CHUNK - 2);
        V.uAmb.value.copy(L.amb); V.uSunC.value.copy(L.sun); V.uLDir.value.copy(env.sun.position).sub(env.sun.target.position).normalize();
        if (scene.fog) { V.uFog.value.copy(scene.fog.color); V.uNear.value = scene.fog.near; V.uFar.value = scene.fog.far; }
      }
      if (falls) {
        light(falls.U, L); fog(falls.U);
        falls.U.uAmb.value.copy(L.amb); falls.U.uSunC.value.copy(L.sun); falls.U.uLDir.value.copy(env.sun.position).sub(env.sun.target.position).normalize();
        // the water's clock: forward as always, slowing to a stop and running backward while the falls run upward
        const step = lastSecs === null ? 0 : Math.min(0.25, Math.max(0, secs - lastSecs));
        flowT += step * (1 - 2 * fallsUpward(t));
        falls.U.uT.value = flowT;
        falls.group.userData.mistU.uPx.value = Math.min(devicePixelRatio, 2);
      }
      lastSecs = secs;
    },
    /** 0..1: the great falls running upward now (wonders.js fallsUpward), and whether you are by them */
    get upward() { return falls ? fallsUpward(lastT) : 0; },
    /** 0..1: how much of a great view you have here (main.js lets the camera pull further back and see further) */
    get vista() { return vistaK; },
    /** testing aid: what has been made */
    get built() { return { salt: !!salt, falls: !!falls }; },
  };
}
