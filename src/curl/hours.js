// When the blossom hills stand curled up, and where (index.js). Plain numbers: tools/curl-test.mjs asks them.
/** s: how long the land takes to go up, and to lie down again */
export const UP = 9, DOWN = 7;
/** the shared day (clock.js worldTime): at noon it rises, and it stands closed all afternoon; as the sun goes it sinks, and lies flat with the last of it (sky.js: 0.782; a day is 960 s) */
export const NOON = 0.5, FLAT = 0.784, SINKS = FLAT - DOWN / 960;
export const isUp = (t) => t >= NOON && t < SINKS;
/** is one in the hills? field: blossomField there; was: was one just now? (a little further out again than in, so that nobody walks up and down on the line) */
export const inHills = (field, was = false) => field > (was ? 0.4 : 0.6);
/** and near enough to the ground? high: m over it (nobody flies into the ceiling) */
export const isLow = (high, was = false) => high < (was ? 34 : 16);
