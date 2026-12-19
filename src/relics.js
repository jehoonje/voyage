// Relics: what the ruins' altars hold. Each ruin keeps one (the same one for everyone: a hash of its place), more
// often a common thing than a rare one; open its altar for the first time and it is yours. They are not bag items
// (they take no slot, and the apps before this one never see them): progress keeps them in a list of their own,
// and the museum (museum.js) shows the first of each given to it, with the giver's name.
//
// The models are tools/museum.blend.py's relics.glb, one node each (relic_<id>), at their real size.
import { hash2 } from './noise.js';

/** id → { name, rarity, model (the node), h (m: how tall it stands in its case), blurb } */
export const RELICS = {
  amphora: { name: 'Clay amphora', rarity: 'Common', model: 'relic_amphora', h: 0.45, blurb: 'Painted bands and a meander round its belly' },
  coins: { name: 'Gold coins', rarity: 'Common', model: 'relic_coins', h: 0.07, blurb: 'Worn smooth by many hands' },
  tablet: { name: 'Rune tablet', rarity: 'Common', model: 'relic_tablet', h: 0.38, blurb: 'Rows of marks no one reads now' },
  flute: { name: 'Bone flute', rarity: 'Common', model: 'relic_flute', h: 0.06, blurb: 'Five finger holes, one note still in it' },
  mirror: { name: 'Bronze mirror', rarity: 'Uncommon', model: 'relic_mirror', h: 0.28, blurb: 'Its face once polished bright' },
  dagger: { name: 'Bronze dagger', rarity: 'Uncommon', model: 'relic_dagger', h: 0.05, blurb: 'A leaf blade with a gold guard' },
  jade: { name: 'Jade disc', rarity: 'Uncommon', model: 'relic_jade', h: 0.21, blurb: 'A ring of green stone, cold to hold' },
  idol: { name: 'Stone idol', rarity: 'Uncommon', model: 'relic_idol', h: 0.27, blurb: 'A small seated figure, eyes cut deep' },
  chalice: { name: 'Silver chalice', rarity: 'Rare', model: 'relic_chalice', h: 0.21, blurb: 'Set round with rubies and sapphires' },
  astrolabe: { name: 'Brass astrolabe', rarity: 'Rare', model: 'relic_astrolabe', h: 0.3, blurb: 'For reading the stars at sea' },
  mask: { name: 'Golden mask', rarity: 'Rare', model: 'relic_mask', h: 0.27, blurb: 'A calm face beaten in gold' },
  crown: { name: 'Sun crown', rarity: 'Rare', model: 'relic_crown', h: 0.13, blurb: 'Rays of gold round a jewelled band' },
};
export const RELIC_IDS = Object.keys(RELICS);
const WEIGHT = { Common: 5, Uncommon: 3, Rare: 1 };

/** the relic a ruin holds (its key: its grid cell, ruins.js), the same for everyone */
export function relicFor(key) {
  const [a, b] = String(key).split(',').map((v) => parseInt(v, 10) || 0);
  const total = RELIC_IDS.reduce((s, id) => s + WEIGHT[RELICS[id].rarity], 0);
  let r = hash2(a * 7 + 311, b * 13 - 97) * total;
  for (const id of RELIC_IDS) { r -= WEIGHT[RELICS[id].rarity]; if (r < 0) return id; }
  return RELIC_IDS[0];
}

/** a kept list from a save, cleaned (unknown ids dropped, counts whole and small) */
export function sanitizeRelics(v) {
  const out = {};
  if (v && typeof v === 'object') for (const id of RELIC_IDS) { const n = Math.floor(Number(v[id]) || 0); if (n > 0) out[id] = Math.min(n, 99); }
  return out;
}
