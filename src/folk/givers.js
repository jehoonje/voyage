// Who gives what (stories.js: give), read out of the stories themselves, so that whoever comes to the land later is in
// it by themselves; and what to do now to get it. Shown under the gear you make (crafting.js), greyed until it is yours.
import { BEATS, STORIES, storyOf, nextStep, ended, wayTo } from './stories.js';
import { byId, homeOf } from './people.js';
import { REWARDS, MASKS, WORN } from './rewards.js';
import { FOLK_LVL, begun, underWay, heldBack, nextOpening, questNow } from './ladder.js';
import { t as tt } from '../i18n.js';

/** reward → { who, beat } */
export const GIVERS = {};
for (const who in BEATS) for (const q of BEATS[who]) if (q.give) GIVERS[q.give] = { who, beat: q.id };

/** the parts of the list, and which part a reward is in */
export const PARTS = [['wear', 'To wear'], ['carry', 'To carry and use'], ['home', 'For your house'], ['mask', 'Animal masks']];
export const partOf = (id) => { const R = REWARDS[id]; return R.beast ? 'mask' : WORN.has(R.at) ? 'wear' : R.at === 'home' ? 'home' : 'carry'; };

/** how to get one: { from: whose it is, next: what to do now, d: how far off that is (m), wait: 0 you can be about it, 1 after the
 *  quest you are on, else the level it opens at }. done: { beat: 1 }; at: where you are, or null where no way there can be told
 *  (the other side of a lens); lvl, now: your level, the story under way (ladder.js) */
export function howToGet(id, done, at, ko, lvl = 99, now = 0) {
  const G = GIVERS[id], say = (p) => (ko ? p.name.ko : p.name.en);
  if (!G) { // the masks: one for each of the first stories ended, whichever they are (folk.js masks)
    const n = MASKS.indexOf(id) + 1; if (!n) return null;
    const have = STORIES.filter((s) => ended(s, done)).length;
    return { from: n === 1 ? tt('Finish one of their stories') : tt('Finish {n} of their stories', { n }), next: tt('{n} so far', { n: Math.min(have, n) }), d: n, wait: 0 };
  }
  const st = storyOf(byId[G.who].story), nx = nextStep(st, done), from = tt('Get it from {name}', { name: say(byId[G.who]) });
  if (!nx) return { from, next: '', d: Infinity, wait: 0 };
  const p = byId[nx[0]], h = homeOf(p), w = at ? wayTo(at, h, ko) : null, h_ = heldBack(st, done, lvl, underWay(done, now));
  const step = nx[1] === G.beat && !h_ ? tt('Go to them now') : tt(begun(st, done) ? 'Next is {name}' : 'Starts with {name}', { name: say(p) });
  const what = h_ ? (h_.lvl ? tt('Opens at Lv.{n}', { n: h_.lvl }) : tt('After the quest you are on')) + ' · ' + step : step;
  return { from, wait: !h_ ? 0 : h_.lvl || 1, next: w ? what + ' · ' + tt('{dir}, {km}', w).replace(/ /g, '\u00a0') : what, d: at ? Math.hypot(h.x - at.x, h.z - at.z) : 0 };
}

/** what is said over the list: { from: the level the first of them asks at, or 0 once you are there; quest: the one you are on; more: the
 *  next level that opens some, or 0 } */
export function giftHead({ done, lvl, now, ko }) {
  const on = underWay(done, now), q = on.length ? questNow(on[0], done) : null;
  return { from: lvl < FOLK_LVL ? FOLK_LVL : 0, quest: q ? (ko ? q.ko : q.en) + (on.length > 1 ? ' +' + (on.length - 1) : '') : '', more: nextOpening(lvl) };
}
/** the whole list, for the panel: what is not yours yet first, at the top what you can get now, the nearest first; then level by level */
export function giftParts({ own, done, at, ko, lvl, now }) {
  return PARTS.map(([part, title]) => {
    const rows = Object.keys(REWARDS).filter((id) => partOf(id) === part).map((id) => ({ id, own: own(id), how: own(id) ? null : howToGet(id, done, at, ko, lvl, now) })).filter((r) => r.own || r.how); // (nobody gives it: not shown; tools/givers-test.mjs sees to it that there is none)
    rows.sort((a, b) => a.own - b.own || (a.own ? 0 : a.how.wait - b.how.wait || a.how.d - b.how.d));
    return { part, title, rows, have: rows.filter((r) => r.own).length };
  });
}
