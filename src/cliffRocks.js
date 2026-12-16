// Rock set into the land's cliffs and steep banks (절벽 바위 조각, cliffKit.js): blocks jutting out over their own
// shadow, flat-topped ledges, upright pillars, stepped blocks, wedges, heaps of broken rock — a few metres to
// several across, sunk back into the face (where cliffShape.js has pushed it), their face out, so a cliff is made
// of rock rather than wrapped in a picture of it. More of them the steeper, and at a cliff's edge. The land's height
// is not changed by them (the 1.1.1 apps, and the homes, stand on the same ground as ever): they are something
// standing on it, like the trees. The big ones are solid.
//
// They wear the same rock texture as the ground's rock (terrainMaterial.js: public/assets/textures/rock), laid on
// from all three sides in world space, with its relief; tinted to the land round them (red sandstone in the desert).
import * as THREE from 'three';
import { hash2, vnoise } from './noise.js';
import { weights, winterAt } from './world.js';
import { wonderClear } from './wonders.js';
import { cliffTextures, TRIPLANAR_GLSL } from './terrainMaterial.js';
import { KIT, kitGeometry } from './cliffKit.js';
import { cliffPush, steepness } from './cliffShape.js';

export const CLIFF_GRID = 6; // m: one try for a rock to each such square
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Where the rocks of chunk (cx, cz) (CHUNK m square) lie: [{ kind, x, y, z, s, sx, sy, sz, yaw, tilt, roll, tint: [r, g, b], solid }]
 * (kind: which kit piece; s: its size, m, about; sx/sy/sz: its stretch; yaw: its face's way out, round y).
 * H(x, z): the ground's height (the chunk's own grid of it, or world.js sample); S(x, z): the full sample (only for
 * those that are placed). The same for everyone.
 */
export function cliffRockSpots(cx, cz, CHUNK, H, S) {
  const out = [], n = Math.round(CHUNK / CLIFF_GRID), e = 1.5;
  for (let gj = 0; gj < n; gj++) for (let gi = 0; gi < n; gi++) {
    const wi = cx * n + gi, wj = cz * n + gj;
    const r = hash2(wi * 41 + 7, wj * 53 - 11);
    if (r > 0.85) continue;
    const x = (wi + 0.12 + 0.76 * hash2(wi * 3 + 1, wj * 5 - 2)) * CLIFF_GRID, z = (wj + 0.12 + 0.76 * hash2(wi * 7 - 4, wj * 11 + 3)) * CLIFF_GRID;
    const h = H(x, z);
    if (h < 1.6) continue; // (not on the beach, not in the water)
    const gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz);
    // steep ground (from ~35°): more of them the steeper, and more at a slope's break (a little steeper than just uphill)
    const up = sl > 1e-4 ? H(x - gx / sl * 3, z - gz / sl * 3) : h;
    const brk = sst(0, 2.2, up - h - sl * 3 + 1.2); // (the ground just above is flatter than here: the cliff's edge)
    const p = sst(0.7, 1.3, sl) * (0.62 + 0.3 * brk);
    if (r >= p) continue;
    if (wonderClear(x, z) > 0.15) continue; // (the great falls keep their own rocks)
    const s = S(x, z);
    if (s.salt || s.swamp > 0.2 || s.marsh > 0.4 || winterAt(x, z) > 0.3) continue; // (winter's land lies under snow)
    const k = hash2(wi * 13 - 5, wj * 17 + 9), size = 2.5 + Math.pow(k, 1.8) * 7; // (mostly smaller, a few big: Deep Salvage's way)
    const dx = -gx / sl, dz = -gz / sl; // (downhill: out of the cliff)
    // where the face is (cliffShape.js pushes it sideways), and sunk back into it a little: its back half in the rock
    const push = cliffPush(x, h, z, steepness(sl)), back = size * 0.12;
    const dw = weights(s)[0];
    const v = 0.85 + hash2(wi * 5 + 3, wj * 3 - 1) * 0.3 + vnoise(x * 0.05, z * 0.05) * 0.08;
    const tint = dw > 0.4 ? [1.05 * v, 0.68 * v, 0.5 * v] : h > 40 ? [0.98 * v, 0.98 * v, 1.0 * v] : [0.92 * v, 0.9 * v, 0.86 * v];
    const kind = Math.floor(hash2(wi * 29 + 1, wj * 31 - 5) * KIT.length) % KIT.length;
    const st = 0.85 + hash2(wi - 3, wj + 8) * 0.35;
    out.push({
      kind, ox: x, oz: z, x: x + dx * (push - back), z: z + dz * (push - back), y: h + size * 0.1, s: size, // (ox, oz: the ground it stands on)
      sx: size * 0.5 * st, sy: size * 0.5 * (0.8 + hash2(wi + 4, wj + 2) * 0.45), sz: size * 0.5 / st,
      yaw: Math.atan2(dx, dz) + (hash2(wi + 9, wj - 7) - 0.5) * 0.7, // (its face out of the cliff, give or take)
      tilt: (hash2(wi - 11, wj + 13) - 0.5) * 0.3, roll: (hash2(wi + 17, wj - 19) - 0.5) * 0.25,
      tint, solid: size > 2.4,
    });
  }
  return out;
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
    vec3 tx = cliffTriplanar(vRW, vRN, tRN) / .072;
    // the desert's pieces (told by their red tint) wear the same banded sandstone as its cliffs, band for band by
    // height (terrainMaterial.js); the rest, the grey rock with its tint
    float des = smoothstep(1.3, 1.7, vColor.r / max(vColor.b, .01));
    float band = fract(vRW.y * .42 + ctN(vRW.xz * .05) * .6);
    vec3 ss = band < .35 ? vec3(.62, .3, .2) : band < .7 ? vec3(.78, .47, .29) : band < .82 ? vec3(.88, .72, .54) : vec3(.56, .27, .19);
    vec3 grey = diffuseColor.rgb * vec3(.47, .44, .4) * tx * .92;
    vec3 sand = ss * mix(1., dot(tx, vec3(.33)), .7) * (vColor.b / .5) * diffuse.rgb;
    diffuseColor.rgb = mix(grey, sand, des);
  }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(tRN, 0.)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'cliff-rock';
  return (MAT = mat);
}

let GEOS = null;
/** the kit's pieces (made once, as the game opens, shared) */
export function cliffRockGeometries() { return GEOS || (GEOS = KIT.map((_, k) => kitGeometry(k, 26))); }
