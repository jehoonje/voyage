// The great white clouds standing over the horizon of the great meadows (초원의 뭉게구름), seen from there and from nowhere else: the
// sky and its own clouds (sky.js, cloudSea.js) are left as they are, and these lie before them, a band low round the horizon.
// Each is some hundred billows heaped on a flat base, painted once, when one first comes near, into a long picture that holds not
// colours but which way each billow faces and how deep it lies; so the picture never has to be painted again, and the light on
// it is the sun's or the moon's of the moment, in the sky's own cloud colours: one look at the picture to a pixel of open sky.
import * as THREE from 'three';
import { AIR } from './airlight.js';

const LOW = -0.02, HIGH = 0.44, W = 1024, H = 160; // (how high the band reaches, as the tangent of the angle over the horizon; the picture's size)
const ROUND = Math.PI * 2, SOFT = 0.0066; // (radians between the smoothing's thirteen looks)

/** the billows of every cloud, the farthest first: [round the horizon (radians), height (tangent), half-width (radians), how deep in shade 0..1, a number, where its cloud's flat base lies] */
export function billows(seed = 77) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, out = [];
  const clouds = [], n = 15;
  for (let i = 0; i < n; i++) clouds.push({ a: ((i + 0.15 + rnd() * 0.7) / n) * ROUND, far: 0, w: 0.12 + rnd() * 0.1, h: 0.045 + rnd() * 0.045, y: 0.014 + rnd() * 0.012 }); // a row of far ones
  for (let i = 0; i < 8; i++) { const big = rnd(); clouds.push({ a: ((i + 0.2 + rnd() * 0.6) / 8) * ROUND, far: 1, w: 0.17 + big * 0.16, h: 0.15 + big * 0.17, y: 0.03 + rnd() * 0.02 }); } // and the great ones before them
  for (const c of clouds) {
    const lobes = [0, 1, 2, 3].map((k) => [(-0.62 + k * 0.42 + (rnd() - 0.5) * 0.3), 0.45 + rnd() * 0.6, 0.3 + rnd() * 0.22]); lobes[1 + (rnd() < 0.5 ? 1 : 0)][1] = 1;
    const top = (u) => { let t = 0.12 * Math.max(0, 1 - u * u); for (const [m, l, w] of lobes) t = Math.max(t, l * Math.sqrt(Math.max(0, 1 - ((u - m) / w) ** 2))); return t * Math.pow(Math.max(0, 1 - u * u), 0.35); };
    const put = (u, v, r, deep) => out.push([c.a + u * c.w, c.y + v * c.h, r * c.h, deep, rnd(), c.y]), N = c.far ? 90 : 64;
    for (let k = 0; k < N; k++) { // the body: the great billows behind, smaller and smaller ones before them and round the top
      const q = k / N, u = (rnd() * 2 - 1) * (1 - 0.1 * q), t = top(u); if (t < 0.1) continue;
      const v = t * (q < 0.35 ? 0.25 + rnd() * 0.5 : 0.3 + 0.66 * Math.sqrt(rnd())), r = (0.3 - 0.17 * q) * (0.7 + rnd() * 0.6) * Math.min(1, 0.4 + t);
      put(u, Math.max(v - r * 0.4, r * 0.55), r, 1 - Math.min(1, v * 1.15 + 0.12));
    }
    for (let k = 0; k < N * 0.35; k++) { const u = rnd() * 1.9 - 0.95; if (top(u) < 0.12) continue; const r = 0.07 + rnd() * 0.09; put(u, r * (0.4 + rnd() * 0.9), r, 0.72 + 0.28 * rnd()); } // along the base
  }
  return out;
}

const PAINT_V = /* glsl */ `
attribute vec4 aAt; attribute vec2 aOwn; varying vec2 vQ; varying vec3 vH;
void main(){ vQ = position.xy * 1.25; vH = vec3(aAt.w, aOwn.x, (aAt.y + vQ.y * aAt.z - aOwn.y) / max(aAt.z, .012));
  vec2 c = vec2(aAt.x / ${ROUND.toFixed(6)}, (aAt.y - ${LOW.toFixed(3)}) / ${(HIGH - LOW).toFixed(3)}), r = vec2(aAt.z / ${ROUND.toFixed(6)}, aAt.z / ${(HIGH - LOW).toFixed(3)});
  gl_Position = vec4((c + vQ * r) * 2. - 1., 0., 1.); }`;
const PAINT_F = /* glsl */ `
uniform sampler2D uAirNoise; varying vec2 vQ; varying vec3 vH;
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  vec2 s = vec2(vH.y * 91., vH.y * 37.);
  float n1 = tn(vQ * 2.6 + s) - .5, n2 = tn(vQ * 6.1 - s) - .5, n3 = tn(vQ * 13. + s) - .5; // (a billow is billowed itself)
  float r = length(vQ) + n1 * .34 + n2 * .2 + n3 * .1, a = 1. - smoothstep(.72, 1.02, r); 
  a *= smoothstep(-.15, .4, vH.z + n1 * .3 + n2 * .22); if (a < .004) discard; // (flat below, where the rising air first turns to cloud)
  vec2 g = vec2(tn(vQ * 5. + s + vec2(.3, 0.)) - tn(vQ * 5. + s - vec2(.3, 0.)), tn(vQ * 5. + s + vec2(0., .3)) - tn(vQ * 5. + s - vec2(0., .3)));
  vec2 n = clamp(vQ * .86 - g * .55, -1., 1.);
  gl_FragColor = vec4((n * .5 + .5) * a, clamp(vH.x + .1 - vQ.y * .22 + n2 * .3, 0., 1.) * a, a);
}`;
const V = /* glsl */ `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .999996; }`;
const F = /* glsl */ `
uniform sampler2D uPic; uniform vec3 uCloudLit, uCloudShade, uDir, uHorizon; uniform float uK, uTurn, uDay; varying vec3 vD;
void main(){
  vec3 v = normalize(vD); float up = v.y / max(length(v.xz), .001), at = atan(v.x, v.z) / ${ROUND.toFixed(6)} + uTurn;
  vec2 uv = vec2(at, (up - ${LOW.toFixed(3)}) / ${(HIGH - LOW).toFixed(3)}); if (uv.y <= 0. || uv.y >= 1.) discard;
  vec4 p = textureLod(uPic, uv, 0.); if (p.a < .01) discard;
  p.rgb /= p.a;
  vec2 q = p.rg * 2. - 1.; vec3 side = normalize(vec3(v.z, 0., -v.x)), n = normalize(side * q.x + vec3(0., 1., 0.) * q.y - v * sqrt(max(.05, 1. - dot(q, q))));
  float ahead = max(dot(v, uDir), 0.), lit = smoothstep(-.7, .9, dot(n, uDir)) * (1. - .7 * p.b); // (light wanders about inside a cloud: no hard night side)
  lit = mix(lit, .35 + .3 * lit, ahead * ahead * .7); // (looking toward the sun, one sees them from their shaded side)
  vec3 c = mix(uCloudShade * (1.1 - .3 * p.b), uCloudLit * 1.2, lit);
  float rim = (1. - smoothstep(.25, .95, p.a)) * pow(ahead, 6.); c += uCloudLit * rim * .7; // (and their edges alight)
  float far = exp(-max(up, 0.) * 16.); c = mix(c, uHorizon * vec3(.96, .98, 1.), .08 + .6 * far); // (the air before them)
  gl_FragColor = vec4(c, p.a * .93 * uK * smoothstep(-.012, .03, up) * mix(.55, 1., uDay));
}`;
// Heaped billows have the edges of cotton wool; vapour has none. So the picture is smoothed once each way, wide, and its rim then frayed into
// wisps: thin at the edges, one billow melting into the next, as the sky's own clouds are (cloudSea.js).
const SOFT_V = 'varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const SOFT_F = /* glsl */ `
uniform sampler2D uFrom, uAirNoise; uniform vec2 uStep; uniform float uFray; varying vec2 vU;
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  vec4 c = vec4(0.); float w = 0.; for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) / 13.); c += textureLod(uFrom, vU + uStep * float(i), 0.) * k; w += k; } c /= w;
  if (uFray > .5) {
    vec2 p = vec2(vU.x * 128., vU.y * 10.); // (whole rounds of the noise: no seam)
    float n = tn(p) * .5 + tn(p * vec2(2., 2.3) + 5.) * .3 + tn(p * vec2(4., 5.) + 9.) * .2, a = c.a, b = smoothstep(.02 + n * .62, .75 + n * .45, a * (.84 + .3 * n)); c = a > .003 ? c / a * b : vec4(0.);
  }
  gl_FragColor = c;
}`;
export const CLOUD_SHADERS = { 'lea-clouds-soft': [SOFT_V, SOFT_F], 'lea-clouds-paint': [PAINT_V, PAINT_F], 'lea-clouds': [V, F] };

export function createLeaClouds(scene, S, renderer) {
  const pic = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const uniforms = { uPic: { value: pic.texture }, uCloudLit: S.uCloudLit, uCloudShade: S.uCloudShade, uDir: S.uDir, uHorizon: S.uHorizon, uDay: S.uDay, uK: { value: 0 }, uTurn: { value: 0 } };
  // (a band and no more: the sky over it is not touched)
  const R = 270, geo = new THREE.CylinderGeometry(R, R, R * (HIGH - LOW), 40, 1, true).translate(0, (R * (HIGH + LOW)) / 2, 0);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader: F, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.name = 'lea-clouds'; mesh.visible = false; scene.add(mesh);
  let painted = false; renderer.domElement.addEventListener('webglcontextrestored', () => { painted = false; }); // (the picture went with it)
  function paint() {
    const L = billows(), at = [], own = [];
    for (const [a, y, r, deep, o, base] of L) for (const lap of a - r * 1.3 < 0 ? [0, ROUND] : a + r * 1.3 > ROUND ? [0, -ROUND] : [0]) { at.push(a + lap, y, r, deep); own.push(o, base); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 2)); g.instanceCount = own.length / 2;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uAirNoise: AIR.uAirNoise }, vertexShader: PAINT_V, fragmentShader: PAINT_F, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false;
    const sc = new THREE.Scene(), cam = new THREE.Camera(), was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), auto = renderer.autoClear; sc.add(m);
    renderer.setRenderTarget(pic); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.clear(); renderer.render(sc, cam);
    // softened: along it, then up and down it, then back into the picture
    const two = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, wrapS: THREE.RepeatWrapping }), sm = new THREE.ShaderMaterial({ uniforms: { uFrom: { value: null }, uAirNoise: AIR.uAirNoise, uStep: { value: new THREE.Vector2() }, uFray: { value: 0 } }, vertexShader: SOFT_V, fragmentShader: SOFT_F, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sm); sheet.frustumCulled = false; sc.remove(m); sc.add(sheet);
    for (const [from, to, x, y, fray] of [[pic, two, SOFT, 0, 0], [two, pic, 0, SOFT, 1]]) { sm.uniforms.uFrom.value = from.texture; sm.uniforms.uStep.value.set(x / ROUND, y / (HIGH - LOW)); sm.uniforms.uFray.value = fray; renderer.setRenderTarget(to); renderer.render(sc, cam); }
    two.dispose(); sm.dispose(); sheet.geometry.dispose();
    renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.autoClear = auto; g.dispose(); m.material.dispose(); painted = true;
  }
  return {
    mesh, pic, paint, count: () => billows().length,
    /** k: how much of them shows (0: asleep); cam: the eye; now: s (they drift, a full round in some seven hours) */
    update(k, cam, now) {
      if (k <= 0.004) { mesh.visible = false; return; }
      if (!painted) paint();
      mesh.visible = true; mesh.position.copy(cam); uniforms.uK.value = k; uniforms.uTurn.value = (now * 0.00004) % 1;
    },
  };
}
