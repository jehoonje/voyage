// The people of the land (외딴집과 길 위의 사람들): who they are, where they live, what they look like. What they say and
// what becomes of them is in stories.js; how they are drawn, met and talked to is folk.js.
//   x, z, face   where they are (a house's own, and where before it its owner stands: at, in the house's frame)
//   does         what they are at when you come by (folk.js DOING)
//   look, x3     the wardrobe's look, and what is theirs alone (character/folkParts.js)
// The first sixteen, four stories; those of the tales are in cast.js.
import { CAST } from './cast.js';

export const PEOPLE = [
  { id: 'mandeok', story: 1, name: { ko: '만덕', en: 'Mandeok' }, x: -489, z: -1338, does: 'chair',
    look: { body: 'm', skin: 0xe0a882, eyes: 'droopy', iris: 0x3a2a1c, freckles: false, hair: 'slick', hairColor: 0xe8e4dc, hat: 'none', hatColor: 0x1c1e20, top: 'workjacket', topColor: 0xa69c86, bottom: 'chinos', bottomColor: 0x2e2f31, shoes: 'boot', shoesColor: 0x1c1e20, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 0.953, wide: 0.95, marks: ['W2'], add: ['coat', 'fedora'], stoop: 0.3, frown: true, hatColor: 0x4a4038 } },
  { id: 'boksun', story: 1, name: { ko: '복순', en: 'Boksun' }, house: { style: 'log', tier: 2, x: -1138, z: -978, face: 2.08 }, at: [2.9, 5.9], does: 'beans',
    look: { body: 'f', skin: 0xd8a07a, eyes: 'narrow', iris: 0x3a2a1c, freckles: false, hair: 'shortperm', hairColor: 0x9a9a9a, hat: 'none', hatColor: 0x1c1e20, top: 'snapfleece', topColor: 0x5a4688, bottom: 'longskirt', bottomColor: 0x4a4a52, shoes: 'rain', shoesColor: 0x1e2c48, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 0.915, wide: 1.12, marks: ['W2'], add: ['apron'], stoop: 0.14, frown: true } },
  { id: 'eden', story: 1, name: { ko: '이든', en: 'Eden' }, x: -985.1, z: -2140.5, does: 'fidget',
    look: { body: 'm', skin: 0xf0c2a2, eyes: 'sparkle', iris: 0x2c2420, freckles: false, hair: 'tousled', hairColor: 0x6a4026, hat: 'ballcap', hatColor: 0xc84a4a, top: 'tee', topColor: 0xb4ac2c, bottom: 'cargoshorts', bottomColor: 0x6b6a4f, shoes: 'dad', shoesColor: 0xffffff, soleColor: 0xe8e4da, acc: { sling: { c: 0x2c4e78 }, socks: { c: 0xffffff } } },
    x3: { scale: 0.866, wide: 0.95, marks: ['PL'] } },
  { id: 'yeonhwa', story: 1, name: { ko: '연화', en: 'Yeonhwa' }, house: { style: 'hanok', tier: 1, x: -1958, z: -1998, face: 1.72 }, at: [2.9, 4.4], does: 'wick',
    look: { body: 'f', skin: 0xf0c2a2, eyes: 'soft', iris: 0x2c2420, freckles: false, hair: 'bun', hairColor: 0x9a9a9a, hat: 'none', hatColor: 0x1c1e20, top: 'knit', topColor: 0x8b9182, bottom: 'cordskirt', bottomColor: 0x6b6a4f, shoes: 'hightop', shoesColor: 0xccb996, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 0.958, wide: 1, marks: ['W1'], add: ['shawl', 'glasses'], glassesLow: true, shawl: 0x8a5a5a } },
  { id: 'taeo', story: 2, name: { ko: '태오', en: 'Taeo' }, x: -503, z: 754, does: 'warmup',
    look: { body: 'm', skin: 0xd8a07a, eyes: 'upturned', iris: 0x2c2420, freckles: false, hair: 'crop', hairColor: 0x1a1614, hat: 'visor', hatColor: 0xc8f040, top: 'tee', topColor: 0xd06a2a, bottom: 'shorts', bottomColor: 0x1c1e20, shoes: 'trail', shoesColor: 0xc8f040, soleColor: 0xe8e4da, acc: { longsocks: { c: 0xffffff } } },
    x3: { scale: 1.023, wide: 1, marks: ['SB'] } },
  { id: 'miru', story: 2, name: { ko: '미루', en: 'Miru' }, house: { style: 'log', tier: 1, x: -851, z: 1381, face: 2.63 }, at: [2.9, 5.9], does: 'yawn',
    look: { body: 'f', skin: 0xc68a62, eyes: 'sleepy', iris: 0x2c2420, freckles: false, hair: 'ponytail', hairColor: 0x2a1e16, hat: 'none', hatColor: 0x1c1e20, top: 'zipsweat', topColor: 0x4a8a7a, bottom: 'shorts', bottomColor: 0x1c1e20, shoes: 'trail', shoesColor: 0xffffff, soleColor: 0xe8e4da, acc: { leggings: { c: 0x1c1e20 } } },
    x3: { scale: 1.024, wide: 0.95, add: ['apron'], apron: 0x8a5a34 } },
  { id: 'bonggu', story: 2, name: { ko: '봉구', en: 'Bonggu' }, x: -1586, z: 407, does: 'announce',
    look: { body: 'm', skin: 0xe0a882, eyes: 'smile', iris: 0x3a2a1c, freckles: false, hair: 'sidepart', hairColor: 0x3a2818, hat: 'camp', hatColor: 0xc84a4a, top: 'windbreaker', topColor: 0x2c4e78, bottom: 'wide', bottomColor: 0x2e2f31, shoes: 'dad', shoesColor: 0x8a8e96, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 1.0, wide: 1.12, marks: ['W1'], add: ['tash'] } },
  { id: 'sundeok', story: 2, name: { ko: '순덕', en: 'Sundeok' }, house: { style: 'hanok', tier: 2, x: -2515, z: -203, face: 0.99 }, at: [2.9, 4.4], does: 'bounce',
    look: { body: 'f', skin: 0xc68a62, eyes: 'smile', iris: 0x3a2a1c, freckles: false, hair: 'curlymop', hairColor: 0xe8e4dc, hat: 'bandana', hatColor: 0xd03c78, top: 'rugby', topColor: 0xc84a4a, bottom: 'balloon', bottomColor: 0x1e2c48, shoes: 'trail', shoesColor: 0xc84a4a, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 0.933, wide: 1.12, marks: ['W2', 'SB'] } },
  { id: 'garam', story: 3, name: { ko: '가람', en: 'Garam' }, x: 719, z: 1194, does: 'map',
    look: { body: 'm', skin: 0xe0a882, eyes: 'narrow', iris: 0x2c2420, freckles: false, hair: 'wavy', hairColor: 0x3a2818, hat: 'none', hatColor: 0x1c1e20, top: 'armband', topColor: 0xc4622c, bottom: 'cargo', bottomColor: 0xa69c86, shoes: 'boot', shoesColor: 0x5f5a36, soleColor: 0xe8e4da, acc: { bigpack: { c: 0x6b6a4f }, rope: { c: 0xd06a2a } } },
    x3: { scale: 1.035, wide: 0.95, marks: ['DE', 'SU'] } },
  { id: 'seori', story: 3, name: { ko: '서리', en: 'Seori' }, house: { style: 'log', tier: 3, x: 1553, z: 73, face: -0.64 }, at: [2.9, 5.9], does: 'measure',
    look: { body: 'f', skin: 0xf4cfb2, eyes: 'almond', iris: 0x2c2420, freckles: false, hair: 'straightbob', hairColor: 0x1a1614, hat: 'none', hatColor: 0x1c1e20, top: 'softshell', topColor: 0x1e2c48, bottom: 'chinos', bottomColor: 0xb4b4ba, shoes: 'boot', shoesColor: 0x2e2f31, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 1.012, wide: 0.95, marks: ['W1'], add: ['glasses'], square: true } },
  { id: 'maru', story: 3, name: { ko: '마루', en: 'Maru' }, x: 1811, z: 1121, does: 'bow',
    look: { body: 'm', skin: 0xc68a62, eyes: 'sparkle', iris: 0x2c2420, freckles: false, hair: 'shaggy', hairColor: 0x2a1e16, hat: 'none', hatColor: 0x1c1e20, top: 'stripeknit', topColor: 0xc9a032, bottom: 'cargoshorts', bottomColor: 0x5f5a36, shoes: 'hightop', shoesColor: 0xc84a4a, soleColor: 0xe8e4da, acc: { fingerless: { c: 0x2e2f31 } } },
    x3: { scale: 0.837, wide: 0.95, marks: ['MD'] } },
  { id: 'dodam', story: 3, name: { ko: '도담', en: 'Dodam' }, house: { style: 'stilt', tier: 1, x: 2220, z: 1621, face: -2.42 }, x: 2206.9, z: 1606.9, does: 'breath',
    look: { body: 'f', skin: 0xb07a56, eyes: 'soft', iris: 0x2c2420, freckles: false, hair: 'ponytail', hairColor: 0x1a1614, hat: 'none', hatColor: 0x1c1e20, top: 'tee', topColor: 0x2aa8c8, bottom: 'shorts', bottomColor: 0x1e2c48, shoes: 'hightop', shoesColor: 0x1c1e20, soleColor: 0xe8e4da, acc: { goggles: { c: 0x2aa8c8 } } },
    x3: { scale: 0.988, wide: 1, marks: ['SB', 'W1', 'MK'], barefoot: true } },
  { id: 'noah', story: 4, name: { ko: '노아', en: 'Noah' }, x: 659, z: -521, does: 'fire',
    look: { body: 'm', skin: 0xf0c2a2, eyes: 'sleepy', iris: 0x2c2420, freckles: false, hair: 'tousled', hairColor: 0x3a2818, hat: 'rollbeanie', hatColor: 0x2e2f31, top: 'sherpa', topColor: 0xccb996, bottom: 'wide', bottomColor: 0x4a4a52, shoes: 'boot', shoesColor: 0xa69c86, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 1.012, wide: 0.95, marks: ['DE', 'ST'], stoop: 0.14 } },
  { id: 'jangsu', story: 4, name: { ko: '장수', en: 'Jangsu' }, house: { style: 'log', tier: 2, x: 1925, z: -613, face: -1.5 }, at: [2.9, 5.9], does: 'chop',
    look: { body: 'm', skin: 0xc68a62, eyes: 'narrow', iris: 0x3a2a1c, freckles: false, hair: 'crop', hairColor: 0x9a9a9a, hat: 'none', hatColor: 0x1c1e20, top: 'workjacket', topColor: 0xc4622c, bottom: 'jeans', bottomColor: 0x2c4e78, shoes: 'boot', shoesColor: 0x1c1e20, soleColor: 0xe8e4da, acc: { gloves: { c: 0x9a7440 } } },
    x3: { scale: 1.081, wide: 1.13, marks: ['W1'], add: ['beard', 'dungarees'] } },
  { id: 'haeyul', story: 4, name: { ko: '해율', en: 'Haeyul' }, x: 1215, z: -1650, does: 'lookout',
    look: { body: 'm', skin: 0xd8a07a, eyes: 'droopy', iris: 0x2c2420, freckles: false, hair: 'longshag', hairColor: 0x2a1e16, hat: 'none', hatColor: 0x1c1e20, top: 'wind', topColor: 0x4a8a7a, bottom: 'cargo', bottomColor: 0x2e2f31, shoes: 'boot', shoesColor: 0x6b6a4f, soleColor: 0xe8e4da, acc: { rope: { c: 0xe8e4da } } },
    x3: { scale: 1.047, wide: 0.95, marks: ['SB', 'SU'] } },
  { id: 'geumja', story: 4, name: { ko: '금자', en: 'Geumja' }, house: { style: 'hanok', tier: 1, x: 518, z: -2036, face: 1.09 }, at: [2.9, 4.4], does: 'sew',
    look: { body: 'f', skin: 0xe0a882, eyes: 'narrow', iris: 0x2c2420, freckles: false, hair: 'slick', hairColor: 0xe8e4dc, hat: 'none', hatColor: 0x1c1e20, top: 'sherpa', topColor: 0x6c5a82, bottom: 'quiltskirt', bottomColor: 0x5a4688, shoes: 'rain', shoesColor: 0x2e2f31, soleColor: 0xe8e4da, acc: {} },
    x3: { scale: 0.909, wide: 1.12, marks: ['W2'], add: ['glasses', 'lowbun'], stoop: 0.14, frown: true, glassesLow: true } },
  ...CAST,
];
export const byId = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));

/** where someone stands (the owner of a house: before it, beside the door) */
export function homeOf(p) {
  if (p.x !== undefined) return { x: p.x, z: p.z, face: p.face ?? (p.house ? p.house.face : 0) };
  const h = p.house, [lx, lz] = p.at, c = Math.cos(h.face), s = Math.sin(h.face);
  return { x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c, face: h.face };
}
