// The maps of ECHO RACER (경주하는 곳들), easiest first: what each is called, how hard it is, and the number its times are kept under
// (the board's table, racer_times.course). Where its course runs is course.js's business, and how it looks its own view's. No DOM, no three.js.
//
// A number once given stays for good, and so does an id: saves, ghosts and the board go by them.
export const HOME = 'other'; // the first there was, on the land of the other side: what every version of the game knows
export const MAPS = [
  { id: 'meadow', no: 2, name: 'MIRROR MEADOW', stars: 1, draft: true },
  { id: 'tide', no: 3, name: 'TIDEFALL', stars: 2, draft: true },
  { id: 'red', no: 4, name: 'REDSTEP', stars: 3, draft: true },
  { id: 'swell', no: 7, name: 'GREEN SWELL', stars: 4, draft: true },
  { id: 'canopy', no: 5, name: 'CANOPY SPLIT', stars: 4, draft: true },
  { id: 'cinder', no: 6, name: 'CINDER PULSE', stars: 5, draft: true },
  { id: 'other', no: 1, name: 'THE OTHER SIDE', stars: 5 },
];
const BY = new Map(MAPS.map((m) => [m.id, m]));
export const isMap = (id) => typeof id === 'string' && BY.has(id);
/** whatever somebody says → a map there is */
export const mapOf = (id) => BY.get(id) || BY.get(HOME);
