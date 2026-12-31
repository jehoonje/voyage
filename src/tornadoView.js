// Drawing the great tornado (tornado.js has where, how big and how it stands).
//
// It is a volume of sand, not a picture on a cone: a body with folds, lips and billows (deep: how far inside it a point
// is), looked into along each line of sight. Each billow has its bright side and its dark one by how fast the sand thins
// out toward the sun, and lies in the shadow of the fold over it; pale tan where the light falls, brown in the hollows.
// It goes round as it boils, its loose sand slower than its core, and its dust hangs in the air all about.
//
// Following light through a volume for every pixel of a phone's screen would cook the phone. So:
//   · it is worked out into a small picture of its own (PIX: under a hundred thousand pixels) that is fitted round the
//     part of the screen where the tornado is. Close by, that is the whole screen (soft dust, seen large, needs no more);
//     far off, it is a small patch, so it is as sharp as the screen. Its cost is the same near and far;
//   · the screen itself then only looks that picture up, once a pixel;
//   · far off (past HALF_AT) it is worked out every other frame, and looked up by where it was when it was drawn, so a
//     turning camera never drags it along.
// Round it, drawn plainly: streaks of sand flying on the wind (STREAKS) and torn-off scrub and stones (BITS), each one
// draw, moved on the GPU.
import * as THREE from 'three';
import { AIR, AIR_GLSL, noiseTexture } from './airlight.js';
import { ATMOS } from './atmos.js';
import { Q, QUALITY } from './quality.js';
import { compileFor } from './warm.js';
import { H, DECK_R, SPIN, SKIRT_R, SKIRT_H, SHAPE_GLSL, SEE, radiusAt, spineAt } from './tornado.js';

const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** pixels the volume is worked out for, and the most steps along each line of sight */
export const PIX = QUALITY === 'low' ? 52000 : TOUCH ? 90000 : 170000;
export const STEPS = QUALITY === 'low' ? 34 : 46;
export const HALF_AT = 800; // m
const STREAKS = TOUCH ? 420 : 800, BITS = TOUCH ? 70 : 130;

const f1 = (v) => (Number.isInteger(v) ? v + '.' : String(v));
/** the volume: gives (light, how much of what is behind is hidden), the light already weighted by it */
export const TORNADO_GLSL = /* glsl */ `
uniform sampler2D uAirNoise;
uniform vec3 uBase, uEye, uSunD, uSunC, uTopC, uHorC;
uniform vec2 uLean;
uniform float uClock, uPh, uTurn, uGrow, uRope, uSeen, uThin;
${SHAPE_GLSL}
float n3(vec3 p){ // (iq: a point in a volume from one look at the texture: airlight.js packs two slices)
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb;
  return mix(rg.x, rg.y, f.y);
}
vec2 turned(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
float puff(float n){ return 1. - abs(n * 2. - 1.) * 1.25; } // (round heads with sharp folds between them, as smoke has)
/** its billows at p (c: from the axis), going round at w rad/s, finer ones faster: about 0 … 1. fine: with the smallest */
float billows(vec2 c, float y, float w, float fine){
  float up = uClock * 9.;
  vec2 a = turned(c, uTurn * (w * (uClock + y * .0065))), b = turned(c, uTurn * (w * (uClock * 1.16 + y * .0105)));
  float s = n3(vec3(a.x, y * 1.15 - up, a.y) * .0125) * .5 + puff(n3(vec3(b.x, y * 1.35 - up * 1.4, b.y) * .031 + 7.)) * .3;
  if (fine < .5) return s + .1;
  vec2 e = turned(c, uTurn * (w * (uClock * 1.34 + y * .014)));
  return s + puff(n3(vec3(e.x, y * 1.5 - up * 2., e.y) * .078 + 3.)) * .14 + n3(vec3(e.x, y * 1.6 - up * 2.6, e.y) * .19) * .1;
}
/** how far down the wind it has been drawn, y m up, as it dies */
float blownOff(float y){ return uRope * uRope * (70. + .62 * y); }
/** how deep in the sand p is (m from its foot): m, less than nothing outside; soft: 0 the column … 1 the loose sand round and over it */
float deep(vec3 p, float fine, out float soft){
  // dying: all of it smaller and smaller, its top drawn off down the wind, and torn open into drifting rags
  float f = 1. - .66 * uRope, torn = smoothstep(.12, .9, uRope); float bo = blownOff(p.y); p = vec3(p.x - uLean.x * bo, p.y, p.z - uLean.y * bo) / f;
  float h = clamp(p.y / ${f1(H)}, 0., 1.);
  vec2 c = p.xz - spineAt(h); float r = length(c), R = radiusAt(h);
  float hy = p.y / ${f1(H)}, col = -400., crown = -400., low = -400.;
  // the column: great folds wound up round it, each with a lip hanging over the hollow below
  if (r < R * 1.14 + 75.) {
    float s = fract(p.y / 215. - uTurn * atan(c.y, c.x) / 6.2831853 - uClock * .085 + (n3(vec3(c * .006 + 9., p.y * .006).xzy) - .5) * 1.1);
    col = R * (.8 + .34 * smoothstep(0., .16, s) * (1. - .8 * s)) - r - max(0., p.y - ${f1(H * 1.12)} * uGrow) * 1.5;
  }
  // its crown: from half way up it opens out into great lobes of smoke, drawn off down the wind and thinning away above
  if (hy > .48) {
    vec2 k = c - uLean * (260. * smoothstep(.62, 1.3, hy));
    float lobe = n3(vec3(turned(k, uTurn * uClock * .045) * .0068, p.y * .0062 - uClock * .02).xzy + 5.) - .5;
    crown = R * .72 + 185. * smoothstep(.5, .95, hy + lobe * .3) + lobe * 215. * smoothstep(.52, .8, hy) - length(k) - 260. * smoothstep(1., 1.3, hy - lobe * .5) - (1. - smoothstep(.55, 1., uGrow)) * 330. - 90. * smoothstep(.62, .5, hy);
  }
  // the bank of sand rolling out from under it, higher here and lower there
  if (p.y < ${f1(SKIRT_H * 1.8)}) {
    float bank = (.5 + 1.1 * n3(vec3(turned(p.xz, uTurn * uClock * .05) * .0075, uClock * .05).xzy)) * smoothstep(.12, .6, uGrow) * (1. - .75 * uThin);
    low = (1. - length(vec2(max(0., r - 60.) / ${f1(SKIRT_R - 60)}, p.y / (${f1(SKIRT_H)} * bank + 1.)))) * 60.;
  }
  float loose = max(crown, low), dv = clamp(.5 + (loose - col) / 110., 0., 1.), body = mix(col, loose, dv) + 55. * dv * (1. - dv);
  soft = smoothstep(.3, 1., dv);
  float b = body < -48. - 40. * torn ? .56 : soft < .5 ? billows(c, p.y, .52, fine) : billows(c, p.y, .13, fine);
  return (body + (b - .56) * mix(92., p.y < 200. ? 92. : 150., soft) * (1. + (1.7 + 1.5 * soft) * torn) - (74. + 62. * soft) * torn) * f;
}
/** m to the nearest of it, never more than there is (so the way through clear air is taken in long strides) */
float clearTo(vec3 p){
  float f = 1. - .66 * uRope; float bo = blownOff(p.y); p = vec3(p.x - uLean.x * bo, p.y, p.z - uLean.y * bo) / f;
  float h = clamp(p.y / ${f1(H)}, 0., 1.); vec2 c = p.xz - spineAt(h); float r = length(c);
  float col = (r - radiusAt(h) - 32.) * .8, bank = max(r - ${f1(SKIRT_R + 45)}, p.y - ${f1(SKIRT_H * 1.75)});
  float crown = max(r - ${f1(DECK_R)}, ${f1(H * .52)} - p.y) * .9;
  return (min(min(col, crown), bank) - 25. * uRope) * f * (1. - .25 * uRope);
}
vec4 tornado(vec3 eye, vec3 d, float jit){
  vec3 o = eye - uBase;
  // where the line of sight is anywhere near it: an upright drum, on the ground
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), R0 = ${f1(DECK_R + 60)}, q = b * b - a * (dot(o.xz, o.xz) - R0 * R0);
  if (q < 0.) return vec4(0.);
  float t0 = 0., t1 = 1e5;
  if (a > 1e-7) { float s = sqrt(q); t0 = max(0., (-b - s) / a); t1 = (-b + s) / a; }
  if (abs(d.y) > 1e-5) { float g = -o.y / d.y, top = (${f1(H * 1.22)} - o.y) / d.y; t0 = max(t0, min(g, top)); t1 = min(t1, max(g, top)); }
  if (t1 <= t0) return vec4(0.);
  vec3 col = vec3(0.), lit = uSunC * .74 + uHorC * .3; float T = 1., t = t0, wsum = 0., told = 0., sun = 0., of = 0., was = 1., gone = 0., there = smoothstep(0., .4, uGrow) * (1. - smoothstep(.35, 1., uRope));
  float mu = dot(d, uSunD), fwd = .3 * pow(max(mu, 0.), 4.);
  for (int i = 0; i < ${STEPS}; i++) {
    if (t > t1 || T < .05) break;
    vec3 p = o + d * t; float gap = clearTo(p);
    if (gap > 3.) { // (clear air, but for the dust that hangs in it all about)
      float go = max(gap, (9. + t * .008) * (1. + float(i) * .04)), rr = length(p.xz);
      if (uRope > 0.) go = min(go, mix(500., 60. + p.y * .25, smoothstep(0., .2, uRope))); // (its last dust lies along here: not stepped over)
      float w = (1. - exp(-min(go, t1 - t) * .0019 * exp(-rr / 260. - p.y / 620.) * smoothstep(${f1(DECK_R + 60)}, 260., rr) * there)) * T * (1. - .7 * uThin);
      if (uRope > .01) { // (and what it was, going off low over the desert as dust)
        vec2 g = p.xz - uLean * (uRope * 330. - 40.); float s = dot(g, uLean), e = dot(g, vec2(-uLean.y, uLean.x));
        w = max(w, (1. - exp(-min(go, t1 - t) * .026 * exp(-abs(s) / 190. - abs(e) / 130. - p.y / 95.) * smoothstep(.1, .55, uRope) * (1. - smoothstep(.72, 1., uRope)) * smoothstep(${f1(DECK_R + 60)}, 360., rr) * (.1 + 2.2 * smoothstep(.25, .8, n3(vec3(p.x - uLean.x * uClock * 16., p.y * 1.7, p.z - uLean.y * uClock * 16.) * .014))))) * T);
      }
      col += vec3(.84, .72, .59) * lit * w; T -= w; wsum += w; t += go; was = 1.; continue;
    }
    float soft, s2, st = min((p.y > ${f1(H * .72)} ? 24. : p.y < ${f1(SKIRT_H)} ? 17. : 13.) * (.85 + t * .00035), t1 - t + 1.);
    vec3 q = p + d * st * jit * .4; float m = deep(q, 1., soft), thin = 1. - .8 * smoothstep(.8, 1.2, q.y / ${f1(H)});
    if (m > 0. && was < 0.) { float back = gone * m / (m - was) * .9; t -= back; q -= d * back; m *= .1; } // (gone past its skin: back to just there, or the strides would show on it)
    was = m;
    if (m > 0.) {
      float thick = mix(.09, .03, soft) * thin * smoothstep(0., mix(18., 70., soft), m) * there * mix(1., smoothstep(10., 60., t), uThin);
      // the sun on it: how fast it thins out toward the sun, close by (each billow's own bright side and dark one) and
      // farther off (the great folds, the hollow under a lip, the side turned away). Asked anew only as far as it is still seen
      float w = (1. - exp(-thick * st)) * T;
      if ((told <= 0. || abs(of - soft) > .35) && w > .004) {
        float far = smoothstep(mix(58., 74., soft), mix(-40., -8., soft), deep(q + uSunD * mix(62., 30., soft), 0., s2)), by = soft > .85 ? far : smoothstep(-.9, 1.5, (m - deep(q + uSunD * 15., 0., s2)) / 15.);
        sun = by * .55 + far * .55; told = .24; of = soft;
      }
      told -= w;
      float l = sun * mix(.62, 1., smoothstep(34., 0., m)) + fwd * (1. - smoothstep(0., 30., m));
      l *= mix(.8, 1.06, smoothstep(0., 330., q.y));
      vec3 sand = mix(mix(vec3(.37, .27, .19), vec3(.645, .5, .37), smoothstep(0., .5, l)), vec3(.96, .785, .6), smoothstep(.42, 1.05, l));
      sand = mix(sand, sand * .72 + vec3(.22, .178, .145), soft * .45); // (the loose sand paler, the sky coming through)
      col += sand * lit * w; T -= w; wsum += w;
    }
    gone = m > 0. ? st : clamp(-m * .6, 7. + float(i) * .16, 48.); t += gone; // (feeling its way up to the billows: their edges stay sharp)
  }
  if (wsum < .004) return vec4(0.);
  if (T < .05) { col = col / wsum; wsum = 1.; }
  return vec4(col, wsum);
}`;

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const VOLUME_FRAG = /* glsl */ `
varying vec2 vUv;
uniform mat4 uUnproj; uniform mat4 uViewM; uniform vec4 uRect; uniform vec3 fogColor; uniform float fogNear, fogFar, uMid;
${TORNADO_GLSL}
#define AIR_NO_END
${AIR_GLSL}
void main(){
  vec2 n = mix(uRect.xy, uRect.zw, vUv);
  vec4 q = uUnproj * vec4(n, .5, 1.); vec3 d = normalize(q.xyz / q.w - uEye);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * .9;
  vec4 c = tornado(uEye, d, jit);
  if (c.a > .004) { // through the air to you, as the far land is (farland.js), though something this big stands out of the haze
    vec3 v = (uViewM * vec4(d, 0.)).xyz, far = mix(fogColor, uHorC * vec3(.9, .95, 1.), .85);
    float y = uEye.y + d.y * uMid;
    c.rgb = airOver(c.rgb / c.a, normalize(v), uMid * .62, max(y, uAirBand.w + 40.), far, fogNear * 2., fogFar * 3.) * c.a;
  }
  gl_FragColor = c * uSeen;
}`;
const QUAD_VERT = /* glsl */ `
uniform vec4 uQuad; uniform float uDepth, uFarOff; uniform mat4 uThen; uniform mat4 uNowInv; varying vec4 vP;
void main(){
  vec2 n = mix(uQuad.xy, uQuad.zw, position.xy * .5 + .5);
  vec4 w = uNowInv * vec4(n, .5, 1.); w /= w.w; // where this corner looks, asked of the camera the picture was made for
  vec4 mid = uNowInv * vec4(0., 0., .5, 1.); // (all four corners on one plane, about where it stands)
  vP = uThen * vec4(cameraPosition + (w.xyz - cameraPosition) * uFarOff / length(mid.xyz / mid.w - cameraPosition), 1.);
  gl_Position = vec4(n, uDepth, 1.);
}`;
const QUAD_FRAG = /* glsl */ `
uniform sampler2D tVol, uAirNoise; uniform vec4 uRect; uniform float uClock; varying vec4 vP;
void main(){
  if (vP.w <= 0.) discard;
  vec2 n = vP.xy / vP.w, u = (n - uRect.xy) / (uRect.zw - uRect.xy);
  if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) discard;
  vec4 c = texture2D(tVol, u);
  if (c.a < .004) discard;
  // (a little grain of flying sand, at the screen's own sharpness)
  float g = textureLod(uAirNoise, (gl_FragCoord.xy * .37 + vec2(uClock * 61., uClock * 23.)) / 256., 0.).r;
  c.rgb *= .965 + .07 * g;
  gl_FragColor = c;
}`;

/* ---------- what flies round it ---------- */
const FLY = /* glsl */ `
uniform vec3 uBase; uniform vec2 uLean; uniform float uClock, uPh, uTurn, uGrow, uRope;
${SHAPE_GLSL}
/** where a thing with seed s is after t seconds: carried in along the ground, round, and up the outside of the funnel */
vec3 flown(vec4 s, float t, float low){
  float life = low > .5 ? 7. : 13. + s.w * 9., k = fract(s.x + t / life), y, r;
  if (low > .5) { r = mix(${f1(SKIRT_R * 1.35)}, ${f1(84 + 10)}, pow(k, .8)) * (.8 + .4 * s.y); y = 1. + s.z * 9. + 30. * pow(k, 5.) * s.w; }
  else { float h = pow(k, 1.5) * (.3 + .6 * s.y); y = 4. + h * ${f1(H)}; r = radiusAt(h) * (1.06 + .5 * s.z * s.z) + 26. * (1. - k) * s.z; }
  float let = uRope * uRope, f = 1. - .66 * uRope; r *= f; y *= f * (1. - .5 * let); // (dying: let go, off down the wind)
  float a = s.w * 6.2832 + s.x * 40. + uTurn * (low > .5 ? 34. : ${f1(SPIN)}) * t / (r + 14.);
  vec2 q = spineAt(clamp(y / ${f1(H)}, 0., 1.));
  q = q * f + uLean * let * (120. + 560. * s.y);
  return uBase + vec3(q.x + cos(a) * r, y, q.y + sin(a) * r);
}`;
export const STREAK_VERT = /* glsl */ `
attribute vec4 aSeed; uniform float uFar; varying float vA; varying vec2 vQ; varying vec3 vC; uniform vec3 uSunC, uHorC;
${FLY}
void main(){
  float low = step(aSeed.z, .45); vec4 s = vec4(aSeed.xy, fract(aSeed.z * 7.13), aSeed.w);
  vec3 a = flown(s, uClock, low), b = flown(s, uClock + .045, low);
  vec4 va = viewMatrix * vec4(a, 1.), vb = viewMatrix * vec4(b, 1.); vec2 dir = vb.xy - va.xy; float l = length(dir); dir /= max(l, 1e-4);
  float wide = (.05 + .1 * s.y) * (1. + low * .5), k = position.x * .5 + .5;
  vec4 v = mix(va, vb, k); if (l > 22.) v = va; // (come round to its beginning again)
  v.xy += vec2(-dir.y, dir.x) * position.y * max(wide, -v.z * .0011);
  float d = length(v.xyz);
  vA = smoothstep(.75, 1., uGrow) * (1. - smoothstep(.55, 1., uRope)) * smoothstep(1.5, 5., d) * (1. - smoothstep(uFar * .6, uFar, d)) * (l > 22. ? 0. : 1.) * .55;
  vQ = vec2(k, position.y); vC = vec3(.8, .62, .42) * (uHorC * .5 + uSunC * .5);
  gl_Position = vA < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
}`;
export const STREAK_FRAG = /* glsl */ `
varying float vA; varying vec2 vQ; varying vec3 vC;
void main(){ gl_FragColor = vec4(vC, vA * (1. - vQ.y * vQ.y) * smoothstep(0., .25, vQ.x) * smoothstep(1., .75, vQ.x)); }`;
export const BIT_VERT = /* glsl */ `
attribute vec4 aSeed; uniform float uFar; varying vec3 vC; uniform vec3 uSunC, uHorC, uSunD;
${FLY}
mat3 spun(vec3 a, float t){ a = normalize(a); float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s, a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
void main(){
  float low = step(aSeed.z, .35); vec4 s = vec4(aSeed.xy, fract(aSeed.z * 9.7), aSeed.w);
  vec3 at = flown(s, uClock * .8, low);
  mat3 m = spun(vec3(s.x - .5, s.y - .5, s.z - .5) + .01, uClock * (3. + s.w * 5.) + s.x * 30.);
  float big = smoothstep(.75, 1., uGrow) * (1. - uRope) * (.25 + 1.1 * s.y * s.y) * (1. - smoothstep(uFar * .8, uFar, length(at - cameraPosition)));
  vec3 n = m * normal, p = at + m * (position * vec3(1. + s.x * 1.6, .55 + s.z * .5, .7)) * big;
  vec3 own = mix(vec3(.34, .25, .16), vec3(.4, .4, .26), step(.6, s.w));
  vC = own * (uHorC * .55 + uSunC * max(dot(n, uSunD), 0.) * .8);
  float d = length(p - cameraPosition); vC = mix(vC, vec3(.74, .58, .4) * (uHorC * .5 + uSunC * .35), 1. - exp(-d / 240.)); // (in dust)
  gl_Position = big < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
export const BIT_FRAG = /* glsl */ `varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }`;
export const TORNADO_SHADERS = { 'tornado-volume': [FULL, VOLUME_FRAG], 'tornado-quad': [QUAD_VERT, QUAD_FRAG], 'tornado-streaks': [STREAK_VERT, STREAK_FRAG], 'tornado-bits': [BIT_VERT, BIT_FRAG] };

/* ---------- where on the screen it is ---------- */
const _v = new THREE.Vector3(), _s = { x: 0, z: 0 };
/** the part of the screen it covers, in the camera's own −1..1: [x0, y0, x1, y1], or null (not in view). vp: the
 *  camera's projection × view; tw: { x, z, base, t, lean, ph }; edge: how far out to look (1: to the screen's edge) */
export function screenRect(tw, vp, eye, out = [0, 0, 0, 0], edge = 1) {
  const d = Math.hypot(eye.x - tw.x, eye.z - tw.z);
  if (d < DECK_R + 90) { out[0] = out[1] = -edge; out[2] = out[3] = edge; return out; } // (under it, or in it: anywhere)
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9, behind = 0, n = 0;
  const e = vp.elements, put = (x, y, z) => {
    n++; const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w < 1) { behind++; return; }
    const a = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, b = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
    if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
  };
  const ring = (cx, y, cz, r) => { for (let i = 0; i < 12; i++) put(cx + Math.cos(i * 0.5236) * r, tw.base + y, cz + Math.sin(i * 0.5236) * r); };
  ring(tw.x, -4, tw.z, SKIRT_R + 50); ring(tw.x, SKIRT_H * 1.7, tw.z, SKIRT_R * 1.1);
  for (const h of [0.35, 0.6, 0.78]) { spineAt(h, tw.t, tw.lean, tw.ph, _s); ring(tw.x + _s.x, h * H, tw.z + _s.z, radiusAt(h) * 1.6); }
  spineAt(1, tw.t, tw.lean, tw.ph, _s); ring(tw.x + _s.x, H * 0.66, tw.z + _s.z, DECK_R); ring(tw.x + _s.x, H * 1.21, tw.z + _s.z, DECK_R);
  if (behind === n) return null;
  if (behind) { out[0] = out[1] = -edge; out[2] = out[3] = edge; return out; }
  out[0] = Math.max(-edge, x0); out[1] = Math.max(-edge, y0); out[2] = Math.min(edge, x1); out[3] = Math.min(edge, y1);
  return out[2] - out[0] > 1e-3 && out[3] - out[1] > 1e-3 ? out : null;
}
/** how far past the screen's edge the picture of a far one goes: it is made every other frame, and a turning camera sees past the old edge in between */
export const PAST = 1.16;
const _q = new THREE.Vector4();
/** does the picture made for the camera `then` (its part of the screen `rect`, cut off at ±PAST) hold all that `box` shows through the camera whose inverse is `nowInv`?
 *  Outside a side that was not cut off there is nothing of it, so only the cut ones count */
export function holds(rect, then, nowInv, eye, box, far) {
  const lx = rect.x <= -PAST + 1e-4, ly = rect.y <= -PAST + 1e-4, hx = rect.z >= PAST - 1e-4, hy = rect.w >= PAST - 1e-4;
  for (let i = 0; i < 4; i++) {
    _q.set(box[i & 1 ? 2 : 0], box[i & 2 ? 3 : 1], 0.5, 1).applyMatrix4(nowInv); _q.multiplyScalar(1 / _q.w);
    const dx = _q.x - eye.x, dy = _q.y - eye.y, dz = _q.z - eye.z, k = far / Math.hypot(dx, dy, dz);
    _q.set(eye.x + dx * k, eye.y + dy * k, eye.z + dz * k, 1).applyMatrix4(then); if (_q.w <= 0) return false;
    const a = _q.x / _q.w, b = _q.y / _q.w; if ((lx && a < rect.x) || (hx && a > rect.z) || (ly && b < rect.y) || (hy && b > rect.w)) return false;
  }
  return true;
}
/** the picture's size for a part of the screen w × h pixels large: PIX pixels in its shape, never finer than the screen */
export function pictureSize(w, h, most = PIX) { const k = Math.min(1, Math.sqrt(most / Math.max(1, w * h))); return [Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))]; }

export function createTornadoView(scene) {
  const S = {
    uBase: { value: new THREE.Vector3() }, uLean: { value: new THREE.Vector2(1, 0) }, uClock: { value: 0 }, uPh: { value: 0 }, uTurn: { value: 1 }, uGrow: { value: 1 }, uRope: { value: 0 },
    uSunD: ATMOS.sunDir, uSunC: ATMOS.sunCol, uHorC: ATMOS.skyHor, uTopC: ATMOS.skyTop, uAirNoise: { value: noiseTexture() },
  };
  let rt = null;
  const rect = new THREE.Vector4(-1, -1, 1, 1), part = new THREE.Vector4(-1, -1, 1, 1), then = new THREE.Matrix4(), vp = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const V = { ...S, uEye: { value: new THREE.Vector3() }, uSeen: { value: 1 }, uThin: { value: 0 }, uUnproj: { value: inv }, uViewM: { value: new THREE.Matrix4() }, uRect: { value: rect }, uMid: { value: 100 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 60 }, fogFar: { value: 190 }, ...AIR };
  const volScene = new THREE.Scene(), volCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const volMat = new THREE.ShaderMaterial({ uniforms: V, vertexShader: FULL, fragmentShader: VOLUME_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const vol = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), volMat); vol.frustumCulled = false; volScene.add(vol);
  const C = { tVol: { value: null }, uAirNoise: S.uAirNoise, uRect: { value: part }, uQuad: { value: new THREE.Vector4(-1, -1, 1, 1) }, uDepth: { value: 0.5 }, uFarOff: { value: 1000 }, uThen: { value: then }, uNowInv: { value: new THREE.Matrix4() }, uClock: S.uClock };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: C, vertexShader: QUAD_VERT, fragmentShader: QUAD_FRAG, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthWrite: false, fog: false }));
  quad.frustumCulled = false; quad.renderOrder = 904; quad.name = 'tornado'; quad.visible = false; scene.add(quad);
  let seed = 7717; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const swarm = (geo, n, vert, frag, extra) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
    const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rnd(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...S, uFar: { value: 900 } }, vertexShader: vert, fragmentShader: frag, fog: false, ...extra }));
    m.frustumCulled = false; m.visible = false; scene.add(m); return m;
  };
  const streaks = swarm(new THREE.PlaneGeometry(2, 2), STREAKS, STREAK_VERT, STREAK_FRAG, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); streaks.renderOrder = 905; streaks.name = 'tornado-sand';
  const bits = swarm(new THREE.IcosahedronGeometry(0.8, 0), BITS, BIT_VERT, BIT_FRAG, {}); bits.name = 'tornado-debris';
  let tw = null, drawn = false, wait = 0, veil = 0, whole = false;
  const size = new THREE.Vector2(), box = [0, 0, 0, 0], wide = [0, 0, 0, 0];

  return {
    get on() { return !!tw; },
    /** 0..1: the sand at its foot thinned out (you are in it, going up), and clear air left about the eye */
    set thin(k) { V.uThin.value = k; }, get thin() { return V.uThin.value; },
    /** 0..1: a far one gone from sight (the land curled up overhead, ?curl: it would stand straight up through it) */
    set veil(k) { veil = k; },
    /** testing aid */
    get state() { return { on: !!tw, drawn, rect: [rect.x, rect.y, rect.z, rect.w], size: rt ? [rt.width, rt.height] : null, wait }; },
    /** call every frame: which one to draw ({ x, z, base, t (its clock, s), turn, lean, ph, grow, rope }) or null */
    set(t) {
      tw = t; streaks.visible = bits.visible = !!t && t.d < 950 && t.grow > 0.7; if (!t) { quad.visible = false; drawn = false; return; }
      S.uBase.value.set(t.x, t.base, t.z); S.uLean.value.set(t.lean.x, t.lean.z); S.uClock.value = t.t % 3600; S.uPh.value = t.ph; S.uTurn.value = t.turn; S.uGrow.value = t.grow; S.uRope.value = t.rope;
      V.uSeen.value = 1 - Math.min(1, Math.max(0, (t.d - (SEE - 500)) / 500)); // (coming into view over the last half kilometre)
      if (veil > 0 && t.d > 400) { V.uSeen.value *= 1 - veil; if (veil >= 1) { tw = null; quad.visible = streaks.visible = bits.visible = drawn = false; } }
    },
    /** just before the world is drawn: works out the picture for this camera. inFront: m; nothing nearer than this is covered by it */
    draw(renderer, camera, fog, inFront = null) {
      if (!tw) return;
      camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const e = camera.position, r = screenRect(tw, vp, e, box);
      quad.visible = !!r; if (!r) { drawn = false; return; }
      // how far in front it is drawn: before its near side, so what stands before that hides it and what is behind does not
      const d = Math.hypot(e.x - tw.x, e.z - tw.z), side = Math.min(SKIRT_R * 1.1, d * 0.55), near = inFront ?? Math.max(4, d - side);
      const pe = camera.projectionMatrix.elements; C.uDepth.value = Math.min(0.99999, (pe[10] * -near + pe[14]) / near);
      C.uQuad.value.set(r[0], r[1], r[2], r[3]); C.uNowInv.value.copy(vp).invert(); C.uFarOff.value = d;
      if (drawn && whole && d > HALF_AT && wait++ < 1 && holds(rect, then, C.uNowInv.value, e, r, d)) return; // (far off: every other frame; the quad looks up where things were)
      wait = 0; whole = d > HALF_AT; const m = whole ? screenRect(tw, vp, e, wide, PAST) : r; // (a far one a little past the screen's edge as well)
      renderer.getDrawingBufferSize(size);
      const [w, h] = pictureSize((m[2] - m[0]) * 0.5 * size.x, (m[3] - m[1]) * 0.5 * size.y);
      if (!rt || rt.width !== w || rt.height !== h) {
        const W = Math.ceil(w / 32) * 32, Hh = Math.ceil(h / 32) * 32; // (in steps, so it is seldom made anew)
        if (!rt) rt = new THREE.WebGLRenderTarget(W, Hh, { depthBuffer: false, type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
        else if (rt.width !== W || rt.height !== Hh) rt.setSize(W, Hh);
        C.tVol.value = rt.texture;
      }
      rect.set(m[0], m[1], m[2], m[3]); part.copy(rect); then.copy(vp); inv.copy(vp).invert(); V.uViewM.value.copy(camera.matrixWorldInverse); V.uEye.value.copy(e);
      V.uMid.value = d; if (fog) { V.fogColor.value.copy(fog.color); V.fogNear.value = fog.near; V.fogFar.value = fog.far; }
      const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(rt); renderer.render(volScene, volCam); renderer.setRenderTarget(was); renderer.autoClear = auto;
      drawn = true;
    },
    /** its shaders, built before it is first seen: target: the one the world is drawn into (post.js) */
    warm(renderer, camera, target) {
      const g = new THREE.Group(); for (const m of [quad, streaks, bits]) { const c = new THREE.Mesh(m.geometry, m.material); g.add(c); }
      if (!rt) { rt = new THREE.WebGLRenderTarget(64, 64, { depthBuffer: false, type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false }); C.tVol.value = rt.texture; }
      return Promise.all([compileFor(renderer, volScene, volCam, volScene, rt), compileFor(renderer, g, camera, scene, target)]);
    },
  };
}
