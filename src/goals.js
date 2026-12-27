// One thing to go and see next, till Lv.6 (다음 목표 한 줄): what is out there and worth a look, said in a line that makes you
// curious and never in metres, with its place marked by the ❗ on the small map and the big one. Always one at a time: the
// first friend's favour at the plaza, then whatever kind you have seen least of among what lies near: an old mine, a
// treehouse, a stone altar, somebody on their own. Once you are Lv.6 you know your way about, and it says no more.
// The choosing is pure (tools/first-days-test.mjs); createGoals puts it on the screen, under the small map.
import * as THREE from 'three';
import { makeGlow, pointAt } from './beacon.js';
import { createRoute, ahead } from './route.js';
export const GOAL_LVL = 6, GOAL_REACH = 1600, STAY = 3600, NEARER = 250, KIND_M = 600, FAR = 500, CLOSE = 160; // m: how far off one may lie; dropped past this; what having seen one of a kind already weighs

/** a place is shown in the world too, from this near: a shaft of light over it and a mark on the screen, seen through the
 *  trees; till you stand before it (m). The people have their own ❗ over their heads */
export const SIGN_M = 230, SIGN_TILL = { mine: 9, lookout: 9, ruin: 7 };
export const signOf = (g, at) => { if (!g || !(g.kind in SIGN_TILL)) return false; if (g.here) return g.kind === 'lookout' && !g.in && !!g.sign && Math.hypot(g.sign.x - at.x, g.sign.z - at.z) > LADDER_M; // (under a treehouse: over the foot of its ladder, which may be round the other side)
  const d = Math.hypot(g.x - at.x, g.z - at.z); return d < SIGN_M && d > SIGN_TILL[g.kind]; };
/** and an arrow leads there from however far off, along a way one can walk (route.js), till Lv.6: to the people too, till you
 *  stand by them. Only the one the line speaks of */
export const ARROW_TILL = { ...SIGN_TILL, person: 6, friend: 6 }, OWN_MARK = 100; // m: ...; from this near the people's own ❗ is seen, if they are on the screen
export const arrowOf = (g, at, lvl) => !!g && !g.here && (lvl < GOAL_LVL || !!g.kept) && Math.hypot(g.x - at.x, g.z - at.z) > ARROW_TILL[g.kind];
const PAD = [54, 236, 252], ASTRAY = 32, AGAIN = 5; // px clear of the line and the buttons; m off the way, and s since the last, before another way is looked for
/** by an altar not yet opened: what to do there */
/** at a mine: go in, and take something out of its wall. (It used to be over without a word as one came to the mouth of it) */
export const MINE_LINES = ['This is the old mine. Go on inside.', 'Stand by a glittering seam and tap Mine.'], MINE_M = 15;
/** at a treehouse: up the ladder, and to the spyglass, which is what ends it */
export const LOOK_LINES = ['This is the treehouse. Stand at the foot of the ladder to climb up.', 'Go to the spyglass and look through it.'], LOOK_M = 13, LADDER_M = 1.4; // (m: ...; within reach of it, lookouts.js)
export const ALTAR_LINE = 'Touch the three stones in the order of their marks: one, two, three.', ALTAR_M = 16;

/** what is said of each, [English, English for one more of the kind] (Korean: i18n/ko.js) */
export const GOAL_LINES = {
  friend: ['Someone by the plaza fire looks like they could use a hand.'],
  mine: ['They say something glitters inside an old mine near here.', 'There is another old mine nearby. Who knows what is still in its walls?'],
  lookout: ['There is a treehouse you can climb. How far could you see from the top?', 'Another treehouse is close. The view must be different from there.'],
  ruin: ['There is a stone altar nobody can read. Care to try?', 'Another stone altar stands nearby. Its marks may say something else.'],
  person: ['Someone out there is all alone. What are they up to?', 'Someone else is out there on their own. Shall we say hello?'],
};
export const GOAL_CALL = 'It is marked on your map. Want to go and see?';

/** the next one, or null.
 *  at: { x, z }; friend: { x, z, news } of folk.js; list: [{ kind, key, x, z }] near and not yet seen; seen: { kind: n };
 *  was: the one there is now (kept to till it is done or left far behind); altar: the key of an unopened one you stand by;
 *  mine: { key, in } of one you are at (in: inside it) and have taken nothing out of yet; look: { key, in } of a treehouse you are
 *  at (in: up on its deck) and have not looked out from yet. From Lv.6 on nothing new is begun, but
 *  what you were on your way to is seen through (kept) */
export function nextGoal({ lvl, at, friend, list, seen, was = null, altar = null, mine = null, look = null }) {
  if (friend && friend.news && (lvl < GOAL_LVL || Math.hypot(friend.x - at.x, friend.z - at.z) < STAY)) return { id: 'friend', kind: 'friend', x: friend.x, z: friend.z, n: 0 };
  if (lvl >= GOAL_LVL && !was) return null;
  if (altar && was && was.id === 'ruin:' + altar) return { ...was, here: true };
  if (mine && was && was.id === 'mine:' + mine.key) return { ...was, here: true, in: !!mine.in };
  if (look && was && was.id === 'lookout:' + look.key) return { ...was, here: true, in: !!look.in };
  let best = null, keep = null; const reach = list.some((q) => Math.hypot(q.x - at.x, q.z - at.z) <= GOAL_REACH) ? GOAL_REACH : STAY; // (nothing near: what there is further off, so there is always something to do)
  for (const q of list) {
    const d = Math.hypot(q.x - at.x, q.z - at.z), id = q.kind + ':' + q.key; if (was && was.id === id && d < STAY) keep = d;
    if (d > reach) continue; const s = d + KIND_M * (seen[q.kind] || 0); if (!best || s < best.s) best = { s, d, id, kind: q.kind, x: q.x, z: q.z, n: seen[q.kind] || 0, ...(q.sign ? { sign: q.sign } : {}) };
  }
  if (lvl >= GOAL_LVL) return keep !== null ? { ...was, here: false, kept: true } : null;
  const nearer = keep > NEARER && best && best.kind === was.kind && best.d < keep * 0.5; // (another of the same kind has come to lie less than half as far off: that one, the nearest to where you are now)
  if (keep !== null && !nearer && !(keep > FAR && best && best.d < CLOSE)) return { ...was, here: false }; // (kept to; unless it is far off yet and you have come right by another)
  if (!best) return null; const { s, d, ...g } = best; return g;
}
export const goalLine = (g) => { if (g.here) { const h = { mine: MINE_LINES, lookout: LOOK_LINES }[g.kind]; return h ? h[g.in ? 1 : 0] : ALTAR_LINE; } const l = GOAL_LINES[g.kind]; return l[g.n ? l.length - 1 : 0]; };

/** of all there is to see to, the one to go to now (jehoon, Dec 27: a map full of ❗ says nothing): what the line on the screen speaks
 *  of (pulse); else the nearest next step of a story you have begun; else whoever is nearest with something to ask */
export const NEXT_M = 2500; // m: a step further off than this waits behind someone near by
export function headFor(pins, callers, at) {
  const near = (l) => l.map((q) => ({ ...q, d: Math.hypot(q.x - at.x, q.z - at.z) })).sort((a, b) => a.d - b.d)[0] || null;
  const goal = near(pins.filter((q) => q.pulse)), step = near(pins.filter((q) => !q.pulse)); return goal || (step && step.d < NEXT_M ? step : near(callers) || step);
}
/** ctx: { host (where it goes), scene, camera, ground(x, z), altar() (nextGoal), land (route.js), aloft() (in the air: no arrow), P, tt, lvl(), friend(), list(), seen(), can() (it may be said now), hidden() (nothing of it: a
 *  menu, the other side), onOpen() (a tap: the map), onChange(), onNew() } */
export function createGoals(ctx) {
  const { tt } = ctx; let goal = null, next = 0, told = 0, off = false;
  const el = document.createElement('button'); el.id = 'goal'; el.type = 'button'; el.hidden = true; el.setAttribute('aria-live', 'polite');
  const mark = document.createElement('i'), box = document.createElement('span'), line = document.createElement('b'), call = document.createElement('small');
  mark.textContent = '!'; mark.setAttribute('aria-hidden', 'true'); box.append(line, call); el.append(mark, box); ctx.host.append(el);
  const layer = document.createElement('div'), spot = document.createElement('i'), v = new THREE.Vector3(); let glow = null, glowT = 0; // the light over it and the mark on the screen
  const aim = { x: 0, z: 0, y: 0 }, lead = { x: 0, z: 0 }; let way = null, wayT = 0, aimed = false; // where the arrow points now, on its way to where it should; the way there
  layer.id = 'goalSpot'; layer.setAttribute('aria-hidden', 'true'); spot.className = 'fk-spot way'; spot.hidden = true; spot.append(document.createElement('b')); layer.append(spot); document.body.append(layer);
  el.addEventListener('click', () => ctx.onOpen());
  function set(g) {
    const same = goal && g && goal.id === g.id && !goal.here === !g.here && !goal.in === !g.in; goal = g; if (same) return;
    if (g) { line.textContent = tt(goalLine(g)); call.textContent = tt(GOAL_CALL); told = 0; }
    way = null; aimed = false; ctx.onChange();
  }
  /** once a second: the way there, looked for anew if you have strayed from it; and the bit of it to make for now */
  function steer() {
    const P = ctx.P, q = goal.sign || goal, d = Math.hypot(q.x - P.x, q.z - P.z); wayT += 1; lead.x = q.x; lead.z = q.z;
    if (!ctx.land || !arrowOf(goal, P, ctx.lvl()) || d < 18) return;
    if (!way) { way = createRoute(ctx.land, P, q); wayT = 0; return; }
    if (!way.path) return; const a = ahead(ctx.land, way.path, P); if (a.off > ASTRAY && wayT > AGAIN) { way = createRoute(ctx.land, P, q); wayT = 0; return; }
    if (a.last && !way.path.whole && a.off < 12) return; // (no further on foot: straight there)
    if (!a.last) { lead.x = a.x; lead.z = a.z; }
  }
  /** each frame: the arrow, over the bit of the way ahead or at the edge of the screen on its side */
  function point(dt) {
    if (way && !way.path && way.step(50)) way = { path: way.path }; // (what it looked through let go of)
    const w = innerWidth, h = innerHeight;
    if (goal.kind === 'person' || goal.kind === 'friend') { // (they are there on the screen, with a ❗ of their own)
      const near = Math.hypot(goal.x - ctx.P.x, goal.z - ctx.P.z) < OWN_MARK; if (near) { v.set(goal.x, ctx.ground(goal.x, goal.z) + 1.5, goal.z).project(ctx.camera); if (v.z < 1 && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9) { if (!spot.hidden) spot.hidden = true; return; } }
    }
    const k = aimed ? Math.min(1, dt * 2.5) : 1; if (k === 1 || Math.abs(lead.x - aim.x) + Math.abs(lead.z - aim.z) > 0.05) { aim.x += (lead.x - aim.x) * k; aim.z += (lead.z - aim.z) * k; const y = ctx.ground(aim.x, aim.z) + 2; aim.y += (y - aim.y) * (aimed ? Math.min(1, dt * 4) : 1); } aimed = true;
    if (spot.hidden) spot.hidden = false; pointAt(spot, v.set(aim.x, aim.y, aim.z), ctx.camera, w, h, PAD);
  }
  return {
    /** for the maps: where it is and its line, without how far */
    get pin() { return goal && !goal.here && (!off || (ctx.mapUp && ctx.mapUp())) ? { x: goal.x, z: goal.z, quest: tt(goalLine(goal)), plain: true, pulse: true } : null; },
    get goal() { return goal; }, get aim() { return aim; }, get way() { return way && way.path; },
    update(dt) {
      if ((next -= dt) > 0) return; next = 1;
      off = ctx.hidden(); if (off) { if (!el.hidden) el.hidden = true; return; }
      if (ctx.can()) set(nextGoal({ lvl: ctx.lvl(), at: ctx.P, friend: ctx.friend(), list: ctx.list(), seen: ctx.seen(), was: goal, altar: ctx.altar(), mine: ctx.mine ? ctx.mine() : null, look: ctx.look ? ctx.look() : null }));
      if (goal) steer();
      const show = !!goal; if (show) told++;
      if (el.hidden === show) el.hidden = !show;
      const full = told <= 14 && !(goal && goal.here); if (call.hidden === full) call.hidden = !full; // (the asking: only while it is new)
    },
    /** each frame, once the camera is set: the light over the place, and its mark */
    draw(dt) {
      const arrow = !off && arrowOf(goal, ctx.P, ctx.lvl()) && !ctx.aloft(); if (arrow) point(dt); else if (!spot.hidden) spot.hidden = true;
      const on = !off && signOf(goal, ctx.P); if (glow && glow.visible !== on) glow.visible = on; if (!on) return;
      if (!glow) { glow = makeGlow(26); ctx.scene.add(glow); }
      const q = goal.sign || goal; if (glow.position.x !== q.x || glow.position.z !== q.z) glow.position.set(q.x, ctx.ground(q.x, q.z), q.z);
      glowT = (glowT + dt * 0.7) % 1; const ring = glow.userData.ring; ring.scale.setScalar(1 + 0.45 * glowT); ring.material.opacity = 0.95 * (1 - glowT);
    },
  };
}
