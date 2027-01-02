// How a craft goes round ECHO RACER's course (레이서의 움직임): the one set of rules for you, the crew and a friend's craft. No three.js here.
//
// A craft has a way it points (yaw) and a way it goes (vx, vz): its grip draws the second to the first, and a drift lets go of that for a
// while. It rides a cushion of air over the ground and leaves it where the land falls away quicker than it can. What holds it
// to the course is a wall of light along its edges, and what stands on the course it can run into.
//
//   steer   −1 (right) … 1 (left)          boost   hotter and faster; too hot, and the engine cuts out
//   brake   the air brake. With the stick over it is a drift: tighter, sliding, and winding up a push that comes on letting go
import { CHIP } from './ships.js';
import { touches } from './traps.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const HOVER = 2.1, FALL = 62, LEAP = 24, BODY = 1.9; // m over the ground it rides; m/s² off a crest; m/s up off one at the most; how big it is to run into
export const PAD_R = 6.5, CELL_R = 5; // m: how near counts
export const WRECK = 2.3; // s out of it
/** what its stats come to, in metres and seconds. chips: how many are in it (0 … 3) */
export function gearOf(ship, chips = 0) {
  const [grip, turn, acc, top, air, cool, hull] = ship.stats, t = ship.trait[0];
  return { t, top: (146 + 2.5 * top) * (1 + CHIP.k * clamp(chips, 0, CHIP.most)), acc: 27 + 2.9 * acc, turn: 1.02 + 0.045 * turn, grip: 4.4 + 0.46 * grip, air: 0.55 + 0.05 * air, slide: 1.42 + 0.045 * air + (t === 'feet' ? 0.3 : 0), cool: (9 + 1.3 * cool) * (t === 'sinks' ? 1.8 : 1), hull: 70 + 6 * hull, mend: 0.8 + 0.28 * hull, mass: t === 'heavy' ? 2.6 : 0.8 + 0.06 * hull, wind: t === 'mill' ? 1.6 : 1, chips };
}
export function newCraft(C, ship, { chips = 0, s = 0, w = 0 } = {}) {
  const g = gearOf(ship, chips), p = C.place(s, w), q = { ship, g, x: p.x, z: p.z, y: 0, vx: 0, vz: 0, vy: 0, yaw: p.yaw, rate: 0, i: p.i, f: p.f, s: ((s % C.len) + C.len) % C.len, w, nx: 1, nz: 0, way: p.yaw, v: 0, up: 0, air: false, aloft: 0, heat: 0, hot: 0, hull: g.hull, wind: 0, drift: 0, kick: 0, kickK: 0, pad: 0, stage: 0, swing: 0, swingT: 9, pulse: 6, wreck: 0, safe: 0, boosting: false, draft: 0, laps: -1, far: s, wrong: 0, steer: 0, said: [], took: new Set() };
  q.y = C.groundAt(q.s, w) + HOVER; return q;
}
/** a push forward: for t seconds, k of its top speed */
export function kick(c, t, k) { if (k >= c.kickK * 0.9 || c.kick < 0.1) { c.kickK = Math.max(k, c.kick > 0.1 ? c.kickK : 0); } c.kick = Math.max(c.kick, t); }
const say = (c, what, k = 1) => { if (c.said.length < 12) c.said.push([what, k]); };
const L_ = {};

/** one step of it. inp: { steer, boost, brake, go (0..1) }; env: { last: on the final lap, back: m behind whoever leads, ease: the crew's own pace (1), hold: on the grid }; what happened is added to c.said: [what, how hard] */
export function drive(C, c, inp, env, dt) {
  const g = c.g, t = g.t; c.said.length = 0;
  if (env.hold) { c.v = 0; c.vx = c.vz = 0; c.y += (C.groundAt(c.s, c.w) + HOVER - c.y) * Math.min(1, dt * 6); c.steer += (inp.steer - c.steer) * Math.min(1, dt * 8); c.boosting = false; return c; }
  if (c.mire > 0) { sink(C, c, dt); return c; }
  if (c.wreck > 0) { c.wreck -= dt; if (c.wreck <= 0) back(C, c); return c; }
  if (c.safe > 0) c.safe -= dt;
  const boost = !!inp.boost && c.hot <= 0 && !env.done, st = clamp(inp.steer, -1, 1), sx = Math.sin(c.yaw), sz = Math.cos(c.yaw); let vf = c.vx * sx + c.vz * sz, vl = c.vx * sz - c.vz * sx; // (ahead, and to the left)
  const drifting = !!inp.brake && Math.abs(st) > 0.22 && vf > 40 && !c.air;
  c.steer += (st - c.steer) * Math.min(1, dt * 10); c.boosting = boost;
  /* how fast it may go now */
  let k = 1; if (boost) k += 0.24 + (t === 'stage' && c.stage > 1.5 ? 0.08 : 0); c.stage = boost ? c.stage + dt : 0;
  if (c.pad > 0) { c.pad -= dt; k += 0.2; } if (c.kick > 0) { c.kick -= dt; k += c.kickK; } else c.kickK = 0;
  k += c.draft * (t === 'slick' ? 0.16 : 0.08);
  if (t === 'last' && env.last) k += 0.09; if (t === 'both') k += 0.08 * clamp((env.back || 0) / 260, 0, 1); if (t === 'glide' && c.air) k += 0.1;
  if (t === 'skip' && C.wetAt(c.s, c.w)) k += 0.06; if (t === 'lean') k += 0.07 * Math.abs(c.steer) ** 2;
  if (t === 'pulse' && (c.pulse -= dt) <= 0) { c.pulse = 6; kick(c, 1, 0.16); say(c, 'pulse'); }
  if (c.hull < g.hull * 0.3) k -= 0.06; if (c.hot > 0) k -= 0.22;
  let top = g.top * k * (env.ease || 1); const go = env.done ? 0.55 : clamp(inp.go ?? 1, 0, 1); top *= go;
  /* turning */
  const fast = clamp(vf / 150, 0, 1.3), bite = (0.35 + 0.65 * clamp(vf / 45, 0, 1)) * (1.16 - 0.26 * fast) * (c.air ? 0.85 : 1) * (boost && t !== 'split' ? 0.86 : 1);
  const want = st * g.turn * bite * (drifting ? g.slide : 1); c.rate += (want - c.rate) * (1 - Math.exp(-dt * (drifting ? 7 : 9.5))); c.yaw = wrap(c.yaw + c.rate * dt);
  /* speed */
  if (vf < top) vf += Math.min(top - vf, g.acc * (boost ? 1.9 : 1) * (c.pad > 0 || c.kick > 0 ? 2.4 : 1) * (1.15 - 0.8 * clamp(vf / Math.max(top, 1), 0, 1)) * dt + (top > 30 ? 2 * dt : 0)); else vf += (top - vf) * (1 - Math.exp(-dt * 0.9));
  if (inp.brake) vf -= vf * (drifting ? 0.16 : g.air) * dt; if (t !== 'axes') vf -= vf * Math.abs(c.rate) * (drifting ? 0.05 : 0.045) * dt;
  /* and the way it goes drawn round to the way it points */
  { const nx = Math.sin(c.yaw), nz = Math.cos(c.yaw), hx = sx * vf + sz * vl, hz = sz * vf - sx * vl, sp = Math.hypot(hx, hz); let f = hx * nx + hz * nz, l = hx * nz - hz * nx; const hold = 1 - Math.exp(-dt * (c.air ? 3.4 : drifting ? g.grip * 0.46 : g.grip)), l1 = l * (1 - hold); f = Math.sign(f) * Math.sqrt(Math.max(0, f * f + (l * l - l1 * l1) * 0.82)); l = l1; c.vx = nx * f + nz * l; c.vz = nz * f - nx * l; c.v = Math.min(sp + 60 * dt, Math.hypot(c.vx, c.vz)); c.side = l; }
  /* the drift winds up, and lets go */
  if (drifting) { c.drift = Math.min(2.6, c.drift + dt * g.wind * (0.55 + 0.45 * Math.abs(st))); } else if (c.drift > 0) { const n = c.drift > 2 ? 3 : c.drift > 1.2 ? 2 : c.drift > 0.55 ? 1 : 0; if (n) { kick(c, 0.45 + 0.35 * n, 0.1 + 0.06 * n); say(c, 'turbo', n); } c.drift = 0; }
  if (t === 'sway') { c.swingT += dt; const d = c.steer > 0.55 ? 1 : c.steer < -0.55 ? -1 : 0; if (d && d !== c.swing) { if (c.swing && c.swingT < 0.9) { kick(c, 0.6, 0.14); say(c, 'turbo', 1); } c.swing = d; c.swingT = 0; } }
  /* heat */
  if (c.hot > 0) { c.hot -= dt; c.heat = Math.max(0, c.heat - 34 * dt); if (c.hot <= 0) { c.hot = 0; say(c, 'cooled'); } }
  else if (boost) { c.heat += 21 * dt; if (c.heat >= 100) { c.heat = 100; c.hot = 2.7; c.hull -= 9; say(c, 'overheat'); } } else c.heat = Math.max(0, c.heat - g.cool * dt);
  if (c.hull < g.hull) c.hull = Math.min(g.hull, c.hull + g.mend * dt);

  /* on */
  c.x += c.vx * dt; c.z += c.vz * dt; locate(C, c, env);
  if (C.swell && !c.air) { const q = C.swell.at(c.x, c.z); c.vx -= q.gx * C.swell.pull * dt; c.vz -= q.gz * C.swell.pull * dt; } // (a slope that was not there a moment ago: it slides down it)
  walls(C, c); if (C.isleAt) isle(C, c); posts(C, c); if (C.jets.length) jets(C, c, env); if (C.movers.length) struck(C, c, env, dt); if (C.alleys.length) mire(C, c); height(C, c, dt); things(C, c, env);
  c.stuck = c.v < 16 && !env.done && inp.go !== 0 ? (c.stuck || 0) + dt : 0; if (c.stuck > 1.6) { back(C, c); c.hull = Math.max(c.hull, c.g.hull * 0.65); c.stuck = 0; } // (wedged somewhere: set back on the way)
  const off = wrap(c.yaw - c.way); c.wrong = Math.abs(off) > 2 && c.v > 12 ? c.wrong + dt : 0;
  if (c.hull <= 0) { c.hull = 0; c.wreck = t === 'anyway' ? 0.8 : WRECK; c.heat = 0; c.hot = 0; c.drift = 0; c.kick = c.pad = 0; say(c, 'wreck'); }
  return c;
}
function locate(C, c, env) {
  C.locate(c.x, c.z, c.i, L_); const d = C.ahead(L_.s, c.s); c.far += d; c.i = L_.i; c.f = L_.f; c.s = L_.s; c.w = L_.w; c.nx = L_.nx; c.nz = L_.nz; c.way = L_.yaw;
  const lap = Math.floor(c.far / C.len); if (lap > c.laps) { c.laps = lap; c.took.clear(); if (lap > 0) { say(c, 'lap', lap); if (c.g.t === 'lap') { c.heat = 0; c.hot = 0; c.hull = Math.min(c.g.hull, c.hull + 22); } } } void env;
}
/** it runs along the wall of light: turned aside, slowed by how squarely it came at it */
function walls(C, c) {
  const l = C.left(c.i, c.f) - BODY * 0.5, r = -C.right(c.i, c.f) + BODY * 0.5, over = c.w > l ? c.w - l : c.w < r ? c.w - r : 0; c.scrape = 0; if (!over) return;
  c.x -= c.nx * over; c.z -= c.nz * over; c.w -= over; const s = Math.sign(over), out = (c.vx * c.nx + c.vz * c.nz) * s;
  if (out > 0) {
    const soft = c.g.t === 'heavy' ? 0.4 : 1; c.vx -= c.nx * s * out * 1.18; c.vz -= c.nz * s * out * 1.18; const k = 1 - Math.min(0.3, (out / 150) * soft); c.vx *= k; c.vz *= k;
    const off = wrap(c.yaw - c.way); if (off * s > 0) c.yaw = wrap(c.yaw - off * 0.5); // (and its nose comes round along it)
    c.scrape = out; if (out > 9) { if (c.safe <= 0) c.hull -= Math.min(30, (out - 7) * 0.24) * soft * (c.frail || 1) * (c.g.t === 'anyway' ? 0.5 : 1); say(c, 'wall', out); }
  }
  void C;
}
/** what parts the way in two has a wall of light too: whichever side one came in by, one keeps to it */
function isle(C, c) {
  const q = C.isleAt[c.i]; if (!q) { c.isle = null; return; } const mid = (q.lo + q.hi) / 2; if (c.isle !== q.q) { c.isle = q.q; c.lane = c.w > mid ? 1 : -1; }
  const over = c.lane > 0 ? Math.min(0, c.w - q.hi - BODY * 0.5) : Math.max(0, c.w - q.lo + BODY * 0.5); if (!over) return; c.x -= c.nx * over; c.z -= c.nz * over; c.w -= over;
  const s = Math.sign(over), out = (c.vx * c.nx + c.vz * c.nz) * s; if (out <= 0) return; const soft = c.g.t === 'heavy' ? 0.4 : 1; c.vx -= c.nx * s * out * 1.18; c.vz -= c.nz * s * out * 1.18; const k = 1 - Math.min(0.3, (out / 150) * soft); c.vx *= k; c.vz *= k; c.scrape = Math.max(c.scrape, out);
  if (out > 9) { if (c.safe <= 0) c.hull -= Math.min(30, (out - 7) * 0.24) * soft * (c.frail || 1) * (c.g.t === 'anyway' ? 0.5 : 1); say(c, 'wall', out); }
}
/** the vents: every BEAT seconds each blows for BLOW of them; t: the race's clock. → s till it blows (< 0: it is blowing, and since when) */
export const BEAT = 4.4, BLOW = 1.3;
export const ventIn = (j, t) => { const u = (((t + j.ph) % BEAT) + BEAT) % BEAT; return u < BLOW ? -u - 1e-6 : BEAT - u; };
function jets(C, c, env) {
  if (c.singed > 0) { c.singed -= 1 / 75; return; } for (const j of C.jets) { if (Math.abs(C.ahead(j.s, c.s)) > 14 || ventIn(j, env.t || 0) > 0 || Math.hypot(c.x - j.x, c.z - j.z) > j.r + BODY * 0.7 || c.up > 12) continue; c.singed = 1; c.vx *= 0.72; c.vz *= 0.72; c.vy = Math.max(c.vy, 14); c.heat = Math.min(99, c.heat + 20); if (c.safe <= 0) c.hull -= 26 * (c.g.t === 'anyway' ? 0.5 : 1); say(c, 'jet', 60); return; }
}
/** what moves (traps.js): who is caught by it is thrown over it, and has lost most of what speed there was */
const HIT = {};
function struck(C, c, env, dt) {
  if (c.struck > 0) { c.struck -= dt; return; } for (const m of C.movers) { if (Math.abs(C.ahead(m.s, c.s)) > m.reach + 8 || !touches(m, env.t || 0, c.x, c.z, BODY * 0.7, c.up, HIT)) continue;
    const into = Math.max(20, -(c.vx * HIT.nx + c.vz * HIT.nz)), on = Math.max(30, (c.vx * Math.sin(c.way) + c.vz * Math.cos(c.way)) * (c.g.t === 'heavy' ? 0.62 : 0.4)); c.struck = 0.9; c.vx = Math.sin(c.way) * on + HIT.nx * 16; c.vz = Math.cos(c.way) * on + HIT.nz * 16; c.vy = Math.max(c.vy, 15); c.kick = c.pad = 0; c.drift = 0; if (c.safe <= 0) c.hull -= Math.min(30, 10 + into * 0.16) * (c.g.t === 'anyway' ? 0.5 : 1); say(c, 'struck', into); return; }
}
/** the alley it is in, or null */
const alleyOf = (c) => (c.isle && c.isle.alley && c.lane === c.isle.side ? c.isle : null);
/** the mire across an alley: who is quick enough skims over it; who is not goes in */
function mire(C, c) {
  const q = C.isleAt[c.i] ? alleyOf(c) : null; if (!q) { c.skim = 0; return; } const d = C.ahead(c.s, q.pool.s); if (d < 0 || d > q.pool.len) { if (c.skim > 0 && d > q.pool.len) { say(c, 'skim'); } c.skim = 0; return; }
  if (c.v >= q.pool.v || c.safe > 0 || c.up > 4) { c.skim = 1; return; } c.mire = MIRE; c.skim = 0; c.heat = Math.min(c.heat, 40); c.kick = c.pad = c.drift = 0; c.boosting = false; if (c.safe <= 0) c.hull = Math.max(6, c.hull - 14); say(c, 'mire');
}
/** and down it goes, till it is let out again on the far side, in no great hurry */
export const MIRE = 1.5; // s
function sink(C, c, dt) {
  c.mire -= dt; c.boosting = false; const k = Math.exp(-dt * 6); c.vx *= k; c.vz *= k; c.v = Math.hypot(c.vx, c.vz); c.x += c.vx * dt; c.z += c.vz * dt; c.y += (C.groundAt(c.s, c.w) + 0.35 - c.y) * Math.min(1, dt * 3); c.steer *= k; c.scrape = 0; if (c.mire > 0) return;
  const q = c.isle; c.mire = 0; if (q && q.pool) set(C, c, q.pool.s + q.pool.len + 10, C.side.w, 52); c.safe = 1.4;
}
function posts(C, c) {
  for (const p of C.near[c.i]) {
    const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), r = p.r + BODY * 0.7; if (d >= r || d < 1e-4) continue;
    const ux = dx / d, uz = dz / d, into = -(c.vx * ux + c.vz * uz); c.x = p.x + ux * r; c.z = p.z + uz * r; if (into <= 0) continue;
    const spring = p.what === 0, cap = spring && c.g.t === 'cap', b = spring ? 1.45 : 1.15; c.vx += ux * into * b; c.vz += uz * into * b; const v = Math.hypot(c.vx, c.vz);
    // (glanced off: its nose goes the way it was thrown, as far as that is still forward)
    if (v > 5) { const a = Math.atan2(c.vx, c.vz), q = wrap(a - c.way); c.yaw = wrap(c.yaw + wrap(c.way + clamp(q, -0.9, 0.9) - c.yaw) * 0.6); }
    if (cap) { kick(c, 1.1, 0.24); say(c, 'spring', into); } else { const k = 1 - Math.min(0.62, into / 210); c.vx *= k; c.vz *= k; if (c.safe <= 0) c.hull -= Math.max(0, into - 10) * (spring ? 0.42 : 0.62) * (c.frail || 1) * (c.g.t === 'anyway' ? 0.5 : 1); say(c, spring ? 'stem' : 'rock', into); }
    // (and never left pushing at it: along it, to the side that is open)
    if (c.v < 40 || into > 60) { const s = Math.sign(C.line.w[c.i] - p.w) || 1, ex = c.nx * s, ez = c.nz * s; c.vx += ex * 14 + Math.sin(c.way) * 6; c.vz += ez * 14 + Math.cos(c.way) * 6; }
    C.locate(c.x, c.z, c.i, L_); c.w = L_.w; return;
  }
}
/** the cushion it rides on: it comes up with the land, and where the land drops away it flies */
function height(C, c, dt) {
  const vs = c.vx * Math.sin(c.way) + c.vz * Math.cos(c.way), h = C.groundAt(c.s, c.w), a = C.groundAt(c.s + vs * 0.1, c.w, 0.1), to = Math.max(h, a) + HOVER, slope = clamp((a - h) / 0.1, -0.5 * c.v, 0.42 * c.v + 4), was = c.air, want = slope + (to - c.y) * 7, g = FALL * (c.g.t === 'glide' ? 0.55 : 1);
  c.vy = want > c.vy - g * dt ? c.vy + (want - c.vy) * (1 - Math.exp(-dt * 16)) : c.vy - g * dt; c.vy = Math.min(c.vy, LEAP); c.y += c.vy * dt; if (c.y < h + 0.9) { c.y = h + 0.9; c.vy = Math.max(c.vy, Math.min(slope, LEAP)); }
  const alt = c.y - h - HOVER; c.air = alt > (was ? 0.9 : 2.4); c.up = Math.max(0, alt); if (c.air) c.aloft += dt; else { if (was && c.aloft > 0.35) { say(c, 'land', c.aloft); if (c.g.t === 'skip') kick(c, 0.9, 0.16); } c.aloft = 0; }
}
/** the strips and the cells it goes over */
function things(C, c, env) {
  const far = c.g.t === 'pull' ? 2.1 : 1;
  for (let k = 0; k < C.pads.length; k++) { const p = C.pads[k], d = C.ahead(c.s, p.s); if (d >= 0 && d < 9 && Math.abs(c.w - p.w) < PAD_R * far && c.padAt !== k) { c.padAt = k; c.pad = 1.15 * (c.g.t === 'width' ? 1.6 : 1); say(c, 'pad'); } else if (c.padAt === k && (d < -20 || d > 20)) c.padAt = -1; }
  if (env.cells) for (let k = 0; k < C.cells.length; k++) { const p = C.cells[k]; if (c.took.has(k)) continue; const d = C.ahead(c.s, p.s); if (d > -3 * far && d < 7 && Math.abs(c.w - p.w) < CELL_R * far && c.up < 7) { c.took.add(k); c.heat = Math.max(0, c.heat - 9); c.hull = Math.min(c.g.hull, c.hull + 3.5); say(c, 'cell', k); } }
}
/** back on the course after a wreck */
/** (whoever was in an alley is set down in it) */
function set(C, c, s, line, v) { const p = C.place(s, line[C.at(Math.round(s / C.step))]), w = line[p.i]; c.x = p.x; c.z = p.z; c.yaw = p.yaw; c.i = p.i; c.f = p.f; c.w = w; c.y = C.groundAt(s, w) + HOVER + 1; c.vx = Math.sin(p.yaw) * v; c.vz = Math.cos(p.yaw) * v; c.vy = 0; c.rate = 0; }
export function back(C, c) { if (C.side && C.isleAt[c.i] && alleyOf(c)) set(C, c, c.s + 4, C.side.w, 62); else { const p = C.place(c.s + 4, C.line.w[c.i]); c.x = p.x; c.z = p.z; c.yaw = p.yaw; c.i = p.i; c.f = p.f; c.w = C.line.w[p.i]; c.y = C.groundAt(c.s + 4, c.w) + HOVER + 2; c.vx = Math.sin(p.yaw) * 62; c.vz = Math.cos(p.yaw) * 62; c.vy = 0; c.rate = 0; c.isle = null; } c.hull = c.g.hull * 0.65; c.safe = 2.4; c.wreck = 0; c.said.push(['back', 1]); }

/** two of them together: what they give each other */
export function knock(a, b) {
  if (a.wreck > 0 || b.wreck > 0) return 0; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), r = BODY * 1.5; if (d >= r || d < 1e-3 || Math.abs(a.y - b.y) > 2.6) return 0;
  const ux = dx / d, uz = dz / d, m = a.g.mass + b.g.mass, pen = r - d, ka = b.g.mass / m, kb = a.g.mass / m; a.x -= ux * pen * ka; a.z -= uz * pen * ka; b.x += ux * pen * kb; b.z += uz * pen * kb;
  const into = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz; if (into <= 0) return 0; const j = into * 1.5; a.vx -= ux * j * ka; a.vz -= uz * j * ka; b.vx += ux * j * kb; b.vz += uz * j * kb;
  const hurt = Math.max(0, into - 8) * 0.25; if (a.safe <= 0) a.hull -= hurt * ka * 2 * (a.frail || 1); if (b.safe <= 0) b.hull -= hurt * kb * 2 * (b.frail || 1); return into;
}
/** how much of another's slipstream it is in: 0 … 1 */
export function wakeOf(C, c, all) { let k = 0; for (const o of all) { if (o === c || o.wreck > 0) continue; const d = C.ahead(o.s, c.s); if (d > 5 && d < 55 && Math.abs(o.w - c.w) < 5.5) k = Math.max(k, (1 - (d - 5) / 50) ** 0.5); } return k; }
