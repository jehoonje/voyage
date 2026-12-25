// The soundscape: the sound of the place you are in, laid very softly under everything else.
//
// Each kind of place has its bed (sfx.js 'amb:…'), with a rainy and sometimes a night version:
//   the forest and the jungle   forest      · forest-night      · forest-rainy
//   meadows                     grassfield  · grassfield-night  · grassfield-rainy
//   the beach and the sea       beach       ·                   · beach-rainy
//   desert, mountains, snow     desert-and-mountainpeak         · mountainpeak-and-desert-rainy
//   a river nearby              river       ·                   · river-rainy
//   the swamps                  swamp       · swamp-night       · swamp-rainy
//   a river cutting through a gorge (falls and rapids)       waterfall
//   inside a mine               cave (and nothing from outside)
//   a storm overhead            storm, on top of the rest
// A place with no night version sounds the same by night; rain swaps a bed for its rainy version.
//
// How loud: the ground around you is sampled (here, and in two rings out to ~45 m) and each bed plays as
// much as its kind of place fills that ring: at the edge of a forest you hear it faintly, and it grows to
// its full (still very quiet) level as you walk in. A river or falls fades in with distance (90 / 120 m).
// Everything glides over a second or two, so nothing snaps on.
import { sample, biome } from './world.js';
import { sfx } from './sfx.js';
import { fallsDist, fallsWater, fallsSpeed, riverDist, LIP_V } from './wonders.js';
import { lensOf } from './lens.js';

const ZONE = { forest: 'forest', jungle: 'forest', meadow: 'meadow', beach: 'beach', sea: 'beach', desert: 'high', mountain: 'high', snow: 'high', salt: 'salt', swamp: 'swamp', volcano: 'volcano' };
export const BEDS = {
  forest: { day: 'forest', night: 'forest-night', rain: 'forest-rainy' },
  meadow: { day: 'grassfield', night: 'grassfield-night', rain: 'grassfield-rainny' },
  beach: { day: 'beach', rain: 'beach-rainny' },
  high: { day: 'desert-and-mountainpeak', rain: 'mountainpeak-and-desert-rainny' },
  river: { day: 'river', rain: 'river-rainny' },
  falls: { day: 'waterfall' },
  // the salt flat: hardly a sound but the faintest wind, and the rain as it falls everywhere else
  salt: { day: 'desert-and-mountainpeak', rain: 'grassfield-rainny', quiet: 0.3 },
  // the swamps: frogs and insects by day, a thick frog-and-cricket chorus by night, rain pattering on still water
  swamp: { day: 'swamp', night: 'swamp-night', rain: 'swamp-rainy' },
  // the burning ring: a dry wind and little else; its rumble, and the lava's own sound, are volcanoView.js's
  volcano: { day: 'desert-and-mountainpeak', quiet: 0.7 },
};
const RIVER_M = 90, FALLS_M = 120;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** a river in a gorge: the channel with high ground right beside it (the game's rivers do not drop, so where
 *  they cut between steep walls is where falls and rapids would be heard). About one river stretch in fifteen. */
function steepRiver(x, z, s) {
  if (!s.riv || s.h >= -0.3) return false;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    if (sample(x + Math.cos(a) * 22, z + Math.sin(a) * 22).h > 30) return true;
  }
  return false;
}

/** how much of each kind of place is around (x, z), and how near a river and falls are: { zones: {forest: 0..1, …}, river: 0..1, falls: 0..1 } */
export function surroundings(x, z) {
  const zones = {};
  let total = 0;
  const add = (px, pz, w) => {
    const s = sample(px, pz), b0 = s.h < -0.3 && s.riv && !(s.fire > 0.5) ? 'river' : biome(s);
    const b = s.bloom > 0.5 && (b0 === 'sea' || b0 === 'beach') ? 'meadow' : b0, k = ZONE[b]; // (the blossom hills' still lakes: the meadow's birdsong, no surf)
    total += w;
    if (k) zones[k] = (zones[k] || 0) + w;
  };
  add(x, z, 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    add(x + Math.cos(a) * 18, z + Math.sin(a) * 18, 1);
    add(x + Math.cos(a + 0.39) * 45, z + Math.sin(a + 0.39) * 45, 0.6);
  }
  for (const k in zones) zones[k] /= total;
  // the nearest river (and steep river) in rings out to the falls' reach
  let river = Infinity, falls = Infinity;
  const at = sample(x, z);
  if (at.riv) { river = 0; if (steepRiver(x, z, at)) falls = 0; }
  for (const r of [10, 24, 42, 64, 90, 120]) {
    if (river <= r && falls <= r) break;
    const n = r < 40 ? 10 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = sample(px, pz);
      if (!s.riv) continue;
      if (r < river) river = r;
      if (r < falls && steepRiver(px, pz, s)) falls = r;
    }
  }
  // the great falls (wonders.js): their roar close by (up top it comes from under the lip: muffled till you stand over
  // it), a low rumble heard a long way off, and the river's own rush up on the tableland, as loud as the water by you is
  // quick (the same fallsSpeed that is drawn, and that carries you): hardly there on the wide pool, loud down the
  // rapids and in the last of the way to the lip
  const fd = fallsDist(x, z), wl = fallsWater(x, z), up = wl > 2;
  const great = {
    near: (1 - Math.min(1, fd / 170)) ** 1.6 * (up ? 0.5 + 0.5 * (1 - sstep(4, 34, fd)) : 1),
    far: sstep(50, 190, fd) * (1 - sstep(420, 820, fd)),
    rapids: up ? (sstep(0.45, LIP_V, fallsSpeed(x, z)) * 0.85 + 0.15) * Math.max(1 - sstep(16, 95, riverDist(x, z)), 1 - sstep(20, 75, fd)) : 0,
  };
  // a sky lens (lens.js): the hiss of its drizzle under it, and the deep slow slop of that much water hanging there
  const L = lensOf(x, z), ld = Math.hypot(x - L.x, z - L.z);
  const lens = { drizzle: (1 - sstep(18, 70, ld)) * 0.4, deep: (1 - sstep(60, 300, ld)) * 0.3 };
  return {
    great,
    lens,
    zones,
    river: river === Infinity ? 0 : (1 - Math.min(1, river / RIVER_M)) ** 2,
    falls: falls === Infinity ? 0 : (1 - Math.min(1, falls / FALLS_M)) ** 2,
  };
}

export function createSoundscape() {
  let around = { zones: {}, river: 0, falls: 0, great: { near: 0, far: 0, rapids: 0 } }, t = 1, lx = Infinity, lz = Infinity;
  return {
    get around() { return around; },
    /** call every frame. night 0..1, sky: the weather's output (rain, storm), inside: in a mine */
    update(dt, x, z, { night = 0, sky = null, inside = false, whirl = 0 } = {}) {
      t += dt;
      // look round again every 0.4 s, or at once after a long move (a teleport)
      if (t > 0.4 || Math.hypot(x - lx, z - lz) > 30) { t = 0; lx = x; lz = z; around = surroundings(x, z); }
      if (inside) { sfx.loop('amb:cave', 1); return; }
      const rain = sstep(0.08, 0.5, sky ? sky.rain : 0);
      const play = (bed, k) => {
        if (k < 0.004) return;
        const n = bed.night ? night : 0;
        if (bed.rain) sfx.loop('amb:' + bed.rain, k * rain);
        else sfx.loop('amb:' + bed.day, k * rain);
        sfx.loop('amb:' + bed.day, k * (1 - rain) * (1 - n) * (bed.quiet || 1));
        if (bed.night) sfx.loop('amb:' + bed.night, k * (1 - rain) * n);
      };
      for (const zone in around.zones) play(BEDS[zone], around.zones[zone] ** 1.5); // faint at the edge of a place, full inside it
      play(BEDS.river, around.river);
      play(BEDS.falls, around.falls);
      const g = around.great; // (rain or shine: a waterfall drowns the rain out)
      if (g.near > 0.004) sfx.loop('amb:falls-near', g.near * 1.6);
      if (g.far > 0.004) sfx.loop('amb:falls-far', g.far);
      if (g.rapids > 0.004) sfx.loop('amb:rapids', g.rapids);
      const ln = around.lens;
      if (ln && ln.drizzle > 0.004) sfx.loop('amb:grassfield-rainny', ln.drizzle);
      if (ln && ln.deep > 0.004) sfx.loop('amb:falls-far', Math.max(ln.deep, g.far));
      const storm = sky ? sstep(0.45, 0.95, sky.storm) : 0;
      const roar = Math.max(storm, whirl * 0.55); // (a dust devil close by: the rush of its wind)
      if (roar > 0.004) sfx.loop('amb:storm', roar);
    },
  };
}
