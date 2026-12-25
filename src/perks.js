// What each of the twelve terrains gives you the first time you set foot on it.
// Perks are worked out from the terrains you've found, so older saves get them too.
export const PERKS = {
  meadow: { text: 'Wide eyes: you reveal more of the map around you', reveal: 1 },
  forest: { text: 'Woodcraft: a tree can give up to 4 wood', woodMax: 1 },
  jungle: { text: 'Bigger pack: +3 bag slots', slots: 3 },
  beach: { text: 'Beachcomber: +3 bag slots', slots: 3 },
  desert: { text: 'Long strides: run 5% faster', run: 0.05 },
  river: { text: 'Patient angler: fish bite 20% sooner', bite: 0.2 },
  sea: { text: 'Strong swimmer: swim 20% faster', swim: 0.2 },
  mountain: { text: 'Lookout: you reveal more of the map around you', reveal: 1 },
  snow: { text: 'Steady hands: more time to strike when a fish bites', strike: 0.35 },
  salt: { text: 'Clear horizon: you reveal more of the map around you', reveal: 1 },
  swamp: { text: 'Bog walker: +2 bag slots', slots: 2 },
  volcano: { text: 'Ash walker: +2 bag slots', slots: 2 },
};
export const BASE_SLOTS = 6, BASE_REVEAL = 3;

/** totals for a set of found terrains */
export function perksFor(biomes) {
  const o = { slots: BASE_SLOTS, reveal: BASE_REVEAL, woodMax: 3, run: 1, swim: 1, bite: 1, strike: 0 };
  for (const b of biomes) {
    const p = PERKS[b];
    if (!p) continue;
    o.slots += p.slots || 0; o.reveal += p.reveal || 0; o.woodMax += p.woodMax || 0;
    o.run += p.run || 0; o.swim += p.swim || 0; o.bite -= p.bite || 0; o.strike += p.strike || 0;
  }
  return o;
}
