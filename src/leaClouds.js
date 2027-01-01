// The one great white cloud that stands over the great meadows (초원의 뭉게구름), seen from there and from nowhere else: the sky and its
// own clouds (sky.js, cloudSea.js) are left as they are but for their quiet, and it stands before them, on one side of the sky.
// It is some hundred billows heaped on a flat base, painted once, when one first comes near, into a picture that holds not
// colours but which way each billow faces and how deep it lies; so the picture never has to be painted again, and the light on
// it is the sun's or the moon's of the moment, in the sky's own cloud colours: one look at the picture to a pixel of open sky.
import * as THREE from 'three';
import { AIR } from './airlight.js';

const LOW = -0.02, HIGH = 0.72, WIDE = 1.9, W = 1024, H = 400; // (how high the picture reaches, as the tangent of the angle over the horizon; how much of the horizon it takes, radians; its size)
const SOFT = 0.003; // (radians between the smoothing's thirteen looks)

/** the billows, the farthest first: [along the horizon from its middle (radians), height (tangent), half-width (radians), how deep in shade 0..1, a number, where the flat base lies] */
export function billows(seed = 77) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, out = [];
  // one tower, a lower shoulder leaning on it, and a long low tail (half-width w, height h, base y)
  const heap = (c, N) => {
    const top = (u) => { let t = 0.1 * Math.max(0, 1 - u * u); for (const [m, l, w] of c.lobes) t = Math.max(t, l * Math.sqrt(Math.max(0, 1 - ((u - m) / w) ** 2))); return t * Math.pow(Math.max(0, 1 - u * u), 0.3); };
    const put = (u, v, r, deep) => out.push([c.a + u * c.w, c.y + v * c.h, r, deep, rnd(), c.y]);
    for (let k = 0; k < N; k++) { // the body: the great billows behind, smaller and smaller ones before them and round the top
      const q = k / N, u = (rnd() * 2 - 1) * (1 - 0.06 * q), t = top(u); if (t < 0.07) continue;
      const v = t * (q < 0.3 ? 0.2 + rnd() * 0.6 : 0.12 + 0.88 * Math.sqrt(rnd())), r = c.r * (1 - 0.68 * Math.sqrt(q)) * (0.7 + rnd() * 0.6) * Math.min(1, 0.35 + t);
      put(u, Math.max(v - (r / c.h) * 0.75, (r / c.h) * 0.5), r, 1 - Math.min(1, (v / t) * 0.55 + v * 0.55 + 0.05));
    }
    for (let k = 0; k < N * 0.25; k++) { const u = rnd() * 1.9 - 0.95; if (top(u) < 0.08) continue; const r = c.r * (0.25 + rnd() * 0.3); put(u, (r / c.h) * (0.3 + rnd()), r, 0.72 + 0.28 * rnd()); } // along the base
  };
  heap({ a: 0.5, w: 0.3, h: 0.1, y: 0.05, r: 0.05, lobes: [[-0.3, 1, 0.4], [0.35, 0.6, 0.45]] }, 60); // (a small one drifting off from it)
  heap({ a: -0.12, w: 0.56, h: 0.47, y: 0.055, r: 0.135, lobes: [[-0.2, 1, 0.34], [-0.52, 0.58, 0.34], [0.2, 0.66, 0.36], [0.58, 0.3, 0.36]] }, 330);
  return out;
}

const PAINT_V = /* glsl */ `
attribute vec4 aAt; attribute vec2 aOwn; varying vec2 vQ; varying vec3 vH;
void main(){ vQ = position.xy * 1.25; vH = vec3(aAt.w, aOwn.x, (aAt.y + vQ.y * aAt.z - aOwn.y) / .05);
  vec2 c = vec2(aAt.x / ${WIDE.toFixed(3)} + .5, (aAt.y - ${LOW.toFixed(3)}) / ${(HIGH - LOW).toFixed(3)}), r = vec2(aAt.z / ${WIDE.toFixed(3)}, aAt.z / ${(HIGH - LOW).toFixed(3)});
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
const V = /* glsl */ `varying vec3 vD; void main(){ vD = mat3(modelMatrix) * position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .999996; }`;
const F = /* glsl */ `
uniform sampler2D uPic; uniform vec3 uCloudLit, uCloudShade, uDir, uHorizon; uniform float uK, uDay; uniform vec2 uTurn; varying vec3 vD;
void main(){
  vec3 v = normalize(vD); float up = v.y / max(length(v.xz), .001), at = atan(v.x * uTurn.y - v.z * uTurn.x, v.x * uTurn.x + v.z * uTurn.y) / ${WIDE.toFixed(3)} + .5;
  vec2 uv = vec2(at, (up - ${LOW.toFixed(3)}) / ${(HIGH - LOW).toFixed(3)}); if (uv.y <= 0. || uv.y >= 1. || at <= 0. || at >= 1.) discard;
  vec4 p = textureLod(uPic, uv, 0.); if (p.a < .01) discard;
  p.rgb /= p.a;
  vec2 q = p.rg * 2. - 1.; vec3 side = normalize(vec3(v.z, 0., -v.x)), n = normalize(side * q.x + vec3(0., 1., 0.) * q.y - v * sqrt(max(.05, 1. - dot(q, q))));
  // (its light falls from the sun's side, from above and a little from where one stands, wherever the sun is: so it is always a body, lit on one flank)
  float ahead = max(dot(v, uDir), 0.), across = dot(side, uDir); vec3 L = normalize(uDir * .5 + side * (across < 0. ? -.55 : .55) * smoothstep(0., .25, abs(across)) + vec3(0., .55, 0.) - v * .42);
  float lit = (dot(n, L) * .5 + .5) * (1. - .62 * p.b);
  lit = smoothstep(.2, .82, lit); vec3 c = mix(uCloudShade * (.8 - .34 * p.b), uCloudLit * 1.02, lit);
  float rim = (1. - smoothstep(.25, .95, p.a)) * pow(ahead, 10.); c += uCloudLit * rim * .35; // (and their edges alight)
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
    vec2 p = vec2(vU.x * 38., vU.y * 15.);
    float n = tn(p) * .5 + tn(p * vec2(2., 2.3) + 5.) * .3 + tn(p * vec2(4., 5.) + 9.) * .2, a = c.a, b = smoothstep(.06 + n * .5, .8 + n * .5, a * (.86 + .3 * n)); c = a > .003 ? c / a * b : vec4(0.);
  }
  gl_FragColor = c;
}`;
export const CLOUD_SHADERS = { 'lea-clouds-soft': [SOFT_V, SOFT_F], 'lea-clouds-paint': [PAINT_V, PAINT_F], 'lea-clouds': [V, F] };

export function createLeaClouds(scene, S, renderer) {
  const pic = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping });
  const uniforms = { uPic: { value: pic.texture }, uCloudLit: S.uCloudLit, uCloudShade: S.uCloudShade, uDir: S.uDir, uHorizon: S.uHorizon, uDay: S.uDay, uK: { value: 0 }, uTurn: { value: new THREE.Vector2(0, 1) } };
  // (a piece of a band and no more: the rest of the sky is not touched)
  const R = 270, geo = new THREE.CylinderGeometry(R, R, R * (HIGH - LOW), 24, 1, true, -WIDE / 2, WIDE).translate(0, (R * (HIGH + LOW)) / 2, 0);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader: F, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.name = 'lea-clouds'; mesh.visible = false; scene.add(mesh);
  let painted = false; renderer.domElement.addEventListener('webglcontextrestored', () => { painted = false; }); // (the picture went with it)
  function paint() {
    const L = billows(), at = [], own = [];
    for (const [a, y, r, deep, o, base] of L) { at.push(a, y, r, deep); own.push(o, base); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 2)); g.instanceCount = own.length / 2;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uAirNoise: AIR.uAirNoise }, vertexShader: PAINT_V, fragmentShader: PAINT_F, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false;
    const sc = new THREE.Scene(), cam = new THREE.Camera(), was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), auto = renderer.autoClear; sc.add(m);
    renderer.setRenderTarget(pic); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.clear(); renderer.render(sc, cam);
    // softened: along it, then up and down it, then back into the picture
    const two = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), sm = new THREE.ShaderMaterial({ uniforms: { uFrom: { value: null }, uAirNoise: AIR.uAirNoise, uStep: { value: new THREE.Vector2() }, uFray: { value: 0 } }, vertexShader: SOFT_V, fragmentShader: SOFT_F, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sm); sheet.frustumCulled = false; sc.remove(m); sc.add(sheet);
    for (const [from, to, x, y, fray] of [[pic, two, SOFT, 0, 0], [two, pic, 0, SOFT, 1]]) { sm.uniforms.uFrom.value = from.texture; sm.uniforms.uStep.value.set(x / WIDE, y / (HIGH - LOW)); sm.uniforms.uFray.value = fray; renderer.setRenderTarget(to); renderer.render(sc, cam); }
    two.dispose(); sm.dispose(); sheet.geometry.dispose();
    renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.autoClear = auto; g.dispose(); m.material.dispose(); painted = true;
  }
  return {
    mesh, pic, paint, count: () => billows().length,
    /** k: how much of it shows (0: asleep); cam: the eye; to: which way it stands (radians round from +z); now: s (it drifts to and fro, a few degrees in the hour) */
    update(k, cam, to, now) {
      if (k <= 0.004) { mesh.visible = false; return; }
      if (!painted) paint();
      mesh.visible = true; mesh.position.copy(cam); uniforms.uK.value = k; const a = to + 0.12 * Math.sin(now * 0.0006); uniforms.uTurn.value.set(Math.sin(a), Math.cos(a)); mesh.rotation.y = a;
    },
  };
}
