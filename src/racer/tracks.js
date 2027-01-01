// The music of ECHO RACER that is played from files (assets/music/racer/): one piece from the hangar to the grid, and for every race
// another one out of the rest, in an order of chance, none of them again before all have been on.
export const LOUNGE = 'racer/lounge';
export const TRACKS = ['breakbeat', 'chill-breakbeat', 'day-drive', 'night-drive', 'fast-breakbeat', 'fast-breakbeat-2', 'futuristic', 'organic'].map((n) => 'racer/' + n);
/** → next(): the name of the piece for the next race */
export function createShuffle(all = TRACKS, rnd = Math.random) {
  let bag = [], last = null;
  return () => {
    if (!bag.length) { bag = [...all]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag.length > 1 && bag.at(-1) === last) bag.unshift(bag.pop()); }
    return (last = bag.pop());
  };
}
