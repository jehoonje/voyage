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
import { KINDS, KIND_CODE } from './houseKinds.js';
import { STAND, seatSpots, seatPose, sitDown, stepOff, wayTo, stepping, WALK, bedSpot, wayToBed, lieDown, lieTime } from './seats.js';

/* ---------------------------------------------------------------- the room
   Through the door you step into a room of its own (as into an igloo, behind a moment of dark): a little roomier than
   the cabin looks from outside, 8.1 × 6.4 m, so there is space to walk about among the furniture. It is drawn only for whoever is in it, UP
   metres over the house (out of everyone's sight, and the walker stands on its floor); the players about you see you
   in the cabin itself (netPos).
   The house's frame: metres, y up from the plot's ground (plus UP for the room), the door toward +z. */
export const UP = 60;
export const FLOOR = 0.45;                                    // the floor's top over the plot's ground
export const ROOM = { x0: -2.8, x1: 5.3, z0: -3.2, z1: 3.2 }; // the logs' inner faces: 8.1 × 6.4 m
/** the frame the layout code measures places in: 1.1's hall (16.2 × 12.8 m), with this room in its middle, so an
 *  older app draws each piece where it stands here (in the middle of its bigger room) */
export const CODE = { x0: -6.85, x1: 9.35, z0: -6.4, z1: 6.4 };
export const WALL_H = 2.4;                                    // the walls (the roof rises to a ridge 1.6 m higher)
export const ROOF_K = 0.5;                                    // the roof's pitch (metres up for each metre in from the eaves)
export const DOOR_IN = { x: 1.25, z: ROOM.z1 - 0.85 };        // where you stand coming in (facing in)
export const DOOR_OUT = { x: 0.55, z: 2.95 };                 // and going out (on the step or the porch, outside)
const CABIN = { x0: -1.21, x1: 3.71, z0: -2.06, z1: 2.06 };   // the cabin's own walls (outside, where the others see you)
const LOG_ZONE = { x: DOOR_OUT.x, w: 1.05, z0: 2.3, z1: 4.1 }; // (where by the log house's door you can go in)
const DOOR_CLEAR = { x0: 0.45, x1: 2.05, z0: ROOM.z1 - 1.05, z1: ROOM.z1 }; // kept clear inside the door
/** openings in the walls: [wall, from, to, bottom, top] (along x for the front and back walls, z for the gables) */
const WIN = [0.95, 1.95];
const win = (wall, mid) => [wall, mid - 0.55, mid + 0.55, ...WIN];
const OPENINGS = [['front', 0.7, 1.8, 0, 2.1], // the door (always first), then the windows down each wall
  ...[-1.25, 3.75].map((x) => win('front', x)), ...[-1.25, 1.25, 3.75].map((x) => win('back', x)),
  win('left', 0), win('right', 0)];
/** the underside of the roof over a point of the room (above the floor's frame: the plot's ground) */
export const roofAt = (lz, style = 'log') => (KINDS[style] && KINDS[style].flat ? FLOOR + KINDS[style].flat : FLOOR + WALL_H + ROOF_K * Math.max(0, ROOM.z1 - Math.abs(lz)));
export const MAX_ITEMS = 40;
const HANG = 0.9; // (how far a chandelier hangs under the roof on its chain)

/* ---------------------------------------------------------------- the pieces
   w × d × h: the footprint (w along the piece's own x, d toward its front, +z) and height, metres.
   place: floor | wall (stands on the floor, back to a wall) | hang (on a wall, up high) | ceiling | small (on the floor,
   or up on a surface it is over) | rug (flat on the floor: other pieces stand on it, only rugs keep apart from it).
   top: a surface small pieces can stand on. use: what you can do with it (inset: how far in from its front you sit).
   seat / front: how high its seat is, and where (on its own z) the seat's front edge is, measured off each model: where
   on it you sit and how the legs go over the edge comes from these (seats.js). span: the width there is to sit in
   between its arms, when that is less than w. A floor seat's lift: its height; inset: where on its z the hips go.
   bed: how one lies on it (seats.js lieDown).
   cat: its tab in the Decorate list. src: the Poly Haven model it is drawn from (null: drawn here only). */
export const CATALOG = [
  // (the first seventeen keep their order: a house's layout code names a piece by its place in this list, and the
  // app's older versions know only these; new pieces go on the end, and an older version leaves out what it doesn't know)
  { key: 'stove', name: 'Barrel stove', cat: 'light', w: 0.6, d: 0.6, h: 0.87, place: 'floor', use: 'warm', light: 1, max: 2, src: 'barrel_stove' },
  { key: 'chandelier', name: 'Lantern chandelier', cat: 'light', w: 0.6, d: 0.59, h: 0.91, place: 'ceiling', light: 3, max: 3, src: 'lantern_chandelier_01' },
  { key: 'woodLantern', name: 'Wooden lantern', cat: 'light', w: 0.22, d: 0.23, h: 0.53, place: 'small', light: 1, max: 8, src: 'wooden_lantern_01' },
  { key: 'oilLantern', name: 'Oil lamp', cat: 'light', w: 0.15, d: 0.15, h: 0.55, place: 'small', light: 1, max: 8, src: 'vintage_oil_lamp' },
  { key: 'diningTable', name: 'Dining table', cat: 'table', w: 1.95, d: 1.2, h: 0.76, place: 'floor', top: 0.76, max: 2, src: 'dining_table' },
  { key: 'smallTable', name: 'Small table', cat: 'table', w: 0.92, d: 0.44, h: 0.53, place: 'floor', top: 0.53, max: 6, src: 'small_wooden_table_01' },
  { key: 'simpleTable', name: 'Plain table', cat: 'table', w: 1.06, d: 0.66, h: 0.75, place: 'floor', top: 0.75, max: 3, src: 'wooden_table_02' },
  { key: 'chair', name: 'Wooden chair', cat: 'seat', w: 0.43, d: 0.54, h: 0.95, place: 'floor', use: 'sit', seat: 0.45, front: 0.265, max: 12, src: 'painted_wooden_chair_01' },
  { key: 'bench', name: 'Wooden bench', cat: 'seat', w: 1.17, d: 0.5, h: 0.89, place: 'floor', top: 0.65, use: 'sit', seat: 0.65, front: 0.25, seats: 2, span: 1.0, max: 4, src: 'painted_wooden_bench' },
  { key: 'armchair', name: 'Armchair', cat: 'seat', w: 0.85, d: 0.77, h: 1.07, place: 'floor', top: 0.49, use: 'sit', seat: 0.5, front: 0.355, cozy: 1, max: 3, src: 'ArmChair_01' },
  { key: 'bed', name: 'Day bed', cat: 'seat', w: 1.97, d: 0.86, h: 1.13, place: 'floor', use: 'lie', top: 0.52, bed: { x: -0.1, z: 0.05, front: 0.37, prop: 0.2, nod: 0.12 }, max: 2, src: 'vintage_day_bed' },
  { key: 'shelves', name: 'Display shelves', cat: 'storage', w: 1.08, d: 0.37, h: 1.56, place: 'wall', max: 6, src: 'wooden_display_shelves_01' },
  { key: 'cabinet', name: 'Cabinet', cat: 'storage', w: 1.0, d: 0.52, h: 0.99, place: 'wall', top: 0.99, max: 4, src: 'painted_wooden_cabinet' },
  { key: 'crate', name: 'Wooden crate', cat: 'storage', w: 0.95, d: 0.43, h: 0.38, place: 'floor', top: 0.38, use: 'sit', seat: 0.38, front: 0.2, max: 8, src: 'wooden_crate_02' },
  { key: 'clock', name: 'Wall clock', cat: 'decor', w: 0.34, d: 0.05, h: 0.34, place: 'hang', at: 1.62, max: 2, src: 'wall_clock' },
  { key: 'pillows', name: 'Throw pillows', cat: 'decor', w: 0.7, d: 0.34, h: 0.34, place: 'small', use: 'floorSit', inset: 0.29, max: 8, src: 'throw_pillows_01' },
  { key: 'pot', name: 'Lidded pot', cat: 'decor', w: 0.42, d: 0.32, h: 0.24, place: 'small', max: 10, src: 'ceramic_pot' },
  // ---- added in 1.2 (an older app leaves these out of the room it draws)
  { key: 'rockingChair', name: 'Rocking chair', cat: 'seat', w: 0.7, d: 0.83, h: 0.98, place: 'floor', use: 'sit', seat: 0.43, front: 0.345, cozy: 1, max: 3, src: 'Rockingchair_01' },
  { key: 'woodSofa', name: 'Painted settee', cat: 'seat', w: 2.0, d: 0.64, h: 1.04, place: 'floor', top: 0.5, use: 'sit', seat: 0.5, front: 0.315, seats: 3, max: 2, src: 'painted_wooden_sofa' },
  { key: 'sofa', name: 'Sofa', cat: 'seat', w: 1.6, d: 0.67, h: 0.81, place: 'floor', top: 0.39, use: 'sit', seat: 0.4, front: 0.31, seats: 2, span: 1.16, cozy: 1, max: 2, src: 'Sofa_01' },
  { key: 'ottoman', name: 'Leather ottoman', cat: 'seat', w: 0.66, d: 0.46, h: 0.47, place: 'floor', top: 0.46, use: 'sit', seat: 0.46, front: 0.215, max: 4, src: 'Ottoman_01' },
  { key: 'stool', name: 'Wooden stool', cat: 'seat', w: 0.38, d: 0.4, h: 0.57, place: 'floor', top: 0.57, use: 'sit', seat: 0.57, front: 0.2, max: 8, src: 'painted_wooden_stool' },
  { key: 'chair2', name: 'Ladder-back chair', cat: 'seat', w: 0.5, d: 0.52, h: 0.99, place: 'floor', use: 'sit', seat: 0.46, front: 0.26, max: 12, src: 'painted_wooden_chair_02' },
  { key: 'paintedTable', name: 'Farmhouse table', cat: 'table', w: 1.9, d: 0.9, h: 0.76, place: 'floor', top: 0.76, max: 2, src: 'painted_wooden_table' },
  { key: 'nightstand', name: 'Nightstand', cat: 'table', w: 0.5, d: 0.5, h: 0.61, place: 'floor', top: 0.61, max: 6, src: 'painted_wooden_nightstand' },
  { key: 'sideTable', name: 'Side table', cat: 'table', w: 0.55, d: 0.45, h: 0.55, place: 'floor', top: 0.55, max: 6, src: 'side_table_01' },
  { key: 'bookcase', name: 'Old bookcase', cat: 'storage', w: 1.15, d: 0.49, h: 1.73, place: 'wall', max: 4, src: 'wooden_bookshelf_worn' },
  { key: 'paintedShelves', name: 'Painted shelf', cat: 'storage', w: 0.51, d: 0.37, h: 1.13, place: 'wall', top: 1.13, max: 6, src: 'painted_wooden_shelves' },
  { key: 'tallShelf', name: 'Tall shelf', cat: 'storage', w: 0.9, d: 0.23, h: 1.87, place: 'wall', max: 4, src: 'Shelf_01' },
  { key: 'hutch', name: 'Painted hutch', cat: 'storage', w: 0.8, d: 0.58, h: 2.06, place: 'wall', max: 3, src: 'painted_wooden_cabinet_02' },
  { key: 'basket', name: 'Wicker basket', cat: 'storage', w: 0.35, d: 0.26, h: 0.2, place: 'small', max: 6, src: 'wicker_basket_02' },
  { key: 'bucket', name: 'Wooden bucket', cat: 'storage', w: 0.37, d: 0.34, h: 0.55, place: 'small', max: 6, src: 'wooden_bucket_01' },
  { key: 'candles', name: 'Candles', cat: 'light', w: 0.2, d: 0.18, h: 0.22, place: 'small', light: 1, max: 10, src: null },
  { key: 'enamelPot', name: 'Enamel pot', cat: 'decor', w: 0.26, d: 0.18, h: 0.18, place: 'small', max: 6, src: 'pot_enamel_01' },
  { key: 'succulent', name: 'Potted succulent', cat: 'decor', w: 0.17, d: 0.19, h: 0.27, place: 'small', max: 10, src: 'potted_plant_04' },
  { key: 'clayPlanter', name: 'Clay planter', cat: 'decor', w: 0.27, d: 0.26, h: 0.22, place: 'small', max: 10, src: 'planter_pot_clay' },
  { key: 'frame', name: 'Picture frame', cat: 'decor', w: 0.5, d: 0.02, h: 0.71, place: 'hang', at: 1.6, max: 8, src: 'hanging_picture_frame_01' },
  { key: 'print', name: 'Framed print', cat: 'decor', w: 0.7, d: 0.03, h: 0.47, place: 'hang', at: 1.6, max: 8, src: 'hanging_picture_frame_02' },
  { key: 'painting', name: 'Landscape painting', cat: 'decor', w: 0.6, d: 0.02, h: 0.46, place: 'hang', at: 1.6, max: 8, src: 'fancy_picture_frame_01' },
  { key: 'mirror', name: 'Mirror', cat: 'decor', w: 0.49, d: 0.03, h: 0.74, place: 'hang', at: 1.55, max: 3, src: 'ornate_mirror_01' },
  { key: 'axe', name: 'Wood axe', cat: 'decor', w: 0.21, d: 0.05, h: 0.63, place: 'hang', at: 1.4, max: 2, src: 'wooden_axe' },
  { key: 'ukulele', name: 'Ukulele', cat: 'decor', w: 0.18, d: 0.05, h: 0.53, place: 'hang', at: 1.35, max: 3, src: 'Ukulele_01' },
  { key: 'rugRound', name: 'Round rug', cat: 'decor', w: 2.0, d: 2.0, h: 0.02, place: 'rug', max: 4, src: null },
  { key: 'rugWool', name: 'Wool rug', cat: 'decor', w: 2.4, d: 1.6, h: 0.02, place: 'rug', max: 4, src: null },
  // ---- with the hanok, the house on the water and the desert house: made for them, at home in any (tools/room-*.blend.py).
  // (lift: how high you sit on a floor seat; hang: a longer chain. The code's numbers end at 62, so one is left.)
  { key: 'soban', name: 'Soban table', cat: 'table', w: 0.72, d: 0.5, h: 0.3, place: 'floor', top: 0.29, max: 6, src: null },
  { key: 'byeongpung', name: 'Folding screen', cat: 'decor', w: 1.78, d: 0.32, h: 1.56, place: 'floor', max: 3, src: null },
  { key: 'bandaji', name: 'Bandaji chest', cat: 'storage', w: 1.0, d: 0.49, h: 0.8, place: 'wall', top: 0.8, max: 4, src: null },
  { key: 'jang', name: 'Three-tier wardrobe', cat: 'storage', w: 1.12, d: 0.49, h: 1.62, place: 'wall', max: 3, src: null },
  { key: 'boryo', name: 'Boryo floor seat', cat: 'seat', w: 1.77, d: 0.91, h: 0.53, place: 'floor', use: 'floorSit', lift: 0.135, inset: -0.17, max: 3, src: null },
  { key: 'yo', name: 'Floor bedding', cat: 'seat', w: 2.0, d: 1.18, h: 0.26, place: 'floor', use: 'lie', top: 0.17, bed: { x: -0.14, z: 0, front: 0.53, low: 1, prop: 0.2, nod: 0.12 }, max: 3, src: null },
  { key: 'bangseok', name: 'Silk floor cushion', cat: 'seat', w: 0.6, d: 0.6, h: 0.1, place: 'small', use: 'floorSit', lift: 0.095, inset: -0.06, max: 10, src: null },
  { key: 'deungjan', name: 'Paper floor lamp', cat: 'light', w: 0.3, d: 0.3, h: 0.81, place: 'small', light: 1, max: 6, src: null },
  { key: 'moonJar', name: 'Moon jar', cat: 'decor', w: 0.4, d: 0.39, h: 0.41, place: 'small', max: 6, src: null },
  { key: 'rattanChair', name: 'Rattan armchair', cat: 'seat', w: 0.9, d: 0.77, h: 1.02, place: 'floor', use: 'sit', seat: 0.46, front: 0.355, cozy: 1, max: 6, src: null },
  { key: 'canopyBed', name: 'Canopy bed', cat: 'seat', w: 2.14, d: 1.52, h: 2.03, place: 'floor', use: 'lie', top: 0.5, bed: { x: -0.03, z: 0.4, front: 0.68, prop: 0.3, nod: 0.15 }, max: 2, src: null },
  { key: 'surfboard', name: 'Surfboard', cat: 'decor', w: 0.5, d: 0.22, h: 1.98, place: 'wall', max: 4, src: null },
  { key: 'pottedPalm', name: 'Potted palm', cat: 'decor', w: 0.86, d: 0.86, h: 1.0, place: 'floor', round: 0.24, max: 6, src: null },
  { key: 'wovenLamp', name: 'Woven bamboo lamp', cat: 'light', w: 0.5, d: 0.5, h: 0.46, place: 'ceiling', light: 2, hang: 1.35, max: 4, src: null },
  { key: 'divan', name: 'Desert divan', cat: 'seat', w: 2.0, d: 0.83, h: 0.72, place: 'floor', top: 0.36, use: 'sit', seat: 0.36, front: 0.385, seats: 3, span: 1.44, cozy: 1, max: 4, src: null },
  { key: 'brassTable', name: 'Brass tray table', cat: 'table', w: 0.78, d: 0.78, h: 0.44, place: 'floor', top: 0.42, max: 4, src: null },
  { key: 'starLantern', name: 'Pierced brass lantern', cat: 'light', w: 0.3, d: 0.3, h: 0.58, place: 'small', light: 1, max: 8, src: null },
  { key: 'kilim', name: 'Kilim rug', cat: 'decor', w: 2.52, d: 1.6, h: 0.02, place: 'rug', max: 4, src: null },
];
/** the Decorate list's tabs, in order */
export const CATS = ['seat', 'table', 'storage', 'light', 'decor'];
export const BY_KEY = Object.fromEntries(CATALOG.map((c, i) => [c.key, { ...c, id: i }]));
const BY_ID = CATALOG.map((c) => BY_KEY[c.key]);
const RISING = 100; // (seatOn: added to a piece's number while one gets up from it)
/** pillows go up onto the things you sit and lie on; lamps and pots onto tables and shelves */
const SOFT = new Set(['bench', 'bed', 'armchair', 'crate', 'woodSofa', 'sofa', 'ottoman', 'yo', 'canopyBed', 'divan']), CUSHION = new Set(['pillows', 'bangseok']);
const BY_18 = 44; // (pieces from here on: walked round a little closer, colliders())

/* ---------------------------------------------------------------- the layout code: 'w' then four characters a piece
   (which, x, z, turn: 64 steps across the room each way, 16 turns), the URL-safe base-64 letters the server's shape
   check allows ('0': an empty room) */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const STEPS = 512, QX = (CODE.x1 - CODE.x0) / STEPS, QZ = (CODE.z1 - CODE.z0) / STEPS, TURNS = 16;
const qx = (x) => Math.max(0, Math.min(STEPS - 1, Math.round((x - CODE.x0) / QX - 0.5)));
const qz = (z) => Math.max(0, Math.min(STEPS - 1, Math.round((z - CODE.z0) / QZ - 0.5)));
const ux = (i) => CODE.x0 + (i + 0.5) * QX, uz = (i) => CODE.z0 + (i + 0.5) * QZ;
const qr = (r) => ((Math.round(r / (Math.PI * 2 / TURNS)) % TURNS) + TURNS) % TURNS;
/** a turn to one of the sixteen the code keeps */
export const snapTurn = (r) => qr(r) * (Math.PI * 2 / TURNS);
/** a piece as the code keeps it (its place rounded to the code's steps) */
export const snapItem = (it) => ({ key: it.key, x: ux(qx(it.x)), z: uz(qz(it.z)), r: snapTurn(it.r || 0) });

// 'w_' then five letters a piece: which (6 bits), x and z (9 bits each: 512 steps across CODE), turn (4 bits).
// (An older 'w' code, four letters a piece with 64 steps, still reads: each piece where it was across the room. A room
// furnished in 1.1's hall, with pieces out past these walls, is drawn in to fit: fitLayout.)
//
// A piece this version doesn't know (one added later, or not a piece at all: KIND below) is left out of the room it
// draws, but its letters are kept and written back when the room is changed (extrasOf), so nothing newer is lost.
const KIND = 63; // the last number a piece can have stands for what kind of house this is (houseKinds.js), its x saying which
const five = (v) => { let s = ''; for (let k = 4; k >= 0; k--) s += B64[Math.floor(v / 64 ** k) % 64]; return s; };
/** the letters of what is in a code and is no piece known here */
export function extrasOf(shape) {
  const out = [];
  if (typeof shape !== 'string' || !shape.startsWith('w_') || (shape.length - 2) % 5) return out;
  for (let i = 2; i < shape.length; i += 5) { const id = B64.indexOf(shape[i]) * 4 + Math.floor(B64.indexOf(shape[i + 1]) / 16); if (id >= CATALOG.length) out.push(shape.slice(i, i + 5)); }
  return out;
}
/** what kind of house a code belongs to: 'log', or one of houseKinds.js */
export function kindOf(shape) {
  for (const e of extrasOf(shape)) {
    const n = [...e].reduce((a, ch) => a * 64 + B64.indexOf(ch), 0);
    if (Math.floor(n / 2 ** 22) === KIND) return KIND_CODE[Math.floor(n / 2 ** 13) % STEPS] || 'log';
  }
  return 'log';
}
/** an empty room's code for a new house of this kind */
export const kindShape = (kind) => { const i = KIND_CODE.indexOf(kind); return i > 0 ? 'w_' + five(KIND * 2 ** 22 + i * 2 ** 13) : '0'; };
export function encodeLayout(items, extras = []) {
  if ((!items || !items.length) && !extras.length) return '0';
  let s = 'w_' + extras.slice(0, 60).join(''); // (first, so that a full room never pushes them out)
  for (const it of (items || []).slice(0, MAX_ITEMS)) {
    const c = BY_KEY[it.key];
    if (!c) continue;
    const v = c.id * 2 ** 22 + qx(it.x) * 2 ** 13 + qz(it.z) * 16 + qr(it.r || 0); // 28 bits
    s += five(v);
  }
  return s.length > 2 ? s : '0';
}
export function decodeLayout(shape) {
  const out = [];
  if (typeof shape !== 'string' || shape[0] !== 'w') return out;
  const wide = shape[1] === '_', from = wide ? 2 : 1, per = wide ? 5 : 4;
  if ((shape.length - from) % per) return out;
  const count = {};
  for (let i = from; i + per <= shape.length && out.length < MAX_ITEMS; i += per) {
    const d = Array.from({ length: per }, (_, k) => B64.indexOf(shape[i + k]));
    if (d.some((n) => n < 0)) return [];
    let v;
    if (wide) { const n = d.reduce((a, b) => a * 64 + b, 0); v = [Math.floor(n / 2 ** 22), Math.floor(n / 2 ** 13) % STEPS, Math.floor(n / 16) % STEPS, n % 16]; }
    else v = [d[0], d[1] * 8 + 4, d[2] * 8 + 4, d[3]];
    const c = BY_ID[v[0]];
    if (!c || v[3] >= TURNS) continue;
    if ((count[c.key] = (count[c.key] || 0) + 1) > c.max) continue;
    out.push({ key: c.key, x: ux(v[1]), z: uz(v[2]), r: v[3] * (Math.PI * 2 / TURNS) });
  }
  return out.some((it) => !inRect(it.x, it.z, ROOM)) ? fitLayout(out) : out;
}
/** a room furnished in 1.1's hall (16.2 × 12.8 m), into this room: each piece drawn in halfway to the middle, then
 *  set down in order where it may go — where it lands, or the nearest free spot, or (no room left) put away. The same
 *  code always comes out the same, for everyone who sees it. */
export function fitLayout(items) {
  const cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2, out = [];
  for (const it0 of items) {
    const c = BY_KEY[it0.key];
    if (!c) continue;
    let it = { key: it0.key, x: cx + (it0.x - cx) / 2, z: cz + (it0.z - cz) / 2, r: it0.r };
    if (c.place === 'wall' || c.place === 'hang') { const w = toWall(c, it.x, it.z); it = { ...it, x: w.x, z: w.z, r: w.r }; }
    const spot = freeSpot(out, snapItem(it));
    if (spot) out.push(spot);
  }
  return out;
}
/** the nearest place to it where a piece may go (rings out to maxR metres; wall pieces along the walls), or null */
export function freeSpot(items, it, skip = -1, maxR = 3) {
  if (canPlace(items, it, skip).ok) return it;
  const c = BY_KEY[it.key];
  for (let rad = 0.2; rad <= maxR + 0.01; rad += 0.2) {
    const n = Math.max(8, Math.round(rad * 14));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      let q = { key: it.key, x: it.x + Math.sin(a) * rad, z: it.z + Math.cos(a) * rad, r: it.r };
      if (c.place === 'wall' || c.place === 'hang') { const w = toWall(c, q.x, q.z); q = { ...q, x: w.x, z: w.z, r: w.r }; }
      q = snapItem(q);
      if (canPlace(items, q, skip).ok) return q;
    }
  }
  return null;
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
    if (!c || !c.top || CUSHION.has(key) !== SOFT.has(it.key) || !over(c, it, x, z)) return;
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
export function baseOf(items, it, i = -1, style = 'log') {
  const c = BY_KEY[it.key];
  if (c.place === 'hang') return c.at - c.h / 2;
  if (c.place === 'ceiling') { // (under a flat ceiling on a short chain; a lamp on a long one never lower than a head)
    const top = roofAt(it.z, style) - FLOOR, flat = KINDS[style] && KINDS[style].flat;
    return flat ? top - 0.2 - c.h : c.hang ? Math.min(top - 0.08 - c.h, Math.max(2.05, top - c.hang - c.h)) : top - HANG - c.h;
  }
  if (c.place === 'small') { const s = surfaceUnder(items, it.key, it.x, it.z, i); return s ? s.top : 0; }
  if (c.place === 'rug') return 0.004; // (just over the boards)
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
    for (const [w, a, b, lo, hi] of OPENINGS) if (w === wall && along + half > a && along - half < b && y1 > lo && y0 < hi) return { ok: false, why: lo === 0 ? 'Keep the door clear' : 'A window is there' };
  }
  if (c.place === 'hang') {
    for (const o of others) {
      const oc = BY_KEY[o.key];
      if ((oc.place === 'hang' || (oc.place === 'wall' && oc.h > c.at - c.h / 2)) && overlap(P, corners(oc, o.x, o.z, o.r), 0.01)) return { ok: false, why: 'Something is in the way' };
    }
    return { ok: true, why: '' };
  }
  if (c.place === 'rug') { // anywhere on the floor, under the rest; only not on another rug
    for (const [i, o] of items.entries()) if (i !== skip && o.key && BY_KEY[o.key] && BY_KEY[o.key].place === 'rug' && overlap(P, corners(BY_KEY[o.key], o.x, o.z, o.r))) return { ok: false, why: 'Something is in the way' };
    return { ok: true, why: '' };
  }
  if (overlap(P, rectPoly(DOOR_CLEAR), 0)) return { ok: false, why: 'Keep the door clear' };
  if (c.place === 'small') {
    const s = surfaceUnder(items, it.key, it.x, it.z, skip);
    for (const [i, o] of items.entries()) {
      if (i === skip || (s && i === s.i)) continue;
      const oc = BY_KEY[o.key];
      if (oc.place === 'ceiling' || oc.place === 'hang' || oc.place === 'rug') continue;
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
    if (oc.place === 'ceiling' || oc.place === 'hang' || oc.place === 'rug') continue;
    if (oc.place === 'small' && surfaceUnder(items, o.key, o.x, o.z, i)) continue; // (it goes where its surface goes)
    if (overlap(P, corners(oc, o.x, o.z, o.r))) return { ok: false, why: 'Something is in the way' };
  }
  return { ok: true, why: '' };
}
/** what a new house of each kind has in its room to begin with (yours to change): [piece, x, z, turn] */
const PI = Math.PI;
const FIRST = {
  hanok: [['byeongpung', 1.25, -2.96, 0], ['boryo', 1.25, -2.28, 0], ['soban', 1.25, -1.42, 0], ['bangseok', 0.45, -0.75, PI + 0.4], ['bangseok', 2.05, -0.75, PI - 0.4], ['bandaji', -2.5, -1.9, PI / 2], ['moonJar', -2.5, -1.9, PI / 2],
    ['jang', 5.0, -1.9, -PI / 2], ['deungjan', 2.75, -2.75, 0], ['yo', 3.85, 0.95, 0]],
  stilt: [['canopyBed', -1.6, -2.38, 0], ['wovenLamp', 1.25, 0, 0], ['rugRound', 2.7, -1.25, 0], ['rattanChair', 1.9, -1.9, 0.5], ['rattanChair', 3.5, -1.9, -0.5], ['sideTable', 2.7, -2.4, 0], ['candles', 2.7, -2.4, 0], ['pottedPalm', 4.75, -2.65, 0], ['surfboard', 5.1, 1.7, -PI / 2]],
  adobe: [['kilim', 1.25, -1.35, 0], ['divan', 1.25, -2.72, 0], ['brassTable', 1.25, -1.5, 0], ['starLantern', 1.25, -1.5, 0], ['divan', 4.82, 0, -PI / 2], ['pottedPalm', 4.7, -2.65, 0], ['starLantern', -0.2, -2.9, 0], ['clayPlanter', -2.4, -2.8, 0]],
};
export const firstRoom = (style) => (FIRST[style] || []).map(([key, x, z, r]) => { const c = BY_KEY[key], q = c.place === 'wall' ? toWall(c, x, z) : { x, z, r }; return snapItem({ key, x: q.x, z: q.z, r: q.r }); });
/** where you sit or lie on a piece: [{ x, z, face, y }] in the house frame (y over the floor) */
export function spotsOf(it) {
  const c = BY_KEY[it.key], co = Math.cos(it.r), si = Math.sin(it.r);
  const at = (a, b) => ({ x: it.x + a * co + b * si, z: it.z - a * si + b * co });
  if (c.use === 'sit' || c.use === 'floorSit') return seatSpots(c).map((q) => ({ ...at(q.x, q.z), face: it.r, y: c.use === 'floorSit' ? c.lift || 0 : c.seat, own: q }));
  if (c.use === 'lie') { const q = bedSpot(c); return [{ ...at(q.x, q.z), face: it.r + Math.PI / 2, y: c.top, own: q }]; } // where the hips lie, the feet toward its +x end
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
    case 'candles': for (const [x, z, h] of [[-0.05, 0.02, 0.2], [0.05, 0.04, 0.14], [0.0, -0.05, 0.1]]) {
      cyl(M.cream, x, 0, z, 0.032, 0.03, h, 10); cyl(M.fire, x, h, z, 0.012, 0.004, 0.03, 6);
    } box(M.brass, 0, 0, 0, 0.2, 0.012, 0.18); break;
    case 'rugRound': { // a braided rug: rings of wool round a middle, each a little higher than the one round it
      const ring = [M.wool, M.linen, M.oak, M.linen, M.red, M.wool, M.linen, M.green, M.oak, M.linen];
      ring.forEach((m, i) => cyl(m, 0, 0.001 * i, 0, 1.0 - i * 0.095, 1.0 - i * 0.095, 0.012, 40));
      break;
    }
    case 'rugWool': box(M.red, 0, 0, 0, 2.4, 0.012, 1.6); box(M.cream, 0, 0.001, 0, 2.2, 0.012, 1.4); box(M.wool, 0, 0.002, 0, 2.08, 0.012, 1.28);
      for (const z of [-0.3, 0, 0.3]) box(M.cream, 0, 0.003, z, 1.7, 0.012, 0.06); break;
    default: { const c = BY_KEY[key] || { w: 0.4, d: 0.4, h: 0.4 }; box(M.wood, 0, 0, 0, c.w, c.h, Math.max(0.02, c.d)); } // (until its file is in)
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

/** the room's shell: a plank floor, log walls with their door and windows, the gable ends and the roof's underside
 *  with its beams (merged per material, made once, shared by whichever house you are in) */
const PANE = typeof document === 'undefined' ? null : lam(0xd8e8f2, { emissive: 0xbcd6ee, emissiveIntensity: 0.8 });
function buildShell(tex) {
  // merged per material within each part of the room (floor, each wall, the roof), so a part can be hidden on its own
  // (furnishing: the roof and the walls nearest the camera stand aside)
  const parts = new Map();
  let part = 'floor';
  const add = (mat, g) => { const k = part + '#' + mat.uuid; if (!parts.has(k)) parts.set(k, { mat, part, list: [] }); parts.get(k).list.push(g); };
  const box = (mat, x, y, z, w, h, d, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); if (rx) g.rotateX(rx); g.translate(x, y, z); add(mat, g); };
  const logA = lam(0x8a6038), logB = lam(0x7a5230), dark = MAT.dark, R = 0.15, ROW = 0.28;
  const floorMat = new THREE.MeshLambertMaterial({ map: tex.clone(), color: 0xffffff });
  floorMat.map.repeat.set(3.4, 5.2); floorMat.map.needsUpdate = true;
  // the floor
  { const g = new THREE.BoxGeometry(ROOM.x1 - ROOM.x0 + 0.5, 0.12, ROOM.z1 - ROOM.z0 + 0.5); g.translate((ROOM.x0 + ROOM.x1) / 2, FLOOR - 0.06, (ROOM.z0 + ROOM.z1) / 2); add(floorMat, g); }
  // a log from a to b along one wall (x along the front/back walls, z along the gables)
  const log = (wall, a, b, y, row) => {
    if (b - a < 0.05) return;
    part = wall;
    const len = b - a, mid = (a + b) / 2, g = new THREE.CylinderGeometry(R, R, len, 9);
    g.rotateZ(Math.PI / 2);
    if (wall === 'left' || wall === 'right') g.rotateY(Math.PI / 2);
    const off = R - 0.02;
    if (wall === 'back') g.translate(mid, y, ROOM.z0 - off);
    else if (wall === 'front') g.translate(mid, y, ROOM.z1 + off);
    else if (wall === 'left') g.translate(ROOM.x0 - off, y, mid);
    else g.translate(ROOM.x1 + off, y, mid);
    add(row % 2 ? logA : logB, g);
  };
  const span = { back: [ROOM.x0 - 0.3, ROOM.x1 + 0.3], front: [ROOM.x0 - 0.3, ROOM.x1 + 0.3], left: [ROOM.z0, ROOM.z1], right: [ROOM.z0, ROOM.z1] };
  const rows = Math.round(WALL_H / ROW);
  for (const wall of ['back', 'front', 'left', 'right']) {
    const holes = OPENINGS.filter((o) => o[0] === wall);
    for (let i = 0; i < rows; i++) {
      const yc = (i + 0.5) * ROW; // over the floor
      let cuts = [span[wall]];
      for (const [, a, b, lo, hi] of holes) {
        if (yc + R * 0.6 < lo || yc - R * 0.6 > hi) continue;
        cuts = cuts.flatMap(([u, v]) => (b <= u || a >= v ? [[u, v]] : [[u, Math.max(u, a)], [Math.min(v, b), v]]));
      }
      for (const [u, v] of cuts) log(wall, u, v, FLOOR + yc, i + (wall === 'left' || wall === 'right' ? 1 : 0));
    }
  }
  // the gable ends: shorter logs up under the roof
  for (let i = 0; ; i++) {
    const hh = (i + 0.5) * ROW, half = ROOM.z1 - hh / ROOF_K;
    if (half < 0.15) break;
    for (const wall of ['left', 'right']) log(wall, -half, half, FLOOR + WALL_H + hh, i);
  }
  // the roof's underside: boards from the eaves up to the ridge, rafters under them, a ridge beam and two tie beams
  part = 'roof';
  const run = ROOM.z1 + 0.1, rise = run * ROOF_K, slope = Math.atan2(rise, run), slant = Math.hypot(run, rise) + 0.1, L = ROOM.x1 - ROOM.x0 + 0.6;
  const roofMat = new THREE.MeshLambertMaterial({ map: tex.clone(), color: 0xc9a27a });
  roofMat.map.repeat.set(3.9, 1.75); roofMat.map.needsUpdate = true;
  for (const sz of [-1, 1]) {
    const g = new THREE.BoxGeometry(L, 0.05, slant);
    g.rotateX(sz * slope); g.translate((ROOM.x0 + ROOM.x1) / 2, FLOOR + WALL_H + rise / 2 + 0.06, sz * run / 2);
    add(roofMat, g);
    for (let x = ROOM.x0 + 0.3; x <= ROOM.x1 - 0.2; x += 1.15) {
      const q = new THREE.BoxGeometry(0.1, 0.16, slant); q.rotateX(sz * slope); q.translate(x, FLOOR + WALL_H + rise / 2 - 0.05, sz * run / 2); add(dark, q);
    }
  }
  box(dark, (ROOM.x0 + ROOM.x1) / 2, FLOOR + WALL_H + rise - 0.12, 0, L, 0.2, 0.18);
  for (let k = 1; k < 4; k++) box(dark, ROOM.x0 + (k * (ROOM.x1 - ROOM.x0)) / 4, FLOOR + WALL_H - 0.08, 0, 0.18, 0.22, ROOM.z1 - ROOM.z0 + 0.3); // (tie beams across the hall)
  // the door (shut: you go out through it) and the windows (lit by the sky outside)
  part = 'front';
  { const [, a, b, , hi] = OPENINGS[0], mid = (a + b) / 2, z = ROOM.z1 + 0.04;
    box(MAT.wood, mid, FLOOR, z, b - a, hi, 0.06);
    for (const y of [0.35, 1.0, 1.7]) box(dark, mid, FLOOR + y, z - 0.04, b - a - 0.06, 0.1, 0.03);
    for (const sx of [a - 0.05, b + 0.05]) box(dark, sx, FLOOR, ROOM.z1 - 0.02, 0.1, hi + 0.1, 0.12);
    box(dark, mid, FLOOR + hi, ROOM.z1 - 0.02, b - a + 0.2, 0.1, 0.12);
    const k = new THREE.SphereGeometry(0.04, 8, 6); k.translate(b - 0.15, FLOOR + 1.0, z - 0.06); add(MAT.brass, k); }
  for (const [wall, a, b, lo, hi] of OPENINGS.slice(1)) {
    const mid = (a + b) / 2, w = b - a, h = hi - lo, y = FLOOR + lo, side = wall === 'left' || wall === 'right';
    part = wall;
    const place = (g, inset) => {
      if (side) { g.rotateY(Math.PI / 2); g.translate(wall === 'left' ? ROOM.x0 - inset : ROOM.x1 + inset, 0, mid); }
      else g.translate(mid, 0, wall === 'back' ? ROOM.z0 - inset : ROOM.z1 + inset);
      return g;
    };
    const piece = (mat, x, yy, ww, hh, d, inset) => { const g = new THREE.BoxGeometry(ww, hh, d); g.translate(x, yy + hh / 2, 0); add(mat, place(g, inset)); };
    piece(PANE, 0, y, w, h, 0.02, 0.14);
    for (const [x, ww] of [[-w / 2 - 0.04, 0.08], [w / 2 + 0.04, 0.08]]) piece(dark, x, y - 0.06, ww, h + 0.12, 0.22, 0.04);
    piece(dark, 0, y - 0.08, w + 0.16, 0.08, 0.26, 0.02); piece(dark, 0, y + h, w + 0.16, 0.08, 0.22, 0.04);
    piece(dark, 0, y, 0.04, h, 0.04, 0.12); piece(dark, 0, y + h / 2 - 0.02, w, 0.04, 0.04, 0.12);
  }
  const g = new THREE.Group();
  for (const { mat, part: pt, list } of parts.values()) {
    const flat = list.map((q) => (q.index ? q.toNonIndexed() : q));
    const merged = mergeGeometries(flat, false);
    list.forEach((q) => q.dispose()); flat.forEach((q) => { if (!list.includes(q)) q.dispose(); });
    if (!merged) continue;
    merged.userData.shared = true;
    const m = new THREE.Mesh(merged, mat); m.castShadow = mat !== floorMat; m.receiveShadow = true; m.userData.part = pt; g.add(m);
  }
  return g;
}

/* ---------------------------------------------------------------- poses */
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a, b, k) => { const o = {}; for (const c in b) o[c] = (a[c] || 0) + (b[c] - (a[c] || 0)) * k; return o; };
const WARM = { ...STAND, drop: -0.42, lean: 0.32, legL: -1.3, kneeL: 1.6, legR: -0.4, kneeR: 1.45, armLX: -1.25, armRX: -1.2, armLZ: 0.1, armRZ: -0.1, elbowL: -0.35, elbowR: -0.35, headX: 0.1 };

/* ---------------------------------------------------------------- the runtime */
/**
 * deps: group (homes' group), P, progress, fx, sfx,
 *   worldTime() → 0..1 through the day (the wall clock), night() → 0..1,
 *   save(rec)        your house's layout changed (homes keeps it, tells the server and the players about you)
 *   rested(rec)      → the toast's words once you have slept (homes gives the rest), or '' if not yet due
 *   onWarm(hp)       health back at the stove
 *   moveTo(x, z, face)  put the walker down out of doors
 *   fit()            the walker's body, for a seat: { hip, unit, skirt } (character.js fit)
 */
export function createCabin({ group, P, progress, fx = null, sfx = null, worldTime = () => 0.5, night = () => 0, save = () => {}, rested = () => '', onWarm = () => {}, moveTo = null, fit = null }) {
  const rooms = new Map();              // house rec → { g, layout, shape, items: [{ it, g, hands }] }
  let inside = null;                    // the house you are in (rec)
  let placed = false;                   // …and standing in its room (not yet, while the dark comes down)
  let trans = null;                     // { dir: 'in' | 'out', rec, t }
  let act = null;                       // sitting / lying / warming: { kind, rec, spot, t, slept }
  let snap = false, snapYaw = null;
  const fadeEl = typeof document !== 'undefined' ? document.getElementById('fade') : null;

  /* ---------- frames ---------- */
  const toLocal = (rec, x, z) => { const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = x - rec.x, dz = z - rec.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };
  const toWorld = (rec, lx, lz) => { const c = Math.cos(rec.face), s = Math.sin(rec.face); return { x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c }; };
  const kind = (rec) => (rec && KINDS[rec.style]) || null; // (null: the log house, whose measures are here)
  const cabinOf = (rec) => (kind(rec) ? kind(rec).inner : CABIN); // the house's own inside, as it stands out there
  const doorHung = (rec) => rec && rec.kind === 'house' && (rec.tier > 1 || rec.stage >= 5);
  const hasWalls = (rec) => rec && rec.kind === 'house' && (rec.tier > 1 || rec.stage >= 2);
  const inRoom = (rec, x, z, pad = 0) => { const l = toLocal(rec, x, z); return l.x > ROOM.x0 - pad && l.x < ROOM.x1 + pad && l.z > ROOM.z0 - pad && l.z < ROOM.z1 + pad; };
  const layoutOf = (rec) => decodeLayout(rec.shape);

  /* ---------- drawing a room ---------- */
  function makeItem(it, items, i, style = 'log') {
    const c = BY_KEY[it.key], base = baseOf(items, it, i, style);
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
      const ch = new THREE.Mesh(CHAIN_GEO, MAT.iron); ch.scale.y = roofAt(it.z, style) - FLOOR - base - c.h + 0.05; ch.position.y = c.h - 0.05; g.add(ch);
    }
    g.position.set(it.x, FLOOR + base, it.z);
    g.rotation.y = it.r;
    return { it, g, hands };
  }
  const CHAIN_GEO = typeof document === 'undefined' ? null : (() => { const q = new THREE.CylinderGeometry(0.012, 0.012, 1, 4); q.translate(0, 0.5, 0); q.userData.shared = true; return q; })();
  const boardGeo = (R) => { const q = new THREE.BoxGeometry(R.x1 - R.x0 + 0.24, 0.06, R.z1 - R.z0 + 0.24); q.translate((R.x0 + R.x1) / 2, FLOOR - 0.03, (R.z0 + R.z1) / 2); q.userData.shared = true; return q; };
  const CABIN_FLOOR = typeof document === 'undefined' ? null : boardGeo(CABIN); // (the cabin's own floor, as seen through its door)
  let floorMat = null, shell = null;
  const floors = new Map(); // house rec → its floor (in the cabin itself)
  // the pieces' own files, where they are in (CABIN_FILES): each fetched the first time a room shows it (or it is
  // picked from Decorate), not the whole set at once, so going in loads only what that room has; until it is in, the
  // simple model stands there, the same size
  const files = new Map(); let filesIn = 0;
  const lamps = new Set();
  function loaderOf(key) {
    if (!CABIN_FILES[key] || typeof document === 'undefined' || typeof window === 'undefined') return null; // (in a browser only)
    let f = files.get(key);
    if (!f) { f = createModels({ [key]: CABIN_FILES[key] }); f.start(); files.set(key, f); }
    return f;
  }
  // near a house, its room's pieces start coming in before you open the door (once per layout it has)
  const fetched = new Set();
  function prefetch(rec) {
    if (kind(rec)) roomFile(rec.style);
    if (!rec.shape || fetched.has(rec.shape)) return;
    fetched.add(rec.shape);
    for (const it of layoutOf(rec)) loaderOf(it.key);
  }
  function fileModel(key) {
    const f = loaderOf(key);
    if (!f) return null;
    // scaled to the piece's own width (its front toward +z: tools/cabin.blend.py turns each so)
    const g = f.has(key) ? f.make(key, { fit: 'x', size: BY_KEY[key].w }) : null;
    if (g) g.traverse((o) => { if (o.isMesh && /^glass_glow/.test(o.material.name) && !lamps.has(o.material)) { lamps.add(o.material); o.material.emissive.setRGB(1, 0.74, 0.46); } }); // (its light through paper or brass: warm, brighter at night, below)
    return g;
  }
  const filesLoaded = () => { let n = 0; for (const f of files.values()) n += f.loaded; return n; };
  function dressRoom(rec, room) {
    while (room.items.length) room.g.remove(room.items.pop().g);
    room.layout = layoutOf(rec);
    room.shape = rec.shape;
    room.layout.forEach((it, i) => { const m = makeItem(it, room.layout, i, rec.style); room.g.add(m.g); room.items.push(m); });
  }
  /* the room itself: the log house's is made here (buildShell); the others' come from their own files, each fetched when
     you come near such a house, the log room standing in until it is there */
  const roomFiles = new Map(), panes = new Set();
  function roomFile(style) {
    let f = roomFiles.get(style);
    if (!f) { f = createModels({ room: KINDS[style].room }); roomFiles.set(style, f); if (typeof window !== 'undefined') f.start(); }
    return f;
  }
  function dressShell(rec, room) {
    for (const m of room.g.children.filter((q) => q.userData.part)) room.g.remove(m);
    room.style = rec.style; room.waiting = false;
    const made = kind(rec) && roomFile(rec.style).has('room') ? roomFile(rec.style).make('room', { raw: true }) : null;
    if (made) {
      made.updateMatrixWorld(true);
      const list = [];
      made.traverse((o) => { if (!o.isMesh) return; let n = o; while (n && !/^(floor|roof|wall_)/.test(n.name || '')) n = n.parent; list.push([o, n ? n.name : 'floor']); });
      for (const [o, name] of list) {
        const q = new THREE.Mesh(o.geometry, o.material); q.applyMatrix4(o.matrixWorld);
        q.userData.part = (/^(floor|roof|wall_(back|front|left|right))/.exec(name) || [, 'floor'])[1].replace('wall_', '');
        q.castShadow = q.userData.part !== 'floor'; q.receiveShadow = true;
        if (/^glass_glow/.test(o.material.name)) { panes.add(o.material); q.castShadow = false; }
        room.g.add(q);
      }
      return;
    }
    room.waiting = !!kind(rec);
    if (!shell) shell = buildShell(floorTexture());
    for (const m of shell.children) { const q = new THREE.Mesh(m.geometry, m.material); q.castShadow = m.castShadow; q.receiveShadow = true; q.userData.part = m.userData.part; room.g.add(q); }
  }
  function roomOf(rec) {
    let room = rooms.get(rec);
    if (!room) {
      const g = new THREE.Group(); g.name = 'cabinRoom';
      room = { g, layout: [], shape: null, items: [], style: null };
      rooms.set(rec, room); group.add(g);
    }
    if (room.style !== rec.style || (room.waiting && roomFile(rec.style).has('room'))) dressShell(rec, room);
    room.g.position.set(rec.x, rec.y + UP, rec.z); room.g.rotation.y = rec.face;
    if (room.shape !== rec.shape) dressRoom(rec, room);
    return room;
  }
  function dropRoom(rec) {
    const room = rooms.get(rec);
    if (room) { group.remove(room.g); rooms.delete(rec); }
    const f = floors.get(rec);
    if (f) { group.remove(f); floors.delete(rec); }
  }
  function floorOf(rec) {
    let f = floors.get(rec);
    if (!f) {
      if (!floorMat) floorMat = new THREE.MeshLambertMaterial({ map: floorTexture(), color: 0xffffff });
      f = new THREE.Mesh(CABIN_FLOOR, floorMat); f.receiveShadow = true; floors.set(rec, f); group.add(f);
    }
    f.position.set(rec.x, rec.y, rec.z); f.rotation.y = rec.face;
  }
  const floorY = (rec) => rec.y + UP + FLOOR;

  /* ---------- in and out ---------- */
  function enter(rec) {
    if (trans || act || !doorHung(rec)) return false;
    trans = { dir: 'in', rec, t: 0 }; inside = rec; placed = false;
    P.vx = P.vz = 0;
    return true;
  }
  function leave() {
    if (!inside || trans) return false;
    if (decor) endDecor();
    if (act) standUp(true);
    trans = { dir: 'out', rec: inside, t: 0 };
    P.vx = P.vz = 0;
    return true;
  }
  /** the room's walls are walls: never a step past them, and never through the floor — held where you stand (no
   *  more falling and being put back by the door) */
  function keepIn(rec) {
    const l = toLocal(rec, P.x, P.z), m = 0.36;
    const cx = Math.max(ROOM.x0 + m, Math.min(ROOM.x1 - m, l.x)), cz = Math.max(ROOM.z0 + m, Math.min(ROOM.z1 - m, l.z));
    if (cx !== l.x || cz !== l.z) {
      const w = toWorld(rec, cx, cz), nx = P.x - w.x, nz = P.z - w.z, d = Math.hypot(nx, nz) || 1;
      const out = (P.vx * nx + P.vz * nz) / d; if (out > 0) { P.vx -= out * nx / d; P.vz -= out * nz / d; } // (slide along the wall)
      P.x = w.x; P.z = w.z;
    }
    const top = floorY(rec);
    if (P.y < top - 0.02) { P.y = top; if (P.vy < 0) P.vy = 0; P.grounded = true; }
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
        const d = Math.hypot(s.x - l.x, s.z - l.z) - (c.use === 'lie' ? 0.4 : 0);
        if (d < r && (!best || d < best.d)) best = { d, it, c, spot: s };
      }
    }
    return best;
  }
  function use(rec) {
    const n = nearestUse(rec, P.x, P.z);
    if (!n || act || trans) return false;
    const from = toLocal(rec, P.x, P.z);
    act = { kind: n.c.use, rec, it: n.it, c: n.c, spot: n.spot, t: 0, from: { ...from }, warmT: 0, slept: false };
    P.vx = P.vz = 0;
    return true;
  }
  function standUp(quiet = false) {
    if (!act) return;
    if (act.kind === 'lie' && act.sat > 0 && !quiet) { act.rising = true; if (fadeEl && act.slept === 'dark') fadeEl.classList.remove('on'); return; } // (up from the bed by the way one lay down: liePose)
    const rec = act.rec, s = act.spot;
    if (act.way && !(act.sat > 0)) { P.y = floorY(rec); } // (still on the way there: just stop)
    else if (act.kind !== 'warm') {
      // up and a step forward off it, clear of its front
      const f = act.kind === 'lie' ? act.it.r : s.face, c = act.c;
      const far = act.kind === 'sit' ? stepOff(c) + 0.1 : act.kind === 'floorSit' ? Math.max(0.5, c.d / 2 - c.inset + 0.3) : c.d / 2 - c.bed.z + 0.4;
      const lx = Math.max(ROOM.x0 + 0.4, Math.min(ROOM.x1 - 0.4, s.x + Math.sin(f) * far)), lz = Math.max(ROOM.z0 + 0.4, Math.min(ROOM.z1 - 0.4, s.z + Math.cos(f) * far));
      setPlayer(rec, lx, lz, f, floorY(rec));
    }
    endAct(quiet);
  }
  function endAct(quiet = false) {
    P.tiltX = P.tiltZ = 0; P.tiltPivot = 0;
    if (fadeEl && act.slept === 'dark') fadeEl.classList.remove('on');
    act = null;
    if (!quiet) P.vx = P.vz = 0;
  }
  /** a point of a piece's own x and z, in the house frame */
  const own = (it, x, z) => { const co = Math.cos(it.r), si = Math.sin(it.r); return { x: it.x + x * co + z * si, z: it.z - x * si + z * co }; };
  const turnTo = (a, to, rate, dt) => { const d = Math.atan2(Math.sin(to - a.face), Math.cos(to - a.face)); a.face += Math.max(-9 * dt, Math.min(9 * dt, d * Math.min(1, dt * rate))); return Math.abs(d); };
  /** the few steps to a seat or a bed, round to its front, and turned to `face`: the pose, or null once there */
  function walkTo(a, dt, face) {
    const c = a.c, it = a.it;
    if (!a.way) {
      const co = Math.cos(it.r), si = Math.sin(it.r), dx = a.from.x - it.x, dz = a.from.z - it.z, ok = (x, z) => { const q = own(it, x, z); return q.x > ROOM.x0 + 0.2 && q.x < ROOM.x1 - 0.2 && q.z > ROOM.z0 + 0.2 && q.z < ROOM.z1 - 0.2; };
      const x = dx * co - dz * si, z = dx * si + dz * co;
      a.way = (a.kind === 'lie' ? wayToBed(c, x, z, ok) : wayTo(c, x, z, a.spot.own, ok)).map((q) => own(it, q.x, q.z)); a.at = { ...a.from }; a.gone = 0; a.face = P.face - a.rec.face; a.sat = -1;
    }
    if (a.sat >= 0) return null;
    let left = WALK * dt;
    while (a.way.length && left > 0) {
      const q = a.way[0], d = Math.hypot(q.x - a.at.x, q.z - a.at.z);
      if (d > 0.02 && (a.way.length > 1 || d > 0.25)) turnTo(a, Math.atan2(q.x - a.at.x, q.z - a.at.z), 12, dt);
      if (d <= left) { a.at = { x: q.x, z: q.z }; a.way.shift(); left -= d; a.gone += d; } else { a.at.x += ((q.x - a.at.x) / d) * left; a.at.z += ((q.z - a.at.z) / d) * left; a.gone += left; left = 0; }
    }
    const pose = a.way.length ? stepping(a.gone) : STAND;
    if (!a.way.length && turnTo(a, face, 12, dt) < (a.kind === 'lie' ? 0.05 : 0.45)) { a.sat = 0; a.stood = { ...a.at }; }
    const near = Math.hypot(a.spot.x - a.at.x, a.spot.z - a.at.z); // (up onto a floor cushion, or bedding, with the last step)
    setPlayer(a.rec, a.at.x, a.at.z, a.face, floorY(a.rec) + (a.kind === 'floorSit' ? a.spot.y * ease((0.55 - near) / 0.35) : a.kind === 'lie' && c.bed.low ? c.top * ease((0.85 - near) / 0.3) : 0));
    return { ...pose };
  }
  /** onto a seat: the few steps round to its front, turned about, and down onto it (seats.js) */
  function sitPose(a, dt) {
    const c = a.c, f = fit ? fit() : undefined;
    if (!(a.sat >= 0)) { const w = walkTo(a, dt, a.spot.face); if (w) return w; }
    a.sat += dt; turnTo(a, a.spot.face, 10, dt);
    const s = a.spot, d = sitDown(c, a.sat, f);
    setPlayer(a.rec, a.stood.x + (s.x - a.stood.x) * d.k, a.stood.z + (s.z - a.stood.z) * d.k, a.face, floorY(a.rec) + (a.kind === 'floorSit' ? s.y : 0));
    d.pose.lean += Math.sin(a.sat * 1.4) * 0.02 * Math.min(1, a.sat); return d.pose;
  }
  function actPose(dt) {
    const a = act, rec = a.rec, s = a.spot;
    a.t += dt;
    const k = ease(a.t / 0.6);
    if (a.kind === 'sit' || a.kind === 'floorSit') return sitPose(a, dt);
    if (a.kind === 'warm') {
      setPlayer(rec, a.from.x + (s.x - a.from.x) * k, a.from.z + (s.z - a.from.z) * k, s.face, floorY(rec));
      if ((a.warmT += dt) > 3) { a.warmT = 0; onWarm(6); if (!a.told) { a.told = true; progress.toast('Home', tt('Warm by the stove'), tt('A little health back while you stay')); } }
      const o = mix(STAND, WARM, k); o.armLZ += Math.sin(a.t * 2.1) * 0.05; o.armRZ -= Math.sin(a.t * 2.1 + 1) * 0.05; return o;
    }
    return liePose(a, dt);
  }
  /** onto the bed: to its edge, down on it, round and back onto the pillow (seats.js lieDown); getting up, the way back */
  function liePose(a, dt) {
    const c = a.c, it = a.it, f = fit ? fit() : undefined;
    if (!(a.sat >= 0)) { const w = walkTo(a, dt, c.bed.low ? a.spot.face : it.r); if (w) return w; }
    const all = lieTime(c);
    const low = c.bed.low ? c.top : 0;
    if (a.rising && a.sat <= 0) { // off low bedding with a step or two
      a.off = Math.min(all, (a.off || 0) + WALK * dt); const far = c.d / 2 - c.bed.z + 0.35, e = Math.min(a.off, far), q = own(it, c.bed.x, c.bed.z + e);
      turnTo(a, it.r, 12, dt); setPlayer(a.rec, Math.max(ROOM.x0 + 0.4, Math.min(ROOM.x1 - 0.4, q.x)), Math.max(ROOM.z0 + 0.4, Math.min(ROOM.z1 - 0.4, q.z)), a.face, floorY(a.rec) + low * ease((far - e) / 0.35));
      if (e >= far) { endAct(); } return stepping(e);
    }
    if (a.rising) { a.sat -= dt * 1.25; a.sat = Math.max(0, a.sat); } else a.sat = Math.min(all, a.sat + dt);
    const d = lieDown(c, a.sat, f), q = own(it, c.bed.x, d.z);
    setPlayer(a.rec, q.x, q.z, (a.face = it.r + (Math.PI / 2) * d.turn), floorY(a.rec) + low);
    P.tiltX = d.tilt; P.tiltZ = 0; P.tiltPivot = d.tilt ? d.pivot : 0;
    if (a.rising && a.sat <= 0 && !low) { endAct(); return d.pose; }
    if (!a.rising && a.sat >= all) {
      a.lay = (a.lay || 0) + dt; d.pose.lean += Math.sin(a.lay * 1.3) * 0.012; // (breathing)
      if (!a.slept && a.lay > 0.5) {
        const words = rested(a.rec);
        if (words) { a.slept = 'dark'; a.sleepT = 0; if (fadeEl) fadeEl.classList.add('on'); a.words = words; }
        else a.slept = 'awake';
      }
    }
    if (a.slept === 'dark' && (a.sleepT += dt) > 2.2) {
      a.slept = 'done'; if (fadeEl) fadeEl.classList.remove('on');
      progress.toast('Rested', tt('You slept well in your own bed'), a.words);
    }
    return d.pose;
  }

  /* ---------- furnishing: the Interior mode (its controls: decorUI.js; its camera and fades: main.js) ----------
     The room seen from above, the roof and the walls on the camera's side stood aside and the walker out of sight. Pick
     a piece and drag it (what stands on it goes with it); turn it, copy it, put it away; add one from the list; undo and
     redo; keep the room as a set to bring back later. Every change goes into the house's shape at once (the players
     about you see it) and on to the server a moment after the last one (save). */
  const lineMat = (color) => (typeof document === 'undefined' ? null : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }));
  const OKM = lineMat(0x8fdc6e), BADM = lineMat(0xe35a3f), SELM = lineMat(0xf2c14e);
  const tmpM = new THREE.Matrix4(), tmpO = new THREE.Vector3(), tmpD = new THREE.Vector3();
  const PITCH = [0.55, 1.5], DIST = [3.2, 30];
  const MID = { x: (ROOM.x0 + ROOM.x1) / 2, z: (ROOM.z0 + ROOM.z1) / 2 };
  let decor = null; // { rec, items, sel, drag, undo, redo, ring, dirty, saveT, cam: { yaw, pitch, dist, tx, tz } }
  const isWall = (c) => c.place === 'wall' || c.place === 'hang';
  const decorToast = (a, b = '') => progress.toast('Home', tt(a), b);
  function beginDecor() {
    const rec = inside;
    if (!rec || !(rec.own || rec.demo) || !placed || act || trans || decor) return false;
    const room = roomOf(rec);
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([0, 1, 2, 3].map(() => new THREE.Vector3())), SELM);
    ring.renderOrder = 6; ring.frustumCulled = false; ring.visible = false; room.g.add(ring);
    // under the room, a dark ground (it is up in the air, over the world: from above the world showed through)
    const under = new THREE.Mesh(VOID_GEO, VOID_MAT); under.userData.decorOnly = true; room.g.add(under);
    decor = { rec, items: layoutOf(rec), sel: -1, drag: null, undo: [], redo: [], ring, under, dirty: false, saveT: 0,
      cam: { yaw: 0, pitch: 1.1, dist: 11, tx: MID.x, tz: MID.z } };
    return true;
  }
  const VOID_GEO = typeof document === 'undefined' ? null : (() => { const q = new THREE.CircleGeometry(40, 32); q.rotateX(-Math.PI / 2); q.translate(MID.x, FLOOR - 0.3, MID.z); q.userData.shared = true; return q; })();
  const VOID_MAT = typeof document === 'undefined' ? null : new THREE.MeshBasicMaterial({ color: 0x15100c });
  /** the whole room in view on a screen of this shape (aspect = width / height; fov: the camera's, degrees, upright):
   *  on a tall screen the room's long side runs up it. top, bottom: the share of the screen the bars cover there */
  function fit(aspect, fov = 50, top = 0.1, bottom = 0.24) {
    const c = decor && decor.cam;
    if (!c) return;
    const v = (fov * Math.PI) / 360, hh = Math.atan(Math.tan(v) * aspect), tall = aspect < 1;
    c.yaw = tall ? Math.PI / 2 : 0; c.pitch = 1.12;
    const across = ((tall ? ROOM.z1 - ROOM.z0 : ROOM.x1 - ROOM.x0) / 2) + 0.5, along = ((tall ? ROOM.x1 - ROOM.x0 : ROOM.z1 - ROOM.z0) / 2) + 0.5;
    const free = Math.max(0.4, 1 - top - bottom);
    c.dist = Math.max(DIST[0], Math.min(DIST[1], Math.max(across / Math.tan(hh), (along * Math.sin(c.pitch) + 1.2 * Math.cos(c.pitch)) / (Math.tan(v) * free))));
    // the room's middle a little up the screen, over the bars at the bottom
    const k = ((bottom - top) / 2) * Math.tan(v) * c.dist / Math.sin(c.pitch);
    c.tx = MID.x + Math.sin(c.yaw) * k; c.tz = MID.z + Math.cos(c.yaw) * k;
  }
  function endDecor() {
    const d = decor;
    if (!d) return;
    if (d.drag) dragEnd(false);
    const room = rooms.get(d.rec);
    if (room) { room.g.remove(d.ring, d.under); for (const m of room.g.children) if (m.userData.part) m.visible = true; }
    d.ring.geometry.dispose();
    if (d.dirty) save(d.rec);
    decor = null;
  }
  /** a new layout for the room (kept for undo) */
  function commit(items) {
    const d = decor, shape = encodeLayout(items, extrasOf(d.rec.shape));
    if (shape === d.rec.shape) { d.items = layoutOf(d.rec); dressRoom(d.rec, roomOf(d.rec)); placeRing(); return false; }
    d.undo.push(d.rec.shape); if (d.undo.length > 50) d.undo.shift();
    d.redo.length = 0;
    applyShape(shape);
    if (sfx) sfx.play('chop', { vol: 0.35, rate: 1.6, at: { x: P.x, y: P.y + 0.5, z: P.z } });
    return true;
  }
  function applyShape(shape) {
    const d = decor;
    d.rec.shape = shape; d.items = layoutOf(d.rec); d.dirty = true; d.saveT = 1.5;
    if (d.sel >= d.items.length) d.sel = -1;
    roomOf(d.rec); placeRing();
  }
  /** what stands on piece i (lamps, pots, cushions up on its top): their indices */
  function ridersOf(items, i) {
    if (!BY_KEY[items[i].key].top) return [];
    const out = [];
    items.forEach((o, j) => { if (j !== i && BY_KEY[o.key].place === 'small') { const s = surfaceUnder(items, o.key, o.x, o.z, j); if (s && s.i === i) out.push(j); } });
    return out;
  }
  /** where a rider goes when what it stands on moves from a to b */
  function carry(o, a, b) {
    const dr = b.r - a.r, co = Math.cos(dr), si = Math.sin(dr), rx = o.x - a.x, rz = o.z - a.z;
    return { key: o.key, x: b.x + rx * co + rz * si, z: b.z - rx * si + rz * co, r: o.r + dr };
  }
  /** a piece kept within the room as it is dragged: wall pieces along the walls */
  function within(c, x, z, r) {
    if (isWall(c)) {
      ({ x, z, r } = toWall(c, x, z));
      if (r === 0 || Math.abs(Math.abs(r) - Math.PI) < 0.01) x = Math.max(ROOM.x0 + c.w / 2 + GAP, Math.min(ROOM.x1 - c.w / 2 - GAP, x));
      else z = Math.max(ROOM.z0 + c.w / 2 + GAP, Math.min(ROOM.z1 - c.w / 2 - GAP, z));
    } else {
      const m = Math.max(c.w, c.d) / 2 + 0.03;
      x = Math.max(ROOM.x0 + m, Math.min(ROOM.x1 - m, x)); z = Math.max(ROOM.z0 + m, Math.min(ROOM.z1 - m, z));
    }
    return { x, z, r };
  }
  /** where a ray (THREE.Raycaster, world) meets the level y over the room's frame: { x, z }, or null */
  function rayAt(ray, y = FLOOR) {
    const room = decor && rooms.get(decor.rec);
    if (!room) return null;
    room.g.updateMatrixWorld();
    tmpM.copy(room.g.matrixWorld).invert();
    const o = tmpO.copy(ray.ray.origin).applyMatrix4(tmpM), dir = tmpD.copy(ray.ray.direction).transformDirection(tmpM);
    if (Math.abs(dir.y) < 1e-5) return null;
    const t = (y - o.y) / dir.y;
    return t < 0 ? null : { x: o.x + dir.x * t, z: o.z + dir.z * t };
  }
  /** the piece under a ray: its index, or -1 (the nearest it touches; else the smallest whose footprint it meets) */
  function pick(ray) {
    const d = decor, room = d && rooms.get(d.rec);
    if (!room) return -1;
    let best = -1, bd = Infinity;
    room.items.forEach((m, i) => { const hit = ray.intersectObject(m.g, true)[0]; if (hit && hit.distance < bd) { bd = hit.distance; best = i; } });
    if (best >= 0) return best;
    const p = rayAt(ray);
    if (!p) return -1;
    let area = Infinity;
    d.items.forEach((it, i) => { const c = BY_KEY[it.key]; if (!isWall(c) && over({ ...c, w: c.w + 0.2, d: c.d + 0.2 }, it, p.x, p.z) && c.w * c.d < area) { area = c.w * c.d; best = i; } });
    return best;
  }
  function select(i) { if (!decor) return; decor.sel = i >= 0 && i < decor.items.length ? i : -1; placeRing(); }
  function placeRing() {
    const d = decor;
    if (!d) return;
    const it = d.drag && d.drag.cand ? d.drag.cand : d.sel >= 0 ? d.items[d.sel] : null;
    d.ring.visible = !!it;
    if (!it) return;
    const c = BY_KEY[it.key], y = FLOOR + (d.drag ? d.drag.base : baseOf(d.items, it, d.sel, d.rec.style)) + 0.03;
    const pos = d.ring.geometry.attributes.position;
    corners({ ...c, w: c.w + 0.08, d: Math.max(c.d, 0.04) + 0.08 }, it.x, it.z, it.r).forEach(([x, z], k) => pos.setXYZ(k, x, y, z));
    pos.needsUpdate = true;
    d.ring.material = d.drag && !d.drag.ok ? BADM : d.drag ? OKM : SELM;
  }
  function dragStart(i, ray) {
    const d = decor;
    if (!d || !d.items[i]) return false;
    const it = d.items[i], c = BY_KEY[it.key], y = FLOOR + (c.place === 'small' ? baseOf(d.items, it, i) : 0);
    const p = rayAt(ray, y);
    if (!p) return false;
    d.sel = i;
    d.drag = { i, it: { ...it }, off: { x: it.x - p.x, z: it.z - p.z }, y, riders: ridersOf(d.items, i), cand: null, ok: true, why: '', base: 0 };
    placeRing();
    return true;
  }
  function dragMove(ray) {
    const d = decor, g = d && d.drag;
    if (!g) return;
    const p = rayAt(ray, g.y);
    if (!p) return;
    const c = BY_KEY[g.it.key], w = within(c, p.x + g.off.x, p.z + g.off.z, g.it.r);
    const cand = snapItem({ key: g.it.key, ...w });
    const rest = d.items.filter((_, j) => j !== g.i && !g.riders.includes(j));
    const v = canPlace(rest, cand);
    const s = c.place === 'small' ? surfaceUnder(rest, cand.key, cand.x, cand.z) : null;
    Object.assign(g, { cand, ok: v.ok, why: v.why, base: c.place === 'small' ? (s ? s.top : 0) : baseOf(rest, cand, -1, d.rec.style) });
    const room = rooms.get(d.rec), m = room && room.items[g.i];
    if (m) { m.g.position.set(cand.x, FLOOR + g.base, cand.z); m.g.rotation.y = cand.r; }
    for (const j of g.riders) {
      const q = carry(d.items[j], g.it, cand), rm = room && room.items[j];
      if (rm) { rm.g.position.set(q.x, FLOOR + (c.top || 0), q.z); rm.g.rotation.y = q.r; }
    }
    placeRing();
  }
  function dragEnd(keep = true) {
    const d = decor, g = d && d.drag;
    if (!g) return false;
    d.drag = null;
    if (keep && g.cand && g.ok) {
      const items = d.items.map((o) => ({ ...o }));
      items[g.i] = g.cand;
      for (const j of g.riders) items[j] = snapItem(carry(d.items[j], g.it, g.cand));
      return commit(items);
    }
    dressRoom(d.rec, roomOf(d.rec)); // (back where it was)
    if (keep && g.cand && !g.ok) decorToast(g.why || 'Not here');
    placeRing();
    return false;
  }
  function turnSel(dir = 1) {
    const d = decor;
    if (!d || d.sel < 0) return false;
    const it = d.items[d.sel], c = BY_KEY[it.key];
    if (isWall(c)) { decorToast('It hangs flat to the wall'); return false; }
    const rest = d.items.filter((_, j) => j !== d.sel && !ridersOf(d.items, d.sel).includes(j));
    const q = freeSpot(rest, snapItem({ ...it, r: it.r + dir * Math.PI / 4 }));
    if (!q) { decorToast('No room to turn it here'); return false; }
    const items = d.items.map((o) => ({ ...o }));
    items[d.sel] = q;
    for (const j of ridersOf(d.items, d.sel)) items[j] = snapItem(carry(d.items[j], it, q));
    return commit(items);
  }
  /** is there room for one more of this? '' or why not */
  function roomFor(key) {
    const d = decor, c = BY_KEY[key];
    if (d.items.length >= MAX_ITEMS) return 'The room is full';
    if (d.items.filter((o) => o.key === key).length >= c.max) return 'No more of these';
    return '';
  }
  /** the nearest free place for a new piece of this kind, from (x, z): anywhere in the room if need be */
  function spotFor(key, x, z, r = 0) {
    const c = BY_KEY[key];
    let q = { key, x, z, r };
    if (isWall(c)) q = { key, ...within(c, x, z, r) };
    const f = freeSpot(decor.items, snapItem(q), -1, 6);
    return f;
  }
  function copySel() {
    const d = decor;
    if (!d || d.sel < 0) return false;
    const it = d.items[d.sel], why = roomFor(it.key);
    if (why) { decorToast(why); return false; }
    const q = spotFor(it.key, it.x + 0.35, it.z + 0.35, it.r);
    if (!q) { decorToast('No free spot for it'); return false; }
    const items = d.items.concat([q]);
    if (commit(items)) select(items.length - 1);
    return true;
  }
  function removeSel() {
    const d = decor;
    if (!d || d.sel < 0) return false;
    const name = BY_KEY[d.items[d.sel].key].name, items = d.items.filter((_, j) => j !== d.sel);
    d.sel = -1;
    commit(items);
    progress.toast('Home', tt('{thing} is put away', { thing: tt(name) }), '');
    return true;
  }
  function addPiece(key) {
    const d = decor;
    if (!d || !BY_KEY[key]) return false;
    const why = roomFor(key);
    if (why) { decorToast(why); return false; }
    const q = spotFor(key, d.cam.tx, d.cam.tz);
    if (!q) { decorToast('No free spot for it'); return false; }
    const items = d.items.concat([q]);
    if (commit(items)) select(items.length - 1);
    loaderOf(key);
    return true;
  }
  function undo() { const d = decor; if (!d || !d.undo.length) return false; d.redo.push(d.rec.shape); d.sel = -1; applyShape(d.undo.pop()); return true; }
  function redo() { const d = decor; if (!d || !d.redo.length) return false; d.undo.push(d.rec.shape); d.sel = -1; applyShape(d.redo.pop()); return true; }
  function clearAll() { const d = decor; if (!d || !d.items.length) return false; d.sel = -1; return commit([]); }
  /** a kept set: its pieces into the room in place of what is there */
  function loadSet(shape) {
    const d = decor;
    if (!d || typeof shape !== 'string') return false;
    d.sel = -1;
    const items = decodeLayout(shape);
    for (const it of items) loaderOf(it.key);
    return commit(items);
  }
  /* the camera: round the room (yaw), from low to straight down (pitch), near and far (dist), over a point (tx, tz) */
  function orbit(dx, dy) { const c = decor && decor.cam; if (!c) return; c.yaw -= dx * 0.008; c.pitch = Math.max(PITCH[0], Math.min(PITCH[1], c.pitch + dy * 0.006)); }
  function zoom(k) { const c = decor && decor.cam; if (!c) return; c.dist = Math.max(DIST[0], Math.min(DIST[1], c.dist * k)); }
  /** slide the view by a drag of (dx, dy) pixels on a screen h pixels tall */
  function pan(dx, dy, h = 800) {
    const c = decor && decor.cam;
    if (!c) return;
    const k = (c.dist * 1.1) / h, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    // screen right is (cos yaw, -sin yaw) on the floor, screen up is away from the camera (-sin yaw, -cos yaw)
    c.tx += (-dx * cy - dy * sy) * k; c.tz += (dx * sy - dy * cy) * k; // (the room follows the finger)
    c.tx = Math.max(ROOM.x0, Math.min(ROOM.x1, c.tx)); c.tz = Math.max(ROOM.z0, Math.min(ROOM.z1, c.tz));
  }
  /** where the camera stands and looks (world): { eye, at } */
  function view(eye, at) {
    const d = decor, room = d && rooms.get(d.rec);
    if (!room) return false;
    const c = d.cam, cp = Math.cos(c.pitch);
    at.set(c.tx, FLOOR + 0.4, c.tz);
    eye.set(c.tx + Math.sin(c.yaw) * cp * c.dist, FLOOR + 0.4 + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.yaw) * cp * c.dist);
    room.g.updateMatrixWorld();
    at.applyMatrix4(room.g.matrixWorld); eye.applyMatrix4(room.g.matrixWorld);
    return true;
  }
  /** the roof and the walls between the camera and the room stand aside */
  function dollhouse() {
    const d = decor, room = d && rooms.get(d.rec);
    if (!room) return;
    const sx = Math.sin(d.cam.yaw), sz = Math.cos(d.cam.yaw);
    const facing = { back: -sz, front: sz, left: -sx, right: sx };
    for (const m of room.g.children) {
      const pt = m.userData.part;
      if (!pt) continue;
      m.visible = pt === 'floor' || (pt !== 'roof' && !(facing[pt] > 0.3));
    }
  }

  /* ---------- per frame ---------- */
  let lightK = 0, flick = 0;
  /** out of the room at once (the house went, or you were sent somewhere else) */
  function clearInside() {
    if (act) { P.tiltX = P.tiltZ = 0; P.tiltPivot = 0; if (fadeEl && act.slept === 'dark') fadeEl.classList.remove('on'); }
    // still up in the room (its house went): down to its door, not a fall from the sky
    if (inside && P.y > inside.y + UP / 2) outAt(inside);
    endDecor(); inside = null; placed = false; trans = null; act = null;
  }
  /** out on the doorstep of this house, facing away from it */
  function outAt(rec) {
    const o = kind(rec) ? kind(rec).out : { ...DOOR_OUT, y: FLOOR }, w = toWorld(rec, o.x, o.z), face = rec.face;
    if (moveTo) moveTo(w.x, w.z, face); else { P.x = w.x; P.z = w.z; P.face = face; }
    P.y = Math.max(P.y > rec.y + UP / 2 ? -Infinity : P.y, rec.y + o.y); // (onto the porch's boards, or the step)
    P.vx = P.vz = P.vy = 0; P.tiltX = P.tiltZ = 0; P.tiltPivot = 0;
  }
  function update(dt, now, houses) {
    snap = false; snapYaw = null;
    if (inside && !houses.includes(inside)) { // its record was redrawn (news of it from the server): the same house
      const same = houses.find((r) => Math.abs(r.x - inside.x) < 0.5 && Math.abs(r.z - inside.z) < 0.5 && doorHung(r));
      if (same) { inside = same; if (act) act.rec = same; if (trans) trans.rec = same; if (decor) { decor.rec = same; decor.items = layoutOf(same); } }
      else clearInside();
    }
    // the room of the house you are in (furnished as its owner left it), and a plank floor in the cabins about you
    const near = new Set();
    for (const rec of houses) {
      if (!hasWalls(rec)) continue;
      const d = Math.hypot(rec.x - P.x, rec.z - P.z);
      if (d < 45 || rec === inside || floors.has(rec) && d < 60) { near.add(rec); if (!kind(rec)) floorOf(rec); } // (the others' doors are shut to: nothing of their floors shows)
      if (d < 14 && doorHung(rec)) prefetch(rec);
    }
    if (inside) roomOf(inside);
    for (const rec of new Set([...rooms.keys(), ...floors.keys()])) if (!near.has(rec)) dropRoom(rec);
    for (const rec of [...rooms.keys()]) if (rec !== inside) { const room = rooms.get(rec); group.remove(room.g); rooms.delete(rec); }
    if (files.size && filesLoaded() !== filesIn && !(decor && decor.drag)) { // a piece's file came in: draw the rooms from it (not mid-drag)
      filesIn = filesLoaded();
      for (const [rec, room] of rooms) dressRoom(rec, room);
      if (decor) placeRing();
    }
    // through the door
    let pose = null;
    if (trans) {
      trans.t += dt;
      if (trans.t >= 0.2 && !trans.done) {
        trans.done = true; snap = true;
        const rec = trans.rec;
        if (trans.dir === 'in') {
          setPlayer(rec, DOOR_IN.x, DOOR_IN.z, Math.PI, floorY(rec)); placed = true;
          { const lx = 3.6, lz = 0.6, c = Math.cos(rec.face), s = Math.sin(rec.face); snapYaw = Math.atan2(lx * c + lz * s, -lx * s + lz * c); } // (the camera back in the far front corner: the whole room in view)
          if (sfx) sfx.play('chop', { vol: 0.35, rate: 0.7, at: { x: P.x, y: P.y + 1, z: P.z } });
          const room = roomOf(rec);
          if (rec.own && !room.layout.length && !progress.state.cabinHint) { progress.state.cabinHint = 1; progress.touch(); progress.toast('Home', tt('Your own room'), tt('Tap Interior to furnish it · sit, sleep and warm up here')); }
        } else {
          outAt(rec);
          inside = null; placed = false;
          snapYaw = rec.face; // (the camera out in front: you, the door and the house behind you)
        }
      }
      if (trans.t >= 0.5) trans = null;
    }
    if (inside && placed && !trans && (!inRoom(inside, P.x, P.z, 3) || P.y < inside.y + UP / 2)) { placed = false; clearInside(); } // (sent somewhere else: travel, a reload)
    else if (inside && placed && !trans && !act) keepIn(inside);
    if (act) pose = actPose(dt);
    if (decor) {
      dollhouse();
      if (decor.dirty && (decor.saveT -= dt) <= 0) { decor.dirty = false; save(decor.rec); } // (to the server a moment after the last change)
    }
    // the clocks, the stove's glow, the lamps
    const nt = night(), wt = worldTime();
    flick += dt;
    for (const room of rooms.values()) {
      for (const m of room.items) {
        if (m.hands) { const hr = (wt * 24) % 12, mn = (wt * 24 * 60) % 60; m.hands.userData.h.rotation.z = -hr / 12 * Math.PI * 2; m.hands.userData.m.rotation.z = -mn / 60 * Math.PI * 2; }
      }
    }
    if (MAT.glow) MAT.glow.emissiveIntensity = 0.25 + 1.6 * nt;
    if (PANE) { PANE.emissive.setRGB(0.74 - 0.66 * nt, 0.84 - 0.72 * nt, 0.95 - 0.7 * nt); PANE.emissiveIntensity = 0.9 - 0.5 * nt; } // (the sky outside the windows)
    for (const m of lamps) m.emissiveIntensity = 0.4 + 0.6 * nt;
    for (const m of panes) { m.emissive.setRGB(0.72 - 0.62 * nt, 0.74 - 0.6 * nt, 0.72 - 0.48 * nt); } // (day behind the paper, the louvres, the pierced screens; at night the moon)
    if (MAT.fire) MAT.fire.emissiveIntensity = 0.9 + 0.35 * Math.sin(flick * 9) * Math.sin(flick * 3.7 + 1);
    if (inside && placed) {
      const room = rooms.get(inside);
      let k = 0.9, stove = false;
      if (room) for (const it of room.layout) { const c = BY_KEY[it.key]; if (c.light) k += c.light * (it.key === 'stove' ? 0.5 : 0.45); if (it.key === 'stove') stove = true; }
      lightK = Math.min(k, 4) * (1 + (stove ? 0.08 * Math.sin(flick * 8) * Math.sin(flick * 3.1) : 0));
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
    return inside.y + UP + Math.max(FLOOR + 1.4, roofAt(Math.min(Math.abs(l.z), ROOM.z1), inside.style) - 0.3);
  }
  /** the roof's underside over (x, z) in the room you are in (world y): a jump stops under it */
  function ceilingAt(x, z) {
    if (!inside || !placed) return Infinity;
    return inside.y + UP + roofAt(Math.min(Math.abs(toLocal(inside, x, z).z), ROOM.z1), inside.style) - (kind(inside) && kind(inside).flat ? 0.2 : 0); // (under its beams)
  }

  /* ---------- the walker's solids in the rooms: a floor to stand on, the furniture to walk round ---------- */
  function colliders(rec, out) {
    const room = rooms.get(rec);
    if (!room) return;
    const c = Math.cos(rec.face), s = Math.sin(rec.face);
    const w = (lx, lz) => ({ x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c });
    // the floor: circles you stand on (near you: the walker looks only a few metres round); the walls round it
    const l = toLocal(rec, P.x, P.z), top = floorY(rec);
    // (a grid of circles 0.55 m apart, r 0.42, from wall to wall: the last row and column sit on the far walls'
    // own line, so the floor goes right up to every wall — before, it stopped 40 cm short of the front wall and you
    // fell through there)
    const F = 0.55, cols = Math.ceil((ROOM.x1 - ROOM.x0 - 0.84) / F), rows = Math.ceil((ROOM.z1 - ROOM.z0 - 0.84) / F);
    const fx = (i) => ROOM.x0 + 0.42 + (i / cols) * (ROOM.x1 - ROOM.x0 - 0.84), fz = (j) => ROOM.z0 + 0.42 + (j / rows) * (ROOM.z1 - ROOM.z0 - 0.84);
    for (let i = 0; i <= cols; i++) {
      const x = fx(i); if (Math.abs(x - l.x) > 3.2) continue;
      for (let j = 0; j <= rows; j++) { const z = fz(j); if (Math.abs(z - l.z) <= 3.2) out.push({ ...w(x, z), r: 0.42, top, kind: 'floor' }); }
    }
    const R = 0.3, wallAt = (x, z) => { if (Math.abs(x - l.x) < 3.5 && Math.abs(z - l.z) < 3.5) out.push({ ...w(x, z), r: R, top: Infinity, kind: 'wall' }); };
    for (let x = ROOM.x0; x <= ROOM.x1 + 0.01; x += 0.4) { wallAt(x, ROOM.z0 - R); wallAt(x, ROOM.z1 + R); }
    for (let z = ROOM.z0; z <= ROOM.z1 + 0.01; z += 0.4) { wallAt(ROOM.x0 - R, z); wallAt(ROOM.x1 + R, z); }
    for (const it of room.layout) {
      const cc = BY_KEY[it.key];
      if (cc.place === 'ceiling' || cc.place === 'hang' || cc.place === 'rug' || (cc.place === 'small' && surfaceUnder(room.layout, it.key, it.x, it.z))) continue;
      // the footprint as a row of circles along its longer side
      const long = Math.max(cc.w, cc.d), short = Math.min(cc.w, cc.d), r = Math.max(0.1, short / 2 - 0.04);
      if (cc.round) { out.push({ ...w(it.x, it.z), r: cc.round, top: Infinity, kind: 'furniture' }); continue; } // (leaves out over a small pot)
      const n = cc.id < BY_18 ? Math.max(1, Math.round(long / short)) : long - short < 0.1 ? 1 : 1 + Math.ceil((long - short) / (r * 1.3)), alongX = cc.w >= cc.d;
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
      if (decor || act) return null;
      const l = toLocal(rec, P.x, P.z);
      if (l.z > ROOM.z1 - 1.05 && Math.abs(l.x - DOOR_IN.x) < 0.85) return { mode: 'cabinOut', label: tt('Go outside') };
      const u = nearestUse(rec, P.x, P.z);
      if (u) {
        const name = tt(u.c.name).toLowerCase();
        const label = u.c.use === 'lie' ? tt('Lie on the bed') : u.c.use === 'warm' ? tt('Warm up by the stove') : u.c.use === 'floorSit' ? tt('Sit on the cushions') : tt('Sit on the {thing}', { thing: name });
        return { mode: 'cabinUse', label };
      }
      return null;
    }
    // by a house's door, outside it
    for (const rec of houses) {
      if (!doorHung(rec) || Math.abs(rec.x - P.x) > 9 || Math.abs(rec.z - P.z) > 9 || P.y > rec.y + 2) continue; // (not from up on its roof)
      const l = toLocal(rec, P.x, P.z), Z = kind(rec) ? kind(rec).zone : LOG_ZONE;
      if (l.z > Z.z0 && l.z < Z.z1 && Math.abs(l.x - Z.x) < Z.w) { // (the cabin's own door, outside: DOOR_OUT, not the room's)
        return { mode: 'cabinIn', label: rec.own || rec.demo ? tt('Go inside') : tt('Visit {name}\'s house', { name: rec.name || tt('Someone') }), rec };
      }
    }
    return null;
  }

  return {
    update, cameraMax, roomCeil, colliders, enter, leave, use, standUp, near: nearHouse,
    /** testing aid: the loader of a kind's own room */
    roomFile, get roomNow() { return inside ? rooms.get(inside) : null; },
    /** the Interior mode (furnishing your own room from above): see its block above */
    decor: {
      begin: beginDecor, end: endDecor, pick, select, dragStart, dragMove, dragEnd, turn: turnSel, copy: copySel, remove: removeSel,
      add: addPiece, undo, redo, clear: clearAll, load: loadSet, orbit, zoom, pan, view, fit, roomFor: (k) => (decor ? roomFor(k) : ''),
      get on() { return !!decor; },
      get can() { return !!inside && !!(inside.own || inside.demo) && placed && !act && !trans; },
      get sel() { return decor && decor.sel >= 0 ? { i: decor.sel, ...decor.items[decor.sel], ...BY_KEY[decor.items[decor.sel].key] } : null; },
      get dragging() { return !!(decor && decor.drag); },
      get shape() { return decor ? decor.rec.shape : inside ? inside.shape : '0'; },
      get count() { return decor ? decor.items.length : 0; },
      get canUndo() { return !!decor && decor.undo.length > 0; },
      get canRedo() { return !!decor && decor.redo.length > 0; },
      get cam() { return decor ? { ...decor.cam } : null; },
    },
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
    /** what you are doing on a piece: 'sit' | 'floorSit' | 'lie' | 'warm' | '' */
    get acting() { return act ? act.kind : ''; },
    /** the kind of seat you are sitting on (its number in the list), told to the others in the room; 0 when on your feet */
    get seatOn() { return !act || !(act.sat >= 0) || (act.rising && act.sat <= 0) ? 0 : act.c.id + 1 + (act.rising ? RISING : 0); }, // (+ RISING: getting up from it)
    /** another player in this room sits on a piece of that kind: how their body is held (fit: theirs), or null; for a bed also how far the body is tilted back, and about what */
    seatedPose(n, f, t = Infinity) {
      const c = BY_ID[(n % RISING) - 1]; if (!c) return null;
      if (c.use === 'lie') { const all = lieTime(c), at = Math.min(all, t), d = lieDown(c, at, f); return { ...d.pose, tilt: d.tilt, pivot: d.pivot, at }; } // (t: s into lying down)
      return /^(sit|floorSit)$/.test(c.use || '') ? seatPose(c, f) : null;
    },
    /** the lamp of the room you are in: brighter for each light in it */
    get lightK() { return lightK; },
    /** the room's light: over where you are (the hall is too big for one lamp to fill), under the beams */
    lightAt() {
      if (!inside) return null;
      const l = toLocal(inside, P.x, P.z), w = toWorld(inside, Math.max(ROOM.x0 + 1, Math.min(ROOM.x1 - 1, l.x)), Math.max(ROOM.z0 + 1, Math.min(ROOM.z1 - 1, l.z * 0.85)));
      return { x: w.x, y: inside.y + UP + FLOOR + WALL_H - 0.3, z: w.z };
    },
    ceilingAt,
    /** where the players about you see you while you are in the room: in the cabin itself, moving as you move */
    netPos() {
      if (!inside || !placed) return null;
      const l = toLocal(inside, P.x, P.z), CABIN = cabinOf(inside);
      const kx = (CABIN.x1 - CABIN.x0 - 0.8) / (ROOM.x1 - ROOM.x0), kz = (CABIN.z1 - CABIN.z0 - 0.8) / (ROOM.z1 - ROOM.z0);
      const w = toWorld(inside, (CABIN.x0 + CABIN.x1) / 2 + (l.x - (ROOM.x0 + ROOM.x1) / 2) * kx, (l.z - (ROOM.z0 + ROOM.z1) / 2) * kz);
      return { x: w.x, y: P.y - UP + (kind(inside) ? kind(inside).floor - FLOOR : 0), z: w.z, rm: [+l.x.toFixed(2), +l.z.toFixed(2)] };
    },
    /** after each step of the body: still inside the room's walls, and on its floor */
    keep() { if (inside && placed && !trans && !act) keepIn(inside); },
    /** another player is in a house's room, seen at (x, z) in the cabin and standing at (lx, lz) in its room: if it is
     *  the room you are in, where they really are (world x, z, and how far up the room is), else null */
    roomPos(x, z, lx, lz) {
      if (!inside || !placed) return null;
      const l = toLocal(inside, x, z), CABIN = cabinOf(inside);
      if (l.x < CABIN.x0 - 1 || l.x > CABIN.x1 + 1 || l.z < CABIN.z0 - 1 || l.z > CABIN.z1 + 1) return null; // (another house)
      const w = toWorld(inside, Math.max(ROOM.x0, Math.min(ROOM.x1, lx)), Math.max(ROOM.z0, Math.min(ROOM.z1, lz)));
      return { x: w.x, z: w.z, up: UP - (kind(inside) ? kind(inside).floor - FLOOR : 0) };
    },
    /** the room's floor (world y) while you are in it, else null */
    get roomY() { return inside && placed ? floorY(inside) : null; },
    /** the ground the room stands over (world y), for what goes by how high you are (weather, seasons) */
    get groundY() { return inside && placed ? inside.y + FLOOR : null; },
    /** your room's pieces, for the Decorate list: [{ key, name, n, max }] and how many in all */
    counts() {
      const items = inside ? layoutOf(inside) : [];
      return { all: items.length, rows: CATALOG.map((c) => ({ key: c.key, name: c.name, cat: c.cat, n: items.filter((o) => o.key === c.key).length, max: c.max })) };
    },
    /** a house came down or changed hands: let its room go */
    forget(rec) { if (rec === inside) clearInside(); dropRoom(rec); },
    /** testing aid */
    debug() { return { inside: !!inside, placed, rooms: rooms.size, act: act && act.kind, decor: decor && { n: decor.items.length, sel: decor.sel, drag: !!decor.drag } }; },
  };
}
