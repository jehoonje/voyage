// The land curling up over one's head (말려 올라가는 땅), on the ordinary map: in the blossom hills of an afternoon (index.js).
//
// The rolled autumn land (../roll/bend.js) was built to be bent: each of its materials knows how. Home has some 126 shaders in
// 58 files that don't. So here the bend is put into all of them at once, at the one door they all go through: the WebGL
// context's shaderSource. Every vertex shader that places things with the camera's projection gets a few lines after its own
// main: from where it put the corner on the screen, back to where that is before the camera (exact: only the projection is
// undone), turned about the tube's axis, and on to the screen again. The sky's own things (drawn at the far plane), pictures
// laid over the whole screen, and the sun's shadow maps are left as they are: the light and its shadows stay those of the flat land.
//
// How far it is bent lies in one small buffer all programs read (a uniform block: binding 0, which is every block's own when
// nobody says otherwise, and three uses none), written when it changes. While it is 0 the lines are passed over and the corner is
// where its own main put it, to the last bit; the far land's own shader is left as it is and a second one, which reads the
// land's picture, takes its place only while the land is up (dress, below).
//
//   d   metres to the side of whoever stands there, across the way they faced when it began
//   k   1 / the tube's radius: 0 flat. What lies d to the side goes d·k radians round; at half a turn the two sides meet
//       overhead, and what is further off than that is folded away in the seam (there it is seen edge on: nothing)
import * as THREE from 'three';
import { CHUNK } from '../reach.js';
import { BLOSSOM } from '../blossom.js';
import { CLOUD_LOOKUP } from '../cloudSea.js';
import { HEAVE, HEAVE_GLSL, drawnUp, LIFT, N } from '../leaHeave.js';

/** what stands up more than CAP of the radius toward the axis is pressed together there (a mountain opposite would reach down through one); up to SOFT of that untouched */
const CAP = 0.62, SOFT = 0.35, SEAM = 0.84, OVER = 0.13; // (OVER: joined, a thing on the seam goes on this much past it: more than a triangle of the coarse sheet)
/** m: a side of the picture of the land laid out round one (bake.js) */
export const SIDE = 54, SPAN = SIDE * CHUNK;
/** R: the tube's radius (m; index.js says); end: where the land gives out into the sky (m from one: the coarse sheet lies a little further, ../farland.js) */
export const RING = { R: 244, end: 1280, veil: 1 };
/** the two as the shaders know them */
export const ringGLSL = () => `#define CU_R ${RING.R.toFixed(1)}\n#define CU_END ${RING.end.toFixed(1)}\n#define CU_VEIL ${RING.veil.toFixed(2)}\n`;
export const BEND = { k: 0, x: 0, y: 0, z: 0, sx: 1, sz: 0, C: 0, join: 0 }; // (join: 0 the land goes up into the open sky at the very top … 1 its two sides, one and the same land there, run on into each other (index.js); sx, sz: which way is "to the side"; C: m round, once the ring is closed upon itself (loop.js), 0 while it isn't: a thing C further on is drawn where one stands)

export const CURL_GLSL = /* glsl */ `
float cuFar = 0.; // (1: the far land's sheets, which always run on a little past the seam and are cut there dot by dot)
layout(std140) uniform CurlB { vec4 cuO, cuU, cuS, cuC, hvA, hvB, hvX, hvZ, hvC; }; // where one stands and k; up and the seam (m); to the side and the cap (m): as the camera sees them; m round, or 0, and how far joined at the top. hv…: the great meadows' waves (../leaHeave.js): its A and B; the map's two ways as the camera sees them, and how far the eye is carried up
${HEAVE_GLSL}vec3 curlV(vec3 v){
  vec3 r = v - cuO.xyz; float k = cuO.w, d = dot(r, cuS.xyz), y = dot(r, cuU.xyz), m = cuU.w * (1. + ${OVER} * max(cuC.y, cuFar)), D = clamp(d, -m, m), a = D * k, t = abs(D) / cuU.w, c = cuS.w, s = c * ${SOFT};
  float Y = y > s ? s + (y - s) / (1. + (y - s) / (c - s)) : y; Y = mix(y, Y, smoothstep(.0, .7, abs(a))) * (1. - smoothstep(${SEAM}, 1., t) * (1. - cuC.y));
  float h = a * .5, sh = sin(h), ch = cos(h), sc = abs(h) < 1e-3 ? 1. : sh / h;
  return v + cuS.xyz * (D * ch * sc - Y * 2. * sh * ch - d) + cuU.xyz * (D * sh * sc + Y * (1. - 2. * sh * sh) - y);
}
`;
/** the same in JS, on the flat map: (x, y, z) to where it is drawn. Returns how far to the side it was */
export function curled(x, y, z, out, whole = true) {
  const { k, sx, sz } = BEND; if (whole && BEND.C) { const n = Math.round(((x - BEND.x) * sx + (z - BEND.z) * sz) / BEND.C) * BEND.C; x -= n * sx; z -= n * sz; }
  const d = (x - BEND.x) * sx + (z - BEND.z) * sz, lim = seam(k), m = lim * (1 + OVER * BEND.join), D = Math.max(-m, Math.min(m, d)), a = D * k, t = Math.abs(D) / lim, c = CAP / Math.max(k, 1e-6), s = c * SOFT, Y0 = y - BEND.y;
  const st = (p, q, v) => { const u = Math.min(1, Math.max(0, (v - p) / (q - p))); return u * u * (3 - 2 * u); };
  let Y = Y0 > s ? s + (Y0 - s) / (1 + (Y0 - s) / (c - s)) : Y0; Y = (Y0 + (Y - Y0) * st(0, 0.7, Math.abs(a))) * (1 - st(SEAM, 1, t) * (1 - BEND.join));
  const h = a / 2, sh = Math.sin(h), ch = Math.cos(h), sc = Math.abs(h) < 1e-4 ? 1 : sh / h, X = D * ch * sc - Y * Math.sin(a);
  out.set(x + sx * (X - d), BEND.y + D * sh * sc + Y * Math.cos(a), z + sz * (X - d)); return d;
}
export const seam = (k) => Math.min(1e5, Math.PI / Math.max(k, 1e-6));

/* ---------- into every shader ---------- */
const PLACES = /projectionMatrix\s*\*/, SKY = /gl_Position\.z\s*=\s*gl_Position\.w\s*\*|\.xyww/, MAIN = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)/;
/** where the two sides meet overhead, as long as they are two lands that never lay side by side (on the way up and down, and in the trial): they give way to the open sky there, by wisps, and the
 *  sky's own clouds (../cloudSea.js), which stood up there before and drift on as they did, lie before whatever has risen to where they are.
 *  Nothing comes or goes for it: the land goes up into the sky that is there. For the far land and the crowns on it alike.
 *  c: the colour there, hazed; w: which way one looks; seam: how near the join (0 … 1); y: how high it is drawn (m); q: where */
export const CURL_SKY = /* glsl */ `
#ifndef CLOUDS_KNOWN
${CLOUD_LOOKUP}
#endif
float csN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
uniform float uCurlT;
vec3 curlSky(vec3 c, vec3 w, float seam, float y, vec2 q){
  float up = smoothstep(CU_R * .86, CU_R * 1.93, y), n = csN(q * .0065 + uTime * .006) * .5 + csN(q * .019 - uTime * .01) * .3 + csN(q * .055) * .2, open = smoothstep(.0, .2, seam + (n - .5) * .3 - .72) * (1. - uCurlT); up *= 1. - uCurlT * CU_VEIL;
  if (up + open < .002) return c;
  vec3 s = mix(uHorizon, uTop, pow(smoothstep(-.02, .65, w.y), .75));
  c = mix(c, s, open); vec4 k = cloudsSoft(w) * max(open, up); return c * (1. - k.a) + k.rgb;
}`;
/** what is changed in the far land's own shader (../farland.js; tools/curl-test.mjs sees that each line is still there). FAR_VERT: its corners take
 *  their height from the land's picture (bake.js), the sea's floor sinking under the near water */
export const LIT = 'uCurlB.z * (1. - smoothstep(1160., 1250., max(abs(vW.x - uCurlB.x), abs(vW.z - uCurlB.y)))) * textureLod(tCurlV, (vW.xz + uCurlF) / ' + SPAN + '., 0.).r'; // how far the picture counts here: not where it isn't worked out yet (bake.js there)
export const FAR_VERT = [
  ['attribute float aLift;', 'uniform vec4 uCurlB; uniform vec3 uCurlW; uniform vec2 uCurlF; uniform sampler2D tCurlH, tCurlV;\nattribute float aLift;'],
  // (the clouds' shadows too go by the place on the map: TWO, below)
  ['  vSh = 1. - uCloudA.w * smoothstep(0., .13, cloudField(wp.xz + uCloudB.xy * (uCloudB.z - wp.y)) - uCloudA.z - .02);', `  vSh = 1. - uCloudA.w * smoothstep(0., .13, cloudField(wp.xz + uCloudB.xy * (uCloudB.z - wp.y)) - uCloudA.z - .02);
  if (uCurlW.z > 0.) { float cw = dot(wp.xz - uCurlB.xy, uCurlW.xy) / dot(uCurlW.xy, uCurlW.xy) * 2., cx = .5 * uCurlW.z * smoothstep(.88, 1., abs(cw)); if (cx > .002) vSh = mix(vSh, 1. - uCloudA.w * smoothstep(0., .13, cloudField(wp.xz - uCurlW.xy * sign(cw) + uCloudB.xy * (uCloudB.z - wp.y)) - uCloudA.z - .02), cx); }`],
  ['  vW = wp.xyz;', `  vW = wp.xyz; { float kk = ${LIT}; if (kk > 0.) { float hh = textureLod(tCurlH, (wp.xz + uCurlF) / ${SPAN}., 0.).r; wp.y = mix(wp.y, hh < 0. ? max(hh, -2.6) - .7 : hh - .7, kk); } }\n  vW = wp.xyz;`],
];
export const FAR_AIR = [
  // (it reaches a few metres in under the real ground: stood up before one, the hand's breadth between the two was a crack along every square)
  ['if (texelFetch(tReady, ch & 15, 0).r > .5 && all(', `vec4 cuE = vec4(floor((vW.xz - 5.) / ${CHUNK}.), floor((vW.xz + 5.) / ${CHUNK}.)); ivec4 cuI = ivec4(cuE) & 15;
  if (min(min(texelFetch(tReady, cuI.xy, 0).r, texelFetch(tReady, cuI.zw, 0).r), min(texelFetch(tReady, cuI.xw, 0).r, texelFetch(tReady, cuI.zy, 0).r)) > .5 && all(`],
  ['varying vec4 vL;', 'varying vec4 vL; vec4 cuL; vec4 cuV(){ return vL; }\n#define vL cuL\nuniform vec4 uCurlB; uniform vec2 uCurlF; uniform float uCoarse; uniform sampler2D tCurlC, tCurlH, tCurlV;'],
  // the colour, the shore, the wood and the slope from the picture, at this very dot
  ['  vec3 n = normalize(vN), col;', `  vec3 n = normalize(vN), col; cuL = cuV(); /* the blossom hills: their groves further off than the picture reaches lie pink in the open light, not as a wood's shade */ float cuB = uCurlB.z * (1. - smoothstep(${BLOSSOM.r + 200}., ${BLOSSOM.r + 500}., mix(distance(vW.xz, vec2(${BLOSSOM.x}., ${BLOSSOM.z}.)), distance(vW.xz - cuW, vec2(${BLOSSOM.x}., ${BLOSSOM.z}.)), cuX))); cuL.rgb = mix(cuL.rgb, vec3(.36, .47, .2) + (cuL.rgb - vec3(.36, .47, .2)) * vec3(.78, .42, .74), cuB * smoothstep(-.1, .2, cuL.b - cuL.g + .1)); float cuK = ${LIT}, cuH = 9.; vec4 cuT = vec4(0.);
  float cuR = distance(vW.xz, uCurlB.xy); if (uCurlB.z > 0. && (uCoarse > .5 ? cuR < uCurlB.w - 24. || (cuR > CU_END + 18. && uCurlB.z > .99) : cuR > uCurlB.w)) discard; // (the fine sheet up to there; from there on the coarse one, which fades into the sky and is drawn after it)
  if (cuK > .002) {
    vec2 q = (vW.xz + uCurlF) / ${SPAN}.; const float e = 5. / ${SPAN}.; cuT = textureLod(tCurlC, q + (vec2(tn(vW.xz * .21), tn(vW.xz * .21 + 71.)) + vec2(tn(vW.xz * .53 + 9.), tn(vW.xz * .53 + 33.)) * .6 - .8) * 9. / ${SPAN}., 0.); cuH = textureLod(tCurlH, q, 0.).r;
    vec3 m = normalize(vec3(textureLod(tCurlH, q - vec2(e, 0.), 0.).r - textureLod(tCurlH, q + vec2(e, 0.), 0.).r, 10., textureLod(tCurlH, q - vec2(0., e), 0.).r - textureLod(tCurlH, q + vec2(0., e), 0.).r));
    n = normalize(mix(n, m, cuK)); cuL.rgb = mix(cuL.rgb, cuT.rgb, cuK); cuH += ((tn(vW.xz * .16) - .5) * .7 + (tn(vW.xz * .47 + 3.) - .5) * .4) * exp(-abs(cuH) * .9);
  }`],
  ['  float fine = 1. - smoothstep(500., 1800., d);', `  { float w = max(fwidth(cuH), .05), s = 1. - smoothstep(-w, w, cuH); sea = mix(sea, s, cuK); wood = mix(wood, smoothstep(.25, .75, cuT.a) * (1. - s), cuK); wood *= 1. - cuB; }
  float fine = 1. - smoothstep(500., 1800., d);`],
  // (rock where the bank is truly sheer, and not under a wood: it was in every triangle that went down to a shore)
  ['  rock *= 1. - fire * .9;', '  rock *= 1. - fire * .9; rock *= 1. - cuK * (1. - smoothstep(.86, .62, n.y) * (1. - .85 * wood) * smoothstep(1.5, 5., cuH));'],
  // looked down on, water is not a mirror: its own colour, pale over the sand, dark where it is deep, white along the shore
  ['    col = mix(col, w, sea);', `    if (cuK > .002) {
      float ndv = abs(dot(normalize(vCurl), normalize(vCuUp))), F = .02 + .98 * pow(1. - ndv, 5.), deep = max(-cuH, 0.), rip = tw(.09, uTime * .25) * .5 + tw(.31, -uTime * .4) * .5;
      vec3 lit = (uHemiS + uSunL * max(uLDir.y, .15)) / .92, body = mix(cuT.rgb * vec3(.62, .95, .9), mix(vec3(.07, .34, .36), vec3(.02, .15, .23), smoothstep(1.5, 8., deep)), smoothstep(0., 1.9, deep)) * (.86 + .28 * rip);
      float lap = smoothstep(.62, .0, abs(deep - .32 - .22 * sin(uTime * .7 + tn(vW.xz * .02) * 12.))) * smoothstep(.42, .7, tw(.55, uTime * .1));
      w = mix(w, mix(body * lit, sky, F * .8) + lit * lap * .4, cuK);
    }
    col = mix(col, w, sea);`],
  ['vec3 vv = (viewMatrix * vec4(v, 0.)).xyz;', 'vec3 vv = normalize(vCurl); float dC = length(vCurl), yC = uAirUp.w + dot(vCurl, uAirUp.xyz);'],
  // (lost in the haze high up, it takes the sky's colour there, not the horizon's)
  ['.85 * smoothstep(110., 900., d));', `.85 * smoothstep(110., 900., dC)); float hC = dot(vv, uAirUp.xyz);
  far = mix(far, mix(uHorizon, uTop, pow(smoothstep(-.02, .65, hC), .75)), smoothstep(.0, .12, hC) * uCurlB.z);`],
  ['airOver(col, normalize(vv), d, vW.y, far', 'airOver(col, vv, dC, yC, far'],
  ['airOver(col, normalize(vv), d * .5, vW.y, far', 'airOver(col, vv, dC * (.5 + .4 * step(.0001, vSeam)), yC, far'],
  // (toward the sheet's end it lets the sky through, its clouds, stars and northern lights: no edge. soften, below)
  ['  gl_FragColor = vec4(col, 1.);', '  gl_FragColor = vec4(col, 1. - min(1., uCurlB.z * 8.) * smoothstep(uCurlB.w, CU_END, cuR));'],
  // (along every shore its a goes 0 … 1 through the burning ring's own .2: from the ground a hair of a line, from right above a dark ring round each water)
  ['(1. - smoothstep(.24, .3, vL.a));', '(1. - smoothstep(.24, .3, vL.a)) * step(28000., length(vW.xz));'],
  // (and seen from right above, close by, open land wants its tufts and patches: from the ground they lie too flat to tell)
  ['  float fire = smoothstep(.1, .17, vL.a)', `  if (vSeam > .0001) { float up1 = 1. - smoothstep(300., 900., d); g *= mix(1., (.62 + .3 * tn(vW.xz * .017 + 30.) + .34 * tn(vW.xz * .41) * up1 + .16 * tn(vW.xz * 1.3 + 5.) * up1), (1. - wood) * (1. - snowK)); }
  float fire = smoothstep(.1, .17, vL.a)`],
  // (and up there it is lost in the sky: CURL_SKY)
  ['  col = hz;', '  col = curlSky(hz, normalize(vDrawn - cameraPosition), vSeam, yC, vDrawn.xz);'],
  ['  vec3 n = normalize(vN), col;', '  if (vSeam > 1.012) discard;\n  vec3 n = normalize(vN), col;'], // (joined: past the top it is the other side's; a few metres over, so that no crack is left where the two sheets' corners fall otherwise)
  ['void main(){', `#define CLOUDS_KNOWN\n${CURL_SKY}\nvoid main(){`],
];
/** the near water (../ocean.js), a plane of its own 700 m across, gives way to the far land's sea well before its coarse rim: the two lay
 *  within a hand's breadth of each other there, and once bent took turns in stripes. And from where the real ground ends it is closed: a river's bed,
 *  cut off there, left a gap under the far sheet, which steps over it, and through that and the water one saw the sky below the land */
export const NEAR_SEA = ['* smoothstep(-.02, .35, thick));', `* smoothstep(-.02, .35, thick));
  if (uCurlB.z > 0.) { float cw = distance(vWorld.xz, cameraPosition.xz); gl_FragColor.a = mix(gl_FragColor.a, 1., uCurlB.z * smoothstep(60., 95., cw)) * (1. - uCurlB.z * smoothstep(165., 280., cw)); }`];
/** and what it throws back goes by how it is drawn, a wall one looks up at, not by the flat mirror it is: far off that threw back a low red sun in one bright wedge */
export const NEAR_EYE = ['  vec3 v = normalize(cameraPosition - vWorld);', `  vec3 v = normalize(cameraPosition - vWorld);
  if (uCurlS.z > 0.) { float cd = dot(vWorld.xz - cameraPosition.xz, uCurlS.xy), ca = min(abs(cd) * uCurlS.z * .5, 1.5), cg = cd < 0. ? 1. : -1., cq = cg * dot(v.xz, uCurlS.xy), cn = cq * cos(ca) - v.y * sin(ca); v.xz += uCurlS.xy * cg * (cn - cq); v.y = v.y * cos(ca) + cq * sin(ca); }`];
/** joined at the top, the land either side of the line is one and the same, but the grain and tufts the shader strews over it go by the place on the map,
 *  and stepped there: over the last stretch before it either side passes into the mean of the two */
const GRAIN = /\btn\(vW\.xz \* ([\d.]+)((?: [+] [\d.]+)?)\)/g, TWO = `uniform vec3 uCurlW; vec2 cuW; float cuX;
float tw(float f, float o){ float n = tn(vW.xz * f + o); return cuX > .002 ? mix(n, tn((vW.xz - cuW) * f + o), cuX) : n; }
void main(){ cuX = .5 * uCurlW.z * smoothstep(.88, 1., vSeam); cuW = uCurlW.xy * sign(dot(vW.xz - uCurlB.xy, uCurlW.xy));`;
/** the ink line round a figure (character.js, iglooShape.js) is pushed out so many dots of the screen by how far off its corner is. That has to be how far
 *  off it is drawn: someone a ring's length on along the map, drawn close by, stood in a dome of ink (jehoon, Dec 30). So it is pushed out after the bend, the way its side faces then */
const INK = 'gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w;';
export function bentSource(src) {
  if (!src.startsWith('#version 300 es')) return src;
  if (src.includes('gl_FragCoord') || !src.includes('gl_Position')) { // (a fragment shader)
    if (src.includes('uSeaGlow') && src.includes(NEAR_SEA[0])) return src.replace(NEAR_SEA[0], NEAR_SEA[1]).replace(NEAR_EYE[0], () => NEAR_EYE[1]).replace('uniform float uL,', 'uniform vec4 uCurlB; uniform vec3 uCurlS;\nuniform float uL,');
    if (!src.includes('CURLED')) return src; // (the far land's second shader: dress)
    for (const [a, b] of FAR_AIR) src = src.replace(a, () => b); { const i = src.indexOf('void main(){'); src = src.slice(0, i) + TWO + src.slice(i + 12).replace(GRAIN, (_, f, o) => `tw(${f}, ${o ? o.slice(3) : '0.'})`); }
    return src.replace('// CURLED', () => ringGLSL()).replace(MAIN, 'in vec3 vCurl, vDrawn, vCuUp; in float vSeam;\nvoid main()');
  }
  if (!PLACES.test(src.replace('uniform mat4 projectionMatrix;', '')) || SKY.test(src) || !MAIN.test(src)) return src;
  const far = src.includes('CURLED'), whole = !far && !src.includes('uGrow'), fog = /\bvec3\s+vFogPos\b/.test(src), pts = /gl_PointSize/.test(src);
  if (far) for (const [a, b] of FAR_VERT) src = src.replace(a, () => b); const ink = src.includes(INK); if (ink) src = src.replace(INK, 'cuInk = vn;');
  return src.replace(MAIN, `${CURL_GLSL}${ink ? 'vec3 cuInk = vec3(0.);\n' : ''}${far ? 'invariant gl_Position; out vec3 vCurl, vDrawn, vCuUp; out float vSeam;\n' : ''}void curlMain()`) + `
void main(){
  curlMain(); mat4 P = projectionMatrix;${far ? ' cuFar = 1.; vSeam = 0.; vDrawn = vec3(0.); vCuUp = cuU.xyz; vCurl = vec3((gl_Position.x + P[2][0] * gl_Position.w) / P[0][0], (gl_Position.y + P[2][1] * gl_Position.w) / P[1][1], -gl_Position.w);' : ''}
  if (hvA.w > 0. && P[3][3] < .5) { // (the meadows' waves: straight up or down, by where it stands)
    float w = gl_Position.w; vec3 v = vec3((gl_Position.x + P[2][0] * w) / P[0][0], (gl_Position.y + P[2][1] * w) / P[1][1], -w); vec2 g; v += cuU.xyz * (heaveSum(vec2(dot(v, hvX.xyz), dot(v, hvZ.xyz)), hvA, hvB, hvC, g) - hvX.w);
    gl_Position = vec4(P[0][0] * v.x + P[2][0] * v.z, P[1][1] * v.y + P[2][1] * v.z, gl_Position.z + P[2][2] * (v.z + w), -v.z);
  }
  if (cuO.w > 0. && P[3][3] < .5) {
    float w = gl_Position.w; vec3 v = vec3((gl_Position.x + P[2][0] * w) / P[0][0], (gl_Position.y + P[2][1] * w) / P[1][1], -w);${whole ? ' if (cuC.x > 0.) v -= cuS.xyz * cuC.x * round(dot(v - cuO.xyz, cuS.xyz) / cuC.x);' : ''}${ink ? ' { float a = clamp(dot(v - cuO.xyz, cuS.xyz), -cuU.w, cuU.w) * cuO.w, s = dot(cuInk, cuS.xyz), u = dot(cuInk, cuU.xyz); cuInk += cuS.xyz * (s * (cos(a) - 1.) - u * sin(a)) + cuU.xyz * (u * (cos(a) - 1.) + s * sin(a)); }' : ''} v = curlV(v);${far ? ' vSeam = abs(dot(vCurl - cuO.xyz, cuS.xyz)) / cuU.w;' : ''}
    gl_Position = vec4(P[0][0] * v.x + P[2][0] * v.z, P[1][1] * v.y + P[2][1] * v.z, gl_Position.z + P[2][2] * (v.z + w), -v.z);${far ? ' { float a = clamp(dot(vCurl - cuO.xyz, cuS.xyz), -cuU.w * 1.13, cuU.w * 1.13) * cuO.w; vCuUp = cuU.xyz * cos(a) - cuS.xyz * sin(a); } vCurl = v; vDrawn = (inverse(viewMatrix) * vec4(v, 1.)).xyz; if (vSeam > .9 && v.z < -1.) { float D = (vSeam - .9) * cuU.w * 1.5 - v.z; gl_Position.z = (P[3][2] - P[2][2] * D) / D * -v.z; }' : ''}${fog ? '\n#ifdef USE_FOG\n    vFogPos = v;\n#endif\n' : ''}${pts ? ' if (w > 0. && v.z < 0.) gl_PointSize *= clamp(w / -v.z, .1, 4.);' : ''}
  }${ink ? '\n  { vec2 d = (P * vec4(cuInk, 0.)).xy; float l = length(d); if (l > 1e-5) gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w; }' : ''}
}`;
}

/** in at the door, before the first shader is built. want(scene, camera): is this the picture that bends? */
export function hookShaders(renderer, camera, want, air = null) {
  const gl = renderer.getContext(), put = gl.shaderSource; let n = 0;
  gl.shaderSource = function (sh, src) { const s = bentSource(src); if (s !== src) n++; return put.call(gl, sh, s); };
  const data = new Float32Array(36), was = new Float32Array(36).fill(NaN), buf = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferData(gl.UNIFORM_BUFFER, 144, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf);
  // the meadows' waves ask a picture (leaHeave.js LIFT) in every vertex shader: on the last unit there is, which three, counting from the first, never comes to; each program is told once
  const unit = Math.min(31, gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1), told = new WeakSet(), use = gl.useProgram; let tex = null, laid = 0;
  gl.useProgram = function (p) { use.call(gl, p); if (p && !told.has(p)) { told.add(p); const at = gl.getUniformLocation(p, 'hvT'); if (at) gl.uniform1i(at, unit); } };
  const lifted = () => {
    if (tex && laid === LIFT.version) return; laid = LIFT.version; const on = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE0 + unit); if (!tex) { tex = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, tex); const keep = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT, gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS].map((n) => [n, gl.getParameter(n)]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); for (const n of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(n, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, N, N, 0, gl.RED, gl.HALF_FLOAT, LIFT.half); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, n, v);
    for (const [n, v] of keep) gl.pixelStorei(n, v); gl.activeTexture(on);
  };
  renderer.domElement.addEventListener('webglcontextrestored', () => { tex = null; });
  const o = new THREE.Vector3(), render = renderer.render;
  renderer.render = function (scene, camera) {
    const k = want(scene, camera) ? BEND.k : 0; data[3] = k;
    if (k > 0) {
      camera.updateMatrixWorld(); const M = camera.matrixWorldInverse;
      o.set(BEND.x, BEND.y, BEND.z).applyMatrix4(M).toArray(data, 0); o.set(0, 1, 0).transformDirection(M).toArray(data, 4); data[7] = seam(k); o.set(BEND.sx, 0, BEND.sz).transformDirection(M).toArray(data, 8); data[11] = CAP / k; data[12] = BEND.C; data[13] = BEND.join;
    }
    const hv = HEAVE.amp > 0 && want(scene, camera); data[19] = hv ? HEAVE.amp : 0;
    if (hv) {
      camera.updateMatrixWorld(); const M = camera.matrixWorldInverse, A = HEAVE.A, B = HEAVE.B; data[16] = A.x; data[17] = A.y; data[18] = A.z; data[20] = B.x; data[21] = B.y; data[22] = B.z; data[23] = B.w; data[32] = HEAVE.C.x; data[33] = HEAVE.C.y; data[34] = HEAVE.C.z; data[35] = HEAVE.C.w; lifted();
      const seamWas = data[7]; o.set(0, 1, 0).transformDirection(M).toArray(data, 4); data[7] = seamWas; o.set(1, 0, 0).transformDirection(M).toArray(data, 24); data[27] = HEAVE.eye; o.set(0, 0, 1).transformDirection(M).toArray(data, 28);
    }
    let same = true; for (let i = 0; i < 36; i++) if (data[i] !== was[i]) { same = false; break; }
    if (!same) { was.set(data); gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data); }
    const back = k > 0 && air ? air(scene) : null, r = render.call(renderer, scene, camera); if (back) back(); return r;
  };
  eye = camera; hookSight();
  return { get shaders() { return n; } };
}

/* ---------- what is in view ---------- */
/** whatever asks "is this ball in the camera's view?" (three itself, the ground's squares, animals, fish) is told where the ball is drawn */
let sight = false, eye = null;
function hookSight() {
  if (sight) return; sight = true;
  // (where on the screen is this place? asked for name tags, the ! over people, beacons: where it is drawn)
  const flat = THREE.Vector3.prototype.project; THREE.Vector3.prototype.project = function (cam) { if (HEAVE.amp > 0 && cam === eye) this.y += drawnUp(this.x, this.z); if (BEND.k > 0 && cam === eye) curled(this.x, this.y, this.z, this); return flat.call(this, cam); };
  const S = new THREE.Sphere(), plain = THREE.Frustum.prototype.intersectsSphere;
  THREE.Frustum.prototype.intersectsSphere = function (ball) {
    const k = BEND.k; if (!(k > 0) && HEAVE.amp > 0 && this.planes[0].normal.dot(this.planes[1].normal) >= -0.999) { S.center.copy(ball.center); S.center.y += drawnUp(ball.center.x, ball.center.z); S.radius = ball.radius * 2 + 2; return plain.call(this, S); }
    if (!(k > 0)) return plain.call(this, ball);
    const P = this.planes; if (P[0].normal.dot(P[1].normal) < -0.999) return plain.call(this, ball); // (the sun's own box: flat)
    const r = ball.radius, c = ball.center; if (r * k > 0.9) return true;
    const d = curled(c.x, c.y, c.z, S.center); if (Math.abs(d) - r > seam(k)) return false;
    S.radius = r * Math.max(1, 1 + k * (r - (c.y - BEND.y))) * 1.06 + 1; return plain.call(this, S);
  };
}

/** what the far land and the near water are told: where the picture's middle is, how far it has come up (0 … 1), where the finer sheet gives way to the coarse one */
export const LAND = { uCurlB: { value: new THREE.Vector4(0, 0, 0, 905) }, /* how far off the picture lies from the land it is of (loop.js unsew) */ uCurlF: { value: new THREE.Vector2() }, /* which way the land goes up, and k */ uCurlS: { value: new THREE.Vector3() }, /* how far joined at the top (BEND.join) */ uCurlT: { value: 0 }, /* once round, on the map, and that again */ uCurlW: { value: new THREE.Vector3() }, tCurlC: { value: null }, tCurlH: { value: null }, tCurlV: { value: null } };
/** once a frame. The far land's coarse sheet, which reaches out to where it fades away, wears a see-through twin of its material, drawn over
 *  the finished sky; the finer one stays solid, drawn before it (no sky is worked out behind it). And what is out of view, or folded away, isn't drawn */
export function dress(farland, scene, frustum, c) {
  for (const m of farland.group.children) wear(m, farland, frustum, c);
  lay1st(farland, scene, c > 0);
  for (const o of scene.children) if (o.isPoints && (o.renderOrder === 901 || o.renderOrder === -20)) o.renderOrder = c > 0 ? -20 : 901; // (the stars, before it)
}
function wear(m, farland, frustum, c) {
  const B = LAND.uCurlB.value, plain = farland.materials, bent = bentOf(farland), i = Math.max(plain.indexOf(m.material), bent.indexOf(m.material)), up = c > 0;
  m.material = (up ? bent : plain)[i]; m.frustumCulled = !up; m.renderOrder = up && i ? -10 : 850; if (!up) { m.visible = true; return; }
  const b = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
  m.visible = seesLand(frustum, m.position.x, m.position.z, b.max.x, i ? 8 : 3, Math.min(-3, b.min.y), b.max.y, 1, i ? B.w : 0, i ? RING.end + 20 : B.w);
}
/** a tile laid after this frame's dressing: dressed at once. (It used to be drawn once as the flat land wears it, with great pale
 *  triangles over the ceiling for that one frame, every time a new tile came in as one ran: jehoon's recording, Dec 30) */
export function dressNew(m, farland, scene, frustum, c) { if (!(c > 0)) return; wear(m, farland, frustum, c); if (m.material === bentOf(farland)[1]) lay1st(farland, scene, true); }
/** the two sheets' materials for while it is up */
export function bentOf(farland) {
  return (farland.curled ||= farland.materials.map((m, i) => { const t = new THREE.ShaderMaterial({ vertexShader: '// CURLED\n' + m.vertexShader, fragmentShader: '// CURLED\n' + m.fragmentShader, side: m.side, transparent: i > 0 }); t.uniforms = { ...m.uniforms, ...LAND, uCoarse: { value: i }, uInner: { value: new THREE.Vector4() } }; return t; }));
}

/** at the very top the two sides overlap by a few metres (FAR_AIR; which of them is in front is clear: the further past the seam, the further back it counts, bentSource). The coarse sheet is see-through there, where the land fades into the sky, and laid over itself
 *  it stood out in dark slivers along the ceiling's edge that jumped as one walked (jehoon, Dec 30). So its squares up there are first laid down as depth alone:
 *  of the two only the nearer is then painted, once */
const DEEP = /* glsl */ `
uniform vec4 uInner, uCurlB; uniform sampler2D tReady; varying vec3 vW; varying float vSeam;
void main(){
  float r = distance(vW.xz, uCurlB.xy); if (vSeam > 1.012 || r < uCurlB.w - 24. || r > ${(RING.end - 0.5).toFixed(1)}) discard;
  gl_FragColor = vec4(0.);
}`;
let deepMat = null; const deep = [];
export function deepOf(farland) { const b = bentOf(farland)[1]; return (deepMat ||= new THREE.ShaderMaterial({ vertexShader: b.vertexShader, fragmentShader: DEEP, side: b.side, transparent: true, colorWrite: false, uniforms: b.uniforms })); }
function lay1st(farland, scene, up) {
  let n = 0; const bent = bentOf(farland)[1], lim = seam(BEND.k);
  if (up) for (const m of farland.group.children) {
    if (m.material !== bent || !m.visible) continue; const s = m.geometry.boundingBox.max.x, d = Math.abs((m.position.x + s / 2 - BEND.x) * BEND.sx + (m.position.z + s / 2 - BEND.z) * BEND.sz); if (d + s * 0.71 < lim * 0.98 || d - s * 0.71 > lim * 1.02) continue;
    if (!deep[n]) { const o = deep[n] = new THREE.Mesh(m.geometry, deepOf(farland)); o.name = 'curl-deep'; o.frustumCulled = false; o.renderOrder = -11; scene.add(o); }
    const o = deep[n++]; o.geometry = m.geometry; o.position.copy(m.position); o.visible = true;
  }
  for (; n < deep.length; n++) deep[n].visible = false;
}
const S1 = new THREE.Sphere(), plainSees = THREE.Frustum.prototype.intersectsSphere;
/** is any of this square of land (its corner, its side; asked in n × n pieces) in view where it is drawn? top: past this share of the way to the
 *  seam it is folded away; from, to: only what lies that far (m) from one */
export function seesLand(frustum, x0, z0, side, n, y0, y1, top = 1, from = 0, to = 1e9) {
  const k = BEND.k, s = side / n, r = Math.hypot(s * 0.71, (y1 - y0) / 2), lim = seam(k) * top;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * s, z = z0 + (j + 0.5) * s, y = (y0 + y1) / 2, off = Math.hypot(x - BEND.x, z - BEND.z); if (off + s * 0.71 < from || off - s * 0.71 > to) continue;
    if (Math.abs((x - BEND.x) * BEND.sx + (z - BEND.z) * BEND.sz) - s * 0.71 > lim) continue;
    curled(x, y, z, S1.center, false); S1.radius = r * Math.max(1, 1 + k * (r - (y - BEND.y))) * 1.03 + 1; if (plainSees.call(frustum, S1)) return true;
  }
  return false;
}
