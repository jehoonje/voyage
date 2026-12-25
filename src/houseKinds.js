// The kinds of house you can put up (homes.js): the log house, and three that belong to their own country —
//   stilt   on piles in the shallows, thatched with palm, a walkway to the shore (수상가옥)
//   adobe   thick walls of earth and a flat roof to climb up to and lie under the stars (사막 흙집)
//   hanok   a Korean tiled-roof house: a stone platform, an open wooden hall, paper doors (한국식 기와집)
// You still have one house: what kind it is is chosen with its plot. Each goes up as the log house does, in three
// tiers of five steps (house-<kind>.glb: tools/house-<kind>.blend.py, its pieces named T<tier>S<step>_…).
//
// Which kind a house is, is kept inside its room's layout code (cabin.js, `shape`: one more five-letter "piece" that
// stands for no furniture). So the save, the server's table and its rules, and the players' news of each other carry it
// as they are; an app from before these houses leaves that piece out and draws a log house on the plot.
//
// Inside, each has its own room (room: tools/room-<kind>.blend.py; flat: a flat ceiling this high over its floor), the
// same size and with the same door and windows as the log house's, so any furniture goes in any of them.
//
// Here: each kind's own measures, in the house's frame (metres, y up from the plot's level, the front toward +z; the
// Blender files model with z up and the front toward -y, so their y is -z here). Pure numbers: the tests walk on them.
import { sample } from './world.js';

const has = (tier, stage, t, s) => tier > t || (tier === t && stage >= s);
const INF = Infinity, NINF = -Infinity;
/** a row of upright circles from (x0, z0) to (x1, z1): a wall for the walker. base: what is under it may be walked under */
function row(out, x0, z0, x1, z1, r = 0.2, top = INF, step = 0.34, base = undefined) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / step));
  for (let i = 0; i <= n; i++) out.push(base === undefined ? [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r, top] : [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r, top, base]);
}
/** something flat (or sloping) to stand on, and solid from the side: between its underside and its top, over a rectangle.
 *  deck: a floor (you jump up from it, never bump your head on it from above) */
const slab = (x0, x1, z0, z1, top, under = NINF, deck = true) => ({ x0, x1, z0, z1, under: typeof under === 'function' ? under : () => under, top: typeof top === 'function' ? top : () => top, deck });
const roof = (x0, x1, z0, z1, under, thick) => ({ x0, x1, z0, z1, under, top: (x, z) => under(x, z) + thick, deck: false });
const step = (label) => [label, { wood: 4 }];

/* ================================================================ the hanok */
const HK = { A: 5.32, B: 3.22, cz: -1.15, ze: 2.853, go: 3.94, lift: 0.35, reach: 3.2 };
const flare = (d, reach) => Math.max(0, 1 - Math.max(0, d) / reach) ** 2.2;
/** the hollow hip-and-gable roof (tools/house-hanok.blend.py Roof): the tiles' bed over (x, z) */
function hanokRoof(x, z) {
  const dx = HK.A - Math.abs(x), dz = HK.B - Math.abs(z - HK.cz), t = Math.max(0, Math.abs(x) <= HK.go ? dz : Math.min(dx, dz));
  return HK.ze + 0.42 * t + 0.083 * t * t + HK.lift * flare(dx, HK.reach) * flare(dz, HK.reach);
}
const PAV = { x: -3.35, z: 3.75, h: 0.86 };
const hanok = {
  file: 'assets/models/house-hanok.glb', room: 'assets/models/room-hanok.glb', name: 'Hanok',
  core: 0.86, uneven: { core: 1.2, plot: 2.4 }, r: 7.2, reach: 9.5,
  door: { x: 1.05, z: -0.15 }, zone: { x: 1.05, w: 1.0, z0: -0.1, z1: 2.3 }, out: { x: 1.05, z: 0.5, y: 0.62 },
  rest: () => ({ x: 1.05, z: 1.4 }), yard: () => ({ x: 1.05, z: 3.0 }),
  floor: 0.62, inner: { x0: 0.2, x1: 4.0, z0: -3.05, z1: -0.35 }, box: [-4.6, 4.6, -3.7, 1.3], tag: { x: 0, y: 6.1, z: -1.15 },
  smoke: (t, s) => (has(t, s, 2, 2) ? [4.55, 3.15, -4.2] : null),
  floors: [[-4.95, 4.95, -3.95, 2.15], [-4.65, -2.05, 2.45, 5.05], [-6.25, -5.05, -3.25, -0.55]], clear: 5.7, // (nothing grows through these; nothing tall within `clear`)
  // where one steps up onto it: if the ground falls away there, homes.js lays more steps on down (z or x: the edge they go on from)
  steps: (t, s) => [{ x0: 0.15, x1: 1.95, z: 2.05, top: 0.14 }, ...(has(t, s, 3, 2) ? [{ z0: PAV.z - 0.42, z1: PAV.z + 0.42, x: PAV.x + 1.32, top: 0.34 }] : [])], stepMat: /^granite/,
  tiers: [null,
    { name: 'Hanok', steps: [step('Lay the stone platform'), step('Raise the posts and beams'), step('Lay the rafters, plaster the walls'), step('Tile the roof'), step('Lay the floors, hang the paper doors')] },
    { name: 'Hanok with a yard', steps: [step('Put up the veranda railing'), step('Build the brick chimney'), step('Hang the hall doors'), step('Hang the lanterns'), step('Set out the jar terrace')] },
    { name: 'Great hanok', steps: [step('Raise the pavilion posts'), step('Lay the pavilion floor'), step('Tile the pavilion roof'), step('Build the garden wall and gate'), step('Plant the garden')] },
  ],
  done: [null, 'Your hanok is built!', 'The yard of your hanok is done!', 'Your great hanok is complete!'],
  solids(t, s) {
    const out = [], H = (a, b) => has(t, s, a, b), top = H(1, 4) ? 2.5 : INF;
    if (H(1, 2)) for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) for (const z of [0.95, -0.15, -3.25]) out.push([x, z, 0.13, top]);
    if (H(1, 3)) {
      row(out, 0, -0.15, 4.2, -0.15, 0.2, top); row(out, -4.2, -0.15, -2.1, -0.15, 0.2, top); row(out, -4.2, -3.25, 4.2, -3.25, 0.2, top);
      for (const x of [-4.2, -2.1, 0, 4.2]) row(out, x, -0.15, x, -3.25, 0.2, top);
    }
    if (H(2, 1)) { row(out, 2.2, 1.0, 4.2, 1.0, 0.1, 1.02, 0.25); row(out, -4.2, 1.0, -2.2, 1.0, 0.1, 1.02, 0.25); for (const x of [-4.25, 4.25]) row(out, x, 0, x, 0.95, 0.1, 1.02, 0.25); }
    if (H(2, 2)) out.push([4.55, -4.2, 0.42, 2.7]);
    if (H(2, 5)) for (const z of [-2.85, -2.15, -1.4, -0.9]) out.push([-5.75, z, 0.36, 1.05]);
    if (H(3, 1)) for (const a of [-1, 1]) for (const b of [-1, 1]) out.push([PAV.x + a * PAV.h, PAV.z + b * PAV.h, 0.11, H(3, 3) ? 2.5 : INF]);
    if (H(3, 2)) { const q = PAV.h + 0.08; row(out, PAV.x - q, PAV.z - q, PAV.x - q, PAV.z + q, 0.1, 0.94, 0.25); row(out, PAV.x - q, PAV.z + q, PAV.x + q, PAV.z + q, 0.1, 0.94, 0.25); row(out, PAV.x - q, PAV.z - q, PAV.x + q, PAV.z - q, 0.1, 0.94, 0.25); }
    if (H(3, 4)) {
      row(out, 0.15, 5.7, 1.7, 5.55, 0.18, 1.4); row(out, 3.4, 5.1, 4.75, 4.2, 0.18, 1.4); row(out, 4.75, 4.2, 5.55, 2.6, 0.18, 1.4);
      out.push([1.82, 5.52, 0.16, INF], [3.28, 5.17, 0.16, INF]);
    }
    if (H(3, 5)) out.push([3.45, 2.75, 0.38, 0.5]);
    return out;
  },
  slabs(t, s) {
    const out = [], H = (a, b) => has(t, s, a, b);
    if (H(1, 1)) out.push(slab(-4.86, 4.86, -3.87, 1.71, 0.28), slab(0.15, 1.95, 1.69, 2.05, 0.14), slab(0.3, 1.8, 1.15, 1.57, 0.45), slab(-1.75, -0.35, 1.15, 1.55, 0.45));
    if (H(1, 5)) out.push(slab(-4.24, 4.24, -0.15, 0.99, 0.62), slab(-2.1, 0, -3.25, -0.15, 0.62));
    if (H(1, 4)) out.push(roof(-5.45, 5.45, HK.cz - 3.35, HK.cz + 3.35, (x, z) => hanokRoof(x, z) - 0.2, 0.32));
    if (H(2, 5)) out.push(slab(-6.17, -5.13, -3.15, -0.65, 0.2));
    if (H(3, 1)) out.push(slab(PAV.x - 1.22, PAV.x + 1.22, PAV.z - 1.22, PAV.z + 1.22, 0.14));
    if (H(3, 2)) out.push(slab(PAV.x - 0.96, PAV.x + 0.96, PAV.z - 0.96, PAV.z + 0.96, 0.56), slab(PAV.x + 0.96, PAV.x + 1.32, PAV.z - 0.4, PAV.z + 0.4, 0.34));
    if (H(3, 3)) out.push(roof(PAV.x - 1.5, PAV.x + 1.5, PAV.z - 1.5, PAV.z + 1.5, (x, z) => { const q = Math.max(0, 1.48 - Math.max(Math.abs(x - PAV.x), Math.abs(z - PAV.z))); return 2.44 + 0.5 * q + 0.16 * q * q; }, 0.32));
    return out;
  },
  rooms(t, s) { const o = []; if (has(t, s, 1, 3)) o.push([0, -3.25, 4.2, -0.15], [-4.2, -3.25, -2.1, -0.15]); return o; },
};

/* ================================================================ the desert house */
const adobe = {
  file: 'assets/models/house-adobe.glb', room: 'assets/models/room-adobe.glb', flat: 3.15, name: 'Desert house',
  core: 0.75, uneven: { core: 1.1, plot: 2.4 }, r: 7.2, reach: 9.5,
  door: { x: 0.55, z: 1.35 }, zone: { x: 0.55, w: 1.0, z0: 1.4, z1: 3.1 }, out: { x: 0.55, z: 2.05, y: 0.15 },
  rest: () => ({ x: 0.55, z: 2.4 }), yard: (t, s) => ({ x: 0.55, z: has(t, s, 3, 5) ? 4.6 : 3.8 }),
  floor: 0.2, inner: { x0: -3.1, x1: 2.5, z0: -3.1, z1: 0.9 }, box: [-3.9, 4.1, -3.9, 1.75], tag: { x: -0.3, y: 4.6, z: -1.1 },
  smoke: (t, s) => (has(t, s, 2, 3) ? [-3.47, 4.4, -1.15] : null),
  floors: [[-3.6, 4, -3.6, 2.15], [-2.5, 3.3, 1.3, 3.45], [-5.1, -2.1, -4.75, -1.8], [-5.3, -3.8, -1.3, 0.2]], clear: 5.7,
  steps: (t, s) => [{ x0: -0.1, x1: 1.2, z: 2.0, top: 0.15 }, ...(has(t, s, 1, 5) ? [{ x0: 2.75, x1: 3.9, z: 1.58, top: 0.12 }] : [])], stepMat: /^stone/,
  tiers: [null,
    { name: 'Desert house', steps: [step('Lay the rubble footing'), step('Lay up the earth walls'), step('Finish the earth walls'), step('Lay the roof beams and the flat roof'), step('Hang the door, build the roof stair')] },
    { name: 'Desert house with a roof garden', steps: [step('Put up the reed porch'), step('Shape the corner horns'), step('Build the clay oven'), step('Furnish the roof'), step('Fit the pierced screens and lanterns')] },
    { name: 'Desert mansion', steps: [step('Lay up the tower'), step('Raise the tower higher'), step('Crown the tower'), step('Build the courtyard wall and gate'), step('Set out jars, cactus and rugs')] },
  ],
  done: [null, 'Your desert house is built!', 'The roof garden is done!', 'Your desert mansion is complete!'],
  solids(t, s) {
    const out = [], H = (a, b) => has(t, s, a, b), X0 = -3.3, X1 = 2.7, Z0 = -3.35, Z1 = 1.15;
    if (H(1, 1)) { // the walls (once the roof is on, up to its parapet; open where the stair comes up)
      const top = H(1, 4) ? 3.42 : H(1, 2) ? INF : 0.3;
      row(out, X0, Z1, X1, Z1, 0.2, top); row(out, X0, Z0, X1, Z0, 0.2, top); row(out, X0, Z0, X0, Z1, 0.2, top);
      row(out, X1, Z1, X1, -1.55, 0.2, top); row(out, X1, -2.65, X1, Z0, 0.2, top); row(out, X1, -1.7, X1, -2.5, 0.2, H(1, 4) ? 2.6 : top);
    }
    if (H(2, 1)) for (const x of [-1.9, -0.55, 1.65, 2.75]) out.push([x, 3.1, 0.1, 2.4]);
    if (H(2, 3)) out.push([-4.55, -0.6, 0.72, 0.9], [-3.68, -1.15, 0.3, INF]);
    if (H(2, 4)) for (const x of [-2.865, -0.265]) for (const z of [0.665, -1.535]) out.push([x, z, 0.07, INF, 2.6]);
    if (H(3, 1)) { for (const z of [-1.95, -4.55]) row(out, -4.85, z, -2.25, z, 0.24, H(3, 3) ? 5.7 : INF); for (const x of [-4.85, -2.25]) row(out, x, -4.55, x, -1.95, 0.24, H(3, 3) ? 5.7 : INF); }
    if (H(3, 4)) {
      row(out, -5.5, 0.9, -5.35, 3.2, 0.2, 1.05); row(out, -5.35, 3.2, -3.3, 5.4, 0.2, 1.05); row(out, -3.3, 5.4, -0.35, 5.95, 0.2, 1.05);
      row(out, 1.45, 5.95, 3.6, 5.35, 0.2, 1.05); row(out, 3.6, 5.35, 5.2, 3.6, 0.2, 1.05);
      for (const x of [-0.36, 1.46]) row(out, x, 5.8, x, 6.05, 0.26, 2.1);
    }
    if (H(3, 5)) out.push([-2.6, 1.85, 0.34, 0.85], [-2.05, 1.8, 0.26, 0.65], [2.35, 1.95, 0.27, INF], [3.55, 2.6, 0.23, INF], [-3.9, 3.3, 0.26, INF]);
    return out;
  },
  slabs(t, s) {
    const out = [], H = (a, b) => has(t, s, a, b);
    if (H(1, 1)) out.push(slab(-0.2, 1.3, 1.35, 2.05, 0.15));
    if (H(1, 4)) out.push(slab(-3.45, 2.85, -3.5, 1.3, 3.0, 2.72));
    if (H(1, 5)) out.push(slab(2.72, 3.92, -2.6, 1.6, (x, z) => Math.max(0.12, Math.min(3.0, ((1.6 - z) / 3.2) * 3.0 + 0.12)))); // the stair up its side: the walker's own gentle slope over the treads
    if (H(2, 1)) out.push(roof(-2.4, 3.2, 1.3, 3.35, () => 2.52, 0.18));
    if (H(2, 4)) out.push(roof(-3.05, -0.1, -1.85, 0.95, (x, z) => 4.96 + (0.95 - z) * 0.08, 0.1));
    if (H(3, 3)) out.push(slab(-4.9, -2.2, -4.6, -1.9, 5.35, 4.95));
    if (H(3, 4)) out.push(slab(-0.6, 1.7, 5.62, 6.23, 2.75, 2.12));
    return out;
  },
  rooms(t, s) { const o = []; if (has(t, s, 1, 2)) o.push([-3.3, -3.35, 2.7, 1.15]); if (has(t, s, 3, 1)) o.push([-4.85, -4.55, -2.25, -1.95]); return o; },
};

/* ================================================================ the house on the water */
export const DECK = 0.45, OVER_SEA = 0.9;           // the deck over the plot's level; that level over the sea
const STILT = { x0: -2.95, x1: 3.15, z0: -3.6, z1: 2.0, sun: 4.5, pier: 1.6 };
function thatch(x, z) { // (hipped: tools/house-stilt.blend.py ROOF)
  const f = Math.max(0, Math.min((x + 3.15) / 2.4, (3.35 - x) / 2.4, (1.35 - z) / 2.65, (z + 3.95) / 2.65, 1));
  return 2.42 + 2.73 * f - 0.16 * Math.sin(Math.PI * f);
}
const stilt = {
  file: 'assets/models/house-stilt.glb', room: 'assets/models/room-stilt.glb', name: 'House on the water', water: true,
  core: 0.7, uneven: null, r: 7.2, reach: 26,
  door: { x: 0.55, z: 0.5 }, zone: { x: 0.55, w: 1.0, z0: 0.55, z1: 2.3 }, out: { x: 0.55, z: 1.2, y: DECK },
  rest: () => ({ x: 0.55, z: 1.5 }), yard: null, // (you arrive at the shore end of its walkway: homes.js)
  floor: DECK, inner: { x0: -2.0, x1: 2.2, z0: -2.8, z1: 0.1 }, box: [-2.7, 2.9, -3.5, 0.9], tag: { x: 0.1, y: 6.2, z: -1.3 },
  smoke: () => null, steps: null,
  tiers: [null,
    { name: 'House on the water', steps: [step('Drive the piles'), step('Lay the deck and the walkway'), step('Weave the walls'), step('Thatch the roof with palm'), step('Hang the door and shutters')] },
    { name: 'Water house with a sun deck', steps: [step('Build out the sun deck'), step('String the rope rails'), step('Thatch the porch'), step('Build steps into the sea'), step('Hang lamps, set out loungers')] },
    { name: 'Water villa', steps: [step('Drive the pavilion piles'), step('Raise the pavilion'), step('Thatch the pavilion'), step('Lace a net over the water'), step('Tie up a canoe, light the torches')] },
  ],
  done: [null, 'Your house on the water is built!', 'The sun deck is done!', 'Your water villa is complete!'],
  solids(t, s) {
    const out = [], H = (a, b) => has(t, s, a, b), top = H(1, 4) ? 2.35 : INF, sun = H(2, 1);
    const post = (x, z, r = 0.13) => out.push([x, z, r, H(1, 2) ? 0.2 : 0.25]);
    if (H(1, 1)) for (const x of [-2.7, 0.1, 2.9]) for (const z of [1.75, -0.85, -3.35]) post(x, z);
    if (sun) for (const x of [-2.7, 0.1, 2.9]) post(x, 4.25);
    if (H(1, 3)) { row(out, -2.3, 0.5, 2.5, 0.5, 0.18, top, 0.34, DECK); row(out, -2.3, -3.1, 2.5, -3.1, 0.18, top, 0.34, DECK); row(out, -2.3, 0.5, -2.3, -3.1, 0.18, top, 0.34, DECK); row(out, 2.5, 0.5, 2.5, -3.1, 0.18, top, 0.34, DECK); }
    const rail = (x0, z0, x1, z1) => row(out, x0, z0, x1, z1, 0.08, 1.34, 0.3, DECK);
    if (H(1, 5)) {
      if (!sun) { rail(-0.4, 1.92, -2.85, 1.92); rail(3.05, 1.92, 1.5, 1.92); }
      if (!H(3, 1)) rail(-2.85, 1.92, -2.85, -0.75);
      rail(-2.85, -0.75, -2.85, -3.5); rail(-2.85, -3.5, 3.05, -3.5); rail(3.05, -3.5, 3.05, 1.92);
    }
    if (H(2, 2)) { rail(-0.4, 4.42, -2.85, 4.42); if (!H(3, 4)) rail(-2.85, 4.42, -2.85, 1.92); rail(1.5, 4.42, 3.05, 4.42); rail(3.05, 4.42, 3.05, 3.5); }
    if (H(2, 3)) for (const x of [-2.6, -0.3, 1.4, 2.8]) out.push([x, 1.95, 0.08, 2.3, DECK]);
    if (H(2, 5)) out.push([-0.35, 0.85, 0.22, 0.95, DECK], [1.35, 0.82, 0.2, 0.9, DECK]);
    if (H(3, 1)) for (let i = 0; i < 4; i++) { const a = (Math.PI * 2 * (i + 0.5)) / 4; post(-5 + Math.cos(a) * 1.25, 0.9 - Math.sin(a) * 1.25); }
    if (H(3, 2)) { const p = (i) => { const a = (Math.PI * 2 * (i + 0.5)) / 8; return [-5 + Math.cos(a) * 1.27, 0.9 - Math.sin(a) * 1.27]; }; for (let i = 0; i < 7; i++) rail(...p(i), ...p(i + 1)); }
    if (H(3, 4)) for (const z of [4.35, 2.55]) post(-4.75, z, 0.1);
    if (H(3, 5)) out.push([-5.25, 0.9, 0.7, 0.86, DECK], [4.15, -1.4, 0.35, -0.5], [4.15, -0.4, 0.35, -0.5], [4.15, -2.4, 0.35, -0.5]);
    return out;
  },
  slabs(t, s) {
    const out = [], H = (a, b) => has(t, s, a, b), S = STILT;
    if (H(1, 2)) out.push(slab(S.x0, S.x1, S.z0, S.z1, DECK, 0.2));
    if (H(1, 4)) out.push(roof(-3.2, 3.4, -4, 1.4, (x, z) => thatch(x, z) - 0.12, 0.3));
    if (H(2, 1)) out.push(slab(S.x0, S.x1, S.z1, S.sun, DECK, 0.2));
    if (H(2, 3)) out.push(roof(-3, 3.2, 1.1, 2.42, (x, z) => 2.94 - (z - 1.1) * 0.47, 0.24));
    if (H(2, 4)) out.push(slab(S.x1 - 0.02, S.x1 + 2.3, 2.3, 3.2, (x) => DECK - (x - S.x1) * 1.04, (x) => DECK - (x - S.x1) * 1.04 - 0.25)); // the steps into the sea: from the water you walk up out of it
    if (H(3, 1)) out.push(slab(-6.34, -3.66, 0.35, 1.45, DECK, 0.2), slab(-5.55, -4.45, -0.44, 2.24, DECK, 0.2), slab(-5.95, -4.05, -0.05, 1.85, DECK, 0.2), slab(-3.75, S.x0, 0.4, 1.4, DECK, 0.2));
    if (H(3, 3)) out.push(roof(-6.9, -3.1, -1, 2.8, (x, z) => 2.3 + Math.max(0, 1 - Math.hypot(x + 5, z - 0.9) / 1.87) * 1.65, 0.25));
    if (H(3, 4)) out.push(slab(-4.75, S.x0, 2.55, 4.35, (x, z) => DECK - 0.02 - 0.24 * Math.pow(Math.max(0, Math.sin(Math.PI * (x + 4.75) / 1.8) * Math.sin(Math.PI * (z - 2.55) / 1.8)), 0.7), 0));
    return out;
  },
  rooms(t, s) { return has(t, s, 1, 3) ? [[-2.3, -3.1, 2.5, 0.5]] : []; },
  /** where its walkway leaves the deck */
  pierFrom: (t, s) => (has(t, s, 2, 1) ? STILT.sun : STILT.z1),
};

/** every kind but the log house (which homes.js knows by heart), in the order the code names them: 1, 2, 3 … (new ones on the end) */
export const KINDS = { stilt, adobe, hanok };
export const KIND_CODE = ['log', 'stilt', 'adobe', 'hanok'];

/* ---------------------------------------------------------------- the walkway to the shore */
export const PIER = { w: 1.5, x: 0.55, max: 15, land: 0.55, slope: 0.36 };
/** the walkway of a house on the water at (x, z) facing `face`: from the deck's edge (lz0) level out to where the land
 *  stands high enough, then a ramp down onto it. → { z0, zs, z1 } in the house's frame (null: no shore within reach) */
export function pierOf(x, z, face, z0 = STILT.z1, ground = (a, b) => sample(a, b).h) {
  const c = Math.cos(face), s = Math.sin(face), at = (lz) => ground(x + PIER.x * c + lz * s, z - PIER.x * s + lz * c);
  let zs = null;
  for (let lz = STILT.z1; lz <= STILT.sun + PIER.max; lz += 0.25) if (at(lz) >= PIER.land) { zs = lz; break; }
  if (zs === null) return null;
  zs = Math.max(zs, z0);
  let z1 = zs;
  while (z1 < zs + 4 && OVER_SEA + DECK - (z1 - zs) * PIER.slope > at(z1) + 0.04) z1 += 0.1;
  return { z0, zs, z1 };
}
/** the walkway's top over the plot's level at lz */
export const pierTop = (p, lz) => DECK - Math.max(0, lz - p.zs) * PIER.slope;
