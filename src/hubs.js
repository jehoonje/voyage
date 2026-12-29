// Meeting camps: a few fixed places near the middle of the continent where everyone new starts out, so players
// run into each other. Each has a fire that never goes out and a signpost; the map always shows them, and the
// Travel tile can take you to the busiest one.
//
// Where they are is worked out from the terrain alone (the same for every player): one in each quarter, the
// first pleasant spot out from the middle along its bearing (gentle forest, meadow or jungle ground above water).
//
// Further out, one more every 10 km: the world is cut in 10 km squares, and each (but the middle one, which has the
// four above) has a camp at the pleasant spot nearest its centre, if it has dry land. They are worked out as they
// are needed (campsNear, nearestCamp), each once. The four are the ones new players start at and the ones dressed
// for the season (winter.js, seasons.js); every camp has its fire, its signpost and its place on the map.
import { land as sample, biome } from './world.js';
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

/* ---------- one camp every 10 km ---------- */
export const CAMP_GRID = 10000; // m: the squares the world is cut into, a camp in each
const gridCamps = new Map(); // 'i,j' → camp or null
const GRID_REACH = 3200; // m: how far from a square's centre its camp is looked for
/** the camp of 10 km square (i, j) (its centre at (i, j) × 10 km), or null (the middle square: the four; open sea) */
export function gridCamp(i, j) {
  if (i === 0 && j === 0) return null;
  const key = i + ',' + j;
  if (gridCamps.has(key)) return gridCamps.get(key);
  meetingCamps(); // (the four first: the landmarks round them are known)
  const cx = i * CAMP_GRID, cz = j * CAMP_GRID;
  let found = null;
  // out from the centre in rings, a few bearings on each (turned a little each ring), the first pleasant spot
  for (let r = 0; r <= GRID_REACH && !found; r += 70) {
    const n = r === 0 ? 1 : Math.max(8, Math.round(r / 90));
    for (let k = 0; k < n; k++) {
      const a = (k + (r / 70) * 0.37) / n * Math.PI * 2, x = Math.round(cx + Math.sin(a) * r), z = Math.round(cz + Math.cos(a) * r);
      if (goodSpot(x, z)) { found = { x, z, a }; break; }
    }
  }
  const camp = found ? { id: `hub-${i}_${j}`, x: found.x, z: found.z, y: sample(found.x, found.z).h, face: Math.atan2(cx - found.x, cz - found.z) || 0, grid: true } : null;
  gridCamps.set(key, camp);
  return camp;
}
/** every camp within r of (x, z): the four and the ones every 10 km */
export function campsNear(x, z, r) {
  const out = [];
  for (const h of meetingCamps()) if (Math.abs(h.x - x) <= r && Math.abs(h.z - z) <= r && Math.hypot(h.x - x, h.z - z) <= r) out.push(h);
  const R = r + GRID_REACH, i0 = Math.round((x - R) / CAMP_GRID), i1 = Math.round((x + R) / CAMP_GRID), j0 = Math.round((z - R) / CAMP_GRID), j1 = Math.round((z + R) / CAMP_GRID);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = gridCamp(i, j);
    if (c && Math.hypot(c.x - x, c.z - z) <= r) out.push(c);
  }
  return out;
}

/** the camp nearest (x, z) (the four or one every 10 km), with how far it is */
export function nearestCamp(x, z) {
  let best = null, bd = Infinity;
  const consider = (h) => { const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h; } };
  for (const h of meetingCamps()) consider(h);
  const ci = Math.round(x / CAMP_GRID), cj = Math.round(z / CAMP_GRID);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const c = gridCamp(i, j); if (c) consider(c); }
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
