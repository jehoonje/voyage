// A race of ECHO RACER from the grid to the last one home (경기 한 판). No three.js here: craftView.js and hud.js look at it, race-room.js feeds it a friend's craft,
// and the tests run it thousands of times as fast.
import { course, gridPlace } from './course.js';
import { newCraft, drive, knock, wakeOf, kick } from './drive.js';
import { newPilot, fly } from './pilot.js';
import { shipOf } from './ships.js';
import { HOME } from './maps.js';

export const COUNT = 4.2; // s on the grid, the last three of them counted
const SUB = 1 / 75;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** field: [{ id, name, ship, chips, you, skill (the crew), far (flown elsewhere: a friend's), lang }] in grid order; laps; solo: against the clock;
 *  map: where (maps.js; left out: the other side); pace: how fast the crew goes altogether; soft: how much they ease off when they are far ahead of you; linger: s the others have to come home after you */
export function createRace({ field, laps, map = HOME, solo = false, rnd = Math.random, pace = 1, soft = 0.05, linger = 6, cells = true }) {
  const C = course(map), N = field.length; if (C.swell) C.swell.now = -COUNT;
  const R = { C, map: C.id, laps, solo, t: -COUNT, phase: 'grid', over: false, order: [], events: [], fast: null, leader: 0 };
  R.all = field.map((f, k) => { const g = gridPlace(solo ? 1 : k), c = newCraft(C, shipOf(f.ship), { chips: f.chips || 0, s: g.s, w: solo ? 0 : g.w }); Object.assign(c, { who: f, k, id: f.id, name: f.name, you: !!f.you, remote: !!f.far, pilot: f.you || f.far ? null : newPilot(f.skill ?? 0.6, rnd), react: f.you ? 0 : 0.02 + rnd() * 0.32, time: 0, lapT: [], lapAt: 0, done: false, place: k + 1, inp: { steer: 0, boost: false, brake: false, go: 1 } }); return c; });
  R.you = R.all.find((c) => c.you) || R.all[0];
  const env = { t: 0, last: false, back: 0, ease: 1, hold: true, done: false, cells };
  let boostAt = null, flooded = false;
  function sub(dt) {
    const t0 = R.t; R.t += dt; env.t = R.t; if (C.swell) C.swell.now = R.t; const hold = R.t < 0; if (R.phase === 'grid' && !hold) { R.phase = 'run'; R.events.push({ what: 'go' }); }
    const lead = Math.max(...R.all.map((c) => c.far));
    for (const c of R.all) {
      if (c.remote) { glide(c, dt); continue; }
      c.draft += (wakeOf(C, c, R.all) - c.draft) * Math.min(1, dt * 4);
      const inp = c.pilot ? fly(C, c, c.pilot, R.all, dt, R.t) : c.auto ? fly(C, c, c.auto, R.all, dt, R.t) : c.inp;
      env.hold = hold || (c.pilot && R.t < c.react); env.last = c.laps >= laps - 1; env.back = lead - c.far; env.done = c.done; env.ease = 1;
      if (c.pilot && !c.done && R.you && R.you !== c) { const d = R.you.far - c.far; env.ease = pace * (1 + clamp(d / (d > 0 ? 1400 : 1000), -soft, 0.045)); } // (the crew keeps to your company: a little quicker behind you, a little easier ahead)
      c.seen = R.you && R.you !== c ? c.far - R.you.far : 999; const was = c.laps; drive(C, c, inp, env, dt);
      for (const [what, k] of c.said) { if (c.you || what === 'wreck' || what === 'spring') R.events.push({ what, k, c }); }
      if (c.laps > was && c.laps > 0 && !c.done) { const at = R.t - Math.min(dt, (c.far - c.laps * C.len) / Math.max(30, c.v)), lap = at - c.lapAt; c.lapT.push(lap); c.lapAt = at; if (!R.fast || lap < R.fast.lap) R.fast = { c, lap }; if (c.laps >= laps) { c.done = true; c.time = at; R.order.push(c); R.events.push({ what: 'finish', c, k: R.order.length }); if (c.you && !c.auto) c.auto = newPilot(0.8, rnd); } }
    }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const a = R.all[i], b = R.all[j]; if (Math.abs(C.ahead(a.s, b.s)) > 8) continue; const into = knock(a, b); if (into > 6 && (a.you || b.you)) R.events.push({ what: 'knock', k: into, c: a.you ? b : a }); }
    if (R.phase === 'run') { rank(); if (R.order.length === N || (R.you.done && R.t - R.you.time > linger)) finish(); }
    void t0;
  }
  /** flown by a friend: drawn on from what last came of it (race-room.js puts it in c.net) */
  function glide(c, dt) { const q = c.net; if (!q) return; q.at += dt; const k = Math.min(0.35, q.at), e = 1 - Math.exp(-dt * 9), px = q.x + q.vx * k, py = q.y, pz = q.z + q.vz * k; const far = Math.hypot(px - c.x, pz - c.z) > 60; c.x += (px - c.x) * (far ? 1 : e) + q.vx * dt * (far ? 0 : 1 - e); c.y += (py - c.y) * (far ? 1 : e); c.z += (pz - c.z) * (far ? 1 : e) + q.vz * dt * (far ? 0 : 1 - e); let d = q.yaw - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * e; c.vx = q.vx; c.vz = q.vz; c.v = Math.hypot(q.vx, q.vz); c.steer += (q.steer - c.steer) * e; c.boosting = q.boost; c.wreck = q.wreck ? 1 : 0; if (far) c.i = C.find(c.x, c.z); C.locate(c.x, c.z, c.i, c); c.way = c.yaw; c.far = Math.max(c.far, q.far + c.v * k * 0.9) > q.far + 90 ? q.far : q.far + c.v * k; const L = Math.floor(c.far / C.len); if (L > c.laps) c.laps = L; if (q.time && !c.done) { c.done = true; c.time = q.time; c.lapT = q.laps || []; R.order.push(c); R.order.sort((a, b) => a.time - b.time); R.events.push({ what: 'finish', c, k: R.order.indexOf(c) + 1 }); } }
  const key = (c) => (c.done ? 1e9 - c.time * 1000 : c.far); let list = R.all.slice();
  function rank() { list.sort((a, b) => key(b) - key(a)); for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.you && c.place !== i + 1 && R.t > 2) R.events.push({ what: i + 1 < c.place ? 'up' : 'down', k: i + 1, c }); c.place = i + 1; } R.leader = list[0].far; }
  /** everyone still out is given the time they would have come home in */
  function finish() { if (R.over) return; for (const c of list) if (!c.done) { c.est = true; c.time = Math.max(R.t, R.order.length ? R.order[R.order.length - 1].time + 0.2 : 0) + Math.max(0.3, (laps * C.len - c.far) / 148); c.done = true; R.order.push(c); } R.order.sort((a, b) => a.time - b.time); R.order.forEach((c, i) => { c.place = i + 1; }); R.over = true; R.phase = 'over'; R.events.push({ what: 'over' }); }
  return Object.assign(R, {
    get list() { return list; }, finish,
    /** dt seconds of it */
    step(dt) { const y = R.you; if (R.phase === 'grid' && y && y.inp) { if (y.inp.boost) { if (boostAt === null) { boostAt = R.t; } } else if (boostAt !== null && R.t < -0.05) boostAt = null; }
      const before = R.phase, n = Math.max(1, Math.ceil(dt / SUB)); for (let i = 0; i < n; i++) sub(dt / n);
      if (before === 'grid' && R.phase === 'run' && y && y.inp) { if (boostAt !== null && boostAt > -0.55) { kick(y, 1.5, 0.3); R.events.push({ what: 'start', k: 2 }); } else if (boostAt !== null && boostAt < -1.4) { flooded = true; y.heat = 55; R.events.push({ what: 'start', k: 0 }); } } void flooded; },
  });
}
/** 83.456 → 1:23.456 */
export const clock = (t) => { if (!(t >= 0) || !isFinite(t)) return '-:--.---'; const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
