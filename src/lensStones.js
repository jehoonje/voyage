// The stones hanging over a sky lens' bed (하늘 렌즈 둘레에 떠 있는 돌; where each hangs: lens.js lensStones). Broken boulders: each is split along
// planes of its own, so it has broad faces and worn edges between them, and wears the rock the cliffs wear (terrainMaterial.js), its relief
// catching the light. Moss in the hollows of its top, the lake's pale mud dried on its underside and run down from it, the water's old lines
// round its middle. All of it is laid on in the stone's own place, so it turns as the stone turns.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vnoise, hash2 } from './noise.js';
import { lensStones } from './lens.js';
import { TRIPLANAR_GLSL, cliffTextures } from './terrainMaterial.js';
import { ATMOS } from './atmos.js';

const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
const n3 = (x, y, z) => (vnoise(x + z * 0.7, y - z * 0.6) + vnoise(y * 0.9 + 31, z + x * 0.5 - 17)) * 0.5;

/** one stone's shape, its middle at 0, about r m to its skin: indexed, with normals and aHol (0: open … 1: deep in a crack) */
export function stoneShape(st, seed) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, st.r > 2 ? 13 : st.r > 1.3 ? 10 : 7).deleteAttribute('normal').deleteAttribute('uv'), 1e-5), p = g.attributes.position, hol = new Float32Array(p.count);
  const h = (i) => hash2(seed * 17 + i, 6173), N = 12, cuts = [];
  for (let i = 0; i < N; i++) { // the planes it broke along: spread over it evenly, each leaning a little its own way
    const y = 1 - (2 * (i + 0.5)) / N, a = i * 2.39996 + h(i) * 0.9 + seed, s = Math.sqrt(1 - y * y), v = new THREE.Vector3(Math.cos(a) * s + (h(i + 40) - 0.5) * 0.5, y * 0.95 + (h(i + 60) - 0.5) * 0.45, Math.sin(a) * s + (h(i + 80) - 0.5) * 0.5).normalize();
    cuts.push([v.x, v.y, v.z, 0.8 + h(i + 20) * 0.24]);
  }
  const wide = 1 + h(101) * 0.28, deep = 0.84 + h(102) * 0.2, tall = 0.68 + h(103) * 0.2, o = seed * 3.7;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let d = 1.2; for (const [a, b, c, q] of cuts) { const t = a * x + b * y + c * z; if (t > 0.2) d = smin(d, q / t, 0.03); }
    // steps along its beds, a crack or two right across it, and a worn skin
    const bed = y * d * 3.1 + x * 0.5 + n3(x * 1.3 + o, y, z * 1.3) * 0.7, step = Math.abs(bed - Math.round(bed)), k1 = Math.abs(n3(x * 1.5 + o, y * 1.1 + 4, z * 1.5)), k2 = Math.abs(n3(x * 2.9 - o, y * 2.3, z * 2.9 + 9));
    const crack = Math.max(0, 1 - k1 / 0.075) * 0.85 + Math.max(0, 1 - k2 / 0.06) * 0.4, ledge = Math.max(0, 1 - step / 0.13) * (0.5 + 0.5 * vnoise(x * 2 + o, z * 2));
    d += -crack * 0.06 - ledge * 0.03 + n3(x * 3.3 + o, y * 3.3, z * 3.3) * 0.03 + n3(x * 8, y * 8 + o, z * 8) * 0.016;
    hol[i] = Math.min(1, crack * 0.8 + ledge * 0.45);
    p.setXYZ(i, x * d * st.r * wide, y * d * st.r * tall, z * d * st.r * deep);
  }
  g.setAttribute('aHol', new THREE.BufferAttribute(hol, 1)); g.computeVertexNormals();
  return g;
}

// each stone turns slowly about its own middle and bobs a little (the same in its shadow: the depth material too)
const HEAD = 'attribute vec3 aMid; attribute vec2 aSpin; uniform float uT;';
const BODY = `
  { float an = uT * aSpin.x + aSpin.y, cs = cos(an), sn = sin(an);
    vec3 q = transformed - aMid;
    transformed = aMid + vec3(q.x * cs - q.z * sn, q.y, q.x * sn + q.z * cs) + vec3(0., sin(uT * .31 + aSpin.y) * .35, 0.); }`;
const V_HEAD = HEAD + ' attribute float aHol; attribute float aR; varying vec3 vLp, vLn, vSt; varying vec2 vTurn;'; // vLp, vLn: in the stone's own place; vSt: its crack, size, kind
const V_NORMAL = `
  { float an = uT * aSpin.x + aSpin.y; vTurn = vec2(cos(an), sin(an)); vLn = objectNormal; vLp = position - aMid; vSt = vec3(aHol, aR, aSpin.y);
    objectNormal = vec3(objectNormal.x * vTurn.x - objectNormal.z * vTurn.y, objectNormal.y, objectNormal.x * vTurn.y + objectNormal.z * vTurn.x); }`;
const F_HEAD = `varying vec3 vLp, vLn, vSt; varying vec2 vTurn; uniform sampler2D uCliff, uCliffN; uniform float uWet;
${TRIPLANAR_GLSL}
vec3 gStoneN;`;
const F_COLOR = /* glsl */ `
{
  vec3 N = normalize(vLn), rn, sp = vLp + vSt.z * 13.7; float h = vLp.y / vSt.y, kind = fract(vSt.z * 2.7);
  vec3 tx = cliffTriplanar(sp * 1.9, N, rn) / .072; float tl = dot(tx, vec3(.33));
  float n1 = ctN(sp.xz * 1.3 + sp.y * .8), n2 = ctN(sp.xy * 3.1 + sp.z * 2.3), n3 = ctN(vec2(atan(vLp.z, vLp.x) * 5. + vSt.z * 9., h * .8));
  // the rock: grey, some a little warm, some blue; darker in its cracks, paler where its edges are worn
  vec3 c = mix(vec3(.37, .345, .31), vec3(.3, .32, .34), kind) * mix(vec3(1.), mix(vec3(tl), tx, .35), .78) * (.84 + .36 * n1);
  c *= 1. + .14 * smoothstep(.2, .9, N.y); // (bleached where it looks up)
  // the lines the lake stood at
  float ln = sin(h * 21. + n1 * 2.2) * .5 + .5; c *= 1. - .16 * ln * smoothstep(.55, .1, abs(h)) * (1. - abs(N.y));
  // the lake's mud: dried pale on its underside, its edge ragged, and run down in streaks from above
  float mud = smoothstep(.02, .55, -h * .9 - N.y * .45 + (n1 - .5) * .5 + (n3 - .5) * .45 + (tl - 1.) * .16);
  c = mix(c, vec3(.62, .52, .39) * (.76 + .28 * tl) * (.86 + .24 * n2), mud * .86);
  // moss where it is level and where the cracks hold the dew
  float mk = smoothstep(.5, .8, N.y * .62 + rn.y * .28 + vSt.x * .3 + (n1 - .5) * .62 + (n2 - .5) * .24);
  c = mix(c, mix(vec3(.1, .15, .035), vec3(.25, .31, .08), n2 * .55 + .45 * clamp(tl - .5, 0., 1.)), mk * .9);
  // lichen: small pale rounds on the bare rock
  float li = smoothstep(.62, .7, ctN(sp.xz * 2.6 + 40.) * .5 + ctN(sp.yz * 2.9 + sp.x * .6) * .5) * (1. - mk) * (1. - mud) * smoothstep(-.3, .4, N.y); c = mix(c, vec3(.52, .53, .41) * (.7 + .3 * tl), li * .55);
  c *= 1. - .5 * vSt.x * (1. - mk * .6); c *= 1. - uWet * .32;
  diffuseColor.rgb = c;
  rn = normalize(mix(rn, N, .55 * mk + .25 * mud));
  gStoneN = vec3(rn.x * vTurn.x - rn.z * vTurn.y, rn.y, rn.x * vTurn.y + rn.z * vTurn.x);
}`;
/** sh: three's Lambert (or, depth: its depth material), its shaders changed to the stones' */
export function stonePatch(sh, depth = false) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (depth ? HEAD : V_HEAD)).replace('#include <begin_vertex>', '#include <begin_vertex>' + BODY);
  if (depth) return sh;
  sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + V_NORMAL);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + F_HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + F_COLOR)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gStoneN, 0.)).xyz);');
  // (the pale clay below throws the day's light back up at its underside)
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1. + vec3(1.05, .86, .6) * smoothstep(.25, -.8, normalize(vLn).y);\n#include <opaque_fragment>');
  return sh;
}
function dress(mat, U, depth) {
  mat.onBeforeCompile = (sh) => { const t = cliffTextures(); sh.uniforms.uT = U.uT; if (!depth) Object.assign(sh.uniforms, { uCliff: { value: t.map }, uCliffN: { value: t.nrm }, uWet: ATMOS.wet }); stonePatch(sh, depth); };
  mat.customProgramCacheKey = () => (depth ? 'lens-stone-depth' : 'lens-stone'); return mat;
}

/** lens L's stones, made one a call (no hitch as one walks up): { mesh, U } once they all are, null till then */
export function stoneMaker(L) {
  const all = lensStones(L), parts = [], seed = 1 + (Math.abs(Math.round(L.x)) % 97);
  return () => {
    const i = parts.length, st = all[i];
    if (st) {
      const g = stoneShape(st, seed + i), n = g.attributes.position.count, mid = new Float32Array(n * 3), spin = new Float32Array(n * 2);
      for (let k = 0; k < n; k++) { mid.set([st.x, st.y, st.z], k * 3); spin.set([st.spin, st.ph], k * 2); }
      g.translate(st.x, st.y, st.z);
      g.setAttribute('aMid', new THREE.BufferAttribute(mid, 3)); g.setAttribute('aSpin', new THREE.BufferAttribute(spin, 2)); g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(n).fill(st.r), 1));
      parts.push(g); return null;
    }
    const geo = mergeGeometries(parts, false); parts.forEach((g) => g.dispose());
    const U = { uT: { value: 0 } }, mesh = new THREE.Mesh(geo, dress(new THREE.MeshLambertMaterial(), U, false));
    mesh.customDepthMaterial = dress(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, true);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'sky-lens-stones';
    return { mesh, U };
  };
}
