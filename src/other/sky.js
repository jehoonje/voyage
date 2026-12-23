// The other side's sky (다른 세계의 하늘). It does not turn: no sun rises in it. A deep violet, paler and rosier down at
// the horizon; the band of a galaxy that isn't ours; a great planet with its ring, half of it in its own night; and
// clouds standing about like mountains, lit from the side the light always comes from (land.js LIGHT).
//
// Since it holds still, most of it is worked out once and kept: the gradient, the mists and the galaxy into a cube
// (which the silver lens and the sea then mirror for the price of a look), and the clouds — a real volume of vapour,
// the light followed into it as in cloudSea.js — into one long strip of picture round the horizon, a piece a frame
// while you are on your way over. Live, each frame: the stars' twinkle, the planet's sharp edge, the clouds' slow swing.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { QUALITY, Q } from '../quality.js';
import { LIGHT } from './land.js';

const rad = Math.PI / 180, touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** a direction from its compass bearing (0 north, −z; 90 east, +x) and height, in degrees */
export const dirOf = (az, el) => new THREE.Vector3(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad));

export const SKY = { // as light (0..1), before the picture's own grade (post.js)
  top: [0.05, 0.026, 0.16], mid: [0.14, 0.078, 0.36], low: [0.47, 0.31, 0.7], haze: [0.41, 0.285, 0.655], glow: [1.0, 0.8, 1.05],
};
const v3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`, vd = (v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;

/* the planet: where, how big (the sine of the angle its edge stands off its middle), its ring's tilt */
const PC = dirOf(37, 39), PR = Math.sin(23 * rad);
const E1 = new THREE.Vector3().crossVectors(PC, new THREE.Vector3(0, 1, 0)).normalize(), E2 = new THREE.Vector3().crossVectors(E1, PC).normalize(); // right, up of it
const TILT = 24 * rad, OPEN = 5.2 * rad;
const RA = E1.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(E2, Math.sin(TILT)), RB = E1.clone().multiplyScalar(-Math.sin(TILT)).addScaledVector(E2, Math.cos(TILT));
const RC = PC.clone().multiplyScalar(Math.cos(OPEN)).addScaledVector(RB, Math.sin(OPEN)), RN = new THREE.Vector3().crossVectors(RA, RC).normalize();
const PL = E1.clone().multiplyScalar(-0.9).addScaledVector(E2, -0.2).addScaledVector(PC, 0.06).normalize(); // the light on it: from the left, a little below
/* the galaxy: the pole of its band, and where it is thickest */
const GA = dirOf(-52, 74), GB = dirOf(-12, 24), GN = new THREE.Vector3().crossVectors(GA, GB).normalize();
const GC = dirOf(-24, 46);

export const NOISE_LOOK = /* glsl */ `
uniform sampler2D uAirNoise;
float airN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb; return mix(rg.x, rg.y, f.y); }
float f3(vec3 p){ return n3(p) * .5 + n3(p * 2.03 + 4.1) * .27 + n3(p * 4.1 - 7.3) * .15 + n3(p * 8.3 + 1.7) * .08; }
`;
/** the sky without its planet, its stars and its clouds */
const STILL = /* glsl */ `
vec3 still(vec3 d){
  float h = d.y, s = max(dot(d, ${vd(new THREE.Vector3(...LIGHT))}), 0.);
  vec3 c = mix(${v3(SKY.low)}, ${v3(SKY.mid)}, smoothstep(-.02, .27, h));
  c = mix(c, ${v3(SKY.top)}, smoothstep(.14, .72, h));
  // where the light comes from: a wide pale bloom, rosier low down
  vec2 a = normalize(d.xz + 1e-5), l = normalize(vec2(${LIGHT[0].toFixed(4)}, ${LIGHT[2].toFixed(4)}));
  float side = max(dot(a, l) * .5 + .5, 0.);
  c += vec3(.34, .17, .3) * pow(side, 3.) * exp(-max(h, 0.) * 6.5);
  c += vec3(.3, .2, .42) * (pow(s, 7.) * .5 + pow(s, 40.) * .35);
  // thin mists of light all over it
  float m = f3(d * 2.6 + 3.) * .6 + f3(d * 6.1) * .4;
  c *= .8 + .42 * m;
  c += vec3(.12, .04, .2) * smoothstep(.52, .78, f3(d * 1.7 - 5.)) * smoothstep(.05, .4, h);
  // the galaxy: a clumped river of light, dark lanes in it, whiter at its heart
  float b = dot(d, ${vd(GN)}), w = b + (f3(d * 4.) - .5) * .1;
  float band = exp(-w * w * 48.), core = exp(-w * w * 240.), along = pow(max(dot(d, ${vd(GC)}), 0.), 2.2);
  float cl = f3(d * 9. + 2.), cl2 = f3(d * 21. - 4.);
  float lane = smoothstep(.5, .66, f3(d * 13. + 9.)) * core;
  float g = band * (.25 + 1.25 * smoothstep(.36, .74, cl)) * (.6 + .8 * smoothstep(.4, .7, cl2)) * (.25 + along);
  c += (vec3(.3, .2, .95) * g * .8 + vec3(.62, .42, 1.05) * core * smoothstep(.44, .78, cl) * along * .62) * (1. - lane * .75) * smoothstep(.0, .22, h);
  return c;
}`;
const PLANET = /* glsl */ `
/** the planet and its ring: rgb already weighed by a */
vec4 planet(vec3 d, float px){
  vec3 C = ${vd(PC)}; float R = ${PR.toFixed(5)};
  float b = dot(d, C), dc = sqrt(max(1. - b * b, 0.)); // (the sine of the angle off its middle)
  if (b < .3) return vec4(0.);
  vec4 o = vec4(0.); float tS = 1e5;
  vec3 L = ${vd(PL)};
  if (dc < R * 1.12) {
    float a = smoothstep(R + px, R - px, dc);
    float t = b - sqrt(max(R * R - dc * dc, 0.)); if (dc < R) tS = t;
    vec3 N = normalize(d * t - C);
    // its face: belts and storms, drawn out along its turning; and old scars
    vec3 q = vec3(dot(N, ${vd(RA)}), dot(N, ${vd(RN)}), dot(N, ${vd(RC)}));
    float wv = f3(q * vec3(2.2, 5., 2.2) + 1.), bl = f3(vec3(q.x * 1.6, q.y * 11. + wv * 4., q.z * 1.6)), sc = f3(q * 13.);
    vec3 face = mix(vec3(.46, .36, .72), vec3(.86, .74, 1.), smoothstep(.3, .72, bl * .62 + wv * .38)) * (.8 + .4 * sc);
    float lam = dot(N, L), day = smoothstep(-.12, .75, lam);
    float lim = pow(1. - clamp(dot(N, -d), 0., 1.), 3.);
    vec3 col = face * (day * day * .74 + .1) + vec3(.035, .018, .1) + vec3(.8, .6, 1.1) * lim * smoothstep(-.35, .5, lam) * .95;
    // the ring's shadow over it
    float u = dot(L, ${vd(RN)}), k = -dot(N, ${vd(RN)}) / (abs(u) < .02 ? .02 : u); vec3 sp = N + L * k; float sr = length(sp);
    if (k > 0.) col *= 1. - .4 * smoothstep(1.32, 1.42, sr) * smoothstep(2.3, 2.1, sr) * day;
    float halo = exp(-max(dc - R, 0.) / (R * .035)) * (1. - a) * smoothstep(-.4, .7, dot(normalize(d - C * b), L));
    o = vec4(col * a + vec3(.6, .42, .95) * halo * .55, a);
  }
  float dn = dot(d, ${vd(RN)});
  if (abs(dn) > 1e-4) {
    float t = dot(C, ${vd(RN)}) / dn;
    if (t > 0.) {
      vec3 p = (d * t - C) / R; float r = length(p);
      if (r > 1.3 && r < 2.16) {
        float x = (r - 1.36) / .78, fw = px * 3.2 / (R * abs(dn) + .02);
        float tr = .28 + .95 * smoothstep(.25, .8, airN(vec2(x * 24., 3.))) * (1. - .6 * smoothstep(.02, .09, fw)) + .3 * (airN(vec2(x * 90., 8.)) - .5) * (1. - smoothstep(.004, .02, fw));
        float k = smoothstep(0., .07, x) * smoothstep(1., .93, x) * (1. - .86 * smoothstep(.05, .025, abs(x - .56))) * tr;
        float al = dot(p, L), off = length(p - L * al), lit = al > 0. ? 1. : smoothstep(.93, 1.05, off);
        k *= .5; vec3 rc = mix(vec3(.62, .48, .9), vec3(.93, .84, 1.06), airN(vec2(x * 11., 1.))) * (lit * .95 + .06);
        if (t < tS) { o.rgb = o.rgb * (1. - k) + rc * k; o.a = o.a + (1. - o.a) * k; } // (this side of it: before it; else behind)
        else { o.rgb += rc * k * (1. - o.a); o.a += (1. - o.a) * k; }
      }
    }
  }
  return o;
}`;
const STARS = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float star(vec3 d, float scale, float thr, float r0){
  vec3 a = abs(d); vec2 uv; float face;
  if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; face = d.x > 0. ? 1. : 2.; } else if (a.y > a.z) { uv = d.xz / a.y; face = d.y > 0. ? 3. : 4.; } else { uv = d.xy / a.z; face = d.z > 0. ? 5. : 6.; }
  vec2 q = uv * scale, c = floor(q), f = fract(q); float r = h21(c + face * 37.17);
  if (r < thr) return 0.;
  vec2 o = vec2(h21(c + 3.7 + face), h21(c - 9.1 + face)) * .6 + .2; float b = (r - thr) / (1. - thr);
  return smoothstep(r0, 0., length(f - o)) * (.3 + b * b * 2.) * (.72 + .28 * sin(uTime * (1. + r * 3.) + r * 60.));
}
float stars(vec3 d){
  float b = dot(d, ${vd(GN)}), k = exp(-b * b * 40.) * pow(max(dot(d, ${vd(GC)}), 0.), 2.);
  return star(d, 128., .925 - k * .16, .2) * .75 + star(d, 54., .945 - k * .05, .13) * 1.2 + star(d, 19., .955, .07) * 2.4;
}`;
/** the strip of clouds: where in it a direction lies (elevation −2° … 60°) */
const EL0 = -2 * rad, EL1 = 60 * rad;
export const CLOUDS_LOOK = /* glsl */ `
uniform sampler2D uStrip; uniform float uSwing;
vec4 cloudsIn(vec3 d){
  float el = asin(clamp(d.y, -1., 1.)), v = (el - ${EL0.toFixed(5)}) / ${(EL1 - EL0).toFixed(5)};
  if (v > .995) return vec4(0.);
  return textureLod(uStrip, vec2(atan(d.x, -d.z) / 6.2831853 + .5 + uSwing, clamp(v, .002, .995)), 0.);
}`;

const VERT = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .999998; }';
const DOME = /* glsl */ `
varying vec3 vDir; uniform samplerCube uStill; uniform float uTime, uFlash; uniform vec3 uHaze;
${NOISE_LOOK}${STARS}${PLANET}${CLOUDS_LOOK}
void main(){
  vec3 d = normalize(vDir); float px = length(fwidth(d)) * .75;
  vec3 c = textureCube(uStill, d).rgb;
  vec4 p = planet(d, px), k = cloudsIn(d);
  if (d.y > -.02) c += vec3(.86, .8, 1.) * stars(d) * (1. - p.a) * (1. - k.a) * smoothstep(.02, .3, d.y);
  float air = 1. - exp(-max(d.y, 0.) * 7.); // (low down the air stands before the planet too)
  c = c * (1. - p.a * air) + p.rgb * air;
  c = c * (1. - k.a) + k.rgb;
  c = mix(c, uHaze, .92 * (1. - smoothstep(-.015, .085, d.y))); // it runs into the haze the land fades into
  c += vec3(.8, .7, 1.) * uFlash;
  gl_FragColor = vec4(max(c, 0.), 0.); // (alpha 0: open sky, post.js)
}`;
const STILL_FRAG = `varying vec3 vDir; ${NOISE_LOOK}${STILL}${PLANET}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = still(d); vec4 p = planet(d, .004); float air = 1. - exp(-max(d.y, 0.) * 7.); if (uPlanet > .5) c = c * (1. - p.a * air) + p.rgb * air; gl_FragColor = vec4(c, 1.); }`.replace('varying vec3 vDir;', 'varying vec3 vDir; uniform float uPlanet;');

/* the clouds, worked out once: heaps of vapour kilometres high standing 4 – 17 km off, tall on the left and the right of
   the lens as one lands, low before it */
const CLOUDS = /* glsl */ `
varying vec2 vUv; uniform float uSteps;
${NOISE_LOOK}
float env(float az){ // how high they may stand, by the compass
  float n = airN(vec2(az * 2.1 + 40., 3.)) * .55 + airN(vec2(az * 5.3 + 11., 9.)) * .45; // (az wraps: far behind you, where two clouds meet)
  float e = .36 + .5 * n;
  e += .62 * exp(-pow((az + .74) / .34, 2.)) + .4 * exp(-pow((az - .98) / .3, 2.));
  e *= 1. - .7 * exp(-pow((az + .02) / .3, 2.));
  return e;
}
float body(vec3 p, float e){
  vec2 q = p.xz * .00023;
  float f = airN(q + 7.) * .5 + airN(q * 2.17 + 3.1) * .3 + airN(q * 4.4 - 1.7) * .2, k = (p.y - 250.) / 5200.;
  return (f - .5) * 1.5 + e * .55 - k * 1.28 - .12 - .9 * smoothstep(6400., 4200., length(p.xz)); // (none so near that the strip's own first step would cut it flat)
}
float vapour(vec3 p, float e, bool fine){
  float k = (p.y - 250.) / 5200.; if (k < 0. || k > 1.) return 0.;
  float d = body(p, e); if (d < -.02) return 0.;
  if (!fine) return smoothstep(0., .16, d) * smoothstep(0., .04, k);
  vec3 q = p * .00105; // round heads with creases between, wearing smaller ones, and those smaller still
  float a = 1. - abs(n3(q) * 2. - 1.), b = 1. - abs(n3(q * 2.2 + 5.) * 2. - 1.), c = 1. - abs(n3(q * 4.9 - 3.) * 2. - 1.), g = 1. - abs(n3(q * 10.7 + 2.) * 2. - 1.);
  float cut = a * a * .2 + b * b * .13 + c * c * .08 + g * g * .042;
  return smoothstep(0., .055, d - cut) * smoothstep(0., .04, k);
}
float hg(float c, float g){ float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }
void main(){
  float az = (vUv.x - .5) * 6.2831853, el = mix(${EL0.toFixed(5)}, ${EL1.toFixed(5)}, vUv.y);
  vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  float e = env(az), hz = max(cos(el), .3), t = 4200. / hz, end = 17000. / hz, big = (end - t) / uSteps, small = big * .4, clear = 1.;
  t += small * .5 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 col = vec3(0.); float T = 1.;
  for (int i = 0; i < 300; i++) { // (long strides through clear air; on meeting a cloud a step back, and short ones through it)
    if (t > end || T < .015) break;
    vec3 p = d * t; float dn = vapour(p, e, true);
    if (dn < .004) { t += clear > .5 ? big : small; clear = min(1., clear + .2); continue; }
    if (clear > .9) { t -= big - small; clear = 0.; continue; }
    clear = 0.;
    vec3 l = normalize(vec3(-500., 3300., -4300.) - p); // (the light stands low behind the lens, nearer than they do: each is lit on the side it turns to it)
    float c = dot(d, l), ph = hg(c, .5) * .3 + hg(c, -.2) * .5 + .34;
    float od = 0., st = 70.;
    for (int j = 0; j < 6; j++) { od += vapour(p + l * st, e, j < 3) * st * .62; st *= 1.72; }
    float tau = od * .0046, k = clamp((p.y - 250.) / 4200., 0., 1.);
    float beam = exp(-tau) * .92 + .3 * exp(-tau * .3) + .1 * exp(-tau * .08);
    vec3 sky = mix(vec3(.36, .2, .56), vec3(.17, .1, .42), smoothstep(0., .8, k)) * (.55 + .45 * exp(-dn * 1.4)); // (darker down in its folds)
    vec3 light = mix(vec3(1.12, .72, .96), vec3(1.05, .82, 1.1), k) * beam * ph * 1.2 + sky * .72;
    float a = 1. - exp(-dn * small * .0085);
    float far = smoothstep(5000., 17000., t) * .45 + .4 * (1. - smoothstep(0., .24, k)); // (the far ones, and all their feet, in the haze)
    col += T * a * mix(light, ${v3(SKY.haze)} * 1.04, far); T *= 1. - a; t += small;
  }
  float al = 1. - T;
  // combed-out ice far above them
  vec2 h = d.xz / (d.y + .2); float w = airN(h * 1.1 + 9.);
  float f = airN(vec2(h.x * 1.2 + w, h.y * 3.4 - h.x + w * 2.)) * .55 + airN(vec2(h.x * 3.1, h.y * 8.3 + w * 3.)) * .3 + airN(h * vec2(7., 17.)) * .15;
  f = smoothstep(.55, .86, f) * smoothstep(.42, .66, airN(h * .6 + 2.)) * .34 * smoothstep(.06, .3, d.y) * smoothstep(1., .8, vUv.y);
  col += T * f * vec3(.82, .6, 1.); al += (1. - al) * f;
  gl_FragColor = vec4(col, al);
}`;
export const OTHER_SKY_SHADERS = { dome: [VERT, DOME], still: [VERT, STILL_FRAG], clouds: ['varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', CLOUDS] };

export function createOtherSky(renderer) {
  const cube = new THREE.WebGLCubeRenderTarget(touch ? 512 : 768, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const W = QUALITY === 'low' ? 2048 : touch ? 3072 : 4096, HGT = Math.round(W * 0.19), TX = 16, TY = 4;
  const strip = new THREE.WebGLRenderTarget(W, HGT, { depthBuffer: false, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const noise = { value: noiseTexture() };
  const U = {
    uStill: { value: cube.texture }, uStrip: { value: strip.texture }, uSwing: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uAirNoise: noise,
    uHaze: { value: new THREE.Color(...SKY.haze) },
    // (what post.js asks of a sky: where the light is, how much cloud stands before it, its colour)
    uDir: { value: new THREE.Vector3(...LIGHT) }, uCover: { value: 0.35 }, uHalo: { value: new THREE.Color(...SKY.glow) },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 48, 24), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.renderOrder = 900; dome.frustumCulled = false;

  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), cloudScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uAirNoise: noise, uSteps: { value: QUALITY === 'low' ? 48 : touch ? 84 : 120 } }, vertexShader: OTHER_SKY_SHADERS.clouds[0], fragmentShader: CLOUDS, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  quad.frustumCulled = false; cloudScene.add(quad);
  let tile = 0, stilled = false;

  function bakeStill() {
    const sc = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ uniforms: { uAirNoise: noise, uPlanet: { value: 0 } }, vertexShader: VERT, fragmentShader: STILL_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }));
    m.frustumCulled = false; sc.add(m);
    const prev = renderer.getRenderTarget(), cam = new THREE.CubeCamera(0.1, 50, cube);
    cam.update(renderer, sc);
    renderer.setRenderTarget(prev);
    m.geometry.dispose(); m.material.dispose(); stilled = true;
  }
  return {
    dome, uniforms: U, cube, strip,
    get ready() { return stilled && tile >= TX * TY; },
    /** work out a piece more of it (n pieces: the cube first, then the clouds' strip); true once it is all there */
    bake(n = 1) {
      if (!stilled) { bakeStill(); if (--n <= 0) return false; }
      const prev = renderer.getRenderTarget(), auto = renderer.autoClear, w = W / TX, h = Math.ceil(HGT / TY);
      renderer.autoClear = false;
      for (; n > 0 && tile < TX * TY; n--, tile++) {
        strip.scissorTest = true; strip.scissor.set((tile % TX) * w, Math.floor(tile / TX) * h, w, h);
        renderer.setRenderTarget(strip); renderer.render(cloudScene, flat);
      }
      renderer.setRenderTarget(prev); renderer.autoClear = auto;
      return tile >= TX * TY;
    },
    update(now, camera) {
      U.uTime.value = now / 1000;
      U.uSwing.value = Math.sin(now * 0.000011) * 0.012; // (the clouds drift a few degrees, over many minutes, and back)
      dome.position.copy(camera.position);
    },
  };
}
