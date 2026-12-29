// The rolled land's ground and water (땅과 호수), drawn.
//
// Three square sheets of corners lie about the walker, each twice as wide apart as the one inside it (3, 6 and 12 m), and
// the shader puts each corner at the height the sheet of heights gives (land.js SHEET), then rolls it (bend.js). So
// nothing is built as one goes: the same corners slide along, a step at a time, and near their rim they ease onto the
// wider sheet's, so no seam shows. The widest goes all the way round, and along to both ends.
//
// Up close: fallen leaves (textures/roll/litter, drawn for this: tools note in LICENSES.md). Far off, where the wood is
// too far to stand as trees (treesView.js), the ground itself rises to their tops and wears a picture of them from above.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { BEND, BEND_GLSL } from './bend.js';
import { SHEET, NU, NZ, STEP, Z0, Z1, C, TILE, LAKES, roadLine } from './land.js';

export const WOOD_IN = 270, WOOD_OUT = 372; // m: past the first the wood turns from trees into ground, done by the second
const LEVELS = [{ s: 3, n: 32, m: 32 }, { s: 6, n: 64, m: 64 }, { s: 12, n: 64, m: 84 }]; // (half as many squares each way: round, along)

/** what all of it shares */
export const GU = {
  uH: { value: null }, uLook: { value: null }, uAt: { value: new THREE.Vector2() }, uT: { value: 0 }, uAirNoise: { value: noiseTexture() },
  uRoad: { value: null }, uLitter: { value: null }, uLitterN: { value: null }, uCrowns: { value: null }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSkyC: { value: new THREE.Color(0.4, 0.55, 0.75) },
};
const NOISE = /* glsl */ `uniform sampler2D uAirNoise; float gN2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }\n`;
const HEIGHTS = /* glsl */ `
uniform sampler2D uH; uniform vec2 uAt;
float hT(ivec2 i){ return texelFetch(uH, ivec2(i.x & ${NU - 1}, clamp(i.y, 0, ${NZ - 1})), 0).r; }
float hAt(vec2 p){ vec2 q = vec2(p.x, p.y - ${Z0.toFixed(1)}) / ${STEP.toFixed(1)}, i = floor(q), f = q - i; ivec2 k = ivec2(i); return mix(mix(hT(k), hT(k + ivec2(1, 0)), f.x), mix(hT(k + ivec2(0, 1)), hT(k + ivec2(1, 1)), f.x), f.y); }
`;
const LOOK_UV = `vec2 lookUv(vec2 p){ return vec2(p.x / ${C.toFixed(1)} + ${(0.5 / NU).toFixed(7)}, (p.y - ${Z0.toFixed(1)}) / ${(Z1 - Z0).toFixed(1)} + ${(0.5 / NZ).toFixed(7)}); }`;

const VERT = /* glsl */ `
  float gs = position.y; vec2 gc = floor(uAt / (2. * gs) + .5) * 2. * gs, gp = gc + position.xz * gs;
  float ge = gs * (gs > 7. ? 1e6 : gs > 4. ? ${LEVELS[1].n.toFixed(1)} : ${LEVELS[0].n.toFixed(1)}), gd = max(abs(gp.x - uAt.x), abs(gp.y - uAt.y)), gm = clamp((gd / ge - .74) / .2, 0., 1.);
  gp -= fract(position.xz * .5) * 2. * gs * gm;
  if (gs > 7.) { float t = position.z, f = max(abs(t) - 62., 0.); gp.y += sign(t) * f * f * 4.6; } // (the last rows reach out to both ends)
  gp.y = clamp(gp.y, ${(Z0 + 6).toFixed(1)}, ${(Z1 - 6).toFixed(1)});
  if (gs > 7. && abs(position.x) > ${(LEVELS[2].n - 0.5).toFixed(1)}) gp.x += sin(gp.y * .031) * 16. + sin(gp.y * .083 + 2.) * 9. + sin(gp.y * .21) * 5.; // (its two edges, till they meet: torn)
  float gh = hAt(gp); vec4 gl = textureLod(uLook, lookUv(gp), 1.);
  gh += gl.b * 7.4 * smoothstep(${WOOD_IN.toFixed(1)}, ${WOOD_OUT.toFixed(1)}, distance(gp, uAt));
  vWP = vec3(gp.x, gh, gp.y); transformed = vWP;`;

const LAND = /* glsl */ `
vec3 gN;
{
  vec2 p = vWP.xz; float dist = length(vViewPosition), flatD = distance(p, uAt);
  vec4 lk = texture2D(uLook, lookUv(p)); vec2 s0 = (lk.rg * 255. - 127.5) / 127.; vec3 N = normalize(vec3(s0.x, sqrt(max(.05, 1. - dot(s0, s0))), s0.y)); // (which way it leans)
  float wood = lk.b, pale = lk.a, near = 1. - smoothstep(9., 34., dist), mid = 1. - smoothstep(40., 150., dist);
  float n1 = gN2(p * .031), n2 = gN2(p * .11 + 3.), n3 = gN2(p * .43 - 5.), n4 = gN2(p * 1.7);
  // the leaves: two looks at the same picture, of two sizes and turned, so it never shows that it comes again
  vec2 ua = p / 2.4, ub = mat2(.8, .6, -.6, .8) * p / 5.3 + .37;
  vec3 la = texture2D(uLitter, ua).rgb, lb = texture2D(uLitter, ub).rgb, lf = vec3(.41, .235, .13);
  vec3 lit = mix(la, lb, .3 + .25 * n2);
  vec3 c = mix(lit, lf * (.75 + .5 * n3), smoothstep(30., 120., dist) * .7);
  // in the wood: damp, dark, redder; on the ridge: bleached by the sun, straw and dust between the leaves
  vec3 floorC = c * mix(vec3(.78, .6, .55), vec3(.95, .72, .5), n2);
  float g = dot(c, vec3(.33)); vec3 paleC = mix(c, vec3(g * .5 + .12) * vec3(1.5, 1.02, .66), .55) * 1.04 + vec3(.03, .018, .008); paleC *= .78 + .5 * smoothstep(.2, .8, n1 * .6 + n2 * .4);
  // (the wind has combed it: long faint streaks along the ridge)
  vec2 al = vec2(${Math.cos(Math.atan2(384, 1536)).toFixed(4)}, ${Math.sin(Math.atan2(384, 1536)).toFixed(4)}); float sa = dot(p, al), sb = dot(p, vec2(-al.y, al.x));
  float str = gN2(vec2(sa * .035, sb * .9)) * .55 + gN2(vec2(sa * .11, sb * 2.7) + 9.) * .45;
  paleC *= .8 + .4 * mix(.5, str, mid * .8 + .2) ; paleC = mix(paleC, floorC * 1.15, smoothstep(.62, .82, n2 * .6 + n3 * .4) * .5);
  float pk = smoothstep(.25, .75, pale + (n3 - .5) * .5); c = mix(floorC, paleC, pk);
  // along the road (land.js roadZ): home's avenue. Straw-coloured ground, dark where the straw stands on it, and the path's packed earth
float av = 0.;
  { float ru = p.x / ${STEP.toFixed(1)}, ri = floor(ru), rz = mix(texelFetch(uRoad, ivec2(int(ri) & ${NU - 1}, 0), 0).r, texelFetch(uRoad, ivec2(int(ri + 1.) & ${NU - 1}, 0), 0).r, ru - ri), rd = abs(p.y - rz);
    if (rd < 70.) {
      float w = 1. - smoothstep(190., 330., abs(p.x - floor(p.x / ${C.toFixed(1)} + .5) * ${C.toFixed(1)})); av = smoothstep(34. + 32. * w, 16. + 30. * w, rd + (n2 - .5) * 5.);
      vec3 sb = mix(vec3(.62, .43, .21), vec3(.56, .33, .16), clamp(n1 * 1.3 - .15, 0., 1.)) * (.86 + .28 * n2), sc = sb * mix(mix(vec3(.47, .42, .35), vec3(.72, .7, .66), smoothstep(12., 40., dist)), vec3(.62), 1. - smoothstep(6., 3., rd)) * (.86 + .28 * n4);
      vec3 pc = vec3(.4, .265, .16) * (.76 + .24 * n4 + .2 * n3); sc = mix(sc, pc, smoothstep(3.7, 1.9, rd + (n3 - .5) * .9));
      // (past where the leaves lie one by one, verge.js: their colour)
      sc = mix(sc, mix(vec3(.4, .15, .065), vec3(.56, .27, .1), n4) * (.7 + .5 * n3), smoothstep(5.2, 3.4, rd + (n3 - .5) * 2.) * smoothstep(24., 36., flatD) * .8); c = mix(c, sc, av);
    } }
  // round the water: wet, dark, then under it stones and silt
  float wet = smoothstep(1.5, .15, vWP.y); c *= 1. - .5 * wet; if (vWP.y < .1) c = mix(c, vec3(.16, .17, .14) * (.7 + .6 * n4), smoothstep(.1, -.8, vWP.y));
  vec2 dn = (texture2D(uLitterN, ua).rg - .5) * near * 1.5 * (1. - wet * .6) * (1. - av * .8) + (vec2(n4, gN2(p * 1.7 + 31.)) - .5) * .5 * mid;
  vec3 gn = normalize(vec3(N.x + dn.x, N.y, N.z + dn.y));
  // the wood from far off: the crowns as they stand there, seen from above
  float far = smoothstep(${WOOD_IN.toFixed(1)}, ${WOOD_OUT.toFixed(1)}, flatD);
  if (far > .003 && wood > .02) {
    vec4 k = texture2D(uCrowns, p / ${TILE.toFixed(1)}); float open = smoothstep(.1, .34, k.b), th = smoothstep(.12, .5, wood + (k.b - .5) * .4);
    vec2 cn = (k.rg * 2. - 1.) / max(open, .3); vec3 w = crownTone(k.a, gN2(p * .013 + 7.), n1) * (.3 + .8 * k.b) * mix(.45, 1., open);
    c = mix(c, w, th * far); gn = normalize(mix(gn, normalize(vec3(N.x + cn.x * .95, N.y, N.z + cn.y * .95)), th * far));
  }
  c *= mix(1., .62, wood * (1. - far) * (1. - av)); // (under the trees)
  gN = gn; diffuseColor.rgb = c;
}`;
/** the colours of the wood: t a tree's own (0..1), a and b where it stands */
export const CROWN_TONE = /* glsl */ `
vec3 crownTone(float t, float a, float b){
  vec3 rust = vec3(.47, .17, .085), wine = vec3(.33, .1, .075), fire = vec3(.66, .27, .1), gold = vec3(.66, .43, .17), dun = vec3(.4, .27, .15);
  float q = fract(t * 7.31 + a * .9); vec3 c = mix(rust, wine, smoothstep(.45, .8, b + (t - .5) * .5));
  c = mix(c, fire, smoothstep(.45, .7, q) * .8); c = mix(c, gold, smoothstep(.74, .9, q) * (.35 + .65 * smoothstep(.35, .65, a))); c = mix(c, dun, smoothstep(.12, .02, fract(t * 13.7)) * .8);
  return c * (.82 + .36 * fract(t * 23.3));
}
`;

function groundMaterial() {
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, GU, BEND);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform sampler2D uLook; varying vec3 vWP;\n${LOOK_UV}${HEIGHTS}${BEND_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', 'vec3 transformed;\n' + VERT)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(rollP(transformed), 1.); gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#if defined( USE_SHADOWMAP )\n worldPosition.xyz = rollP(vWP);\n#endif')
      .replace('#include <shadowmap_vertex>', 'transformedNormal = mat3(viewMatrix) * vec3(0., 1., 0.);\n#include <shadowmap_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform vec2 uAt; uniform sampler2D uLook, uLitter, uLitterN, uCrowns, uRoad;\n${LOOK_UV}${NOISE}${CROWN_TONE}\nuniform vec4 uBend; vec3 rollN(vec3 n, float x){ float a = (x - uBend.x) * uBend.y, c = cos(a), s = sin(a); return vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + LAND)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * rollN(gN, vWP.x));');
  };
  mat.customProgramCacheKey = () => 'roll:ground';
  return mat;
}

/* ---------- the sheets of corners ---------- */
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

/* ---------- the lakes ---------- */
const LAKE_V = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
${HEIGHTS}${BEND_GLSL}
attribute float aMid; varying vec3 vWP, vP3; varying float vDeep;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.); wp.x += floor((uBend.x - aMid) / ${C.toFixed(1)} + .5) * ${C.toFixed(1)}; vWP = wp.xyz; vDeep = -hAt(wp.xz); vP3 = rollP(wp.xyz);
  vec4 mvPosition = viewMatrix * vec4(vP3, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const LAKE_F = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vWP, vP3; varying float vDeep; uniform float uT; uniform vec3 uSunW, uSunC, uSkyC; uniform vec4 uBend; ${NOISE}
uniform sampler2D uH;
vec2 sk(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).gb * 2. - 1.; }
vec3 rollN(vec3 n, float x){ float a = (x - uBend.x) * uBend.y, c = cos(a), s = sin(a); return vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z); }
void main(){
  if (vDeep < -1.) discard; // (only where there is a hollow for it: past the land's own edge, still open, there is nothing to lie on)
  vec2 p = vWP.xz; float eye = distance(cameraPosition, vP3), d = max(vDeep, 0.);
  vec2 g = sk(p * .16 + uT * vec2(.05, .03)) * .6 + sk(p.yx * .47 - uT * vec2(.11, .08)) * .5 + sk(p * 1.6 + uT * vec2(.3, -.22)) * .35 / (1. + eye * .02) + sk(p.yx * 4.1 - uT * .5) * .22 / (1. + eye * .06);
  float calm = .35 + .65 * smoothstep(.35, .65, gN2(p * .018 + uT * .01)); // (patches the wind does not reach)
  vec3 n = rollN(normalize(vec3(g.x * .05 * calm, 1., g.y * .05 * calm)), vWP.x), v = normalize(cameraPosition - vP3);
  float nv = clamp(abs(dot(n, v)), 0., 1.), fr = .03 + .97 * pow(1. - nv, 5.);
  vec3 r = reflect(-v, n);
  // what it mirrors: the land that goes on up and over, dim and russet, and between it the blue air of the place
  float up = clamp(dot(r, rollN(vec3(0., 1., 0.), vWP.x)), 0., 1.); vec3 sky = mix(vec3(.17, .19, .22), uSkyC * vec3(.62, .78, 1.), smoothstep(.02, .5, up)); 
  vec3 deep = mix(vec3(.12, .17, .17), vec3(.03, .1, .17), smoothstep(.2, 5., d));
  vec3 c = mix(deep, sky, clamp(fr * .9 + .22, 0., .92));
  float sp = pow(max(dot(reflect(-v, rollN(normalize(vec3(g.x * .16, 1., g.y * .16)), vWP.x)), uSunW), 0.), 180.); c += uSunC * sp * .9;
  float edge = smoothstep(.0, .7, d); gl_FragColor = vec4(c, mix(.35, .97, edge));
  #include <fog_fragment>
}`;

export function createGround(scene) {
  const mat = groundMaterial(), group = new THREE.Group(); group.name = 'roll-ground';
  const tex = (data, format, type, filter) => { const t = new THREE.DataTexture(data, NU, NZ, format, type); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = filter ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter; t.magFilter = filter ? THREE.LinearFilter : THREE.NearestFilter; t.generateMipmaps = !!filter; if (filter) t.anisotropy = 4; return t; };
  GU.uH.value = tex(SHEET.h, THREE.RedFormat, THREE.FloatType, false); GU.uLook.value = tex(SHEET.look, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  GU.uRoad.value = new THREE.DataTexture(roadLine(), NU, 1, THREE.RedFormat, THREE.FloatType); GU.uRoad.value.needsUpdate = true;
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
  // the water
  const lp = [], li = [], lm = []; for (const l of LAKES) { const w = Math.max(l.a, l.b) + 34, n = Math.ceil(w / 11), b = lp.length / 3; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { lp.push(l.u + (i / n) * w, 0, l.z + (j / n) * w); lm.push(l.u); } for (let j = 0; j < 2 * n; j++) for (let i = 0; i < 2 * n; i++) { const a = b + j * (2 * n + 1) + i, c = a + 2 * n + 1; li.push(a, c, a + 1, a + 1, c, c + 1); } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('aMid', new THREE.Float32BufferAttribute(lm, 1)); lg.setIndex(li);
  const waterMat = new THREE.ShaderMaterial({ vertexShader: LAKE_V, fragmentShader: LAKE_F, transparent: true, depthWrite: true, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...GU, ...BEND } });
  const water = new THREE.Mesh(lg, waterMat); water.frustumCulled = false; water.matrixAutoUpdate = false; water.name = 'roll-water'; group.add(water);
  scene.add(group);
  let on = false;
  return {
    group, mat, waterMat,
    /** the heights are all worked out: over to the graphics chip */
    show() { if (on) return; on = true; GU.uH.value.needsUpdate = true; GU.uLook.value.needsUpdate = true; },
    update(x, z, t) {
      GU.uAt.value.set(x, z); GU.uT.value = t;
      for (const r of rims) { const c = (v, s) => Math.floor(v / (2 * s) + 0.5) * 2 * s, a = Math.round((c(x, r.s / 2) - c(x, r.s)) / r.s), b = Math.round((c(z, r.s / 2) - c(z, r.s)) / r.s), [s, n] = r.at[(b + 1) * 3 + a + 1]; r.mesh.geometry.setDrawRange(s, n); }
    },
  };
}
