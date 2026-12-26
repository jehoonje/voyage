// One thing to go and see next, till Lv.6 (다음 목표 한 줄): what is out there and worth a look, said in a line that makes you
// curious and never in metres, with its place marked by the ❗ on the small map and the big one. Always one at a time: the
// first friend's favour at the plaza, then whatever kind you have seen least of among what lies near: an old mine, a
// treehouse, a stone altar, somebody on their own. Once you are Lv.6 you know your way about, and it says no more.
// The choosing is pure (tools/first-days-test.mjs); createGoals puts it on the screen, under the small map.
export const GOAL_LVL = 6, GOAL_REACH = 2400, STAY = 3600, KIND_M = 900; // m: how far off one may lie; dropped past this; what having seen one of a kind already weighs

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
 *  was: the one there is now (kept to till it is done or left far behind) */
export function nextGoal({ lvl, at, friend, list, seen, was = null }) {
  if (friend && friend.news && (lvl < GOAL_LVL || Math.hypot(friend.x - at.x, friend.z - at.z) < STAY)) return { id: 'friend', kind: 'friend', x: friend.x, z: friend.z, n: 0 };
  if (lvl >= GOAL_LVL) return null;
  let best = null;
  for (const q of list) {
    const d = Math.hypot(q.x - at.x, q.z - at.z), id = q.kind + ':' + q.key; if (was && was.id === id && d < STAY) return { ...was };
    if (d > GOAL_REACH) continue; const s = d + KIND_M * (seen[q.kind] || 0); if (!best || s < best.s) best = { s, id, kind: q.kind, x: q.x, z: q.z, n: seen[q.kind] || 0 };
  }
  return best && { id: best.id, kind: best.kind, x: best.x, z: best.z, n: best.n };
}
export const goalLine = (g) => { const l = GOAL_LINES[g.kind]; return l[g.n ? l.length - 1 : 0]; };

/** ctx: { host (where it goes), P, tt, lvl(), friend(), list(), seen(), can() (it may be said now), hidden() (nothing of it: a
 *  menu, the other side), onOpen() (a tap: the map), onChange(), onNew() } */
export function createGoals(ctx) {
  const { tt } = ctx; let goal = null, next = 0, told = 0, off = false;
  const el = document.createElement('button'); el.id = 'goal'; el.type = 'button'; el.hidden = true; el.setAttribute('aria-live', 'polite');
  const mark = document.createElement('i'), box = document.createElement('span'), line = document.createElement('b'), call = document.createElement('small');
  mark.textContent = '!'; mark.setAttribute('aria-hidden', 'true'); box.append(line, call); el.append(mark, box); ctx.host.append(el);
  el.addEventListener('click', () => ctx.onOpen());
  function set(g) {
    const same = goal && g && goal.id === g.id; goal = g; if (same) return;
    if (g) { line.textContent = tt(goalLine(g)); call.textContent = tt(GOAL_CALL); told = 0; }
    ctx.onChange();
  }
  return {
    /** for the maps: where it is and its line, without how far */
    get pin() { return goal && !off ? { x: goal.x, z: goal.z, quest: tt(goalLine(goal)), plain: true } : null; },
    get goal() { return goal; },
    update(dt) {
      if ((next -= dt) > 0) return; next = 1;
      off = ctx.hidden(); if (off) { if (!el.hidden) el.hidden = true; return; }
      if (ctx.can()) set(nextGoal({ lvl: ctx.lvl(), at: ctx.P, friend: ctx.friend(), list: ctx.list(), seen: ctx.seen(), was: goal }));
      const show = !!goal; if (show) told++;
      if (el.hidden === show) el.hidden = !show;
      const full = told <= 14; if (call.hidden === full) call.hidden = !full; // (the asking: only while it is new)
    },
  };
}
