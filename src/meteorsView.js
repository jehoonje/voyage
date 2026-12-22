// Drawing the falling stars (meteors.js has which, when and where): each a thin streak on the sky, a bright head with
// a fading tail; a fireball's train hangs on after it, green cooling to red, and drifts a little. Up to 12 at once, one
// draw call; nothing is drawn by day, under cloud or with the stars hidden.
import * as THREE from 'three';
import { meteorsAt } from './meteors.js';

const N = 12, R = 255;
const VERT = /* glsl */ `
attribute vec2 aCorner;        // x: 0..1 along the path, y: -1..1 across
attribute vec3 iA, iB;         // where it starts and ends (unit directions)
attribute vec4 iP;             // head (0..1 along), brightness, train (0..1 how much still glows), width
attribute vec3 iC;
uniform float uPx;
varying float vU, vV, vHead, vMag, vTrain, vY;
varying vec3 vC;
void main(){
  vec3 d = normalize(mix(iA, iB, aCorner.x));
  vec3 side = normalize(cross(iB - iA, d));
  vec3 p = cameraPosition + d * ${R}.;
  float w = iP.w * (1. + 2.5 * iP.z * (1. - smoothstep(0., .1, iP.x - aCorner.x)));
  vec4 mv = viewMatrix * vec4(p, 1.);
  // a streak a pixel or two wide whatever the screen
  mv.xyz += (mat3(viewMatrix) * side) * aCorner.y * w * -mv.z * .0016 * (1. / max(uPx, 1.)) * 1.4;
  vU = aCorner.x; vV = aCorner.y; vHead = iP.x; vMag = iP.y; vTrain = iP.z; vC = iC; vY = d.y;
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w * .99975;
}`;
const FRAG = /* glsl */ `
uniform float uVis;
varying float vU, vV, vHead, vMag, vTrain, vY;
varying vec3 vC;
void main(){
  float across = exp(-vV * vV * 4.);
  // the streak: brightest at its head, fading back along a tail
  float tail = smoothstep(vHead - .38, vHead, vU) * step(vU, vHead + .002);
  float head = exp(-pow((vU - vHead) * 30., 2.));
  vec3 col = vC * (tail * .9 + head * 1.8) * vMag;
  // a fireball's train: the whole way it came, glowing on, green cooling to orange-red
  float tr = vTrain * step(vU, vHead) * smoothstep(0., .08, vU);
  col += mix(vec3(1., .45, .25), vec3(.45, 1., .55), vTrain) * tr * .35;
  // low in the sky: through more air, dimmer and redder
  float low = smoothstep(.0, .3, vY);
  col *= mix(vec3(1., .6, .35), vec3(1.), low) * (.25 + .75 * low);
  float a = across * uVis;
  if (max(col.r, max(col.g, col.b)) * a < .004) discard;
  gl_FragColor = vec4(col * a, 1.);
}`;

export function createMeteors(scene, env) {
  const base = new THREE.InstancedBufferGeometry();
  const corners = [], idx = [], SEG = 16;
  for (let i = 0; i <= SEG; i++) corners.push(i / SEG, -1, i / SEG, 1);
  for (let i = 0; i < SEG; i++) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  base.setAttribute('aCorner', new THREE.Float32BufferAttribute(corners, 2));
  base.setIndex(idx);
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), iB = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  const iP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), iC = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  for (const [k, a] of Object.entries({ iA, iB, iP, iC })) { a.setUsage(THREE.DynamicDrawUsage); base.setAttribute(k, a); }
  base.instanceCount = 0;
  const U = { uVis: { value: 0 }, uPx: { value: 1 } };
  const mesh = new THREE.Mesh(base, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 902; mesh.name = 'meteors';
  scene.add(mesh);
  const list = [];
  return {
    /** day: the shared clock in days (clock.js worldDay), t: its time of day */
    update(day, t) {
      const sky = env.skyUniforms, night = env.light.night;
      const vis = Math.max(0, (night - 0.55) / 0.45) * (1 - Math.min(1, Math.max(0, (sky.uCover.value - 0.4) / 0.4)));
      U.uVis.value = vis; U.uPx.value = Math.min(devicePixelRatio, 2);
      if (vis <= 0.01) { base.instanceCount = 0; return; }
      meteorsAt(day, t, list);
      let n = 0;
      for (const m of list) {
        if (n >= N) break;
        const k = Math.min(1, m.age / m.dur);
        const head = k * k * 0.25 + k * 0.75; // (it slows a little as it burns)
        const fade = m.age < m.dur ? Math.min(1, m.age / 0.08) * (1 - Math.max(0, (k - 0.85) / 0.15) * 0.8) : 0;
        const train = m.train > 0 ? Math.max(0, 1 - Math.max(0, m.age - m.dur * 0.6) / m.train) * (m.fire ? 1 : 0.35) : 0;
        iA.setXYZ(n, ...m.a); iB.setXYZ(n, ...m.b); iC.setXYZ(n, ...m.col);
        iP.setXYZW(n, head, m.mag * fade, train, m.fire ? 2.2 : 1);
        n++;
      }
      base.instanceCount = n;
      for (const a of [iA, iB, iP, iC]) a.needsUpdate = true;
    },
    /** testing aid: how many are alight now */
    get count() { return base.instanceCount; },
  };
}

/** the shaders' sources (tools/lens-glsl-check.mjs compiles them) */
export const METEOR_SHADERS = { meteors: [VERT, FRAG] };
