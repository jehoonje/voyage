// The great meadows' fir as it looks from further off (먼 전나무): pictures taken of the very tree that stands near by (treeModels.js
// spire, in vegetation.js's own bark and needles), from eight sides, level and from above, once, when one first comes near a meadow.
// What is kept is not how it was lit but what it is made of: how much of it covers each dot, its colour, and which way it faces there. So
// a far tree has the near one's outline to the spray, and is lit by the same light at the same moment (leaFirs.js).
import * as THREE from 'three';

export const SIDES = 8, TILT = 0.63, WIDE = 2.06, LOW = -0.75, HIGH = 10.55; // from how many sides; how far from above the second row looks (rad); the tree's half-width and its foot and top (its own m)
export const FW = 208, FH = 640; // one picture, in dots

const V = /* glsl */ `
varying vec2 vUv; varying vec3 vN, vC, vP, vT;
void main(){
  int i = gl_InstanceID; float a = float(i % ${SIDES}) * ${((Math.PI * 2) / SIDES).toFixed(7)}, row = float(i / ${SIDES}), e = row * ${TILT.toFixed(3)};
  vec3 t = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)), r = vec3(sin(a), 0., -cos(a)), u = vec3(-cos(a) * sin(e), cos(e), -sin(a) * sin(e));
  vec2 q = vec2(dot(position, r) / ${WIDE.toFixed(3)} * .5 + .5, (dot(position, u) / cos(e) - (${LOW.toFixed(3)})) / ${(HIGH - LOW).toFixed(3)});
  vUv = uv; vN = normal; vC = color; vP = position; vT = t;
  gl_Position = vec4((float(i % ${SIDES}) + q.x) / ${(SIDES / 2).toFixed(1)} - 1., row + q.y - 1., -dot(position, t) / 14., 1.);
}`;
const F = /* glsl */ `
uniform sampler2D uMap; uniform float uLeaf, uWhat; varying vec2 vUv; varying vec3 vN, vC, vP, vT;
void main(){
  vec4 c = texture2D(uMap, vUv); vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
  if (uLeaf > .5) { c.rgb = min(c.rgb / max(c.a, .08), 1.); c.a *= smoothstep(.1, .28, abs(dot(normalize(cross(dFdx(vP), dFdy(vP))), vT))); if (c.a < .3) discard; } // (as vegetation.js foliage cuts them)
  gl_FragColor = uWhat < .5 ? vec4(sqrt(c.rgb * vC * (uLeaf > .5 ? vec3(1.) : vec3(.96, .96, .95))), 1.) : vec4(n * .5 + .5, uLeaf);
}`;
export const PICTURE_SHADERS = { 'lea-fir-picture': [V, F] };

/** parts: [[geometry, its picture (map), are they leaves], …]; k: how fine (1: as above; .5: for who only ever goes by them fast, racer/meadowPlace.js) */
export function createFirPicture(renderer, parts, k = 1) {
  const make = () => new THREE.WebGLRenderTarget(FW * SIDES * k, FH * 2 * k, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 });
  const look = make(), face = make(); let done = false;
  renderer.domElement.addEventListener('webglcontextrestored', () => { done = false; }); // (the pictures went with it)
  return {
    /** rgb: its colour (its root, times how much is covered); a: how much is */ look: look.texture,
    /** rgb: which way it faces, 0..1, a: is it a leaf (both times how much is covered) */ face: face.texture,
    paint(again = false) {
      if (done && !again) return; done = true;
      const sc = new THREE.Scene(), cam = new THREE.Camera(), mats = [];
      for (const [g, map, leaf] of parts) {
        const i = new THREE.InstancedBufferGeometry(); i.setIndex(g.index); for (const k of ['position', 'normal', 'uv', 'color']) i.setAttribute(k, g.attributes[k]); i.instanceCount = SIDES * 2;
        const m = new THREE.Mesh(i, new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uLeaf: { value: leaf ? 1 : 0 }, uWhat: { value: 0 } }, vertexShader: V, fragmentShader: F, side: THREE.DoubleSide, vertexColors: true, blending: THREE.NoBlending }));
        m.frustumCulled = false; mats.push(m.material); sc.add(m);
      }
      const was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.setClearColor(0, 0); renderer.autoClear = true;
      [look, face].forEach((t, k) => { for (const m of mats) m.uniforms.uWhat.value = k; renderer.setRenderTarget(t); renderer.render(sc, cam); });
      renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.autoClear = auto; for (const m of mats) m.dispose();
    },
    dispose() { look.dispose(); face.dispose(); },
  };
}
