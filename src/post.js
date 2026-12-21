// Full-screen finishing pass, aiming at a soft "dreamlike" film look:
// dusk split-toning (violet shadows, warm highlights), gentle contrast,
// a fine ordered dither + grain for texture, and a vignette.
// Under the sea (underwater.js: setUnder) it also takes the colour out with depth (reds first, then greens), lets the
// bright bits bloom (a lure's glow, the sun's window overhead) and softens what is well before or beyond the diver
// (depth of field, read from the scene's depth: the target carries a depth texture only while under).
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tDepth;
uniform float uTime, uCell, uLevels, uDusk, uNight, uAurora, uPastel;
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
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (uUnder > .5) c = underSea(c);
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
  // the blossom hills (blossomView.js): a soft pastel grade, the colours milky and the shadows lifted to a warm haze
  if (uPastel > .001) {
    float pl = dot(c, vec3(.299, .587, .114));
    vec3 pc = max(mix(vec3(pl), c, .86), 0.);
    pc = 1. - (1. - pc) * mix(.66, .9, uNight); // a screen lift: lighter, the hues kept (pastel, not grey)
    pc *= vec3(1.015, .99, 1.02); // a breath of pink-lilac
    c = mix(c, pc, uPastel);
  }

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

export function createPost(renderer) {
  const size = new THREE.Vector2();
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  const SAMPLES = renderer.getPixelRatio() < 2 ? 4 : 2;
  rt.samples = SAMPLES; // MSAA inside the target (the canvas' own AA is bypassed)
  const uniforms = {
    tDiffuse: { value: rt.texture }, uTime: { value: 0 }, uCell: { value: 1 },
    uLevels: { value: 30 }, uDusk: { value: 0 }, uNight: { value: 0 }, uAurora: { value: 0 }, uPastel: { value: 0 },
    tDepth: { value: null }, uUnder: { value: 0 }, uDepth: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uFocus: { value: 6 },
    uTint: { value: new THREE.Color(0x0b3a46) }, uTexel: { value: new THREE.Vector2(1, 1) },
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

  let scale = 1; // the scene is drawn at this share of the screen's resolution, then scaled up (main.js lowers it
                 // a little only while frames are running slow)
  function resize() {
    renderer.getDrawingBufferSize(size);
    rt.setSize(Math.max(1, Math.round(size.x * scale)), Math.max(1, Math.round(size.y * scale)));
    uniforms.uTexel.value.set(1 / rt.width, 1 / rt.height);
    // texture cell ≈ 1.4 CSS px: visible as grain, too fine to read as pixels
    uniforms.uCell.value = Math.max(1, renderer.getPixelRatio() * 0.8);
  }
  resize();

  return {
    resize,
    get scale() { return scale; },
    /** where the world is drawn (shaders are built for it: warm.js) */
    get target() { return rt; },
    /** 0..1 the blossom hills' pastel grade */
    setPastel(k) { uniforms.uPastel.value = k; },
    setScale(k) { if (Math.abs(k - scale) < 0.001) return; scale = k; resize(); },
    /** under the sea (underwater.js): k 0/1, the eye's depth (m), the water's colour; focus: how far the diver is */
    setUnder(k, depth, tint, focus, fogFar) {
      uniforms.uUnder.value = k; uniforms.uDepth.value = depth; uniforms.uTint.value.copy(tint);
      if (focus) uniforms.uFocus.value = focus;
      if (fogFar) uniforms.uFogFar.value = fogFar;
      setDeep(k > 0.5);
    },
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
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
  };
}
