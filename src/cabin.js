// The log house's room (homes.js): go in through its door, furnish it, and spend a while there.
//
//   In and out    By the door (outside it, or on the porch) "Go inside": the view dips to dark and you stand in the
//                 cabin's room, the camera in close with you (main.js, as in an igloo). Out again the same way by the
//                 door inside. Anyone's house with its door hung can be visited; only yours can be furnished.
//   The room      the cabin's own walls (house.glb) round a plank floor laid here, 4.9 × 4.1 m, lit by one warm lamp
//                 (the igloo's, homes.js) that is brighter for each light you hang or set out.
//   Furnishing    "Decorate" opens the list of the seventeen pieces (Poly Haven's CC0 cabin set, see CATALOG): pick one
//                 and it stands in front of you; walk to move it (wall pieces keep to the nearest wall, a lamp or a pot
//                 goes up onto a table or a shelf it is over), Turn it, Place it. Put one away from the same list.
//                 What stands where is kept in the house's `shape` (one short code: LAYOUT below), so the save, the
//                 server and the players about you all have it, and a visitor sees your room as you left it.
//   Time inside   sit on a chair, the bench, the armchair or a crate; lie on the bed (and sleep: the home's rest, a
//                 better one than at the door); warm your hands at the stove (a little health back); the wall clock
//                 keeps the world's time; the lamps light themselves at dusk.
//
// Each piece is drawn from its own file when public/assets/models/cabin/<key>.glb is there (CABIN_FILES:
// tools/cabin-assets.mjs makes them from Poly Haven's 1k glTFs), and until then by a simple model built here, the same
// size, so the room works either way.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { t as tt } from './i18n.js';
import { CABIN_FILES } from './cabinFiles.js';
import { createModels } from './glb.js';

/* ---------------------------------------------------------------- the room (the house model's frame: metres, y up
   from the plot's ground, the door toward +z) */
export const FLOOR = 0.45;                                   // the floor's top (the plinth's)
export const ROOM = { x0: -1.21, x1: 3.71, z0: -2.06, z1: 2.06 }; // the logs' inner faces
export const DOOR_IN = { x: 0.55, z: 0.85 };                 // where you stand coming in (facing in)
export const DOOR_OUT = { x: 0.55, z: 2.95 };                // and going out (on the step or the porch)
const DOOR_CLEAR = { x0: -0.2, x1: 1.3, z0: 1.05, z1: 2.1 }; // kept clear inside the door
/** openings in the walls: [wall, from, to, bottom, top] (along x for the front and back walls, z for the gables) */
const OPENINGS = [['front', 0.07, 1.03, 0, 2.05], ['front', 2.1, 2.9, 1.15, 2.05], ['right', 0.15, 0.95, 1.15, 2.05]];
/** the underside of the roof over a point of the room (above the plot's ground) */
export const roofAt = (lz) => 2.47 + 0.7 * Math.max(0, 2.74 - Math.abs(lz));
export const MAX_ITEMS = 24;

/* ---------------------------------------------------------------- the pieces
   w × d × h: the footprint (w along the piece's own x, d toward its front, +z) and height, metres.
   place: floor | wall (stands on the floor, back to a wall) | hang (on a wall, up high) | ceiling | small (on the floor,
   or up on a surface it is over). top: a surface small pieces can stand on. use: what you can do with it. */
export const CATALOG = [
  { key: 'stove', name: 'Barrel stove', w: 0.62, d: 0.95, h: 0.8, place: 'floor', use: 'warm', light: 1, max: 1, src: 'barrel_stove' },
  { key: 'chandelier', name: 'Lantern chandelier', w: 0.8, d: 0.8, h: 0.75, place: 'ceiling', light: 3, max: 1, src: 'lantern_chandelier_01' },
  { key: 'woodLantern', name: 'Wooden lantern', w: 0.24, d: 0.24, h: 0.42, place: 'small', light: 1, max: 3, src: 'wooden_lantern_01' },
  { key: 'oilLantern', name: 'Brass oil lantern', w: 0.2, d: 0.2, h: 0.34, place: 'small', light: 1, max: 3, src: 'Lantern_01' },
  { key: 'diningTable', name: 'Dining table', w: 1.5, d: 0.85, h: 0.76, place: 'floor', top: 0.76, max: 1, src: 'dining_table' },
  { key: 'smallTable', name: 'Small table', w: 0.6, d: 0.6, h: 0.68, place: 'floor', top: 0.68, max: 2, src: 'small_wooden_table_01' },
  { key: 'simpleTable', name: 'Plain table', w: 1.0, d: 0.6, h: 0.72, place: 'floor', top: 0.72, max: 1, src: 'wooden_table_02' },
  { key: 'chair', name: 'Wooden chair', w: 0.46, d: 0.5, h: 0.95, place: 'floor', use: 'sit', seat: 0.46, max: 4, src: 'painted_wooden_chair_01' },
  { key: 'bench', name: 'Wooden bench', w: 1.3, d: 0.4, h: 0.48, place: 'floor', top: 0.47, use: 'sit', seat: 0.46, seats: 2, max: 2, src: 'painted_wooden_bench' },
  { key: 'armchair', name: 'Armchair', w: 0.82, d: 0.82, h: 0.95, place: 'floor', top: 0.55, use: 'sit', seat: 0.43, cozy: 1, max: 1, src: 'ArmChair_01' },
  { key: 'bed', name: 'Day bed', w: 2.0, d: 0.95, h: 0.9, place: 'floor', use: 'lie', top: 0.52, max: 1, src: 'vintage_day_bed' },
  { key: 'shelves', name: 'Display shelves', w: 1.0, d: 0.36, h: 1.8, place: 'wall', max: 2, src: 'wooden_display_shelves_01' },
  { key: 'cabinet', name: 'Cabinet', w: 0.9, d: 0.45, h: 1.0, place: 'wall', top: 1.0, max: 1, src: 'painted_wooden_cabinet' },
  { key: 'crate', name: 'Wooden crate', w: 0.6, d: 0.45, h: 0.45, place: 'floor', top: 0.45, use: 'sit', seat: 0.45, max: 3, src: 'wooden_crate_02' },
  { key: 'clock', name: 'Wall clock', w: 0.36, d: 0.08, h: 0.36, place: 'hang', at: 1.62, max: 1, src: 'wall_clock' },
  { key: 'pillows', name: 'Throw pillows', w: 0.6, d: 0.4, h: 0.3, place: 'small', use: 'floorSit', max: 3, src: 'throw_pillows_01' },
  { key: 'pot', name: 'Ceramic pot', w: 0.36, d: 0.36, h: 0.4, place: 'small', max: 3, src: 'ceramic_pot' },
];
export const BY_KEY = Object.fromEntries(CATALOG.map((c, i) => [c.key, { ...c, id: i }]));
const BY_ID = CATALOG.map((c) => BY_KEY[c.key]);
/** pillows go up onto the things you sit and lie on; lamps and pots onto tables and shelves */
const SOFT = new Set(['bench', 'bed', 'armchair', 'crate']);

/* ---------------------------------------------------------------- the layout code: 'w' then four characters a piece
   (which, x, z, turn: 64 steps across the room each way, 16 turns), the URL-safe base-64 letters the server's shape
   check allows ('0': an empty room) */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const QX = (ROOM.x1 - ROOM.x0) / 64, QZ = (ROOM.z1 - ROOM.z0) / 64, TURNS = 16;
const qx = (x) => Math.max(0, Math.min(63, Math.round((x - ROOM.x0) / QX - 0.5)));
const qz = (z) => Math.max(0, Math.min(63, Math.round((z - ROOM.z0) / QZ - 0.5)));
const ux = (i) => ROOM.x0 + (i + 0.5) * QX, uz = (i) => ROOM.z0 + (i + 0.5) * QZ;
const qr = (r) => ((Math.round(r / (Math.PI * 2 / TURNS)) % TURNS) + TURNS) % TURNS;
/** a turn to one of the sixteen the code keeps */
export const snapTurn = (r) => qr(r) * (Math.PI * 2 / TURNS);
/** a piece as the code keeps it (its place rounded to the code's steps) */
export const snapItem = (it) => ({ key: it.key, x: ux(qx(it.x)), z: uz(qz(it.z)), r: snapTurn(it.r || 0) });

export function encodeLayout(items) {
  if (!items || !items.length) return '0';
  let s = 'w';
  for (const it of items.slice(0, MAX_ITEMS)) {
    const c = BY_KEY[it.key];
    if (!c) continue;
    s += B64[c.id] + B64[qx(it.x)] + B64[qz(it.z)] + B64[qr(it.r || 0)];
  }
  return s.length > 1 ? s : '0';
}
export function decodeLayout(shape) {
  const out = [];
  if (typeof shape !== 'string' || shape[0] !== 'w' || (shape.length - 1) % 4) return out;
  const count = {};
  for (let i = 1; i + 4 <= shape.length && out.length < MAX_ITEMS; i += 4) {
    const v = [0, 1, 2, 3].map((k) => B64.indexOf(shape[i + k]));
    if (v.some((n) => n < 0)) return [];
    const c = BY_ID[v[0]];
    if (!c || v[3] >= TURNS) continue;
    if ((count[c.key] = (count[c.key] || 0) + 1) > c.max) continue;
    out.push({ key: c.key, x: ux(v[1]), z: uz(v[2]), r: v[3] * (Math.PI * 2 / TURNS) });
  }
  return out;
}

/* ---------------------------------------------------------------- where a piece may go */
/** a piece's footprint corners (house frame) */
function corners(c, x, z, r) {
  const hw = c.w / 2, hd = c.d / 2, co = Math.cos(r), si = Math.sin(r);
  // the piece's +x is (cos r, -sin r) and its front (+z) (sin r, cos r) in the house's frame (a turn about y)
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + a * co + b * si, z - a * si + b * co]);
}
/** do two convex outlines overlap (separating axes), with a little room to spare */
function overlap(A, B, pad = 0.02) {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length], nx = z1 - z0, nz = x0 - x1, L = Math.hypot(nx, nz) || 1;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of A) { const d = (x * nx + z * nz) / L; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, z] of B) { const d = (x * nx + z * nz) / L; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 <= b0 + pad || b1 <= a0 + pad) return false;
    }
  }
  return true;
}
const inRect = (x, z, R, pad = 0) => x > R.x0 - pad && x < R.x1 + pad && z > R.z0 - pad && z < R.z1 + pad;
const rectPoly = (R) => [[R.x0, R.z0], [R.x1, R.z0], [R.x1, R.z1], [R.x0, R.z1]];
/** is a point within a piece's footprint */
function over(c, it, x, z) {
  const co = Math.cos(it.r), si = Math.sin(it.r), dx = x - it.x, dz = z - it.z;
  const a = dx * co - dz * si, b = dx * si + dz * co; // (into the piece's own frame)
  return Math.abs(a) < c.w / 2 - 0.04 && Math.abs(b) < c.d / 2 - 0.04;
}
/** the surface a small piece set at (x, z) would stand on: { i, top } or null */
function surfaceUnder(items, key, x, z, skip = -1) {
  let best = null;
  items.forEach((it, i) => {
    if (i === skip) return;
    const c = BY_KEY[it.key];
    if (!c || !c.top || (key === 'pillows') !== SOFT.has(it.key) || !over(c, it, x, z)) return;
    if (!best || c.top > best.top) best = { i, top: c.top };
  });
  return best;
}
/** a wall piece pushed back to the nearest wall, facing into the room: { x, z, r, wall } */
const GAP = 0.07; // (off the logs by a little more than the code's half step, so it stays clear once rounded)
export function toWall(c, x, z) {
  const h = c.d / 2 + GAP;
  const walls = [
    ['back', Math.abs(z - ROOM.z0), () => ({ x, z: ROOM.z0 + h, r: 0 })],
    ['front', Math.abs(ROOM.z1 - z), () => ({ x, z: ROOM.z1 - h, r: Math.PI })],
    ['left', Math.abs(x - ROOM.x0), () => ({ x: ROOM.x0 + h, z, r: Math.PI / 2 })],
    ['right', Math.abs(ROOM.x1 - x), () => ({ x: ROOM.x1 - h, z, r: -Math.PI / 2 })],
  ];
  walls.sort((a, b) => a[1] - b[1]);
  return { ...walls[0][2](), wall: walls[0][0] };
}
const wallOf = (it) => { const q = ((qr(it.r) % TURNS) + TURNS) % TURNS; return q === 0 ? 'back' : q === 8 ? 'front' : q === 4 ? 'left' : q === 12 ? 'right' : ''; };
/** how high a piece stands (its base over the floor) */
export function baseOf(items, it, i = -1) {
  const c = BY_KEY[it.key];
  if (c.place === 'hang') return c.at - c.h / 2;
  if (c.place === 'ceiling') return roofAt(it.z) - FLOOR - 0.1 - c.h;
  if (c.place === 'small') { const s = surfaceUnder(items, it.key, it.x, it.z, i); return s ? s.top : 0; }
  return 0;
}
/** may this piece go here (with the others already in the room)? { ok, why } */
export function canPlace(items, it, skip = -1) {
  const c = BY_KEY[it.key];
  if (!c) return { ok: false, why: 'Not here' };
  const others = items.filter((_, i) => i !== skip);
  if (others.length >= MAX_ITEMS) return { ok: false, why: 'The room is full' };
  if (others.filter((o) => o.key === it.key).length >= c.max) return { ok: false, why: 'No more of these' };
  const P = corners(c, it.x, it.z, it.r);
  const inner = { x0: ROOM.x0 + 0.02, x1: ROOM.x1 - 0.02, z0: ROOM.z0 + 0.02, z1: ROOM.z1 - 0.02 };
  if (!P.every(([x, z]) => inRect(x, z, inner, 0.005))) return { ok: false, why: 'Too close to the wall' };
  if (c.place === 'ceiling') {
    if (others.some((o) => BY_KEY[o.key].place === 'ceiling' && Math.hypot(o.x - it.x, o.z - it.z) < 1)) return { ok: false, why: 'Something is in the way' };
    return { ok: true, why: '' };
  }
  // in the wall's openings: nothing over the door, nothing tall over a window
  if (c.place === 'wall' || c.place === 'hang') {
    const wall = wallOf(it), y0 = c.place === 'hang' ? c.at - c.h / 2 : 0, y1 = y0 + c.h;
    const along = wall === 'front' || wall === 'back' ? it.x : it.z, half = c.w / 2;
    for (const [w, a, b, lo, hi] of OPENINGS) if (w === wall && along + half > a && along - half < b && y1 > lo && y0 < hi) return { ok: false, why: w === 'front' && a < 1 ? 'Keep the door clear' : 'A window is there' };
  }
  if (c.place === 'hang') {
    for (const o of others) {
      const oc = BY_KEY[o.key];
      if ((oc.place === 'hang' || (oc.place === 'wall' && oc.h > c.at - c.h / 2)) && overlap(P, corners(oc, o.x, o.z, o.r), 0.01)) return { ok: false, why: 'Something is in the way' };
    }
    return { ok: true, why: '' };
  }
  if (overlap(P, rectPoly(DOOR_CLEAR), 0)) return { ok: false, why: 'Keep the door clear' };
  if (c.place === 'small') {
    const s = surfaceUnder(items, it.key, it.x, it.z, skip);
    for (const [i, o] of items.entries()) {
      if (i === skip || (s && i === s.i)) continue;
      const oc = BY_KEY[o.key];
      if (oc.place === 'ceiling' || oc.place === 'hang') continue;
      if (oc.place === 'small') { // another small one: only at its own height
        const os = surfaceUnder(items, o.key, o.x, o.z, i);
        if ((os ? os.i : -1) !== (s ? s.i : -1)) continue;
      } else if (s) continue; // up on a surface: clear of what stands on the floor
      if (overlap(P, corners(oc, o.x, o.z, o.r))) return { ok: false, why: 'Something is in the way' };
    }
    return { ok: true, why: '' };
  }
  for (const [i, o] of items.entries()) {
    if (i === skip) continue;
    const oc = BY_KEY[o.key];
    if (oc.place === 'ceiling' || oc.place === 'hang') continue;
    if (oc.place === 'small' && surfaceUnder(items, o.key, o.x, o.z, i)) continue; // (it goes where its surface goes)
    if (overlap(P, corners(oc, o.x, o.z, o.r))) return { ok: false, why: 'Something is in the way' };
  }
  return { ok: true, why: '' };
}
/** where you sit or lie on a piece: [{ x, z, face, y }] in the house frame (y over the floor) */
export function spotsOf(it) {
  const c = BY_KEY[it.key], co = Math.cos(it.r), si = Math.sin(it.r);
  const at = (a, b) => ({ x: it.x + a * co + b * si, z: it.z - a * si + b * co });
  if (c.use === 'sit' || c.use === 'floorSit') {
    const n = c.seats || 1, out = [];
    for (let k = 0; k < n; k++) { const a = n > 1 ? (k - (n - 1) / 2) * (c.w / n) : 0; out.push({ ...at(a, c.key === 'armchair' ? 0.06 : 0.02), face: it.r, y: c.use === 'floorSit' ? 0 : c.seat }); }
    return out;
  }
  if (c.use === 'lie') return [{ ...at(c.w / 2 - 0.22, 0), face: it.r + Math.PI / 2, y: c.top }]; // the feet at its +x end
  if (c.use === 'warm') return [{ ...at(0, c.d / 2 + 0.55), face: it.r + Math.PI, y: 0 }];         // in front of its door
  return [];
}

/* ---------------------------------------------------------------- the pieces drawn here (until their files are in) */
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const MAT = typeof document === 'undefined' ? {} : {
  dark: lam(0x4a3121), wood: lam(0x7a5233), light: lam(0xa9814f), oak: lam(0x8e6a43), green: lam(0x5f7a5c), blue: lam(0x5c6f80),
  red: lam(0x8e4433), iron: lam(0x2a2a2c), brass: lam(0xb38a3e), linen: lam(0xe4d9c2), wool: lam(0x9a6b46), clay: lam(0xb7653f),
  glaze: lam(0x3f6d73), cream: lam(0xf1e8d2), floor: lam(0x8a6440),
  glow: lam(0xffd9a0, { emissive: 0xffb25a, emissiveIntensity: 0.4 }), fire: lam(0xff8a3a, { emissive: 0xff6a1a, emissiveIntensity: 0.6 }),
};
/** a piece's simple model: its parts merged per material (one draw each), standing on y = 0, its front toward +z */
function buildPiece(key) {
  const parts = new Map();
  const add = (mat, g) => { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(g); };
  const box = (mat, x, y, z, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); add(mat, g); };
  const cyl = (mat, x, y, z, r0, r1, h, n = 12, rx = 0, rz = 0) => {
    const g = new THREE.CylinderGeometry(r1, r0, h, n); g.translate(0, h / 2, 0);
    if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); add(mat, g);
  };
  const legs4 = (mat, w, d, h, t = 0.05, inset = 0.04) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(mat, sx * (w / 2 - inset - t / 2), 0, sz * (d / 2 - inset - t / 2), t, h, t); };
  const M = MAT;
  switch (key) {
    case 'stove': { // a drum on its side on iron legs, a door at the front, its pipe up and out
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(M.iron, sx * 0.2, 0, sz * 0.32, 0.04, 0.26, 0.04);
      cyl(M.iron, 0, 0.5, -0.45, 0.27, 0.27, 0.9, 16, Math.PI / 2);
      for (const z of [-0.36, 0, 0.36]) cyl(M.dark, 0, 0.5, z - 0.02, 0.285, 0.285, 0.04, 16, Math.PI / 2);
      cyl(M.fire, 0, 0.47, 0.452, 0.12, 0.12, 0.01, 12, Math.PI / 2);
      box(M.iron, 0, 0.62, 0.47, 0.26, 0.04, 0.02);
      cyl(M.iron, 0, 0.74, -0.22, 0.07, 0.07, 1.45, 10);
      break;
    }
    case 'chandelier': { // a wooden hoop on chains with four lanterns round it (the chain to the roof is drawn apart)
      const R = 0.33;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
        box(M.dark, x, 0.08, z, 0.12, 0.2, 0.12); box(M.glow, x, 0.11, z, 0.09, 0.14, 0.09); cyl(M.iron, x, 0.28, z, 0.07, 0.01, 0.07, 6);
        cyl(M.iron, x * 0.5, 0.3, z * 0.5, 0.008, 0.008, 0.45, 4, 0, 0);
      }
      const ring = new THREE.TorusGeometry(R, 0.03, 6, 24); ring.rotateX(Math.PI / 2); ring.translate(0, 0.3, 0); add(M.dark, ring);
      cyl(M.iron, 0, 0.3, 0, 0.012, 0.012, 0.45, 4);
      break;
    }
    case 'woodLantern': box(M.wood, 0, 0, 0, 0.22, 0.04, 0.22); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(M.wood, sx * 0.09, 0.04, sz * 0.09, 0.03, 0.28, 0.03);
      box(M.glow, 0, 0.05, 0, 0.15, 0.24, 0.15); box(M.wood, 0, 0.32, 0, 0.24, 0.04, 0.24); cyl(M.dark, 0, 0.36, 0, 0.1, 0.02, 0.05, 4); break;
    case 'oilLantern': cyl(M.brass, 0, 0, 0, 0.08, 0.08, 0.07, 12); cyl(M.glow, 0, 0.07, 0, 0.06, 0.06, 0.15, 12); cyl(M.brass, 0, 0.22, 0, 0.08, 0.04, 0.06, 12);
      { const h = new THREE.TorusGeometry(0.06, 0.006, 4, 12, Math.PI); h.translate(0, 0.28, 0); add(M.brass, h); } break;
    case 'diningTable': box(M.oak, 0, 0.71, 0, 1.5, 0.05, 0.85); legs4(M.oak, 1.5, 0.85, 0.71, 0.07, 0.08); box(M.dark, 0, 0.6, 0, 1.2, 0.08, 0.04); break;
    case 'smallTable': box(M.light, 0, 0.64, 0, 0.6, 0.04, 0.6); legs4(M.light, 0.6, 0.6, 0.64, 0.045, 0.05); box(M.light, 0, 0.18, 0, 0.46, 0.025, 0.46); break;
    case 'simpleTable': box(M.wood, 0, 0.68, 0, 1.0, 0.04, 0.6); legs4(M.wood, 1.0, 0.6, 0.68, 0.06, 0.03); break;
    case 'chair': box(M.green, 0, 0.43, 0, 0.44, 0.04, 0.44); legs4(M.green, 0.44, 0.44, 0.43, 0.04, 0.02);
      for (const sx of [-1, 1]) box(M.green, sx * 0.19, 0.47, -0.2, 0.04, 0.48, 0.04); for (const y of [0.62, 0.78]) box(M.green, 0, y, -0.2, 0.4, 0.06, 0.025); break;
    case 'bench': box(M.blue, 0, 0.42, 0, 1.3, 0.05, 0.38); for (const sx of [-1, 1]) { box(M.blue, sx * 0.56, 0, 0, 0.05, 0.42, 0.32); } box(M.blue, 0, 0.14, 0, 1.12, 0.04, 0.04); break;
    case 'armchair': box(M.dark, 0, 0, 0, 0.8, 0.12, 0.78); box(M.red, 0, 0.12, 0.03, 0.62, 0.3, 0.68); box(M.red, 0, 0.12, -0.32, 0.8, 0.82, 0.16);
      for (const sx of [-1, 1]) box(M.red, sx * 0.33, 0.12, 0.02, 0.14, 0.5, 0.74); break;
    case 'bed': box(M.dark, 0, 0.2, 0, 2.0, 0.12, 0.95); box(M.linen, 0, 0.32, 0.02, 1.9, 0.2, 0.88); legs4(M.dark, 2.0, 0.95, 0.2, 0.06, 0.02);
      for (const sx of [-1, 1]) box(M.dark, sx * 0.98, 0.2, 0, 0.05, sx < 0 ? 0.7 : 0.5, 0.95); box(M.dark, 0, 0.32, -0.45, 2.0, 0.5, 0.05);
      box(M.cream, -0.72, 0.52, 0.02, 0.4, 0.1, 0.6); box(M.wool, 0.25, 0.52, 0.04, 1.1, 0.03, 0.84); break;
    case 'shelves': for (const sx of [-1, 1]) box(M.wood, sx * 0.48, 0, 0, 0.04, 1.8, 0.36); box(M.dark, 0, 0, -0.165, 0.92, 1.8, 0.03);
      for (const y of [0.05, 0.5, 0.95, 1.4, 1.76]) box(M.wood, 0, y, 0, 0.94, 0.03, 0.34);
      box(M.clay, -0.25, 0.53, 0.02, 0.12, 0.18, 0.12); box(M.cream, 0.15, 0.98, 0, 0.3, 0.22, 0.2); box(M.glaze, 0.3, 1.43, 0.02, 0.1, 0.15, 0.1); break;
    case 'cabinet': box(M.blue, 0, 0.06, 0, 0.9, 0.92, 0.45); box(M.dark, 0, 0.98, 0, 0.94, 0.03, 0.48); box(M.dark, 0, 0, 0, 0.86, 0.06, 0.4);
      box(M.blue, 0, 0.5, 0.228, 0.002, 0.8, 0.002); for (const sx of [-1, 1]) box(M.brass, sx * 0.05, 0.55, 0.23, 0.02, 0.06, 0.02); break;
    case 'crate': box(M.light, 0, 0, 0, 0.6, 0.45, 0.45); for (const z of [-0.231, 0.231]) for (const y of [0.04, 0.38]) box(M.wood, 0, y, z, 0.62, 0.05, 0.01);
      for (const x of [-0.301, 0.301]) box(M.wood, x, 0, 0, 0.01, 0.45, 0.47); break;
    case 'clock': cyl(M.dark, 0, 0.18, -0.04, 0.18, 0.18, 0.06, 20, Math.PI / 2); cyl(M.cream, 0, 0.18, 0.021, 0.155, 0.155, 0.005, 20, Math.PI / 2); break;
    case 'pillows': box(M.red, -0.14, 0, 0, 0.36, 0.3, 0.13); box(M.cream, 0.16, 0, 0.06, 0.34, 0.28, 0.12); box(M.glaze, 0.02, 0, -0.06, 0.3, 0.24, 0.11); break;
    case 'pot': cyl(M.clay, 0, 0, 0, 0.12, 0.17, 0.26, 14); cyl(M.clay, 0, 0.26, 0, 0.17, 0.11, 0.1, 14); cyl(M.clay, 0, 0.36, 0, 0.11, 0.13, 0.04, 14); break;
    default: box(M.wood, 0, 0, 0, 0.4, 0.4, 0.4);
  }
  const g = new THREE.Group();
  for (const [mat, list] of parts) {
    const flat = list.map((q) => (q.index ? q.toNonIndexed() : q));
    const merged = mergeGeometries(flat, false);
    list.forEach((q) => q.dispose()); flat.forEach((q) => q.dispose());
    if (!merged) continue;
    merged.userData.shared = true;
    const m = new THREE.Mesh(merged, mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  return g;
}
const pieceCache = new Map();
function pieceTemplate(key) { if (!pieceCache.has(key)) pieceCache.set(key, buildPiece(key)); return pieceCache.get(key); }
/** the clock's two hands (drawn apart, turned each frame) */
function clockHands() {
  const g = new THREE.Group();
  const hand = (len, w) => { const q = new THREE.BoxGeometry(w, len, 0.006); q.translate(0, len / 2 - 0.015, 0); const m = new THREE.Mesh(q, MAT.iron); return m; };
  const h = hand(0.085, 0.014), m = hand(0.125, 0.009);
  g.add(h, m); g.userData.h = h; g.userData.m = m;
  g.position.set(0, 0.18, 0.03);
  return g;
}
/** a plank floor for the room (a canvas texture of boards, made once) */
let floorTex = null;
function floorTexture() {
  if (floorTex || typeof document === 'undefined') return floorTex;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d');
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 8; i++) {
    const v = 0.82 + rnd() * 0.22;
    c.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(108 * v)},${Math.round(70 * v)})`; c.fillRect(0, i * 32, 256, 32);
    for (let k = 0; k < 18; k++) { c.fillStyle = `rgba(60,36,20,${0.05 + rnd() * 0.08})`; c.fillRect(0, i * 32 + rnd() * 30, 256, 1 + rnd() * 2); }
    c.fillStyle = 'rgba(40,24,14,.7)'; c.fillRect(0, i * 32, 256, 2);
    const cut = Math.floor(rnd() * 200) + 28; c.fillRect(cut, i * 32, 2, 32);
  }
  floorTex = new THREE.CanvasTexture(cv); floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(2.2, 3.2);
  return floorTex;
}

/* ---------------------------------------------------------------- poses */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a, b, k) => { const o = {}; for (const c in b) o[c] = (a[c] || 0) + (b[c] - (a[c] || 0)) * k; return o; };
/** on a chair: hips on the seat (the poses' 0.93 m hip height), thighs level, shins down */
const chairPose = (seat, cozy) => ({ ...STAND, drop: seat + 0.06 - 0.93, back: -0.12, lean: cozy ? -0.2 : -0.04, legL: -1.5, legR: -1.42, kneeL: 1.48, kneeR: 1.38,
  armLX: -0.55, armRX: -0.5, armLZ: 0.16, armRZ: -0.16, elbowL: -0.75, elbowR: -0.7, headX: cozy ? 0.12 : 0.05 });
const FLOOR_SIT = { ...STAND, drop: -0.76, back: -0.3, lean: -0.05, legL: -1.75, legR: -1.6, kneeL: 1.75, kneeR: 1.65, armLX: -0.55, armRX: -0.55, armLZ: 0.2, armRZ: -0.2, elbowL: -0.85, elbowR: -0.85 };
const WARM = { ...STAND, drop: -0.42, lean: 0.32, legL: -1.3, kneeL: 1.6, legR: -0.4, kneeR: 1.45, armLX: -1.25, armRX: -1.2, armLZ: 0.1, armRZ: -0.1, elbowL: -0.35, elbowR: -0.35, headX: 0.1 };
const LIE = { ...STAND, lean: -0.06, legL: -0.12, legR: -0.06, kneeL: 0.16, kneeR: 0.1, armLX: -0.55, armRX: -0.55, armLZ: 0.42, armRZ: -0.42, elbowL: -1.5, elbowR: -1.5, headX: -0.35 };

/* ---------------------------------------------------------------- the runtime */
/**
 * deps: group (homes' group), P, progress, fx, sfx,
 *   worldTime() → 0..1 through the day (the wall clock), night() → 0..1,
 *   save(rec)        your house's layout changed (homes keeps it, tells the server and the players about you)
 *   rested(rec)      → the toast's words once you have slept (homes gives the rest), or '' if not yet due
 *   onWarm(hp)       health back at the stove
 *   moveTo(x, z, face)  put the walker down out of doors
 */
export function createCabin({ group, P, progress, fx = null, sfx = null, worldTime = () => 0.5, night = () => 0, save = () => {}, rested = () => '', onWarm = () => {}, moveTo = null }) {
  const rooms = new Map();              // house rec → { g, layout, shape, items: [{ it, g, hands }] }
  let inside = null;                    // the house you are in (rec)
  let placed = false;                   // …and standing in its room (not yet, while the dark comes down)
  let trans = null;                     // { dir: 'in' | 'out', rec, t }
  let act = null;                       // sitting / lying / warming: { kind, rec, spot, t, slept }
  let edit = null;                      // a piece being placed: { rec, it, ok, why, ghost, ring }
  let snap = false, snapYaw = null;
  const fadeEl = typeof document !== 'undefined' ? document.getElementById('fade') : null;

  /* ---------- frames ---------- */
  const toLocal = (rec, x, z) => { const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = x - rec.x, dz = z - rec.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };
  const toWorld = (rec, lx, lz) => { const c = Math.cos(rec.face), s = Math.sin(rec.face); return { x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c }; };
  const doorHung = (rec) => rec && rec.kind === 'house' && (rec.tier > 1 || rec.stage >= 5);
  const hasWalls = (rec) => rec && rec.kind === 'house' && (rec.tier > 1 || rec.stage >= 2);
  const inRoom = (rec, x, z, pad = 0) => { const l = toLocal(rec, x, z); return l.x > ROOM.x0 - pad && l.x < ROOM.x1 + pad && l.z > ROOM.z0 - pad && l.z < ROOM.z1 + pad; };
  const layoutOf = (rec) => decodeLayout(rec.shape);

  /* ---------- drawing a room ---------- */
  function makeItem(it, items, i) {
    const c = BY_KEY[it.key];
    const g = new THREE.Group();
    const fm = fileModel(it.key);
    if (fm) g.add(fm);
    else {
      const tpl = pieceTemplate(it.key);
      for (const m of tpl.children) { const q = new THREE.Mesh(m.geometry, m.material); q.castShadow = q.receiveShadow = true; g.add(q); }
    }
    let hands = null;
    if (it.key === 'clock') { hands = clockHands(); if (fm) hands.position.z += 0.03; g.add(hands); }
    if (c.place === 'ceiling') { // its chain up to the roof
      const len = Math.max(0.1, roofAt(it.z) - FLOOR - 0.1 - c.h + 0.3 - 0.3);
      const ch = new THREE.Mesh(CHAIN_GEO, MAT.iron); ch.scale.y = len; ch.position.y = c.h - 0.4 + 0.3; g.add(ch);
    }
    g.position.set(it.x, FLOOR + baseOf(items, it, i), it.z);
    g.rotation.y = it.r;
    return { it, g, hands };
  }
  const CHAIN_GEO = typeof document === 'undefined' ? null : (() => { const q = new THREE.CylinderGeometry(0.012, 0.012, 1, 4); q.translate(0, 0.5, 0); q.userData.shared = true; return q; })();
  const FLOOR_GEO = typeof document === 'undefined' ? null : (() => {
    const q = new THREE.BoxGeometry(ROOM.x1 - ROOM.x0 + 0.24, 0.06, ROOM.z1 - ROOM.z0 + 0.24);
    q.translate((ROOM.x0 + ROOM.x1) / 2, FLOOR - 0.03, (ROOM.z0 + ROOM.z1) / 2); q.userData.shared = true; return q;
  })();
  let floorMat = null;
  // the pieces' own files, where they are in (CABIN_FILES): loaded when the first room is drawn
  let files = null, filesIn = 0;
  function fileModel(key) {
    if (!CABIN_FILES[key] || typeof document === 'undefined') return null;
    if (!files) { files = createModels(CABIN_FILES); files.start(); }
    const c = BY_KEY[key];
    // scaled to the piece's own width (its front toward +z, as Poly Haven models stand)
    return files.has(key) ? files.make(key, { fit: 'x', size: c.w }) : null;
  }
  function dressRoom(rec, room) {
    while (room.items.length) room.g.remove(room.items.pop().g);
    room.layout = layoutOf(rec);
    room.shape = rec.shape;
    room.layout.forEach((it, i) => { const m = makeItem(it, room.layout, i); room.g.add(m.g); room.items.push(m); });
  }
  function roomOf(rec) {
    let room = rooms.get(rec);
    if (!room) {
      const g = new THREE.Group(); g.name = 'cabinRoom';
      if (!floorMat) floorMat = new THREE.MeshLambertMaterial({ map: floorTexture(), color: 0xffffff });
      const fl = new THREE.Mesh(FLOOR_GEO, floorMat); fl.receiveShadow = true; g.add(fl);
      room = { g, layout: [], shape: null, items: [] };
      rooms.set(rec, room); group.add(g);
    }
    room.g.position.set(rec.x, rec.y, rec.z); room.g.rotation.y = rec.face;
    if (room.shape !== rec.shape) dressRoom(rec, room);
    return room;
  }
  function dropRoom(rec) {
    const room = rooms.get(rec);
    if (!room) return;
    group.remove(room.g); rooms.delete(rec);
  }

  /* ---------- in and out ---------- */
  function enter(rec) {
    if (trans || act || !doorHung(rec)) return false;
    trans = { dir: 'in', rec, t: 0 }; inside = rec; placed = false;
    P.vx = P.vz = 0;
    return true;
  }
  function leave() {
    if (!inside || trans) return false;
    if (edit) cancelEdit();
    if (act) standUp(true);
    trans = { dir: 'out', rec: inside, t: 0 };
    P.vx = P.vz = 0;
    return true;
  }
  function setPlayer(rec, lx, lz, face, y) {
    const w = toWorld(rec, lx, lz);
    P.x = w.x; P.z = w.z; P.y = y; P.vx = P.vz = P.vy = 0; P.face = face + rec.face;
    P.grounded = true; P.swim = false;
  }

  /* ---------- sitting, lying, warming ---------- */
  function nearestUse(rec, x, z, r = 1.15) {
    const room = rooms.get(rec);
    if (!room) return null;
    const l = toLocal(rec, x, z);
    let best = null;
    for (const it of room.layout) {
      const c = BY_KEY[it.key];
      if (!c.use) continue;
      if (c.use === 'floorSit' && surfaceUnder(room.layout, it.key, it.x, it.z)) continue; // (pillows up on a bench are for show)
      for (const s of spotsOf(it)) {
        const d = Math.hypot(s.x - l.x, s.z - l.z) - (c.use === 'lie' ? 0.6 : 0);
        if (d < r && (!best || d < best.d)) best = { d, it, c, spot: s };
      }
    }
    return best;
  }
  function use(rec) {
    const n = nearestUse(rec, P.x, P.z);
    if (!n || act || trans) return false;
    const from = toLocal(rec, P.x, P.z);
    act = { kind: n.c.use, rec, it: n.it, c: n.c, spot: n.spot, t: 0, from: { ...from, y: P.y - rec.y - FLOOR }, warmT: 0, slept: false };
    P.vx = P.vz = 0;
    return true;
  }
  function standUp(quiet = false) {
    if (!act) return;
    const rec = act.rec, s = act.spot;
    P.tiltX = P.tiltZ = 0;
    if (act.kind !== 'warm') {
      // up and a step forward off it (to the bed's side for the bed)
      const f = act.kind === 'lie' ? act.it.r : s.face;
      let lx = s.x + Math.sin(f) * 0.6, lz = s.z + Math.cos(f) * 0.6;
      if (act.kind === 'lie') { const c = act.c; const mid = { x: act.it.x + Math.sin(act.it.r) * (c.d / 2 + 0.4), z: act.it.z + Math.cos(act.it.r) * (c.d / 2 + 0.4) }; lx = mid.x; lz = mid.z; }
      lx = Math.max(ROOM.x0 + 0.4, Math.min(ROOM.x1 - 0.4, lx)); lz = Math.max(ROOM.z0 + 0.4, Math.min(ROOM.z1 - 0.4, lz));
      setPlayer(rec, lx, lz, s.face - (act.kind === 'lie' ? Math.PI / 2 : 0), rec.y + FLOOR);
    }
    if (fadeEl && act.slept === 'dark') fadeEl.classList.remove('on');
    act = null;
    if (!quiet) P.vx = P.vz = 0;
  }
  function actPose(dt) {
    const a = act, rec = a.rec, s = a.spot;
    a.t += dt;
    const k = ease(a.t / 0.6);
    if (a.kind === 'sit' || a.kind === 'floorSit') {
      setPlayer(rec, a.from.x + (s.x - a.from.x) * k, a.from.z + (s.z - a.from.z) * k, s.face, rec.y + FLOOR);
      const pose = a.kind === 'sit' ? chairPose(s.y, a.c.cozy) : FLOOR_SIT;
      const o = mix(STAND, pose, k); o.lean += Math.sin(a.t * 1.4) * 0.02 * k; return o;
    }
    if (a.kind === 'warm') {
      setPlayer(rec, a.from.x + (s.x - a.from.x) * k, a.from.z + (s.z - a.from.z) * k, s.face, rec.y + FLOOR);
      if ((a.warmT += dt) > 3) { a.warmT = 0; onWarm(6); if (!a.told) { a.told = true; progress.toast('Home', tt('Warm by the stove'), tt('A little health back while you stay')); } }
      const o = mix(STAND, WARM, k); o.armLZ += Math.sin(a.t * 2.1) * 0.05; o.armRZ -= Math.sin(a.t * 2.1 + 1) * 0.05; return o;
    }
    // the bed: to its foot, then laid back along it (the body pivots at the feet), the head toward its far end
    const ka = ease(a.t / 0.5), kb = ease((a.t - 0.45) / 0.8);
    setPlayer(rec, a.from.x + (s.x - a.from.x) * ka, a.from.z + (s.z - a.from.z) * ka, s.face, rec.y + FLOOR + (s.y + 0.1) * kb);
    // yaw to the bed's length, then a tilt back about the body's own side: as the rig's Euler (x, y, z) angles
    tmpE.set(-1.5 * kb, P.face, 0, 'YXZ'); tmpQ.setFromEuler(tmpE); tmpE2.setFromQuaternion(tmpQ, 'XYZ');
    P.tiltX = tmpE2.x; P.face = tmpE2.y; P.tiltZ = tmpE2.z;
    if (!a.slept && a.t > 2.2) {
      const words = rested(rec);
      if (words) { a.slept = 'dark'; a.sleepT = 0; if (fadeEl) fadeEl.classList.add('on'); a.words = words; }
      else a.slept = 'awake';
    }
    if (a.slept === 'dark' && (a.sleepT += dt) > 2.2) {
      a.slept = 'done'; if (fadeEl) fadeEl.classList.remove('on');
      progress.toast('Rested', tt('You slept well in your own bed'), a.words);
    }
    return mix(STAND, LIE, ka);
  }
  const tmpE = new THREE.Euler(), tmpE2 = new THREE.Euler(), tmpQ = new THREE.Quaternion();

  /* ---------- furnishing ---------- */
  const OKM = typeof document === 'undefined' ? null : new THREE.LineBasicMaterial({ color: 0x8fdc6e, transparent: true, opacity: 0.95, depthTest: false });
  const BADM = typeof document === 'undefined' ? null : new THREE.LineBasicMaterial({ color: 0xe35a3f, transparent: true, opacity: 0.95, depthTest: false });
  function startEdit(key) {
    const rec = inside, c = BY_KEY[key];
    if (!rec || !rec.own || !placed || !c || act || trans) return false;
    const items = layoutOf(rec);
    if (items.length >= MAX_ITEMS) { progress.toast('Home', tt('The room is full'), tt('Put something away first')); return false; }
    if (items.filter((o) => o.key === key).length >= c.max) { progress.toast('Home', tt('No more of these'), tt('Put one away first')); return false; }
    if (edit) cancelEdit();
    const room = roomOf(rec);
    const ghost = makeItem({ key, x: 0, z: 0, r: 0 }, items, -1);
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([0, 1, 2, 3].map(() => new THREE.Vector3())), OKM);
    ring.renderOrder = 5; ring.frustumCulled = false;
    room.g.add(ghost.g, ring);
    edit = { rec, key, c, r: 0, ghost, ring, ok: false, why: '', at: '' };
    updateEdit(true);
    progress.toast('Home', tt(c.name), tt(c.place === 'wall' || c.place === 'hang' ? 'Walk to move it along the walls · then Place it' : 'Walk to move it · Turn it · then Place it'));
    return true;
  }
  function cancelEdit() {
    if (!edit) return;
    const room = rooms.get(edit.rec);
    if (room) { room.g.remove(edit.ghost.g, edit.ring); edit.ring.geometry.dispose(); }
    edit = null;
  }
  function turnEdit() { if (!edit || edit.c.place === 'wall' || edit.c.place === 'hang') return; edit.r = snapTurn(edit.r + Math.PI / 4); updateEdit(true); }
  function candidate() {
    const e = edit, c = e.c, rec = e.rec, l = toLocal(rec, P.x, P.z);
    const fl = P.face - rec.face, ahead = Math.max(0.85, Math.max(c.w, c.d) / 2 + 0.55);
    let x = l.x + Math.sin(fl) * ahead, z = l.z + Math.cos(fl) * ahead, r = e.r;
    if (c.place === 'wall' || c.place === 'hang') ({ x, z, r } = toWall(c, x, z));
    // kept within the room (so the outline stays in sight while you stand by a wall)
    const m = Math.max(c.w, c.d) / 2 + GAP;
    if (c.place !== 'wall' && c.place !== 'hang') { x = Math.max(ROOM.x0 + m, Math.min(ROOM.x1 - m, x)); z = Math.max(ROOM.z0 + m, Math.min(ROOM.z1 - m, z)); }
    else if (r === 0 || Math.abs(Math.abs(r) - Math.PI) < 0.01) x = Math.max(ROOM.x0 + c.w / 2 + GAP, Math.min(ROOM.x1 - c.w / 2 - GAP, x));
    else z = Math.max(ROOM.z0 + c.w / 2 + GAP, Math.min(ROOM.z1 - c.w / 2 - GAP, z));
    return snapItem({ key: c.key, x, z, r });
  }
  function updateEdit(force = false) {
    const e = edit, it = candidate(), at = `${it.x.toFixed(2)},${it.z.toFixed(2)},${it.r.toFixed(2)}`;
    if (!force && at === e.at) return;
    e.at = at; e.it = it;
    const items = layoutOf(e.rec), v = canPlace(items, it);
    e.ok = v.ok; e.why = v.why;
    e.ghost.g.position.set(it.x, FLOOR + baseOf(items, it), it.z); e.ghost.g.rotation.y = it.r;
    const cs = corners(e.c, it.x, it.z, it.r), y = FLOOR + 0.02;
    const pos = e.ring.geometry.attributes.position;
    cs.forEach(([x, z], i) => pos.setXYZ(i, x, y, z)); pos.needsUpdate = true;
    e.ring.material = e.ok ? OKM : BADM;
  }
  function placeEdit() {
    const e = edit;
    if (!e) return false;
    updateEdit(true);
    if (!e.ok) { progress.toast('Home', tt(e.why || 'Not here'), ''); return false; }
    const items = layoutOf(e.rec); items.push(e.it);
    const rec = e.rec, name = e.c.name;
    cancelEdit();
    rec.shape = encodeLayout(items);
    save(rec); roomOf(rec);
    if (sfx) sfx.play('chop', { vol: 0.5, rate: 1.5, at: { x: P.x, y: P.y + 0.5, z: P.z } });
    progress.toast('Home', tt('{thing} is in place', { thing: tt(name) }), '');
    return true;
  }
  /** put away the nearest of one kind */
  function putAway(key) {
    const rec = inside;
    if (!rec || !rec.own || act || trans) return false;
    const items = layoutOf(rec), l = toLocal(rec, P.x, P.z);
    let bi = -1, bd = Infinity;
    items.forEach((it, i) => { if (it.key === key) { const d = Math.hypot(it.x - l.x, it.z - l.z); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) return false;
    items.splice(bi, 1);
    rec.shape = encodeLayout(items);
    save(rec); roomOf(rec);
    progress.toast('Home', tt('{thing} is put away', { thing: tt(BY_KEY[key].name) }), '');
    return true;
  }

  /* ---------- per frame ---------- */
  let lightK = 0, flick = 0;
  /** out of the room at once (the house went, or you were sent somewhere else) */
  function clearInside() {
    if (act) { P.tiltX = P.tiltZ = 0; if (fadeEl && act.slept === 'dark') fadeEl.classList.remove('on'); }
    inside = null; placed = false; trans = null; act = null; cancelEdit();
  }
  function update(dt, now, houses) {
    snap = false; snapYaw = null;
    if (inside && !houses.includes(inside)) { // its record was redrawn (news of it from the server): the same house
      const same = houses.find((r) => Math.abs(r.x - inside.x) < 0.5 && Math.abs(r.z - inside.z) < 0.5 && doorHung(r));
      if (same) { if (edit) cancelEdit(); inside = same; if (act) act.rec = same; if (trans) trans.rec = same; }
      else clearInside();
    }
    // the rooms of the houses about you (furnished as their owners left them)
    const near = new Set();
    for (const rec of houses) {
      if (!hasWalls(rec)) continue;
      const d = Math.hypot(rec.x - P.x, rec.z - P.z);
      if (d < 45 || rec === inside || rooms.has(rec) && d < 60) { near.add(rec); roomOf(rec); }
    }
    for (const rec of [...rooms.keys()]) if (!near.has(rec)) dropRoom(rec);
    if (files && files.loaded !== filesIn) { filesIn = files.loaded; for (const [rec, room] of rooms) dressRoom(rec, room); } // a piece's file came in
    // through the door
    let pose = null;
    if (trans) {
      trans.t += dt;
      if (trans.t >= 0.2 && !trans.done) {
        trans.done = true; snap = true;
        const rec = trans.rec;
        if (trans.dir === 'in') {
          setPlayer(rec, DOOR_IN.x, DOOR_IN.z, Math.PI, rec.y + FLOOR); placed = true;
          { const lx = 2.9, lz = 0.95, c = Math.cos(rec.face), s = Math.sin(rec.face); snapYaw = Math.atan2(lx * c + lz * s, -lx * s + lz * c); } // (the camera back in the far front corner: the whole room in view)
          if (sfx) sfx.play('chop', { vol: 0.35, rate: 0.7, at: { x: P.x, y: P.y + 1, z: P.z } });
          const room = roomOf(rec);
          if (rec.own && !room.layout.length && !progress.state.cabinHint) { progress.state.cabinHint = 1; progress.touch(); progress.toast('Home', tt('Your own room'), tt('Tap Decorate to furnish it · sit, sleep and warm up here')); }
        } else {
          const w = toWorld(rec, DOOR_OUT.x, DOOR_OUT.z), face = rec.face; // facing out, away from the door
          if (moveTo) moveTo(w.x, w.z, face); else { P.x = w.x; P.z = w.z; P.face = face; }
          P.vx = P.vz = 0;
          inside = null; placed = false;
          snapYaw = rec.face; // (the camera out in front: you, the door and the house behind you)
        }
      }
      if (trans.t >= 0.5) trans = null;
    }
    if (inside && placed && !trans && !inRoom(inside, P.x, P.z, 0.6)) clearInside(); // (sent somewhere else: travel, a reload)
    if (act) pose = actPose(dt);
    if (edit) updateEdit();
    // the clocks, the stove's glow, the lamps
    const nt = night(), wt = worldTime();
    flick += dt;
    for (const room of rooms.values()) {
      for (const m of room.items) {
        if (m.hands) { const hr = (wt * 24) % 12, mn = (wt * 24 * 60) % 60; m.hands.userData.h.rotation.z = -hr / 12 * Math.PI * 2; m.hands.userData.m.rotation.z = -mn / 60 * Math.PI * 2; }
      }
    }
    if (MAT.glow) MAT.glow.emissiveIntensity = 0.25 + 1.6 * nt;
    if (MAT.fire) MAT.fire.emissiveIntensity = 0.9 + 0.35 * Math.sin(flick * 9) * Math.sin(flick * 3.7 + 1);
    if (inside && placed) {
      const room = rooms.get(inside);
      let k = 0.9, stove = false;
      if (room) for (const it of room.layout) { const c = BY_KEY[it.key]; if (c.light) k += c.light * (it.key === 'stove' ? 0.5 : 0.45); if (it.key === 'stove') stove = true; }
      lightK = k * (1 + (stove ? 0.08 * Math.sin(flick * 8) * Math.sin(flick * 3.1) : 0));
      if (stove && sfx) sfx.loop('fire', act && act.kind === 'warm' ? 0.75 : 0.35);
    }
    return pose;
  }

  /* ---------- the camera in the room ---------- */
  /** how far back along (ox, oz) the camera may stand and stay in the room */
  function cameraMax(x, z, ox, oz) {
    if (!inside || !placed) return Infinity;
    const rec = inside, l = toLocal(rec, x, z), c = Math.cos(rec.face), s = Math.sin(rec.face);
    const dx = ox * c - oz * s, dz = ox * s + oz * c, m = 0.2;
    let t1 = Infinity;
    for (const [p, d, lo, hi] of [[l.x, dx, ROOM.x0 + m, ROOM.x1 - m], [l.z, dz, ROOM.z0 + m, ROOM.z1 - m]]) {
      if (Math.abs(d) < 1e-9) continue;
      const a = (lo - p) / d, b = (hi - p) / d;
      t1 = Math.min(t1, Math.max(a, b));
    }
    return Math.max(0.4, t1);
  }
  function roomCeil(x, z) {
    if (!inside || !placed) return Infinity;
    const l = toLocal(inside, x, z);
    return inside.y + Math.max(FLOOR + 1.4, roofAt(Math.min(Math.abs(l.z), ROOM.z1)) - 0.3);
  }

  /* ---------- the walker's solids in the rooms: a floor to stand on, the furniture to walk round ---------- */
  function colliders(rec, out) {
    const room = rooms.get(rec);
    if (!room) return;
    const c = Math.cos(rec.face), s = Math.sin(rec.face);
    const w = (lx, lz) => ({ x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c });
    // the floor, if you are in the room (or at its door): circles you stand on
    if (inRoom(rec, P.x, P.z, 0.2)) {
      for (let x = ROOM.x0 + 0.42; x <= ROOM.x1 - 0.3; x += 0.55) for (let z = ROOM.z0 + 0.42; z <= ROOM.z1 - 0.3; z += 0.55) out.push({ ...w(x, z), r: 0.42, top: rec.y + FLOOR, kind: 'floor' });
    }
    for (const it of room.layout) {
      const cc = BY_KEY[it.key];
      if (cc.place === 'ceiling' || cc.place === 'hang' || (cc.place === 'small' && surfaceUnder(room.layout, it.key, it.x, it.z))) continue;
      // the footprint as a row of circles along its longer side
      const long = Math.max(cc.w, cc.d), short = Math.min(cc.w, cc.d), r = Math.max(0.1, short / 2 - 0.04);
      const n = Math.max(1, Math.round(long / short)), alongX = cc.w >= cc.d;
      for (let k = 0; k < n; k++) {
        const a = n > 1 ? (k / (n - 1) - 0.5) * (long - short) : 0;
        const px = alongX ? a : 0, pz = alongX ? 0 : a;
        const lx = it.x + px * Math.cos(it.r) + pz * Math.sin(it.r), lz = it.z - px * Math.sin(it.r) + pz * Math.cos(it.r);
        out.push({ ...w(lx, lz), r, top: Infinity, kind: 'furniture' });
      }
    }
  }

  /* ---------- what you can do here ---------- */
  function nearHouse(houses) {
    if (trans) return null;
    if (inside && placed) {
      const rec = inside;
      if (edit) return { mode: 'cabinPlace', label: edit.ok ? tt('Place it here') : tt(edit.why || 'Not here'), off: !edit.ok };
      if (act) return null;
      const deco = rec.own ? { alt: 'cabinDecor', altLabel: tt('Decorate') } : {};
      const l = toLocal(rec, P.x, P.z);
      if (l.z > 0.95 && Math.abs(l.x - DOOR_IN.x) < 0.8) return { mode: 'cabinOut', label: tt('Go outside'), ...deco };
      const u = nearestUse(rec, P.x, P.z);
      if (u) {
        const name = tt(u.c.name).toLowerCase();
        const label = u.c.use === 'lie' ? tt('Lie on the bed') : u.c.use === 'warm' ? tt('Warm up by the stove') : u.c.use === 'floorSit' ? tt('Sit on the cushions') : tt('Sit on the {thing}', { thing: name });
        return { mode: 'cabinUse', label, ...deco };
      }
      if (rec.own) return { mode: 'cabinDecor', label: tt('Decorate') };
      return null;
    }
    // by a house's door, outside it
    for (const rec of houses) {
      if (!doorHung(rec) || Math.abs(rec.x - P.x) > 9 || Math.abs(rec.z - P.z) > 9) continue;
      const l = toLocal(rec, P.x, P.z);
      if (l.z > 2.3 && l.z < 4.1 && Math.abs(l.x - DOOR_IN.x) < 1.05) {
        return { mode: 'cabinIn', label: rec.own ? tt('Go inside') : tt('Visit {name}\'s house', { name: rec.name || tt('Someone') }), rec };
      }
    }
    return null;
  }

  return {
    update, cameraMax, roomCeil, colliders, enter, leave, use, standUp, startEdit, cancelEdit, turnEdit, placeEdit, putAway, near: nearHouse,
    /** you are in a room (from the moment you step through the door) */
    get room() { return !!inside && (!trans || trans.dir === 'in'); },
    /** …and standing in it */
    get placed() { return !!inside && placed; },
    get inside() { return inside; },
    /** the camera should jump (behind the dark) this frame */
    get snap() { return snap; },
    /** …and where it should look from then (cam.yaw), or null */
    get snapYaw() { return snapYaw; },
    /** walking through the door, or asleep: hands off */
    get busy() { return !!trans || (!!act && act.kind === 'lie' && act.slept === 'dark'); },
    /** sitting, lying or at the stove: the walker is held where it is (the stick stands you up) */
    get holding() { return !!act; },
    get editing() { return edit ? edit.key : ''; },
    get editTurns() { return !!edit && edit.c.place !== 'wall' && edit.c.place !== 'hang'; },
    /** the lamp of the room you are in: brighter for each light in it */
    get lightK() { return lightK; },
    lightAt() { if (!inside) return null; const w = toWorld(inside, 1.25, 0); return { x: w.x, y: inside.y + 2.75, z: w.z }; },
    /** your room's pieces, for the Decorate list: [{ key, name, n, max }] and how many in all */
    counts() {
      const items = inside ? layoutOf(inside) : [];
      return { all: items.length, rows: CATALOG.map((c) => ({ key: c.key, name: c.name, n: items.filter((o) => o.key === c.key).length, max: c.max })) };
    },
    /** a house came down or changed hands: let its room go */
    forget(rec) { if (rec === inside) clearInside(); dropRoom(rec); },
    /** testing aid */
    debug() { return { inside: !!inside, placed, rooms: rooms.size, act: act && act.kind, edit: edit && { key: edit.key, ok: edit.ok, why: edit.why } }; },
  };
}
