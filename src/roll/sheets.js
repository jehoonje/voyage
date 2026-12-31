// The ground of a land that curls up, as corners (땅의 그물): what the rolled autumn (groundView.js) and the whorled meadow (../whorl/groundView.js)
// lay their ground with.
//
// Three square sheets of corners lie about the walker, each twice as wide apart as the one inside it, and
// the shader puts each corner at the height the land's sheet of heights gives (its SHEET), then rolls it (bend.js). So
// nothing is built as one goes: the same corners slide along, a step at a time, and near their rim they ease onto the
// wider sheet's, so no seam shows. The widest goes all the way round, and along to both ends.
//
// LEVELS: [{ s: m between corners, n, m: half as many squares each way, round and along }], the widest last.
import * as THREE from 'three';

/** GLSL: float hT(ivec2) a height as it is kept; float hAt(vec2 (x, z)) the ground's there. NU (heights round) is a power of two. Wants uniforms uH, uAt, given here */
export const heightsGlsl = ({ NU, NZ, STEP, Z0 }) => /* glsl */ `
uniform sampler2D uH; uniform vec2 uAt;
float hT(ivec2 i){ return texelFetch(uH, ivec2(i.x & ${NU - 1}, clamp(i.y, 0, ${NZ - 1})), 0).r; }
float hAt(vec2 p){ vec2 q = vec2(p.x, p.y - (${Z0.toFixed(1)})) / ${STEP.toFixed(1)}, i = floor(q), f = q - i; ivec2 k = ivec2(i); return mix(mix(hT(k), hT(k + ivec2(1, 0)), f.x), mix(hT(k + ivec2(0, 1)), hT(k + ivec2(1, 1)), f.x), f.y); }
`;
/** GLSL: vec2 lookUv(vec2 (x, z)): where in the land's other pictures of itself that is */
export const lookUvGlsl = ({ NU, NZ, Z0, Z1, C }) => `vec2 lookUv(vec2 p){ return vec2(p.x / ${C.toFixed(1)} + ${(0.5 / NU).toFixed(7)}, (p.y - (${Z0.toFixed(1)})) / ${(Z1 - Z0).toFixed(1)} + ${(0.5 / NZ).toFixed(7)}); }`;

/** GLSL, for a vertex shader's begin_vertex (with a varying vec3 vWP): where a corner lies on the flat. more: what else lifts it (gh at gp) */
export const cornersGlsl = ({ LEVELS: L, STEP, Z0, Z1 }, more = '') => { const wide = (L[2].s * 0.6).toFixed(1), mid = (L[1].s * 0.7).toFixed(1); return /* glsl */ `
  float gs = position.y; vec2 gc = floor(uAt / (2. * gs) + .5) * 2. * gs, gp = gc + position.xz * gs;
  float ge = gs * (gs > ${wide} ? 1e6 : gs > ${mid} ? ${L[1].n.toFixed(1)} : ${L[0].n.toFixed(1)}), gd = max(abs(gp.x - uAt.x), abs(gp.y - uAt.y)), gm = clamp((gd / ge - .74) / .2, 0., 1.);
  gp -= fract(position.xz * .5) * 2. * gs * gm;
  if (gs > ${wide}) { float t = position.z, f = max(abs(t) - ${(L[2].m - 22).toFixed(1)}, 0.); gp.y += sign(t) * f * f * ${(4.6 * L[2].s / 12).toFixed(3)}; } // (the last rows reach out to both ends)
  gp.y = clamp(gp.y, ${(Z0 + STEP * 2).toFixed(1)}, ${(Z1 - STEP * 2).toFixed(1)});
  if (gs > ${wide} && abs(position.x) > ${(L[2].n - 0.5).toFixed(1)}) gp.x += sin(gp.y * .031) * 16. + sin(gp.y * .083 + 2.) * 9. + sin(gp.y * .21) * 5.; // (its two edges, till they meet: torn)
  float gh = hAt(gp); ${more}
  vWP = vec3(gp.x, gh, gp.y); transformed = vWP;`; };

/** squares i0..i1 × j0..j1 of a sheet, but for those in (hole) */
function squares(L, keep) {
  const w = 2 * L.n + 1, ix = [];
  for (let j = -L.m; j < L.m; j++) for (let i = -L.n; i < L.n; i++) if (keep(i, j)) { const a = (j + L.m) * w + i + L.n, b = a + 1, c = a + w, d = c + 1; ix.push(a, c, b, b, c, d); }
  return ix;
}
function corners(L) {
  const p = new Int16Array((2 * L.n + 1) * (2 * L.m + 1) * 3); let k = 0;
  for (let j = -L.m; j <= L.m; j++) for (let i = -L.n; i <= L.n; i++) { p[k++] = i; p[k++] = L.s; p[k++] = j; }
  return new THREE.BufferAttribute(p, 3);
}

/** the sheets themselves, into group, wearing mat; update(x, z) once a frame: where the walker is */
export function createSheets(group, mat, LEVELS) {
  const add = (geo) => { geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); return m; };
  const rims = [];
  LEVELS.forEach((L, l) => {
    const pos = corners(L), mk = (ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)); return g; };
    if (!l) { add(mk(squares(L, () => true))); return; }
    // the hole the sheet inside it fills moves about by a square: all but its rim is one piece, the rim one of nine
    const h = LEVELS[l - 1].n / 2, out = (i, j) => i < -h - 1 || i > h || j < -h - 1 || j > h; add(mk(squares(L, out)));
    const all = [], at = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = squares(L, (i, j) => !out(i, j) && !(i >= a - h && i < a + h && j >= b - h && j < b + h)); at.push([all.length, q.length]); for (const v of q) all.push(v); }
    rims.push({ mesh: add(mk(all)), at, s: L.s });
  });
  return { update(x, z) {
    for (const r of rims) { const c = (v, s) => Math.floor(v / (2 * s) + 0.5) * 2 * s, a = Math.round((c(x, r.s / 2) - c(x, r.s)) / r.s), b = Math.round((c(z, r.s / 2) - c(z, r.s)) / r.s), [s, n] = r.at[(b + 1) * 3 + a + 1]; r.mesh.geometry.setDrawRange(s, n); }
  } };
}
