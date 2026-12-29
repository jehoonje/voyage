// When the blossom hills stand curled up, and how far in one has to be (index.js). Plain numbers: tools/curl-test.mjs asks them.
import { DAY_LENGTH } from '../sky.js';
/** the shared day (clock.js worldTime): it begins to rise at three in the afternoon and lies flat again just after sunset; RISE: seconds either way */
export const FROM = 0.625, TO = 0.77, RISE = 9;
const clamp = (v) => Math.min(1, Math.max(0, v));
/** 0 … 1: how far the hour has it up */
export const risen = (t) => Math.min(clamp((t - FROM) * DAY_LENGTH / RISE), clamp((TO - t) * DAY_LENGTH / RISE));
/** 0 … 1: how far the place has it up. field: blossomField there. (The hills' edge is some 600 m wide: it rises over the middle 150 of them) */
export const inHills = (field) => clamp((field - 0.4) / 0.35);
