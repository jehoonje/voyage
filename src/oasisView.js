// The oases' water (oasis.js says where they are and cuts their hollows into the land): a still sheet at the water's
// height over each pool near you, drawn by its own small shader — made here, no texture. What makes still water
// read as real is mostly how it takes the light: the sky thrown back, faint at your feet and a mirror toward the far
// shore (water's own Fresnel), the sun's glint, ripples the breeze draws across it; and what is under it, the mud of
// the shallows seen through the clear edge and a deep green-black in the middle. So the depth (how far the bed lies
// under the water, worked out once from the land) goes with each point of the sheet, and the edge, where the bed
// comes up through the water, fades out softly instead of standing as a line.
import * as THREE from 'three';
import { oasesAround, sample } from './world.js';
import { ATMOS } from './atmos.js';
import { windTime } from './wind.js';

const VERT = /* glsl */ `
attribute float aDepth;
varying float vDepth; varying vec3 vW;
#include <fog_pars_vertex>
void main(){
  vDepth = aDepth;
  vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uSkyTop, uSkyHor, uSunDir, uSunCol;
varying float vDepth; varying vec3 vW;
#include <fog_pars_fragment>
float oh(vec2 p){ p = fract(p * vec2(.1031, .103)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float on(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(oh(i), oh(i + vec2(1, 0)), f.x), mix(oh(i + vec2(0, 1)), oh(i + 1.), f.x), f.y); }
// the ripples: two sets of small waves drifting with the breeze, and a slow swell under them
float wv(vec2 p){ return on(p * 1.7 + vec2(uTime * .35, uTime * .21)) * .6 + on(p * 4.3 - vec2(uTime * .5, -uTime * .3)) * .3 + on(p * .45 + uTime * .05) * .6; }
void main(){
  if (vDepth <= 0.) discard;
  vec3 V = normalize(vW - cameraPosition);
  float dist = length(vW - cameraPosition), fine = 1. - smoothstep(40., 160., dist);
  vec2 p = vW.xz, e = vec2(.06, 0.);
  vec3 N = normalize(vec3((wv(p - e.xy) - wv(p + e.xy)) * .9 * fine, 1., (wv(p - e.yx) - wv(p + e.yx)) * .9 * fine));
  float cosT = max(dot(-V, N), 0.), F = .02 + .98 * pow(1. - cosT, 5.);
  vec3 R = reflect(V, N);
  vec3 sky = mix(uSkyHor, uSkyTop, pow(smoothstep(-.02, .6, R.y), .75));
  vec3 glint = uSunCol * pow(max(dot(R, uSunDir), 0.), 320.) * 3.5;
  // what is under it: the shallows' mud through the clear edge, darkening to deep water in the middle
  float day = clamp(dot(uSkyTop, vec3(.33)) * 1.8, .08, 1.);
  float dk = smoothstep(0., .9, vDepth);
  vec3 body = mix(vec3(.34, .58, .5), vec3(.06, .27, .27), dk) * day; // (clear turquoise over the pale sand of the shallows, a deep jade in the middle: desert water in full sun)
  float a = mix(.55, .95, dk);
  vec3 col = mix(body, sky, F) + glint;
  float alpha = max(a, F) * smoothstep(0., .12, vDepth); // (the edge fades out where the bed comes up)
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}`;

export function createOases(scene) {
  const group = new THREE.Group();
  group.name = 'oases';
  scene.add(group);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, fog: true,
  });
  Object.assign(mat.uniforms, { uTime: windTime, uSkyTop: ATMOS.skyTop, uSkyHor: ATMOS.skyHor, uSunDir: ATMOS.sunDir, uSunCol: ATMOS.sunCol });
  const pools = new Map(); // key -> mesh
  let t = 0;

  /** one oasis's sheet: rings round its middle out past its farthest shore, each point's depth from the land */
  function sheet(o) {
    const RINGS = 14, SEG = 48, rMax = o.R * o.a * 1.35 + 2;
    const pos = [], dep = [], idx = [];
    pos.push(0, 0, 0); dep.push(o.L - sample(o.x, o.z).h);
    for (let r = 1; r <= RINGS; r++) {
      const rr = rMax * Math.pow(r / RINGS, 0.85);
      for (let s = 0; s < SEG; s++) {
        const a = (s / SEG) * Math.PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        pos.push(x, 0, z); dep.push(o.L - sample(o.x + x, o.z + z).h);
      }
    }
    for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
    for (let r = 1; r < RINGS; r++) for (let s = 0; s < SEG; s++) {
      const a = 1 + (r - 1) * SEG + s, b = 1 + (r - 1) * SEG + ((s + 1) % SEG), c = a + SEG, d = b + SEG;
      idx.push(a, b, d, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.position.set(o.x, o.L, o.z);
    m.renderOrder = 5;
    m.name = 'oasis-water';
    return m;
  }

  return {
    get count() { return pools.size; },
    update(dt, px, pz) {
      if ((t -= dt) > 0) return;
      t = 1;
      const near = new Set();
      for (const o of oasesAround(px, pz)) {
        if (Math.hypot(o.x - px, o.z - pz) > 900) continue;
        const key = Math.round(o.x) + ',' + Math.round(o.z);
        near.add(key);
        if (!pools.has(key)) { const m = sheet(o); pools.set(key, m); group.add(m); }
      }
      for (const [key, m] of pools) if (!near.has(key)) { group.remove(m); m.geometry.dispose(); pools.delete(key); }
    },
  };
}

export const OASIS_SHADERS = { vert: () => VERT, frag: () => FRAG }; // (for the GLSL check: tools/lens-glsl-check.mjs)
