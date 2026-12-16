// Rock ledges on the land's cliffs and steep banks (암반 턱): slabs of rock set into the slope where the ground
// gets steep, half buried, lying along the slope's contour, so a cliff's edge breaks into ledges and crags instead
// of one smooth fall of ground. The land's height is not changed by them (the 1.1.1 apps, and the homes, stand on
// the same ground as ever): they are something standing on it, like the trees. The big ones are solid.
//
// They wear the same rock texture as the ground's rock (terrainMaterial.js: public/assets/textures/rock), laid on
// from all three sides in world space, with its relief; tinted to the land round them (red sandstone in the desert).
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2, vnoise } from './noise.js';
import { weights, winterAt } from './world.js';
import { wonderClear } from './wonders.js';
import { cliffTextures, TRIPLANAR_GLSL } from './terrainMaterial.js';

export const CLIFF_GRID = 6; // m: one try for a rock to each such square
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Where the rocks of chunk (cx, cz) (CHUNK m square) lie: [{ x, y, z, s, yaw, nx, ny, nz, tint: [r, g, b], solid }].
 * H(x, z): the ground's height (the chunk's own grid of it, or world.js sample); S(x, z): the full sample (only for
 * those that are placed). The same for everyone.
 */
export function cliffRockSpots(cx, cz, CHUNK, H, S) {
  const out = [], n = Math.round(CHUNK / CLIFF_GRID), e = 1.5;
  for (let gj = 0; gj < n; gj++) for (let gi = 0; gi < n; gi++) {
    const wi = cx * n + gi, wj = cz * n + gj;
    const r = hash2(wi * 41 + 7, wj * 53 - 11);
    if (r > 0.6) continue;
    const x = (wi + 0.12 + 0.76 * hash2(wi * 3 + 1, wj * 5 - 2)) * CLIFF_GRID, z = (wj + 0.12 + 0.76 * hash2(wi * 7 - 4, wj * 11 + 3)) * CLIFF_GRID;
    const h = H(x, z);
    if (h < 1.6) continue; // (not on the beach, not in the water)
    const gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz);
    // steep ground (from ~35°): more of them the steeper, and more at a slope's break (a little steeper than just uphill)
    const up = sl > 1e-4 ? H(x - gx / sl * 3, z - gz / sl * 3) : h;
    const brk = sst(0, 2.2, up - h - sl * 3 + 1.2); // (the ground just above is flatter than here: the cliff's edge)
    const p = sst(0.7, 1.35, sl) * (0.42 + 0.25 * brk);
    if (r >= p) continue;
    if (wonderClear(x, z) > 0.15) continue; // (the great falls keep their own rocks)
    const s = S(x, z);
    if (s.salt || s.swamp > 0.2 || s.marsh > 0.4 || winterAt(x, z) > 0.3) continue; // (winter's land lies under snow)
    const k = hash2(wi * 13 - 5, wj * 17 + 9), size = 1.3 + Math.pow(k, 1.6) * 3.2;
    const nl = Math.hypot(gx, 1, gz);
    const dw = weights(s)[0];
    const v = 0.85 + hash2(wi * 5 + 3, wj * 3 - 1) * 0.3 + vnoise(x * 0.05, z * 0.05) * 0.08;
    const tint = dw > 0.4 ? [1.05 * v, 0.68 * v, 0.5 * v] : h > 40 ? [0.98 * v, 0.98 * v, 1.0 * v] : [0.92 * v, 0.9 * v, 0.86 * v];
    out.push({
      x, z, y: h - size * 0.32, s: size,
      yaw: Math.atan2(gx, gz) + (hash2(wi + 9, wj - 7) - 0.5) * 0.6, // the long side along the slope's contour
      nx: -gx / nl, ny: 1 / nl, nz: -gz / nl,
      tint, solid: size > 1.9,
    });
  }
  return out;
}

/** a slab of rock, about a unit long: broad, flattish, faceted (ridged) and lumpy; flat underneath */
export function cliffRockGeometry(variant = 0) {
  const g0 = new THREE.IcosahedronGeometry(0.5, 3);
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0);
  const p = g.getAttribute('position'), v = new THREE.Vector3(), o = variant * 31.7 + 3;
  const n3 = (x, y, z) => vnoise(x + y * 1.7 + o, z - y * 1.3 - o);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    const ridge = 1 - Math.abs(n3(d.x * 2.2, d.y * 2.2, d.z * 2.2));
    const k = 1 + n3(d.x * 1.2, d.y * 1.2, d.z * 1.2) * 0.3 + ridge * ridge * 0.22 + n3(d.x * 4.5, d.y * 4.5, d.z * 4.5) * 0.07;
    v.multiplyScalar(k);
    // a slab: long across the slope (x), shallower into it (z), squat (y); a flat-topped ledge
    v.x *= 1.5; v.z *= 0.95; v.y = v.y > 0 ? Math.min(v.y * 0.75, 0.3 + v.y * 0.25) : v.y * 0.6;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.82 + Math.max(0, p.getY(i)) * 0.3; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeBoundingSphere();
  return g;
}

let MAT = null;
/** the rock (one material for every chunk's ledges) */
export function cliffRockMaterial() {
  if (MAT) return MAT;
  const tex = cliffTextures();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCliff = { value: tex.map }; sh.uniforms.uCliffN = { value: tex.nrm };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW, vRN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
    mat4 rm = modelMatrix;
    #ifdef USE_INSTANCING
      rm = modelMatrix * instanceMatrix;
    #endif
    vRW = (rm * vec4(transformed, 1.)).xyz;
    vRN = normalize(mat3(rm) * objectNormal);
  }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW, vRN;\nuniform sampler2D uCliff, uCliffN;\n' + TRIPLANAR_GLSL + '\nvec3 tRN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 tx = cliffTriplanar(vRW, vRN, tRN);
    diffuseColor.rgb *= vec3(.47, .44, .4) * tx / .072 * .92;
  }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(tRN, 0.)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'cliff-rock';
  return (MAT = mat);
}

let GEOS = null;
/** the two shapes of rock (made once, shared) */
export function cliffRockGeometries() { return GEOS || (GEOS = [cliffRockGeometry(0), cliffRockGeometry(1)]); }
