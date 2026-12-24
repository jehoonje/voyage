// The sand running over the ground on the wind (sandWind.js says when): long low streams of it, winding, splitting and
// closing again, one sheet laid over the land about you and one draw. It is only there, and only looked after, while it blows.
import * as THREE from 'three';
import { ATMOS } from './atmos.js';
import { noiseTexture } from './airlight.js';
import { sample, biome } from './world.js';

const N = 49, STEP = 3, HALF = (N - 1) / 2 * STEP; // the sheet: 144 m across
const PER = 70; // of its corners looked up a frame, at the most (a third of a millisecond)
const SPEED = 11; // m/s

export const SANDWIND_GLSL = /* glsl */ `
uniform sampler2D uAirNoise; uniform vec2 uDir; uniform float uRun, uK;
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); return textureLod(uAirNoise, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
/** how thick the running sand is at p (m) */
float stream(vec2 p){
  float along = dot(p, uDir), across = dot(p, vec2(-uDir.y, uDir.x));
  across += (vn(vec2(along - uRun * .35, across) * .045) - .5) * 8. + (vn(vec2(along - uRun * .7, across) * .16 + 40.) - .5) * 2.6; // (winding)
  float a = vn(vec2((along - uRun) * .085, across * .62)), b = vn(vec2((along - uRun * 1.35) * .21 + 9., across * 1.7 + 60.)), c = vn(vec2((along - uRun * 1.6) * .55, across * 4.2 + 21.));
  float gust = smoothstep(.5 - .38 * uK, .9 - .3 * uK, vn(vec2((along - uRun * .8) * .022 + 5., across * .03)) + .12);
  float s = a * .5 + b * .32 + c * .18;
  return gust * (smoothstep(.44, .76, s) + .2 * smoothstep(.25, .6, a)) * (.35 + .65 * uK);
}`;
export const SANDWIND_VERT = /* glsl */ `
attribute float aSand; varying vec3 vAt; varying float vS;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; float l = length(v.xyz);
  vAt = w.xyz; vS = aSand * (1. - smoothstep(38., ${(HALF - 5).toFixed(1)}, distance(w.xz, cameraPosition.xz))) * smoothstep(.6, 3., l);
  v.xyz *= 1. - min(.45, .03 * l) / max(l, .5); // (a little toward the eye, so the ground it lies on never comes through)
  gl_Position = projectionMatrix * v;
}`;
export const SANDWIND_FRAG = /* glsl */ `
varying vec3 vAt; varying float vS; uniform vec3 uSunC, uHorC;
${SANDWIND_GLSL}
void main(){
  if (vS < .01) discard;
  float a = stream(vAt.xz) * vS, low = 1. - abs(normalize(cameraPosition - vAt).y); // (looked along, there is more of it)
  a = min(a * (.5 + .5 * low * low) * smoothstep(0., .25, uK), .85); if (a < .006) discard;
  gl_FragColor = vec4(vec3(1.03, .89, .69) * (uSunC * .62 + uHorC * .44), a);
}`;
export const SANDWIND_SHADERS = { 'sandwind': [SANDWIND_VERT, SANDWIND_FRAG] };

export function createSandWindView(scene) {
  const pos = new Float32Array(N * N * 3), sand = new Float32Array(N * N), idx = [];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const geo = new THREE.BufferGeometry(), aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aSand = new THREE.BufferAttribute(sand, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('aSand', aSand); geo.setIndex(idx);
  const U = { uAirNoise: { value: noiseTexture() }, uDir: { value: new THREE.Vector2(1, 0) }, uRun: { value: 0 }, uK: { value: 0 }, uSunC: ATMOS.sunCol, uHorC: ATMOS.skyHor };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: SANDWIND_VERT, fragmentShader: SANDWIND_FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.name = 'sand-wind'; scene.add(mesh);
  // the land under it, kept by the corner it belongs to: walking on, only the new edge is looked up
  const mod = (a) => ((a % N) + N) % N, H = new Float32Array(N * N), S = new Float32Array(N * N), KI = new Int32Array(N * N).fill(1 << 30), KJ = new Int32Array(N * N);
  let ci = 1 << 30, cj = 0, due = true, k = 0;
  function lay(x, z) {
    const i0 = Math.round(x / STEP), j0 = Math.round(z / STEP); if (i0 !== ci || j0 !== cj) { ci = i0; cj = j0; due = true; } if (!due) return;
    let left = PER; due = false; const h = (N - 1) / 2;
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const gi = ci - h + a, gj = cj - h + b, c = mod(gj) * N + mod(gi), v = b * N + a;
      if (KI[c] !== gi || KJ[c] !== gj) {
        if (left-- > 0) { const s = sample(gi * STEP, gj * STEP); H[c] = s.h; S[c] = biome(s) === 'desert' && !s.wet ? 1 : 0; KI[c] = gi; KJ[c] = gj; }
        else { due = true; pos[v * 3] = gi * STEP; pos[v * 3 + 1] = 0; pos[v * 3 + 2] = gj * STEP; sand[v] = 0; continue; }
      }
      pos[v * 3] = gi * STEP; pos[v * 3 + 1] = H[c] + 0.08; pos[v * 3 + 2] = gj * STEP; sand[v] = S[c];
    }
    aPos.needsUpdate = aSand.needsUpdate = true;
  }
  return {
    mesh, get k() { return k; }, dir: U.uDir.value,
    /** each frame: how hard it is to blow (0..1), which way, round (x, z). It turns only when it has died down */
    update(dt, want, dx, dz, x, z) {
      const D = U.uDir.value, turned = D.x * dx + D.y * dz < 0.96; if (turned && k < 0.02) D.set(dx, dz).normalize();
      k += ((turned && k >= 0.02 ? 0 : want) - k) * Math.min(1, dt * (turned ? 2.5 : 0.9)); if (k < 0.004) k = 0;
      mesh.visible = k > 0.01; if (!mesh.visible) return;
      U.uK.value = k; U.uRun.value = (U.uRun.value + dt * SPEED * (0.7 + 0.5 * k)) % 200000; lay(x, z);
    },
    hide() { mesh.visible = false; },
  };
}
