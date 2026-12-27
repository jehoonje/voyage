// The first words to somebody new, and one useful thing with each level up to Lv.5 (첫 안내와 레벨업 팁): a line that sends
// the eye out into the distance, then at every level something you can do from now on, in place of "a little faster".
// The words are here (Korean: i18n/ko.js); the notice itself is progress.js's, main.js says the first line.
//   ?tip=start | 2 | 3 | 4 | 5   shows that one as the game opens (a level's: at that level) · ?tip=all   the five in a row
export const START_KIND = 'Setting off';
export const START_WORDS = ['What can you see out there?', 'Walk towards whatever catches your eye.'];
/** by level: say, the tip under "Lv.N"; top, the line of the little tips at the top of the screen (tips.js) on the same
 *  thing: it keeps quiet till the level after, and is what is said later if the tip itself went by unread */
export const LEVEL_TIPS = {
  2: { say: 'You can fish by the water now. Too far to walk? Call a kick scooter from Ride.', top: 'Lv.2: fishing and a kick scooter.' },
  3: { say: 'A "?" on the small map means a place you have not found yet. Want to see what is there?', top: 'A "?" on the radar: a place not found yet.' },
  4: { say: 'Not sure where to go? Climb a treehouse in the woods. Its spyglass fills in the map around you.', top: 'From a treehouse you can see other players.' },
  5: { say: 'With just 6 wood you can launch a rowboat. Want to try Make by the water?', top: 'Lv.5: build a rowboat.' },
};
export const LAST_TIP_LVL = 5;
/** a tip as it is shown: what comes after its first sentence on a line of its own */
export const inLines = (s) => s.replace(/([.?]) /, '$1\n');

/** may this line of the little tips come up at this level? (not before its level's own tip, nor right behind it) */
export function mayCome(line, lvl) {
  for (const l in LEVEL_TIPS) if (LEVEL_TIPS[l].top === line) return lvl > +l;
  return true;
}

const KEY = 'echo-first-words';
/** has the first line been said on this device? */
export const startTold = (box = globalThis.localStorage) => { try { return !!box.getItem(KEY); } catch { return false; } };
export const markStart = (box = globalThis.localStorage) => { try { box.setItem(KEY, '1'); } catch { /* said again next time, then */ } };
