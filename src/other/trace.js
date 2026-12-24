// How far a crossing got (어디까지 갔나). A phone that runs out of memory drops the page without a word, and the game is
// back at its title screen. So each step of a crossing is noted on the device as it begins, and wiped when it is done
// or the page is left on purpose: a note still there at the next start says where the page was lost.
const KEY = 'echo-crossing';
/** note: 'home · plunge …'; null: done */
export function trace(note) { try { if (note) localStorage.setItem(KEY, note); else localStorage.removeItem(KEY); } catch { /* not kept */ } }
/** the step at which the last page was lost, or '' ; read once */
export function lostCrossing() { try { const s = localStorage.getItem(KEY) || ''; if (s) localStorage.removeItem(KEY); return s.slice(0, 200); } catch { return ''; } }
if (typeof addEventListener === 'function') addEventListener('pagehide', () => trace(null));
