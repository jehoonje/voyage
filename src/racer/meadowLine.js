// The course of MIRROR MEADOW (초원과 소금사막), as it was laid out by hand: the line its middle follows, and what stands along it. The place is
// its own (meadowLand.js); tools/racer-map-bake.mjs lays the way into it and writes meadowData.js, which course.js reads. No three.js here.
//
//   the brook straight → the great right-hand sweep → out over the salt, a mirror from rim to rim → three leaps over the
//   meadow's folds → a long turn to slide through → an easy S down the lawns → home
export const DS = 8; // m between two samples
export const HALF = 33; // m: how wide either side of its middle, where the line does not say
export const BEND = 92; // m: no bend tighter
/** x, z (m, in the place's own measure), and how wide either side (left out: HALF) */
export const CTRL = [
  [-125, 888], [209, 909, 36], [585, 899, 36], [972, 836], [1285, 658], [1453, 408], [1432, 146, 34], [1254, -42, 36], [972, -246, 36],
  [711, -434, 36], [449, -622, 36], [219, -784, 34], [-42, -909], [-345, -888, 28], [-648, -836, 27], [-940, -867, 30], [-1233, -794], [-1453, -564],
  [-1494, -251], [-1317, 21], [-1024, 115], [-773, 10, 28], [-543, -125, 28], [-282, -136, 26], [-63, 31, 24], [-31, 272, 24], [-199, 460, 28],
  [-491, 533], [-752, 637], [-773, 826], [-564, 930], [-334, 909],
];
/** how the way lies on the land: smoothed over so many metres along, never steeper than this, and over so many metres beside it the land comes down (or up) to it */
export const LIE = { smooth: 92, slope: 0.15, beside: 100 };
/** the leaps: x, z of the lip; how much it rises to it, over how many metres; and how far the land falls away behind */
export const JUMPS = [[-345, -888, 7, 70, 5], [-794, -849, 8, 70, 6], [-899, 63, 5, 60, 4]];
/** what one could run into: x, z by the way, at which edge (1: the left), how big. Three, none of them anywhere near the quick line */
export const ROCKS = [[-1229, 72, 1, 2.2], [-347, -148, 1, 2.4], [-503, 537, 1, 2.2]];
/** how often the crew misjudges what stands on it (1: as on the other side) */
export const SLIP = 0.25;
/** arrow: what the arrows round a bend are made of; byDay: its walls stand before a bright land; dust: what flies up behind a craft */
export const LOOK = { arrow: [1.6, 0.75, 0.12], byDay: true, dust: 0x9db36a };
/** the stretches of it, by where they begin (m), and each one's light */
export const SECTORS = [
  { at: 0, name: 'BROOK STRAIGHT', tint: 0x38f5d0 }, { at: 980, name: 'THE BIG SWEEP', tint: 0x38f5d0 }, { at: 1960, name: 'SKY ON THE GROUND', tint: 0x7ad8ff }, { at: 3340, name: 'SALT GATE', tint: 0xffe27a }, { at: 4000, name: 'THREE LEAPS', tint: 0xffe27a },
  { at: 5060, name: 'SLOW HAND', tint: 0x38f5d0 }, { at: 6300, name: 'LAST LEAP', tint: 0xffe27a }, { at: 6900, name: 'EASY S', tint: 0x38f5d0 }, { at: 8200, name: 'LAWN BEND', tint: 0x7ad8ff },
];
/** strips that fling one on: [m along, m off the quick line] */
export const PADS = [[240, 0], [860, 5], [1500, -6], [2080, 0], [2460, 9], [2840, -9], [3220, 0], [3900, 0], [4470, 0], [5180, 8], [5820, 0], [6400, 0], [7060, -5], [7560, 0], [8240, 6], [8900, 0], [9240, 0]];
/** rows of cells of cold light: [m along, m off the quick line, how many (left out: 5)] */
export const CELLS = [[520, 0], [1180, 7], [1740, 0], [2240, -12], [2620, 12], [3020, 0], [3560, 0], [4880, 0], [5420, -7], [5960, 7], [6660, 0], [7240, 0, 4], [7820, 5], [8520, 0], [9040, -6, 4]];
/** arches of light, the first one the start */
export const GATES = [0, 1000, 1960, 3320, 4180, 5060, 6180, 6960, 7700, 8460];
