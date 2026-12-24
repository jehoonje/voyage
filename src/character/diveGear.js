// The diving suit's gear (잠수복의 산소통과 호흡기): a steel tank for the back, the regulator at the mouth with its hose
// round to the tank, fins for the feet, and the bubbles one breathes out. The suit itself is cut like any other clothes
// (character.js suitParts). All of it in the body's own model metres, each piece about the bone it rides on.
import * as THREE from 'three';

let M = null;
/** (however bright the light, never past `top`: the sea's look spills whatever is near white over all about it) */
const calm = (m, top = 0.66) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float pk = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); outgoingLight *= min(1., ${top.toFixed(2)} * (1. - exp(-pk / ${top.toFixed(2)})) / max(pk, 1e-3)); }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'calm' + top; return m; };
const mats = () => M || (M = Object.fromEntries(Object.entries({
  tank: new THREE.MeshPhongMaterial({ color: 0x7f8b93, specular: 0x12171a, shininess: 40, emissive: 0x12171a }),
  band: new THREE.MeshLambertMaterial({ color: 0xf2b53c, emissive: 0x3a2806 }),
  steel: new THREE.MeshPhongMaterial({ color: 0x6c767e, specular: 0x0e1214, shininess: 40, emissive: 0x101416 }),
  rubber: new THREE.MeshLambertMaterial({ color: 0x1b1e22, emissive: 0x08090b }),
  teal: new THREE.MeshLambertMaterial({ color: 0x158377, emissive: 0x062a27 }),
}).map(([k, m]) => [k, calm(m)])));
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };

/** the tank, standing on y = 0, 0.34 m tall, its valve at the top */
export function makeTank() {
  const g = new THREE.Group(), m = mats(), R = 0.058;
  g.add(mesh(new THREE.CylinderGeometry(R, R, 0.21, 20), m.tank, 0, 0.145), mesh(new THREE.SphereGeometry(R, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.tank, 0, 0.25));
  g.add(mesh(new THREE.CylinderGeometry(R * 1.07, R * 1.1, 0.045, 20), m.rubber, 0, 0.026));
  for (const y of [0.1, 0.2]) g.add(mesh(new THREE.CylinderGeometry(R * 1.04, R * 1.04, 0.02, 20), m.band, 0, y));
  g.add(mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.04, 10), m.steel, 0, 0.318), mesh(new THREE.BoxGeometry(0.05, 0.02, 0.026), m.steel, 0, 0.334), mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10).rotateZ(Math.PI / 2), m.rubber, 0.036, 0.334));
  return g;
}
/** the mouthpiece: a round second stage, its button facing out (+z) */
export function makeRegulator() {
  const g = new THREE.Group(), m = mats();
  g.add(mesh(new THREE.CylinderGeometry(0.031, 0.034, 0.03, 20).rotateX(Math.PI / 2), m.rubber, 0, 0, 0.012), mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.012, 16).rotateX(Math.PI / 2), m.teal, 0, 0, 0.031), mesh(new THREE.TorusGeometry(0.029, 0.004, 6, 20), m.steel, 0, 0, 0.027));
  g.add(mesh(new THREE.CapsuleGeometry(0.012, 0.05, 4, 8).rotateZ(Math.PI / 2), m.rubber, 0, -0.026, 0.008)); // (where the breath comes out)
  return g;
}
function fin(side) {
  const s = new THREE.Shape(); s.moveTo(-0.03, 0); s.quadraticCurveTo(-0.05, 0.1, -0.066, 0.2); s.quadraticCurveTo(-0.03, 0.226, 0, 0.206); s.quadraticCurveTo(0.03, 0.226, 0.066, 0.2); s.quadraticCurveTo(0.05, 0.1, 0.03, 0);
  const g = new THREE.Group(), m = mats(), blade = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, curveSegments: 8 }).rotateX(Math.PI / 2), m.teal);
  g.add(blade); for (const x of [-0.034, 0.034]) { const r = mesh(new THREE.CapsuleGeometry(0.005, 0.16, 3, 6).rotateX(Math.PI / 2), m.rubber, x, 0, 0.1); r.rotation.y = -x * 4.6; g.add(r); }
  g.rotation.y = side * 0.12; return g;
}

const BUBBLES = 26;
/** put on a body: J its bones, rest(name) → where each stands in the model */
export function createDiveGear(J, rest) {
  const back = new THREE.Group(), head = new THREE.Group(), feet = [new THREE.Group(), new THREE.Group()], all = [back, head, ...feet];
  const about = (g, name) => { const p = rest(name); g.position.set(-p[0], -p[1], -p[2]); J[name].add(g); };
  about(back, 'spine'); about(head, 'head'); about(feet[0], 'footL'); about(feet[1], 'footR');
  const tank = makeTank(); tank.position.set(0, 0.45, -0.165); tank.scale.setScalar(1.06); back.add(tank);
  const pad = mesh(new THREE.BoxGeometry(0.12, 0.22, 0.03), mats().rubber, 0, 0.6, -0.105); back.add(pad);
  const reg = makeRegulator(); reg.position.set(0.004, 0.926, 0.162); reg.scale.setScalar(1.35); head.add(reg);
  // the hose: from the mouth round the right cheek and down behind the neck to the tank
  const c = new THREE.CatmullRomCurve3([[0.03, 0.926, 0.172], [0.12, 0.905, 0.16], [0.19, 0.875, 0.07], [0.175, 0.845, -0.05], [0.1, 0.83, -0.13], [0.03, 0.825, -0.165]].map((p) => new THREE.Vector3(...p)));
  head.add(mesh(new THREE.TubeGeometry(c, 36, 0.0095, 8), mats().rubber));
  const fL = rest('footL'), fR = rest('footR'); { const a = fin(-1), b = fin(1); a.position.set(fL[0], 0.018, 0.085); b.position.set(fR[0], 0.018, 0.085); feet[0].add(a); feet[1].add(b); }
  for (const g of all) g.visible = false;
  // the breath going up
  const pos = new Float32Array(BUBBLES * 3), size = new Float32Array(BUBBLES), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(size, 1));
  const U = { uPx: { value: 1 } }, bubbles = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'attribute float aS; uniform float uPx; varying float vA; void main(){ vec4 mv = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = aS * uPx / max(-mv.z, .4); vA = step(.001, aS); }',
    fragmentShader: 'varying float vA; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q); if (d > 1. || vA < .5) discard; float rim = smoothstep(.35, .95, d) * smoothstep(1., .9, d), hi = smoothstep(.35, .0, length(q - vec2(-.38, -.42))); gl_FragColor = vec4(vec3(.82, 1., .97), rim * .7 + hi * .9 + .08); }' }));
  bubbles.frustumCulled = false; bubbles.renderOrder = 7; bubbles.visible = false;
  const up = new Float32Array(BUBBLES * 3), mouth = new THREE.Vector3(); let next = 0, breath = 0, left = 0, gap = 0;
  return {
    show(on) { for (const g of all) g.visible = on; if (!on) { bubbles.visible = false; size.fill(0); } },
    update(dt, scene, under) {
      if (bubbles.parent !== scene && scene) scene.add(bubbles); bubbles.visible = true; U.uPx.value = (typeof innerHeight === 'number' ? innerHeight : 800) * Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) * 1.1;
      if ((breath -= dt) <= 0) { breath = 3.4 + Math.random(); left = under ? 7 : 0; }
      if (left > 0 && (gap -= dt) <= 0) { gap = 0.07; left--; reg.updateWorldMatrix(true, false); mouth.set((Math.random() - 0.5) * 0.07, -0.03, 0.02).applyMatrix4(reg.matrixWorld); const i = next = (next + 1) % BUBBLES; pos.set([mouth.x, mouth.y, mouth.z], i * 3); up.set([(Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 0.5, Math.random() * 9], i * 3); size[i] = 0.03 + Math.random() * 0.055; }
      for (let i = 0; i < BUBBLES; i++) if (size[i] > 0) { const a = (up[i * 3 + 2] += dt * 5); pos[i * 3] += (up[i * 3] * 0.3 + Math.sin(a) * 0.16) * dt; pos[i * 3 + 1] += up[i * 3 + 1] * dt; pos[i * 3 + 2] += Math.cos(a * 0.8) * 0.14 * dt; size[i] *= 1 + dt * 0.12; if (pos[i * 3 + 1] > -0.05 || size[i] > 0.16) size[i] = 0; }
      geo.attributes.position.needsUpdate = geo.attributes.aS.needsUpdate = true;
    },
    dispose() { if (bubbles.parent) bubbles.parent.remove(bubbles); geo.dispose(); bubbles.material.dispose(); },
  };
}
