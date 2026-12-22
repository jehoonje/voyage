// Full-screen finishing pass, aiming at a soft "dreamlike" film look:
// dusk split-toning (violet shadows, warm highlights), gentle contrast,
// a fine ordered dither + grain for texture, and a vignette.
// Under the sea (underwater.js: setUnder) it also takes the colour out with depth (reds first, then greens), lets the
// bright bits bloom (a lure's glow, the sun's window overhead) and softens what is well before or beyond the diver
// (depth of field, read from the scene's depth: the target carries a depth texture only while under).
//
// The light, before any of that, as an eye or a lens takes it:
//   · the scene is drawn into half floats, so a sun, a glint on the sea or a rune can be brighter than white (where the
//     device can: otherwise as before)
//   · what is brighter than white spills over (bloom): halved down five times over and gathered up again, so a small
//     glint has a small halo and the sun a wide one
//   · the sun's shafts: the open sky is marked in the picture (sky.js writes alpha 0 there); the light of it round the
//     sun is drawn out away from the sun, and whatever stands in the way — a ridge, a trunk, a cloud's edge — leaves
//     its dark lane in the haze
//   · the eye opens in the dark and narrows in the light, over a second or two: out from under the trees the meadow is
//     too bright for a moment (one texel that remembers how bright the picture was)
//   · highlights roll off toward white as film's do, instead of stopping dead
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tDepth;
uniform float uTime, uCell, uLevels, uDusk, uNight, uAurora;
uniform sampler2D tBloom, tShaft, tEye;
uniform float uBloom, uShaft, uExpose; uniform vec3 uShaftC;
uniform float uUnder, uDepth, uNear, uFar, uFocus, uFogFar;
uniform vec3 uTint, uUpView;
uniform vec2 uTexel, uTan;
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
// no number at all (a slip in some shader, which the filter would spread over nine pixels): take what lies beside it
bool lost(vec3 c){ float s = dot(c, vec3(1.)); return !(s > -1e4 && s < 1e5); }
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (lost(c)) { c = vec3(0.); float n = 0.; for (int i = 0; i < 4; i++) { vec2 o = (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) * 2.6; vec3 q = texture2D(tDiffuse, vUv + o * uTexel).rgb; if (!lost(q)) { c += q; n += 1.; } } c /= max(n, 1.); }
  if (uUnder > .5) c = underSea(c);
  else c += uShaftC * texture2D(tShaft, vUv).r * uShaft;
  c = mix(c, texture2D(tBloom, vUv).rgb, uBloom); // (light spills: it is taken from the bright as it is given round them)
  if (uExpose > .5) c *= texture2D(tEye, vec2(.5)).g;
  // film's shoulder: up to .8 as it is, and from there an ever gentler climb to white, losing colour on the way
  { float pk = max(c.r, max(c.g, c.b));
    if (pk > .8) { float q = .8 + .2 * (1. - exp(-(pk - .8) / .19)); c = mix(c * (q / pk), vec3(q), clamp((pk - .92) * .75, 0., .8)); } }
  float l = dot(c, vec3(.299, .587, .114));

  // split toning: violet / teal shadows, warm highlights (stronger at dusk)
  vec3 shadowTint = mix(vec3(.11, .07, .2), vec3(.04, .07, .17), uNight);
  vec3 hiTint = mix(vec3(1., .97, .92), vec3(1.05, .9, .9), uDusk);
  c = mix(c, c * hiTint, smoothstep(.35, 1., l));
  c += shadowTint * (1. - smoothstep(0., .5, l)) * (.28 + .12 * uDusk);

  // gentle S-curve and a touch of saturation
  vec3 cc = clamp(c, 0., 1.);
  c = mix(c, cc * cc * (3. - 2. * cc), .22 * (1. - .8 * uNight));
  c = pow(max(c, 0.), vec3(1. - .3 * uNight)); // lift darks at night so it stays readable
  c += vec3(.01, .014, .028) * uNight;
  // colour as film keeps it: quiet colours whole, loud ones eased back the louder they are (no raw greens and blues)
  { float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), s = (hi - lo) / max(hi, .1);
    c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, .96 - .27 * smoothstep(.4, .95, s) * smoothstep(.12, .5, hi)); }

  // vignette
  vec2 q = vUv - .5;
  c *= 1. - dot(q, q) * .42;

  // texture: ordered dither into a reduced palette, plus soft moving grain. Not in an aurora's light: its soft
  // green-teal glow would break into dots; there the palette is fine enough not to band, and the grain light
  float aur = uAurora * smoothstep(.04, .14, c.g - c.r) * smoothstep(.02, .08, c.g + c.b - 2. * c.r);
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  float bd = mix(bayer4(cell), .5, aur);
  float lv = mix(uLevels, 255., aur);
  c = floor(c * lv + bd) / lv;
  float n = fract(sin(dot(cell + floor(uTime * 18.) * 1.37, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - .5) * .02 * (1. - .75 * aur);

  gl_FragColor = vec4(c, 1.);
}`;

const DOWN = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
vec3 at(float x, float y){ vec3 c = texture2D(tDiffuse, vUv + vec2(x, y) * uTexel).rgb; float s = dot(c, vec3(1.)); return s > -1e4 && s < 1e5 ? c : vec3(0.); }
float w(vec3 c){ return 1. / (1. + max(c.r, max(c.g, c.b))); } // (a single blazing pixel must not flicker the whole halo)
void main(){
  vec3 a = at(-1., -1.), b = at(1., -1.), c = at(-1., 1.), d = at(1., 1.), e = at(0., 0.);
  vec3 o = at(-2., 0.), p = at(2., 0.), q = at(0., -2.), r = at(0., 2.);
  if (uFirst > .5) {
    a = min(a, vec3(6.)); b = min(b, vec3(6.)); c = min(c, vec3(6.)); d = min(d, vec3(6.)); e = min(e, vec3(6.));
    float wa = w(a), wb = w(b), wc = w(c), wd = w(d), we = w(e) * 1.5;
    gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.); return;
  }
  gl_FragColor = vec4((a + b + c + d) * .15 + e * .16 + (o + p + q + r) * .06, 1.);
}`;
const UP = /* glsl */ `
uniform sampler2D tDiffuse, tBase; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
vec3 at(float x, float y){ return texture2D(tDiffuse, vUv + vec2(x, y) * uTexel).rgb; }
void main(){
  vec3 s = at(0., 0.) * 4. + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2. + at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.);
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s / 16., uMix), 1.);
}`;
// the open sky near the sun: how bright it is there
const SHAFT_MASK = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uSun, uSoft; uniform float uAspect; varying vec2 vUv;
void main(){
  // (seen soft: a hard edge here would be drawn out into a hard-edged bar across the whole sky; and nothing at the
  // picture's own rim, or it would be smeared on beyond it for a sun out of view)
  vec4 c = vec4(0.); for (int i = 0; i < 9; i++) c += texture2D(tDiffuse, vUv + (vec2(float(i - i / 3 * 3), float(i / 3)) - 1.) * uSoft) / 9.;
  vec2 rim = smoothstep(vec2(0.), vec2(.14), vUv) * smoothstep(vec2(0.), vec2(.14), 1. - vUv);
  float open = (1. - clamp(c.a, 0., 1.)) * rim.x * rim.y, d = length((vUv - uSun) * vec2(uAspect, 1.));
  float lum = dot(min(c.rgb, vec3(1.4)), vec3(.35, .5, .15));
  gl_FragColor = vec4(vec3(open * smoothstep(.25, 1., lum) * exp(-d * d * 3.2)), 1.);
}`;
// drawn out away from the sun, eight looks at a time (twice over: sixty-four in all)
const SHAFT_BLUR = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uReach; varying vec2 vUv;
void main(){
  vec2 st = (uSun - vUv) * uReach / 8.; float s = 0., w = 1., ws = 0.;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  for (int i = 0; i < 8; i++) { s += texture2D(tDiffuse, vUv + st * (float(i) + j * .6)).r * w; ws += w; w *= .93; }
  gl_FragColor = vec4(vec3(s / ws), 1.);
}`;
// one texel: r the brightness it has got used to, g what it multiplies the picture by for it
const EYE = /* glsl */ `
uniform sampler2D tDiffuse, tBase; uniform float uK, uNight; varying vec2 vUv;
void main(){
  float l = 0.;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { // (the middle of the picture counts for more)
    vec2 q = (vec2(float(i), float(j)) + .5) / 4.; vec3 c = min(texture2D(tDiffuse, q).rgb, vec3(1.5));
    l += log(dot(c, vec3(.299, .587, .114)) + .02) * (abs(q.x - .5) < .3 && abs(q.y - .5) < .3 ? .13 : .04);
  }
  l = exp(l);
  float was = texture2D(tBase, vec2(.5)).r, now = was > 0. ? mix(was, l, uK) : l;
  float want = mix(.47, .17, uNight);
  gl_FragColor = vec4(now, clamp(pow(want / max(now, .02), .34), .92, mix(1.32, 1.16, uNight)), 0., 1.);
}`;

/** plain: the Low setting: 8-bit, no eye that adapts, a halo less */
export function createPost(renderer, { plain = false } = {}) {
  const size = new THREE.Vector2();
  // half floats, where the device can draw into them (every phone of the last many years); else as it always was
  const HDR = !plain && !!(renderer.extensions && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')));
  const TYPE = HDR ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, type: TYPE });
  const SAMPLES = renderer.getPixelRatio() < 2 ? 4 : 2;
  rt.samples = SAMPLES; // MSAA inside the target (the canvas' own AA is bypassed)
  const uniforms = {
    tDiffuse: { value: rt.texture }, uTime: { value: 0 }, uCell: { value: 1 },
    uLevels: { value: 88 }, uDusk: { value: 0 }, uNight: { value: 0 }, uAurora: { value: 0 },
    tDepth: { value: null }, uUnder: { value: 0 }, uDepth: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uFocus: { value: 6 },
    uTint: { value: new THREE.Color(0x0b3a46) }, uTexel: { value: new THREE.Vector2(1, 1) },
    tBloom: { value: null }, tShaft: { value: null }, tEye: { value: null }, uBloom: { value: 0.1 }, uShaft: { value: 0 }, uShaftC: { value: new THREE.Color(1, 0.8, 0.6) }, uExpose: { value: HDR ? 1 : 0 },
    uFogFar: { value: 50 }, uUpView: { value: new THREE.Vector3(0, 1, 0) }, uTan: { value: new THREE.Vector2(1, 1) },
  };
  // under the sea the target carries a depth texture (for the depth of field), without MSAA (the plain, sure way);
  // back up, it goes as it was. A change re-makes the target once.
  let deep = false;
  function setDeep(on) {
    if (on === deep) return;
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

  /* ---- the passes of light ---- */
  const LV = plain ? 4 : 5, mk = (type = TYPE) => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type });
  const down = Array.from({ length: LV }, () => mk()), up = Array.from({ length: LV - 1 }, () => mk());
  const shaftA = mk(THREE.UnsignedByteType), shaftB = mk(THREE.UnsignedByteType);
  const eye = [mk(), mk()]; for (const e of eye) { e.texture.minFilter = e.texture.magFilter = THREE.NearestFilter; }
  let eyeAt = 0, lastEye = 0;
  const pass = (frag, u) => new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, ...u }, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const M = {
    down: pass(DOWN, { uFirst: { value: 0 } }), up: pass(UP, { uMix: { value: 0.6 } }), mask: pass(SHAFT_MASK, { uSun: { value: new THREE.Vector2() }, uSoft: { value: new THREE.Vector2() }, uAspect: { value: 1 } }),
    blur: pass(SHAFT_BLUR, { uSun: { value: new THREE.Vector2() }, uReach: { value: 0.6 } }), eye: pass(EYE, { uK: { value: 1 }, uNight: { value: 0 } }),
  };
  const fsScene = new THREE.Scene(), fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.down);
  fsQuad.frustumCulled = false; fsScene.add(fsQuad);
  function run(mat, src, dst, base = null) {
    const u = mat.uniforms;
    u.tDiffuse.value = src.texture; u.tBase.value = base ? base.texture : null; u.uTexel.value.set(1 / src.width, 1 / src.height);
    fsQuad.material = mat;
    renderer.setRenderTarget(dst); renderer.render(fsScene, postCam);
  }
  const sunV = new THREE.Vector3();
  function light(camera, time, sky, night) {
    // the halos: down by halves, and up again
    M.down.uniforms.uFirst.value = 1; run(M.down, rt, down[0]);
    M.down.uniforms.uFirst.value = 0; for (let i = 1; i < LV; i++) run(M.down, down[i - 1], down[i]);
    for (let i = LV - 2; i >= 0; i--) run(M.up, i === LV - 2 ? down[LV - 1] : up[i + 1], up[i], down[i]);
    uniforms.tBloom.value = up[0].texture;
    // the eye
    if (HDR) {
      const dt = lastEye ? Math.min(0.25, Math.max(0, time - lastEye)) : 9; lastEye = time;
      M.eye.uniforms.uK.value = dt > 8 ? 1 : 1 - Math.exp(-dt * 1.1); M.eye.uniforms.uNight.value = night;
      run(M.eye, down[LV - 1], eye[1 - eyeAt], eye[eyeAt]); eyeAt = 1 - eyeAt;
      uniforms.tEye.value = eye[eyeAt].texture;
    }
    // the shafts, with the sun (or the moon) before you
    let k = 0;
    if (sky && uniforms.uUnder.value < 0.5) {
      sunV.copy(sky.uDir.value).transformDirection(camera.matrixWorldInverse);
      if (sunV.z < -0.12) {
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), sx = sunV.x / -sunV.z / (ty * camera.aspect), sy = sunV.y / -sunV.z / ty;
        const out = Math.max(Math.abs(sx), Math.abs(sy));
        k = Math.max(0, 1 - Math.max(0, out - 0.8) / 1.1) * Math.min(1, (-sunV.z - 0.12) * 4);
        if (k > 0.01) {
          M.mask.uniforms.uSun.value.set(sx * 0.5 + 0.5, sy * 0.5 + 0.5); M.blur.uniforms.uSun.value.copy(M.mask.uniforms.uSun.value); M.mask.uniforms.uAspect.value = camera.aspect; M.mask.uniforms.uSoft.value.set(0.011 / camera.aspect, 0.011);
          run(M.mask, rt, shaftA);
          M.blur.uniforms.uReach.value = 0.75; run(M.blur, shaftA, shaftB);
          M.blur.uniforms.uReach.value = 0.75 / 8; run(M.blur, shaftB, shaftA);
          uniforms.tShaft.value = shaftA.texture;
        }
      }
    }
    const day = 1 - night, low = 1 - Math.min(1, Math.max(0, sky ? sky.uDir.value.y : 1) / 0.75); // (a low sun shines through the most air)
    uniforms.uShaft.value = k * (sky ? (0.1 + 0.42 * low) * (day * 0.85 + 0.15) * (1 - sky.uCover.value * 0.55) : 0);
    if (sky) uniforms.uShaftC.value.copy(sky.uHalo.value);
  }

  let scale = 1; // the scene is drawn at this share of the screen's resolution, then scaled up (main.js lowers it
                 // a little only while frames are running slow)
  function resize() {
    renderer.getDrawingBufferSize(size);
    rt.setSize(Math.max(1, Math.round(size.x * scale)), Math.max(1, Math.round(size.y * scale)));
    uniforms.uTexel.value.set(1 / rt.width, 1 / rt.height);
    for (let i = 0; i < LV; i++) { const w = Math.max(2, rt.width >> (i + 2)), h = Math.max(2, rt.height >> (i + 2)); down[i].setSize(w, h); if (i < LV - 1) up[i].setSize(w, h); }
    shaftA.setSize(Math.max(2, rt.width >> 2), Math.max(2, rt.height >> 2)); shaftB.setSize(shaftA.width, shaftA.height);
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
    /** dusk 0..1, night 0..1 drive the grade; sky: the sky's uniforms (sky.js), for the sun's shafts */
    render(scene, camera, time, dusk, night, aurora = 0, sky = null) {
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
      light(camera, time, sky, night);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
  };
}
