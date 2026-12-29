// Where the hidden treasures (treasureList.js) stand in the world, and the ground kept clear round them. Apart from
// treasures.js, which draws them, so that the ground, the grass and the sea floor can ask without loading all that.
import { land as sample } from './world.js';
import { TREASURES, TREASURE_IDS } from './treasureList.js';

let site = null;
/** f(): where the museum is ({ x, z, face } or null): one of them is hidden behind it (treasures.js says) */
export function museumAt(f) { site = f; }

/** where a treasure's hiding place stands: { id, x, z, y, face } (the last one: behind the museum, wherever that is) */
const spots = new Map();
export function spotOf(id) {
  if (spots.has(id)) return spots.get(id);
  const T = TREASURES[id]; let { x, z, face } = T;
  if (T.behindMuseum) {
    const m = site && site(); if (!m) return null;
    face = m.face + Math.PI; x = m.x + Math.sin(face) * 13.2 + Math.cos(face) * 7.5; z = m.z + Math.cos(face) * 13.2 - Math.sin(face) * 7.5; // (off to one side, looking away)
  }
  const s = { id, x, z, face, y: (T.y ?? sample(x, z).h) - T.sink };
  spots.set(id, s); return s;
}
/** the treasure itself, in the world: [x, y, z] */
export function placeOf(id) {
  const T = TREASURES[id], s = spotOf(id); if (!s) return null;
  const c = Math.cos(s.face), n = Math.sin(s.face), [a, b, d] = T.at;
  return [s.x + a * c + d * n, s.y + b, s.z - a * n + d * c];
}
/** true where a hiding place stands: nothing grows through it (chunks.js, grass.js) */
export function treasureClear(x, z, more = 0) { // more: this much further (m), for what spreads wide
  for (const id of TREASURE_IDS) {
    const T = TREASURES[id]; if (!T.clear || (!T.behindMuseum && (Math.abs(T.x - x) > 12 || Math.abs(T.z - z) > 12))) continue;
    const s = spotOf(id); if (s && (s.x - x) ** 2 + (s.z - z) ** 2 < (T.clear + more) ** 2) return true;
  }
  return false;
}
