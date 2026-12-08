// Meeting camps: a few fixed places near the middle of the continent where everyone new starts out, so players
// run into each other. Each has a fire that never goes out and a signpost; the map always shows them, and the
// Travel tile can take you to the busiest one.
//
// Where they are is worked out from the terrain alone (the same for every player): one in each quarter, the
// first pleasant spot out from the middle along its bearing (gentle forest, meadow or jungle ground above water).
import { sample, biome } from './world.js';
import { sitesWithin } from './landmarks.js';

export const HUB_N = 4;
export const HUB_NEAR = 60; // m: within this of a camp's fire you count as being at it
const NICE = new Set(['forest', 'meadow', 'jungle']);

function slope(x, z, e = 2.5) {
  const gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
  return Math.hypot(gx, gz) / (2 * e);
}
/** gentle, dry ground of a pleasant kind, with room around it */
function goodSpot(x, z) {
  const s = sample(x, z);
  if (!NICE.has(biome(s)) || s.h < 1.2 || s.h > 14 || slope(x, z) > 0.16) return false;
  for (const kind of ['mine', 'ruin', 'lookout']) if (sitesWithin(kind, x, z, 50).length) return false; // clear of landmarks
  for (let k = 0; k < 8; k++) { // the ring around the fire must be walkable too
    const a = k * Math.PI / 4, px = x + Math.sin(a) * 9, pz = z + Math.cos(a) * 9, q = sample(px, pz);
    if (q.h < 0.5 || slope(px, pz) > 0.3) return false;
  }
  return true;
}

let hubs = null, hubsDone = false;
/** the meeting camps have all been found (they are being looked for until then) */
export const meetingCampsReady = () => hubsDone;
/** the meeting camps: [{ id, x, z, y, face }] (worked out once) */
export function meetingCamps() {
  if (hubs) return hubs;
  hubs = [];
  for (let k = 0; k < HUB_N; k++) {
    const base = 0.7 + k * (Math.PI * 2 / HUB_N);
    let found = null;
    for (let r = 520; r < 3500 && !found; r += 35) {
      for (const da of [0, 0.18, -0.18, 0.36, -0.36]) {
        const a = base + da, x = Math.round(Math.sin(a) * r), z = Math.round(Math.cos(a) * r);
        if (goodSpot(x, z)) { found = { x, z }; break; }
      }
    }
    if (found) hubs.push({ id: 'hub-' + k, x: found.x, z: found.z, y: sample(found.x, found.z).h, face: base + Math.PI });
  }
  hubsDone = true;
  return hubs;
}

/** the camp nearest (x, z), with how far it is */
export function nearestCamp(x, z) {
  let best = null, bd = Infinity;
  for (const h of meetingCamps()) { const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h; } }
  return best ? { ...best, d: bd } : null;
}

/** how many of `people` ([{ x, z }]) are at each camp: Map id → n */
export function campCrowds(people) {
  const m = new Map(meetingCamps().map((h) => [h.id, 0]));
  for (const p of people) for (const h of meetingCamps()) if (Math.hypot(h.x - p.x, h.z - p.z) < HUB_NEAR * 2) m.set(h.id, m.get(h.id) + 1);
  return m;
}
/** the camp with the most people at it (ties: the nearest to (x, z)) */
export function busiestCamp(people, x, z) {
  const crowd = campCrowds(people);
  let best = null;
  for (const h of meetingCamps()) {
    const n = crowd.get(h.id), d = Math.hypot(h.x - x, h.z - z);
    if (!best || n > best.n || (n === best.n && d < best.d)) best = { ...h, n, d };
  }
  return best;
}

/** a spot to stand a few steps from a camp's fire (facing it), or null */
export function spotNear(hub, rnd = Math.random) {
  for (let k = 0; k < 40; k++) {
    const a = rnd() * Math.PI * 2, d = 4 + rnd() * 4, x = hub.x + Math.sin(a) * d, z = hub.z + Math.cos(a) * d;
    const s = sample(x, z);
    if (s.h < 0.4 || slope(x, z) > 0.35) continue;
    return { x, z, face: Math.atan2(hub.x - x, hub.z - z) };
  }
  return null;
}
