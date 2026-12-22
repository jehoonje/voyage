// Full-screen finishing pass, aiming at a soft "dreamlike" film look:
// dusk split-toning (violet shadows, warm highlights), gentle contrast,
// a fine ordered dither + grain for texture, and a vignette.
// Under the sea (underwater.js: setUnder) it also takes the colour out with depth (reds first, then greens), lets the
// bright bits bloom (a lure's glow, the sun's window overhead) and softens what is well before or beyond the diver
// (depth of field, read from the scene's depth: the target carries a depth texture only while under).
//
// The light (Settings → Graphics: on but for Low): what light does in air on its way to the eye, from the depth of
// each pixel and where the sun (or the moon) stands —
//   · the air between you and the land scatters sunlight toward you, much more of it near the sun's direction
//     (Henyey–Greenstein, g ≈ 0.75, as haze does): the far land glows golden toward a low sun, stays cool away from it;
//   · light shafts: where the sky shows round the edges of trees, ridges and clouds near the sun, the lit air behind
//     them streams out in rays (screen-space light scattering, Mitchell, GPU Gems 3 ch. 13: the occluded sky marched
//     toward the sun's point with decay), and the dark between them is where shadow falls through the air;
//   · bloom: the brightest light spills a little into its surroundings (the eye's own scatter), on a soft knee;
//   · contact shade (ambient occlusion): where things meet — a trunk and the ground, a rock half sunk, the folds of a
//     bush — less of the sky's light gets in, so it is darker there (a short-range estimate from the depth: points
//     close round each one, how much of its open half they fill);
//   · in mist and fog with the sun (or the moon) behind you: the fogbow — the rainbow of droplets too small to part the
//     colours, so a broad white arc at ~38° round the point opposite the sun, faintly red outside, bluish inside — and
//     round that point itself the glory, small coloured rings (diffraction: each colour's rings a little wider than
//     the one before, red widest);
//   · over hot ground (the desert, the salt flats by day) the air near the ground is thinner and bends light back
//     up: far off, just under the horizon, the ground shows the sky above it upside down — the "water" of a mirage,
//     shimmering, that is never there when you reach it (an inferior mirage); and the air over it wavers;
//   · the dazzle of standing in a sky lens' burning spot.
// It is worked at a quarter of the resolution (three small passes), then laid in before the grade.
import * as THREE from 'three';
import { Q } from './quality.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tDepth;
uniform float uTime, uCell, uLevels, uDusk, uNight, uAurora;
uniform float uUnder, uDepth, uNear, uFar, uFocus, uFogFar;
uniform vec3 uTint, uUpView;
uniform vec2 uTexel, uTan;
uniform sampler2D tLight, tAO;
uniform vec2 uAOTexel;
uniform float uAO;
uniform float uLightOn, uMie, uHaze, uGlare, uBloom, uRays, uMist, uHeat;
uniform vec3 uSunView, uSunCol;
varying vec2 vUv;
float viewZ(float d){ float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 underSea(vec3 c){
  // depth of field: sharp round the diver (uFocus away), softer before and well beyond
  float z = viewZ(texture2D(tDepth, vUv).x);
  float coc = clamp((abs(z - uFocus) - 6.) / (z * .9 + 8.), 0., 1.) * .75; // (gentle: what is well off goes soft)
  if (coc > .02) {
    vec3 acc = c; float wsum = 1.;
    for (int i = 0; i < 12; i++) {
      float fi = float(i), a = fi * 2.39996, r = sqrt((fi + .5) / 12.) * coc * 5.;
      vec2 o = vec2(cos(a), sin(a)) * r * uTexel;
      float zz = viewZ(texture2D(tDepth, vUv + o).x);
      float w = zz > uFocus - .5 ? 1. : .35; // (what stands in front of the focus bleeds less)
      acc += texture2D(tDiffuse, vUv + o).rgb * w; wsum += w;
    }
    c = mix(c, acc / wsum, min(1., coc * 1.3));
  }
  // bloom: the bright bits bleed into the dark round them
  vec3 bl = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854;
    vec2 o = vec2(cos(a), sin(a)) * uTexel;
    bl += max(texture2D(tDiffuse, vUv + o * 5.).rgb - .78, 0.) + max(texture2D(tDiffuse, vUv + o * 13.).rgb - .78, 0.) * .7;
  }
  c += bl * .22;
  // the water's haze is not one colour: brighter looking up toward the light, darker looking down into the deep
  float ry = dot(normalize(vec3((vUv * 2. - 1.) * uTan, -1.)), uUpView);
  float far = clamp(z / max(uFogFar, 1.), 0., 1.);
  c *= mix(vec3(1.), mix(vec3(.5, .58, .78), vec3(1.25, 1.62, 1.58), ry * .5 + .5), far * .85); // (up toward the light it pales to cyan; down, a deeper blue)
  // the sea takes the colour out with depth: reds go first, then greens, leaving blue
  c *= exp(-uDepth * vec3(.05, .017, .008));
  c = mix(c, uTint * (.6 + 1.4 * dot(c, vec3(.3, .6, .1))), .14);
  return c;
}
float bayer4(vec2 p){
  // 4×4 Bayer = 4·M2(low bits) + M2(high bits), with M2 = [0 2; 3 1]
  vec2 i = mod(floor(p), 4.);
  vec2 lo = mod(i, 2.), hi = floor(i / 2.);
  float a = lo.x + lo.y * 2.;
  float b = hi.x + hi.y * 2.;
  float m2a = a == 0. ? 0. : a == 1. ? 2. : a == 2. ? 3. : 1.;
  float m2b = b == 0. ? 0. : b == 1. ? 2. : b == 2. ? 3. : 1.;
  return (m2a * 4. + m2b) / 16.;
}
// the light in the air (see the top of the file)
vec3 airLight(vec3 c){
  float d = texture2D(tDepth, vUv).x;
  float z = viewZ(d);
  vec3 ray = normalize(vec3((vUv * 2. - 1.) * uTan, -1.));
  float mu = dot(ray, uSunView);
  // Henyey–Greenstein, normalised to 1 straight at the sun
  const float g = .75;
  float hg = pow((1. - g) * (1. - g) / (1. + g * g - 2. * g * mu), 1.5);
  float sky = step(.99995, d);
  // contact shade (quarter size, softened as it is read)
  float ao = (texture2D(tAO, vUv + uAOTexel * vec2(-.5, -.5)).r + texture2D(tAO, vUv + uAOTexel * vec2(.5, -.5)).r
            + texture2D(tAO, vUv + uAOTexel * vec2(-.5, .5)).r + texture2D(tAO, vUv + uAOTexel * vec2(.5, .5)).r) * .25;
  c *= mix(1., ao, uAO);
  float air = (1. - exp(-z / max(uHaze, 1.))) * (1. - sky);
  c += uSunCol * hg * air * uMie;
  // the fogbow and the glory, in the mist (see the top of the file)
  if (uMist > .01) {
    float th = acos(clamp(-mu, -1., 1.)) * 57.29578; // degrees from the point opposite the light
    float w = mix(air, 1., sky) * uMist;
    float bow = smoothstep(31., 35.5, th) * (1. - smoothstep(39.5, 42.5, th));
    vec3 bc = vec3(1.) + vec3(.3, -.04, -.22) * smoothstep(37.5, 41.5, th) + vec3(-.18, .02, .22) * (1. - smoothstep(32., 35., th));
    vec3 rings = .5 + .5 * cos(6.2832 * th / (vec3(1.75, 1.45, 1.2)));
    float glory = exp(-th / 2.2) * step(th, 9.);
    c += uSunCol * (bc * bow * .22 + rings * glory * .5) * w;
  }
  // light shafts and bloom, from the quarter-size passes
  vec4 L = texture2D(tLight, vUv);
  c += uSunCol * L.a * uRays;
  c += L.rgb * uBloom;
  return c;
}
// the mirage and the heat haze over hot ground (see the top of the file)
vec3 mirage(vec3 c){
  float d = texture2D(tDepth, vUv).x;
  float z = viewZ(d);
  vec3 ray = normalize(vec3((vUv * 2. - 1.) * uTan, -1.));
  float el = dot(ray, uUpView); // how far above (or below) the horizon this pixel looks
  float far = smoothstep(70., 160., z) * (1. - step(.99995, d));
  float band = smoothstep(-.045, -.012, el) * (1. - smoothstep(-.004, .002, el));
  float k = far * band * uHeat;
  if (k < .01) return c;
  vec3 rr = ray - 2. * el * uUpView; // the ray bent back up: the sky (and the far land) just above the horizon
  float wob = sin(vUv.x * 160. + uTime * 7.) * sin(vUv.y * 90. - uTime * 5.) * .0015;
  vec2 uv = (rr.xy / -rr.z) / uTan * .5 + .5 + vec2(wob, wob * .6);
  if (rr.z > -.01 || uv.y > 1. || uv.y < 0.) return c;
  vec3 m = texture2D(tDiffuse, uv).rgb;
  return mix(c, m, k * .85);
}
void main(){
  vec2 heatUv = vUv;
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (uLightOn > .5 && uUnder < .5 && uHeat > .01) {
    // the air over hot ground wavers: the far, low part of the view shimmers a little
    float hz = smoothstep(40., 140., viewZ(texture2D(tDepth, vUv).x)) * (1. - step(.99995, texture2D(tDepth, vUv).x));
    vec2 o = vec2(sin(vUv.y * 220. + uTime * 9.), cos(vUv.x * 170. - uTime * 7.)) * uTexel * 1.3 * hz * uHeat;
    c = texture2D(tDiffuse, vUv + o).rgb;
    c = mirage(c);
  }
  if (uLightOn > .5 && uUnder < .5) c = airLight(c);
  if (uUnder > .5) c = underSea(c);
  c = mix(c, vec3(1., .97, .9), uGlare * .55); // the dazzle of a lens' burning spot
  float l = dot(c, vec3(.299, .587, .114));

  // split toning: violet / teal shadows, warm highlights (stronger at dusk)
  vec3 shadowTint = mix(vec3(.11, .07, .2), vec3(.04, .07, .17), uNight);
  vec3 hiTint = mix(vec3(1., .97, .92), vec3(1.05, .9, .9), uDusk);
  c = mix(c, c * hiTint, smoothstep(.35, 1., l));
  c += shadowTint * (1. - smoothstep(0., .5, l)) * (.28 + .12 * uDusk);

  // gentle S-curve and a touch of saturation
  vec3 cc = clamp(c, 0., 1.);
  c = mix(c, cc * cc * (3. - 2. * cc), .3 * (1. - .8 * uNight));
  c = pow(max(c, 0.), vec3(1. - .3 * uNight)); // lift darks at night so it stays readable
  c += vec3(.01, .014, .028) * uNight;
  c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, 1.06);

  // vignette
  vec2 q = vUv - .5;
  c *= 1. - dot(q, q) * .6;

  // texture: ordered dither into a reduced palette, plus soft moving grain. Not in an aurora's light: its soft
  // green-teal glow would break into dots; there the palette is fine enough not to band, and the grain light
  float aur = uAurora * smoothstep(.04, .14, c.g - c.r) * smoothstep(.02, .08, c.g + c.b - 2. * c.r);
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  float bd = mix(bayer4(cell), .5, aur);
  float lv = mix(uLevels, 255., aur);
  c = floor(c * lv + bd) / lv;
  float n = fract(sin(dot(cell + floor(uTime * 18.) * 1.37, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - .5) * .03 * (1. - .75 * aur);

  gl_FragColor = vec4(c, 1.);
}`;

/* the light's quarter-size passes */
const PREP_FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tDepth;
uniform vec2 uSunUV, uAspect;
uniform float uSunOn;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(.299, .587, .114));
  float w = smoothstep(.8, 1., l); // (only what is near white: the picture is drawn in 0..1, so that is the light's brightest)
  // the sky showing near the sun: what the shafts are made of
  float sky = step(.99995, texture2D(tDepth, vUv).x);
  vec2 q = (vUv - uSunUV) * uAspect;
  float near = exp(-dot(q, q) * 7.);
  gl_FragColor = vec4(c * w * w, sky * near * uSunOn * (.35 + .65 * smoothstep(.45, .95, l)));
}`;
const BLUR_H_FRAG = /* glsl */ `
uniform sampler2D tIn; uniform vec2 uTexel;
varying vec2 vUv;
void main(){
  vec3 s = texture2D(tIn, vUv).rgb * .227;
  s += (texture2D(tIn, vUv + vec2(uTexel.x * 1.38, 0.)).rgb + texture2D(tIn, vUv - vec2(uTexel.x * 1.38, 0.)).rgb) * .316;
  s += (texture2D(tIn, vUv + vec2(uTexel.x * 3.23, 0.)).rgb + texture2D(tIn, vUv - vec2(uTexel.x * 3.23, 0.)).rgb) * .07;
  gl_FragColor = vec4(s, texture2D(tIn, vUv).a);
}`;
const FINISH_FRAG = /* glsl */ `
uniform sampler2D tIn; uniform vec2 uTexel, uSunUV;
uniform float uSamples;
varying vec2 vUv;
void main(){
  vec3 s = texture2D(tIn, vUv).rgb * .227;
  s += (texture2D(tIn, vUv + vec2(0., uTexel.y * 1.38)).rgb + texture2D(tIn, vUv - vec2(0., uTexel.y * 1.38)).rgb) * .316;
  s += (texture2D(tIn, vUv + vec2(0., uTexel.y * 3.23)).rgb + texture2D(tIn, vUv - vec2(0., uTexel.y * 3.23)).rgb) * .07;
  // the shafts: march toward the sun's point, gathering the sky that shows, each step fainter
  vec2 dlt = (vUv - uSunUV) * (.92 / uSamples);
  vec2 p = vUv; float acc = 0., dec = 1.;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  p -= dlt * jit;
  for (int i = 0; i < 28; i++) {
    if (float(i) >= uSamples) break;
    p -= dlt;
    acc += texture2D(tIn, p).a * dec;
    dec *= .955;
  }
  gl_FragColor = vec4(s, acc / uSamples * 2.2);
}`;

// day → dusk → (a, b, c): a by night, b by day, c in a low sun
const mix3 = (a, b, c, day, dusk) => (a + (b - a) * day) + (c - (a + (b - a) * day)) * dusk;

const AO_FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uTan;
uniform float uNear, uFar, uAOSamples;
varying vec2 vUv;
float viewZ(float d){ float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 viewPos(vec2 uv){ float z = viewZ(texture2D(tDepth, uv).x); return vec3((uv * 2. - 1.) * uTan * z, -z); }
void main(){
  float d = texture2D(tDepth, vUv).x;
  vec3 p = viewPos(vUv);
  vec3 n = normalize(cross(dFdx(p), dFdy(p)) + vec3(0., 0., 1e-6)); // (taken before any branch: derivatives need every pixel)
  if (d > .99995) { gl_FragColor = vec4(1.); return; }
  if (dot(n, p) > 0.) n = -n; // (facing the eye)
  const float R = 1.1; // m: how far round a point it looks
  float rs = R / -p.z / uTan.y * .5;
  float asp = uTan.x / uTan.y;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
  float occ = 0.;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    if (fi >= uAOSamples) break;
    float a = fi * 2.39996 + jit, rr = sqrt((fi + .5) / uAOSamples);
    vec2 o = vec2(cos(a) / asp, sin(a)) * rr * rs;
    vec3 v = viewPos(vUv + o) - p;
    float dist = length(v) + 1e-4;
    occ += max(0., dot(n, v / dist) - .12) * (1. - smoothstep(R * .6, R * 1.8, dist));
  }
  float ao = clamp(1. - occ / uAOSamples * 1.6, 0., 1.);
  ao = mix(ao, 1., smoothstep(35., 80., -p.z)); // (only near at hand: far off it would only be noise)
  gl_FragColor = vec4(ao, ao, ao, 1.);
}`;

export function createPost(renderer) {
  const size = new THREE.Vector2();
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  const SAMPLES = renderer.getPixelRatio() < 2 ? 4 : 2;
  rt.samples = SAMPLES; // MSAA inside the target (the canvas' own AA is bypassed)
  // the light (top of the file): on unless the graphics are set Low, or ?light=0. It needs the scene's depth, which
  // the target then always carries (MSAA kept: three resolves the depth too)
  let LIGHT = Q.light > 0 && !!renderer.capabilities.isWebGL2 && !(typeof location !== 'undefined' && /[?&]light=0/.test(location.search));
  if (LIGHT) rt.depthTexture = new THREE.DepthTexture(1, 1);
  const uniforms = {
    tDiffuse: { value: rt.texture }, uTime: { value: 0 }, uCell: { value: 1 },
    uLevels: { value: 30 }, uDusk: { value: 0 }, uNight: { value: 0 }, uAurora: { value: 0 },
    tDepth: { value: null }, uUnder: { value: 0 }, uDepth: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uFocus: { value: 6 },
    uTint: { value: new THREE.Color(0x0b3a46) }, uTexel: { value: new THREE.Vector2(1, 1) },
    uFogFar: { value: 50 }, uUpView: { value: new THREE.Vector3(0, 1, 0) }, uTan: { value: new THREE.Vector2(1, 1) },
    tAO: { value: null }, uAOTexel: { value: new THREE.Vector2(1, 1) }, uAO: { value: 0 },
    tLight: { value: null }, uLightOn: { value: LIGHT ? 1 : 0 }, uMie: { value: 0 }, uHaze: { value: 150 }, uGlare: { value: 0 },
    uBloom: { value: 0 }, uRays: { value: 0 }, uMist: { value: 0 }, uHeat: { value: 0 }, uSunView: { value: new THREE.Vector3(0, 0, -1) }, uSunCol: { value: new THREE.Color() },
  };
  if (LIGHT) uniforms.tDepth.value = rt.depthTexture;
  // under the sea the target carries a depth texture (for the depth of field), without MSAA (the plain, sure way);
  // back up, it goes as it was. A change re-makes the target once.
  let deep = false;
  function setDeep(on) {
    if (LIGHT || on === deep) return; // (with the light on the target has its depth all the time)
    deep = on;
    rt.dispose();
    if (on) { rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); rt.samples = 0; }
    else { if (rt.depthTexture) rt.depthTexture.dispose(); rt.depthTexture = null; rt.samples = SAMPLES; }
    uniforms.tDepth.value = rt.depthTexture;
  }
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false }),
  );
  quad.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(quad);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // the light's passes, at a quarter of the size
  const lt = LIGHT ? [0, 1, 2].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })) : null;
  const sun = { uv: new THREE.Vector2(0.5, 0.5), on: 0, dir: new THREE.Vector3(0, 1, 0), col: new THREE.Color(), k: 0, mie: 0, haze: 150 };
  const lightU = {
    tDiffuse: { value: rt.texture }, tDepth: { value: rt.depthTexture }, tIn: { value: null },
    uSunUV: { value: sun.uv }, uSunOn: { value: 0 }, uAspect: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2(1, 1) },
    uSamples: { value: matchMedia('(pointer: coarse)').matches ? 16 : 28 },
    uTan: uniforms.uTan, uNear: uniforms.uNear, uFar: uniforms.uFar, uAOSamples: { value: matchMedia('(pointer: coarse)').matches ? 8 : 12 },
  };
  const pass = (frag) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: lightU, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false }));
    m.frustumCulled = false; const sc = new THREE.Scene(); sc.add(m); return sc;
  };
  const passes = LIGHT ? { prep: pass(PREP_FRAG), blurH: pass(BLUR_H_FRAG), finish: pass(FINISH_FRAG), ao: pass(AO_FRAG) } : null;
  if (LIGHT) { uniforms.tLight.value = lt[0].texture; uniforms.tAO.value = lt[2].texture; }
  const ndc = new THREE.Vector3();
  let checked = false;
  function lightOff() {
    LIGHT = false;
    uniforms.uLightOn.value = 0;
    rt.dispose(); if (rt.depthTexture) rt.depthTexture.dispose(); rt.depthTexture = null; uniforms.tDepth.value = null;
    console.warn('post: the light in the air is off (this device would not give the depth it needs)');
  }

  let scale = 1; // the scene is drawn at this share of the screen's resolution, then scaled up (main.js lowers it
                 // a little only while frames are running slow)
  function resize() {
    renderer.getDrawingBufferSize(size);
    rt.setSize(Math.max(1, Math.round(size.x * scale)), Math.max(1, Math.round(size.y * scale)));
    uniforms.uTexel.value.set(1 / rt.width, 1 / rt.height);
    if (rt.depthTexture) { rt.depthTexture.image.width = rt.width; rt.depthTexture.image.height = rt.height; }
    if (lt) {
      const qw = Math.max(1, Math.round(rt.width / 4)), qh = Math.max(1, Math.round(rt.height / 4));
      for (const t of lt) t.setSize(qw, qh);
      lightU.uTexel.value.set(1 / qw, 1 / qh);
      uniforms.uAOTexel.value.set(1 / qw, 1 / qh);
      lightU.uAspect.value.set(rt.width / rt.height, 1);
    }
    // texture cell ≈ 1.4 CSS px: visible as grain, too fine to read as pixels
    uniforms.uCell.value = Math.max(1, renderer.getPixelRatio() * 0.8);
  }
  resize();

  return {
    resize,
    get scale() { return scale; },
    /** where the world is drawn (shaders are built for it: warm.js) */
    get target() { return rt; },
    setScale(k) { if (Math.abs(k - scale) < 0.001) return; scale = k; resize(); },
    /** under the sea (underwater.js): k 0/1, the eye's depth (m), the water's colour; focus: how far the diver is */
    setUnder(k, depth, tint, focus, fogFar) {
      uniforms.uUnder.value = k; uniforms.uDepth.value = depth; uniforms.uTint.value.copy(tint);
      if (focus) uniforms.uFocus.value = focus;
      if (fogFar) uniforms.uFogFar.value = fogFar;
      setDeep(k > 0.5);
    },
    /** whether the light (top of the file) is drawn */
    get light() { return LIGHT; },
    /** the sun (or moon) for the light: dir (toward it, world), col (as it shines now), dusk / day 0..1, haze: m over
     *  which the air takes up half the view (the fog's reach), mist: 0..1 how thick the mist or fog is */
    setSun(dir, col, dusk, day, haze, mist = 0) {
      sun.dir.copy(dir); sun.col.copy(col); sun.haze = haze; sun.mist = mist;
      sun.k = Math.min(1, (col.r + col.g + col.b) / 2.4);
      sun.mie = mix3(0.1, 0.2, 0.42, day, dusk);
    },
    /** 0..1: how hot the ground round you is (the desert, a salt flat, by day): the mirage and the heat haze */
    setHeat(k) { uniforms.uHeat.value = k; },
    /** 0..1: standing in a lens' burning spot */
    setGlare(k) { uniforms.uGlare.value = k; },
    /** dusk 0..1, night 0..1 drive the grade */
    render(scene, camera, time, dusk, night, aurora = 0) {
      uniforms.uTime.value = time;
      uniforms.uAurora.value = aurora;
      uniforms.uDusk.value = dusk;
      uniforms.uNight.value = night;
      uniforms.uNear.value = camera.near; uniforms.uFar.value = camera.far;
      if (uniforms.uUnder.value > 0.5) {
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        uniforms.uTan.value.set(ty * camera.aspect, ty);
        uniforms.uUpView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      }
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      if (LIGHT && uniforms.uUnder.value < 0.5) {
        // where the sun stands on the screen (the camera's matrices are this frame's now)
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        uniforms.uTan.value.set(ty * camera.aspect, ty);
        uniforms.uSunView.value.copy(sun.dir).transformDirection(camera.matrixWorldInverse);
        uniforms.uUpView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
        ndc.copy(camera.position).addScaledVector(sun.dir, 1000).project(camera);
        const front = uniforms.uSunView.value.z < 0 ? 1 : 0;
        sun.uv.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
        const off = Math.max(Math.abs(ndc.x), Math.abs(ndc.y));
        lightU.uSunOn.value = front * (1 - Math.min(1, Math.max(0, (off - 1.1) / 0.6))) * sun.k;
        uniforms.uSunCol.value.copy(sun.col);
        uniforms.uMie.value = sun.mie * sun.k;
        uniforms.uHaze.value = sun.haze;
        uniforms.uMist.value = (sun.mist || 0) * sun.k;
        uniforms.uRays.value = 0.4 * lightU.uSunOn.value;
        uniforms.uBloom.value = 0.3;
        uniforms.uAO.value = 0.6;
        renderer.setRenderTarget(lt[2]); renderer.render(passes.ao, postCam);
        renderer.setRenderTarget(lt[0]); renderer.render(passes.prep, postCam);
        lightU.tIn.value = lt[0].texture; renderer.setRenderTarget(lt[1]); renderer.render(passes.blurH, postCam);
        lightU.tIn.value = lt[1].texture; renderer.setRenderTarget(lt[0]); renderer.render(passes.finish, postCam);
        if (!checked) { // once: should this device refuse the target's depth with MSAA, go on without the light
          checked = true;
          const gl = renderer.getContext();
          if (gl.getError() !== gl.NO_ERROR) lightOff();
        }
      }
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
  };
}

/** the shaders' sources (tools/lens-test.mjs compiles them) */
export const POST_SHADERS = { ao: [VERT, AO_FRAG], final: [VERT, FRAG], prep: [VERT, PREP_FRAG], blurH: [VERT, BLUR_H_FRAG], finish: [VERT, FINISH_FRAG] };
