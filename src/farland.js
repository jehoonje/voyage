// The land beyond (먼 땅): the horizon, and everything on the way to it.
//
// The ground you walk on streams in only a little way round you (chunks.js), and the haze used to close just where it
// ended: whatever stood further off was not there. But this is a game about going far, and one goes far toward
// something. So the land out to three kilometres and more is laid down again, coarse, from the same function the
// ground itself is made of: the ridge on the horizon is the ridge you will stand on, that notch is a pass, that gleam
// a real sea. Nothing is painted on. The air decides how much of it you see (airlight.js): mist lies in the lowlands
// and the mountains stand out of it, one behind the other, paler and bluer.
//
//   · tiles on a fixed grid, so a far ridge never changes shape as you walk (a point is always asked at the same
//     place): 24 m between corners out to ~900 m, 64 m to ~3.4 km
//   · worked out a little at a time, nearest first (a millisecond or so a frame), and kept while they are in reach
//   · woods are lifted to the height of their crowns and mottled, seas laid flat and given the sky to mirror; next to
//     the real ground all of it lies down again, a little under that ground's edge, so nobody looks in beneath it
//   · it steps back where the real ground stands, square by square (so where that is still being made, coming over a
//     ridge at speed, there is land and not a hole), and the coarse sheet where the finer one is
import * as THREE from 'three';
import { land as sample, biome, trueColor as groundColor, LAVA_LOOK, splat } from './world.js';
import { LOOP, home, as, FLAT } from './curl/loop.js';
import { hash2, vnoise } from './noise.js';
import { FIRE_FROM, FIRE_TO } from './volcano.js';
import { mesaVista } from './greatMesas.js';
import { leaVista, leaDaisy, LEA_FROM } from './greatMeadows.js';
import { GUST_GLSL } from './meadowBlades.js';
import { HEAVE_LIGHT } from './leaHeave.js';
import { fallsFrame, fallsWorld, rimEdge, cliffW } from './wonders.js';
import { AIR_GLSL, AIR, CLOUD_FIELD, AIR_END } from './airlight.js';
import { CLOUD_LOOKUP } from './cloudSea.js';
import { groveAt } from './blossom.js';
import { CHUNK, CHUNK_RADIUS, LEA_SINK, LEA_LIFT, LEA_STEP } from './reach.js';
import { inTry } from './farWoodAt.js';
import { LAND_MAP, LAND_MAP_GLSL, SEA_GLSL } from './landMap.js';
import { canopyAt } from './vegPick.js';
import { QUALITY } from './quality.js';

const LOW = QUALITY === 'low';
/** the two sheets: m between corners, corners to a tile's side, how far they reach (m), how much lower they lie than the ground */
const FIRE_SHEET = { step: 12, n: 32, sink: 0.7, shave: 0 };
// the great mesas' walls (greatMesas.js): 150 m of sheer rock, a stone's throw past the real ground, drawn at 12 m stood
// over one like a slanting ceiling; at 6 m they stand up as walls
const MESA_SHEET = { step: 6, n: 64, sink: 0.7, shave: 0 };
const MESA_FAR = { step: 12, n: 32, sink: 0.7, shave: 0 }; // (the mesas' tiles further off than FINE_IN: 6 m everywhere about them drew a quarter of a million corners, and from a few hundred metres on 12 m looks the same)
const LEA_SHEET = { step: LEA_STEP, n: 384 / LEA_STEP, sink: LEA_SINK, shave: 0 };
/** the plain sheet's tiles nearest you while you are up in the air (gliding, flying): from up there the land just past
 *  the real ground's edge (100 to 400 m on a phone) is seen from above and close, and at 24 m its corners showed as big
 *  pale triangles. Laid only then, and only there (FINE_IN), and stepped back again once you are well past (FINE_OUT) */
const FINE_SHEET = { step: 12, n: 32, sink: 0.7, shave: 0.5 };
export const FINE_IN = 150, FINE_OUT = 420, FINE_UP = 45, FINE_DOWN = 30; // m: to a tile's nearest edge; m over the ground
export const SHEETS = [{ step: 24, n: 16, reach: LOW ? 640 : 960, sink: 0.7, shave: 0.5 }, { step: 64, n: 24, reach: AIR_END + 100, sink: 3 }]; // (the coarse one to just past where the haze closes, airlight.js: it used to reach 3.5 km, all of it built a tile at a time as you went)
/** how high the crowns stand over the ground, and their colour from afar */
const WOOD = { forest: [7, 0.25, 0.37, 0.16], jungle: [9, 0.2, 0.36, 0.14], swamp: [4, 0.27, 0.31, 0.16] };
/** a forest from afar takes the colour of the wood that grows there (vegetation.js pickVegetation's stand): the fir woods
 *  a darker blue-green, as their needles are, the birch groves a lighter yellow-green, the broadleaf woods as before.
 *  Returns how much to scale each channel of WOOD.forest (only the tiles' colours: nothing more drawn) */
export function woodTone(x, z) {
  const stand = vnoise(x * 0.0035 + 61, z * 0.0035 - 14);
  const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fir = sm(-0.04, -0.32, stand), birch = sm(0.14, 0.42, stand);
  return [1 - 0.3 * fir + 0.22 * birch, 1 - 0.2 * fir + 0.12 * birch, 1 - 0.02 * fir + 0.08 * birch];
}
const LEA_FAR = [0.92 * 0.8, 0.92 * 0.82, 0.92 * 0.62]; // (as the near ground's sward stands to its colour: leaGround.js)
const CHERRY = [5, 0.9, 0.7, 0.78]; // the blossom hills' groves: pink from kilometres off (blossom.js)

/** m: as far as the real ground can reach from you, and a corner more. Up to there the far land lies down (aLift); by
 *  twice that it stands at its height */
export const NEAR = Math.round((CHUNK_RADIUS + 1.5) * CHUNK);
/** a wood's floor from afar, held against the near one at the seam between them (its moss and litter are much darker than the open grass) */
const FLOOR = [0.66, 0.66, 0.62], W4 = [0, 0, 0, 0];
/** the land's plain colour c made into what the near ground wears there on the whole (terrainMaterial.js FRAG_SPLAT, without its grain): turf, sand, rock with
 *  its moss, snow, by the same weights. Above 30 m it is rock however gently it slopes: a hillside was pale from afar and brown and green close to */
function nearLook(s, c) {
  splat(s, W4, 0); const g = Math.min(1, W4[0]), y = W4[1], r = W4[2], n = W4[3], all = g + y + r + n || 1;
  for (let q = 0; q < 3; q++) { const b = c[q]; c[q] = (g * b * TURF[q] + y * b * 0.96 + r * (0.62 * (ROCK[q] * 0.7 + b * 0.3) * 0.84 + 0.38 * b * MOSS[q]) + n * Math.max(b, SNOWY[q])) / all; }
}
const TURF = [0.56, 0.55, 0.52], ROCK = [0.47, 0.44, 0.4], MOSS = [0.6, 0.78, 0.45], SNOWY = [0.93, 0.95, 0.98];
const SAG = 1.8; // m: how far under the real ground's edge

const VERT = /* glsl */ `
attribute float aHot; // the burning ring: m in from the edge of the lava, < 0 off it
attribute float aLift; // m: how far it comes down next to the real ground
attribute vec4 aLand; // rgb: the ground's colour; a: 1 sea, -1 wood, 0 open, .2 the burning ring (a wood was .5, and so was every shore, half way from open land to the sea)
varying vec3 vW, vN; varying vec4 vL; varying float vSh, vHot, vHeave;
uniform vec4 uCloudA, uCloudB; uniform sampler2D uAirNoise; uniform vec3 uLDir;
${HEAVE_LIGHT}
${CLOUD_FIELD}
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  vec2 off = abs(wp.xz - cameraPosition.xz);
  wp.y -= aLift * (1. - smoothstep(${NEAR}., ${NEAR * 2}., max(off.x, off.y)));
  vW = wp.xyz; vN = normal; vL = aLand; vHot = aHot; vHeave = heaveLight(wp.xz, uLDir);
  vSh = 1. - uCloudA.w * smoothstep(0., .13, cloudField(wp.xz + uCloudB.xy * (uCloudB.z - wp.y)) - uCloudA.z - .02);
  gl_Position = projectionMatrix * viewMatrix * wp;
#ifdef CONE
  gl_Position.z = min(gl_Position.z, gl_Position.w * .99999); // (never cut off by the far plane: one behind the other as they are drawn, out there)
#endif
}`;
// CONE: a great volcano's own mountain (volcanoFar.js), seen from far past where the rest of the land ends
const f0 = (v) => v.toFixed(1);
const FRAG = /* glsl */ `
#ifdef CONE
uniform float uShow;
#endif
uniform vec4 uInner, uLeaL; uniform sampler2D uLeaMap; uniform vec3 uAmb, uSunC, uHemiS, uHemiG, uSunL, uLDir, fogColor, uTop, uHorizon, uDir, uSunCol, uSnow; uniform float fogNear, fogFar, uDay, uTime, uLeaB;
uniform sampler2D uAirNoise, tReady;
varying vec3 vW, vN; varying vec4 vL; varying float vSh, vHot, vHeave;
${AIR_GLSL}
${CLOUD_LOOKUP}
${LAND_MAP_GLSL}
${SEA_GLSL}
${GUST_GLSL.replace(/uniform vec4 uPet;[\s\S]*$/, '')}
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
float leaN(vec2 p){ vec2 i = mod(floor(p), 256.), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; } // (the same, wrapped: 40 km out the picture's own steps showed as squares)
float fbm3(vec2 p){ return tn(p) * .5 + tn(p * 2.03 + 7.) * .3 + tn(p * 4.1 - 3.) * .2; }
float ridge(vec2 p){ return 1. - abs(tn(p) * 2. - 1.); }
/** the slag on the lava, as volcanoGround.js has it, by the size it can be told apart at from here */
float slagF(vec2 q, float fine){ vec2 w = q + vec2(tn(q * .45), tn(q * .45 + 9.)) * 2.2; float a = ridge(w * .42), b = ridge(w * 1.15 + 4.), c = ridge(w * 3.3 - 7.); return a * a * a * a * .8 + b * b * b * b * b * .5 + c * c * c * c * c * .22 * fine + (tn(q * .2 + 3.) - .5) * .35; }
vec3 heatF(float h){ vec3 c = mix(vec3(.02, .014, .015), vec3(.3, .024, .004), smoothstep(.16, .44, h)); c = mix(c, vec3(.98, .23, .018), smoothstep(.4, .7, h)); return mix(c, vec3(1.28, .7, .16), smoothstep(.72, 1.1, h)); }
void main(){
  if (distance(vW.xz, uInner.xy) < uInner.z) discard; // the finer sheet is there
  // (where the look meets the water's level: the sheet lies a little under it, and the near water, cut off by the same squares, on it: each by its own
  // place, there was a slit between the two along every such edge, and the sky or the sea floor in it)
  float outW = length(vW.xz); // (not out in the burning ring, whose dry floor lies lower than the sea)
  vec2 at = vW.xz; if (vW.y < 0. && cameraPosition.y > 1. && (outW < ${f0(FIRE_FROM - 1200)} || outW > ${f0(FIRE_TO + 1200)})) at = mix(cameraPosition.xz, at, cameraPosition.y / (cameraPosition.y - vW.y));
  ivec2 ch = ivec2(floor(at / ${CHUNK}.));
  if (texelFetch(tReady, ch & 15, 0).r > .5 && all(lessThan(abs(at - cameraPosition.xz), vec2(${CHUNK * 7}.)))) { // the ground itself is
    // (the great meadows' steep hills: coarser than the ground, this lies some metres off it there, and between the two one saw through to the sky. So it reaches a little way in under the ground's edge)
    if (vL.a < .05 || vL.a > .09 || outW < ${f0(LEA_FROM)}) discard;
    vec2 e = (step(.5, fract(at / ${CHUNK}.)) * 2. - 1.) * 4.;
    if (min(min(texelFetch(tReady, ivec2(floor((at + vec2(e.x, 0.)) / ${CHUNK}.)) & 15, 0).r, texelFetch(tReady, ivec2(floor((at + vec2(0., e.y)) / ${CHUNK}.)) & 15, 0).r), texelFetch(tReady, ivec2(floor((at + e) / ${CHUNK}.)) & 15, 0).r) > .5) discard;
  }
  vec3 v = vW - cameraPosition; float d = length(v); v /= d;
  vec3 n = normalize(vN), col;
#ifdef CONE
  float foot = uShow * smoothstep(12., mix(95., 260., smoothstep(60., 240., cameraPosition.y)), vW.y) * smoothstep(-80., -44., vHot); if (foot < .004) discard; // (its foot is lost in the haze: from the air, where there is no nearer land before it, more softly)
#endif
  float sea = smoothstep(.75, .95, vL.a) * (1. - smoothstep(.3, 1.4, vW.y)), wood = smoothstep(-.35, -.6, vL.a) * (1. - sea);
  // the shore as it truly runs, and how deep the water is, from the land's map (landMap.js), at this very dot; where a bank stands up steeply
  // out of the water it is the sheet's own
  vec2 hM = landAt(at); float hW = max(fwidth(hM.x), .03), mapped = step(.99, hM.y) * (1. - smoothstep(1.2, 3., vW.y));
  sea = mix(sea, smoothstep(hW, -hW, hM.x), mapped); wood *= 1. - sea;
  float fine = 1. - smoothstep(500., 1800., d);
  // crowns: lumps of light and dark a tree or so across, each lit on its sunny side
  float a = tn(vW.xz * .13), b = tn(vW.xz * .13 + uLDir.xz * .35), m = tn(vW.xz * .021);
  vec3 g = vL.rgb * mix(.88 + .24 * m, (.78 + .3 * m) * (1. + (a - b) * 1.5 * fine), wood);
  g *= 1. + (tn(vW.xz * .05 + 7.) - .5) * .14 * (1. - wood); // (light and dark about the land's own colour, as the near ground's grain is: it had only darkened)
  // snow (the land's own colour says so: world.js peakSnow): it stays white from afar, only a little mottled, as the
  // snow on the peaks does close by, and the bare rock shows through it only on the sheerest faces, so a snowy range
  // reads as snowy and not as a bare one
  float snowK = smoothstep(.8, .86, min(vL.r, min(vL.g, vL.b))) * (1. - sea) * (1. - wood);
  g = mix(g, vL.rgb * (.95 + .07 * m), snowK);
  float fire = smoothstep(.1, .17, vL.a) * (1. - smoothstep(.24, .3, vL.a));
#ifndef CONE
  { float out0 = length(vW.xz); fire *= step(${f0(FIRE_FROM - 700)}, out0) * step(out0, ${f0(FIRE_TO + 700)}); } // (only out in the burning ring: between a wood, .5, and open land, 0, the mark passes through .2 as well, and every wood's edge wore ash and slag, and far mountains hung in the haze as dark splinters)
#endif
  float lea = smoothstep(.02, .05, vL.a) * (1. - smoothstep(.08, .1, vL.a)) * step(${f0(LEA_FROM)}, length(vW.xz)); // (the great meadows: grass, however steep: greatMeadows.js)
  // where it is steep, bare rock in its beds (the near ground does the same: terrainMaterial.js)
  float rock = smoothstep(.92, .74, n.y) * (1. - sea) * (1. - smoothstep(.72, .86, min(g.r, min(g.g, g.b)))) * (1. - snowK * smoothstep(.42, .55, n.y)); // (not under snow, but for the sheerest faces)
  rock *= 1. - fire * .9; rock *= 1. - lea;
  // the great mesas past the burning ring (greatMesas.js; only there is desert rock this high): their walls not grey but
  // in thick red, orange and buff beds a few metres deep, streaked dark with desert varnish down from the ledges, as the
  // near ground has them (terrainMaterial.js), so a mesa a few hundred metres off is the same red wall close to
  float gmW = smoothstep(34800., 35600., length(vW.xz)) * smoothstep(42., 70., vW.y) * (1. - fire) * (1. - lea);
  float rn = fbm3(vec2(vW.x + vW.z * .6, vW.y * 1.4 + vW.z * .5) * .16);
  vec3 rockG = mix(vec3(.41, .37, .3), g, .5) * (.72 + .2 * m + (.6 * (rn - .5) + .05 * sin(vW.y * .9 + a * 4.)) * fine); // (broken and mossy, as it is close to: even grey bands ran along it)
  if (gmW > 0.) {
    float bedY = vW.y / 7.5 + tn(vW.xz * .012) * .7, bedN = fract(sin(floor(bedY) * 12.9898 + 3.1) * 43758.5453);
    vec3 bedC = bedN < .4 ? vec3(.7, .33, .2) : bedN < .7 ? vec3(.8, .47, .3) : bedN < .88 ? vec3(.62, .27, .18) : vec3(.86, .66, .48);
    bedC *= .9 + .2 * tn(vec2((vW.x + vW.z) * .08, vW.y * .6));
    float varnish = smoothstep(.58, .86, tn(vec2((vW.x - vW.z) * .22, vW.y * .018))) * fine;
    bedC *= (1. - .42 * varnish) * (.86 + .2 * m);
    rockG = mix(rockG, bedC, gmW);
    rock = max(rock, smoothstep(.86, .6, n.y) * gmW); // (a mesa's walls are rock all the way down to the fallen rock at their foot)
  }
  g = mix(g, rockG, rock);
  g *= 1. + fire * 1.9 * (1. - smoothstep(350., 1700., d)) * (1. - smoothstep(.46, .62, vL.r)) * smoothstep(60., 240., cameraPosition.y - vW.y); // (its cinders glint: as light, from the air, as the ground they go on from; from the ground itself, looking along it, they don't: there the far floor stood out as a bright band beside the dark ground one stands on)
  // the burning ring from the air: slabs of old lava, ash and cinders between them, as sharp as the ground one stands on
  float lava = 0., bank = 0.; vec2 fp = vW.xz; float f2 = 0.;
#ifdef CONE
  if (d < 1400.) { // (past that none of it shows)
#else
  if (fire > .01) {
#endif
    float f0 = 1. - smoothstep(170., 460., d), f1 = 1. - smoothstep(500., 1400., d), n1 = fbm3(fp * .13), big = fbm3(fp * .031 + 40.); f2 = mix(.5, fbm3(fp * .9 + 3.), f0);
    float md = tn(fp * .46 + 11.) * .6 + tn(fp * 1.1 - 6.) * .4, cr = ridge(fp * .19 + n1 * 1.5), cs = ridge(fp * .52 + 9. + n1), slab = smoothstep(.4, .52, fbm3(fp * .052 + 31.) + (f2 - .5) * .2 + (md - .5) * .24 * f1), crack = smoothstep(.86, .97, cr) * f1 * .7 + smoothstep(.86, .97, cs) * f0 * .5;
    vec3 ash = g * (.7 + .3 * n1 + .5 * (f2 - .5) + .2 * big + .85 * (md - .5) * f1) * (1. + (tn(fp * 2.7) - .5) * .7 * f0);
    vec3 old = vec3(.105, .094, .098) * (.62 + .55 * tn(fp * .3 + 5.) + .5 * (f2 - .5)) * (1. + .9 * (md - .5) * f1) * (1. - .85 * min(crack, 1.));
    g = mix(g, mix(ash, old, slab * .85 * (1. - smoothstep(.3, .5, vL.r))), fire * f1);
    float lv = vHot + (f2 - .5) * 3. + (n1 - .5) * 5., w = max(fwidth(lv) * .75, .35); lava = smoothstep(-w, w, lv) * fire; bank = exp(min(lv, 0.) / 5.) * fire * (1. - lava) * step(-38., vHot);
  }
  g = mix(g, g * vec3(.52, .5, .44), mapped * (1. - smoothstep(.2, 1.6, hM.x)) * .7); // (wet and darker along the water, as the near bank: terrainMaterial.js)
  float shade = vSh, nl = max(dot(n, uLDir), 0.);
  if (lea > .01) nl = max(dot(normalize(n + uLDir * .32 * lea), uLDir), 0.);
  if (lea > .01) g *= mix(1., vHeave, lea); // (its waves: leaHeave.js)
  if (lea > .01) { // the nap of the sward, the waves in its tall grass, and the hills' long shadows, as the near ground has them (leaGround.js, leaLight.js)
    g *= 1. + lea * ((leaN(vW.xz * .5) - .5) * .2 * (1. - smoothstep(150., 420., d)) + (leaN(vW.xz * .19) - .5) * .14 * fine);
    if (vHot > .01) { // (combed by the wind as the near ground's is: leaGround.js)
      vec2 D, f = leaLay(vW.xz, D); D += n.xz / max(n.y, .3) * .5; D /= max(length(D), .35);
      float fx = fwidth(f.x), fy = fwidth(f.y), w = leaWave(f, uTime), s0 = leaN(vec2(f.x * .026, f.y * .3)) - .5, s1 = leaN(vec2(f.x * .09 + s0 * .6, f.y * 1.1 + 7.)) - .5;
      s0 *= 1. - smoothstep(.4, 1.1, max(fy * .3, fx * .026)); s1 *= 1. - smoothstep(.4, 1.1, max(fy * 1.1, fx * .09));
      float s2 = (leaN(vec2(f.x * .32 + s1 * .5, f.y * 3.9)) - .5) * (1. - smoothstep(.4, 1.1, max(fy * 3.9, fx * .32))), tuft = (leaN(vec2(f.x * .3 + s2, f.y * 2.2)) - .5) * (1. - smoothstep(.4, 1.1, max(fy * 2.2, fx * .3)));
      vec3 T = normalize(vec3(D.x, .28 - dot(n.xz, D) / max(n.y, .3) + s0 * .8 + s1 * 1.1 + s2 * .7 - .3 * w, D.y));
      g *= mix(vec3(1.), LEA_FAR * (.6 + .62 * w) * (.76 + .36 * leaMound(f)) * (.8 + .5 * leaSheen(T, uLDir, -v)) * (1. + s0 * .3 + s1 * .36 + s2 * .5 + tuft * .5), lea * vHot);
      g = mix(g, vL.rgb * LEA_FOOT * (.8 + .3 * w), uLeaB * lea * vHot * (1. - smoothstep(300., 460., d))); // (what shows between the far blades: leaGround.js)
    }
    if (vHot < -.01) { float q = leaN(vW.xz * 2.7) * .66 + leaN(vW.xz * 1.1 + 9.) * .34, w = smoothstep(.12, .5, max(length(fwidth(vW.xz)), d * .0015)); g = mix(g, vec3(.86, .87, .82), lea * min(-vHot, 1.) * mix(smoothstep(.56, .74, q), .2 + .1 * leaN(vW.xz * .06), w) * (.75 - .35 * smoothstep(200., 700., d))); } // (daisies: white flecks, a whole hillside of them)
    if (uLeaL.w > .001) { vec4 L = textureLod(uLeaMap, vW.xz * uLeaL.x, 0.); shade *= 1. - uLeaL.w * lea * (1. - mix(L.r, L.g, uLeaL.y) * mix(L.b, L.a, uLeaL.y)) * (1. - smoothstep(820., 980., d)); }
  }
  // lit as the near ground's own material is (sky.js light.hemi…, sunLin: the sky's light by which way it faces, and the
  // sun's): it had its own lighter recipe, half as bright again as that on level ground in the sun, which the haze hid
  // from the ground, but from up in the air (gliding over the desert) the land just past the real ground's edge was a
  // dark brown band beside the pale sand
  // dark brown band beside the pale sand. (Woods keep the old one: the trees close by are lit by it too, vegetation.js)
  col = g * mix((mix(uHemiG, uHemiS, n.y * .5 + .5) + uSunL * nl * shade) / .92, uAmb * 1.25 + uSunC * nl * 1.35 * shade, wood); // (/ .92: its colours are laid a little darker, below, for the woods' sake)
  if (fire > .01) { float hot = smoothstep(.5, 1.5, vL.r) * fire; col = mix(col, mix(vec3(.5, .05, .005), vec3(1.12, .4, .05), smoothstep(.25, 1., hot)) * (.75 + .5 * a), smoothstep(0., .45, hot)); }
  if (bank > .01) col += (g * 5. + .02) * vec3(1., .24, .045) * bank * .9; // (its light on the banks)
  if (lava > .001) {
    float wa = tn(fp * .009 + 60.) * 12.6; vec2 fl = vec2(cos(wa), sin(wa)) * uTime * .12; float s1 = 1. - smoothstep(130., 330., d), s2 = 1. - smoothstep(420., 1100., d);
    float h = mix(slagF((fp - fl) * .28, 1.), slagF(fp - fl, s1), s1 * .75); h = mix(.66, h * 1.2 + .03, s2) + exp(-max(vHot, 0.) * .5) * .2;
    col = mix(col, heatF(h), lava);
  }
  col += g * uAmb * .55 * snowK; // (snow in shade is lit by the whole sky: blue-white, never grey)
#ifndef CONE
  if (sea > .01) {
    // the open water: the sky low down thrown back, and the sun's road over it
    vec3 r = normalize(vec3(v.x, abs(v.y) + .03 + (tn(vW.xz * .06 + uTime * .1) - .5) * .05, v.z));
    float fres = .02 + .98 * pow(1. - clamp(-v.y, 0., 1.), 4.) * .72;
    vec4 k = cloudsAt(r);
    vec3 sky = airGlow(vec3(0.), mix(uHorizon, uTop, pow(smoothstep(-.02, .65, r.y), .75)));
    float s = max(dot(normalize(vec3(v.x, 0., v.z)), normalize(vec3(uDir.x, 0., uDir.z) + 1e-4)), 0.);
    float road = pow(s, 160.) * (.35 + tn(vW.xz * .11 + uTime * .5) * tn(vW.xz * .23 - uTime * .4) * 2.6) * smoothstep(.75, .1, uDir.y);
    vec3 w = mix(mix(vec3(.012, .035, .085), vec3(.05, .3, .36), uDay), mix(sky * (1. - k.a) + k.rgb, sky, .3), .1 + .8 * fres) + uSunCol * road * .8;
    // where the map tells how deep it is, as the near water goes over into it: the floor through the water, and the water's skin (landMap.js farSea)
    if (mapped > 0.) w = mix(w, farSea(at, v, d, max(-hM.x, 0.), vL.rgb / .92, vSh), mapped);
    col = mix(col, w, sea);
  }
#endif
  vec3 vv = (viewMatrix * vec4(v, 0.)).xyz;
  col += soundShell(vv * d, uPulseV, uPulseC) + soundShell(vv * d, uPulseV2, uPulseC2);
  // (its haze: the land's own near by, and with distance the sky's at the horizon)
  vec3 far = mix(fogColor, uHorizon * mix(vec3(.9, .95, 1.), vec3(.95, .98, .93), uLeaF.w), .85 * smoothstep(110., 900., d));
  if (uLeaF.w > .003) far = mix(far, uTop, .14 * uLeaF.w * smoothstep(500., 1100., d)); // (the great meadows' last ridges melt into the sky that stands over them)
  vec3 hz = airOver(col, normalize(vv), d, vW.y, far, fogNear, fogFar);
  if (uLeaF.w > .003) hz = leaMist(hz, normalize(vv), d, vW.xz, vW.y, far);
  // snow outshines the air in front of it: a snowfield reads white across many kilometres where rock and grass fade into
  // the haze, so a snowy peak is known for one from afar. The snow is hazed as if it stood half as far
  if (snowK > .01) hz = mix(hz, airOver(col, normalize(vv), d * .5, vW.y, far, fogNear, fogFar), snowK * .85 * (1. - rock) * (1. - smoothstep(1000., 1500., d))); // (nor past where the air closes: snow there hung in the sky in pieces; the bare rock on it is not: hazed half as much as all round it, its faces hung on the far ranges as dark splinters)
  // a great volcano stands out of the haze its land is lost in: a dark shape under its fire, as far off as that is seen
  float mount = fire * smoothstep(80., 200., vW.y);
  if (mount > .01) hz = mix(hz, col, mount * smoothstep(450., 1000., d) * .48 * exp(-d / 4000.));
  // smoke lies over what is too far off to be made out there, in banks that drift; the mountains stand out of it
  if (fire > .01) { float s = tn(vW.xz * .0046 + vec2(uTime * .012, 0.)) * .6 + tn(vW.xz * .013 - vec2(0., uTime * .02)) * .4, k = smoothstep(430., 1250., d + (s - .5) * 520.) * (1. - smoothstep(50., 270., vW.y + (s - .5) * 90.)); hz = mix(hz, mix(fogColor * .72, uHorizon * vec3(.62, .5, .5), .35) * (.72 + .5 * s), k * fire * .84); }
  col = hz;
#ifdef CONE
  gl_FragColor = vec4(col, foot);
#else
  gl_FragColor = vec4(col, 1.);
#endif
}`;

/** by the great falls' cliffs (a drop of thirty metres in a few): a sheet this coarse would lay a ramp of land out in
 *  front of the rock and the falling water. So its corners up on the top, within r metres of the edge, are let down to
 *  the height of the foot below them: the climb is then behind the cliff's own face (wondersView.js), out of sight.
 *  The height of the foot there, or Infinity: no cliff here */
export function behindCliff(x, z, r) {
  const [s, t] = fallsFrame(x, z);
  if (s < -95 || s > 20 || Math.abs(t) > 330) return Infinity;
  const e = rimEdge(t), cw = cliffW(t);
  if (s > e + cw || s < e - r) return Infinity;
  const [fx, fz] = fallsWorld(e + cw * 1.15 + 1, t);
  return sample(fx, fz).h - 0.3;
}

/** one tile of a sheet, as a generator: a few corners at a time (yields so the caller can stop between them). (The
 *  plain sheet is known by its step: createFarland hands in its own copy of it, so asking for SHEETS[0] itself never
 *  matched, and the finer sheets for the burning ring and the mesas were never laid.) */
export function sheetFor(sheet, ti, tj, fine = false) {
  if (sheet.step !== SHEETS[0].step) return sheet;
  const T = sheet.step * sheet.n, cx = (ti + 0.5) * T, cz = (tj + 0.5) * T, r = Math.hypot(cx, cz);
  if (r > FIRE_FROM - T * 0.4 && r < FIRE_TO + T * 0.4) return FIRE_SHEET; // (seen from the air there, streams of lava want a finer one)
  if (mesaVista(cx, cz, T * 0.75) > 0) return fine ? MESA_SHEET : MESA_FAR; // (the great mesas' sheer walls, greatMesas.js, would be pyramids at 24 m: 6 m close by, as for flying, 12 m further)
  if (leaVista(cx, cz, T * 0.75) > 0) return LEA_SHEET; // (the great meadows' folds and ridges, seen across open ground: round at 8 m, not at 24; the far grass stands on just these corners: leaSheet.js)
  return fine ? FINE_SHEET : sheet;
}
export function* tileOf(sheet, ti, tj, fine = false) {
  sheet = sheetFor(sheet, ti, tj, fine);
  const { step, n, sink, shave = 0 } = sheet, hot = new Float32Array((n + 1) * (n + 1)).fill(-40), N = n + 3, W = n + 1; // (a corner more all round, for the slopes at its edges)
  const x0 = ti * n * step, z0 = tj * n * step, h = new Float32Array(N * N), land = new Float32Array(W * W * 4), lift = new Float32Array(W * W), c = [0, 0, 0];
  let hi = -Infinity;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      let x = x0 + (i - 1) * step, z = z0 + (j - 1) * step; if (LOOP.lap) [x, z] = home(x, z); /* (gone round the ring: curl/loop.js) */ const s = sample(x, z), b = biome(s), pics = inTry(x, z), wd = pics || s.bed > 0.3 ? null : s.bloom > 0.5 ? (groveAt(x, z) > 0.35 ? CHERRY : null) : WOOD[b]; // (no tree stands on a sky lens' dry bed: lens.js)
      const sea = s.h < 0.1 && !s.salt && !(s.fire > 0.5); // (the burning ring's red pools: a stain on its floor)
      let y = sea ? -0.4 : s.h - sink, up = sea ? 0 : SAG;
      if (s.lea > 0.5 && !sea) { y = s.h - LEA_SINK; up = LEA_LIFT; } // (there it is laid fine and lies close under the ground: the grass runs on over the edge)
      if (s.gmTop > 0) { y += sink * 0.85 * s.gmTop; up *= 1 - 0.85 * s.gmTop; } // (up on a great mesa's flat top, seen along it from close by: lying lower than the ground, its edge showed as a row of square steps; greatMesas.js)
      const foot = behindCliff(x, z, step * 1.5);
      if (foot < s.h - 3) { y = Math.min(y, Math.max(-1.5, foot)); up = 0; } else if (wd && !sea) { const t = wd[0] * (0.75 + 0.5 * hash2(x, z)); y += t; up += t; }
      h[j * N + i] = y; if (y > hi) hi = y;
      if (i > 0 && j > 0 && i <= W && j <= W) {
        const k = ((j - 1) * W + i - 1) * 4; lift[k / 4] = up;
        if (sea) land[k + 3] = 1; // (its colour: the shore's, below)
        else {
          if (step < 64 && s.fire > 0.5) hot[k / 4] = s.flow > s.lava - 6 ? -40 : s.lava; else LAVA_LOOK.wide = step * 0.72; LAVA_LOOK.rivers = true; groundColor(s, x, z, c, step); LAVA_LOOK.wide = 0; LAVA_LOOK.rivers = false; // (a stream of lava narrower than a step of the sheet still shows: as a glow)
          const tone = wd && b === 'forest' && wd !== CHERRY ? woodTone(x, z) : null; // (which wood: firs, birches or broadleaf)
          if (pics && b !== 'desert' && !(s.fire > 0)) nearLook(s, c); const over = pics && s.h > 1 ? canopyAt(b, s.h, vnoise(x * 0.0035 + 61, z * 0.0035 - 14)) : 0, deep = over > 0.6; // (where the far woods' trees stand on it, farWood.js: the ground under them, in their shade, as the near ground is: terrainMaterial.js vS)
          for (let q = 0; q < 3; q++) land[k + q] = wd ? c[q] * 0.25 + wd[q + 1] * 0.8 * (tone ? tone[q] : 1) : c[q] * 0.92 * (deep ? FLOOR[q] : 1 - 0.34 * over);
          if (s.lea > 0.5) { const ds = leaDaisy(x, z, s); hot[k / 4] = ds > 0.12 ? -ds : s.wind; for (let q = 0; q < 3; q++) land[k + q] = c[q] * LEA_FAR[q]; }
          else if (hot[k / 4] === -40 && x * x + z * z > 1.444e9) hot[k / 4] = 0; // (out there it says wind and daisies, not how far the lava is)
          land[k + 3] = s.fire > 0.5 ? 0.2 : wd ? -1 : s.lea > 0.5 ? 0.07 : 0; // (.07: the great meadows; .2: the burning ring, volcano.js: dark rock, and what is over 1 in it glows)
        }
      }
    }
    yield;
  }
  // between a corner in the water and one up on the bank lies bank, not water standing on end: the corner in the water
  // has the colour of the land beside it (the water itself is the shader's)
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 4; if (land[k + 3] !== 1) continue;
    let m = 0, a = 0, b = 0, d = 0;
    for (let v = Math.max(0, j - 1); v <= Math.min(W - 1, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(W - 1, i + 1); u++) { const q = (v * W + u) * 4; if (land[q + 3] !== 1) { m++; a += land[q]; b += land[q + 1]; d += land[q + 2]; } }
    land[k] = m ? a / m : 0.6; land[k + 1] = m ? b / m : 0.56; land[k + 2] = m ? d / m : 0.42;
  }
  const pos = new Float32Array(W * W * 3), nrm = new Float32Array(W * W * 3);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 3, q = (j + 1) * N + i + 1;
    // (a single corner standing up out of all those round it would be a spike here, where the land has a round bank: let half down;
    // not on the tile's edge, where it has to meet its neighbour, which may be laid finer and so would let it down otherwise)
    const round = (h[q - 1] + h[q + 1] + h[q - N] + h[q + N]) / 4, up = shave && land[(j * W + i) * 4 + 3] !== 1 && i > 0 && j > 0 && i < n && j < n ? Math.min(4, Math.max(0, h[q] - round) * shave) : 0;
    pos[k] = i * step; pos[k + 1] = h[q] - up; pos[k + 2] = j * step;
    const nx = h[q - 1] - h[q + 1], nz = h[q - N] - h[q + N], l = Math.hypot(nx, 2 * step, nz);
    nrm[k] = nx / l; nrm[k + 1] = 2 * step / l; nrm[k + 2] = nz / l;
  }
  // (the finer one's edges as its neighbours have them, that lie twice as coarse: no gap between)
  if (sheet === FIRE_SHEET || sheet === MESA_SHEET || sheet === MESA_FAR || sheet === FINE_SHEET || sheet === LEA_SHEET) { // (every 24 m along its edges, as its neighbours of the plain sheet have it; between, straight from one to the next)
    const R = SHEETS[0].step / step;
    for (const [o, d, a, c] of [[0, 1, 0, -1], [n * W, 1, 0, 1], [0, W, -1, 0], [n, W, 1, 0]]) for (let i = 0; i < n; i++) {
      if (sheet === LEA_SHEET && sheetFor(SHEETS[0], ti + a, tj + c, fine) === LEA_SHEET) break; // (its neighbour is as fine)
      const b = i - (i % R); if (b === i) continue;
      const t = (i - b) / R, ya = pos[(o + b * d) * 3 + 1], yb = pos[(o + (b + R) * d) * 3 + 1];
      pos[(o + i * d) * 3 + 1] = ya + (yb - ya) * t;
    }
  }
  return { x0, z0, pos, nrm, land, lift, hot, hi, n };
}

const INDEX = new Map();
function indexOf(n) {
  if (INDEX.has(n)) return INDEX.get(n);
  const W = n + 1, a = new Uint16Array(n * n * 6); let o = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * W + i; a[o++] = p; a[o++] = p + W; a[o++] = p + 1; a[o++] = p + 1; a[o++] = p + W; a[o++] = p + W + 1; }
  const at = new THREE.BufferAttribute(a, 1); INDEX.set(n, at); return at;
}

export function createFarland(scene, env, world) {
  const S = env.skyUniforms;
  const group = new THREE.Group(); group.name = 'far-land'; scene.add(group);
  // which squares of real ground stand just now (chunks.js streams them), sixteen by sixteen, wrapped round
  const ready = new Uint8Array(256), tReady = new THREE.DataTexture(ready, 16, 16, THREE.RedFormat, THREE.UnsignedByteType); tReady.needsUpdate = true;
  let readySig = -1, readyT = 0;
  // (only the squares near the eye: some may be made ahead at a place far off, where a tornado will drop you — main.js
  // tornadoStep — and in sixteen by sixteen those would stand for squares down here that are not there)
  const by = (c, px, pz) => Math.abs((c.cx + 0.5) * CHUNK - px) < CHUNK * 8 && Math.abs((c.cz + 0.5) * CHUNK - pz) < CHUNK * 8;
  function markReady(px, pz) {
    let sig = world.chunks.size; for (const c of world.chunks.values()) if (!c.ahead && !c.cut && by(c, px, pz)) sig = (Math.imul(sig, 31) + c.cx * 7919 + c.cz) | 0;
    if (sig === readySig) return;
    readySig = sig; ready.fill(0);
    for (const c of world.chunks.values()) if (!c.ahead && !c.cut && by(c, px, pz)) ready[(c.cz & 15) * 16 + (c.cx & 15)] = 255;
    tReady.needsUpdate = true;
  }
  const shared = {
    tReady: { value: tReady },
    uAmb: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uLDir: { value: new THREE.Vector3(0, 1, 0) },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 60 }, fogFar: { value: 190 }, uSunCol: env.waterUniforms.uSunCol, uTime: S.uTime, uHemiS: { value: new THREE.Color() }, uHemiG: { value: new THREE.Color() }, uSunL: { value: new THREE.Color() },
    uTop: S.uTop, uHorizon: S.uHorizon, uDir: S.uDir, uDay: S.uDay, uCloudMap: S.uCloudMap, ...AIR, ...LAND_MAP,
  };
  const sheets = SHEETS.map((sh) => {
    const inner = { value: new THREE.Vector4() };
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uInner: inner }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }); // (its underside too: where a hollow lets you look in under it, there is ground and not the sky)
    return { ...sh, size: sh.step * sh.n, inner, mat, tiles: new Map(), at: null };
  });
  let job = null, want = [], budget = 1.1, on = true, into = group;

  function plan(px, pz) {
    want = [];
    for (const sh of sheets) {
      const reach = sh.reach + (LOOP.on && sh === sheets[0] ? 72 : 0), T = sh.size, ci = Math.floor(px / T), cj = Math.floor(pz / T), r = Math.ceil(reach / T); // (curled up: a little further, out of view, so that a slow phone has them in time)
      const near = (i, j) => Math.hypot(Math.max(0, i * T - px, px - (i + 1) * T), Math.max(0, j * T - pz, pz - (j + 1) * T)); // m to the tile's nearest edge
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const ti = ci + i, tj = cj + j, d = near(ti, tj);
        if (d >= reach) continue;
        const t = sh.tiles.get(ti + ',' + tj);
        const wood = sh === sheets[0] && inTry((ti + 0.5) * T, (tj + 0.5) * T), IN = wood ? 560 : FINE_IN, OUT = wood ? 760 : FINE_OUT; // (under the far woods the land is finer further out: each tree stands on it)
        const close = sh === sheets[0] && (high || wood || sheetFor(sh, ti, tj, false) === MESA_FAR); // (finer close by: up in the air, and always among the great mesas)
        if (!t) { want.push({ sh, ti, tj, d: d + (sh === sheets[0] ? 0 : 200), fine: close && d < IN }); continue; }
        // (the plain sheet's nearest tiles are laid again finer; once well past, coarse again: the old one stays till the new one is done)
        const fine = t.fine ? d < OUT : close && d < IN;
        if (sh === sheets[0] && fine !== t.fine && sheetFor(sh, ti, tj, fine) !== sheetFor(sh, ti, tj, t.fine)) want.push({ sh, ti, tj, d: d + (fine ? 0 : 400), fine });
      }
      for (const [key, t] of sh.tiles) if (near(t.ti, t.tj) > sh.reach + T * 0.75) { into.remove(t.mesh); t.mesh.geometry.dispose(); sh.tiles.delete(key); }
    }
    want.sort((a, b) => b.d - a.d); // (taken from the end: the nearest first)
  }
  function finish(q, r) {
    const { sh, ti, tj } = q, key = ti + ',' + tj, old = sh.tiles.get(key);
    if (old) { if (old.fine === !!q.fine) return; into.remove(old.mesh); old.mesh.geometry.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 3)); geo.setAttribute('aLand', new THREE.BufferAttribute(r.land, 4)); geo.setAttribute('aLift', new THREE.BufferAttribute(r.lift, 1));
    geo.setAttribute('aHot', new THREE.BufferAttribute(r.hot, 1)); geo.setIndex(indexOf(r.n));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(sh.size / 2, r.hi / 2, sh.size / 2), sh.size * 0.72 + Math.max(0, r.hi));
    const mesh = new THREE.Mesh(geo, sh.mat);
    mesh.position.set(r.x0, 0, r.z0); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.renderOrder = 850; // (after the near world: most of it is hidden behind that)
    into.add(mesh); sh.tiles.set(key, { ti, tj, mesh, fine: !!q.fine }); if (into === group && api.laid) api.laid(mesh);
  }
  /** is every tile the finer sheet wants within r metres there? (the coarse one only steps back once it is) */
  function covered(px, pz, r) {
    const sh = sheets[0], T = sh.size;
    for (let j = Math.floor((pz - r) / T); j <= Math.floor((pz + r) / T); j++) for (let i = Math.floor((px - r) / T); i <= Math.floor((px + r) / T); i++) if (!sh.tiles.has(i + ',' + j) && Math.hypot(Math.max(0, i * T - px, px - (i + 1) * T), Math.max(0, j * T - pz, pz - (j + 1) * T)) < r) return false;
    return true;
  }
  let planAt = null, high = false, highT = 0, loopV = LOOP.v, staged = null;
  function work(ms) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      if (!job) { const q = want.pop(); if (!q) break; job = { q, it: tileOf(q.sh, q.ti, q.tj, q.fine) }; }
      const r = job.it.next();
      if (r.done) { finish(job.q, r.value); job = null; }
    }
  }
  const away = () => { for (const sh of sheets) { for (const t of sh.tiles.values()) { group.remove(t.mesh); t.mesh.geometry.dispose(); } sh.tiles.clear(); } };
  const api = {
    /** told of every tile as it is laid, before it is first drawn (curl/index.js) */ laid: null,
    group, materials: sheets.map((s) => s.mat), /** its uniforms, for what is drawn to match it (ocean.js) */ shared, ready: shared.tReady,
    /** the same for a great volcano's own mountain (volcanoFar.js): it steps back where the finer sheet lies, as the coarse one does; uShow: how much of it shows */
    coneMaterial: () => new THREE.ShaderMaterial({ defines: { CONE: '' }, uniforms: { ...shared, uInner: sheets[1].inner, uShow: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true }),
    /** testing aid: tiles laid, tiles still to come */
    get state() { let fine = 0; for (const t of sheets[0].tiles.values()) if (t.fine) fine++; return { near: sheets[0].tiles.size, far: sheets[1].tiles.size, fine, high, waiting: want.length + (job ? 1 : 0) }; },
    setOn(v) { on = v; group.visible = v; },
    /** the far land as it truly lies round (px, pz), made ready out of sight while the ring still stands (curl/loop.js; chunks.js stage). True once it is all there */
    stage(px, pz, ms) {
      const S = staged ||= { tiles: sheets.map(() => new Map()), into: new THREE.Group(), want: [], job: null, at: null }, own = [sheets.map((s) => s.tiles), into, want, job];
      sheets.forEach((s, i) => { s.tiles = S.tiles[i]; }); into = S.into; want = S.want; job = S.job;
      try { as(FLAT, () => { if (!S.at || Math.hypot(px - S.at[0], pz - S.at[1]) > 90) { S.at = [px, pz]; job = null; plan(px, pz); } work(ms); }); S.want = want; S.job = job; } finally { sheets.forEach((s, i) => { s.tiles = own[0][i]; }); [, into, want, job] = own; }
      return !S.want.length && !S.job;
    },
    swap() { const S = staged; staged = null; loopV = LOOP.v; if (!S) return; away(); sheets.forEach((s, i) => { s.tiles = S.tiles[i]; }); group.add(...S.into.children); want = []; job = null; planAt = null; readySig = -1; readyT = 0; },
    unstage() { if (staged) for (const m of staged.into.children) m.geometry.dispose(); staged = null; },
    /** call every frame, after the sky is set. L: env.light; ms: how long it may work on new tiles this frame */
    update(px, pz, L, ms = budget, camY) {
      if (!on) return;
      if (camY !== undefined && ++highT > 20) { highT = 0; const up = camY - Math.max(0, sample(px, pz).h), h = high ? up > FINE_DOWN : up > FINE_UP; if (h !== high) { high = h; planAt = null; } } // (how high over the ground: a few times a second)
      if (loopV !== LOOP.v) { loopV = LOOP.v; if (LOOP.all === LOOP.v) { planAt = null; job = null; away(); } } // (put back from round the ring: laid anew)
      if (!planAt || Math.hypot(px - planAt[0], pz - planAt[1]) > (LOOP.on ? 24 : 90)) { planAt = [px, pz]; plan(px, pz); } // (curled up, its outer rim hangs in plain view overhead: the next tiles are asked for sooner)
      work(ms);
      const f = scene.fog;
      if (f) { shared.fogColor.value.copy(f.color); shared.fogNear.value = f.near; shared.fogFar.value = f.far; }
      shared.uAmb.value.copy(L.amb); shared.uSunC.value.copy(L.sun); if (L.hemiSky) { shared.uHemiS.value.copy(L.hemiSky); shared.uHemiG.value.copy(L.hemiGround); shared.uSunL.value.copy(L.sunLin); } shared.uLDir.value.copy(S.uDir.value);
      if (world && (readyT ^= 1)) markReady(px, pz);
      // the coarse sheet steps back where the finer one is, once it is all there
      // (a circle, as the finer one's reach is: a square's corners lay past that, so in more than half the places it was never "all there", and the
      // coarse land stood up through the fine as pale smooth slopes. 95: how far you may walk before the next tiles are asked for)
      const r = sheets[0].reach - 95;
      if (covered(px, pz, r)) sheets[1].inner.value.set(px, pz, r, 0); else sheets[1].inner.value.set(0, 0, 0, 0);
    },
  };
  return api;
}
export const FAR_SHADERS = { vert: () => VERT, frag: () => FRAG }; // (for the GLSL check: tools/lens-glsl-check.mjs)
