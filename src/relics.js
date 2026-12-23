// Relics: what the ruins' altars hold: small, odd, endearing things the ancients left behind. Each ruin keeps one (the same one for everyone: a hash of its place), more
// often a common thing than a rare one; open its altar for the first time and it is yours. They are not bag items
// (they take no slot, and the apps before this one never see them): progress keeps them in a list of their own,
// and the museum (museum.js) shows the first of each given to it, with the giver's name.
//
// The models are tools/museum.blend.py's relics.glb, one node each (relic_<id>), at their real size.
import { hash2 } from './noise.js';
import { TREASURES, TREASURE_IDS } from './treasureList.js';

/** id → { name, rarity, model (the node), h (m: how tall it stands in its case), blurb } */
export const RELICS = {
  mug: { name: 'Chipped mug', rarity: 'Common', model: 'relic_mug', h: 0.1, blurb: 'Someone scratched their name on it' },
  sock: { name: 'One woolly sock', rarity: 'Common', model: 'relic_sock', h: 0.19, blurb: 'Thousands of years on, still warm' },
  spork: { name: 'Spork', rarity: 'Common', model: 'relic_spork', h: 0.03, blurb: 'The ancients couldn\'t decide either' },
  smile: { name: 'Smiling pebble', rarity: 'Common', model: 'relic_smile', h: 0.07, blurb: 'Who carved the smile, and why, nobody knows' },
  dice: { name: 'Die of sixes', rarity: 'Uncommon', model: 'relic_dice', h: 0.05, blurb: 'A six on every face' },
  paw: { name: 'Puppy paw prints', rarity: 'Uncommon', model: 'relic_paw', h: 0.035, blurb: 'Something ran happily across the wet clay' },
  penguin: { name: 'Clay penguin', rarity: 'Uncommon', model: 'relic_penguin', h: 0.13, blurb: 'Drifted up from the southern seas' },
  snail: { name: 'Gilded snail shell', rarity: 'Uncommon', model: 'relic_snail', h: 0.08, blurb: 'A king\'s pet snail, they say' },
  duck: { name: 'Ancient rubber duck', rarity: 'Rare', model: 'relic_duck', h: 0.1, blurb: 'Why it was in a ruin, nobody knows' },
  cat: { name: 'Loaf cat', rarity: 'Rare', model: 'relic_cat', h: 0.12, blurb: 'A stone cat, paws tucked in like a loaf of bread' },
  acorn: { name: 'Acorn crown', rarity: 'Rare', model: 'relic_acorn', h: 0.07, blurb: 'The crown of the squirrel kingdom' },
  carrot: { name: 'Snowman\'s carrot nose', rarity: 'Rare', model: 'relic_carrot', h: 0.06, blurb: 'Kept on a velvet cushion, long after the snow' },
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

/** what the museum shows as a gift: a relic, or one of the hidden treasures (treasureList.js: they are carried and given the same way) */
export const GIFTS = { ...RELICS, ...TREASURES };
export const GIFT_IDS = [...RELIC_IDS, ...TREASURE_IDS];

/** a kept list from a save, cleaned (unknown ids dropped, counts whole and small) */
export function sanitizeRelics(v) {
  const out = {};
  if (v && typeof v === 'object') for (const id of GIFT_IDS) { const n = Math.floor(Number(v[id]) || 0); if (n > 0) out[id] = Math.min(n, 99); }
  return out;
}
