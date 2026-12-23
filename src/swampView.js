// A swamp's water (swamp.js shapes the pools): the world's water is clear sea-green everywhere, so over a swamp a
// sheet of still, murky water lies on it — dark olive-brown, a little sky and a glint of sun on it, and duckweed
// drifting in green rafts across it. One mesh that follows you (rebuilt every ~30 m you go), faded out wherever
// the land is no swamp, so it only ever shows over the swamps' own pools.
import * as THREE from 'three';
import { sample } from './world.js';
import { swampField, SWAMP_WATER, SWAMP_FROM } from './swamp.js';

const SIZE = 400, N = 80; // m across, and quads per side (far enough that the pools ahead are already murky, not the sea's clear green)
const MOVE = 40;

export function createSwampWater(scene) {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N);
  geo.rotateX(-Math.PI / 2);
  const cnt = geo.attributes.position.count;
  geo.setAttribute('aSwamp', new THREE.BufferAttribute(new Float32Array(cnt), 1));
  const mat = new THREE.MeshPhongMaterial({ color: 0x1f2410, specular: 0x040404, shininess: 260, transparent: true, depthWrite: false });
  const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aSwamp;\nvarying float vSwamp;\nvarying vec2 vXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vSwamp = aSwamp; vXZ = (modelMatrix * vec4(position, 1.)).xz;`);
    sh.fragmentShader = 'uniform float uTime;\nvarying float vSwamp;\nvarying vec2 vXZ;\n'
      + `float sh2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sh2(i), sh2(i + vec2(1, 0)), f.x), mix(sh2(i + vec2(0, 1)), sh2(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 p = vXZ + vec2(uTime * 0.12, uTime * 0.05); // the rafts drift, slowly
    float raft = smoothstep(0.62, 0.74, sn(p * 0.09) * 0.7 + sn(p * 0.31) * 0.3);
    float speck = step(0.62, sn(p * 3.1)) * smoothstep(0.35, 0.6, sn(p * 0.09));
    float silt = sn(vXZ * 0.05) * 0.5 + sn(vXZ * 0.21) * 0.25;
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + silt * 0.5), vec3(0.075, 0.13, 0.025), max(raft, speck * 0.6));
    diffuseColor.a = vSwamp; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 p = vXZ * 0.7 + uTime * 0.3; // a faint stir on the still water
    normal = normalize(normal + vec3(sn(p) - 0.5, 0., sn(p + 7.3) - 0.5) * 0.06); }`);
  };
  mat.customProgramCacheKey = () => 'swampWater';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'swampWater';
  mesh.renderOrder = 2; // over the world's own water
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.position.y = SWAMP_WATER + 0.1; // (above the world's water, which bobs ±6 cm)
  scene.add(mesh); mesh.name ||= 'swamp'; // (?perf names it)
  const at = { x: Infinity, z: Infinity };

  function rebuild(cx, cz) {
    at.x = cx; at.z = cz;
    mesh.position.x = cx; mesh.position.z = cz;
    const pos = geo.attributes.position, a = geo.attributes.aSwamp;
    let any = 0;
    const raw = new Float32Array(cnt);
    for (let i = 0; i < cnt; i++) {
      const x = cx + pos.getX(i), z = cz + pos.getZ(i);
      raw[i] = swampField(x, z) > 0 ? sample(x, z).swamp : 0;
    }
    // the swamp's own water, all of it: taken a cell further out than the swamp reaches (the bank hides what lies
    // under it), and full wherever there is any swamp at all — so none of the world's clear sea water, nor its white
    // shore foam, shows at a pool's edge between the grid's points
    const W = N + 1;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      let m = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii >= 0 && jj >= 0 && ii < W && jj < W) m = Math.max(m, raw[jj * W + ii]);
      }
      const v = Math.min(1, m / 0.2);
      a.array[j * W + i] = v;
      any += v;
    }
    a.needsUpdate = true;
    mesh.visible = any > 0;
  }

  return {
    get mesh() { return mesh; },
    update(dt, px, pz, t) {
      uTime.value = t;
      if (px * px + pz * pz < (SWAMP_FROM - SIZE) ** 2) { mesh.visible = false; at.x = Infinity; return; }
      if (Math.abs(px - at.x) > MOVE || Math.abs(pz - at.z) > MOVE) rebuild(Math.round(px / 10) * 10, Math.round(pz / 10) * 10);
    },
  };
}
