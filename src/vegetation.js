// Vegetation library: models, materials with wind and per-biome spawn rules.
import * as THREE from 'three';
import { liteCards, liteTrunk, liteFronds, liteTufts } from './lite.js';
import { addFade } from './forestry.js';
import { TINT, TALL } from './vegPick.js';
export * from './vegPick.js';
import { buildModels, FROND_TAG, CURTAIN_TAG } from './treeModels.js';
import { natureTextures } from './textures.js';
import { vegPatch } from './vegPatch.js';
import { ATMOS } from './atmos.js';
import { charTree } from './charTree.js';
import { FIR_MELT } from './reach.js';

const G = buildModels();

/**
 * Whole tree bends with the wind (more toward the top, trunk and crown together);
 * foliage also flutters, and lit edges get a soft rim of light.
 */
export function vegShader(mat, { flutter = false, rim = false, hang = false, snow = 0, stone = false, bark = 0, ribs = 0 } = {}) {
  // snow: 1 = always snow-covered; 0 = only while fresh snow is falling (ATMOS.snow)
  const snowK = { value: snow };
  mat.onBeforeCompile = (sh) => vegPatch(sh, { flutter, rim, hang, stone, bark, ribs }, snowK);
  addFade(mat);
  // three.js keeps one shader program per material kind, told apart by this key: without it the cactus (rim) and
  // the rocks (stone) would share whichever compiled first
  mat.customProgramCacheKey = () => `veg|${flutter ? 1 : 0}${rim ? 1 : 0}${hang ? 1 : 0}${stone ? 1 : 0}${bark ? 1 : 0}|${ribs}`;
  return mat;
}

const T = natureTextures();
const Lm = (c, extra) => new THREE.MeshLambertMaterial({ color: c, vertexColors: true, ...extra });

export const LEAF_LIGHT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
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
#endif
  // a leaf card seen edge on is a hard thin line, which a real leaf never shows: it fades out as it turns edge on
  // (its own face from the screen's slopes, so the bent normals the light uses don't count), the crown a little
  // sparser and no longer scratched with lines
  { vec3 fN = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
    diffuseColor.a *= smoothstep( .1, .28, abs( dot( fN, normalize( vViewPosition ) ) ) ); }`)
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
  dateBark: vegShader(Lm(0xffffff, { map: T.barkDate, bumpMap: T.barkDate, bumpScale: 3 }), { bark: 0.2 }), // (the lattice of old leaf bases: textures.js)
  broad: foliage(T.broad),
  birch: foliage(T.birch),
  jungle: foliage(T.jungle),
  bush: foliage(T.bush),
  pine: foliage(T.pine),
  palm: foliage(T.palm),
  dateFrond: foliage(T.palm), // (the date palms' fronds: the same frond picture; held up stiff, so without the coconut palms' own droop below)
  cabbage: foliage(T.strap),
  pohutukawa: foliage(T.pohutukawa),
  willow: foliage(T.willow, { hang: true }),
  fern: foliage(T.fern),
  bigleaf: foliage(T.bigleaf),
  snowPine: foliage(T.pine, { snow: 1 }),
  snowBark: vegShader(Lm(0xffffff, { map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { snow: 1, bark: 1 }),
  cact: vegShader(Lm(0x4f8a4a), { rim: true, ribs: 14 }), // (its pleats drawn in the light: vegPatch.js)
  rock: vegShader(Lm(0x948f88), { stone: true }),
  snowRock: vegShader(Lm(0xb4b2ba), { snow: 1, stone: true }),
  stone: vegShader(Lm(0xffffff), { stone: true }), // colours painted into the model
  bone: vegShader(Lm(0xffffff)), // (bleached bone: no lichen, no rock grain)
};

/* Each palm its own: how many of its six coconuts it carries (none on about one in seven) and how big, and how wide
   and how low its fronds spread, from its own place in the world (hash of the instance's position: the same palm the
   same every visit). In the drawing only (the shadows keep the crown's mean shape, as they keep it still in the wind):
   no more drawn, a few sums a vertex. */
const PALM_HASH = /* glsl */ `
float palmHash(vec2 p, float k) { vec3 q = fract(vec3(p.xyx + k) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
/* the coconuts' own colour, not the trunk's grey-brown (they were painted with its bark): each palm's nuts green, a few
   palms' the orange-gold of the king coconut, a few the brown of dry husk, each nut a little its own; set on the vertex
   colour, so not a sum more for a single pixel */
const NUT_TINT = /* glsl */ `
#if defined( USE_COLOR )
    float kind = palmHash(ip, 17.), own = palmHash(ip, aNut.w * 5.1);
    vec3 tint = kind < .62 ? vec3(.72, 1.12, .5) : kind < .82 ? vec3(1.42, 1.2, .5) : vec3(.92, .74, .56); // green, king, dry
    vColor *= tint * mix(.86, 1.1, own);
#endif`;
/* and each date palm's dates their own ripeness: most the painted amber, some palms' golden yellow, some deep red */
const DATE_TINT = /* glsl */ `
#if defined( USE_COLOR )
    float kind = palmHash(ip, 23.);
    vColor *= kind < .55 ? vec3(1.) : kind < .78 ? vec3(.95, 1.6, 1.2) : vec3(.8, .55, 1.1);
#endif`;
const PALM_H = G.palmCrown.y; // (the coconut palm's trunk height, treeModels.js)
/* The water lilies' flowers open with the morning and close for the night, as real ones do: each petal drawn in toward
   its flower's middle and up, a closed white bud, when the sun is down (ATMOS.day). On the bones' material they share,
   only the corners the lilies mark as petals move (the bones and the rest have none). */
{
  const prev = M.bone.onBeforeCompile;
  M.bone.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uDay = ATMOS.day;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPetal; uniform float uDay;').replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aPetal > .5) {
    vec2 c = distance(transformed.xz, vec2(.3, .2)) < distance(transformed.xz, vec2(-.6, -.5)) ? vec2(.3, .2) : vec2(-.6, -.5);
    float shut = 1. - uDay;
    vec2 o = transformed.xz - c;
    transformed.xz = c + o * (1. - .72 * shut);
    transformed.y += length(o) * .55 * shut;
  }`);
  };
  const key = M.bone.customProgramCacheKey;
  M.bone.customProgramCacheKey = () => key() + '|petals';
}
/* A saguaro grows its first arm only when it is tall (some seventy years old), a second later and not always: the
   short ones a single stem, the middling one arm, most of the tall ones two. The arms folded away into the stem by the
   instance's own size (the stem as it was: what you bump into and the hook's grip the same), in the picture and in its
   shadow alike; no more drawn. */
const SAGUARO_ARMS = /* glsl */ `#include <begin_vertex>
#ifdef USE_INSTANCING
  if (aArm > .5) {
    float sz = length(instanceMatrix[1].xyz), keep = aArm < 1.5 ? step(1.05, sz) : step(1.45, sz) * step(.22, fract(sin(dot(instanceMatrix[3].xz, vec2(1.17, .83))) * 4375.85));
    if (keep < .5) transformed = aArm < 1.5 ? vec3(.15, 1.45, 0.) : vec3(-.15, 1.95, 0.);
  }
#endif`;
{
  const prev = M.cact.onBeforeCompile;
  M.cact.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArm;').replace('#include <begin_vertex>', SAGUARO_ARMS);
  };
  const key = M.cact.customProgramCacheKey;
  M.cact.customProgramCacheKey = () => key() + '|arms';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArm;').replace('#include <begin_vertex>', SAGUARO_ARMS); };
  depth.customProgramCacheKey = () => 'saguaro-depth';
  M.cact.userData.depth = depth;
}
/** a palm trunk's shape in its vertex shader: its own few nuts at their own size, and a leaning trunk bowed (tint: the
 *  nuts' colour, in the picture only) */
const palmShape = (tint) => `#include <begin_vertex>
#ifdef USE_INSTANCING
  if (aNut.w > 1.5) { // one of a coconut palm's nuts (treeModels.js): shown if within this palm's count, at its size
    vec2 ip = instanceMatrix[3].xz;
    float shown = floor(palmHash(ip, 3.) * 7.), size = mix(.7, 1.4, palmHash(ip, 7.));
    transformed = aNut.xyz + (transformed - aNut.xyz) * (aNut.w - 2. < shown ? size : 0.);${tint}
  }
  { // a leaning palm's trunk bowed, not a straight stick: it leaves the sand at twice its lean and rises to upright
    // under the crown, as a palm grows back toward the light. Its foot and its crown stay where they were (so the grapple's
    // grip and what you bump into too); a palm being felled straightens out as it tips (chopping, forestry.js)
    vec3 up = instanceMatrix[1].xyz;
    float s = clamp(transformed.y / ${PALM_H.toFixed(2)}, 0., 1.), tilt = length(up.xz) / length(up);
    vec2 bow = up.xz * (${PALM_H.toFixed(2)} * s * (1. - s) * smoothstep(.6, .3, tilt));
    transformed += inverse(mat3(instanceMatrix)) * vec3(bow.x, 0., bow.y);
  }
#endif`;
for (const mat of [M.palmBark, M.dateBark]) { // (the date palms' dates the same way: treeModels.js)
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aNut;${PALM_HASH}`)
      .replace('#include <begin_vertex>', palmShape(mat === M.palmBark ? NUT_TINT : DATE_TINT));
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => key() + (mat === M.palmBark ? '|nuts|tint' : '|nuts|dates'); // (the date palms' own: their dates keep their painted orange)
  // and its shadow the same shape: the bowed trunk's, with its own nuts (it was the straight trunk with all six)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aNut;${PALM_HASH}`)
      .replace('#include <begin_vertex>', palmShape(''));
  };
  depth.customProgramCacheKey = () => 'palm-depth';
  mat.userData.depth = depth;
}
{
  const C = G.palmCrown, prev = M.palm.onBeforeCompile;
  M.palm.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${PALM_HASH}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  { // a coconut palm's fronds: spread a little wider or tighter, and drooping more or less toward their tips
    vec2 ip = instanceMatrix[3].xz, o = transformed.xz - vec2(${C.x.toFixed(3)}, 0.);
    float spread = mix(.86, 1.16, palmHash(ip, 11.)), droop = mix(-.35, 1., palmHash(ip, 13.)), d = length(o);
    transformed.xz = vec2(${C.x.toFixed(3)}, 0.) + o * spread;
    transformed.y -= droop * .085 * d * d;
#ifdef USE_COLOR
    // and an old frond here and there (three in ten of the old ones, so one or two a palm) dead: straw-brown, hanging
    // down against the trunk until it falls, as on a real coconut palm (told apart by the trace on its blue, treeModels.js)
    float tag = color.r - color.b;
    if (tag > ${(FROND_TAG / 2).toFixed(5)} && palmHash(ip, floor(tag / ${FROND_TAG.toFixed(4)} + .5) * 1.7 + 19.) < .3) {
      // (swung down about the crown in its own upright plane, shrivelled a little: hanging near straight down, a hand
      // off the trunk)
      vec2 h = transformed.xz - vec2(${C.x.toFixed(3)}, 0.);
      float r = length(h) * .75, yy = (transformed.y - ${C.y.toFixed(3)}) * .75, r2 = max(r * .41 + yy * .91, .2); // (shrivelled to three quarters)
      transformed = vec3(vec2(${C.x.toFixed(3)}, 0.) + normalize(h + 1e-4) * r2, ${C.y.toFixed(3)} - r * .91 + yy * .41).xzy;
      vColor *= vec3(2., 1.05, 1.4);
    }
#endif
  }
#endif`);
  };
  const key = M.palm.customProgramCacheKey;
  M.palm.customProgramCacheKey = () => key() + '|fronds';
}

{ // each weeping willow lets its curtain hang its own length: some sweeping nearly to the ground, some short (only the
  // strands' lower corners move, told by the trace on their blue: treeModels.js; the jungle's vines, drawn the same, stay)
  const prev = M.willow.onBeforeCompile;
  M.willow.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${PALM_HASH}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#if defined( USE_INSTANCING ) && defined( USE_COLOR )
  if (color.r - color.b > ${(CURTAIN_TAG / 2).toFixed(5)}) transformed.y = max(4.4 - (4.4 - transformed.y) * mix(.8, 1.25, palmHash(instanceMatrix[3].xz, 31.)), .15);
#endif`);
  };
  const key = M.willow.customProgramCacheKey;
  M.willow.customProgramCacheKey = () => key() + '|curtain';
}
{ // the date palms' fronds the same way, a little (their trunks stand straight: the crown round x = 0)
  const prev = M.dateFrond.onBeforeCompile;
  M.dateFrond.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${PALM_HASH}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  { vec2 ip = instanceMatrix[3].xz;
    float spread = mix(.88, 1.12, palmHash(ip, 17.)), droop = mix(-.2, .5, palmHash(ip, 19.)), d = length(transformed.xz);
    transformed.xz *= spread;
    transformed.y -= droop * .07 * d * d;
  }
#endif`);
  };
  const key = M.dateFrond.customProgramCacheKey;
  M.dateFrond.customProgramCacheKey = () => key() + '|stiff';
}
// the burning ring (volcano.js): charcoal, and black rock no lichen grows on
M.char = vegShader(Lm(0xffffff, { map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 4 }));
M.basalt = vegShader(Lm(0x39312f), { stone: true });
{ const was = M.basalt.onBeforeCompile; M.basalt.onBeforeCompile = (sh, r) => { was(sh, r); sh.uniforms.uLichen = { value: 0 }; }; }

/** the great meadows' firs: from FIR_MELT on each fades out before its own picture, that stands in the same place (leaFirs.js); past it nothing of it is drawn */
function melting(mat, key) {
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    was(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMelt;').replace('#include <project_vertex>', `vMelt = 1.;
#ifdef USE_INSTANCING
{ float d = distance(cameraPosition, instanceMatrix[3].xyz); vMelt = 1. - smoothstep(${FIR_MELT[1].toFixed(2)}, ${FIR_MELT[2].toFixed(2)}, d); if (vMelt < .004) transformed = vec3(0., -4000., 0.); }
#endif
#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMelt;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vMelt < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vMelt) discard;');
  };
  const id = mat.customProgramCacheKey; mat.customProgramCacheKey = () => id() + '|' + key; return mat;
}
M.spireBark = melting(vegShader(Lm(0xffffff, { map: T.barkBrown, bumpMap: T.barkBrown, bumpScale: 3 }), { bark: 1 }), 'melt');
M.spire = melting(foliage(T.pine), 'melt-leaf'); M.spire.userData.depth = M.pine.userData.depth;

/** the oaks' own bark and leaves, for models made to stand among them (glb.js: materials named bark_vc / leaf_vc) */
export const TREE_MAT = { bark: M.bark, leaf: M.broad };
/** the great meadows' lone tree (leaTree.js): [trunk, bark], [crown, leaves]; the leaves its own, for the light it can be made to give */
export const LONE = [[G.loneTrunk, M.bark], [G.loneCrown, foliage(T.broad)]];
export const STONE_MAT = M.stone; // (painted stone: the desert's arches use it too, archView.js)

/** a cactus's skin, its own picture and relief (plantModels.js) */
export function cactusSkin(own) { // (its flowers' petals are one sheet: seen from both sides)
  const mat = vegShader(Lm(0xffffff, { ...own, side: THREE.DoubleSide }), { rim: true }), prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  // a white petal lets the light through: from below, as one mostly sees them, they were black against the sky. The
  // petals are the pale corners on the picture's plain white strip (its lowest eighth)
  mat.onBeforeCompile = (sh, r) => { prev(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef USE_MAP
  if ( vMapUv.y > .88 && vColor.b > .55 ) totalEmissiveRadiance += diffuseColor.rgb * .42;
#endif`); };
  mat.customProgramCacheKey = () => key() + '|petal';
  mat.color.setScalar(1.2); // (as light as its own picture under the desert's sun)
  return mat;
}
/** a trunk in its own bark, picture and relief (plantModels.js) */
export const ownBark = (own) => vegShader(Lm(0xffffff, own));

/** ground cover: low plants whose shadows are not worth the alpha-cutout pass (chunks.js leaves them out of it) */
export const LOW_GROWTH = new Set(['bush', 'flax', 'fern', 'bigleaf', 'dryshrub', 'mushrooms', 'agarics', 'lilies']);
/** each type: list of [geometry, material, tintKey?] parts sharing one transform */
export const TYPES = {
  pine: [[G.pineTrunk, M.bark], [G.pineLeaves, M.pine, 'pine']],
  spire: [[G.spireTrunk, M.spireBark], [G.spireLeaves, M.spire, 'spire']], // the great meadows' firs (greatMeadows.js)
  birch: [[G.birchTrunk, M.birchBark], [G.birchCrown, M.birch, 'birch']],
  willow: [[G.willowTrunk, M.bark], [G.willowDome, M.willow, 'willow'], [G.willowCurtain, M.willow, 'willow']],
  broad: [[G.broadTrunk, M.bark], [G.broadCrown, M.broad, 'broad']],
  jungle: [[G.jungTrunk, M.bark], [G.jungCrown, M.jungle, 'jungle'], [G.jungVines, M.willow, 'jungle']],
  palm: [[G.palmTrunk, M.palmBark], [G.palmFronds, M.palm, 'palm']],
  cabbage: [[G.cabbageTrunk, M.bark], [G.cabbageTufts, M.cabbage, 'palm']], // the cabbage tree, tī kōuka
  flax: [[G.flax, M.cabbage, 'palm']], // harakeke, the coasts' flax, where a bush would grow there (chunks.js)
  pohutukawa: [[G.pohuTrunk, M.bark], [G.pohuCrown, M.pohutukawa, 'broad']], // the coasts' broadleaf: New Zealand's Christmas tree (chunks.js)
  datepalm: [[G.dateTrunk, M.dateBark], [G.dateFronds, M.dateFrond, 'palm']], // the oases' date palms, stiff fronds and orange dates (treeModels.js)
  cactus: [[G.cactus, M.cact]], // the saguaro, and its three neighbours: all four in their own shapes from plantModels.js
  organpipe: [[G.cactus, M.cact]], mandacaru: [[G.cactus, M.cact]], bluecolumn: [[G.cactus, M.cact]],
  rock: [[G.rock, M.rock]],
  bush: [[G.bush, M.bush, 'bush']],
  fern: [[G.fern, M.fern, 'fern']],
  bigleaf: [[G.bigleaf, M.bigleaf, 'bigleaf']],
  dryshrub: [[G.bush, M.bush, 'dry']],
  snowpine: [[G.pineTrunk, M.snowBark], [G.pineLeaves, M.snowPine, 'pine']],
  snowrock: [[G.boulder, M.snowRock]],
  crag: [[G.crag, M.stone]],
  redrock: [[G.redrock, M.stone]],
  bones: [[G.bones, M.bone]],
  giantbones: [[G.giantbones, M.bone]],
  log: [[G.windfall, M.bark]], // deadwood on the woods' floor: a fallen trunk and the stump it broke from (one shape: one draw)
  stump: [[G.stump, M.bark]],
  snowlog: [[G.windfall, M.snowBark]], // (the snowy bark: snow lies along the top where the moss was)
  snowstump: [[G.stump, M.snowBark]],
  driftwood: [[G.driftwood, M.bone]],
  snag: [[G.snag, M.bone]],
  mushrooms: [[G.mushrooms, M.bone]], // (painted: ceps and pale caps; the fir woods' fly agarics)
  agarics: [[G.agarics, M.bone]],
  lilies: [[G.lilies, M.bone]], // (water lilies: painted, lying on the water) // a tree that died standing (bare grey wood: painted) // (bleached by the sea: painted, no bark texture)
  stonehead: [[G.stonehead, M.stone]],
  charred: [[charTree(3, { tall: 7.6, stems: 3, forks: 4 }), M.char]], // the burning ring's burnt trees (charTree.js), and its black stones
  charred2: [[charTree(11, { tall: 6.2, stems: 2, forks: 4, spread: 0.55 }), M.char]],
  charred3: [[charTree(23, { tall: 8.6, stems: 1, forks: 4, spread: 0.36 }), M.char]],
  charlog: [[charTree(31, { tall: 6.4, stems: 1, forks: 3, spread: 0.5, lying: true }), M.char]],
  basalt: [[G.boulder, M.basalt]],
};

/* A lighter tree for chunks further off (chunks.js lod): the trunk (with its boughs and roots) simplified to some 40% of
   its triangles, the crown keeping about half its leaf cards, each grown by 1.4 so the crown stays as full against the
   sky. Same attributes and parts as TYPES[t], so a chunk only swaps which geometry its instanced meshes draw. Made the
   first time a far chunk asks for it, once per kind. */
const LITE = {};

/** type t in other shapes from now on (plantModels.js): its parts, and lighter ones for far off (null: made here) */
export function wear(t, parts, lite) { TYPES[t] = parts; if (lite) LITE[t] = lite; else delete LITE[t]; }

/** the lighter parts of a tall tree, in TYPES[t]'s order (null: this kind has none) */
const LITE_ROCK = { crag: 'cragLite' }; // (the sculpted rocks: a coarser sculpt, treeModels.js)
const FROND_SEGS = { palm: 4, datepalm: 4 }; // (cards to a frond: treeModels.js; thinned frond by frond far off)
export function liteParts(t) {
  if (LITE_ROCK[t]) return [G[LITE_ROCK[t]]];
  if (LITE[t]) return LITE[t];
  if (!TALL.has(t) || !TYPES[t]) return null;
  if (!LITE[t]) LITE[t] = TYPES[t].map(([g, mat]) => (FROND_SEGS[t] && mat.alphaTest ? liteFronds(g, FROND_SEGS[t]) : (t === 'cabbage' || t === 'flax') && mat.alphaTest ? liteTufts(g, 3) : mat.alphaTest && !g.index && g.attributes.position.count % 6 === 0 && g.attributes.position.count > 60 ? liteCards(g) : g.index ? liteTrunk(g) : g));
  return LITE[t];
}

// made ahead, one kind at a time while the game is still loading (each takes a few tens of ms: not a frame mid-walk)
if (typeof window !== 'undefined' && typeof setTimeout !== 'undefined') [...TALL].forEach((t, i) => setTimeout(() => liteParts(t), 1500 + i * 250));
