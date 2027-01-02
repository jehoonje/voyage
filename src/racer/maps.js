// The maps of ECHO RACER (경주하는 곳들), easiest first: what each is called, how hard it is, and the number its times are kept under
// (the board's table, racer_times.course). Where its course runs is course.js's business, and how it looks its own view's. No DOM, no three.js.
//
// A number once given stays for good, and so does an id: saves, ghosts and the board go by them. A course that is laid out anew is another to all of
// these: it gets a number that was never used (5, 6 and 7 are gone), and as: the name one's own best and ghost on it are kept under.
export const HOME = 'other'; // the first there was, on the land of the other side: what every version of the game knows
export const MAPS = [
  { id: 'meadow', no: 2, name: 'MIRROR MEADOW', stars: 1 },
  { id: 'tide', no: 3, name: 'TIDEFALL', stars: 2 },
  { id: 'red', no: 4, name: 'REDSTEP', stars: 3 },
  { id: 'swell', no: 8, as: 'swellb', name: 'GREEN SWELL', stars: 4 },
  { id: 'canopy', no: 9, as: 'canopyb', name: 'CANOPY SPLIT', stars: 4 },
  { id: 'cinder', no: 10, as: 'cinderb', name: 'CINDER PULSE', stars: 5 },
  { id: 'other', no: 1, name: 'THE OTHER SIDE', stars: 5 },
];
const BY = new Map(MAPS.map((m) => [m.id, m]));
export const isMap = (id) => typeof id === 'string' && BY.has(id);
/** whatever somebody says → a map there is */
export const mapOf = (id) => BY.get(id) || BY.get(HOME);
export const keptAs = (id) => { const m = mapOf(id); return m.as || m.id; };
/** a number off the channel or the board → the map it is, or null */
export const byNo = (no) => MAPS.find((m) => m.no === no) || null;
/** where a tournament's three rounds are run: each harder than the one before it, and not the same three as the last time */
export const CUP = { 8: [1, 2], 4: [3, 4], 2: [5] }; // (stars)
export function cupMaps(was = null, rnd = Math.random) {
  for (let n = 0; ; n++) { const o = {}; for (const k in CUP) { const l = MAPS.filter((m) => CUP[k].includes(m.stars)); o[k] = l[Math.floor(rnd() * l.length) % l.length].id; } if (n > 20 || !was || Object.keys(CUP).filter((k) => was[k] !== o[k]).length > 1) return o; }
}
