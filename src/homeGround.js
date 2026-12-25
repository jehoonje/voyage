// The ground the newer houses stand on (houseKinds.js): no grass through their floors, no bush, flower or stone of the
// blossom hills or the deserts in their rooms. homes.js says which houses stand near; the grass (turf.js, grass.js,
// meadowBlades.js) and the laid-out plants (wonderFlora.js) ask here, and look again where something changed.
const on = new Map();     // key → { x, z, c, s, boxes: [[x0, x1, z0, z1], …], r }
const log = [];           // [{ x, z }]: where a house came or went, in order
export const groundVersion = () => log.length;
/** where houses came or went since a version */
export const changedSince = (v) => log.slice(v);
/** a house stands here now (boxes: its floors' edges in its own frame; r: how far round it nothing else grows tall) */
export function holdGround(key, { x, z, face, boxes, r }) {
  const old = on.get(key);
  if (old && old.x === x && old.z === z && old.face === face) return;
  if (old) log.push({ x: old.x, z: old.z });
  on.set(key, { x, z, face, c: Math.cos(face), s: Math.sin(face), boxes, r });
  log.push({ x, z });
}
export function freeGround(key) {
  const old = on.get(key);
  if (!old) return;
  on.delete(key); log.push({ x: old.x, z: old.z });
}
/** is (x, z) under one of their floors? */
export function underHouse(x, z) {
  if (!on.size) return false;
  for (const h of on.values()) {
    const dx = x - h.x, dz = z - h.z;
    if (dx * dx + dz * dz > 100) continue;
    const lx = dx * h.c - dz * h.s, lz = dx * h.s + dz * h.c;
    for (const b of h.boxes) if (lx > b[0] && lx < b[1] && lz > b[2] && lz < b[3]) return true;
  }
  return false;
}
/** is (x, z) on one of their plots? */
export function onPlot(x, z, pad = 0) {
  if (!on.size) return false;
  for (const h of on.values()) if (Math.hypot(x - h.x, z - h.z) < h.r + pad) return true;
  return false;
}
