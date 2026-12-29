// The hidden way over, to the eye (숨은 문): post.js bends what is seen through it, from what this says each frame: how much of it
// shows from where the eye is (gate.js seenFrom), and a small picture of the rolled land, taken once, that comes through it in
// patches. Nothing of its own stands in the scene, and off its line nothing at all is done.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { gate, seenFrom, byGate, HALF, UP } from './gate.js';
import { drawn } from './land.js';

const W = 512, H = 640, FOV = 84, VIEW = Object.freeze({ x: 0, z: 331, up: 7, pitch: 0.06 }); // the picture: how large, how wide, and from where
// (the picture is kept for good and stretched large, so a stray pixel in it, no number at all or below nothing, is taken from those beside it)
const CLEAN = /* glsl */ `uniform sampler2D tIn; bool bad(vec3 c){ float s = dot(c, vec3(1.)); return !(s > .012 && s < 1e3) || min(c.r, min(c.g, c.b)) < 0.; }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = texelFetch(tIn, p, 0).rgb; for (int i = 0; i < 8 && bad(c); i++) c = texelFetch(tIn, p + ivec2(i % 3 - 1, i / 3 - 1) * 2, 0).rgb; gl_FragColor = vec4(bad(c) ? vec3(.2, .26, .31) : c, 1.); }`;
export function createGateView(renderer) {
  let rt = null, k = 0, seen = 0; const eye = new THREE.PerspectiveCamera(FOV, W / H, 0.3, 4200), ty = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const G = { k: 0, all: 0, open: 0, at: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), n: new THREE.Vector3(), tan: new THREE.Vector2(ty * W / H, ty), picture: null, turn: new THREE.Matrix4() }, turnHome = new THREE.Matrix4(), turnIn = new THREE.Matrix4();
  function place() { const g = gate(); G.at.set(g.x, g.y + UP, g.z); G.x.set(g.c, 0, -g.s).divideScalar(HALF.w); G.y.set(0, 1 / HALF.h, 0); G.n.set(g.s, 0, g.c); turnIn.copy(eye.matrixWorld).setPosition(0, 0, 0).transpose(); turnHome.makeRotationY(-g.a).premultiply(turnIn); }
  return {
    get ready() { return !!rt; }, get k() { return seen; },
    /** the picture, once the rolled land (w: index.js) is there: one drawing of it, all its textures sent by then */
    take(w) {
      const y = drawn(VIEW.x, VIEW.z) + VIEW.up; eye.position.set(VIEW.x, y, VIEW.z); eye.lookAt(VIEW.x, y + VIEW.pitch * 10, VIEW.z + 10); eye.updateMatrixWorld();
      const air = Object.entries(AIR).map(([n, u]) => [n, { ...u.value }]), was = renderer.getRenderTarget(), sm = renderer.shadowMap, auto = sm.autoUpdate, need = sm.needsUpdate;
      if (rt) rt.dispose(); rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); const raw = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); w.bend(VIEW.x, VIEW.z); w.update(0, 0, VIEW.x, y - VIEW.up, VIEW.z, eye);
      sm.autoUpdate = false; sm.needsUpdate = false; renderer.setRenderTarget(raw); renderer.clear(); renderer.render(w.scene, eye);
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tIn: { value: raw.texture } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: CLEAN, depthTest: false, depthWrite: false, blending: THREE.NoBlending })), flat = new THREE.Scene(); quad.frustumCulled = false; flat.add(quad);
      renderer.setRenderTarget(rt); renderer.render(flat, new THREE.Camera()); quad.geometry.dispose(); quad.material.dispose(); raw.dispose(); renderer.setRenderTarget(was); sm.autoUpdate = auto; sm.needsUpdate = need;
      for (const [n, v] of air) Object.assign(AIR[n].value, v); G.picture = rt.texture; place();
    },
    /** at home: what the eye at p sees of it (0: nothing, and nothing is done); all: how far it has closed over one */
    home(dt, p, may, all) {
      const want = rt && may ? seenFrom(p.x, p.y, p.z) : 0; seen = want; k += (want - k) * Math.min(1, dt * 5); if (want === 0 && k < 0.01) k = 0;
      if (k <= 0 && all <= 0) return null; const s = 1 + all * all * 5; G.k = Math.max(k, Math.min(1, all * 3)); G.all = all; const g = gate(); G.x.set(g.c, 0, -g.s).divideScalar(HALF.w * s); G.y.set(0, 1 / (HALF.h * s), 0);
      G.open = Math.min(1, Math.max(0, (34 - Math.hypot(p.x - g.x, p.z - g.z)) / 18)) * 0.92; G.turn = turnHome; return G;
    },
    /** just come in: the same picture, letting go of the view */
    inside(all) { if (!rt || all <= 0.002) return null; G.k = 0; G.all = all; G.open = 1; G.turn = turnIn; return G; },
    off: (x, z) => byGate(x, z).d,
  };
}
