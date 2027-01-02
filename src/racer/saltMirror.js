// The salt flat with water standing on it, as it is raced over (소금사막의 거울): the sky lies in it from rim to rim, the very sky overhead (sky.js
// SKY_COLOR), and so do the hills round it and whoever goes over it, drawn once more from below (not as fine, and only while one is near).
// Under the hand's breadth of water the crust shows through, close by, in its great polygons: they are what runs past. Each craft draws a wake.
import * as THREE from 'three';
import { SKY_COLOR } from '../sky.js';
import { AIR } from '../airlight.js';

export const WAKES = 4, WAKE_U = `uniform vec4 uWake[${4}]; uniform vec2 uWakeK[${4}];`;
/** each craft's wake: added to g (how the water stands), and foam */
export const WAKE_GLSL = `  for (int i = 0; i < 4; i++) { if (uWakeK[i].x < .01) continue; vec2 q = p - uWake[i].xy, w = uWake[i].zw; float a = -dot(q, w), b = dot(q, vec2(-w.y, w.x)); if (a < -3. || a > 95. || abs(b) > 30.) continue;
    float arm = abs(b) - .6 - a * .17, fade = uWakeK[i].x * smoothstep(-3., 2., a) * smoothstep(95., 60., a) * smoothstep(30., 22., abs(b)) * exp(-a * .026), k = exp(-arm * arm / (.35 + a * .05)); g += vec2(-w.y, w.x) * sign(b) * fade * (k * 2.6 + .5 * exp(-abs(b) * .5) * sin(a * 1.3 - uT * 14.)); foam += fade * (k * .55 + .8 * exp(-b * b * 1.6 - a * .03)) * (.72 + .3 * vn(p * .9 + 3.) + .25 * vn(vec2(a * .35, b * 2.1))); }
`;
const FINE = 0.6, VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute float aFlat; centroid varying vec3 vW; centroid varying float vFlat;
void main(){ vW = position; vFlat = aFlat; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uT, uOn; uniform vec3 uSky, uSun, uSunDir; uniform sampler2D uPic; uniform mat4 uPicAt; ${WAKE_U}
centroid varying vec3 vW; centroid varying float vFlat;
${SKY_COLOR}
// the crust's polygons: how near a cell's edge
float crust(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + vec2(h21(i + g), h21(i + g + 17.3)) * .76 + .12 - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
void main(){
  vec2 p = vW.xz; vec3 e = vW - cameraPosition; float d = length(e); vec3 v = -e / d; vec3 lit = uSky * .9 + uSun * max(uSunDir.y, 0.) * 1.1;
  float shore = vFlat + (vn(p * .05) - .5) * .5 + (vn(p * .21) - .5) * .2, water = smoothstep(.5, .6, shore), damp = smoothstep(.1, .5, shore);
  float near = 1. - smoothstep(24., 105., d), ridge = 0.; if (near > .01) { vec2 k = p + (vec2(vn(p * .6), vn(p * .6 + 31.)) - .5) * 1.1; ridge = smoothstep(.05 + d * .0007, .0, crust(k * .16)) * near * (.55 + .6 * vn(p * .35)) + smoothstep(.07, .0, crust(k * .55 + 7.)) * .3 * (1. - smoothstep(8., 30., d)); }
  // nearly still: a faint stir, and the wakes
  vec2 g = vec2(sin(p.x * .7 + uT * .5) * .3 + sin(p.y * 1.3 - uT * .7) * .2, cos(p.y * .9 + uT * .4) * .3 + cos((p.x - p.y) * 1.7 + uT * .9) * .2) * .1; float foam = 0.;
${WAKE_GLSL}  vec3 n = normalize(vec3(g.x * .07, 1., g.y * .07)), r = reflect(-v, n); r.y = abs(r.y) + .003; vec3 sky = skyColor(normalize(r));
  if (uOn > .5) { vec4 t = uPicAt * vec4(vW, 1.); vec4 m = textureLod(uPic, t.xy / t.w + n.xz * vec2(.05, .09), 0.); sky = sky * (1. - m.a) + m.rgb; }
  float see = 1. - clamp(dot(n, v), 0., 1.), fres = .6 + .4 * see * see; vec3 bed = vec3(.62, .7, .78) * lit * (.5 + ridge * .7); // (looked straight down into, its white bed)
  vec3 wet = mix(bed, sky, fres) + vec3(.9, .96, 1.) * lit * foam * .55 + lit * ridge * .05;
  vec3 dry = mix(vec3(.8, .82, .84), vec3(1.05), ridge) * lit, c = mix(mix(dry, vec3(.56, .6, .64) * lit, damp * .6), wet, water); float a = mix(damp * .55, 1., water);
  gl_FragColor = vec4(c, a * smoothstep(0., .12, vFlat));
  float keep = water * .8; vec3 was = gl_FragColor.rgb;
  #include <fog_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, was, keep); // (what it shows is the sky: the haze hardly lies over that)
}`;

/** whoever goes over the water draws a wake: oneself, and the nearest of the others */
export function tellWakes(wake, wakeK, all, me, cam) { let n = 0; for (const c of all) { if (n >= WAKES) break; if (c !== me && Math.hypot(c.x - cam.position.x, c.z - cam.position.z) > 160) continue; const l = Math.hypot(c.vx, c.vz) || 1; wake[n].set(c.x, c.z, c.vx / l, c.vz / l); wakeK[n].x = c.wreck > 0 || l < 8 ? 0 : Math.max(0, 1 - Math.max(0, c.up - 2) / 4) * Math.min(1, l / 70); n++; } for (; n < WAKES; n++) wakeK[n].x = 0; }
/** what only adds its light is to hide nothing of the sky in the water: it leaves the picture's own cover (alpha) as it is. On the screen that is the same */
export function lightOnly(root) { root.traverse((o) => { for (const m of o.material ? [o.material].flat() : []) if (m.blending === THREE.AdditiveBlending) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; } }); }

/** lie(x, z): { salt }; at: its middle, how far it reaches (x, z, r), how high it stands (y) */
export function createSaltMirror({ renderer, env, lie, at, U }) {
  const ST = 15, n = Math.ceil(((at.r + 60) * 2) / ST) + 1, pos = [], fl = [], ix = [], id = new Int32Array(n * n).fill(-1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = at.x - at.r - 60 + i * ST, z = at.z - at.r - 60 + j * ST, s = lie(x, z).salt; if (s <= 0.4) continue; id[j * n + i] = pos.length / 3; pos.push(x, at.y + 0.05, z); fl.push(Math.max(0, Math.min(1, (s - 0.8) / 0.2))); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = id[j * n + i], b = id[j * n + i + 1], c = id[(j + 1) * n + i], e = id[(j + 1) * n + i + 1]; if (a < 0 || b < 0 || c < 0 || e < 0) continue; ix.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlat', new THREE.Float32BufferAttribute(fl, 1)); g.setIndex(ix); g.computeBoundingSphere();
  const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: false }), M = new THREE.Matrix4(), wake = Array.from({ length: WAKES }, () => new THREE.Vector4(0, 0, 0, 1)), wakeK = Array.from({ length: WAKES }, () => new THREE.Vector2());
  const m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...AIR, ...env.skyUniforms, ...U, uPic: { value: rt.texture }, uPicAt: { value: M }, uOn: { value: 0 }, uWake: { value: wake }, uWakeK: { value: wakeK } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -1; mesh.name = 'salt-mirror'; mesh.matrixAutoUpdate = false;
  /* whoever goes over it, and the hills, from below (as three's own Reflector has it) */
  const eye = new THREE.PerspectiveCamera(), N = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(at.x, at.y, at.z), c = new THREE.Vector3(), v = new THREE.Vector3(), t = new THREE.Vector3(), rot = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2(), clear = new THREE.Color();
  return {
    mesh, rt, wake, wakeK, U: m.uniforms,
    /** is there anything of it to be seen from here */
    near: (cam, more = 120) => Math.hypot(cam.position.x - at.x, cam.position.z - at.z) < at.r + more && cam.position.y > at.y,
    /** hide: what is not to be drawn in it; air(camera): the air as that eye sees it (place.js) */
    take(scene, cam, hide, air) {
      renderer.getDrawingBufferSize(size); const w = Math.max(64, Math.round(size.x * FINE)), h = Math.max(64, Math.round(size.y * FINE)); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      c.setFromMatrixPosition(cam.matrixWorld); rot.extractRotation(cam.matrixWorld); v.copy(P).sub(c).reflect(N).negate().add(P); t.set(0, 0, -1).applyMatrix4(rot).add(c); t.sub(P).negate().reflect(N).negate().add(P);
      eye.position.copy(v); eye.up.set(0, 1, 0).applyMatrix4(rot).reflect(N); eye.lookAt(t); eye.near = cam.near; eye.far = cam.far; eye.updateMatrixWorld(); eye.projectionMatrix.copy(cam.projectionMatrix);
      M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const E = eye.projectionMatrix.elements; q.x = (Math.sign(clip.x) + E[8]) / E[0]; q.y = (Math.sign(clip.y) + E[9]) / E[5]; q.z = -1; q.w = (1 + E[10]) / E[14]; clip.multiplyScalar(2 / clip.dot(q)); E[2] = clip.x; E[6] = clip.y; E[10] = clip.z + 1 - 0.002; E[14] = clip.w; eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); // (nothing under the water)
      const was = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, bg = scene.background, a0 = renderer.getClearAlpha(); renderer.getClearColor(clear); const vis = hide.map((o) => o.visible); for (const o of hide) o.visible = false; mesh.visible = false; scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0); air(eye);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(was); renderer.setClearColor(clear, a0); renderer.shadowMap.autoUpdate = sh; scene.background = bg; hide.forEach((o, i) => { o.visible = vis[i]; }); mesh.visible = true; air(cam); m.uniforms.uOn.value = 1;
    },
    wakes: (all, me, cam) => tellWakes(wake, wakeK, all, me, cam),
    off() { m.uniforms.uOn.value = 0; }, dispose() { rt.dispose(); g.dispose(); m.dispose(); },
  };
}
