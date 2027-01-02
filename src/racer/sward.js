// The ground of a map, and what grows on it (맵의 잔디밭): the meadow as it is where one walks in it (leaGround.js, meadowBlades.js), made for
// somebody who goes by at six hundred kilometres an hour. The land is one sward, combed by the same wind in the same curves; the way is a lawn
// mown in bands across, so that the ground is seen to run; and about the eye stand real blades, short on the way and long beside it. They are one
// small patch of them, used again and again along the way: where each stands, how high the ground is there and what colour the grass are looked up in the band's own
// pictures (placeLand.js), so nothing at all is worked out for them while one races.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { GUST_GLSL } from '../meadowBlades.js';
import { COLS, VERGE } from './placeLand.js';
import { swellGlsl } from './swell.js';

const N_GLSL = 'float gN(vec2 p){ vec2 i = mod(floor(p), 256.), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }';
const WIND_GLSL = GUST_GLSL.replace(/uniform vec4 uPet;[\s\S]*$/, '');

/** the ground's: way: of the band, or of the squares. at: what a place here is out in the real land (x, z), for its wind. U: { uT, uSunDir }; heave: the waves that go over it (swell.js), and uSwT their clock */
export function groundMaterial({ way = false, at, U, heave = null, uSwT = null }) {
  const m = new THREE.MeshLambertMaterial(); m.defines = { ...(way ? { WAY: '' } : {}), ...(heave ? { HEAVES: '' } : {}) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uAirNoise: AIR.uAirNoise }); if (heave) sh.uniforms.uSwT = uSwT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aTint, aKind; varying vec4 vTint, vKind; varying vec3 vWP;
#ifdef WAY
attribute vec3 aWay; attribute vec2 aIsl; attribute vec4 aGlow; varying vec3 vWay, vGlow; varying vec2 vIsl;
#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
vTint = aTint; vKind = aKind; vWP = position;
#ifdef WAY
vWay = aWay; vIsl = aIsl; vGlow = aGlow.rgb;
#endif`).replace('#include <shadowmap_vertex>', `
#if defined( HEAVES ) && defined( USE_SHADOWMAP )
{ vec2 g; worldPosition.y += swellAt(worldPosition.xz, g); }
#endif
#include <shadowmap_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uAirNoise; uniform float uT, uFast; uniform vec3 uSunDir; varying vec4 vTint, vKind; varying vec3 vWP; float gGlow = 0.;
#ifdef WAY
varying vec3 vWay, vGlow; varying vec2 vIsl;
#endif
${N_GLSL}
${WIND_GLSL}
${heave ? swellGlsl(heave) : ''}`).replace('#include <color_fragment>', `
{ vec3 c = vTint.rgb * vTint.rgb; vec2 p = vWP.xz; vec3 e = vWP - cameraPosition; float d = length(e), px = max(length(dFdx(p)), length(dFdy(p))) * .6, tall = vKind.r, dry = vKind.b;
  float a0 = gN(p * .017), a = gN(p * .19 + 3.), nap = (a0 - .5) * .34 + (a - .5) * .14, green = 1. - smoothstep(.05, .5, dry);
  float kb = 1. - smoothstep(.2, .7, px), ke = 1. - smoothstep(.05, .18, px), kg = 1. - smoothstep(.014, .05, px);
  if (kb > .01) nap += (gN(p * 1.1) - .5) * .2 * kb; if (ke > .01) nap += (gN(p * 3.7 + 5.) - .5) * .32 * ke; if (kg > .01) nap += (gN(p * 15. - 3.) - .5) * .5 * kg;
  float in_ = 0., o = 99.;
#ifdef WAY
  o = max(max(vWay.y, vWay.z), min(vIsl.x, vIsl.y)); in_ = smoothstep(.5, -.3, o);
#endif
  float w = .5; if (tall * (1. - in_) > .02 && d < 1300.) { // long grass, laid over and combed by the wind, and its waves going over it
    vec2 D, f = leaLay(p + vec2(${at.x.toFixed(1)}, ${at.z.toFixed(1)}), D); D /= max(length(D), .35); w = leaWave(f, uT); float fy = fwidth(f.y);
    float s1 = (gN(vec2(f.x * .09, f.y * 1.1 + 7.)) - .5) * (1. - smoothstep(.4, 1.1, fy * 1.1)), s2 = (gN(vec2(f.x * .32 + s1, f.y * 3.9)) - .5) * (1. - smoothstep(.4, 1.1, fy * 3.9)), s0 = (gN(vec2(f.x * .026, f.y * .3)) - .5) * (1. - smoothstep(.4, 1.1, fy * .3));
    vec3 T = normalize(vec3(D.x, .28 + s0 * .8 + s1 * 1.1 + s2 * .7 - .3 * w, D.y)); float sheen = leaSheen(T, uSunDir, -e / d);
    c *= mix(1., (.66 + .6 * w) * (.84 + .5 * sheen) * (1. + s0 * .4 + s1 * .5 + s2 * .5), tall * (1. - in_)); }
  // the daisies: each a dot while it can be told from the next, and further off a paler green
  float ds = vKind.g * green * (1. - .8 * in_); if (ds > .02) { float s = 0., see = 1. - smoothstep(.1, .3, px); if (see > .01) { vec2 q = p * 2.6, i = floor(q); s = step(gustH(i), ds * .5) * (1. - smoothstep(.1, .2, length(fract(q) - .3 - .4 * vec2(gustH(i + 13.), gustH(i + 29.))))) * see; }
    c = mix(c, vec3(.92, .93, .86), max(s * .9, ds * mix(.3, .16 + .3 * smoothstep(.5, .75, gN(p * .31) * .6 + a * .4), 1. - smoothstep(.3, 1.6, px)) * (1. - see) * .8)); }
  c *= mix(1., 1. + nap, .35 + .65 * green);
#ifdef WAY
  { float k = fwidth(vWay.x) / 16., b = abs(fract(vWay.x / 32.) * 2. - 1.), band = smoothstep(.5 - k - .012, .5 + k + .012, b), t = smoothstep(1.2, .2, k); // mown in bands, across
    float run = gN(vec2(vWay.x * .07, vWay.y * 1.9)) * .6 + gN(vec2(vWay.x * .2 + 9., vWay.y * 5.3)) * .4 - .5; // (and its nap drawn out the way one goes)
    vec3 lawn = c * mix(vec3(.78, .86, .74), vec3(1.2, 1.15, 1.04), mix(.5, band, t)) * (1. + run * (.3 + .55 * uFast) * (1. - smoothstep(.1, .5, px)));
    float rim = smoothstep(-2.9, -2.6, o) * smoothstep(-.35, -.6, o), dash = smoothstep(.5 - k * 1.4 - .01, .5 + k * 1.4 + .01, abs(fract(vWay.x / 24. + .25) * 2. - 1.)); lawn *= 1. + rim * mix(.0, mix(-.3, .42, dash), t); gGlow += rim * dash * t * .22 * (1. - smoothstep(160., 420., d)); // (a border, light and dark by turns)
    c = mix(c, lawn, in_ * green); c *= 1. - .3 * green * exp(-pow((o + .5) / .7, 2.)); // (and along its edge the cut, a dark line)
    gGlow += exp(-abs(o + .2) * .55) * (1. - smoothstep(260., 520., d)); }
#endif
#ifdef HEAVES
  { vec2 g; float h = swellAt(p, g); c *= clamp(1. + h * .035 - dot(g, uSunDir.xz) * 1.5, .5, 1.55); } // (light on the side of a wave that is turned to the sun, dark in the trough)
#endif
  float back = max(dot(e / d, uSunDir), 0.); c *= 1. + .45 * back * back * green * vTint.a; // (the low sun comes through the grass)
  diffuseColor.rgb = c; }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vTint.a;')
      .replace('#include <opaque_fragment>', `
#ifdef WAY
outgoingLight += vGlow * vGlow * gGlow * .5;
#endif
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'racer-ground' + (way ? '-way' : '') + (heave ? '-heaves' : ''); return m;
}

/* ---------- blades, and daisies ---------- */
const ON_BAND = /* glsl */ `
attribute vec4 aG; // m along; how far across (on the way: m, again and again, as along it; beside it: m past its edge, < 0 to the right); how it is turned; a number of its own
uniform sampler2D tW, tH, tT, tK; uniform float uS, uW, uBack, uP, uT, uFast, uN, uStep, uLen, uReach; uniform vec3 uSky, uGnd, uSun, uSunDir; uniform vec4 uMe; centroid varying vec3 vC;
vec4 T_, K_; float w_, s_;
/** where this one stands: the copy of it that lies about the eye */
vec3 stand(){
  float s = aG.x + uP * ceil((uS - uBack - aG.x) / uP), q = mod(s, uLen) / uStep; s_ = q * uStep; int i = int(floor(q)) % int(uN), j = (i + 1) % int(uN); float f = fract(q);
  vec4 A = texelFetch(tW, ivec2(i, 0), 0), B = texelFetch(tW, ivec2(j, 0), 0), E = texelFetch(tW, ivec2(i, 1), 0), F = texelFetch(tW, ivec2(j, 1), 0); vec2 LR = mix(E.xy, F.xy, f);
#ifdef VERGE_
  w_ = aG.y > 0. ? LR.x + aG.y : -LR.y + aG.y;
#else
  w_ = aG.y + ACROSS * floor((uW - aG.y) / ACROSS + .5);
#endif
  float t = clamp((w_ + LR.y + ${VERGE}.) / (LR.x + LR.y + ${2 * VERGE}.), 0., .9999) * ${COLS - 1}., c = floor(t), g = t - c; int k = int(c);
  float h = mix(mix(texelFetch(tH, ivec2(k, i), 0).r, texelFetch(tH, ivec2(k + 1, i), 0).r, g), mix(texelFetch(tH, ivec2(k, j), 0).r, texelFetch(tH, ivec2(k + 1, j), 0).r, g), f);
  vec2 uv = vec2((t + .5) / ${COLS}., (q + .5) / uN); T_ = textureLod(tT, uv, 0.); K_ = textureLod(tK, uv, 0.); K_.a = max(E.z, F.z);
#ifndef VERGE_
  if (w_ > LR.x - .2 || w_ < .2 - LR.y) K_.a = 1.;
#endif
  vec2 p = mix(A.xy + A.zw * w_, B.xy + B.zw * w_, f); return vec3(p.x, h, p.y);
}`;
const BLADE_V = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${ON_BAND}
attribute vec2 aLean; attribute vec2 aFoot; uniform vec2 uAt;
${WIND_GLSL}
/*SWELL*/
void main(){
  vec3 P = stand(); float d = distance(P, cameraPosition), y = position.y, c = cos(aG.z), s = sin(aG.z); vec2 at = mat2(c, -s, s, c) * vec2(position.x, 0.), out_ = mat2(c, -s, s, c) * aLean;
#ifdef VERGE_
#define ROOT vec3(.62, .7, .52)
#define TIP vec3(1.3, 1.26, 1.02)
#define OLD vec3(1.6, 1.42, .86)
#define BAND 1.
  float sz = mix(.42, 1.15, K_.r) * (.62 + .7 * aG.w) * smoothstep(13.5, 9., abs(aG.y)) * smoothstep(.1, 1.4, abs(aG.y));
#else
#define ROOT vec3(.7, .8, .6)
#define TIP vec3(1.12, 1.2, .96)
#define OLD vec3(1.3, 1.3, .96)
  float b_ = abs(fract(s_ / 32.) * 2. - 1.); vec3 BAND = mix(vec3(.78, .86, .74), vec3(1.2, 1.15, 1.04), smoothstep(.48, .52, b_)); // (as the ground under them: groundMaterial)
  float sz = .2 * (1. - .6 * uFast) * (.6 + .8 * aG.w);
#endif
  sz *= smoothstep(uReach, uReach * .62, d) * (1. - smoothstep(.02, .3, K_.b)) * (1. - K_.a);
  vec2 D, f = leaLay(P.xz + uAt, D); D /= max(length(D), .35); float wv = leaWave(f, uT);
  vec2 away = P.xz - uMe.xy; float m = length(away), push = uMe.z * smoothstep(9., 1.5, m); // (a craft going by lays it flat)
  vec2 lean = out_ * .55 + D * (.25 + .55 * wv) + away / max(m, .3) * push * 1.3; float l = y * y * sz;
  vec3 p = P + vec3(0., -.03, 0.) + vec3((aFoot.x * c - aFoot.y * s), 0., (aFoot.x * s + aFoot.y * c)) * min(1., sz * 4.) ; p.xz += lean * l; p.y += y * sz * (1. - .28 * dot(lean, lean) * y);
  p.xz += at * max(.022 + .03 * sz, d * .0013) * (1. - y * .92);
  /*UP*/
  if (sz < .012) p = vec3(0., -4000., 0.);
  vec3 col = T_.rgb * T_.rgb * mix(ROOT, mix(TIP, OLD, aG.w), y) * (.86 + .4 * wv * y) * BAND;
  vec3 v = normalize(p - cameraPosition); float back = max(dot(v, uSunDir), 0.); float sun = T_.a * (.44 + .16 * uSunDir.y + .9 * back * back * y) ;
  vC = col * (mix(uGnd, uSky, .5 + .4 * y) + uSun * sun);
  vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BLADE_F = '#include <common>\n#include <fog_pars_fragment>\ncentroid varying vec3 vC; void main(){ gl_FragColor = vec4(clamp(vC, 0., 8.), 1.);\n#include <fog_fragment>\n}';
const HEAD_V = `#include <common>
#include <fog_pars_vertex>
${ON_BAND}
varying vec2 vU; varying float vGold;
/*SWELL*/
void main(){ vec3 P = stand(); float d = distance(P, cameraPosition); float on = step(aG.w, K_.g * 1.1 + .12) * (1. - step(.1, K_.b)) * (1. - K_.a) * smoothstep(uReach, uReach * .7, d), r = max(.055, d * .0016) * on; vGold = step(.8, fract(aG.w * 37.)); vU = position.xy;
  vec3 v = normalize(cameraPosition - P), n = normalize(v * .6 + vec3(0., .9, 0.) + .3 * vec3(uSunDir.x, 0., uSunDir.z)), x = normalize(cross(n, vec3(0., 0., 1.))), y = cross(n, x); P.y += mix(.24, .62, K_.r) * (.7 + .5 * fract(aG.w * 11.)); P += (x * position.x + y * position.y) * r; { vec3 p = P; /*UP*/ P.y = p.y; } if (on < .01) P.y = -4000.;
  vC = mix(uGnd, uSky, .8) + uSun * T_.a * .62; vec4 mvPosition = viewMatrix * vec4(P, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const HEAD_F = '#include <common>\n#include <fog_pars_fragment>\ncentroid varying vec3 vC; varying vec2 vU; varying float vGold; void main(){ float r = length(vU), a = atan(vU.y, vU.x); if (r > mix(.78 + .2 * cos(a * 11.), 1., .5)) discard; vec3 c = mix(vec3(.96, .96, .93), vec3(1., .78, .1), max(vGold, step(r, .34))); gl_FragColor = vec4(c * clamp(vC, 0., 8.), 1.);\n#include <fog_fragment>\n}';

/** C: the course; tex: the band's pictures; U: { uT, uSunDir, uSky, uGnd, uSun, uMe } */
export function createSward(C, tex, { at, U, more = 1, heave = null }) {
  const group = new THREE.Group(), trash = []; let sd = 9; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, per = (m) => C.len / Math.round(C.len / m); // (a whole number of them to the lap, so that none of it jumps at the line)
  const shared = { ...U, ...Object.fromEntries(Object.entries(tex).map(([k, t]) => [k, { value: t }])), uS: { value: 0 }, uW: { value: 0 }, uN: { value: C.n }, uStep: { value: C.step }, uLen: { value: C.len }, uAt: { value: new THREE.Vector2(at.x, at.z) } };
  const tuft = (blades, wide) => { const p = [], l = [], f = [], ix = []; for (let b = 0; b < blades; b++) { const a = R() * 6.283, q = R() * 6.283, r = wide * Math.sqrt(R()), k = 0.35 + R() * 0.65, h = 0.72 + R() * 0.4, o = p.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [0, 1]]) { p.push(x, y * h, 0); l.push(Math.cos(a) * k, Math.sin(a) * k); f.push(Math.cos(q) * r, Math.sin(q) * r); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } return { p, l, f, ix }; };
  const add = (n, period, reach, back, vert, frag, shape, where, defs = {}) => {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([R() * period, where(R(), i), R() * 6.283, R()], i * 4);
    for (const [k, v, s] of shape.attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(shape.ix); g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...AIR, ...shared, uP: { value: period }, uReach: { value: reach }, uBack: { value: back } }, vertexShader: heave ? vert.replace('/*SWELL*/', swellGlsl(heave)).replace('/*UP*/', '{ vec2 g; p.y += swellAt(P.xz, g); }') : vert, fragmentShader: frag, side: THREE.DoubleSide, fog: true, defines: defs }); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); trash.push(g, mat); return m;
  };
  const T = tuft(4, 0.3), blade = { ix: T.ix, attrs: [['position', T.p, 3], ['aLean', T.l, 2], ['aFoot', T.f, 2]] }, T2 = tuft(5, 0.34), short = { ix: T2.ix, attrs: [['position', T2.p, 3], ['aLean', T2.l, 2], ['aFoot', T2.f, 2]] }, head = { ix: [0, 1, 2, 0, 2, 3], attrs: [['position', [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3]] };
  const beside = (r, i) => (i & 1 ? 1 : -1) * (0.3 + r * r * 12.5 * 0.55 + r * 12.5 * 0.45);
  const verge = add(Math.round(9000 * more), per(118), 104, 12, BLADE_V, BLADE_F, blade, beside, { VERGE_: '' }), lawn = add(Math.round(9500 * more), per(30), 21, 3, BLADE_V, BLADE_F, short, (r) => r * 30, { ACROSS: '30.' }), heads = add(Math.round(1700 * more), per(118), 104, 12, HEAD_V, HEAD_F, head, (r, i) => (i & 1 ? 1 : -1) * (0.2 + r * 9), { VERGE_: '' });
  return { group, verge, lawn, heads, /** where the eye is: m along it, and left of its middle */ at(s, w) { shared.uS.value = ((s % C.len) + C.len) % C.len; shared.uW.value = w; }, dispose() { for (const o of trash) o.dispose(); } };
}
