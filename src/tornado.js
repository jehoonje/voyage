// The great sandstorm (거대한 모래바람; a tornado of sand): once in a while, over a big desert by day, the sand gets up.
//
// It winds itself up off the ground into a stout column two hundred metres thick and eight hundred tall, great folds of
// sand rolling up round it, opens out at the top into a crown of smoke the wind draws away, and rolls a low bank of
// dust out over the desert from its foot. It stands there for three minutes or so, wandering at a run's pace, and then
// thins and is gone.
//
// Whoever it catches it takes: round and round it and up, into the cloud, out over the top, and five kilometres and
// more across the country, to be dropped on the ground somewhere nobody chose (createRide here is the way of it;
// tornadoRide.js shows it).
//
// All of where and when comes from the shared clock and the world's hash, so every player sees the same tornado at the
// same place. Where one is thrown is one's own luck. No three.js here (tornadoView.js draws it, tools/tornado-test.mjs
// asks it).
import { hash2, sstep, clamp, mix } from './noise.js';
import { sample, biome } from './world.js';
import { LENSES } from './lens.js';
import { fallsNear } from './wonders.js';
import { sitesWithin } from './landmarks.js';
import { zoneAt } from './zones.js';
import { archClear } from './arches.js';
import { PEOPLE, homeOf } from './folk/people.js';

export const DAY_SECS = 960; // real seconds per shared day (sky.js DAY_LENGTH)
export const GRID = 3000; // m: the world in squares this big, at most one tornado in each at a time
export const SLOT = DAY_SECS / 4; // s: morning (from sunrise) and afternoon each have their chance; none by night
export const CHANCE = 0.65; // of one, in a square with desert enough, each morning and each afternoon
export const GROW = 24, ROPE = 36; // s: winding itself up; thinning away
export const SEE = 3300; // m: from how far it is seen (the camera sees 3.6 km)

/* ---------- its shape: the view's shader has the same numbers (SHAPE_GLSL) ---------- */
export const H = 820; // m: from the sand to the middle of its crown
export const FOOT = 100; // m: the column's radius where it stands
export const DECK_R = 430; // m: how far its crown of smoking sand reaches
export const SPIN = 58; // m/s: the wind at the column's skin
export const SKIRT_R = 330, SKIRT_H = 105; // m: the low bank of sand rolling out round its foot
/** the column's radius at a share h of its height: stout, hardly wider till it opens into the crown */
export const radiusAt = (h) => FOOT * (1 + 0.2 * h + 1.5 * h * h * h * h * h * h);
/** how far its spine stands from over its foot at a share h of its height: leaning with the wind, snaking slowly.
 *  lean: { x, z } (a unit vector), t: its own clock (s) */
export function spineAt(h, t, lean, ph, out = { x: 0, z: 0 }) {
  const along = 105 * h * Math.sqrt(h) + Math.cos(h * 3.7 - t * 0.09 + ph) * 17 * h, across = Math.sin(h * 5.2 + t * 0.13 + ph) * 26 * h;
  out.x = lean.x * along - lean.z * across; out.z = lean.z * along + lean.x * across;
  return out;
}
export const SHAPE_GLSL = /* glsl */ `
float radiusAt(float h){ float q = h * h * h; return ${FOOT.toFixed(1)} * (1. + .2 * h + 1.5 * q * q); }
vec2 spineAt(float h){
  float along = 105. * h * sqrt(h) + cos(h * 3.7 - uClock * .09 + uPh) * 17. * h, across = sin(h * 5.2 + uClock * .13 + uPh) * 26. * h;
  return vec2(uLean.x * along - uLean.y * across, uLean.y * along + uLean.x * across);
}`;

/* ---------- where and when ---------- */
const desertHere = (x, z) => biome(sample(x, z)) === 'desert', BESIDE = new Set(['desert', 'mountain', 'river', 'beach']); // (its bare rocks, a stream through it, its shore)
const anchors = new Map();
/** the people of the land are left in peace: how near (x, z) the nearest of them stands. A tornado that wandered over one took whoever had come
 *  to speak to her away, some of the day (Haeyul one part in fourteen, Gitdeun one in eighteen) */
const HOMES = PEOPLE.map(homeOf), toHome = (x, z) => { let d = Infinity; for (const p of HOMES) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); return d; };
/** the middle of the desert in square (i, j) and how much room there is round it: { x, z, room } or null. The costly
 *  part (some hundreds of looks at the land), so it is worked out once */
export function anchorOf(i, j) {
  if (!anchors.has(i + ',' + j)) for (const step of anchorWork(i, j)) void step;
  return anchors.get(i + ',' + j);
}
/** the same, a fraction of a millisecond of it at a time (a phone does not stop for it) */
function* anchorWork(i, j) {
  const key = i + ',' + j;
  let best = null;
  const N = 10;
  for (let a = 0; a < N && !(best && best.room >= 480); a++) for (let b = 0; b < N; b++) {
    const x = Math.round((i + (a + 0.3 + 0.4 * hash2(i * 7 + a, j * 5 + b)) / N) * GRID), z = Math.round((j + (b + 0.3 + 0.4 * hash2(i * 3 - a, j * 11 - b)) / N) * GRID);
    if (b % 4 === 3) yield;
    if (!desertHere(x, z)) continue;
    const h0 = sample(x, z).h;
    if (LENSES.some((L) => Math.hypot(L.x - x, L.z - z) < 700)) continue; // (a sky lens and its bed are left in peace)
    let room = 0; const home = toHome(x, z);
    for (const r of [130, 210, 320, 480]) {
      let miss = 0; if (home < r * 0.86 + 160) break; // (as far as it wanders, and as far as it takes hold)
      for (let k = 0; k < 18 && miss <= 3; k++) { const q = (k / 12) * Math.PI * 2 + r, s = k < 12 ? r : r * 0.55, g = sample(x + Math.cos(q) * s, z + Math.sin(q) * s), b = biome(g); if (b !== 'desert' || Math.abs(g.h - h0) > 15 + r * 0.06) miss += BESIDE.has(b) ? 1 : 9; } // (nor among crags)
      if (miss > 3) break;
      room = r; yield;
    }
    if (room && (!best || room > best.room)) best = { x, z, room };
    if (best && best.room >= 480) break;
  }
  if (anchors.size > 600) anchors.clear();
  anchors.set(key, best);
}
export const anchorKnown = (i, j) => anchors.has(i + ',' + j);
/** looks over the squares about you, nearest first, ms a frame at the most: tick(x, z, ms) → true once all are known */
export function createScout(reach = SEE + 400) {
  let job = null, rest = 0;
  return {
    tick(x, z, ms = 0.5) {
      if (rest > 0) { rest--; return true; }
      const t0 = performance.now();
      do {
        if (!job) {
          const n = Math.ceil(reach / GRID), ci = Math.floor(x / GRID), cj = Math.floor(z / GRID); let bd = Infinity, at = null;
          for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const d = Math.hypot((i + 0.5) * GRID - x, (j + 0.5) * GRID - z); if (d < bd && !anchorKnown(i, j)) { bd = d; at = [i, j]; } }
          if (!at) { rest = 45; return true; } job = anchorWork(at[0], at[1]);
        }
        if (job.next().done) job = null;
      } while (performance.now() - t0 < ms);
      return false;
    },
  };
}

/** the tornado of square (i, j) in slot k (counted from the shared clock's start), or null */
export function tornadoOf(i, j, k) {
  const part = ((k % 4) + 4) % 4;
  if (part !== 1 && part !== 2) return null; // (from sunrise to sunset)
  if (hash2(i * 53 + k * 3, j * 31 - k * 7) >= CHANCE) return null;
  const A = anchorOf(i, j); if (!A) return null;
  const q = (a) => hash2(i * 19 + k * 5 + a, j * 23 - k * 11 - a), way = q(1) * Math.PI * 2;
  return {
    id: `t${i}:${j}:${k}`, ax: A.x, az: A.z, room: A.room,
    birth: k * SLOT + 4 + q(2) * 20, life: 175 + q(3) * 40, // (gone before the slot is over)
    turn: q(4) < 0.5 ? -1 : 1, lean: { x: Math.sin(way), z: Math.cos(way) }, ph: q(5) * 6.283, p1: q(6) * 6.283, p2: q(7) * 6.283,
  };
}
/** where tornado tw stands at time secs, how far let down (grow) and how much thinned away (rope): { x, z, age, grow,
 *  rope, k } or null when it isn't there. k: 0..1 how strong it blows on the ground */
export function tornadoAt(tw, secs) {
  const age = secs - tw.birth;
  if (age < 0 || age > tw.life) return null;
  let x, z;
  if (tw.toward) { const s = clamp(age * tw.pace, 0, tw.reach); x = tw.ax + tw.toward.x * s; z = tw.az + tw.toward.z * s; } // (one called for a test: it comes to you)
  else { // round and about its middle, a few metres a second, never off the desert
    const r = tw.room, w1 = 4 / (0.5 * r), w2 = 2.2 / (0.2 * r);
    x = tw.ax + r * (0.5 * Math.sin(age * w1 + tw.p1) + 0.2 * Math.sin(age * w2 + tw.p2)); z = tw.az + r * (0.5 * Math.cos(age * w1 + tw.p1) + 0.2 * Math.sin(age * w2 * 0.8 + tw.p1 * 2));
  }
  const grow = sstep(0, tw.grow ?? GROW, age + (tw.ahead || 0)), rope = sstep(tw.life - ROPE, tw.life, age);
  return { x, z, age, grow, rope, k: sstep(0.8, 1, grow) * (1 - sstep(0, 0.55, rope)) };
}
/** the tornadoes standing within reach of (x, z) at shared day `day` (fractional): [{ ...tornado, x, z, d, … }], the
 *  nearest first. known: only the squares looked over already (createScout) */
export function tornadoesNear(x, z, day, reach = SEE + 400, known = false, out = []) {
  out.length = 0;
  const secs = day * DAY_SECS, k = Math.floor(secs / SLOT), n = Math.ceil(reach / GRID), ci = Math.floor(x / GRID), cj = Math.floor(z / GRID);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
    if (known && !anchorKnown(i, j)) continue;
    const tw = tornadoOf(i, j, k); if (!tw) continue;
    const at = tornadoAt(tw, secs); if (!at) continue;
    const d = Math.hypot(at.x - x, at.z - z);
    if (d <= reach) out.push({ ...tw, ...at, d });
  }
  return out.sort((a, b) => a.d - b.d);
}
/** a tornado of one's own for a look (?tornado): it stands `far` m off in the direction (dx, dz) and comes to (x, z) */
export function calledTornado(x, z, dx, dz, secs, far = 900, pace = Math.max(6, far / 65)) {
  return { id: 'called', ax: x + dx * far, az: z + dz * far, room: 0, birth: secs, life: 1e9, grow: 1, ahead: 2, turn: 1, lean: { x: dz, z: -dx }, ph: 1.7, p1: 0, p2: 0, toward: { x: -dx, z: -dz }, pace, reach: far };
}
/** one that only stands there `far` m off and, after `stay` seconds, dies away (?tornado&ending: its end without the wait) */
export function dyingTornado(x, z, dx, dz, secs, far = 620, stay = 7) { return { ...calledTornado(x, z, dx, dz, secs, far, 0), id: 'dying' + Math.floor(secs), life: stay + ROPE }; }
/** the height of the ground it stands on: the land about its foot, evened out */
export function groundUnder(x, z) { let s = sample(x, z).h * 2; for (let k = 0; k < 6; k++) s += Math.max(0, sample(x + Math.cos(k * 1.047) * 45, z + Math.sin(k * 1.047) * 45).h); return s / 8; }

/* ---------- the wind of it ---------- */
export const PULL_R = 340; // m: from here in, it draws you
/** the wind on someone on foot d m from its middle: { inward, round } m/s. Someone who runs gets away from the edge of it */
export function pullAt(d, k = 1) { if (d > PULL_R) return { inward: 0, round: 0 }; const s = 5.6 * Math.exp(-Math.max(0, d - 105) / 66) * k * (1 - sstep(PULL_R * 0.7, PULL_R, d)); return { inward: s, round: s * 0.55 }; }
export const CATCH_R = 104; // m: on the ground, nearer than this it has you
/** does it have someone at (x, y, z)? base: the ground it stands on (m), t: its own clock */
const sp = { x: 0, z: 0 };
export function caught(tw, x, y, z, base, t) {
  if (!tw || tw.k < 0.75) return false;
  const h = (y - base) / H; if (h > 0.9 || h < -0.2) return false;
  if (h < 0.08) return Math.hypot(x - tw.x, z - tw.z) < CATCH_R;
  spineAt(h, t, tw.lean, tw.ph, sp);
  return Math.hypot(x - tw.x - sp.x, z - tw.z - sp.z) < radiusAt(h) * 1.15 + 16; // (on the wing: flown into it)
}

/* ---------- where one comes down ---------- */
export const FAR_MIN = 5250, FAR_MAX = 7600; // m from where it took you (never under five kilometres)
/** the steepest slope about (x, z) */
function slopeAt(x, z, e = 3) { const gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h; return Math.hypot(gx, gz) / (2 * e); }
const OPEN = new Set(['meadow', 'desert', 'beach', 'snow', 'mountain']); // (not in among the trunks of a wood)
/** can one be dropped at (x, z)? Dry, level, open land, clear of water, cliffs and whatever stands there (taken(x, z): and
 *  of what else the caller knows of) */
export function softSpot(x, z, easy = false, taken = null) {
  const s = sample(x, z), b = biome(s);
  if (s.h < 1.2 || s.h > (easy ? 90 : 45) || s.wet || b === 'sea' || b === 'river' || b === 'swamp' || b === 'salt' || (!easy && !OPEN.has(b))) return false;
  if (slopeAt(x, z) > (easy ? 0.55 : 0.28)) return false;
  for (let k = 0; k < 10; k++) { const a = k * 0.6283, r = k & 1 ? 10 : 26, q = sample(x + Math.cos(a) * r, z + Math.sin(a) * r); if (q.h < 0.6 || q.wet || Math.abs(q.h - s.h) > (easy ? 14 : 7)) return false; }
  if (taken && taken(x, z)) return false;
  if (easy) return true;
  for (const kind of ['mine', 'ruin', 'lookout']) if (sitesWithin(kind, x, z, 45).length) return false;
  if (zoneAt(x, z) || fallsNear(x, z, 500) || archClear(x, z, 12)) return false; // (no hunting ground, no brink)
  return !LENSES.some((L) => Math.hypot(L.x - x, L.z - z) < 160);
}
/** coming in to (x, z) along (dx, dz): nothing standing up in the way, and dry level ground to roll out over */
function wayIn(x, z, dx, dz) {
  const h = sample(x, z).h; for (let m = 6; m <= 96; m += 6) { const s = sample(x - dx * m, z - dz * m); if (s.h > h + 5 + m * 0.12 || (m <= 30 && (s.h < 0.5 || s.wet || s.h < h - 7))) return false; } return true;
}
/** a random place to be thrown to from (x, z): { x, z, d } */
export function landingFor(x, z, rnd = Math.random, taken = null) {
  const at = (a, d) => ({ x: Math.round(x + Math.sin(a) * d), z: Math.round(z + Math.cos(a) * d), d, dx: Math.sin(a), dz: Math.cos(a) });
  for (let n = 0; n < 240; n++) { const q = at(rnd() * Math.PI * 2, mix(FAR_MIN, FAR_MAX, rnd())); if (softSpot(q.x, q.z, false, taken) && wayIn(q.x, q.z, q.dx, q.dz)) return q; }
  // (hardly any open land about: any dry ground, further and further out)
  for (let n = 0; n < 1500; n++) { const q = at(rnd() * Math.PI * 2, FAR_MIN + 400 + n * 9); if (softSpot(q.x, q.z, true, taken) && (n > 900 || wayIn(q.x, q.z, q.dx, q.dz))) return q; }
  return null;
}
/** the open spot nearest (x, z) among what has grown there: solids(x, z) → [{ x, z, r }]. At most 14 m off */
export function clearOf(x, z, solids) {
  const free = (px, pz) => { if (sample(px, pz).h < 0.8) return false; for (const s of solids(px, pz)) if (Math.hypot(s.x - px, s.z - pz) < (s.r || 0.4) + 1.1) return false; return true; };
  if (free(x, z)) return { x, z };
  for (let r = 2; r <= 14; r += 1.5) for (let k = 0; k < 12; k++) { const a = k * 0.5236 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (free(px, pz) && slopeAt(px, pz) < 0.6) return { x: px, z: pz }; }
  return { x, z };
}

/* ---------- the way there ---------- */
export const WHIRL_T = 12.6; // s: round and up
export const TOP = 0.955; // of its height: into the crown, and out from there
export const VEIL = 0.8; // of its height: from here to the end of the whirl one is in the crown (the land may change below)
export const DROP_H = 55, DROP_BACK = 60, DROP_T = 1.7; // m over the ground and m before the first thump, where the wind lets go; s from there down
const RUNOUT = 25.5; // m from the first thump to where one lies (other/gate.js createLanding)
const smoothTo = (u) => u * u * u * (u * (u * 6 - 15) + 10);
/** position and speed on the quintic from (p0, v0) to (p1, v1) in T seconds, at a share u of it: no jerk at either end */
function quintic(p0, v0, p1, v1, T, u) {
  const d = p1 - p0, a = v0 * T, b = v1 * T, u2 = u * u, u3 = u2 * u, c3 = 10 * d - 6 * a - 4 * b, c4 = -15 * d + 8 * a + 7 * b, c5 = 6 * d - 3 * a - 3 * b;
  return [p0 + a * u + u3 * (c3 + u * (c4 + u * c5)), (a + u2 * (3 * c3 + u * (4 * c4 + u * 5 * c5))) / T];
}
/**
 * from: { x, y, z } your feet when it took you; tw: the tornado as it stands ({ x, z, base, t, turn, lean, ph }: kept up to date by
 * the caller while the whirl lasts); to: { x, y, z } where you come down; floor(x, z): the ground.
 * step(dt) → { x, y, z, phase: 'whirl' | 'fly', u (0..1 of the phase), t, a (where round it), r, h (0..1 up the funnel),
 * vx, vy, vz, mx, my, mz (the way's own middle: you circle about it), done }. When done you are DROP_H over the ground, DROP_BACK before the
 * first thump, going (dir) at `out` m/s: createLanding takes over from there.
 */
export function createRide(from, tw, to, floor = (x, z) => Math.max(0, sample(x, z).h)) {
  const dx = to.x - from.x, dz = to.z - from.z, D = Math.hypot(dx, dz) || 1, dir = { x: dx / D, z: dz / D };
  const a0 = Math.atan2(from.z - tw.z, from.x - tw.x), r0 = Math.max(6, Math.hypot(from.x - tw.x, from.z - tw.z)), turn = tw.turn;
  const h0 = clamp((from.y - tw.base) / H, 0, 0.85);
  // how fast round at a share u of the whirl (rad/s): quick low down, slower where the funnel is wide
  const w = (u) => sstep(0.06, 0.22, u) * mix(2.85, 1.05, sstep(0.36, 1, u));
  // let go where the way round points the way to go: the whole turn stretched or drawn in a little to end there
  let sum = 0; for (let i = 0; i < 400; i++) sum += w((i + 0.5) / 400) * (WHIRL_T / 400);
  const want = Math.atan2(dir.z, dir.x) - turn * Math.PI / 2; // (there the tangent, turning that way, is dir)
  let over = ((want - a0) * turn) % (Math.PI * 2); if (over < 0) over += Math.PI * 2;
  const turns = Math.max(0, Math.round((sum - over) / (Math.PI * 2))), fit = (over + turns * Math.PI * 2) / sum;
  const flyT = 11 + D * 0.00092;
  const s = { t: 0, phase: 'whirl', u: 0, x: from.x, y: from.y, z: from.z, vx: 0, vy: 0, vz: 0, mx: from.x, my: from.y, mz: from.z, a: a0, r: r0, h: h0, done: false, gone: 0 };
  // over whatever stands round its foot first of all: the highest of the ground where one goes round
  let clear = Math.max(from.y + 3, tw.base); for (let k = 0; k < 60; k++) for (const m of [90, 104, 118, 130, 142]) clear = Math.max(clear, floor(tw.x + Math.cos(k * 0.10472) * m, tw.z + Math.sin(k * 0.10472) * m) + 3.5);
  let a = a0, p0 = null, bump = 0, bump2 = 0, wob = 0, pace = null; const q = { x: 0, z: 0 };
  const A = { x: to.x - dir.x * (RUNOUT + DROP_BACK), z: to.z - dir.z * (RUNOUT + DROP_BACK) }; A.y = Math.max(floor(A.x, A.z), to.y) + DROP_H;
  const out = DROP_BACK / DROP_T; let goal = null; // (a few metres' change of where one comes down, taken up over a second or two)
  const yAt = (u) => quintic(p0.y, p0.vy, A.y, -10, flyT, u)[0] + bump * 16 * u * u * (1 - u) * (1 - u) + bump2 * 90 * u ** 6 * (1 - u) * (1 - u); // (bump2: over a tall dune late on the way, the last stretch held up; level again at the end)
  function letGo() { // out over the top of the cloud, and away, just as fast as one was going
    p0 = { x: s.mx, y: s.my, z: s.mz, vx: pace[0], vy: pace[1], vz: pace[2] }; bump = 60;
    for (let n = 0; n < 12; n++) { // (well over whatever stands on the way)
      let low = Infinity, uLow = 0; for (let i = 1; i < 240; i++) { const u = i / 240; if (u > 0.93) break; /* (finely: a ridge or a tall dune between two looks is not missed) */ const x = quintic(p0.x, p0.vx, A.x, dir.x * out, flyT, u)[0], z = quintic(p0.z, p0.vz, A.z, dir.z * out, flyT, u)[0], c = yAt(u) - floor(x, z); if (c < low) { low = c; uLow = u; } }
      if (low > 60) break; if (uLow > 0.7) bump2 += 30; else bump += 90;
    }
    s.phase = 'fly'; s.gone = s.t;
  }
  return {
    state: s, dir, D, flyT, out, from: { ...from }, to: { ...to }, get total() { return WHIRL_T + flyT; },
    /** come down there instead (a few metres off: a tree was in the way) */
    aim(p) { this.to = { ...p }; goal = { x: p.x - dir.x * (RUNOUT + DROP_BACK), z: p.z - dir.z * (RUNOUT + DROP_BACK) }; goal.y = Math.max(floor(goal.x, goal.z), p.y) + DROP_H; },
    step(dt) {
      if (s.done) return s;
      const ox = s.x, oy = s.y, oz = s.z, was = [s.mx, s.my, s.mz];
      s.t += dt;
      if (s.phase === 'whirl') {
        const u = s.u = Math.min(1, s.t / WHIRL_T);
        a += turn * w(u) * fit * dt; s.a = a;
        // up: hardly at first, then faster and faster
        const h = s.h = h0 + (TOP - h0) * (0.1 * u * u + 0.9 * u ** 2.7), R = FOOT * 1.2 + 14 + 62 * h * h * h;
        spineAt(h, tw.t, tw.lean, tw.ph, q);
        const e = smoothTo(Math.min(1, s.t / 3.4)), r = s.r = mix(r0, R, e);
        const cx = tw.x + q.x, cz = tw.z + q.z;
        s.mx = cx + Math.cos(a) * r; s.mz = cz + Math.sin(a) * r;
        s.my = Math.max(from.y + (clear - from.y) * sstep(0, 1.5, s.t) + (h - h0) * H, floor(s.mx, s.mz) + 0.05);
        wob = 1.5 * sstep(1, 4, s.t);
        if (dt > 0) pace = [(s.mx - was[0]) / dt, (s.my - was[1]) / dt, (s.mz - was[2]) / dt];
        if (u >= 1) letGo();
      } else {
        const u = s.u = Math.min(1, (s.t - s.gone) / flyT);
        if (goal) { const k = u >= 1 ? 1 : Math.min(1, dt * 2.2); A.x += (goal.x - A.x) * k; A.y += (goal.y - A.y) * k; A.z += (goal.z - A.z) * k; }
        s.mx = quintic(p0.x, p0.vx, A.x, dir.x * out, flyT, u)[0]; s.mz = quintic(p0.z, p0.vz, A.z, dir.z * out, flyT, u)[0]; s.my = yAt(u);
        wob = 1.5 * (1 - sstep(0.7, 0.97, u));
        if (u >= 1) s.done = true;
      }
      // turning about the way itself as well, as a leaf does
      const c = s.t * 2.9; s.x = s.mx + Math.cos(c) * wob * dir.z; s.z = s.mz - Math.cos(c) * wob * dir.x; s.y = s.my + Math.sin(c) * wob;
      if (dt > 0) { s.vx = (s.x - ox) / dt; s.vy = (s.y - oy) / dt; s.vz = (s.z - oz) / dt; }
      return s;
    },
  };
}
