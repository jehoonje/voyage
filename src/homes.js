// Homes: a log house you raise with your own hands, step by step, and an igloo you stack from snow blocks.
//
//   A plot first. It must be dry ground away from the beach and the water, flat enough, clear of anyone else's plot and of
//   the world's own places (meeting camps, mines, ruins, lookouts). Trees standing on it are yours to fell: the plot stays
//   bare while the house stands (felled trees there don't grow back), and when the house comes down they grow again.
//   An igloo's plot must also lie on snow.
//
//   The house (house.glb, tools/house.blend.py) goes up in three tiers of five steps. Each step costs a little wood (and
//   later ore), takes a few seconds of work by the plot, and puts its pieces in place one after another as you work:
//     tier 1  a log cabin: plinth, the first logs, walls and gables, the roof, the door
//     tier 2  a porch, its posts and railing, its roof, a stone chimney (smoke when it is done), glazed windows
//     tier 3  a log wing, its walls, its roof, a woodshed, a fence and the little things of a lived-in place
//   Its windows light up at night. Rest at the door: a better rest than the tent's, better with each tier.
//
//   The igloo is stacked in its own game (igloo.js); here it stands in the world as you left it (iglooShape.js).
//
// Your own are kept in the save and on the server (one house and one igloo a player, main.js); everyone else's come
// from the server (and live from players nearby), drawn the same, with a name over them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { models } from './glb.js';
import { sample, biome, winterAt } from './world.js';
import { felled, poseTree } from './forestry.js';
import { walkAt } from './walks.js';
import { t as tt } from './i18n.js';
import { createCabin } from './cabin.js';
import { decodeBlocks, footprint, BL, blockCount, buildIglooFree, iglooSolids, iglooExtent, enclosure, SHAPE_RE, hasEntrance, entranceAt, entranceSpan, ENTRANCE, windowMat } from './iglooBlocks.js';

export const HOUSE_R = 7.2, IGLOO_R = 5.8; // (a big igloo is about 8 m across, and its entrance stands out a metre)
export const PLOT_R = { house: HOUSE_R, igloo: IGLOO_R };
const STUFF = { wood: 'Wood', iron: 'Iron ore', quartz: 'Crystal', copper: 'Copper ore', coal: 'Coal' };
/** the three tiers: each step's job and what it takes (tier 1 is wood alone: easy to begin) */
export const TIERS = [null,
  { name: 'Log cabin', steps: [['Lay the stone plinth', { wood: 3 }], ['Raise the first logs', { wood: 4 }], ['Raise the walls and gables', { wood: 4 }], ['Put on the roof', { wood: 3 }], ['Hang the door and shutters', { wood: 2 }]],
    rest: { k: 0.15, secs: 300, hp: 30 } },
  { name: 'Cabin with a porch', steps: [['Build the porch deck', { wood: 6 }], ['Set the posts and the railing', { wood: 5, iron: 1 }], ['Roof the porch', { wood: 5, iron: 1 }], ['Build the stone chimney', { wood: 2, coal: 1, iron: 1 }], ['Glaze the windows', { wood: 2, quartz: 2 }]],
    rest: { k: 0.2, secs: 420, hp: 50 } },
  { name: 'Homestead', steps: [['Raise the wing', { wood: 7, iron: 1 }], ['Finish the wing', { wood: 6, quartz: 1 }], ['Roof the wing', { wood: 6, iron: 1 }], ['Build the woodshed', { wood: 5 }], ['Fence the yard', { wood: 4, copper: 3, iron: 1 }]],
    rest: { k: 0.25, secs: 600, hp: 80 } },
];
export const IGLOO_REST = { k: 0.12, secs: 300, hp: 25 };
export const STEP_SECS = 4.2;                 // a step's work under the gauge
export const REST_MS = 6 * 60e3;              // a home rests you again after this long
/** for now a house goes up with no materials at all (the costs above are kept for when it is earned again) */
export const FREE_BUILD = true;
const costOf = (cost) => (FREE_BUILD ? {} : cost);
export const costText = (cost) => Object.entries(cost).map(([k, v]) => `${tt(STUFF[k] || k)} ${v}`).join(' · ');
const sumCost = (list) => { const o = {}; for (const c of list) for (const [k, v] of Object.entries(c)) o[k] = (o[k] || 0) + v; return o; };
export const tierCost = (tier) => sumCost(TIERS[tier].steps.map((s) => costOf(s[1])));

/* ---------------------------------------------------------------- the ground */
/* How uneven the ground may be. What matters is what the home stands on: the house's floor goes on the highest ground
   under it (out to 0.7 of the plot) and its stone plinth reaches 1.4 m down, so under it the ground may fall away no
   further than that; an igloo sits down into the snow over a buried course (0.7 m), so under its dome a little less (as before).
   The rest of the plot is yard, and may rise or fall gently on: so a broad ridge or a gentle hillside is fine, where
   the whole plot's highest and lowest points alone (as before 1.2) turned away anything but flat ground. */
export const UNEVEN = { house: { core: 1.3, plot: 2.6 }, igloo: { core: 0.8, plot: 1.6 } };
/** is a plot here inside the metasequoia avenue (its park: the path, its rows and lawns), which is kept open? */
export function inAvenue(x, z, r = 0) {
  const h = walkAt(x, z);
  return !!h && h.w.kind === 'sequoia' && h.d < h.w.K.half + r;
}
/** is the ground here fit for a plot? (height, biome and the avenue: what stands on it is checked by the caller)
 *  { ok, why, y }: y is where the floor goes (the highest ground under the cabin; the plinth reaches down to the rest) */
export function groundCheck(kind, x, z) {
  const R = PLOT_R[kind];
  let lo = Infinity, hi = -Infinity, core = -Infinity, coreLo = Infinity, wet = false, beach = false, snowy = 0, n = 0;
  for (const [rr, k] of [[0, 1], [0.35, 8], [0.7, 12], [1, 16]]) {
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2, px = x + Math.sin(a) * rr * R, pz = z + Math.cos(a) * rr * R;
      const s = sample(px, pz), b = biome(s);
      if (s.h < 0.6 || b === 'sea' || b === 'river') wet = true;
      else if (b === 'beach' || s.h < 2.4) beach = true;
      if (b === 'snow' || winterAt(px, pz) > 0.5) snowy++;
      lo = Math.min(lo, s.h); hi = Math.max(hi, s.h); n++;
      if (rr <= 0.7) { core = Math.max(core, s.h); coreLo = Math.min(coreLo, s.h); }
    }
  }
  // the house's floor on the highest ground under it (its stone plinth reaches 1.4 m down to the rest); an igloo
  // a little into the snow on its high side rather than standing off it on the low one (the ground under its dome)
  const y = kind === 'house' ? core : coreLo + (core - coreLo) * 0.3 - 0.02;
  if (inAvenue(x, z, R)) return { ok: false, why: 'Not in the metasequoia avenue', y };
  if (wet) return { ok: false, why: 'Too close to the water', y };
  if (beach) return { ok: false, why: 'Not on the beach', y };
  if (kind === 'igloo' && snowy < n * 0.8) return { ok: false, why: 'An igloo needs snow', y };
  const U = UNEVEN[kind] || UNEVEN.house;
  if (core - coreLo > U.core || hi - lo > U.plot) return { ok: false, why: 'Too steep here', y };
  return { ok: true, why: '', y };
}

/* ---------------------------------------------------------------- the house model's own layout (house.glb's frame:
   metres, y up, the door toward +z; the plot's middle at the origin) */
const DOOR = { x: 0.55, z: 2.2 };
const REST_AT = (tier) => (tier >= 2 ? { x: 0.55, z: 5.1 } : { x: 0.55, z: 3.2 });
const CHIMNEY_TOP = new THREE.Vector3(4.82, 5.35, -0.8);
/** solid circles of the house as built so far, in its own frame: [x, z, r, top (above the floor) | Infinity] */
const STAIR = [[4.1, 0.36], [4.3, 0.27], [4.5, 0.18], [4.7, 0.09]]; // the porch stair's rows: [z, top]
export function houseSolids(tier, stage) {
  const out = [];
  const has = (t, s) => tier > t || (tier === t && stage >= s);
  const wall = (x0, z0, x1, z1, r = 0.42, top = Infinity, step = 0.62) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step));
    for (let i = 0; i <= n; i++) out.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r, top]);
  };
  if (has(1, 1)) { // the plinth (and then the walls) round the cabin: once the roof is on, they reach up to it (so a
    // walker up on the roof is not pushed off it by the walls under it)
    const top = has(1, 4) ? 2.45 : Infinity;
    wall(-1.35, -2.2, 3.85, -2.2, 0.42, top); wall(-1.35, 2.2, 3.85, 2.2, 0.42, top); wall(-1.35, -2.2, -1.35, 2.2, 0.42, top); wall(3.85, -2.2, 3.85, 2.2, 0.42, top);
  }
  if (has(2, 1)) { // the porch deck: stand on it (0.45 up), and its steps up from the ground in the middle (tools/house.blend.py
    // t2_porch: two treads): for the walker a gentle stair of four, 9 cm each (a circle pushes you back from further off
    // than it holds you up, so no circle within reach may be a full step, 0.3 m, over the one you stand on)
    // (the deck's circles close enough that no gap is left between them to drop through: before, the middle of each
    // square of four was 0.57 m from them all, outside their 0.5 m, and you fell off the deck there)
    for (let x = -1.1; x <= 3.71; x += 0.6) for (const z of [2.65, 3.25, 3.85]) out.push([x, z, 0.45, 0.45]);
    for (const [z, top] of STAIR) for (const x of [0.12, 0.55, 0.98]) out.push([x, z, 0.3, top]);
  }
  if (has(2, 2)) for (const x of [-1.33, -0.35, 2.3, 3.83]) out.push([x, 3.98, 0.16, Infinity]);
  if (has(2, 4)) wall(4.1, -1.3, 5.05, -1.3, 0.45); // the chimney
  if (has(3, 1)) { wall(-4.35, -1.7, -1.35, -1.7); wall(-4.35, 1.9, -1.35, 1.9); wall(-4.35, -1.7, -4.35, 1.9); }
  if (has(3, 4)) for (const [x, z] of [[1.85, -3.1], [4.25, -3.1], [1.85, -4.4], [4.25, -4.4]]) out.push([x, z, 0.15, Infinity]);
  if (has(3, 4)) wall(2.1, -3.75, 4.0, -3.75, 0.55, 1.6);
  if (has(3, 5)) { wall(-5.15, -2.6, -5.15, 4.6, 0.12, 1.05, 0.45); wall(-5.15, 4.6, -1.55, 4.6, 0.12, 1.05, 0.45); }
  return out;
}

/** the porch steps on a plot whose ground falls away in front of them: steps on down to it, a stride each, so you walk
 *  up to the porch instead of jumping (world circles, like the house's own) */
export function porchSteps(rec, ground = (x, z) => sample(x, z).h) {
  const out = [];
  if (!(rec.tier > 2 || (rec.tier === 2 && rec.stage >= 1))) return out;
  const c = Math.cos(rec.face), s = Math.sin(rec.face), w = (lx, lz) => ({ x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c });
  let top = rec.y + STAIR[STAIR.length - 1][1];
  for (let k = 1, lz = STAIR[STAIR.length - 1][0] + 0.2; k <= 12; k++, lz += 0.2) {
    const p = w(0.55, lz), g = ground(p.x, p.z);
    if (top - g <= 0.18) break;
    top -= 0.09;
    for (const lx of [0.12, 0.55, 0.98]) out.push({ ...w(lx, lz), r: 0.3, top: Math.max(top, g), kind: 'house' });
  }
  return out;
}

/** the house's roofs, in its own frame: [x0, x1, z0, z1, underside y(x, z), thickness]. A jump stops under one; from
 *  the side one is a wall (no jumping in through the eaves), and from above you stand on it (physics.setRoofs) */
export function houseCeilings(tier, stage) {
  const out = [];
  const has = (t, s) => tier > t || (tier === t && stage >= s);
  if (has(1, 4)) out.push([-2.0, 4.5, -2.8, 2.8, (x, z) => 2.47 + 0.7 * Math.max(0, 2.74 - Math.abs(z)), 0.34]); // the cabin's roof, ridge along x
  if (has(2, 3)) out.push([-1.78, 4.28, 1.9, 4.34, (x, z) => 3.09 - 0.31 * (z - 1.88), 0.24]);                   // the porch roof
  if (has(3, 3)) out.push([-4.84, -1.35, -2.0, 2.1, (x) => 2.69 - 0.22 * (-1.35 - x), 0.24]);                     // the wing's lean-to
  if (has(3, 4)) out.push([1.55, 4.49, -4.75, -2.75, () => 2.1, 0.2]);                                            // the woodshed
  return out;
}

/* ---------------------------------------------------------------- bits drawn here */
/** empty a home's group, letting go of what was made for it alone (the house model's own pieces, shared with the
 *  loaded file, are kept) */
function clearGroup(g) {
  while (g.children.length) {
    const c = g.children[0]; g.remove(c);
    if (c.userData.tpl) continue;
    c.traverse((o) => {
      if (o.geometry && o.geometry !== STAKE_GEO && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.isSprite) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
  }
}
function nameTag(text) {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 64;
  const c = cv.getContext('2d');
  c.font = '600 30px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const w = Math.min(304, c.measureText(text).width + 28);
  c.fillStyle = 'rgba(12,14,16,.55)';
  c.beginPath(); if (c.roundRect) c.roundRect(160 - w / 2, 10, w, 44, 22); else c.rect(160 - w / 2, 10, w, 44); c.fill();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 160, 33, 290);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.1, 0.42, 1); sp.renderOrder = 3; sp.name = 'nameTag';
  return sp;
}
const STAKE_GEO = typeof document !== 'undefined' ? new THREE.CylinderGeometry(0.035, 0.045, 0.9, 5) : null;
const SILL_MAT = typeof document !== 'undefined' ? new THREE.MeshLambertMaterial({ color: 0x3a2618 }) : null; // (the house: what fills its gaps, dark wood mostly out of sight)
const WOOD_MAT = new THREE.MeshLambertMaterial({ color: 0x8a6a48 });
const ROPE_MAT = new THREE.MeshLambertMaterial({ color: 0xe9dfc4, emissive: 0x2a241a });
/** stakes round a plot with a rope between them, standing on the ground wherever it is */
function plotRing(x, z, R, n, mat = null) {
  const g = new THREE.Group(); g.name = 'plotRing';
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R, y = sample(px, pz).h;
    const s = new THREE.Mesh(STAKE_GEO, mat || WOOD_MAT); s.position.set(px, y + 0.4, pz); s.rotation.z = (i % 3 - 1) * 0.06; g.add(s);
    pts.push(new THREE.Vector3(px, y + 0.72, pz));
  }
  pts.push(pts[0].clone());
  // the rope sags a little between stakes
  const rope = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1];
    for (let k = 0; k < 4; k++) { const t = k / 4; rope.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.12, 0))); }
  }
  rope.push(rope[0].clone());
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope, true), n * 4, 0.018, 4, true), mat || ROPE_MAT);
  g.add(tube);
  return g;
}

/** a copy's attributes as plain floats (packed files store them quantized, each primitive its own way), every copy
 *  with the same four (white where a part has no colours, a part without UVs at 0,0), so all of a material's merge */
function floatGeo(src, matrix) {
  const pos = src.attributes.position;
  if (!pos) return null;
  const g = new THREE.BufferGeometry(), n = pos.count;
  for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const a = src.attributes[name], out = new Float32Array(n * k);
    if (a) for (let i = 0; i < n; i++) { out[i * k] = a.getX(i); out[i * k + 1] = a.getY(i); if (k > 2) out[i * k + 2] = a.getZ(i); } // (rgba keeps rgb)
    else if (name === 'color') out.fill(1);
    g.setAttribute(name, new THREE.BufferAttribute(out, k));
  }
  g.setIndex(src.index ? Array.from(src.index.array) : null);
  if (!src.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(matrix);
  return g;
}

/* ---------------------------------------------------------------- the homes */
/**
 * deps: scene, world (ChunkManager: hideTreesNear, treesWithin, treeAt), P, progress, fx, sfx, build (the work gauge),
 *   blocked(x, z, r) → why | null   the world's own places a plot must keep clear of (main.js)
 *   onSave(kind, rec | null)         your house or igloo changed (or came down): to the server and the players nearby
 *   night() → 0..1                    for lit windows and the doorway glow
 *   tentAt() → { x, z } | null        your tent (a plot can't go over it)
 */
/** the rooms a house closes in at a tier and step (its own frame): no way out of these once the walls are up */
function enclosures(tier, stage) {
  const has = (t, s) => tier > t || (tier === t && stage >= s), out = [];
  if (has(1, 1)) out.push([-1.35, -2.2, 3.85, 2.2]);   // the cabin
  if (has(3, 1)) out.push([-4.35, -1.7, -1.35, 1.9]);  // the wing
  return out;
}
export function createHomes({ scene, world, P, progress, fx, sfx = null, build = null, blocked = () => null, onSave = () => {}, night = () => 0, tentAt = () => null, me = () => '', moveTo = null, worldTime = () => 0.5 }) {
  const group = new THREE.Group(); group.name = 'homes';
  scene.add(group);
  const mine = { house: null, igloo: null };     // { kind, x, y, z, face, tier, stage, cut: [], shape, g, solids }
  const others = new Map();                       // key → { kind, x, y, z, face, tier, stage, shape, name, g, solids }
  let placing = null;                             // { kind, x, z, face, y, ok, why, g, trees }
  let job = null;                                 // a house step being raised: { rec, tier, step, nodes, t }
  let restPhase = '', resting = 0, restRec = null, swingT = 0, smokeT = 0;
  const fadeEl = typeof document !== 'undefined' ? document.getElementById('fade') : null;
  const treeBuf = [];
  const markers = [];                             // amber rings at the foot of trees still on your plot
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.85, depthWrite: false });

  /* ---------- the house model, staged ---------- */
  const partOf = (name) => { const m = /^T(\d)S(\d)_/.exec(name || ''); return m ? { t: +m[1], s: +m[2], x1: /_x1$/.test(name) } : null; };
  function houseParts(inst) {
    const parts = [];
    inst.traverse((o) => { const p = partOf(o.name); if (p && !partOf(o.parent && o.parent.name)) parts.push({ o, ...p }); });
    parts.sort((a, b) => (a.t - b.t) || (a.s - b.s) || (a.o.name < b.o.name ? -1 : 1));
    return parts;
  }
  const shown = (p, tier, stage) => (p.t < tier || (p.t === tier && p.s <= stage)) && !(p.x1 && (tier > 2 || (tier === 2 && stage >= 5)));
  /** the house as far as it is built: one mesh per material (quick to draw), the pieces of a step still to come kept
   *  apart and hidden (they go up one by one as you work) */
  function dressHouse(rec) {
    const g = rec.g;
    clearGroup(g);
    if (rec.tier === 1 && rec.stage === 0) dressPlot(rec); else dropRing(rec);
    const inst = models.make('house', { raw: true });
    if (!inst) { // the model is still on its way: its stakes and name meanwhile (update() dresses it once it is in)
      rec.dressed = false;
      if (!(rec.tier === 1 && rec.stage === 0)) dressPlot(rec);
      return;
    }
    rec.dressed = true;
    inst.updateMatrixWorld(true);
    const parts = houseParts(inst);
    const byMat = new Map(), next = [];
    const rootInv = new THREE.Matrix4().copy(inst.matrixWorld).invert();
    for (const p of parts) {
      if (shown(p, rec.tier, rec.stage)) {
        p.o.traverse((m) => {
          if (!m.isMesh) return;
          const geo = floatGeo(m.geometry, new THREE.Matrix4().multiplyMatrices(rootInv, m.matrixWorld));
          if (!geo) return;
          const key = m.material.uuid;
          if (!byMat.has(key)) byMat.set(key, { mat: m.material, geos: [] });
          byMat.get(key).geos.push(geo);
        });
      } else if (p.t === rec.tier && p.s === rec.stage + 1) next.push(p);
    }
    for (const { mat, geos } of byMat.values()) {
      const flat = geos.some((q) => !q.index); // (merged all indexed, or all not)
      const list = flat ? geos.map((q) => (q.index ? q.toNonIndexed() : q)) : geos;
      const merged = mergeGeometries(list, false);
      for (const q of new Set([...geos, ...list])) q.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
    // the shakes and boards are single sheets: drawn from both sides, or the roof shows the sky through it from above
    // (the shakes lap, but the deck under them faced only down) and from inside
    for (const { mat } of byMat.values()) if (/_vc$/.test(mat.name || '')) mat.side = THREE.DoubleSide;
    // what the model leaves open, closed: under the bottom logs on the plinth (the gable walls' first logs ride half a
    // log up, as notched logs do), and behind the door's boards
    if (rec.tier > 1 || rec.stage >= 2) {
      const geos = [];
      const box = (x0, x1, y0, y1, z0, z1) => { const q = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); q.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); geos.push(q); };
      box(-1.58, -1.22, 0.44, 0.74, -2.2, 2.2); box(3.72, 4.08, 0.44, 0.74, -2.2, 2.2);  // the gable walls
      box(-1.4, 3.9, 0.44, 0.58, -2.36, -2.04);                                          // the back wall
      box(-1.4, 0.12, 0.44, 0.58, 2.04, 2.36); box(0.98, 3.9, 0.44, 0.58, 2.04, 2.36);   // the front, either side of the door
      if (rec.tier > 1 || rec.stage >= 5) box(0.15, 0.95, 0.46, 2.36, 2.09, 2.12);       // behind the door
      const fill = new THREE.Mesh(mergeGeometries(geos, false), SILL_MAT); fill.castShadow = fill.receiveShadow = true;
      geos.forEach((q) => q.dispose()); g.add(fill);
    }
    // the next step's pieces, waiting (shown as the work goes on)
    rec.next = [];
    for (const p of next) { p.o.removeFromParent(); p.o.visible = false; p.o.userData.y0 = p.o.position.y; p.o.userData.tpl = true; g.add(p.o); rec.next.push(p.o); }
    if (!(rec.tier === 1 && rec.stage === 0)) {
      const tag = nameTag(rec.own ? tt('{name}\'s house', { name: me() || tt('Me') }) : tt('{name}\'s house', { name: rec.name || tt('Someone') }));
      tag.position.set(1.2, 6.3, 0); g.add(tag);
    }
  }
  function placeGroup(rec) {
    rec.g.position.set(rec.x, rec.y, rec.z);
    rec.g.rotation.y = rec.face;
  }
  /** a plot not built on yet: its stakes, its rope, a little board with the owner's name */
  function dropRing(rec) {
    if (!rec.ring) return;
    group.remove(rec.ring); rec.ring.traverse((o) => { if (o.isMesh && o.geometry !== STAKE_GEO) o.geometry.dispose(); }); rec.ring = null;
  }
  function dressPlot(rec) {
    const g = rec.g;
    dropRing(rec);
    rec.ring = plotRing(rec.x, rec.z, PLOT_R[rec.kind] - 0.3, rec.kind === 'house' ? 22 : 12);
    group.add(rec.ring);
    const tag = nameTag(rec.own ? tt('Your plot') : tt('{name}\'s plot', { name: rec.name || tt('Someone') }));
    tag.position.set(0, 1.9, 0); g.add(tag);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), WOOD_MAT); post.position.set(0, 0.75, 0); g.add(post);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.05), WOOD_MAT); board.position.set(0, 1.35, 0.06); g.add(board);
  }
  function dressIgloo(rec) {
    const g = rec.g;
    clearGroup(g); rec.glow = rec.pennant = null;
    const blocks = decodeBlocks(rec.shape);
    if (!blocks.length) { dressPlot(rec); return; }
    dropRing(rec);
    const ig = buildIglooFree(blocks, { done: rec.kind === 'igloo' && !!rec.done, entrance: hasEntrance(rec.shape), footing: true });
    // a cutaway for when you're inside: everything above head height clipped off (world-space plane, its height set
    // each frame by update: far up while you're outside, so nothing is cut)
    rec.clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    ig.traverse((o) => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.clippingPlanes = [rec.clipPlane]; } });
    rec.winMat = ig.userData.windows ? ig.userData.windows.material : null;
    g.add(ig); rec.glow = ig.userData.glow || null; rec.pennant = ig.getObjectByName('pennant');
    let top = 0; for (const b of blocks) top = Math.max(top, b.y + 0.45);
    const tag = nameTag(rec.own ? tt('{name}\'s igloo', { name: me() || tt('Me') }) : tt('{name}\'s igloo', { name: rec.name || tt('Someone') }));
    tag.position.set(0, top + 0.9, 0); g.add(tag);
  }
  function dress(rec) {
    if (!rec.g) { rec.g = new THREE.Group(); group.add(rec.g); }
    placeGroup(rec);
    if (rec.kind === 'house') dressHouse(rec);
    else dressIgloo(rec);
    rec.solids = solidsOf(rec);
    rec.ceils = rec.kind === 'house' ? houseCeilings(rec.tier, rec.stage) : null;
  }
  function solidsOf(rec) {
    const c = Math.cos(rec.face), s = Math.sin(rec.face);
    const w = (lx, lz) => ({ x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c });
    if (rec.kind === 'house') {
      if (rec.tier === 1 && rec.stage === 0) return [];
      return houseSolids(rec.tier, rec.stage).map(([lx, lz, r, top]) => ({ ...w(lx, lz), r, top: rec.y + top, kind: 'house' })).concat(porchSteps(rec));
    }
    return iglooSolids(decodeBlocks(rec.shape), { entrance: hasEntrance(rec.shape) }).map((q) => ({ ...w(q.x, q.z), r: q.r, top: Infinity, kind: 'igloo' }));
  }
  function drop(rec) {
    if (!rec) return;
    if (rec.kind === 'house') cabin.forget(rec);
    dropRing(rec);
    if (rec.g) { group.remove(rec.g); clearGroup(rec.g); rec.g = null; }
  }

  /* ---------- trees on your plots ---------- */
  /** keep a felled tree on your plot down (felled for good, until the plot is given up) */
  function hold(rec, key) {
    felled.set(key, Infinity);
    if (!rec.cut.includes(key)) { rec.cut.push(key); progress.touch(); }
  }
  function onFelled(tree) {
    for (const rec of [mine.house, mine.igloo]) {
      if (rec && Math.hypot(tree.x - rec.x, tree.z - rec.z) <= PLOT_R[rec.kind]) { hold(rec, tree.key); markTrees(); }
    }
  }
  /** after a load, and as ground comes in: your plots' felled trees stay down; everyone else's plots are clear */
  function keepClear() {
    for (const rec of [mine.house, mine.igloo]) {
      if (!rec) continue;
      for (const key of rec.cut) {
        if (felled.get(key) !== Infinity) felled.set(key, Infinity);
        const t = world.treeAt && world.treeAt(key);
        if (t && !t.hidden) { t.hidden = true; poseTree(t, 0, 0, 1, 0); }
      }
      // a tree felled here before the plot was claimed (growing back) is kept down too
      for (const [key] of felled) {
        if (felled.get(key) === Infinity) continue;
        const t = world.treeAt && world.treeAt(key);
        if (t && Math.hypot(t.x - rec.x, t.z - rec.z) <= PLOT_R[rec.kind]) hold(rec, key);
      }
    }
    for (const o of others.values()) {
      if (Math.abs(o.x - P.x) > 220 || Math.abs(o.z - P.z) > 220) continue;
      const built = o.kind === 'house' ? (o.tier > 1 || o.stage > 0) : blockCount(o.shape) > 0;
      if (built && world.hideTreesNear) world.hideTreesNear(o.x, o.z, PLOT_R[o.kind]);
    }
  }
  /** trees still standing on a plot */
  const standing = (rec) => (world.treesWithin ? world.treesWithin(rec.x, rec.z, PLOT_R[rec.kind], treeBuf).length : 0);
  /** amber rings round the trees you still have to fell on your plot */
  function markTrees() {
    const want = [];
    const plotRecs = placing ? [placing] : [mine.house, mine.igloo].filter((r) => r && needsClearing(r));
    for (const r of plotRecs) if (world.treesWithin) for (const t of world.treesWithin(r.x, r.z, PLOT_R[r.kind], [])) want.push(t);
    while (markers.length < want.length) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 28), markerMat); m.rotation.x = Math.PI / 2; group.add(m); markers.push(m);
    }
    markers.forEach((m, i) => { const t = want[i]; m.visible = !!t; if (t) { m.position.set(t.x, t.y + 0.15, t.z); m.scale.setScalar(Math.max(0.7, t.sc || 1)); } });
  }
  const needsClearing = (rec) => (rec.kind === 'house' ? rec.tier === 1 && rec.stage === 0 : !rec.done);

  /* ---------- choosing a plot ---------- */
  const R_AHEAD = { house: HOUSE_R + 1.2, igloo: IGLOO_R + 0.8 };
  /** what stands in the way of a plot here (beyond the ground itself) */
  function clash(kind, x, z) {
    const R = PLOT_R[kind];
    for (const k of ['house', 'igloo']) {
      const r = mine[k];
      if (r && k !== kind && Math.hypot(r.x - x, r.z - z) < R + PLOT_R[k] + 0.5) return k === 'house' ? 'Too close to your house' : 'Too close to your igloo';
    }
    for (const o of others.values()) if (Math.hypot(o.x - x, o.z - z) < R + PLOT_R[o.kind] + 0.5) return 'Someone else\'s plot is here';
    const t = tentAt();
    if (t && Math.hypot(t.x - x, t.z - z) < R + 2.2) return 'Your tent is in the way';
    return blocked(x, z, R);
  }
  function checkPlot(kind, x, z) {
    const why = clash(kind, x, z); // (someone's home, or the world's own places, first: the likelier thing to say)
    if (why) return { ok: false, why };
    return groundCheck(kind, x, z);
  }
  function startPlacing(kind) {
    if (job || restPhase) return false;
    if (mine[kind]) return false;
    if (P.swim || !P.grounded) { progress.toast('Home', tt('Stand on dry land first'), ''); return false; }
    if (kind === 'igloo' && !(biome(sample(P.x, P.z)) === 'snow' || winterAt(P.x, P.z) > 0.5)) {
      progress.toast('Igloo', tt('An igloo needs snow'), tt('Go where the ground is white: round the meeting camps in winter, or high on the peaks'));
      return false;
    }
    const g = new THREE.Group(); group.add(g);
    placing = { kind, x: P.x, z: P.z, face: 0, y: 0, ok: false, why: '', g, at: '' };
    updatePlacing(true);
    progress.toast(kind === 'house' ? 'House' : 'Igloo', tt('Choose your plot'), tt('Walk to move it · the stakes turn green where it can go'));
    return true;
  }
  function cancelPlacing() {
    if (!placing) return;
    group.remove(placing.g); placing = null; markTrees();
  }
  const OKC = new THREE.MeshLambertMaterial({ color: 0x8fdc6e, emissive: 0x1c3a10 }), BADC = new THREE.MeshLambertMaterial({ color: 0xe35a3f, emissive: 0x3a120a });
  function updatePlacing(force = false) {
    const pl = placing, d = R_AHEAD[pl.kind];
    const x = P.x + Math.sin(P.face) * d, z = P.z + Math.cos(P.face) * d;
    const at = `${Math.round(x * 2)},${Math.round(z * 2)}`;
    if (!force && at === pl.at) return;
    pl.at = at; pl.x = x; pl.z = z; pl.face = P.face + Math.PI;
    const c = checkPlot(pl.kind, x, z);
    pl.ok = c.ok; pl.why = c.why || ''; pl.y = c.y ?? sample(x, z).h;
    while (pl.g.children.length) { const c = pl.g.children[0]; pl.g.remove(c); c.traverse((o) => { if (o.isMesh && o.geometry !== STAKE_GEO) o.geometry.dispose(); }); }
    pl.g.add(plotRing(x, z, PLOT_R[pl.kind] - 0.3, pl.kind === 'house' ? 22 : 12, pl.ok ? OKC : BADC));
    markTrees();
  }
  /** claim the plot under the stakes: kept in the save and on the server */
  function claim() {
    const pl = placing;
    if (!pl || !pl.ok) { if (pl) progress.toast('Home', tt(pl.why || 'Not here'), ''); return false; }
    cancelPlacing();
    const rec = { kind: pl.kind, x: +pl.x.toFixed(2), z: +pl.z.toFixed(2), y: +pl.y.toFixed(3), face: +pl.face.toFixed(3), tier: 1, stage: 0, cut: [], shape: '0', done: false, own: true };
    mine[rec.kind] = rec;
    save(rec);
    dress(rec);
    keepClear();
    markTrees();
    const left = standing(rec);
    progress.toast(rec.kind === 'house' ? 'House' : 'Igloo', tt('Plot claimed'), left ? tt('Fell the {n} trees on it (they stay down while your home stands)', { n: left }) : tt(rec.kind === 'house' ? 'Now build: walk up to it' : 'Now build your igloo: walk up to it'));
    progress.gain(5);
    return true;
  }
  /** into the save (its list of felled trees is the very one the plot keeps, so a tree felled later is saved too) */
  function keep(rec) {
    const { kind, x, y, z, face, tier, stage, cut, shape, done } = rec;
    progress.state[kind] = { x, y, z, face, tier, stage, cut, shape, done };
    progress.touch();
  }
  function save(rec) {
    keep(rec);
    onSave(rec.kind, rec);
  }

  /* ---------- raising the house ---------- */
  function nextStep() {
    const rec = mine.house;
    if (!rec || rec.stage >= 5) return null;
    const [label, cost] = TIERS[rec.tier].steps[rec.stage];
    return { label, cost: costOf(cost), n: rec.stage + 1, tier: rec.tier };
  }
  const has = (cost) => Object.entries(cost).every(([k, v]) => progress.count(k) >= v);
  function buildStep() {
    const rec = mine.house, st = nextStep();
    if (!rec || !st || job || restPhase) return false;
    if (needsClearing(rec)) {
      const n = standing(rec);
      if (n) { progress.toast('House', tt('Clear your plot first'), tt('{n} trees still stand on it', { n })); markTrees(); return false; }
    }
    if (!has(st.cost)) { progress.toast('House', tt('Not enough materials'), costText(st.cost) + ' · ' + Object.keys(st.cost).map((k) => `${tt(STUFF[k])} ${progress.count(k)}`).join(' · ')); return false; }
    if (!rec.dressed || !rec.next) { dress(rec); if (!rec.dressed) { progress.toast('House', tt('One moment'), tt('The house is still loading')); return false; } }
    const nodes = rec.next || [];
    // standing where the walls will go: out to the doorstep first, to work from there
    { const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = P.x - rec.x, dz = P.z - rec.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (lx > -4.9 && lx < 4.4 && lz > -2.8 && lz < 2.8) letOut(rec); }
    P.face = Math.atan2(rec.x - P.x, rec.z - P.z); P.vx = P.vz = 0;
    const ok = build && build.start ? build.start({
      label: tt(st.label), secs: STEP_SECS,
      done: () => finishStep(rec, st),
      onCancel: () => { for (const o of nodes) { o.visible = false; o.position.y = o.userData.y0 || 0; } job = null; },
    }) : (finishStep(rec, st), false);
    if (ok) { build.anchor(P.x, P.z); job = { rec, st, nodes, t: 0 }; swingT = 0; }
    return ok;
  }
  function finishStep(rec, st) {
    job = null;
    for (const [k, v] of Object.entries(st.cost)) progress.takeItem(k, v);
    rec.stage = st.n;
    save(rec);
    dress(rec);
    const T = TIERS[rec.tier];
    if (rec.stage >= 5) {
      progress.toast('House', tt(rec.tier === 1 ? 'Your log cabin is built!' : rec.tier === 2 ? 'The porch and the chimney are done!' : 'Your homestead is complete!'), tt('Rest at its door · travel back to it from anywhere'));
      progress.gain(40 * rec.tier);
      fx.smoke(rec.x, rec.y + 0.4, rec.z, 8);
    } else {
      progress.toast('House', tt(st.label), tt('{tier} · step {n} of 5', { tier: tt(T.name), n: rec.stage }));
      progress.gain(8);
    }
    return true;
  }
  /** the next tier (when the one before is done): its first step begins at the plot */
  function upgrade() {
    const rec = mine.house;
    if (!rec || rec.stage < 5 || rec.tier >= 3) return false;
    rec.tier += 1; rec.stage = 0;
    save(rec); dress(rec);
    progress.toast('House', tt(TIERS[rec.tier].name), FREE_BUILD ? tt('Build it step by step at the house') : tt('Build it step by step at the house · {cost} in all', { cost: costText(tierCost(rec.tier)) }));
    return true;
  }
  /** take it down: the pieces sink away, the plot's trees grow again, a part of what it took comes back */
  /** the home goes: it sinks away in a cloud of dust, and the plot's trees grow again one after another */
  function takeAway(rec) {
    dropRing(rec);
    if (rec.g) {
      const g = rec.g; rec.g = null;
      const t0 = performance.now();
      (function sink() {
        const k = Math.min(1, (performance.now() - t0) / 1400);
        g.position.y = rec.y - k * k * 6; g.scale.setScalar(1 - k * 0.15);
        if (k < 1) requestAnimationFrame(sink); else { group.remove(g); clearGroup(g); }
      })();
      const R = PLOT_R[rec.kind] * 0.8;
      for (let i = 0; i < 6; i++) fx.smoke(rec.x + (Math.random() - 0.5) * R, rec.y + 0.5, rec.z + (Math.random() - 0.5) * R, 6);
    }
    const now = performance.now();
    rec.cut.forEach((key, i) => felled.set(key, now + 800 + i * 220)); // the trees come back, one after another
    mine[rec.kind] = null;
    progress.state[rec.kind] = null; progress.touch();
    markTrees();
  }
  /** what has gone into the house so far */
  const spentOn = (rec) => (rec.kind !== 'house' ? {} : sumCost([...TIERS.slice(1, rec.tier).flatMap((T) => T.steps.map((s) => costOf(s[1]))), ...TIERS[rec.tier].steps.slice(0, rec.stage).map((s) => costOf(s[1]))]));
  /** give back a share of it (half when you take it down yourself, all of it when the plot turns out to be taken) */
  function refund(rec, share) {
    const back = {};
    for (const [k, v] of Object.entries(spentOn(rec))) { const b = Math.floor(v * share); if (b) { back[k] = b; progress.addItem(k, b); } }
    return back;
  }
  function demolish(kind) {
    const rec = mine[kind];
    if (!rec || job || restPhase) return false;
    takeAway(rec);
    const back = refund(rec, 0.5);
    onSave(kind, null, rec);
    progress.toast(kind === 'house' ? 'House' : 'Igloo', tt(kind === 'house' ? 'Your house is taken down' : 'Your igloo is taken down'),
      Object.keys(back).length ? tt('{stuff} back in your bag · the trees will grow again', { stuff: costText(back) }) : tt('The trees will grow again'));
    return true;
  }
  /** the server says someone else's home was there first: the plot is let go, and all that went into it comes back */
  function lose(kind) {
    const rec = mine[kind];
    if (!rec) return false;
    if (job && job.rec === rec && build && build.cancel) build.cancel('');
    takeAway(rec);
    const back = refund(rec, 1);
    progress.toast(kind === 'house' ? 'House' : 'Igloo', tt('Someone else has a home here'),
      Object.keys(back).length ? tt('Your plot was let go · {stuff} back in your bag', { stuff: costText(back) }) : tt('Your plot was let go · choose another spot'));
    return true;
  }

  /* ---------- the igloo (its game is igloo.js) ---------- */
  function setIglooShape(shape, done) {
    const rec = mine.igloo;
    if (!rec) return;
    const was = rec.done;
    rec.shape = shape; rec.done = !!done && enclosure(decodeBlocks(shape)).closed;
    save(rec); dress(rec); markTrees();
    if (rec.done && !was) {
      progress.toast('Igloo', tt('Your igloo is built!'), tt('Rest inside · travel back to it from anywhere'));
      progress.gain(30);
      for (let i = 0; i < 5; i++) fx.smoke(rec.x + (Math.random() - 0.5) * 3, rec.y + 0.3, rec.z + (Math.random() - 0.5) * 3, 3);
    }
  }
  /** a block laid or lifted in the game: kept in the save straight away (the world and the server hear when it closes) */
  function noteIglooShape(shape) {
    const rec = mine.igloo;
    if (!rec) return;
    rec.shape = shape;
    const s = progress.state.igloo;
    if (s) { s.shape = shape; progress.touch(); }
  }

  /* ---------- resting at home ---------- */
  function restAt(rec) {
    if (rec.kind === 'house') return REST_AT(rec.tier);
    const bl = decodeBlocks(rec.shape);
    return { x: 0, z: hasEntrance(rec.shape) ? entranceSpan(bl).front + 0.6 : iglooExtent(bl).door + 0.9 };
  }
  function worldOf(rec, l) {
    const c = Math.cos(rec.face), s = Math.sin(rec.face);
    return { x: rec.x + l.x * c + l.z * s, z: rec.z - l.x * s + l.z * c };
  }
  function rest(kind) {
    const rec = mine[kind];
    if (!rec || restPhase || job) return false;
    const left = (progress.state.homeRestAt || 0) + REST_MS - Date.now();
    if (left > 0) { progress.toast('Home', tt("You're already rested"), tt('Rest again in {n} min', { n: Math.ceil(left / 60000) })); return false; }
    P.vx = P.vz = 0;
    const d = worldOf(rec, rec.kind === 'house' ? DOOR : { x: 0, z: 0 });
    P.face = Math.atan2(d.x - P.x, d.z - P.z);
    restPhase = 'down'; resting = 0; restRec = rec;
    return true;
  }
  const REST_POSE = { drop: -0.72, back: -0.28, lean: 0.12, twist: 0, legL: -1.9, legR: -1.75, kneeL: 1.45, kneeR: 1.4, armLX: -0.75, armRX: -0.75, armLZ: 0.12, armRZ: -0.12, elbowL: -0.6, elbowR: -0.6, headX: 0.2 };

  /* ---------- the rest of the world's homes ---------- */
  const keyOf = (r) => `${r.kind}:${Math.round(r.x * 4)},${Math.round(r.z * 4)}`;
  /** one of someone else's (from the server, or a player nearby saying so): { kind, x, z, face, tier, stage, shape,
   *  name, owner (their account, or player id) } */
  function showOther(r) {
    if (!r || !PLOT_R[r.kind] || !Number.isFinite(r.x) || !Number.isFinite(r.z)) return;
    // yours come from your own save, not from the server
    for (const k of ['house', 'igloo']) if (mine[k] && Math.hypot(mine[k].x - r.x, mine[k].z - r.z) < 0.5) return;
    const key = keyOf(r), old = others.get(key);
    // the same player's other one of this kind (they took it down and built again elsewhere): that one is gone
    if (r.owner) for (const [k, o] of others) if (k !== key && o.kind === r.kind && o.owner === r.owner) { drop(o); others.delete(k); }
    const rec = {
      kind: r.kind, x: r.x, z: r.z, face: Number(r.face) || 0, tier: Math.max(1, Math.min(3, Math.round(r.tier) || 1)), stage: Math.max(0, Math.min(5, Math.round(r.stage) || 0)),
      shape: typeof r.shape === 'string' && SHAPE_RE.test(r.shape) ? r.shape : '0', name: String(r.name || '').slice(0, 24), owner: r.owner || (old && old.owner) || '', own: false,
    };
    rec.y = groundCheck(rec.kind, rec.x, rec.z).y;
    if (old && old.tier === rec.tier && old.stage === rec.stage && old.shape === rec.shape && old.name === rec.name && Math.abs(old.face - rec.face) < 1e-3) return;
    if (old) { rec.g = old.g; rec.ring = old.ring; rec.fromDb = old.fromDb; }
    others.set(key, rec);
    dress(rec);
  }
  /** someone's home taken down (only its owner can say so: `by` is who says it) */
  function hideOther(kind, x, z, by = null) {
    const key = keyOf({ kind, x, z }), o = others.get(key);
    if (!o || (by !== null && o.owner && o.owner !== by)) return;
    drop(o); others.delete(key);
  }
  /** what the server has in a box round you: new ones shown, changed ones redrawn, and (when the answer held every
   *  home in the box) the ones no longer there taken away */
  function sync(rows, box, full) {
    if (!Array.isArray(rows)) return;
    const seen = new Set();
    for (const r of rows) { if (r.mine) continue; showOther(r); seen.add(keyOf(r)); }
    if (!full || !box) return;
    const [bx, bz, half] = box;
    for (const [k, o] of others) {
      if (seen.has(k) || !o.fromDb) continue;
      if (Math.abs(o.x - bx) < half && Math.abs(o.z - bz) < half) { drop(o); others.delete(k); }
    }
    for (const r of rows) { const o = others.get(keyOf(r)); if (o) o.fromDb = true; }
  }
  /** forget the ones far away */
  function prune(px, pz, far = 900) {
    for (const [k, o] of others) if (Math.hypot(o.x - px, o.z - pz) > far) { drop(o); others.delete(k); }
  }

  function restoreMine() {
    for (const kind of ['house', 'igloo']) {
      const s = progress.state[kind];
      if (!s || mine[kind] || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
      const rec = { kind, x: s.x, y: s.y, z: s.z, face: Number(s.face) || 0, tier: s.tier || 1, stage: s.stage || 0, cut: Array.isArray(s.cut) ? s.cut.filter((k) => typeof k === 'string').slice(0, 400) : [], shape: s.shape || '0', done: !!s.done, own: true };
      if (!Number.isFinite(rec.y)) rec.y = groundCheck(kind, rec.x, rec.z).y;
      mine[kind] = rec;
      keep(rec);
      // someone else's drawn there (the server's copy of this one, from before it was yours to load): yours now
      for (const [k, o] of others) if (o.kind === kind && Math.hypot(o.x - rec.x, o.z - rec.z) < 0.5) { drop(o); others.delete(k); }
      dress(rec);
    }
    keepClear(); markTrees();
  }

  /* ---------- per frame ---------- */
  let clearT = 0, dressT = 0;
  const tmpV = new THREE.Vector3();
  /** is the walker shut inside a house (walls raised round where they stood)? → that house, or null */
  function shutIn() {
    for (const rec of [mine.house, ...others.values()]) {
      if (!rec || rec.kind !== 'house' || Math.abs(rec.x - P.x) > 9 || Math.abs(rec.z - P.z) > 9) continue;
      if (rec === cabin.inside) continue; // (gone in by its door)
      const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = P.x - rec.x, dz = P.z - rec.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c; // (the inverse of worldOf)
      if (enclosures(rec.tier, rec.stage).some(([x0, z0, x1, z1]) => lx > x0 && lx < x1 && lz > z0 && lz < z1)) return rec;
    }
    return null;
  }
  /** out of it: to the doorstep, facing the door */
  function letOut(rec) {
    const r = worldOf(rec, { x: restAt(rec).x, z: restAt(rec).z + 0.8 }), face = Math.atan2(rec.x - r.x, rec.z - r.z);
    if (moveTo) moveTo(r.x, r.z, face); else { P.x = r.x; P.z = r.z; P.face = face; }
    P.vx = P.vz = 0;
    fx.smoke(r.x, rec.y + 0.3, r.z, 3);
  }
  let shutT = 0;
  function update(dt, now) {
    if (placing) updatePlacing();
    if ((shutT -= dt) <= 0) { shutT = 0.25; if (!restPhase) { const rec = shutIn(); if (rec) letOut(rec); } }
    if ((clearT -= dt) <= 0) { clearT = 1.2; keepClear(); if (mine.house && needsClearing(mine.house) || mine.igloo && needsClearing(mine.igloo)) markTrees(); }
    // houses drawn before their model arrived get dressed once it is in
    if ((dressT -= dt) <= 0) {
      dressT = 0.8;
      for (const rec of [mine.house, mine.igloo, ...others.values()]) if (rec && rec.kind === 'house' && !(rec.tier === 1 && rec.stage === 0) && !rec.dressed && models.has('house')) dress(rec);
    }
    // windows warm at night; the doorway of an igloo glows; smoke from a finished chimney
    const nt = night();
    { const w = windowMat().emissive; w.setRGB(0.04 + 0.6 * nt, 0.08 + 0.34 * nt, 0.12 + 0.04 * nt); } // (ice windows: clear by day, lamp-lit at night)
    // inside an igloo: a room of its own (main.js cuts to a close camera in it): whole, lamp-lit
    inIgloo = null;
    for (const rec of [mine.igloo, ...others.values()]) {
      if (!rec || rec.kind !== 'igloo' || !rec.clipPlane) continue;
      if (rec.winMat) rec.winMat.emissive.copy(windowMat().emissive);
      if (insideOf(rec, P.x, P.z)) inIgloo = rec;
      rec.clipPlane.constant = 1e6;
    }
    const cabinPose = cabin.update(dt, now, houses());
    if (inIgloo) roomLight.position.set(inIgloo.x, inIgloo.y + Math.min(2.2, inIgloo._in.r * 0.6), inIgloo.z);
    else if (cabin.placed) { const l = cabin.lightAt(); roomLight.position.set(l.x, l.y, l.z); }
    roomK += ((inIgloo || cabin.placed ? 1 : 0) - roomK) * Math.min(1, dt * 4);
    roomLight.distance = inIgloo ? 9 : 20; // (the house's hall: a lamp over wherever you are)
    roomLight.intensity = roomK * (inIgloo ? 3.5 + 5 * nt : cabin.lightK * (2.0 + 3.8 * nt));
    roomLight.visible = roomK > 0.01;
    for (const rec of [mine.house, mine.igloo, ...others.values()]) {
      if (!rec || !rec.g) continue;
      if (rec.kind === 'igloo' && rec.glow) rec.glow.material.opacity = 0.55 * nt;
      if (rec.kind === 'igloo' && rec.pennant) rec.pennant.rotation.y = Math.sin(now / 700 + rec.x) * 0.25;
      if (rec.kind === 'house' && !rec.glassSet) {
        rec.g.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'glass_glow') { rec.glassSet = true; rec.glass = o.material; } });
      }
      if (rec.glass) { rec.glass.emissive.setRGB(1, 0.7, 0.36); rec.glass.emissiveIntensity = 0.15 + 1.1 * nt; }
    }
    if ((smokeT -= dt) <= 0) {
      smokeT = 0.7;
      for (const rec of [mine.house, ...others.values()]) {
        if (!rec || rec.kind !== 'house' || !rec.g || !(rec.tier > 2 || (rec.tier === 2 && rec.stage >= 4))) continue;
        if (Math.abs(rec.x - P.x) > 140 || Math.abs(rec.z - P.z) > 140) continue;
        tmpV.copy(CHIMNEY_TOP).applyAxisAngle(new THREE.Vector3(0, 1, 0), rec.face).add(rec.g.position);
        fx.smoke(tmpV.x, tmpV.y, tmpV.z, 1);
      }
    }
    // a step going up: its pieces drop into place one after another as the gauge fills
    if (job) {
      job.t += dt;
      const f = build && build.fraction !== undefined ? build.fraction : job.t / STEP_SECS, n = job.nodes.length;
      job.nodes.forEach((o, i) => {
        const at = (i + 0.4) / (n + 0.6), k = Math.max(0, Math.min(1, (f - at) * (n + 0.6) / 1.2 + 0.0));
        const show = f >= at;
        if (show && !o.visible) { o.visible = true; o.userData.landed = false; }
        if (o.visible) {
          const e = 1 - Math.pow(1 - Math.min(1, k * 2.2), 3);
          o.position.y = (o.userData.y0 || 0) + (1 - e) * 0.9;
          if (e >= 1 && !o.userData.landed) {
            o.userData.landed = true;
            if (i % 2 === 0 && job.rec) fx.smoke(job.rec.x + (Math.random() - 0.5) * 4, job.rec.y + 0.3, job.rec.z + (Math.random() - 0.5) * 4, 2);
          }
        }
      });
      // the hiker works: swings of the axe, a knock at each
      swingT += dt;
      const ph = (swingT % 0.8) / 0.8;
      if (sfx && ph < dt / 0.8 && swingT > 0.3) sfx.play('chop', { at: { x: job.rec.x, y: job.rec.y + 1, z: job.rec.z }, rate: 1.1 + Math.random() * 0.15 });
      const a = ph < 0.55 ? -0.3 - 2.3 * (ph / 0.55) : -2.6 + 2.2 * ((ph - 0.55) / 0.45);
      return { drop: 0, back: 0, lean: 0.12, twist: 0.15, legL: -0.3, legR: 0.25, kneeL: 0.25, kneeR: 0.2, armLX: a + 0.15, armRX: a, armLZ: 0.35, armRZ: -0.1, elbowL: -0.35, elbowR: -0.15, axe: true };
    }
    if (cabinPose) return cabinPose;
    if (restPhase) {
      resting += dt;
      if (restPhase === 'down' && resting > 0.9) { if (fadeEl) fadeEl.classList.add('on'); restPhase = 'rest'; resting = 0; }
      else if (restPhase === 'rest' && resting > 1.6) {
        restPhase = 'up'; resting = 0;
        const R = restRec.kind === 'house' ? TIERS[restRec.tier].rest : IGLOO_REST;
        const base = restRec.kind === 'house' && restRec.stage < 5 && restRec.tier > 1 ? TIERS[restRec.tier - 1].rest : R;
        progress.state.homeRestAt = Date.now(); progress.touch();
        progress.addBuff('speed', base.k, base.secs);
        if (onRested) onRested(base);
        progress.gain(15);
        progress.toast('Rested', tt(restRec.kind === 'house' ? 'A good rest at home' : 'A warm rest in the igloo'), tt('+{p}% pace for {m} min · health +{hp}', { p: Math.round(base.k * 100), m: Math.round(base.secs / 60), hp: base.hp }));
      } else if (restPhase === 'up' && resting > 0.5) {
        if (fadeEl) fadeEl.classList.remove('on');
        restPhase = ''; resting = 0; restRec = null;
      }
      return REST_POSE;
    }
    return null;
  }
  let onRested = null;

  /* ---------- what's near ---------- */
  /** what you can do here with your homes: { mode, label } for the action button, or null */
  function near() {
    if (placing) return { mode: 'plotClaim', label: placing.ok ? tt('Claim this plot') : tt(placing.why || 'Not here'), alt: 'plotCancel', altLabel: tt('Cancel'), off: !placing.ok };
    if (cabin.inside) return cabin.near(houses());
    const door = cabin.near(houses());
    const h = mine.house;
    if (door) { // by a door: in (and by your own, building or resting too)
      if (door.rec === h) {
        const st = nextStep(), n = st && needsClearing(h) ? standing(h) : 0;
        if (st && !n) return { ...door, alt: 'homeBuild', altLabel: tt('Build · {step}', { step: tt(st.label) }) };
        const r = worldOf(h, restAt(h));
        if (Math.hypot(r.x - P.x, r.z - P.z) < 2.6) return { ...door, alt: 'homeRest', altLabel: tt('Rest at home') };
      }
      return door;
    }
    if (h) {
      const d = Math.hypot(h.x - P.x, h.z - P.z);
      const st = nextStep();
      if (st && d < HOUSE_R + 2.5) {
        const n = needsClearing(h) ? standing(h) : 0;
        if (!n) return { mode: 'homeBuild', label: tt('Build · {step}', { step: tt(st.label) }) };
        if (d < HOUSE_R - 1) return { mode: 'homeTrees', label: tt('{n} trees to fell first', { n }) };
      }
      if (h.stage >= 5 || h.tier > 1) {
        const r = worldOf(h, restAt(h));
        if (Math.hypot(r.x - P.x, r.z - P.z) < 2.6) return { mode: 'homeRest', label: tt('Rest at home') };
      }
    }
    const ig = mine.igloo;
    if (ig) {
      const d = Math.hypot(ig.x - P.x, ig.z - P.z);
      if (!ig.done && d < IGLOO_R + 2.5) {
        const n = standing(ig);
        if (!n) return { mode: 'iglooBuild', label: blockCount(ig.shape) ? tt('Keep building the igloo') : tt('Build the igloo') };
        return { mode: 'homeTrees', label: tt('{n} trees to fell first', { n }) };
      }
      if (ig.done) {
        const r = worldOf(ig, restAt(ig));
        if (Math.hypot(r.x - P.x, r.z - P.z) < 2.4) return { mode: 'iglooRest', label: tt('Rest in the igloo') };
      }
    }
    return null;
  }

  /** standing inside an igloo, the camera stays inside too (else the walls hide you): how far it may stand back */
  /** is (x, z) inside this igloo's walls */
  function insideOf(rec, x, z) {
    if (!rec.shape) return false;
    const dx = x - rec.x, dz = z - rec.z; if (dx * dx + dz * dz > 900) return false;
    if (!rec._in || rec._in.shape !== rec.shape) { const bl = decodeBlocks(rec.shape); rec._in = { shape: rec.shape, r: bl.filter((b) => b.y < 0.1).reduce((m, b) => Math.max(m, Math.hypot(b.x, b.z)), 0) - 0.3, top: bl.reduce((m, b) => Math.max(m, b.y), 0) }; }
    return rec._in.r > 1 && Math.hypot(dx, dz) < rec._in.r;
  }
  /* Inside an igloo the snow is solid all round, overhead too: a jump stops under it (head bumping the blocks above),
     and the camera stays in the room, never in or past a block. The dome is as the blocks were set (a free shape, not
     a sphere): each block's footprint, grown a little, and the height of its underside. */
  function snow(rec) {
    if (!rec._snow || rec._snow.shape !== rec.shape) {
      const bl = decodeBlocks(rec.shape);
      const span = hasEntrance(rec.shape) ? entranceSpan(bl) : null;
      const prep = (grow) => bl.map((b) => ({ y: b.y, p: footprint(b, grow) }));
      const R = bl.filter((b) => b.y < 0.1).reduce((m, b) => Math.max(m, Math.hypot(b.x, b.z)), 0);
      rec._snow = { shape: rec.shape, head: prep(0.2), cam: prep(0.3), body: prep(0.05), R: R + BL.D / 2 + 0.15,
        porch: span ? { z0: span.z0 - 0.1, z1: span.front + 0.05, w: ENTRANCE.w / 2, ow: ENTRANCE.w / 2 + ENTRANCE.wall + 0.05 } : null };
    }
    return rec._snow;
  }
  const inPoly = (p, x, z) => { for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][0] - p[j][0]) * (z - p[j][1]) - (p[i][1] - p[j][1]) * (x - p[j][0]) < 0) return false; return true; };
  const localOf = (rec, x, z) => { const c = Math.cos(rec.face), sn = Math.sin(rec.face), dx = x - rec.x, dz = z - rec.z; return [dx * c - dz * sn, dx * sn + dz * c]; };
  /** in this igloo's room or its porch? → its snow at (x, z) in its own frame, else null */
  function iglooRoom(rec, x, z) {
    if (!rec || rec.kind !== 'igloo' || !rec.shape || !blockCount(rec.shape)) return null;
    if (Math.abs(rec.x - x) > 9 || Math.abs(rec.z - z) > 9) return null;
    const [lx, lz] = localOf(rec, x, z), sn = snow(rec), q = sn.porch;
    const porch = !!q && Math.abs(lx) < q.w && lz > q.z0 && lz < q.z1;
    if (!porch && !insideOf(rec, x, z)) return null;
    return { lx, lz, sn, porch };
  }
  /** the underside of the lowest block over (x, z) in an igloo (world y) from local height `above` up, or Infinity */
  function snowOver(rec, x, z, above, which = 'head') {
    const r = iglooRoom(rec, x, z);
    if (!r) return Infinity;
    let best = r.porch ? ENTRANCE.h : Infinity;
    for (const b of r.sn[which]) if (b.y >= above && b.y < best && inPoly(b.p, r.lx, r.lz)) best = b.y;
    return best === Infinity ? best : rec.y + best;
  }
  /** the igloo's snow as slabs for the walker (physics.setRoofs): in its room, from the lowest block over your head up
   *  to the dome's top there, so a jump that carries you sideways under a lower part of the dome stops at its edge
   *  instead of passing up into it; in its walls (and the porch's), all of their height; from above, the blocks' tops
   *  to land on */
  function snowSlabs(rec, x, z, out) {
    if (!rec || rec.kind !== 'igloo' || !rec.shape || !blockCount(rec.shape)) return;
    if (Math.abs(rec.x - x) > 9 || Math.abs(rec.z - z) > 9) return;
    const [lx, lz] = localOf(rec, x, z), sn = snow(rec), q = sn.porch;
    let hi = -Infinity;
    for (const b of sn.body) if (b.y + BL.H > hi && inPoly(b.p, lx, lz)) hi = b.y + BL.H;
    const room = iglooRoom(rec, x, z);
    if (room) {
      const c = snowOver(rec, x, z, 1.3), under = Math.max(c, sample(x, z).h + HEAD_ROOM);
      if (c < Infinity) out.push({ under, top: Math.max(rec.y + hi, under + BL.H) });
      return;
    }
    const wall = Math.hypot(lx, lz) < sn.R || (q && Math.abs(lx) < q.ow && lz > q.z0 && lz < q.z1);
    if (wall) out.push({ under: -Infinity, top: rec.y + (q && Math.abs(lx) < q.ow && lz > q.z0 && lz < q.z1 ? Math.max(hi, ENTRANCE.h + ENTRANCE.wall) : Math.max(hi, BL.H)) });
  }
  /** is (x, y, z) in a block of this igloo (grown a little: the camera's near plane) */
  function inSnow(rec, x, y, z) {
    const [lx, lz] = localOf(rec, x, z), ly = y - rec.y, sn = snow(rec), q = sn.porch;
    for (const b of sn.cam) if (ly > b.y - 0.12 && ly < b.y + BL.H + 0.12 && inPoly(b.p, lx, lz)) return true;
    // the porch: its two side walls and its arched roof (the way out through it is open)
    if (q && lz > q.z0 + 0.1 - 0.12 && lz < q.z1 - 0.05 + 0.12 && Math.abs(lx) < q.ow + 0.12 && ly < ENTRANCE.h + ENTRANCE.wall + 0.12) {
      if (Math.abs(lx) > q.w - 0.12 || ly > ENTRANCE.h - 0.12) return true;
    }
    return false;
  }
  const HEAD_ROOM = 1.8; // (the walker's head, 1.72 m over the feet, with a little to spare)
  let inIgloo = null, roomK = 0;
  /* ---------- inside the house: its room (cabin.js) ---------- */
  let onWarm = null;
  const cabin = createCabin({
    group, P, progress, fx, sfx, worldTime, night, moveTo,
    save: (rec) => { if (rec.own) save(rec); },
    onWarm: (hp) => { if (onWarm) onWarm(hp); },
    // asleep in your own bed: the home's rest, a little better than at the door (the same wait before the next)
    rested: (rec) => {
      if (!rec.own) return '';
      const left = (progress.state.homeRestAt || 0) + REST_MS - Date.now();
      if (left > 0) { progress.toast('Home', tt("You're already rested"), tt('Rest again in {n} min', { n: Math.ceil(left / 60000) })); return ''; }
      const R = TIERS[rec.tier].rest, base = rec.stage < 5 && rec.tier > 1 ? TIERS[rec.tier - 1].rest : R;
      const bed = { k: +(base.k + 0.05).toFixed(2), secs: Math.round(base.secs * 1.5), hp: base.hp + 20 };
      progress.state.homeRestAt = Date.now(); progress.touch();
      progress.addBuff('speed', bed.k, bed.secs);
      if (onRested) onRested(bed);
      progress.gain(20);
      return tt('+{p}% pace for {m} min · health +{hp}', { p: Math.round(bed.k * 100), m: Math.round(bed.secs / 60), hp: bed.hp });
    },
  });
  const houses = () => [mine.house, ...others.values()].filter((r) => r && r.kind === 'house');
  // the lamp of the igloo you are in: snow lit warm from within
  const roomLight = new THREE.PointLight(0xffc28a, 0, 9, 1.4); roomLight.visible = false; group.add(roomLight);
  /** how far the camera may stand back from you along (ox, oz) (its sideways step per metre back) before it would go into
   *  an igloo's dome: walking out of one, the camera stays outside it behind you instead of inside looking at the wall
   *  (inside, the top is cut away and the camera looks down in from above: no limit) */
  /** how high the camera may be over (x, z) in this igloo (world y): under the lowest block above the walker's shoulders */
  function iglooCamCeil(rec, x, z) {
    const c = snowOver(rec, x, z, Math.max(1.0, P.y - rec.y + 1.0), 'cam');
    return c === Infinity ? c : c - 0.15;
  }
  function cameraMax(x, z, ox = 0, oz = 0) {
    let best = Infinity;
    const a = ox * ox + oz * oz; if (a < 1e-6) return best;
    // in one: the camera stays in the room, off its walls
    if (cabin.placed) return cabin.cameraMax(x, z, ox, oz);
    if (inIgloo && inIgloo._in) {
      // walk the camera back from you as main.js places it (its height clamped under the snow) until it would be in a
      // block: it stops short of that, in the room
      const oy = Math.sqrt(Math.max(0, 1 - a)), rec = inIgloo, head = P.y + 1.3;
      let s = 0.3;
      for (; s < 6; s += 0.08) {
        const cx = x + ox * s, cz = z + oz * s;
        const cy = Math.max(Math.min(head + oy * s, iglooCamCeil(rec, cx, cz)), Math.max(sample(cx, cz).h, 0) + 0.6);
        if (inSnow(rec, cx, cy, cz)) break;
      }
      best = Math.min(best, Math.max(0.5, s - 0.12));
    }
    for (const rec of [mine.igloo, ...others.values()]) {
      if (!rec || rec.kind !== 'igloo' || !rec.shape || insideOf(rec, x, z)) continue;
      const px = x - rec.x, pz = z - rec.z, R = rec._in ? rec._in.r + 0.6 : 0;
      if (R < 1.5 || px * px + pz * pz > 400) continue;
      const b = px * ox + pz * oz, c = px * px + pz * pz - R * R, disc = b * b - a * c;
      if (disc <= 0) continue;
      const s = (-b - Math.sqrt(disc)) / a;
      if (s > 0) best = Math.min(best, Math.max(0.9, s - 0.35));
    }
    // and the porch, a box sticking out of the doorway (in the igloo's own frame)
    for (const rec of [mine.igloo, ...others.values()]) {
      if (!rec || rec.kind !== 'igloo' || !rec.shape || !hasEntrance(rec.shape) || insideOf(rec, x, z)) continue;
      if (!rec._porch || rec._porch.shape !== rec.shape) { const sp = entranceSpan(decodeBlocks(rec.shape)); rec._porch = { shape: rec.shape, z0: sp.z0, z1: sp.front + 0.15, w: ENTRANCE.w / 2 + ENTRANCE.wall + 0.25 }; }
      const c = Math.cos(rec.face), sn = Math.sin(rec.face), px = x - rec.x, pz = z - rec.z;
      const lx = px * c - pz * sn, lz = px * sn + pz * c, dx = ox * c - oz * sn, dz = ox * sn + oz * c, q = rec._porch;
      let t0 = 0, t1 = Infinity;
      for (const [p0, d, lo, hi] of [[lx, dx, -q.w, q.w], [lz, dz, q.z0, q.z1]]) {
        if (Math.abs(d) < 1e-9) { if (p0 < lo || p0 > hi) { t0 = Infinity; break; } continue; }
        let a0 = (lo - p0) / d, a1 = (hi - p0) / d; if (a0 > a1) [a0, a1] = [a1, a0];
        t0 = Math.max(t0, a0); t1 = Math.min(t1, a1);
      }
      if (t0 < t1 && t0 > 0) best = Math.min(best, Math.max(0.9, t0 - 0.3));
    }
    return best;
  }
  return {
    group, cameraMax,
    /** in an igloo: how high the camera may be over (x, z) and still be under its dome (world y), else Infinity */
    roomCeil(x, z) {
      if (cabin.placed) return cabin.roomCeil(x, z);
      if (!inIgloo || !inIgloo._in) return Infinity;
      return iglooCamCeil(inIgloo, x, z);
    },
    /** inside an igloo now: the camera cuts to a close view in its room */
    get inIgloo() { return !!inIgloo || cabin.room; },
    /** …and that room is the house's (a bigger one: the camera may stand further back) */
    get inCabin() { return cabin.room; },
    /** the camera should be where it goes at once this frame (behind the dark of a door) */
    get roomSnap() { return cabin.snap; },
    /** sitting, lying or warming up indoors: the walker is held (main.js skips its steps; the stick stands you up) */
    get holding() { return cabin.holding; },
    /** the room of the house you are in */
    cabin,
    /** through the door of the house you are by */
    goIn() { const d = cabin.inside ? null : cabin.near(houses()); return !!(d && d.rec && cabin.enter(d.rec)); },
    set onWarm(f) { onWarm = f; },
    get placing() { return placing ? placing.kind : ''; },
    get busy() { return !!job || !!restPhase || cabin.busy; },
    get building() { return !!job; },
    get house() { return mine.house; },
    get igloo() { return mine.igloo; },
    /** how many blocks your igloo has */
    get iglooBlocks() { return mine.igloo ? blockCount(mine.igloo.shape) : 0; },
    /** where to arrive when travelling to one of yours: at its door, facing it */
    arrival(kind) {
      const rec = mine[kind];
      if (!rec) return null;
      const r = worldOf(rec, { x: restAt(rec).x, z: restAt(rec).z + 0.8 });
      return { x: r.x, z: r.z, face: Math.atan2(rec.x - r.x, rec.z - r.z) };
    },
    nextStep, startPlacing, cancelPlacing, claim, buildStep, upgrade, demolish, lose, rest, setIglooShape, noteIglooShape, near, onFelled,
    set onRested(f) { onRested = f; },
    showOther, hideOther, sync, prune, update,
    /** the plot under the stakes while you choose one: { kind, x, z, ok, why } */
    get placingSpot() { return placing ? { kind: placing.kind, x: placing.x, z: placing.z, ok: placing.ok, why: placing.why } : null; },
    /** look at the plot under the stakes again (after hearing of homes nearby) */
    recheckPlot() { if (placing) updatePlacing(true); return placing ? placing.ok : false; },
    /** yours within a few hundred metres, for the players about you: [kind, x, z, face, tier, stage, shape] */
    get shareable() {
      return [mine.house, mine.igloo].filter((r) => r && Math.hypot(r.x - P.x, r.z - P.z) < 400)
        .map((r) => [r.kind, r.x, r.z, +r.face.toFixed(3), r.tier, r.stage, r.shape || '0']);
    },
    /** another device's save came in: your homes as it has them */
    reload() {
      for (const kind of ['house', 'igloo']) {
        const s = progress.state[kind], rec = mine[kind];
        if (rec && s && s.x === rec.x && s.z === rec.z) {
          // the same plot: bring it up to date where it changed
          if (s.tier !== rec.tier || s.stage !== rec.stage || (s.shape || '0') !== rec.shape || !!s.done !== rec.done) {
            if (job && job.rec === rec && build && build.cancel) build.cancel('');
            Object.assign(rec, { tier: s.tier || 1, stage: s.stage || 0, shape: s.shape || '0', done: !!s.done });
            dress(rec);
          }
          if (Array.isArray(s.cut)) for (const k of s.cut) if (typeof k === 'string' && !rec.cut.includes(k)) rec.cut.push(k);
          keep(rec);
          continue;
        }
        if (rec) { // taken down there (or built somewhere else): gone here too, its trees free to grow
          if (job && job.rec === rec && build && build.cancel) build.cancel('');
          const now = performance.now();
          rec.cut.forEach((key, i) => { if (felled.get(key) === Infinity) felled.set(key, now + 800 + i * 220); });
          drop(rec); mine[kind] = null;
        }
      }
      restoreMine();
    },
    /** every home known about, for the map: [{ kind, x, z, mine }] */
    list() {
      const out = [];
      for (const r of [mine.house, mine.igloo]) if (r) out.push({ kind: r.kind, x: r.x, z: r.z, mine: true });
      for (const o of others.values()) out.push({ kind: o.kind, x: o.x, z: o.z, mine: false });
      return out;
    },
    /** the home whose plot a point is on (yours or anyone's), or null: no campfire, tent or sign goes up there */
    occupied(x, z, pad = 0) {
      for (const r of [mine.house, mine.igloo, ...others.values()]) if (r && Math.hypot(r.x - x, r.z - z) < PLOT_R[r.kind] + pad) return r;
      return null;
    },
    /** solid circles for the walker */
    /** the lowest roof over (x, z) (world y), or Infinity: a jump stops under it (physics.setCeilings) */
    ceilingAt(x, z) {
      if (cabin.placed) return cabin.ceilingAt(x, z);
      let best = Infinity;
      // in an igloo: the blocks overhead (never lower than a head's height over the ground, so the bump always comes)
      for (const rec of [mine.igloo, ...others.values()]) {
        const c = snowOver(rec, x, z, 1.3);
        if (c < Infinity) best = Math.min(best, Math.max(c, sample(x, z).h + HEAD_ROOM));
      }
      for (const rec of [mine.house, ...others.values()]) {
        if (!rec || !rec.ceils || !rec.ceils.length || Math.abs(rec.x - x) > 9 || Math.abs(rec.z - z) > 9) continue;
        const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = x - rec.x, dz = z - rec.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
        for (const [x0, x1, z0, z1, f] of rec.ceils) if (lx > x0 && lx < x1 && lz > z0 && lz < z1) best = Math.min(best, rec.y + f(lx, lz));
      }
      return best;
    },
    /** the roofs over (x, z) as slabs (world y): [{ under, top }] — physics keeps you out of them and lets you stand on them */
    roofsAt(x, z) {
      const out = [];
      if (cabin.placed) return out;
      for (const rec of [mine.igloo, ...others.values()]) snowSlabs(rec, x, z, out);
      for (const rec of [mine.house, ...others.values()]) {
        if (!rec || !rec.ceils || !rec.ceils.length || Math.abs(rec.x - x) > 9 || Math.abs(rec.z - z) > 9) continue;
        const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = x - rec.x, dz = z - rec.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
        for (const [x0, x1, z0, z1, f, t] of rec.ceils) if (lx > x0 && lx < x1 && lz > z0 && lz < z1) { const u = rec.y + f(lx, lz); out.push({ under: u, top: u + t }); }
      }
      return out;
    },
    colliders() {
      const out = [];
      if (cabin.placed) return out; // (the room's own walls come through indoorSolids)
      for (const rec of [mine.house, mine.igloo, ...others.values()]) {
        if (!rec || !rec.solids || Math.abs(rec.x - P.x) > 14 || Math.abs(rec.z - P.z) > 14) continue;
        for (const s of rec.solids) out.push(s);
      }
      return out;
    },
    /** the room you are in, if it is a room of its own (the cabin's): its walls, floor and furniture, and nothing outside counts */
    indoorSolids() {
      if (!cabin.placed) return null;
      const out = [];
      cabin.colliders(cabin.inside, out);
      return out;
    },
    /** after a save loads: put back your house and igloo, and keep their plots clear */
    restore: restoreMine,
    /** your name changed: the tags over your homes follow */
    rename() { for (const rec of [mine.house, mine.igloo]) if (rec) dress(rec); },
    /** testing aid: fell every tree on your plots at once */
    clearPlots() {
      for (const rec of [mine.house, mine.igloo]) {
        if (!rec || !world.treesWithin) continue;
        for (const t of world.treesWithin(rec.x, rec.z, PLOT_R[rec.kind], [])) { t.hidden = true; poseTree(t, 0, 0, 1, 0); hold(rec, t.key); }
      }
      markTrees();
    },
    /** testing aid */
    debug() {
      const pl = placing && { kind: placing.kind, ok: placing.ok, why: placing.why, x: +placing.x.toFixed(1), z: +placing.z.toFixed(1) };
      const r = (x) => x && { x: +x.x.toFixed(1), z: +x.z.toFixed(1), face: x.face, tier: x.tier, stage: x.stage, cut: x.cut.length, shape: x.shape, done: x.done, dressed: x.dressed, standing: standing(x) };
      return { placing: pl, house: r(mine.house), igloo: r(mine.igloo), others: others.size, job: !!job };
    },
  };
}
