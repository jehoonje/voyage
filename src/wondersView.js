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
import { sstep } from './noise.js';
import {
  saltOf, saltAt, saltNear, saltFlood, saltWeather,
  fallsOf, useFalls, fallsWorld, fallsFrame, rimS, rimSlope, rimEdge, cliffW, fallsWater, fallsNear, fallsFlow,
} from './wonders.js';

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

// the river up on the tableland and the wide pool above the rim: running water, white where it hurries
const RIVER_VERT = /* glsl */ `
attribute float aDepth, aSpeed, aCut; attribute vec2 aFlow;
varying vec3 vW; varying float vDepth, vSpeed, vCut; varying vec2 vFlow;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vDepth = aDepth; vSpeed = aSpeed; vFlow = aFlow; vCut = aCut; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const RIVER_FRAG = /* glsl */ `
${LIT}
uniform vec3 uTop, uHorizon, uDir; uniform float uDay; uniform sampler2D uWater; // R G: ripple normal, B: foam
varying vec3 vW; varying float vDepth, vSpeed, vCut; varying vec2 vFlow;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+1.), f.x), f.y); }
void main(){
  if (vCut > 0.) discard; // over the lip: the falling water takes it from here
  vec2 fl = normalize(vFlow + vec2(1e-4, 0.)); // the way it runs here (along the river, toward the falls)
  vec2 fp = vec2(dot(vW.xz, fl), dot(vW.xz, vec2(-fl.y, fl.x)));
  float go = uT * (.8 + vSpeed * 2.4);
  // ripples: two layers of the ripple map drawn along the flow at different sizes and paces, plus a slow swell
  vec2 q1 = vec2(fp.x * .22 - go * .3, fp.y * .3), q2 = vec2(fp.x * .5 - go * .55, fp.y * .62 + .37);
  vec2 g = (texture2D(uWater, q1).rg - .5) * .9 + (texture2D(uWater, q2).rg - .5) * .6;
  g += vec2(n1(vec2(fp.x * .35 - go, fp.y * .9)) - .5, n1(vec2(fp.x * .5 - go * 1.3, fp.y * .6 + 3.)) - .5) * .35;
  vec3 n = normalize(vec3(g.x * (.45 + vSpeed * .5), 1., g.y * (.45 + vSpeed * .5)));
  vec3 v = normalize(cameraPosition - vW);
  vec3 r = reflect(-v, n);
  float fres = .06 + .94 * pow(1. - max(dot(n, v), 0.), 4.);
  vec3 sky = mix(uHorizon, uTop, pow(smoothstep(0., .65, max(r.y, 0.)), .75));
  float sd = max(dot(r, uDir), 0.);
  vec3 tint = mix(vec3(.02, .05, .1), vec3(.1, .36, .36), uDay);
  vec3 col = mix(tint, sky, .2 + .7 * fres) + uLit * pow(sd, 60.) * .4;
  // white water: streaks drawn out along the flow, thicker where it runs fast
  float st = n1(vec2(fp.x * .12 - go * .55, fp.y * 1.6)) * .6 + n1(vec2(fp.x * .4 - go * 1.4, fp.y * 3.1)) * .4;
  float lace = texture2D(uWater, vec2(fp.x * .14 - go * .4, fp.y * .3)).b; // photographed foam, drawn out along the flow
  float foam = smoothstep(.75 - vSpeed * .35, 1., st * .55 + lace * .6) * (.25 + vSpeed * .9);
  col = mix(col, vec3(.95, .97, 1.) * uLit, clamp(foam, 0., .9));
  ${FOGGED}
  // (no fading by depth toward the shore: that drew the grid's triangles as teeth along the bank; the bank itself
  // cuts the water off where it rises out of it, and the water only thins a little over the shallowest)
  gl_FragColor = vec4(col, clamp(mix(.72, 1., smoothstep(0., .5, vDepth)) * mix(.66, .95, fres) + foam * .5, 0., 1.));
}`;

// the falling curtain: glassy green at the lip, breaking up into streaming white
const CURTAIN_VERT = /* glsl */ `
attribute vec2 aUv;
varying vec3 vW; varying vec2 vUv;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vUv = aUv; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const CURTAIN_FRAG = /* glsl */ `
${LIT}
uniform sampler2D uWater;
varying vec3 vW; varying vec2 vUv;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+1.), f.x), f.y); }
void main(){
  float y = vUv.y; // 0 at the lip, 1 at the foot
  vec2 q = vec2(vUv.x * 30., y);
  float fall = uT * 1.05;
  float s1 = n1(vec2(q.x * 1.6, q.y * 2.2 - fall * 1.2));
  float s2 = n1(vec2(q.x * 4.3 + 7., q.y * 5. - fall * 2.1));
  float s3 = n1(vec2(q.x * 11. - 3., q.y * 9. - fall * 3.4));
  // the foam map pulled long down the fall: ropes of white water, breaking up as it drops
  float fm = texture2D(uWater, vec2(q.x * .18, q.y * .55 - fall * .5)).b * .6 + texture2D(uWater, vec2(q.x * .41 + .3, q.y * 1.3 - fall * .95)).b * .4;
  float streak = s1 * .3 + s2 * .2 + s3 * .1 + fm * .45;
  float white = smoothstep(.05, .55, y) * .6 + smoothstep(.35, .8, streak) * .55 + .15;
  vec3 glass = vec3(.2, .45, .42);
  vec3 col = mix(glass * (uLit * .7 + .12), vec3(.95, .97, 1.) * uLit, clamp(white, 0., 1.));
  ${FOGGED}
  float a = (.72 + streak * .3) * smoothstep(0., .015, y) * (1. - smoothstep(.82, 1., y) * .75); // (it goes into the white water at the foot)
  a *= smoothstep(0., .05, vUv.x) * smoothstep(1., .95, vUv.x); // thinning out at the horseshoe's ends
  gl_FragColor = vec4(col, clamp(a, 0., .97));
}`;

// the pool at its foot: white water boiling up and streaming away
const FOAM_VERT = CURTAIN_VERT;
const FOAM_FRAG = /* glsl */ `
${LIT}
uniform sampler2D uWater; uniform float uDay;
varying vec3 vW; varying vec2 vUv;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+1.), f.x), f.y); }
void main(){
  float d = vUv.y; // 0 at the curtain's foot, 1 far downstream
  float go = uT * .35;
  float b = n1(vec2(vUv.x * 60., d * 14. - go * 3.)) * .3 + texture2D(uWater, vec2(vUv.x * 9., d * 2.6 - go * .7)).b * .45 + texture2D(uWater, vec2(vUv.x * 21. + .5, d * 6. - go * 1.3)).b * .3;
  float lace = smoothstep(.35 + d * .45, .8, b);
  // the pool under the falls is churned water full of air: milky green-blue, not glass-clear (you don't see down to
  // its rock), white water boiling on it, clearing as it runs off; no edge anywhere, it thins out to all sides
  float side = smoothstep(0., .16, vUv.x) * smoothstep(1., .84, vUv.x);
  float churn = (1. - smoothstep(.12, .7, d)) * side;
  float foam = mix(.55 + lace * .4, lace * .8, smoothstep(0., .25, d)) * (1. - smoothstep(.4, 1., d)) * side;
  vec3 turbid = mix(vec3(.03, .07, .1), vec3(.3, .52, .52), uDay) * (.75 + b * .3);
  vec3 col = mix(turbid, vec3(.94, .97, 1.) * uLit, clamp(foam * 1.15, 0., 1.));
  ${FOGGED}
  gl_FragColor = vec4(col, max(churn * .86, foam * .85));
}`;

// spray: soft puffs rising off the foot and drifting downstream
const MIST_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uT, uPx, uHW, uHS, uNear, uFar; uniform vec3 uC; uniform vec2 uD;
varying float vA, vFog;
void main(){
  float ph = fract(uT * (.05 + aSeed.w * .05) + aSeed.z);
  float t = (aSeed.x * 2. - 1.) * uHW, s = -uHS * (1. - t * t / (uHW * uHW)) + 2.; // along the foot of the horseshoe
  s += 2. + ph * 28. + aSeed.y * 6.; // drifting off downstream
  vec3 p = uC + vec3(uD.x * s - uD.y * t, ph * 24. * (.45 + aSeed.y), uD.y * s + uD.x * t);
  vA = sin(ph * 3.1416) * (.6 + aSeed.y * .4);
  vec4 mv = viewMatrix * vec4(p, 1.);
  vFog = smoothstep(uNear, uFar, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (7. + ph * 16.) * uPx * 360. / max(1., -mv.z);
}`;
const MIST_FRAG = /* glsl */ `
uniform vec3 uLit, uFog; uniform sampler2D uSpray; varying float vA, vFog;
void main(){
  vec2 c = gl_PointCoord; float d = length(c - .5); if (d > .5) discard;
  float wisp = texture2D(uSpray, vec2(c.x, 1. - c.y)).r; // spray rising in streaks, thinning upward
  gl_FragColor = vec4(mix(uLit, uFog, vFog), vA * .22 * (1. - smoothstep(.15, .5, d)) * (.35 + wisp * .9) * (1. - vFog * .7));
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
  col *= uAmb * 1.8 + uSunC * l * 1.45 + .05; // (a cliff face is lit by the bright sky and the water's glare too)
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

  // the river and the pool up top: a grid in the falls' frame, kept only where there is water
  {
    // (the river's whole raised course too, from its mouth on the bay)
    let s0 = -(F.pl + F.upf), t0 = -(F.tn + F.sn), t1 = F.ts + F.ss;
    for (const [rx, rz] of RIVER) { const [rs, rt] = fallsFrame(rx, rz); s0 = Math.min(s0, rs - 90); t0 = Math.min(t0, rt - 90); t1 = Math.max(t1, rt + 90); }
    const STEP = 3.5, s1 = STEP * 2; // (a little past the rim: the edge itself is cut per pixel, see aCut)
    const ni = Math.ceil((s1 - s0) / STEP) + 1, nj = Math.ceil((t1 - t0) / STEP) + 1;
    const pos = [], dep = [], spd = [], flo = [], cut = [], idx = [], at = new Int32Array(ni * nj).fill(-1), wet = new Uint8Array(ni * nj);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const s = s0 + i * STEP, t = t0 + j * STEP, u = s - rimS(t);
      // how far past where the water must stop (the lip, where the curtain takes over; a dry cliff's edge): the
      // sheet is cut off there pixel by pixel (no grid steps), and holds its level up to the cut
      const lip = Math.abs(t) < F.hw + 4 ? rimS(t) - F.cliff + 0.5 : rimEdge(t) - cliffW(t) * 0.85, past = s - lip;
      if (past > STEP * 1.5) continue;
      const [cx, cz] = past > 0 ? fallsWorld(lip - 0.05, t) : [0, 0];
      const [x, z] = fallsWorld(s, t), wl = fallsWater(...(past > 0 ? [cx, cz] : [x, z]));
      if (wl < 0.25) continue;
      const g = sample(x, z).h, d = wl - g; // (where the bank stands above it the ground hides it: the shore is where they meet)
      // how fast it runs: down the rapids (the surface sloping), and gathering pace toward the rim
      const [fx, fz] = fallsFlow(x, z);
      const slope = Math.abs(fallsWater(x - fx * 4, z - fz * 4) - wl) / 4;
      const sp = Math.min(1, slope * 6 + (1 - sstep(0, 34, -u)) * 0.8 + 0.08);
      at[j * ni + i] = pos.length / 3;
      wet[j * ni + i] = d > -0.8 ? 1 : 0; // (the sheet runs on a little under the banks: they hide it, no gap shows)
      pos.push(x, wl + 0.02, z); dep.push(d); spd.push(sp); flo.push(fx, fz); cut.push(past);
    }
    for (let j = 0; j < nj - 1; j++) for (let i = 0; i < ni - 1; i++) {
      const a = at[j * ni + i], b = at[j * ni + i + 1], c = at[(j + 1) * ni + i], d = at[(j + 1) * ni + i + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (!(wet[j * ni + i] | wet[j * ni + i + 1] | wet[(j + 1) * ni + i] | wet[(j + 1) * ni + i + 1])) continue;
      idx.push(a, c, b, b, c, d); // (facing up: the grid's s and t turn the other way from x and z)
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    geo.setAttribute('aSpeed', new THREE.Float32BufferAttribute(spd, 1));
    geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flo, 2));
    geo.setAttribute('aCut', new THREE.Float32BufferAttribute(cut, 1));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: RIVER_VERT, fragmentShader: RIVER_FRAG, transparent: true, depthWrite: false }));
    m.renderOrder = 2;
    group.add(m);
  }

  // the curtain: from the lip round the horseshoe, arcing out a little as it falls, down into the pool
  const COLS = 64, ROWS = 14, drop = top - 0.04; // (down to the pool's surface, not on through it: no wall under the water)
  const along = (t) => { // the lip at t, and the way out from it (square to the rim, in the falls' frame)
    const k = rimSlope(t), l = Math.hypot(1, k);
    return [rimS(t) - F.cliff + 0.4, t, 1 / l, -k / l];
  };
  {
    const pos = [], uv = [], idx = [];
    let len = 0, prev = null;
    const lens = [];
    for (let c = 0; c <= COLS; c++) {
      const t = -F.hw + (2 * F.hw * c) / COLS, [s] = along(t);
      if (prev) len += Math.hypot(s - prev[0], t - prev[1]);
      prev = [s, t]; lens.push(len);
    }
    for (let c = 0; c <= COLS; c++) {
      const t = -F.hw + (2 * F.hw * c) / COLS, [s, tt, os, ot] = along(t);
      for (let r = 0; r <= ROWS; r++) {
        const f = r / ROWS, dy = f * drop;
        const out = 0.6 + 2.4 * Math.sqrt((2 * dy) / 9.8); // thrown off the lip, falling free
        const [x, z] = fallsWorld(s + os * out, tt + ot * out);
        pos.push(x, top - dy, z);
        uv.push(lens[c] / 14, f);
      }
    }
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const a = c * (ROWS + 1) + r, b = a + 1, d = a + ROWS + 1, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aUv', new THREE.Float32BufferAttribute(uv.map((v, i) => (i % 2 ? v : v / (lens[COLS] / 14))), 2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: CURTAIN_VERT, fragmentShader: CURTAIN_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 4;
    group.add(m);
  }

  // the white water at the foot, streaming off downstream toward the sea
  {
    const COLS2 = 48, ROWS2 = 10, reach = F.pool * 0.9, pos = [], uv = [], idx = [];
    for (let c = 0; c <= COLS2; c++) {
      const t = -(F.hw + 30) + (2 * (F.hw + 30) * c) / COLS2, tc = Math.max(-F.hw, Math.min(F.hw, t)); // (the pool's whole width)
      const [s0, , os, ot] = along(tc);
      for (let r = 0; r <= ROWS2; r++) {
        const f = r / ROWS2, out = 0.5 + f * reach;
        // close in, it spreads square off the curtain; further off it all runs the river's way
        const k = sstep(0, 0.6, f), bs = os * (1 - k) + k, bt = ot * (1 - k);
        const [x, z] = fallsWorld(s0 + 3 + bs * out, t + bt * out * 0.7 + (t - tc));
        pos.push(x, 0.07, z);
        uv.push(c / COLS2, f);
      }
    }
    for (let c = 0; c < COLS2; c++) for (let r = 0; r < ROWS2; r++) {
      const a = c * (ROWS2 + 1) + r, b = a + 1, d = a + ROWS2 + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: FOAM_VERT, fragmentShader: FOAM_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    m.renderOrder = 3;
    group.add(m);
  }

  // the cliff's face: a skin laid over the rim's drop, a hand's breadth out from it, all round the horseshoe and on
  // along the dry cliffs either side for as long as they stand tall
  {
    const ROWS = [-1.22, -1.03, -0.75, -0.55, -0.37, -0.2, -0.05, 0.15], half = F.hw + 160, CW = 2; // (in cliff widths)
    const pos = [], along = [], edge = [], wet = [], idx = [], cols = [];
    let len = 0, prev = null;
    for (let t = -half; t <= half; t += CW) {
      const k = rimSlope(t), l = Math.hypot(1, k), ns = 1 / l, nt = -k / l;
      const e = rimEdge(t), cw = cliffW(t);
      const ring = ROWS.map((f) => { const u = f * cw, [gx, gz] = fallsWorld(e + u, t), [x, z] = fallsWorld(e + u + ns * 0.9, t + nt * 0.9); return [x, Math.max(sample(gx, gz).h, 0.03), z]; }); // (not down under the pool's water: it showed through it as a wall) // (stood out from the face: the ground's own coarser cliff stays behind it)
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
    const N = 320, seed = new Float32Array(N * 4);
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
        falls.U.uT.value = secs;
        falls.group.userData.mistU.uPx.value = Math.min(devicePixelRatio, 2);
      }
    },
    /** 0..1: how much of a great view you have here (main.js lets the camera pull further back and see further) */
    get vista() { return vistaK; },
    /** testing aid: what has been made */
    get built() { return { salt: !!salt, falls: !!falls }; },
  };
}
