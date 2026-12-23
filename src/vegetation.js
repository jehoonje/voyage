// Vegetation library: models, materials with wind and per-biome spawn rules.
import * as THREE from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { addFade } from './forestry.js';
import { buildModels } from './treeModels.js';
import { natureTextures } from './textures.js';
import { vegPatch } from './vegPatch.js';

const G = buildModels();

/**
 * Whole tree bends with the wind (more toward the top, trunk and crown together);
 * foliage also flutters, and lit edges get a soft rim of light.
 */
export function vegShader(mat, { flutter = false, rim = false, hang = false, snow = 0, stone = false, bark = 0 } = {}) {
  // snow: 1 = always snow-covered; 0 = only while fresh snow is falling (ATMOS.snow)
  const snowK = { value: snow };
  mat.onBeforeCompile = (sh) => vegPatch(sh, { flutter, rim, hang, stone, bark }, snowK);
  addFade(mat);
  // three.js keeps one shader program per material kind, told apart by this key: without it the cactus (rim) and
  // the rocks (stone) would share whichever compiled first
  mat.customProgramCacheKey = () => `veg|${flutter ? 1 : 0}${rim ? 1 : 0}${hang ? 1 : 0}${stone ? 1 : 0}${bark ? 1 : 0}`;
  return mat;
}

const T = natureTextures();
const Lm = (c, extra) => new THREE.MeshLambertMaterial({ color: c, vertexColors: true, ...extra });

const LEAF_LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	float back = saturate( - dot( geometryNormal, directLight.direction ) ), ahead = saturate( - dot( geometryViewDir, directLight.direction ) );
	reflectedLight.directDiffuse += ( back * .26 + ahead * ahead * ahead * .3 ) * directLight.color * BRDF_Lambert( material.diffuseColor * vec3( 1.15, 1.12, .55 ) );`);

/** cut-out foliage: alpha-tested texture, both sides, with a matching shadow caster */
export function foliage(map, opts = {}) {
  // alpha-to-coverage keeps distant (mipmapped) leaves solid instead of fading away
  const mat = vegShader(Lm(0xffffff, { map, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide }), { flutter: true, rim: true, ...opts });
  mat.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.3, side: THREE.DoubleSide });
  // The leaf textures are black wherever they're transparent, so smaller mip levels blend that black into
  // the leaves: thin fronds seen from afar or from above turned into dark blots. Dividing by the averaged
  // alpha takes the black back out (the transparent texels are zero, so it's an alpha-weighted average).
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  sampledDiffuseColor.rgb = min( sampledDiffuseColor.rgb / max( sampledDiffuseColor.a, .08 ), 1. );
  diffuseColor *= sampledDiffuseColor;
#endif`)
      // a leaf is thin: light falling on its far side comes through, yellower than what it throws back, most of all
      // looking toward the sun (the light here already has the shadow taken off it)
      .replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHT);
  };
  return mat;
}

const M = {
  // bark: its own furrows dent it (the picture as a bump map), with moss, a damp foot and rain (barkDetail.js)
  bark: vegShader(Lm(0xffffff, { map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { bark: 1 }),
  birchBark: vegShader(Lm(0xffffff, { map: T.barkBirch, bumpMap: T.barkBirch, bumpScale: 1.5 }), { bark: 0.35 }),
  palmBark: vegShader(Lm(0xffffff, { map: T.barkPalm, bumpMap: T.barkPalm, bumpScale: 2.5 }), { bark: 0.2 }),
  broad: foliage(T.broad),
  birch: foliage(T.birch),
  jungle: foliage(T.jungle),
  bush: foliage(T.bush),
  pine: foliage(T.pine),
  palm: foliage(T.palm),
  willow: foliage(T.willow, { hang: true }),
  fern: foliage(T.fern),
  bigleaf: foliage(T.bigleaf),
  snowPine: foliage(T.pine, { snow: 1 }),
  snowBark: vegShader(Lm(0xffffff, { map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { snow: 1, bark: 1 }),
  cact: vegShader(Lm(0x4f8a4a), { rim: true }),
  rock: vegShader(Lm(0x948f88), { stone: true }),
  snowRock: vegShader(Lm(0xb4b2ba), { snow: 1, stone: true }),
  stone: vegShader(Lm(0xffffff), { stone: true }), // colours painted into the model
  bone: vegShader(Lm(0xffffff)), // (bleached bone: no lichen, no rock grain)
};

/** the oaks' own bark and leaves, for models made to stand among them (glb.js: materials named bark_vc / leaf_vc) */
export const TREE_MAT = { bark: M.bark, leaf: M.broad };

/** per-instance colour variation; leaf colour itself comes from the textures */
export const TINT = {
  pine: [0.95, 1, 0.95], broad: [1, 1, 0.95], jungle: [0.95, 1, 0.95],
  bush: [1, 1, 0.95], palm: [1, 1, 0.95], birch: [1.02, 1, 0.92], willow: [1, 1, 0.92],
  dry: [1.2, 0.86, 0.5], fern: [0.95, 1.05, 0.9], bigleaf: [1, 1.05, 0.95],
};

/** ground cover: low plants whose shadows are not worth the alpha-cutout pass (chunks.js leaves them out of it) */
export const LOW_GROWTH = new Set(['bush', 'fern', 'bigleaf', 'dryshrub']);
/** the tall wood: throws shadows only from chunks close to you (chunks.js NEAR) */
export const TALL = new Set(['pine', 'snowpine', 'broad', 'jungle', 'palm', 'birch', 'willow']);

/** each type: list of [geometry, material, tintKey?] parts sharing one transform */
export const TYPES = {
  pine: [[G.pineTrunk, M.bark], [G.pineLeaves, M.pine, 'pine']],
  birch: [[G.birchTrunk, M.birchBark], [G.birchCrown, M.birch, 'birch']],
  willow: [[G.willowTrunk, M.bark], [G.willowDome, M.willow, 'willow'], [G.willowCurtain, M.willow, 'willow']],
  broad: [[G.broadTrunk, M.bark], [G.broadCrown, M.broad, 'broad']],
  jungle: [[G.jungTrunk, M.bark], [G.jungCrown, M.jungle, 'jungle'], [G.jungVines, M.willow, 'jungle']],
  palm: [[G.palmTrunk, M.palmBark], [G.palmFronds, M.palm, 'palm']],
  cactus: [[G.cactus, M.cact]],
  rock: [[G.rock, M.rock]],
  bush: [[G.bush, M.bush, 'bush']],
  fern: [[G.fern, M.fern, 'fern']],
  bigleaf: [[G.bigleaf, M.bigleaf, 'bigleaf']],
  dryshrub: [[G.bush, M.bush, 'dry']],
  snowpine: [[G.pineTrunk, M.snowBark], [G.pineLeaves, M.snowPine, 'pine']],
  snowrock: [[G.boulder, M.snowRock]],
  seastack: [[G.seastack, M.stone]],
  crag: [[G.seastack, M.stone]],
  redrock: [[G.redrock, M.stone]],
  hoodoo: [[G.hoodoo, M.stone]],
  bones: [[G.bones, M.bone]],
  stonehead: [[G.stonehead, M.stone]],
};

/* A lighter tree for chunks further off (chunks.js lod): the trunk (with its boughs and roots) simplified to some 40% of
   its triangles, the crown keeping about half its leaf cards, each grown by 1.4 so the crown stays as full against the
   sky. Same attributes and parts as TYPES[t], so a chunk only swaps which geometry its instanced meshes draw. Made the
   first time a far chunk asks for it, once per kind. */
const LITE = {};
const LITE_KEEP = 0.5, LITE_GROW = 1.4, LITE_TRUNK = 0.4;
function liteCards(g) {
  const n = g.attributes.position.count, cards = n / 6, keep = [];
  for (let k = 0; k < cards; k++) if (((k * 2654435761) >>> 0) / 4294967296 < LITE_KEEP) keep.push(k);
  if (keep.length < 2) return g;
  const out = new THREE.BufferGeometry(), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (const name in g.attributes) {
    const a = g.attributes[name], w = a.itemSize, arr = new Float32Array(keep.length * 6 * w);
    keep.forEach((k, j) => arr.set(a.array.subarray(k * 6 * w, (k + 1) * 6 * w), j * 6 * w));
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  const P = out.attributes.position;
  for (let j = 0; j < keep.length; j++) {
    c.set(0, 0, 0);
    for (let i = 0; i < 6; i++) c.add(v.fromBufferAttribute(P, j * 6 + i));
    c.multiplyScalar(1 / 6);
    for (let i = 0; i < 6; i++) { v.fromBufferAttribute(P, j * 6 + i).sub(c).multiplyScalar(LITE_GROW).add(c); P.setXYZ(j * 6 + i, v.x, v.y, v.z); }
  }
  out.computeBoundingSphere();
  return out;
}
function liteTrunk(g) {
  // the simplifier welds the vertices first (a bark mesh repeats them along its seams), so how many to take away is
  // found by trying: the fewest removals that bring it down to LITE_TRUNK of its triangles
  const tri = (q) => (q.index ? q.index.count : q.attributes.position.count) / 3, want = tri(g) * LITE_TRUNK;
  try {
    const n = g.attributes.position.count, mod = new SimplifyModifier();
    let best = null;
    for (const f of [0.15, 0.25, 0.35, 0.45, 0.55, 0.65]) {
      const out = mod.modify(g, Math.floor(n * f));
      if (!out || !out.attributes.position || out.attributes.position.count < 8) break;
      best = out;
      if (tri(out) <= want) break;
    }
    if (!best) return g;
    for (const name in g.attributes) if (!best.attributes[name]) return g; // (lost an attribute the shaders read: keep the whole one)
    best.computeBoundingSphere();
    return best;
  } catch { return g; }
}
/** the lighter parts of a tall tree, in TYPES[t]'s order (null: this kind has none) */
export function liteParts(t) {
  if (!TALL.has(t) || !TYPES[t]) return null;
  if (!LITE[t]) LITE[t] = TYPES[t].map(([g, mat]) => (mat.alphaTest && !g.index && g.attributes.position.count % 6 === 0 && g.attributes.position.count > 60 ? liteCards(g) : g.index ? liteTrunk(g) : g));
  return LITE[t];
}

// made ahead, one kind at a time while the game is still loading (each takes a few tens of ms: not a frame mid-walk)
if (typeof window !== 'undefined' && typeof setTimeout !== 'undefined') [...TALL].forEach((t, i) => setTimeout(() => liteParts(t), 1500 + i * 250));

/* The hunting grounds' woods are thinned (chunks.js): the jungle, a wall of giants elsewhere, keeps 2 of its 5 tall trees
   there, a forest 3 of 4, so there is room to see and to shoot between them; the undergrowth and the rest stay. */
export const HUNT_THIN = { jungle: 0.6, forest: 0.25 };

/** pick a vegetation type for a biome given a random r in [0,1) */
/**
 * stand (-1..1, slowly varying): forests grow in stands of one kind — fir woods, broadleaf
 * woods, birch groves — with only a little of anything else mixed in. Jungles stay a tangle.
 */
/** dry: the desert's weight in the climate (world.js weights): high ground in desert country wears no snow */
export function pickVegetation(b, r, h, stand = 0, dry = 0) {
  // willows like the low ground by rivers and lakes
  if ((b === 'meadow' || b === 'forest' || b === 'jungle') && h < 5 && r < 0.05) return 'willow';
  switch (b) {
    case 'forest':
      if (stand < -0.18) return r < 0.3 ? 'pine' : r < 0.315 ? 'broad' : r < 0.33 ? 'rock' : r < 0.43 ? 'fern' : null; // fir wood (wide cones: fewer trunks)
      if (stand > 0.28) return r < 0.34 ? 'birch' : r < 0.37 ? 'pine' : r < 0.45 ? 'bush' : r < 0.5 ? 'fern' : null; // birch grove
      return r < 0.34 ? 'broad' : r < 0.37 ? 'birch' : r < 0.39 ? 'rock' : r < 0.47 ? 'bush' : r < 0.53 ? 'fern' : null; // broadleaf wood
    case 'jungle': return r < 0.5 ? 'jungle' : r < 0.57 ? 'broad' : r < 0.67 ? 'bigleaf' : r < 0.78 ? 'fern' : r < 0.84 ? 'bush' : r < 0.86 ? 'rock' : null;
    case 'meadow': return r < 0.03 ? 'broad' : r < 0.055 ? 'birch' : r < 0.07 ? 'rock' : r < 0.16 ? 'bush' : null;
    case 'desert': return r < 0.03 ? 'cactus' : r < 0.055 ? 'redrock' : r < 0.11 ? 'dryshrub' : r < 0.113 ? 'bones' : null;
    case 'beach': return h > 0.8 && r < 0.07 ? 'palm' : null;
    case 'mountain': return h > 48 ? (dry > 0.5 ? (r < 0.05 ? 'redrock' : r < 0.1 ? 'dryshrub' : null) : r < 0.1 ? 'snowpine' : r < 0.16 ? 'snowrock' : null)
      : r < 0.13 ? 'pine' : r < 0.21 ? 'rock' : r < 0.24 ? 'fern' : null;
    case 'snow': return r < 0.06 ? 'snowpine' : r < 0.1 ? 'snowrock' : null;
  }
  return null;
}
