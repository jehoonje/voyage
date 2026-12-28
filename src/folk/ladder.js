// Which story opens when (퀘스트 레벨), and one of them at a time (jehoon, Dec 29).
//
// The level is on the story, not on its steps: a story begun can always be seen through, whatever your level. What orders them is
// what the things given in it can do (POWER): first what is only pretty, then what is handy, last what changes how you go
// about the land; among equals the nearer first, and those past 12 km after the others. The one exception is the first,
// the nearest to where most begin.
//
// Under way is a story from its first yes to its end. While one is, nobody else asks for anything (no ❗, no answer to
// give). Whoever had several begun from before goes on with any one of them: that one is then the one under way (kept as
// set.now, rewards.js), the others wait as they are and come back after it, and nothing new is begun till all are done.
//
// Given up (포기, jehoon, Dec 29): the story is laid down where it stands. Every step done stays done, so what was given is
// kept, nothing is given or handed over twice, and whoever comes next in it takes it up again from there. Laying down and
// taking up are counted in what is done (q3off1, q3on1, q3off2 …) and never taken out again: two devices' saves are joined by
// putting all of both together (rewards.js joinFolk), older versions of the game pass the marks on, and whichever count is
// ahead says how it stands.
// All of it pure (tools/ladder-test.mjs); folk.js and givers.js go by it.
import { STORIES, nextStep, ended, QUESTS } from './stories.js';

export const FOLK_LVL = 6; // the level the first of them opens at
/** 1 for the look of it · 2 handy now and then · 3 a plain help · 4 changes how you go about · 5 the same, in the hardest places */
export const POWER = {
  musicbox: 1, chime: 1, nameplate: 1, patchwork: 1, foxmask: 1, flowerpouch: 1, bear: 1, shelf: 1, gramophone: 1, fireworks: 1, blueember: 1, smoke: 1,
  chair: 2, bench: 2, oil: 2, log: 2, lantern: 2, buoy: 2, scooter: 2, headlamp: 2, ruincompass: 2, pickgloves: 2, treats: 2, glowfloat: 2,
  quilt: 3, tank: 3, glasses: 3, bouncy: 3, sail: 3, keenaxe: 3, spice: 3, toughline: 3, knife: 3, blanket: 3, swing: 3, hammock: 3, bigpot: 3,
  wind: 4, snowgrips: 4, rivershoes: 4, sandshoes: 4, bogboots: 4, flippers: 4, pocket: 4, lighttent: 4,
  goatshoes: 5, feathershoes: 5, bearcoat: 5,
};
/** story → the level it opens at */
export const LADDER = { 1: 6, 14: 6, 5: 7, 7: 8, 17: 9, 6: 10, 9: 11, 4: 12, 8: 13, 13: 14, 19: 15, 16: 16, 11: 17, 3: 18, 18: 19, 10: 20, 15: 21, 12: 22, 2: 23, 20: 24, 21: 25, 24: 27, 23: 29, 22: 30 };
/** the level a story opens at (the first friend's favour: any) */
export const levelOf = (st) => LADDER[st.id] || 1;

/** kept with what is done: something promised that is still to be brought or found (their first step, or a search) */
export const goId = (id) => id + 'go';
export const begun = (st, done) => st.path.some(([, k]) => done[k]) || !!done[goId(st.path[0][1])];
const count = (st, done, way) => { let n = 0; while (done['q' + st.id + way + (n + 1)]) n++; return n; };
/** given up, and not taken up again */
export const laidDown = (st, done) => !!done['q' + st.id + 'off1'] && count(st, done, 'off') > count(st, done, 'on');
/** the mark that lays a story down now, and those that take it up again */
export const downMark = (st, done) => 'q' + st.id + 'off' + (count(st, done, 'off') + 1);
export function upMarks(st, done) { const out = []; for (let n = count(st, done, 'on') + 1, to = count(st, done, 'off'); n <= to; n++) out.push('q' + st.id + 'on' + n); return out; }
/** the story under way, alone in a list; or every one begun, where none of several has been gone on with yet; or none */
export function underWay(done, now = 0) {
  const l = STORIES.filter((st) => begun(st, done) && !ended(st, done) && !laidDown(st, done)), c = l.length > 1 && l.find((st) => st.id === now); return c ? [c] : l;
}
/** what keeps a story from you now: null (nothing), { lvl } it opens at, or { busy } the story that comes first. on: underWay() */
export function heldBack(st, done, lvl, on) {
  if (on.includes(st) || ended(st, done)) return null;
  if (!st.id) return on.length && lvl >= FOLK_LVL ? { busy: on[0] } : null; // (the first friend: in the first days always)
  if (lvl < levelOf(st) && !begun(st, done)) return { lvl: levelOf(st) };
  return on.length ? { busy: on[0] } : null;
}
/** the next level at which one opens, or 0 */
export const nextOpening = (lvl) => Math.min(...Object.values(LADDER).filter((l) => l > lvl), Infinity) % Infinity || 0;
/** what there is to do now in a story under way, as a quest: { ko, en } */
export const questNow = (st, done) => { const n = nextStep(st, done); return (n && QUESTS[n[1]]) || st.name; };
