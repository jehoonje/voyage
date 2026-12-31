// Things that belong to one kind of ground: a bottle on the sand, berries in the woods, a warm spring
// on the mountain. Each one is placed by a hash on a 26 m grid, so a landmark is in the same place on
// every visit and for every player. Walk up, press E (or the action button), and you get a moment's work
// — a crouch and a reach — then a little XP, a short buff, or something for the bag.
//
// Only the cells around the player are built, each kind shares one merged geometry and one material,
// and props are plain meshes (a handful of triangles) that three can frustum-cull, so a dozen of them
// in view cost next to nothing.
import * as THREE from 'three';
import { t as tt } from './i18n.js';
import { hash2 } from './noise.js';
import { models } from './glb.js';
import { sample, biome, winterAt, oasesAround } from './world.js';
import { archClear } from './arches.js';
import { bridgeClear } from './bridgeSites.js';
import { sfx } from './sfx.js';

/** the props you pick by hand (they get a pluck sound) */
const PLUCK = new Set(['wildflowers', 'clover', 'berrybush', 'glowshroom', 'shells', 'cactusfruit']);

const CELL = 26, SCAN = 4, SINK = 0.06;
// When a picked thing comes back runs on this device's clock: the props are yours alone, like the bots.
const deviceNow = () => Date.now();
const FACE_COS = 0.3; // the prop has to be roughly in front of you (or almost under your feet)

const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* ---------------------------------- geometry ---------------------------------- */

const TMP = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() };

/** one primitive, coloured, in the object's own space */
function piece(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  TMP.e.set(rot[0], rot[1], rot[2]);
  TMP.m.compose(TMP.v.set(pos[0], pos[1], pos[2]), TMP.q.setFromEuler(TMP.e), TMP.s.set(scale[0], scale[1], scale[2]));
  g.applyMatrix4(TMP.m);
  if (!g.attributes.normal) g.computeVertexNormals();
  TMP.c.set(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = TMP.c.r; a[i * 3 + 1] = TMP.c.g; a[i * 3 + 2] = TMP.c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** pieces → one geometry (position, normal, colour), so a whole prop is one draw */
function merge(pieces) {
  let n = 0;
  for (const g of pieces) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of pieces) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const waterMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82 });

/* ---------------------------------- kinds ---------------------------------- */

const rock = (r, c, pos, rot, sc) => piece(new THREE.DodecahedronGeometry(r, 0), c, pos, rot, sc);

/* what a bottle's note tells you: first the game's own tips, each once, in this order; after them all,
   tips and the old notes turn up at random */
export const BOTTLE_TIPS = [
  'From Lv.8 you can paraglide: stand at a cliff edge facing the drop, or jump from high ground, and press Paraglide.',
  'Iron, copper and coal come from the seams inside mines: walk in, stand at a seam and tap Mine.',
  'Crystal glints in mine seams too, and lies in a ruin\'s altar: light its runes in the order the marks show.',
  'Make a Sturdy Pickaxe (2 iron, 3 wood): seams break in two swings and give an extra ore.',
  'Cook a fish at a lit campfire and eat it: you walk faster for a while, and rarer fish make bites come sooner.',
  'Glow caps in shady woods and old jungle carvings let you see more of the map for two minutes.',
  'A soak in a mountain hot spring makes you 20% faster for three minutes.',
  'Every new kind of land you set foot on gives a lasting perk: more bag slots, longer strides, quicker bites.',
  'Settings (the gear, top right): choose whether the camera follows you and whether turning it turns your walk.',
  'Settings also turn off the centre notices and the sound effects.',
  'Tap the small map (top left) for the whole map: mines, ruins and lookouts you have found are on it.',
  'Climb a treehouse lookout in the forest and look through its spyglass: a wide stretch of map is charted at once.',
  'Rides: a kick scooter from Lv.2, a trail buggy from someone at the plaza, a hovercraft from Lv.6 (the Rides button).',
  'By the water you can lash a raft from wood; a rowboat from Lv.5 and a motorboat from Lv.7.',
  'Pitch a tent from the Make menu and you can travel back to it from anywhere (the Travel button).',
];
const TIP_KEY = 'echo-bottle-tip';
/** the next tip not read yet on this device, or null once they all have been */
function nextTip() {
  let n = 0;
  try { n = Number(localStorage.getItem(TIP_KEY)) || 0; } catch { /* from the start */ }
  if (n >= BOTTLE_TIPS.length) return null;
  try { localStorage.setItem(TIP_KEY, String(n + 1)); } catch { /* not kept */ }
  return BOTTLE_TIPS[n];
}

/**
 * Every prop: where it grows (biomes), what the button says, how long the hands are busy, how soon it
 * comes back, and what it gives. use() gets { progress, fx, onPickup, p }.
 */
export const KINDS = {
  shells: {
    biomes: ['beach'], label: 'Gather shells', dur: 1.4, respawn: 240e3, weight: 1.3,
    build: () => [
      piece(new THREE.SphereGeometry(0.15, 6, 3, 0, 6.283, 0, 1.35), 0xf4e7cd, [0, 0.03, 0], [0, 0, 0], [1, 0.5, 1]),
      piece(new THREE.SphereGeometry(0.11, 5, 3, 0, 6.283, 0, 1.35), 0xe7c9b4, [0.3, 0.02, 0.16], [0, 0.8, 0], [1, 0.45, 1]),
      piece(new THREE.SphereGeometry(0.09, 5, 3, 0, 6.283, 0, 1.35), 0xf7f0dd, [-0.22, 0.02, 0.28], [0, 2.1, 0], [1, 0.5, 1]),
      piece(new THREE.SphereGeometry(0.07, 5, 3, 0, 6.283, 0, 1.35), 0xe9d3b8, [0.12, 0.02, -0.3], [0, 3.4, 0], [1, 0.5, 1]),
      rock(0.07, 0x9d968c, [-0.34, 0.02, -0.14], [0.4, 0, 0.3], [1, 0.6, 1]),
      piece(new THREE.CircleGeometry(0.62, 9).rotateX(-Math.PI / 2), 0xcdb387, [0, 0.005, 0], [0, 0, 0], [1, 1, 0.8]),
    ],
    use({ progress, fx, onPickup, p }) {
      if (progress.addItem('shell', 1)) onPickup('Shell +1');
      progress.gain(4);
      fx.sparkle(p.x, p.y + 0.35, p.z, 4, 0xfff2d2);
      progress.toast('Beachcombing', tt('A shell for the bag'), tt('Pale, smooth and cool'));
    },
  },

  driftbottle: {
    biomes: ['beach'], label: 'Read the note', dur: 1.8, respawn: 600e3, weight: 0.9,
    build: () => [
      piece(new THREE.CircleGeometry(0.5, 8).rotateX(-Math.PI / 2), 0xc9b083, [0, 0.005, 0], [0, 0, 0], [1, 1, 0.85]),
      piece(new THREE.CylinderGeometry(0.095, 0.1, 0.34, 7), 0x6f9c86, [0, 0.19, 0], [0, 0, 0]),
      piece(new THREE.CylinderGeometry(0.05, 0.095, 0.11, 7), 0x7fae95, [0, 0.41, 0], [0, 0, 0]),
      piece(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 7), 0x86b69c, [0, 0.5, 0], [0, 0, 0]),
      piece(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 6), 0xa97d4e, [0, 0.57, 0], [0, 0, 0]),
      piece(new THREE.CylinderGeometry(0.055, 0.055, 0.2, 6), 0xe6dcc4, [0, 0.2, 0], [0.12, 0.3, 0.05]),
    ],
    use({ progress, fx, p, onLetter }) {
      progress.gain(6);
      fx.sparkle(p.x, p.y + 0.6, p.z, 5, 0xbfe8d2);
      // the note inside is a lucky letter: today's fortune, drawn at random (fortunes.js)
      if (onLetter) { onLetter({ from: '' }); return; }
      const tip = nextTip() || pick(BOTTLE_TIPS); // (no letter to show it on: a tip, as a notice)
      progress.toast('A note in the bottle', tt('Explorer\'s tip'), tt(tip) + ' · +6 XP');
    },
  },

  wildflowers: {
    biomes: ['meadow'], label: 'Pick flowers', dur: 1.5, respawn: 300e3, weight: 1.4,
    build: () => {
      const out = [piece(new THREE.CircleGeometry(0.45, 8).rotateX(-Math.PI / 2), 0x4e6f36, [0, 0.01, 0], [0, 0, 0], [1, 1, 1])];
      const heads = [0xf3e6ef, 0xf2cf5e, 0xd9a4c9, 0xf6f2e2, 0xe7b45c];
      const at = [[0, 0], [0.42, 0.3], [-0.36, 0.34], [0.3, -0.36], [-0.4, -0.24], [0.05, 0.46], [-0.12, -0.42]];
      at.forEach(([x, z], i) => {
        const h = 0.24 + (i % 3) * 0.06;
        out.push(piece(new THREE.CylinderGeometry(0.012, 0.016, h, 4), 0x4a6b32, [x, h / 2, z], [0, 0, (i % 2 ? 0.16 : -0.12)]));
        out.push(piece(new THREE.IcosahedronGeometry(0.062, 0), heads[i % heads.length], [x + (i % 2 ? 0.02 : -0.02), h, z], [i, i * 2, 0], [1, 0.55, 1]));
      });
      out.push(piece(new THREE.ConeGeometry(0.05, 0.34, 4), 0x5c7d3c, [0.5, 0.17, -0.1], [0, 0.4, 0.2]));
      out.push(piece(new THREE.ConeGeometry(0.05, 0.3, 4), 0x567437, [-0.5, 0.15, 0.06], [0, 1.1, -0.24]));
      return out;
    },
    use({ progress, fx, onPickup, p }) {
      if (progress.addItem('flowers', 1)) onPickup('Wildflowers +1');
      progress.gain(3);
      fx.sparkle(p.x, p.y + 0.4, p.z, 4, 0xffe4f2);
      progress.toast('Picked', tt('A bunch of wildflowers'), tt('Tucked into the bag'));
    },
  },

  clover: {
    biomes: ['meadow'], label: 'Pick the clover', dur: 1.6, respawn: 900e3, weight: 0.3,
    build: () => {
      const out = [piece(new THREE.CircleGeometry(0.4, 8).rotateX(-Math.PI / 2), 0x50743a, [0, 0.01, 0], [0, 0, 0])];
      for (let i = 0; i < 5; i++) {
        const a = i * 1.35, r = 0.06 + (i % 3) * 0.13;
        out.push(piece(new THREE.IcosahedronGeometry(0.09, 0), 0x4e7d33, [Math.cos(a) * r, 0.06, Math.sin(a) * r], [0, a, 0], [1, 0.3, 1]));
      }
      out.push(piece(new THREE.CylinderGeometry(0.012, 0.014, 0.26, 4), 0x4a7031, [0, 0.13, 0]));
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.3;
        out.push(piece(new THREE.IcosahedronGeometry(0.075, 0), 0xa9e070, [Math.cos(a) * 0.075, 0.26, Math.sin(a) * 0.075], [0, a, 0.1], [1, 0.28, 1.15]));
      }
      return out;
    },
    use({ progress, fx, p }) {
      progress.addBuff('bite', 0.3, 150);
      progress.gain(12);
      fx.sparkle(p.x, p.y + 0.4, p.z, 8, 0xd8ffa0);
      progress.toast('Lucky find', tt('A four-leaf clover'), tt('Bites come sooner for 2 min · +12 XP'));
    },
  },

  berrybush: {
    biomes: ['forest'], label: 'Pick berries', dur: 1.6, respawn: 360e3, weight: 1.3,
    build: () => {
      const out = [piece(new THREE.CylinderGeometry(0.06, 0.09, 0.3, 5), 0x5b4326, [0, 0.15, 0])];
      [[0, 0.62, 0, 0.34], [0.26, 0.5, 0.1, 0.26], [-0.22, 0.46, -0.12, 0.24], [0.02, 0.36, 0.3, 0.22]].forEach(([x, y, z, r], i) => {
        out.push(piece(new THREE.IcosahedronGeometry(r, 0), i % 2 ? 0x2f5b34 : 0x376a3c, [x, y, z], [i, i * 2, 0], [1, 0.9, 1]));
      });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.3, r = 0.34 + (i % 3) * 0.06;
        out.push(piece(new THREE.IcosahedronGeometry(0.05, 0), 0x9c2b3d, [Math.cos(a) * r, 0.44 + (i % 4) * 0.12, Math.sin(a) * r], [i, i, 0]));
      }
      return out;
    },
    use({ progress, fx, onPickup, p }) {
      if (progress.addItem('berry', 2)) onPickup('Berries +2');
      progress.gain(3);
      fx.sparkle(p.x, p.y + 0.6, p.z, 4, 0xf5b0bb);
      progress.toast('Foraged', tt('A handful of berries'), tt('Sweet, a little tart'));
    },
  },

  glowshroom: {
    biomes: ['forest', 'jungle'], label: 'Gather glow caps', dur: 1.7, respawn: 420e3, weight: 0.75,
    build: () => {
      const solid = [], glow = [];
      const spots = [[0, 0, 0.2], [0.26, 0.18, 0.14], [-0.22, -0.12, 0.16], [0.1, 0.3, 0.11], [-0.3, 0.22, 0.1]];
      spots.forEach(([x, z, h], i) => {
        solid.push(piece(new THREE.CylinderGeometry(0.03, 0.04, h, 5), 0xd6e3d0, [x, h / 2, z]));
        solid.push(piece(new THREE.SphereGeometry(0.11, 7, 4, 0, 6.283, 0, 1.15), 0x2f9e94, [x, h, z], [0, i, 0], [1, 0.62, 1]));
        glow.push(piece(new THREE.SphereGeometry(0.115, 7, 4, 0, 6.283, 0, 1.1), i ? 0x4fe0c8 : 0x7bffe0, [x, h + 0.01, z], [0, i, 0], [1, 0.5, 1]));
      });
      solid.push(piece(new THREE.CircleGeometry(0.45, 7).rotateX(-Math.PI / 2), 0x33452c, [0, 0.01, 0], [0, 0, 0]));
      return { solid, glow };
    },
    use({ progress, fx, onPickup, p }) {
      if (progress.addItem('mushroom', 1)) onPickup('Glow cap +1');
      progress.addBuff('sight', 1, 120);
      progress.gain(5);
      fx.sparkle(p.x, p.y + 0.5, p.z, 8, 0x8bffe4);
      progress.toast('Gathered', tt('A glow cap'), tt('You see more of the map for 2 min'));
    },
  },

  ancientstone: {
    biomes: ['jungle'], label: 'Study the carving', dur: 2.2, respawn: 1200e3, weight: 0.55,
    build: () => {
      const solid = [
        rock(0.3, 0x6f6a61, [0.3, 0.1, 0.16], [0.4, 1, 0.2], [1, 0.5, 1]),
        rock(0.24, 0x716b62, [-0.28, 0.08, -0.22], [1.1, 2, 0.4], [1, 0.5, 1]),
        piece(new THREE.CylinderGeometry(0.36, 0.52, 2.05, 5), 0x847d72, [0, 1.0, 0], [0.04, 0.6, 0.05], [1, 1, 0.72]),
        piece(new THREE.IcosahedronGeometry(0.2, 0), 0x4a6b34, [-0.26, 0.5, 0.3], [0.6, 1, 0.3], [1, 0.4, 1]),
      ];
      const glow = [];
      for (let i = 0; i < 3; i++) glow.push(piece(new THREE.BoxGeometry(0.26, 0.035, 0.03), 0xe8b15a, [0.06, 1.15 + i * 0.26, 0.33], [0, 0.6, 0]));
      return { solid, glow };
    },
    use({ progress, fx, p }) {
      progress.gain(15);
      progress.addBuff('sight', 1, 150);
      fx.sparkle(p.x + Math.sin(p.face) * 0.4, p.y + 1.3, p.z + Math.cos(p.face) * 0.4, 10, 0xffcf7a);
      progress.toast('An old carving', tt('A row of worn marks'), tt('Follow the water east · you see more of the map for 2 min'));
    },
  },

  // the spring you drink from: now the shore of one of the desert's oases (oasis.js), the water itself the oasis's own
  // (oasisView.js); here only a few flat stones and reeds where one kneels at the edge. Placed by the oasis, not
  // rolled with the other props (site: true)
  oasis: {
    biomes: ['desert'], label: 'Drink', dur: 2.0, respawn: 300e3, weight: 0, site: true,
    build: () => {
      const solid = [];
      for (let i = 0; i < 4; i++) solid.push(rock(0.22 + (i % 2) * 0.08, i % 2 ? 0x8a8378 : 0x968e82, [-0.5 + i * 0.36, 0.06, -0.35 + (i % 2) * 0.2], [i, i * 2, 0], [1.3, 0.45, 1]));
      for (const [x, z, h] of [[-0.9, -0.2, 0.9], [-1.05, 0.1, 0.75], [0.95, -0.15, 0.8], [1.1, 0.15, 0.65]]) {
        solid.push(piece(new THREE.CylinderGeometry(0.015, 0.025, h, 4), 0x5a7a34, [x, h / 2, z], [0, 0, x * 0.1]));
      }
      return { solid };
    },
    use({ progress, fx, p }) {
      progress.addBuff('speed', 0.15, 150);
      progress.gain(5);
      fx.splash(p.x, p.y + 0.5, p.z, 8);
      progress.toast('Fresh water', tt('A long drink'), tt('Faster on your feet for 2 min'));
    },
  },

  cactusfruit: {
    biomes: ['desert'], label: 'Pick fruit', dur: 1.5, respawn: 300e3, weight: 1.2,
    build: () => [
      piece(new THREE.CylinderGeometry(0.26, 0.3, 0.72, 8), 0x4f8a4a, [0, 0.36, 0]),
      piece(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 6), 0x548f4c, [0.3, 0.46, 0], [0, 0, -1.1]),
      piece(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 6), 0x548f4c, [-0.2, 0.62, 0.12], [0.5, 0, 1.2]),
      piece(new THREE.IcosahedronGeometry(0.09, 0), 0xd2455a, [0.06, 0.78, 0.04], [0, 0, 0], [1, 1.15, 1]),
      piece(new THREE.IcosahedronGeometry(0.075, 0), 0xc63a52, [-0.24, 0.8, 0.16], [0, 1, 0], [1, 1.15, 1]),
      piece(new THREE.IcosahedronGeometry(0.07, 0), 0xd2455a, [0.3, 0.66, -0.02], [0, 2, 0], [1, 1.15, 1]),
      piece(new THREE.ConeGeometry(0.07, 0.07, 5), 0xe9a24a, [0.06, 0.86, 0.04]),
      rock(0.16, 0x9c8f76, [-0.3, 0.06, -0.24], [0.4, 0.8, 0], [1, 0.5, 1]),
    ],
    use({ progress, fx, onPickup, p }) {
      if (progress.addItem('fruit', 1)) onPickup('Cactus fruit +1');
      progress.gain(4);
      fx.sparkle(p.x, p.y + 0.8, p.z, 4, 0xffb9a0);
      progress.toast('Picked', tt('A cactus fruit'), tt('Warm from the sun, worth the spines'));
    },
  },

  cairn: {
    biomes: ['mountain', 'snow'], label: 'Add a stone', dur: 1.9, respawn: Infinity, weight: 1.0,
    build: () => {
      const solid = [], extra = [];
      const stones = [[0.34, 0.09, 0], [0.28, 0.26, 0.06], [0.22, 0.38, -0.05], [0.16, 0.48, 0.03], [0.11, 0.55, 0]];
      stones.forEach(([r, y, dz], i) => {
        solid.push(rock(r, i % 2 ? 0x9a948a : 0x8e887e, [dz, y, (i % 2 ? 0.04 : -0.03)], [i * 0.7, i, 0.1], [1, 0.32, 0.85]));
      });
      extra.push(rock(0.085, 0xa8a29a, [0, 0.62, 0], [0.4, 1.2, 0.2], [1, 0.34, 0.9]));
      return { solid, extra };
    },
    grow: true,
    use({ progress, fx, p }) {
      progress.gain(8);
      fx.chips(p.x, p.y + 0.7, p.z, 4, p.y);
      progress.toast('Cairn', tt('You add a stone'), tt("Someone's stack stands a little taller · +8 XP"));
    },
    nothing: 'You already left a stone here',
  },

  hotspring: {
    biomes: ['mountain'], label: 'Soak in the spring', dur: 3.2, respawn: 240e3, weight: 0.55, flat: true,
    pose: 'sit',
    build: () => {
      const solid = [], water = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.283;
        solid.push(rock(0.26 + (i % 3) * 0.06, i % 2 ? 0x8b8478 : 0x7e786e, [Math.cos(a) * 1.5, 0.14, Math.sin(a) * 1.5], [i, i * 2, 0], [1, 0.7, 1]));
      }
      solid.push(piece(new THREE.TorusGeometry(1.2, 0.1, 4, 16).rotateX(-Math.PI / 2), 0xd6d9cf, [0, 0.2, 0]));
      water.push(piece(new THREE.CircleGeometry(1.22, 16).rotateX(-Math.PI / 2), 0x4aa8a2, [0, 0.3, 0]));
      return { solid, water };
    },
    use({ progress, fx, p }) {
      progress.addBuff('speed', 0.2, 180);
      progress.gain(6);
      fx.steam(p.x, p.y + 0.6, p.z, 8);
      progress.toast('Hot spring', tt('A warm soak'), tt('Faster on your feet for 3 min'));
    },
  },

  icecrystal: {
    biomes: ['snow'], label: 'Chip a crystal', dur: 1.9, respawn: 480e3, weight: 1.1,
    build: () => {
      const solid = [
        piece(new THREE.SphereGeometry(0.55, 8, 4, 0, 6.283, 0, 1.2), 0xe9edf2, [0, 0.06, 0], [0, 0, 0], [1, 0.35, 1]),
      ];
      const glow = [];
      const shards = [[0, 0.5, 0, 0.9, 0, 0], [0.24, 0.36, 0.14, 0.66, 0.5, -0.3], [-0.22, 0.34, 0.1, 0.6, -0.4, 0.25], [0.1, 0.3, -0.24, 0.5, 0.2, 0.5], [-0.14, 0.28, -0.2, 0.44, -0.2, -0.5]];
      for (const [x, y, z, h, rx, rz] of shards) {
        solid.push(piece(new THREE.CylinderGeometry(0.055, 0.1, h, 6), 0xc7e0ef, [x, y, z], [rx, 0, rz]));
        glow.push(piece(new THREE.CylinderGeometry(0.056, 0.101, h * 0.92, 6), 0xa9dcf2, [x, y, z], [rx, 0, rz]));
      }
      return { solid, glow };
    },
    use({ progress, fx, onPickup, p }) {
      if (progress.addItem('crystal', 1)) onPickup('Ice crystal +1');
      progress.gain(5);
      fx.chips(p.x, p.y + 0.6, p.z, 6, p.y);
      progress.toast('Chipped off', tt('An ice crystal'), tt('Cold enough to sting through gloves'));
    },
  },
};

/** which kinds can stand on each biome, with their share of the draws */
const BY_BIOME = {};
for (const [kind, K] of Object.entries(KINDS)) {
  if (K.site) continue; // (placed by its site: the oasis)
  for (const b of K.biomes) (BY_BIOME[b] || (BY_BIOME[b] = [])).push([kind, K.weight || 1]);
}

/**
 * What each prop is built from now: a downloaded CC0 model (see public/assets/models), with the size
 * it should stand at and the axis that size measures. Kinds not listed here (the oasis and the hot
 * spring, which are water and a rim of stones rather than one object) keep the hand-built discs.
 */
const MODEL_FOR = {
  shells: { keys: ['shellScatter'], fit: 'x', size: 0.95 },
  driftbottle: { keys: ['bottle'], fit: 'y', size: 0.34 },
  wildflowers: { keys: ['flowersRed', 'flowersWhite', 'tulipClump'], fit: 'x', size: 1.05 },
  clover: { keys: ['clover'], fit: 'x', size: 0.95 },
  berrybush: { keys: ['berryBush'], fit: 'y', size: 1.15 },
  glowshroom: { keys: ['mushroomGroup'], fit: 'y', size: 0.62 },
  ancientstone: { keys: ['stela'], fit: 'y', size: 2.2 },
  cactusfruit: { keys: ['fruitCactus'], fit: 'y', size: 1.15 },
  cairn: { keys: ['cairn'], fit: 'y', size: 0.8 },
  icecrystal: { keys: ['iceCrystal'], fit: 'y', size: 0.85 },
};

/* ---------------------------------- poses ---------------------------------- */

const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** crouch and reach for it, then straighten up */
function pickPose(u) {
  const k = Math.sin(Math.PI * Math.min(1, u * 1.06));
  return { ...STAND,
    drop: -0.34 * k, lean: 0.56 * k, legL: -0.18 * k, legR: 0.3 * k, kneeL: 0.95 * k, kneeR: 0.55 * k,
    armRX: -0.95 * k, elbowR: -0.75 * k - 0.2, armLX: -0.1 * k, armRZ: 0.2 * k, headX: 0.42 * k };
}
/** sit down in the water, hands on the rim behind */
function soakPose(u) {
  const k = ease(Math.min(1, u * 3)) * ease(Math.min(1, (1 - u) * 3));
  const breath = Math.sin(u * 22) * 0.02;
  return { ...STAND,
    drop: -0.72 * k, back: -0.25 * k, lean: -0.05 * k + breath, legL: -1.2 * k, legR: -1.15 * k, kneeL: 1.1 * k, kneeR: 1.05 * k,
    armLX: 0.55 * k, armRX: 0.55 * k, armLZ: -0.5 * k, armRZ: 0.5 * k, elbowL: -0.35 * k, elbowR: -0.35 * k, headX: -0.2 * k };
}

/* ---------------------------------- the props ---------------------------------- */

/** slope in metres per metre around (x,z) */
function slope(x, z) {
  const e = 1.2;
  return Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
}

export function createBiomeProps({ scene, world, P, progress, fx, onPickup, onLetter = null }) {
  const group = new THREE.Group();
  scene.add(group); group.name ||= 'biomeProps'; // (?perf names it)
  const active = new Map(); // cell id → prop
  const used = new Map(); // cell id → server ms it comes back
  const geos = {}; // kind → { solid, glow, extra, water }
  const slots = new Map(); // cell id → placement or null (kept, so a cell is never rolled twice)
  let act = null, scanT = 0, center = '';

  function geoOf(kind) {
    if (geos[kind]) return geos[kind];
    const b = KINDS[kind].build();
    const list = Array.isArray(b) ? { solid: b } : b;
    const g = {};
    for (const k of ['solid', 'glow', 'extra', 'water']) if (list[k] && list[k].length) g[k] = merge(list[k]);
    return (geos[kind] = g);
  }

  /** what stands in this 26 m cell, if anything — the same answer every time */
  function slot(ci, cj) {
    const id = ci + ',' + cj;
    if (slots.has(id)) return slots.get(id);
    let out = null;
    if (hash2(ci * 7 + 3, cj * 13 - 5) < 0.34) {
      const x = (ci + 0.16 + hash2(ci + 31, cj + 17) * 0.68) * CELL;
      const z = (cj + 0.16 + hash2(ci + 91, cj + 71) * 0.68) * CELL;
      const s = sample(x, z), b = biome(s), mix = BY_BIOME[b];
      if (mix && s.lea < 0.3 && s.h > 0.7 && s.h < 96 && winterAt(x, z) < 0.3 && !(s.oasis > 0.3) && !archClear(x, z, 3) && !bridgeClear(x, z, s.h)) { // (nothing in or right by an oasis's water: its own drinking place is there) // the peaks' crystals and cairns stay up on the peaks, not on a snowy meadow
        // only what fits the ground here: a spring needs level ground, a cairn or a bush does not
        const flat = slope(x, z);
        const fits = mix.filter(([k]) => flat <= (KINDS[k].flat ? 0.3 : 0.85));
        let r = hash2(ci + 5, cj + 101) * fits.reduce((n, [, w]) => n + w, 0), kind = fits.length ? fits[fits.length - 1][0] : null;
        for (const [k, w] of fits) if ((r -= w) < 0) { kind = k; break; }
        if (kind && !world.nearestTree(x, z, 1.5)) out = { id, kind, x, z, y: s.h - SINK, rot: hash2(ci + 61, cj + 7) * 6.283 };
      }
    }
    // an oasis whose middle is in this cell: its drinking place at the water's edge, on the side its hash picks
    if (!out) {
      const cx = (ci + 0.5) * CELL, cz = (cj + 0.5) * CELL;
      for (const o of oasesAround(cx, cz)) {
        if (Math.floor(o.x / CELL) !== ci || Math.floor(o.z / CELL) !== cj) continue;
        const t = o.seed * 0.0628 + 1.3, dx = Math.cos(t), dz = Math.sin(t);
        let d = 0; while (d < o.R * o.a * 2.5 && sample(o.x + dx * d, o.z + dz * d).h < o.L + 0.04) d += 0.5; // out to the dry edge
        out = { id, kind: 'oasis', x: o.x + dx * (d + 0.4), z: o.z + dz * (d + 0.4), y: sample(o.x + dx * (d + 0.4), o.z + dz * (d + 0.4)).h - SINK, rot: Math.atan2(-dx, -dz) };
      }
    }
    if (slots.size > 4000) slots.clear();
    slots.set(id, out);
    return out;
  }

  function add(slot) {
    const K = KINDS[slot.kind], g = geoOf(slot.kind);
    const root = new THREE.Group();
    root.position.set(slot.x, slot.y, slot.z);
    root.rotation.y = slot.rot;
    const meshes = [];
    // a downloaded model where there is one; the merged geometry stays as the fallback
    const spec = MODEL_FOR[slot.kind];
    let extra = null;
    if (spec) {
      const key = spec.keys[Math.floor(hash2(slot.x * 0.37 + 11, slot.z * 0.53 - 7) * spec.keys.length) % spec.keys.length];
      const inst = models.make(key, { fit: spec.fit, size: spec.size });
      if (inst) {
        root.add(inst);
        meshes.push(inst);
        if (K.grow) { // the cairn's extra stone, waiting to be added
          const stone = models.make('boulderLarge', { fit: 'x', size: 0.2 });
          if (stone) { stone.position.y = 0.62; stone.visible = false; root.add(stone); extra = stone; }
        }
        group.add(root);
        const p2 = { ...slot, root, meshes, extra, K, grew: false, steamT: 1 + Math.random() * 2 };
        active.set(slot.id, p2);
        return p2;
      }
    }
    const put = (geo, mat, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = cast;
      root.add(m);
      meshes.push(m);
      return m;
    };
    if (g.solid) put(g.solid, solidMat);
    if (g.water) put(g.water, waterMat, false);
    if (g.glow) put(g.glow, glowMat, false);
    const extraMesh = g.extra ? put(g.extra, solidMat) : null;
    if (extraMesh) extraMesh.visible = false;
    group.add(root);
    const p = { ...slot, root, meshes, extra: extraMesh, K, grew: false, steamT: 1 + Math.random() * 2 };
    // a cairn someone already added to keeps its extra stone
    active.set(slot.id, p);
    return p;
  }

  function drop(p) {
    group.remove(p.root); // geometry and materials are shared by kind, so nothing to dispose
    active.delete(p.id);
  }

  function scan() {
    const ci0 = Math.floor(P.x / CELL), cj0 = Math.floor(P.z / CELL);
    const keep = new Set();
    for (let dj = -SCAN; dj <= SCAN; dj++) for (let di = -SCAN; di <= SCAN; di++) {
      if (di * di + dj * dj > SCAN * SCAN + SCAN) continue;
      const s = slot(ci0 + di, cj0 + dj);
      if (!s) continue;
      keep.add(s.id);
      if (!active.has(s.id)) add(s);
    }
    for (const p of [...active.values()]) if (!keep.has(p.id)) drop(p);
  }

  /** the prop you could use right now: close, and roughly in front of you */
  function nearest(px, pz, maxD, face) {
    let best = null, bd = maxD * maxD;
    for (const p of active.values()) {
      const dx = p.x - px, dz = p.z - pz, d2 = dx * dx + dz * dz;
      if (d2 > bd) continue;
      const l = Math.sqrt(d2) || 1;
      const front = Math.sin(face) * (dx / l) + Math.cos(face) * (dz / l);
      if (front < FACE_COS && d2 > 1.5 * 1.5) continue; // turn toward it, or stand almost on it
      bd = d2; best = p;
    }
    return best;
  }

  function use(p) {
    if (act || !p) return false;
    const left = (used.get(p.id) || 0) - deviceNow();
    if (left > 0) {
      progress.toast(p.K === KINDS.cairn ? 'Cairn' : 'Already picked', tt(p.K.nothing || 'Nothing left here'), '');
      return false;
    }
    P.face = Math.atan2(p.x - P.x, p.z - P.z); // turn to it
    P.vx = P.vz = 0;
    act = { p, t: 0, dur: p.K.dur, done: false };
    return true;
  }

  return {
    get list() { return [...active.values()]; },
    get busy() { return !!act; },
    nearest, use,
    /** built props in view (testing aid) */
    debug() { return this.list.map((p) => ({ id: p.id, kind: p.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1) })); },
    /** advance animations and the action; returns a pose while the hands are busy */
    update(dt, now) {
      scanT += dt;
      const key = Math.floor(P.x / CELL) + ',' + Math.floor(P.z / CELL);
      if (key !== center || scanT > 2) { center = key; scanT = 0; scan(); }

      for (const p of active.values()) {
        const d = Math.hypot(p.x - P.x, p.z - P.z);
        if (p.kind === 'hotspring' && d < 55) { // steam drifting off the water
          if ((p.steamT -= dt) <= 0) { p.steamT = 0.5 + Math.random() * 0.7; fx.steam(p.x + (Math.random() - 0.5) * 1.4, p.y + 0.4, p.z + (Math.random() - 0.5) * 1.4, 1); }
        } else if (p.kind === 'glowshroom' && d < 45) { // the caps breathe a little light
          const m = p.meshes[p.meshes.length - 1];
          m.scale.setScalar(0.96 + 0.08 * Math.sin(now * 0.0017 + p.x));
        }
      }

      if (!act) return null;
      act.t += dt;
      const u = Math.min(1, act.t / act.dur);
      // picking things by hand: a soft snap or two as they come away
      if (PLUCK.has(act.p.kind)) for (const at of [0.32, 0.55]) if (u >= at && u - dt / act.dur < at) sfx.play('pluck', { vol: at > 0.5 ? 1 : 0.7, jitter: 0.12 });
      if (!act.done && u > 0.55) { // the reward lands mid-motion, once
        act.done = true;
        const p = act.p;
        used.set(p.id, deviceNow() + p.K.respawn);
        if (p.K.grow && p.extra) { p.extra.visible = true; p.grew = true; }
        p.K.use({ progress, fx, onPickup, p, P, onLetter });
      }
      if (u >= 1) {
        const pose = act.p.K.pose === 'sit' ? soakPose(1) : pickPose(1);
        act = null;
        return pose;
      }
      return act.p.K.pose === 'sit' ? soakPose(u) : pickPose(u);
    },
  };
}
