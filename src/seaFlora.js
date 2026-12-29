// What grows on the sea floor (해저), and the rock it grows on.
//
// Placed by density fields over the whole sea (after oryn-dev/babylonjs-submarine-game's Flora, MIT: see
// public/assets/LICENSES.md), the same for every player, rather than by one kind per cell:
//
//   · a reef field (continuous noise): where it runs high and the water is 1.5–30 m deep, coral crowds in — the
//     scanned corals and sponges, branching, table, fan and soft corals, anemones — thickest in the reef's heart,
//     thinning at its edges, with bare sand channels between the reefs; rocks in its heart, coral on them
//   · seagrass: the other face of the same field — on flat sand just outside the reefs (a fringe round each), and in
//     meadows of its own in the shallows
//   · kelp where a field of its own runs high (6–32 m), on flattish ground
//   · fans and soft corals on the steep (walls, canyon sides, the rock mountains)
//   · rock everywhere: pebbles and rocks, boulder fields, and here and there a rock mountain — a spire of ledged
//     rock with smaller spires and fallen boulders round its foot, standing up from the floor, sometimes nearly to
//     the surface, with fans and corals clinging to its ledges. The rock has the falls' wet-rock and moss photo
//     texture (wondersView.js), laid on from all three sides, weed on what faces up. The big rock is solid
//     (colliders(): you swim round it, or stand on a top near the surface).
//   · anemone beds: where a field of their own runs high on a reef, carpet anemones (a mop of curling tentacles,
//     cream, gold and coral) crowd shoulder to shoulder; the reef's heart heaped with its old coral rock (the ground
//     itself heaves up there: world.js seaDeepen); no kelp in among the coral
//   · the deep's sea pens; starfish, urchins, shells
// Sizes run small-to-large (most small: random^1.8); things lean with the slope they stand on; nothing stands on
// ground too steep for it. Laid out in 32 m cells (a few cells worked out a frame, then kept), only the cells round
// the eye and ahead of it drawn; each kind one instanced mesh. The swell sways what is soft; light shows through
// what is thin (fans, soft corals, grass, kelp); the caustics play on all of it (underwater.js causticize).
import * as THREE from 'three';
import { treasureClear } from './treasureSpots.js';
import { sample, biome } from './world.js';
import { hash2, fbm, vnoise } from './noise.js';
import { causticize } from './underwater.js';
import * as S from './seaShapes.js';
import { reefField, meadowField, kelpField, boulderField, anemoneField, reefDepth, REEF_AT } from './seaFields.js';

export const FLORA_CELL = 32;
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// how far round the eye the floor is dressed (m): a phone a little less far down there (the water's haze hides most
// of what lies past ~60 m by day; the crowded reefs and anemone beds are many instances)
const REACH = { under: touch ? 74 : 92, above: 56 }, SCAN_CAP = 320;
const GRID = 2; // m: the height grid a cell's layout reads
const MOUNT_CELL = 170; // m: at most one rock mountain to each such square of sea

/** the scanned corals and sponges: size range (m), share, tilt, sink, the colours they may take */
export const REEF = {
  brainRose: { size: [0.9, 1.8], n: 4, tilt: 0.25, sink: 0.15, pal: 'brain' },
  brainPlatygyra: { size: [1.2, 2.2], n: 3, tilt: 0.08, sink: 0.12, pal: 'brain' },
  staghorn: { size: [0.9, 1.7], n: 6, tilt: 0.3, sink: 0.08, pal: 'bright' },
  elkhorn: { size: [1.8, 3.2], n: 1, tilt: 0.12, sink: 0.15, pal: 'warm', lift: 1.6 },
  organPipe: { size: [0.5, 1.0], n: 4, tilt: 0.3, sink: 0.1, pal: 'red', lift: 1.3 },
  barrelSponge: { size: [1.3, 2.4], n: 2, tilt: 0.06, sink: 0.1, pal: 'sponge' },
  tubeSponge: { size: [0.6, 1.2], n: 5, tilt: 0.2, sink: 0.05, pal: 'sponge' },
  tridacna: { size: [0.25, 0.45], n: 3, tilt: 0.2, sink: 0.25, pal: 'clam' },
  pocillopora: { size: [0.45, 0.9], n: 7, tilt: 0.3, sink: 0.1, pal: 'bright' },
};
/** a reef's colours (multiplied into what each thing already is) */
export const PALETTES = {
  bright: [0xff6fa8, 0xb77cff, 0x5aa8ff, 0x3fe0c8, 0xa8f04a, 0xffd23f, 0xff8a3d, 0xff5a7a],
  warm: [0xe09050, 0xd8b060, 0xb88848, 0xe07a60, 0xc8a050],
  red: [0xff4a4a, 0xe83a5a, 0xff7a4a],
  brain: [0x78b850, 0xc8b040, 0xa87a48, 0x60a880, 0xb86a88],
  sponge: [0xffd040, 0xff8a40, 0xc060ff, 0x60b8ff, 0xff6aa0],
  clam: [0x60c8ff, 0x7a70ff, 0x40e0b0],
  table: [0x6a7a50, 0x806446, 0x4a7878, 0x706640, 0x5a7460],
  fan: [0xff4a3a, 0xff8a2a, 0xc04aff, 0xffd03a, 0xff6ab0],
  soft: [0xffb0d0, 0xd0a8ff, 0xfff0c8, 0xffb070, 0xa8e8ff],
  rock: [0xffffff, 0xe8e4dc, 0xd8dcd4, 0xe4dce0, 0xd0d8cc],
  star: [0xff6a2a, 0xe83a3a, 0x4a7aff, 0xb050e0, 0xffb030],
  urchin: [0x3a2040, 0x502a5a, 0x2a2a38, 0x7a3050],
  shell: [0xf0d8b0, 0xe8b890, 0xfff0e0],
  grass: [0x6a9a40, 0x7aa848, 0x5a8a38],
  pen: [0xffd8f0, 0xd8f0ff, 0xfff0c8],
  ane: [0xff6f9a, 0xff8c4a, 0xb07cff, 0x6fe0a0, 0xffc04a, 0xe84a6a],
  mop: [0xffd070, 0xffc060, 0xff9a50, 0xff8a60, 0xf8c890, 0xffe0a0, 0xff9a9a],
  reefRock: [0xd8c8e8, 0xe8d0d8, 0xc8d8c0, 0xe0e0d0, 0xd0c0e0, 0xc8d0c8], // coralline crusts: lilac, rose, olive
};

const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const seaDepth = (x, z) => { const s = sample(x, z); return biome(s) === 'sea' ? -s.h : -1; };

/* ---------- the fields (seaFields.js: the ground reads them too) ---------- */
export { reefField, meadowField, kelpField, boulderField, anemoneField, reefDepth, REEF_AT };
/** the fields as the layout reads them (while a cell is laid out: off its own grid, much cheaper) */
const G = { reef: reefField, meadow: meadowField, kelp: kelpField, boulder: boulderField, ane: anemoneField };

/** a summary of sea floor cell (i, j) (the animals are placed by it): { kind, x, z, d } — kind one of 'reef' |
 *  'kelp' | 'meadow' | 'wall' | 'deep' | 'sand' | null, read off the fields at its middle */
export function seaCell(i, j) {
  const x = (i + 0.5) * FLORA_CELL, z = (j + 0.5) * FLORA_CELL, d = seaDepth(x, z);
  if (d < 1) return { i, j, x, z, d, kind: null };
  const e = 6, sl = Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
  const rf = reefField(x, z);
  let kind = 'sand';
  if (sl > 0.45 && d > 5) kind = 'wall';
  else if (d > 35) kind = 'deep';
  else if (reefDepth(d) > 0.5 && rf > REEF_AT) kind = 'reef';
  else if (d > 6 && d < 32 && kelpField(x, z) > 0.64) kind = 'kelp';
  else if (d < 9 && (meadowField(x, z) > 0.58 || (rf > REEF_AT - 0.12 && rf <= REEF_AT))) kind = 'meadow';
  return { i, j, x, z, d, kind };
}

/** the rock mountain (if any) in mountain square (si, sj): { x, z, d, h, R, seed } — a spire h m tall, R m round */
export function rockMountain(si, sj) {
  const r = hash2(si * 17 + 5, sj * 29 - 3);
  if (r > 0.42) return null;
  const x = (si + 0.2 + hash2(si * 7 - 1, sj * 3 + 8) * 0.6) * MOUNT_CELL, z = (sj + 0.2 + hash2(si * 5 + 4, sj * 11 - 6) * 0.6) * MOUNT_CELL;
  const d = seaDepth(x, z);
  if (d < 8) return null;
  const k = hash2(si * 13 + 2, sj * 19 + 7);
  return { x, z, d, h: Math.min(d - 1.5, 7 + k * 24), R: 5 + hash2(si * 3 - 9, sj * 23 + 1) * 7, seed: Math.floor(r * 1e6) };
}
export const MOUNTAIN_CELL = MOUNT_CELL;

/* ---------- the shapes and their materials ---------- */
/** a sway in the swell: what is higher up moves more */
function swayer(key, amount, stiff, freq = 1) {
  const fn = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 ip = vec3(0.);
    #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
    #endif
    float ph = ip.x * .07 + ip.z * .05, hk = pow(max(position.y, 0.), ${stiff.toFixed(2)}), tt = uCausT * ${freq.toFixed(2)};
    transformed.x += (sin(tt * .7 + ph) * .7 + sin(tt * 1.9 + ph * 3.) * .3) * hk * ${amount.toFixed(3)};
    transformed.z += (cos(tt * .6 + ph * 1.3) * .6 + sin(tt * 1.5 + ph * 2.) * .25) * hk * ${amount.toFixed(3)};
  }`);
  };
  fn.key = key;
  return fn;
}

/** the falls' wet rock and moss (wondersView.js), shared */
const rockTex = {};
function falls(name) {
  if (rockTex[name]) return rockTex[name];
  const t = typeof document !== 'undefined' && document.createElementNS ? new THREE.TextureLoader().load('assets/textures/falls/' + name) : new THREE.Texture(); // (a bare one outside a page: the tests)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (rockTex[name] = t);
}
/** rock: the photo texture laid on from all three sides in world space (no seams, any size), weed and moss on what
 *  faces up and in patches */
function rockMaterial(key) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const U = { uRockTex: { value: falls('wetrock.jpg') }, uMossTex: { value: falls('mossrock.jpg') } };
  const extra = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockW, vRockN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    mat4 rm = modelMatrix;
    #ifdef USE_INSTANCING
      rm = modelMatrix * instanceMatrix;
    #endif
    vRockW = (rm * vec4(position, 1.)).xyz;
    vRockN = normalize(mat3(rm) * normal);
  }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockW, vRockN;\nuniform sampler2D uRockTex, uMossTex;')
      .replace('#include <map_fragment>', `{
    vec3 bw = pow(abs(vRockN), vec3(4.)); bw /= bw.x + bw.y + bw.z;
    vec3 rk = texture2D(uRockTex, vRockW.zy * .23).rgb * bw.x + texture2D(uRockTex, vRockW.xz * .23).rgb * bw.y + texture2D(uRockTex, vRockW.xy * .23).rgb * bw.z;
    vec3 ms = texture2D(uMossTex, vRockW.xz * .31 + .37).rgb;
    float patchy = texture2D(uMossTex, vRockW.xz * .045).g;
    float mk = smoothstep(.35, .85, vRockN.y) * smoothstep(.15, .55, patchy + vRockN.y * .25);
    diffuseColor.rgb *= mix(rk * vec3(.95, .97, 1.), ms * vec3(.9, 1.05, .9), mk * .45) * 2.6;
  }`);
  };
  extra.key = 'rock-' + key;
  return causticize(mat, extra);
}

const KINDS = {
  // key: [geometry, cap, sway (amount, stiffness, pace) | undefined, double-sided, glows, thin (light through it)]
  rock0: [() => S.rockGeometry(0), 2200], rock1: [() => S.rockGeometry(1), 2200], rock2: [() => S.rockGeometry(2), 1600],
  boulder0: [() => S.boulderGeometry(0), 500], boulder1: [() => S.boulderGeometry(1), 500],
  spire0: [() => S.spireGeometry(0), 60], spire1: [() => S.spireGeometry(1), 60],
  branchA: [() => S.branchCoral(11, { levels: 3, spread: 0.6 }), 1400],
  branchB: [() => S.branchCoral(23, { levels: 3, spread: 0.4, bushy: true, thick: 0.06 }), 1200],
  branchC: [() => S.branchCoral(37, { levels: 3, spread: 0.75, thick: 0.04 }), 1200],
  table: [() => S.tableCoral(5), 700],
  fan: [() => S.seaFan(7), 1000, [0.12, 1.5, 1.3], true, false, 0.6],
  fanB: [() => S.seaFan(19), 900, [0.12, 1.5, 1.3], true, false, 0.6],
  soft: [() => S.softCoral(3), 1000, [0.07, 1.8, 0.9], false, false, 0.45],
  softB: [() => S.softCoral(29), 900, [0.07, 1.8, 0.9], false, false, 0.45],
  grass: [() => S.seagrass(9), 6000, [0.22, 1.6, 1.6], true, false, 0.55],
  kelp: [() => S.kelpGeometry(), 900, [0.5, 1.6, 1], true, false, 0.7],
  ane: [() => S.anemoneGeometry(), 1400, [0.3, 2.0, 1.2], false, false, 0.35],
  mop: [() => S.anemoneMop(), 1800, [0.32, 1.8, 1.1], true, false, 0.5], // the carpet anemones of an anemone bed
  star: [() => S.starfish(), 900],
  urchin: [() => S.urchin(), 1100],
  shell: [() => S.coneShell(), 700],
  pen: [() => S.seaPen(), 400, [0.1, 1.4, 0.8], false, true, 0.4],
};
const ROCKY = /^(rock|boulder|spire)/;

/** what can grow where: [kind(s), step (m), density(d, reef, ny, x, z), size [min, max], tilt (0: upright,
 *  1: square to the slope), sink (of its size), palette, least ny (ground any steeper: none)] */
const PLAN = [
  [['branchA', 'branchB', 'branchC'], 2.4, (d, p) => reefDepth(d) * sst(REEF_AT, REEF_AT + 0.14, p) * 0.75, [0.45, 1.5], 0.5, 0.05, 'bright', 0.55],
  ['scan', 3.2, (d, p) => reefDepth(d) * sst(REEF_AT + 0.02, REEF_AT + 0.16, p) * 0.55, [0.8, 1.3], 0.4, 0, null, 0.6],
  ['table', 3.8, (d, p) => reefDepth(d) * sst(REEF_AT + 0.03, REEF_AT + 0.15, p) * 0.25, [0.6, 1.6], 0.3, 0.05, 'table', 0.7],
  [['fan', 'fanB'], 3, (d, p, ny) => Math.max(reefDepth(d) * sst(REEF_AT, REEF_AT + 0.12, p) * 0.28, (1 - sst(60, 80, d)) * sst(5, 9, d) * (1 - sst(0.62, 0.82, ny)) * 0.55), [0.8, 2.2], 0.25, 0.05, 'fan', 0.25],
  [['soft', 'softB'], 2.8, (d, p, ny) => Math.max(reefDepth(d) * sst(REEF_AT, REEF_AT + 0.12, p) * 0.32, (1 - sst(40, 60, d)) * sst(4, 8, d) * (1 - sst(0.6, 0.85, ny)) * 0.3), [0.5, 1.3], 0.5, 0.05, 'soft', 0.35],
  ['ane', 2.5, (d, p) => reefDepth(d) * sst(REEF_AT - 0.02, REEF_AT + 0.1, p) * 0.4, [0.35, 0.95], 0.7, 0.03, 'ane', 0.5],
  // anemone beds: where their field runs high on the reef, carpet anemones crowd shoulder to shoulder (cream, gold, coral)
  ['mop', 1.25, (d, p, ny, x, z) => reefDepth(d) * sst(REEF_AT - 0.03, REEF_AT + 0.08, p) * sst(0.56, 0.7, G.ane(x, z)) * 0.95, [0.55, 1.35], 0.65, 0.12, 'mop', 0.45],
  ['grass', 1.05, (d, p, ny, x, z) => (1 - sst(8, 12, d)) * sst(0.8, 1.6, d) * sst(0.9, 0.97, ny) * (1 - sst(REEF_AT - 0.03, REEF_AT + 0.02, p))
    * Math.min(1, Math.max(sst(REEF_AT - 0.16, REEF_AT - 0.07, p), sst(0.52, 0.64, G.meadow(x, z))) * 1.15), [0.7, 1.4], 0.6, 0.02, 'grass', 0.86],
  ['kelp', 3.4, (d, p, ny, x, z) => sst(6, 9, d) * (1 - sst(28, 34, d)) * sst(0.62, 0.74, G.kelp(x, z)) * sst(0.7, 0.85, ny) * 0.6 * (1 - sst(REEF_AT - 0.08, REEF_AT, p)), [1, 1], 0.08, 0, null, 0.7], // (kelp: not in among the coral)
  ['pen', 4, (d, p, ny, x, z) => sst(32, 42, d) * sst(0.5, 0.62, G.meadow(x + 300, z)) * 0.5, [0.6, 1.3], 0.2, 0.05, 'pen', 0.75],
  [['rock0', 'rock1', 'rock2'], 3.2, (d, p, ny) => 0.04 + sst(REEF_AT + 0.05, REEF_AT + 0.2, p) * reefDepth(d) * 0.35 + (1 - sst(0.55, 0.85, ny)) * 0.25, [0.3, 2.2], 0.6, 0.12, 'rock', 0],
  // the reef's old coral rock: heaped close in its heart, knobbed and lumped (the ground heaves up there too: world.js)
  [['rock0', 'rock1', 'rock2'], 2.3, (d, p) => sst(REEF_AT, REEF_AT + 0.14, p) * reefDepth(d) * 0.7, [0.6, 2.4], 0.75, 0.32, 'reefRock', 0],
  [['boulder0', 'boulder1'], 7, (d, p, ny, x, z) => sst(0.6, 0.74, G.boulder(x, z)) * 0.45 + sst(25, 50, d) * 0.06, [1.4, 6], 0.35, 0.18, 'rock', 0],
  ['urchin', 3, (d, p, ny, x, z) => (0.02 + reefDepth(d) * sst(REEF_AT - 0.05, REEF_AT + 0.05, p) * 0.12 + sst(0.62, 0.74, G.kelp(x, z)) * 0.15) * sst(0.5, 0.8, ny), [0.13, 0.28], 0.8, 0, 'urchin', 0.5],
  ['star', 4, (d, p, ny) => (0.03 + reefDepth(d) * sst(REEF_AT - 0.1, REEF_AT, p) * 0.08) * sst(0.8, 0.95, ny), [0.18, 0.36], 1, 0, 'star', 0.8],
  ['shell', 5, (d, p, ny) => (1 - sst(10, 20, d)) * 0.05 * sst(0.85, 0.95, ny), [0.1, 0.2], 1, 0, 'shell', 0.85],
];

/**
 * scene; models: createSeaModels(). update(px, pz, on, night, under, camera) each frame: on = the sea is near (grow the
 * cells round (px, pz)); under = the eye is under the water (it reaches further down there).
 */
export function createSeaFlora(scene, models) {
  const group = new THREE.Group();
  group.name = 'seaFlora';
  scene.add(group);
  const dummy = new THREE.Object3D(), tmpC = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

  const mesh = {};
  for (const [key, [make, cap, sway, two, glow, thin]] of Object.entries(KINDS)) {
    let mat;
    if (ROCKY.test(key)) mat = rockMaterial(key);
    else {
      mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: two ? THREE.DoubleSide : THREE.FrontSide });
      if (glow) { mat.emissive = new THREE.Color(0x6a4a8a); mat.emissiveIntensity = 0.4; }
      causticize(mat, sway ? swayer(key, ...sway) : undefined, { thin: thin || 0, rim: key === 'table' ? 0.08 : 0.35 }); // (a table's flat top would rim all over)
    }
    const im = new THREE.InstancedMesh(make(), mat, cap);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
    group.add(im);
    mesh[key] = im;
  }
  // the scanned corals: one instanced mesh per part, made once the scans are in
  let corals = null; // key → [InstancedMesh]
  function makeCorals() {
    corals = {};
    for (const key of Object.keys(REEF)) {
      const b = models.get(key); if (!b) continue;
      corals[key] = b.parts.map((p) => {
        const mats = (Array.isArray(p.material) ? p.material : [p.material]).map((m) => { const mm = m.clone(); mm.color.setScalar(1.05 * (REEF[key].lift || 1)); return causticize(mm, undefined, { thin: 0.15 }); });
        const im = new THREE.InstancedMesh(p.geometry, mats.length > 1 ? mats : mats[0], SCAN_CAP);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SCAN_CAP * 3).fill(1), 3);
        im.count = 0; im.frustumCulled = false; group.add(im);
        return im;
      });
    }
  }

  /* ---------- one cell's layout: [kind, matrix, colour], and its solid rock [{x, z, r, top}] ---------- */
  const cache = new Map();
  function layCell(i, j) {
    const items = [], solids = [];
    const x0 = i * FLORA_CELL, z0 = j * FLORA_CELL, N = FLORA_CELL / GRID;
    // the cell's floor on a 2 m grid (a ring past its edge for the slopes): depth, or -1 where it is not the sea
    const W = N + 3, dep = new Float32Array(W * W);
    let any = false;
    for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) { const d = seaDepth(x0 + (a - 1) * GRID, z0 + (b - 1) * GRID); dep[b * W + a] = d; if (d > 0.6) any = true; }
    if (!any) return { items, solids };
    // the fields on the same grid (read between its points while this cell is laid out)
    const field = (f) => { const g = new Float32Array(W * W); for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) g[b * W + a] = f(x0 + (a - 1) * GRID, z0 + (b - 1) * GRID); return g; };
    const lerpG = (g) => (x, z) => {
      const fx = Math.min(W - 1.001, Math.max(0, (x - x0) / GRID + 1)), fz = Math.min(W - 1.001, Math.max(0, (z - z0) / GRID + 1)), a = Math.floor(fx), b = Math.floor(fz), tx = fx - a, tz = fz - b;
      return (g[b * W + a] * (1 - tx) + g[b * W + a + 1] * tx) * (1 - tz) + (g[(b + 1) * W + a] * (1 - tx) + g[(b + 1) * W + a + 1] * tx) * tz;
    };
    const near = { reef: lerpG(field(reefField)), meadow: lerpG(field(meadowField)), kelp: lerpG(field(kelpField)), boulder: lerpG(field(boulderField)), ane: lerpG(field(anemoneField)) };
    const far = { ...G };
    Object.assign(G, near, { meadow: (x, z) => (x - x0 > FLORA_CELL + 4 ? far.meadow(x, z) : near.meadow(x, z)) }); // (the deep's sea pens read a field 300 m off)
    try { return layCellOn(); } finally { Object.assign(G, far); }
    function layCellOn() {
    const D = (x, z) => { // the depth between the grid's points
      const fx = (x - x0) / GRID + 1, fz = (z - z0) / GRID + 1, a = Math.min(W - 2, Math.max(0, Math.floor(fx))), b = Math.min(W - 2, Math.max(0, Math.floor(fz))), tx = fx - a, tz = fz - b;
      const d00 = dep[b * W + a], d10 = dep[b * W + a + 1], d01 = dep[(b + 1) * W + a], d11 = dep[(b + 1) * W + a + 1];
      if (d00 < 0 || d10 < 0 || d01 < 0 || d11 < 0) return -1;
      return (d00 * (1 - tx) + d10 * tx) * (1 - tz) + (d01 * (1 - tx) + d11 * tx) * tz;
    };
    const normalAt = (x, z, out) => out.set(D(x + GRID, z) - D(x - GRID, z), 2 * GRID, D(x, z + GRID) - D(x, z - GRID)).normalize(); // (deeper is lower)
    let q = 0;
    const R = () => hash2(i * 131 + q * 7919, j * 197 - (q++) * 104729);
    const pick = (pal) => { const P = PALETTES[pal]; return P[Math.floor(R() * P.length) % P.length]; };
    const put = (kind, x, y, z, sx, sy, sz, color, n = null, tilt = 0, yaw = R() * 6.283) => {
      if (treasureClear(x, z, 0.5)) return; // (nothing through a treasure's hiding place)
      dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz);
      qb.setFromAxisAngle(up, yaw);
      if (n && tilt > 0) { qa.setFromUnitVectors(up, nrm.copy(up).lerp(n, tilt).normalize()); dummy.quaternion.copy(qa).multiply(qb); } else dummy.quaternion.copy(qb);
      dummy.updateMatrix();
      items.push([kind, dummy.matrix.clone(), color]);
    };
    // something growing on rock (a reef rock's top, a mountain's ledge): a coral, fan, soft coral or anemone
    const coralOn = (x, y, z, scale, yaw) => {
      const w = R(), s = (0.5 + Math.pow(R(), 1.8) * 0.9) * scale;
      if (corals && w < 0.22) {
        const keys = ['staghorn', 'pocillopora', 'brainRose', 'tubeSponge', 'organPipe'], k0 = keys[Math.floor(R() * keys.length)];
        if (corals[k0]) { const Rf = REEF[k0], sc = (Rf.size[0] + R() * (Rf.size[1] - Rf.size[0])) * scale; put('scan:' + k0, x, y - Rf.sink * sc, z, sc, sc, sc, pick(Rf.pal)); return; }
      }
      if (w < 0.5) put(['branchA', 'branchB', 'branchC'][Math.floor(R() * 3)], x, y - 0.05, z, s, s, s, pick('bright'));
      else if (w < 0.68) put(R() < 0.5 ? 'fan' : 'fanB', x, y - 0.05, z, s * 1.3, s * 1.4, s * 1.3, pick('fan'), null, 0, yaw);
      else if (w < 0.85) put(R() < 0.5 ? 'soft' : 'softB', x, y - 0.05, z, s, s * 0.9, s, pick('soft'));
      else put('ane', x, y - 0.03, z, s * 0.7, s * 0.7, s * 0.7, pick('ane'));
    };
    const n = new THREE.Vector3();
    for (const [kinds, step, density, size, tilt, sink, pal, minNy] of PLAN) {
      const steps = Math.round(FLORA_CELL / step), st = FLORA_CELL / steps;
      for (let b = 0; b < steps; b++) for (let a = 0; a < steps; a++) {
        const x = x0 + (a + R()) * st, z = z0 + (b + R()) * st, roll = R(), ks = R(), sz0 = R(), dy = R();
        const d = D(x, z);
        if (d < 0.7) continue;
        normalAt(x, z, n);
        if (n.y < minNy) continue;
        const p = G.reef(x, z);
        if (roll >= density(d, p, n.y, x, z)) continue;
        const s = size[0] + (size[1] - size[0]) * Math.pow(sz0, 1.8);
        const y = -d - sink * s;
        if (kinds === 'scan') {
          if (!corals) continue;
          const keys = Object.keys(REEF), tot = keys.reduce((t, k) => t + REEF[k].n, 0);
          let u = ks * tot, k0 = keys[0];
          for (const k of keys) { u -= REEF[k].n; if (u <= 0) { k0 = k; break; } }
          if (!corals[k0]) continue;
          const Rf = REEF[k0], sc = (Rf.size[0] + (Rf.size[1] - Rf.size[0]) * Math.pow(sz0, 1.8)) * s;
          put('scan:' + k0, x, -d - Rf.sink * sc, z, sc, sc, sc, pick(Rf.pal), n, tilt);
          continue;
        }
        const kind = Array.isArray(kinds) ? kinds[Math.floor(ks * kinds.length) % kinds.length] : kinds;
        if (kind === 'kelp') { const tall = Math.min(22, d - 0.8) * (0.75 + dy * 0.25), w = 1.6 + dy * 1.4; put('kelp', x, -d - 0.1, z, w, tall, w, 0xffffff, n, tilt); continue; }
        const rocky = ROCKY.test(kind), squash = rocky ? 0.55 + dy * 0.6 : 0.85 + dy * 0.3, wide = kind === 'grass' ? 1.7 : 1;
        put(kind, x, y, z, s * (0.85 + R() * 0.35) * wide, s * squash, s * (0.85 + R() * 0.35) * wide, pal ? pick(pal) : 0xffffff, n, tilt);
        if (rocky && s > 1.3) solids.push({ x, z, r: s * 0.42, top: y + s * squash * 0.62 });
        // the reef's heart: corals crowd onto the rocks there
        if (kind.startsWith('rock') && s > 0.9 && reefDepth(d) > 0.5 && p > REEF_AT + 0.08) {
          const nc = 1 + Math.floor(R() * 3);
          for (let m = 0; m < nc; m++) {
            const aa = R() * 6.283, tt = Math.sqrt(R()) * 0.6;
            coralOn(x + Math.cos(aa) * tt * s * 0.45, y + s * squash * 0.55 * Math.sqrt(1 - tt * tt), z + Math.sin(aa) * tt * s * 0.45, 0.6 + R() * 0.4);
          }
        }
      }
    }
    // the rock mountains whose middle is in this cell
    const layMountain = (m) => {
      const spire = (x, z, rad, h, k) => {
        const fl = seaDepth(x, z); if (fl < 0.6) return;
        const b0 = -fl - 0.6, hh = Math.min(h, fl - 1.2);
        if (hh < 1) return;
        put('spire' + (k % 2), x, b0, z, rad * 2, hh + 0.6, rad * 2 * (0.85 + R() * 0.3), pick('rock'));
        solids.push({ x, z, r: rad * 0.82, top: b0 + hh + 0.6 });
        // ledges: corals and fans where the light still reaches
        const nl = Math.round(hh * 0.9);
        for (let l = 0; l < nl; l++) {
          const t = 0.12 + R() * 0.83, yy = b0 + t * (hh + 0.6);
          if (-yy > 32) continue;
          const aa = R() * 6.283, rr = rad * (1 - 0.62 * Math.pow(t, 1.3)) * 0.92;
          coralOn(x + Math.cos(aa) * rr, yy, z + Math.sin(aa) * rr, 0.7 + R() * 0.5, Math.atan2(Math.cos(aa), Math.sin(aa)));
        }
      };
      spire(m.x, m.z, m.R * 0.6, m.h, m.seed);
      const ns = 2 + Math.floor(R() * 3);
      for (let k = 0; k < ns; k++) { const a = R() * 6.283, r = m.R * (0.7 + R() * 0.6); spire(m.x + Math.cos(a) * r, m.z + Math.sin(a) * r, m.R * (0.25 + R() * 0.2), m.h * (0.35 + R() * 0.4), m.seed + k + 1); }
      // fallen rock round its foot
      const nb = 8 + Math.floor(R() * 8);
      for (let k = 0; k < nb; k++) {
        const a = R() * 6.283, r = m.R * (0.8 + R() * 1.4), x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r, fl = seaDepth(x, z);
        if (fl < 0.8) continue;
        const s = 1.5 + Math.pow(R(), 1.5) * 4.5, sq = 0.55 + R() * 0.5, y = -fl - s * 0.15;
        put('boulder' + (k % 2), x, y, z, s, s * sq, s * (0.8 + R() * 0.4), pick('rock'));
        solids.push({ x, z, r: s * 0.42, top: y + s * sq * 0.62 });
        if (fl < 30 && R() < 0.6) coralOn(x, y + s * sq * 0.6, z, 0.8);
      }
    };
    for (let sj = Math.floor(z0 / MOUNT_CELL); sj <= Math.floor((z0 + FLORA_CELL) / MOUNT_CELL); sj++) for (let si = Math.floor(x0 / MOUNT_CELL); si <= Math.floor((x0 + FLORA_CELL) / MOUNT_CELL); si++) {
      const m = rockMountain(si, sj);
      if (m && m.x >= x0 && m.x < x0 + FLORA_CELL && m.z >= z0 && m.z < z0 + FLORA_CELL) layMountain(m);
    }
    return { items, solids };
    }
  }

  let at = null, dirty = false, reach = REACH.above, lookYaw = null, pending = 0, todo = [], madeSince = 0;
  const look = { x: 0, z: 1 };
  const CELLS_A_FRAME = 1; // (a cell takes a few ms: one a frame, nearest first)
  const cellKey = (i, j) => i + ',' + j + (corals ? 'c' : '');
  const cellAt = (i, j) => { let c = cache.get(cellKey(i, j)); if (!c) { if (cache.size > 600) cache.clear(); c = layCell(i, j); cache.set(cellKey(i, j), c); } return c; };
  // sharp (the ?curl trial): what stands wholly beside a tall phone's narrow picture, or behind it, is not drawn either:
  // over half of what is near. Nothing that could be seen goes: the wedge is widened by how far the eye may turn, lean and
  // walk before the next look round. cone: {x, z: the eye, sin, cos of the wedge's half} or null (all round, as ever)
  let sharp = false, cone = null, steep = null;
  const LEAN = 0.2, TURN = 0.45, STEP = 6;
  function wedge(camera, under) {
    if (!sharp || under || !camera) return null;
    const tv = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), p = Math.abs(steep) + LEAN, f = Math.cos(p) - Math.sin(p) * tv, e = camera.matrixWorld.elements;
    if (f < 0.35 || e[13] > 14) return null; // (looking well down, or from high up)
    const h = Math.atan(tv * camera.aspect / f) + TURN + 0.05;
    return h < 1.45 ? { x: e[12], z: e[14], sin: Math.sin(h), cos: Math.cos(h) } : null;
  }
  function beside(m, geo) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const e = m.elements, b = geo.boundingSphere, r = (b.radius + b.center.length()) * m.getMaxScaleOnAxis() + STEP + 5; // (+ 5: the eye draws nearer or further, plants sway)
    const ax = e[12] - cone.x, az = e[14] - cone.z, along = ax * look.x + az * look.z, side = Math.abs(ax * look.z - az * look.x);
    return along < 0 ? ax * ax + az * az > r * r : side * cone.cos - along * cone.sin > r;
  }
  function grow(px, pz) {
    const ci = Math.floor(px / FLORA_CELL), cj = Math.floor(pz / FLORA_CELL), R = Math.ceil(reach / FLORA_CELL);
    const cnt = {};
    for (const k of Object.keys(mesh)) cnt[k] = 0;
    if (corals) for (const k of Object.keys(corals)) cnt['scan:' + k] = 0;
    // nearest first (so what a full mesh leaves out is the far side); out of sight behind the eye: only what is close
    const cells = [];
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const dx = (i + 0.5) * FLORA_CELL - px, dz = (j + 0.5) * FLORA_CELL - pz, d = Math.hypot(dx, dz);
      if (d <= reach + FLORA_CELL * 0.7 && (d < 44 || (dx * look.x + dz * look.z) / d > -0.25)) cells.push([d, i, j]);
    }
    cells.sort((a, b) => a[0] - b[0]);
    let made = 0;
    pending = 0; todo = []; madeSince = 0;
    for (const [, i, j] of cells) {
      if (!cache.has(cellKey(i, j))) {
        if (made >= CELLS_A_FRAME) { pending++; todo.push([i, j]); continue; } // (the rest in the frames after)
        made++;
      }
      for (const [kind, m, col] of cellAt(i, j).items) {
        if (kind.startsWith('scan:')) {
          const ims = corals && corals[kind.slice(5)]; if (!ims || cnt[kind] >= SCAN_CAP || (cone && beside(m, ims[0].geometry))) continue;
          for (const im of ims) { im.setMatrixAt(cnt[kind], m); im.setColorAt(cnt[kind], tmpC.set(col)); }
          cnt[kind]++;
        } else {
          const im = mesh[kind]; if (!im || cnt[kind] >= im.instanceMatrix.count || (cone && beside(m, im.geometry))) continue;
          im.setMatrixAt(cnt[kind], m); im.setColorAt(cnt[kind], tmpC.set(col)); cnt[kind]++;
        }
      }
    }
    for (const [k, im] of Object.entries(mesh)) { im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    if (corals) for (const [k, ims] of Object.entries(corals)) for (const im of ims) { im.count = cnt['scan:' + k] || 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
  }

  return {
    group,
    get counts() {
      const out = {};
      for (const [k, im] of Object.entries(mesh)) out[k] = im.count;
      out.coral = corals ? Object.values(corals).reduce((a, ims) => a + (ims[0] ? ims[0].count : 0), 0) : 0;
      return out;
    },
    /** cells round the eye still to be worked out */
    get pending() { return pending; },
    /** testing aids: what cell (i, j) holds, and its solid rock (worked out now if need be) */
    cellItems: (i, j) => cellAt(i, j).items,
    cellSolids: (i, j) => cellAt(i, j).solids,
    /** the big rock near (x, z), as the walker's solids ({x, z, r, top}: physics.js) — of the cells laid out so far */
    colliders(x, z) {
      const out = [], ci = Math.floor(x / FLORA_CELL), cj = Math.floor(z / FLORA_CELL);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        const c = cache.get(cellKey(i, j)) || cache.get(i + ',' + j);
        if (c) for (const s of c.solids) if (Math.abs(s.x - x) < s.r + 4 && Math.abs(s.z - z) < s.r + 4) out.push(s);
      }
      return out;
    },
    /** on: the sea is near; under: the eye is under the water. Regrown when the eye has gone a cell on or turned */
    set sharp(v) { if (v !== sharp) { sharp = v; dirty = true; } },
    update(px, pz, on, night = 0, under = false, camera = null) {
      group.visible = on;
      if (!on) return;
      models.want();
      if (!corals && models.ready) { makeCorals(); dirty = true; }
      mesh.ane.material.emissive.setRGB(0.1, 0.05, 0.08).multiplyScalar(0.4 + night * 1.6); // (by night they glow a little)
      mesh.pen.material.emissiveIntensity = 0.4 + night * 1.2;
      const want = under ? REACH.under : REACH.above;
      if (want !== reach) { reach = want; dirty = true; }
      if (camera) { // which way the eye looks (regrown when it has turned a good way)
        const e = camera.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], l = Math.hypot(fx, fz) || 1, yaw = Math.atan2(fx, fz);
        const pitch = Math.asin(Math.max(-1, Math.min(1, fy / Math.hypot(fx, fy, fz)))); if (sharp && (steep === null || Math.abs(pitch - steep) > LEAN)) { steep = pitch; dirty = true; }
        if (lookYaw === null || Math.abs(Math.atan2(Math.sin(yaw - lookYaw), Math.cos(yaw - lookYaw))) > 0.45) { lookYaw = yaw; look.x = fx / l; look.z = fz / l; dirty = true; }
      }
      if (cone && camera && Math.hypot(camera.position.x - cone.x, camera.position.z - cone.z) > STEP) dirty = true;
      const ci = Math.floor(px / FLORA_CELL), cj = Math.floor(pz / FLORA_CELL);
      if (dirty || !at || at[0] !== ci || at[1] !== cj) { at = [ci, cj]; dirty = false; cone = wedge(camera, under); grow(px, pz); }
      else if (pending > 0) {
        // the cells still to lay out: one a frame, and everything gathered into the meshes again only once eight are
        // ready, or the last one (it used to be gathered again, and every instance sent to the graphics card again,
        // every frame while cells were still coming: dozens of frames running, coming up to a coast)
        const c = todo.shift(); if (c) { cellAt(c[0], c[1]); madeSince++; }
        if (!todo.length || madeSince >= 8) grow(px, pz);
      }
    },
  };
}
