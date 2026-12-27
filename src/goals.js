// One thing to go and see next, till Lv.6 (다음 목표 한 줄): what is out there and worth a look, said in a line that makes you
// curious and never in metres, with its place marked by the ❗ on the small map and the big one. Always one at a time: the
// first friend's favour at the plaza, then whatever kind you have seen least of among what lies near: an old mine, a
// treehouse, a stone altar, somebody on their own. Once you are Lv.6 you know your way about, and it says no more.
// The choosing is pure (tools/first-days-test.mjs); createGoals puts it on the screen, under the small map.
import * as THREE from 'three';
import { makeGlow, pointAt } from './beacon.js';
export const GOAL_LVL = 6, GOAL_REACH = 1600, STAY = 3600, KIND_M = 600, FAR = 500, CLOSE = 160; // m: how far off one may lie; dropped past this; what having seen one of a kind already weighs

/** a place is shown in the world too, from this near: a shaft of light over it and a mark on the screen, seen through the
 *  trees; till you stand before it (m). The people have their own ❗ over their heads */
export const SIGN_M = 230, SIGN_TILL = { mine: 9, lookout: 9, ruin: 7 };
export const signOf = (g, at) => { if (!g || g.here || !(g.kind in SIGN_TILL)) return false; const d = Math.hypot(g.x - at.x, g.z - at.z); return d < SIGN_M && d > SIGN_TILL[g.kind]; };
/** by an altar not yet opened: what to do there */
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
 *  was: the one there is now (kept to till it is done or left far behind); altar: the key of an unopened one you stand by */
export function nextGoal({ lvl, at, friend, list, seen, was = null, altar = null }) {
  if (friend && friend.news && (lvl < GOAL_LVL || Math.hypot(friend.x - at.x, friend.z - at.z) < STAY)) return { id: 'friend', kind: 'friend', x: friend.x, z: friend.z, n: 0 };
  if (lvl >= GOAL_LVL) return null;
  if (altar && was && was.id === 'ruin:' + altar) return { ...was, here: true };
  let best = null, keep = null;
  for (const q of list) {
    const d = Math.hypot(q.x - at.x, q.z - at.z), id = q.kind + ':' + q.key; if (was && was.id === id && d < STAY) keep = d;
    if (d > GOAL_REACH) continue; const s = d + KIND_M * (seen[q.kind] || 0); if (!best || s < best.s) best = { s, d, id, kind: q.kind, x: q.x, z: q.z, n: seen[q.kind] || 0, ...(q.sign ? { sign: q.sign } : {}) };
  }
  if (keep !== null && !(keep > FAR && best && best.d < CLOSE)) return { ...was, here: false }; // (kept to; unless it is far off yet and you have come right by another)
  if (!best) return null; const { s, d, ...g } = best; return g;
}
export const goalLine = (g) => { if (g.here) return ALTAR_LINE; const l = GOAL_LINES[g.kind]; return l[g.n ? l.length - 1 : 0]; };

/** ctx: { host (where it goes), scene, camera, ground(x, z), altar() (nextGoal), P, tt, lvl(), friend(), list(), seen(), can() (it may be said now), hidden() (nothing of it: a
 *  menu, the other side), onOpen() (a tap: the map), onChange(), onNew() } */
export function createGoals(ctx) {
  const { tt } = ctx; let goal = null, next = 0, told = 0, off = false;
  const el = document.createElement('button'); el.id = 'goal'; el.type = 'button'; el.hidden = true; el.setAttribute('aria-live', 'polite');
  const mark = document.createElement('i'), box = document.createElement('span'), line = document.createElement('b'), call = document.createElement('small');
  mark.textContent = '!'; mark.setAttribute('aria-hidden', 'true'); box.append(line, call); el.append(mark, box); ctx.host.append(el);
  const layer = document.createElement('div'), spot = document.createElement('i'), v = new THREE.Vector3(); let glow = null, glowT = 0; // the light over it and the mark on the screen
  layer.id = 'goalSpot'; layer.setAttribute('aria-hidden', 'true'); spot.className = 'fk-spot'; spot.hidden = true; spot.append(document.createElement('b')); layer.append(spot); document.body.append(layer);
  el.addEventListener('click', () => ctx.onOpen());
  function set(g) {
    const same = goal && g && goal.id === g.id && !goal.here === !g.here; goal = g; if (same) return;
    if (g) { line.textContent = tt(goalLine(g)); call.textContent = tt(GOAL_CALL); told = 0; }
    ctx.onChange();
  }
  return {
    /** for the maps: where it is and its line, without how far */
    get pin() { return goal && !goal.here && !off ? { x: goal.x, z: goal.z, quest: tt(goalLine(goal)), plain: true } : null; },
    get goal() { return goal; },
    update(dt) {
      if ((next -= dt) > 0) return; next = 1;
      off = ctx.hidden(); if (off) { if (!el.hidden) el.hidden = true; return; }
      if (ctx.can()) set(nextGoal({ lvl: ctx.lvl(), at: ctx.P, friend: ctx.friend(), list: ctx.list(), seen: ctx.seen(), was: goal, altar: ctx.altar() }));
      const show = !!goal; if (show) told++;
      if (el.hidden === show) el.hidden = !show;
      const full = told <= 14 && !(goal && goal.here); if (call.hidden === full) call.hidden = !full; // (the asking: only while it is new)
    },
    /** each frame, once the camera is set: the light over the place, and its mark */
    draw(dt) {
      const on = !off && signOf(goal, ctx.P); if (spot.hidden === on) spot.hidden = !on; if (glow && glow.visible !== on) glow.visible = on; if (!on) return;
      if (!glow) { glow = makeGlow(26); ctx.scene.add(glow); }
      const q = goal.sign || goal; if (glow.position.x !== q.x || glow.position.z !== q.z) glow.position.set(q.x, ctx.ground(q.x, q.z), q.z);
      glowT = (glowT + dt * 0.7) % 1; const ring = glow.userData.ring; ring.scale.setScalar(1 + 0.45 * glowT); ring.material.opacity = 0.95 * (1 - glowT);
      pointAt(spot, v.set(q.x, glow.position.y + 2, q.z), ctx.camera, innerWidth, innerHeight);
    },
  };
}
