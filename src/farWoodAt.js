// The far woods (먼 숲): where they are being tried, and how far off a real tree gives way to its picture. farWood.js has the
// whole of it. Kept apart so the ground, the trees and the worker can ask without the drawing code.
//
// A trial, in one place for now (jehoon, Jan 1: "높은곳에서 멀리보이는 쪽으로 한장소에 설정해서 그렇게 보여줘"): the woods under one
// mountain top. TRY.r: m round it.
import { CHUNK, CHUNK_RADIUS } from './reach.js';

export const TRY = { x: 4360, z: 2960, r: 1900 };
export const inTry = (x, z) => (x - TRY.x) ** 2 + (z - TRY.z) ** 2 < TRY.r * TRY.r;
/** 0..1: how far into it one stands: all of it from 700 m within its edge (the haze stands back by this) */
export const tryK = (x, z) => { const t = Math.min(1, Math.max(0, (TRY.r - Math.hypot(x - TRY.x, z - TRY.z)) / 500)); return t * t * (3 - 2 * t); };
/** the kinds there are pictures of: the tall wood's (vegPick.js TALL), but for the burnt */
export const KINDS = ['pine', 'snowpine', 'broad', 'birch', 'jungle', 'willow', 'pohutukawa', 'palm', 'cabbage', 'datepalm'];
/** ground squares to a block's side: a block is drawn, and thrown away, as one */
export const BLOCK = 4, SIZE = BLOCK * CHUNK;
/** m: the pictures are laid out this far round you (the air closes by 1200: airlight.js AIR_END) */
export const REACH = 1260;
/** m from the eye, over the ground: a real tree is all there up to OUT0 and gone by OUT1, its picture all there from IN1 (it begins at
 *  IN0). So the picture stands whole before the tree itself begins to go, and the other way about. The real ground (and so its
 *  trees) always reaches further than OUT1: CHUNK_RADIUS squares less the way from you to your eye */
export const OUT1 = CHUNK_RADIUS * CHUNK - 10, OUT0 = OUT1 - 14, IN1 = OUT0 + 2, IN0 = IN1 - 12;
/** shared by every material whose trees have pictures: x, z, r of the trial, and 1 once the pictures stand (forestry.js addFade) */
export const FW = { at: { value: { x: TRY.x, y: TRY.z, z: TRY.r, w: 0 } }, how: { value: { x: OUT0, y: OUT1 } }, come: { value: { x: IN0, y: IN1 } } };
