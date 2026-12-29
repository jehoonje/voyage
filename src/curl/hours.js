// When the blossom hills stand curled up, and how far in one has to be (index.js). Plain numbers: tools/curl-test.mjs asks them.
/** the shared day (clock.js worldTime): from noon it rises, so slowly that nobody sees it set off (two real minutes); by three it is closed; from five it
 *  sinks, and lies flat as the last of the sun goes under (sky.js: 0.782) */
export const NOON = 0.5, CLOSED = 0.625, SINKS = 17 / 24, FLAT = 0.784;
const clamp = (v) => Math.min(1, Math.max(0, v));
/** 0 … 1: how far the hour has it up (evenly; index.js eases it at either end) */
export const risen = (t) => Math.min(clamp((t - NOON) / (CLOSED - NOON)), clamp((FLAT - t) / (FLAT - SINKS)));
/** 0 … 1: how far the place has it up. field: blossomField there. (The hills' edge is some 600 m wide: it rises over the better half of them) */
export const inHills = (field) => clamp((field - 0.22) / 0.72);
/** seconds for all of it at the fastest, for whoever comes there all at once (a ride, a start in the middle of the afternoon) */
export const HASTE = 24;
