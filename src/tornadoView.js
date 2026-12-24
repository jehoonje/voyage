// Drawing the great tornado (tornado.js has where, how big and how it stands).
//
// It is a volume of dust, not a picture on a cone: along each line of sight the dust in the way is summed up, lit by
// the sun through whatever dust lies toward it (Beer's law), so it has a bright flank and a dark one, glows at its edge
// against a low sun, goes from sand-colour at the foot to storm-grey under the cloud, and one can stand in it. The dust
// is carried round by the vortex's own wind (faster where the funnel is narrow), wound into slanting ropes, and boils
// as it goes; at the foot the sand is flung out and up in a churning bowl; overhead the cloud it hangs from turns with it.
//
// Following light through a volume for every pixel of a phone's screen would cook the phone. So:
//   · it is worked out into a small picture of its own (PIX: about a hundred thousand pixels) that is fitted round the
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
export const PIX = QUALITY === 'low' ? 52000 : TOUCH ? 104000 : 190000;
export const STEPS = QUALITY === 'low' ? 34 : 46;
export const HALF_AT = 1100; // m
const STREAKS = TOUCH ? 420 : 800, BITS = TOUCH ? 70 : 130;

const f1 = (v) => (Number.isInteger(v) ? v + '.' : String(v));
/** the volume: gives (light, how much of what is behind is hidden), the light already weighted by it */
export const TORNADO_GLSL = /* glsl */ `
uniform sampler2D uAirNoise;
uniform vec3 uBase, uEye, uSunD, uSunC, uTopC, uHorC;
uniform vec2 uLean;
uniform float uClock, uPh, uTurn, uGrow, uRope, uDay, uSpark, uSeen, uThin;
uniform vec3 uSparkAt;
${SHAPE_GLSL}
float n3(vec3 p){ // (iq: a point in a volume from one look at the texture: airlight.js packs two slices)
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb;
  return mix(rg.x, rg.y, f.y);
}
vec2 turned(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
/** the dust's own pattern at u (a unit vector: where round it), r (its share of the funnel's radius), y (m up): carried
 *  round at w rad/s, each height at its own pace. So it never winds itself up into thread, it is told twice, each for a
 *  few seconds, one fading in as the other fades out */
float ropes(vec2 u, float r, float y, float w){
  float s = 0.;
  for (int i = 0; i < 2; i++) {
    float c = uClock / 3.6 + float(i) * .5, k = fract(c), n = floor(c) * 7.3 + float(i) * 3.1;
    vec2 q = turned(u, uTurn * (w * (k - .5) * 3.6 + y * .011));
    vec3 p = vec3(q.x * 1.9 + n, y * .031 - uClock * .55 - r * .8, q.y * 1.9 + r * 1.3);
    float a = n3(p) * .5 + n3(vec3(q.x * 4.2 - n, y * .1 - uClock * 1.15, q.y * 4.2 + r * 2.6)) * .33 + n3(vec3(q.x * 9.5 + n, y * .24 - uClock * 2.1, q.y * 9.5 + r * 4.)) * .17;
    s += a * (1. - abs(k * 2. - 1.));
  }
  return s;
}
/** how thick the dust is at p (m from its foot): x: per metre; y: 0 sand … 1 cloud; z: its own pattern */
vec3 dust(vec3 p, out vec2 fromAxis, out float R){
  float h = clamp(p.y / ${f1(H)}, 0., 1.);
  vec2 c = p.xz - spineAt(h); float r = length(c); vec2 u = c / max(r, .01);
  fromAxis = c;
  R = radiusAt(h) * (1. - .72 * uRope * (1. - .5 * h));
  float d = 0., kind = smoothstep(.5, .98, h), n = .5;
  // the funnel, let down from the cloud as it grows
  float tip = ${f1(H)} * (1. - uGrow * 1.04), down = smoothstep(tip, tip + 130., p.y) * smoothstep(${f1(H * 1.06)}, ${f1(H * .97)}, p.y);
  if (down > 0. && r < R * 1.5) {
    n = ropes(u, r / R, p.y, ${f1(SPIN)} / R);
    float e = r / R + (n - .5) * .7;
    d = smoothstep(1.1, .74, e) * down * (4.2 / R) * (.12 + 3. * n * n * n + .25 * h) * (1. - .75 * uRope);
  }
  // the sand flung up round its foot: a bowl of it, thrown out and curling over
  float sk = smoothstep(.72, 1., uGrow) * (1. - uRope) * (1. - .84 * uThin); // (uThin: thinned for whoever is being carried up through it, or they would see nothing but brown)
  if (sk > 0. && p.y < ${f1(SKIRT_H * 1.35)} && r < ${f1(SKIRT_R * 1.75)}) {
    vec2 cr = turned(c, uTurn * uClock * .34);
    float b = n3(vec3(turned(u, uTurn * uClock * .42) * (2. + r * .01), p.y * .026 - uClock * .42 + r * .016).xzy) * .42
            + n3(vec3(cr * .034, p.y * .05 - uClock * .6).xzy) * .33 + n3(vec3(cr * .1, p.y * .13 - uClock * 1.3).xzy) * .25;
    float q = length(vec2((r - 58.) / ${f1(SKIRT_R - 55)}, p.y / ${f1(SKIRT_H)}));
    d += smoothstep(1.02, .5, q + (b - .5) * 1.7) * .036 * sk * (.3 + 1.4 * b);
    d += exp(-p.y / 7.) * smoothstep(${f1(SKIRT_R * 1.7)}, ${f1(SKIRT_R * .8)}, r + (b - .5) * 90.) * .02 * sk * (.3 + 1.4 * b); // and the sheet of sand running in along the ground
    n = mix(n, b, step(R * 1.2, r)); 
  }
  // the cloud over it, turning, its belly let down in the middle
  float base = ${f1(H)} * (.95 - .13 * exp(-r * r / 52000.));
  if (p.y > base - 60. && r < ${f1(DECK_R)}) {
    vec2 q = turned(u, uTurn * (uClock * .16 + 2.4 * log(1. + r / 90.))); // (wound in toward the middle)
    float wide = n3(vec3(q.x * 1.3 + 4., r * .0042, q.y * 1.3)), b = n3(vec3(q.x * 2.8, r * .012 + uClock * .05, q.y * 2.8 + p.y * .012)) * .5 + n3(vec3(turned(c, uTurn * uClock * .16) * .021, p.y * .02).xzy) * .32 + n3(vec3(turned(c, uTurn * uClock * .16) * .055, p.y * .05).xzy) * .18;
    float e = (p.y - base) / 60. + (b - .5) * 3.;
    float up = smoothstep(-.4, .8, e) * smoothstep(${f1(H * 1.13)}, ${f1(H * 1.0)}, p.y + (b - .5) * 190. + r * .06);
    d += up * smoothstep(${f1(DECK_R * .98)}, ${f1(DECK_R * .42)}, r + (b - .5) * 260. + (wide - .5) * 420.) * (.004 + .026 * b * b + .01 * exp(-r / 160.)) * smoothstep(0., .5, uGrow) * (1. - .8 * uRope);
    kind = max(kind, smoothstep(.0, .6, e)); n = mix(n, b, .6);
  }
  return vec3(d, kind, n);
}
/** m to the nearest of it, never more than there is (so the way through clear air is taken in long strides) */
float clearTo(vec3 p){
  float h = clamp(p.y / ${f1(H)}, 0., 1.); vec2 c = p.xz - spineAt(h); float r = length(c);
  float fun = (r - radiusAt(h) * 1.35) * .72;
  float bowl = max(r - ${f1(SKIRT_R * 1.3)}, p.y - ${f1(SKIRT_H * 1.3)}), sheet = max(r - ${f1(SKIRT_R * 1.7)}, p.y - 24.);
  float deck = max(r - ${f1(DECK_R)}, ${f1(H * .78)} - p.y);
  return min(min(fun, deck), min(bowl, sheet));
}
vec4 tornado(vec3 eye, vec3 d, float jit){
  vec3 o = eye - uBase;
  // where the line of sight is anywhere near it: an upright drum, on the ground
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), R0 = ${f1(DECK_R + 60)}, q = b * b - a * (dot(o.xz, o.xz) - R0 * R0);
  if (q < 0.) return vec4(0.);
  float t0 = 0., t1 = 1e5;
  if (a > 1e-7) { float s = sqrt(q); t0 = max(0., (-b - s) / a); t1 = (-b + s) / a; }
  if (abs(d.y) > 1e-5) { float g = -o.y / d.y, top = (${f1(H * 1.2)} - o.y) / d.y; t0 = max(t0, min(g, top)); t1 = min(t1, max(g, top)); }
  if (t1 <= t0) return vec4(0.);
  vec3 col = vec3(0.); float T = 1., t = t0, wsum = 0.;
  vec2 sd = normalize(uSunD.xz + vec2(1e-4)); float lie = max(uSunD.y, .12), cotan = sqrt(1. - min(lie * lie, .99)) / lie;
  float mu = dot(d, uSunD), fwd = .55 + 1.5 * pow(max(mu, 0.), 5.) + .25 * max(-mu, 0.);
  for (int i = 0; i < ${STEPS}; i++) {
    if (t > t1 || T < .02) break;
    vec3 p = o + d * t; float gap = clearTo(p);
    if (gap > 3.) { t += max(gap, (9. + t * .008) * (1. + float(i) * .04)); continue; } // (never creeping along its side)
    float h = clamp(p.y / ${f1(H)}, 0., 1.);
    float st = p.y > ${f1(H * .76)} ? 27. : p.y < ${f1(SKIRT_H * 1.3)} ? 11. : clamp(radiusAt(h) * .19, 7., 24.);
    st = min(st * (.85 + t * .00035), t1 - t + 1.);
    vec2 c; float R; vec3 g = dust(p + d * st * jit, c, R);
    if (g.x > 1e-5) {
      // toward the sun: out through the funnel, and past the cloud's edge or not
      float al = dot(c, sd), pr = max(R * R - max(dot(c, c) - al * al, 0.), 0.), way = max(sqrt(pr) - al, 0.) * sqrt(1. + 1. / (cotan * cotan + .2));
      float in_ = smoothstep(1.25, .9, length(c) / R);
      float low = (1. - in_) * smoothstep(210., 120., p.y); // (in the bowl of sand: what of it lies toward the sun)
      float tau = way * (2.1 / R) * in_ + low * max(150. - al, 0.) * .011 * (1. - p.y / 260.) + (1. - g.z) * (1. - g.z) * 3.4;
      float beam = exp(-tau) + .34 * exp(-tau * .3) + .1 * exp(-tau * .08);
      vec2 over = p.xz + sd * (${f1(H * .95)} - p.y) * cotan;
      float shade = mix(1. - .72 * smoothstep(${f1(DECK_R * .95)}, ${f1(DECK_R * .5)}, length(over)) * uGrow, .3, smoothstep(.84, .95, h));
      vec3 sand = mix(vec3(.66, .47, .29), vec3(.8, .64, .45), smoothstep(0., .35, h) * .7 + g.z * .4), body = mix(sand, vec3(.5, .52, .57), g.y);
      float open = mix(1., .42, smoothstep(.55, 1., h)) * (.55 + .45 * smoothstep(0., .7, length(c) / R)) * (.45 + 1.1 * g.z);
      vec3 light = uSunC * beam * (1. - .7 * g.y) * shade * fwd * .8 + (uTopC * .45 + uHorC * .55) * open * .62 + uSunC * vec3(.8, .62, .42) * .1 * exp(-p.y / 170.) * uDay;
      light += uSunC * smoothstep(${f1(H * .97)}, ${f1(H * 1.1)}, p.y) * (.3 + 1.1 * g.z) * uSunD.y; // (its top stands in the sun)
      light += vec3(.75, .82, 1.) * uSpark * exp(-length(p - uSparkAt) / 120.) * 3.2; // (lightning in the cloud)
      float w = (1. - exp(-g.x * st)) * T;
      col += body * light * w; T -= w; wsum += w;
    }
    t += g.x > 1e-5 ? st : st * 1.8;
  }
  if (wsum < .004) return vec4(0.);
  return vec4(col, wsum);
}`;

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const VOLUME_FRAG = /* glsl */ `
varying vec2 vUv;
uniform mat4 uUnproj; uniform mat4 uViewM; uniform vec4 uRect; uniform vec3 fogColor; uniform float fogNear, fogFar, uMid;
${TORNADO_GLSL}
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
uniform vec4 uQuad; uniform float uDepth; uniform mat4 uThen; uniform mat4 uNowInv; varying vec4 vP;
void main(){
  vec2 n = mix(uQuad.xy, uQuad.zw, position.xy * .5 + .5);
  vec4 w = uNowInv * vec4(n, .5, 1.); w /= w.w; // where this corner looks, asked of the camera the picture was made for
  vP = uThen * vec4(cameraPosition + (w.xyz - cameraPosition) * 1000., 1.);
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
  if (low > .5) { r = mix(${f1(SKIRT_R * 1.9)}, 42., pow(k, .8)) * (.8 + .4 * s.y); y = 1. + s.z * 9. + 30. * pow(k, 5.) * s.w; }
  else { float h = pow(k, 1.5) * (.3 + .6 * s.y); y = 4. + h * ${f1(H)}; r = radiusAt(h) * (1.06 + .5 * s.z * s.z) + 26. * (1. - k) * s.z; }
  float a = s.w * 6.2832 + s.x * 40. + uTurn * (low > .5 ? 34. : ${f1(SPIN)}) * t / (r + 14.);
  vec2 q = spineAt(clamp(y / ${f1(H)}, 0., 1.));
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
  vA = smoothstep(.75, 1., uGrow) * (1. - uRope) * smoothstep(1.5, 5., d) * (1. - smoothstep(uFar * .6, uFar, d)) * (l > 22. ? 0. : 1.) * .55;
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
 *  camera's projection × view; tw: { x, z, base, t, lean, ph } */
export function screenRect(tw, vp, eye, out = [0, 0, 0, 0]) {
  const d = Math.hypot(eye.x - tw.x, eye.z - tw.z);
  if (d < DECK_R + 90) { out[0] = out[1] = -1; out[2] = out[3] = 1; return out; } // (under it, or in it: anywhere)
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9, behind = 0, n = 0;
  const e = vp.elements, put = (x, y, z) => {
    n++; const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w < 1) { behind++; return; }
    const a = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, b = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
    if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b;
  };
  const ring = (cx, y, cz, r) => { for (let i = 0; i < 12; i++) put(cx + Math.cos(i * 0.5236) * r, tw.base + y, cz + Math.sin(i * 0.5236) * r); };
  ring(tw.x, -4, tw.z, SKIRT_R * 1.8); ring(tw.x, SKIRT_H * 1.35, tw.z, SKIRT_R * 1.45);
  for (const h of [0.35, 0.6, 0.78]) { spineAt(h, tw.t, tw.lean, tw.ph, _s); ring(tw.x + _s.x, h * H, tw.z + _s.z, radiusAt(h) * 1.6); }
  spineAt(1, tw.t, tw.lean, tw.ph, _s); ring(tw.x + _s.x, H * 0.76, tw.z + _s.z, DECK_R); ring(tw.x + _s.x, H * 1.21, tw.z + _s.z, DECK_R);
  if (behind === n) return null;
  if (behind) { out[0] = out[1] = -1; out[2] = out[3] = 1; return out; }
  out[0] = Math.max(-1, x0); out[1] = Math.max(-1, y0); out[2] = Math.min(1, x1); out[3] = Math.min(1, y1);
  return out[2] - out[0] > 1e-3 && out[3] - out[1] > 1e-3 ? out : null;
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
  const V = { ...S, uEye: { value: new THREE.Vector3() }, uDay: { value: 1 }, uSpark: { value: 0 }, uSparkAt: { value: new THREE.Vector3() }, uSeen: { value: 1 }, uThin: { value: 0 }, uUnproj: { value: inv }, uViewM: { value: new THREE.Matrix4() }, uRect: { value: rect }, uMid: { value: 100 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 60 }, fogFar: { value: 190 }, ...AIR };
  const volScene = new THREE.Scene(), volCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const volMat = new THREE.ShaderMaterial({ uniforms: V, vertexShader: FULL, fragmentShader: VOLUME_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const vol = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), volMat); vol.frustumCulled = false; volScene.add(vol);
  const C = { tVol: { value: null }, uAirNoise: S.uAirNoise, uRect: { value: part }, uQuad: { value: new THREE.Vector4(-1, -1, 1, 1) }, uDepth: { value: 0.5 }, uThen: { value: then }, uNowInv: { value: new THREE.Matrix4() }, uClock: S.uClock };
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
  let tw = null, drawn = false, wait = 0, spark = 0, sparkIn = 4;
  const size = new THREE.Vector2(), box = [0, 0, 0, 0];

  return {
    get on() { return !!tw; },
    /** 0..1: the sand at its foot thinned out (you are in it, going up) */
    set thin(k) { V.uThin.value = k; }, get thin() { return V.uThin.value; },
    /** testing aid */
    get state() { return { on: !!tw, drawn, rect: [rect.x, rect.y, rect.z, rect.w], size: rt ? [rt.width, rt.height] : null, wait }; },
    /** call every frame: which one to draw ({ x, z, base, t (its clock, s), turn, lean, ph, grow, rope }) or null */
    set(t, dt = 0, day = 1) {
      tw = t; streaks.visible = bits.visible = !!t && t.d < 950 && t.grow > 0.7; if (!t) { quad.visible = false; drawn = false; return; }
      S.uBase.value.set(t.x, t.base, t.z); S.uLean.value.set(t.lean.x, t.lean.z); S.uClock.value = t.t % 3600; S.uPh.value = t.ph; S.uTurn.value = t.turn; S.uGrow.value = t.grow; S.uRope.value = t.rope; V.uDay.value = day;
      V.uSeen.value = 1 - Math.min(1, Math.max(0, (t.d - (SEE - 500)) / 500)); // (coming into view over the last half kilometre)
      // lightning in the cloud, now and then: two or three flickers from one place
      if ((sparkIn -= dt) <= 0) { sparkIn = 5 + Math.random() * 9; spark = 0.55; const a = Math.random() * 6.283, r = 60 + Math.random() * 260; V.uSparkAt.value.set(Math.cos(a) * r, H * (0.9 + Math.random() * 0.14), Math.sin(a) * r); }
      spark = Math.max(0, spark - dt); V.uSpark.value = spark > 0.47 ? 1 : spark > 0.38 ? 0.12 : spark > 0.3 ? 0.8 : spark > 0.12 ? spark * 1.1 : 0;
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
      C.uQuad.value.set(r[0], r[1], r[2], r[3]); C.uNowInv.value.copy(vp).invert();
      if (drawn && d > HALF_AT && wait++ < 1) return; // (far off: every other frame; the quad looks up where things were)
      wait = 0;
      renderer.getDrawingBufferSize(size);
      const [w, h] = pictureSize((r[2] - r[0]) * 0.5 * size.x, (r[3] - r[1]) * 0.5 * size.y);
      if (!rt || rt.width !== w || rt.height !== h) {
        const W = Math.ceil(w / 32) * 32, Hh = Math.ceil(h / 32) * 32; // (in steps, so it is seldom made anew)
        if (!rt) rt = new THREE.WebGLRenderTarget(W, Hh, { depthBuffer: false, type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
        else if (rt.width !== W || rt.height !== Hh) rt.setSize(W, Hh);
        C.tVol.value = rt.texture;
      }
      rect.set(r[0], r[1], r[2], r[3]); part.copy(rect); then.copy(vp); inv.copy(vp).invert(); V.uViewM.value.copy(camera.matrixWorldInverse); V.uEye.value.copy(e);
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
