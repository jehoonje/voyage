// Standing still in the great meadows (greatMeadows.js), by the lone tree in its basin or on a hill's crest: the eye draws slowly far
// back till you are a small figure in the land, and the buttons fade (jehoon's plan of Jan 1, after his pictures of tiny people under
// great hills). The first touch, key or step brings all of it back at once. Nowhere else.
import { basinTree, leaFieldAt, inCrown, LEA_FIELDS } from './greatMeadows.js';

const WAIT = 2.6, AGAIN = 6, OUT = 7, BACK = 0.4; // s: standing still before it begins, and after a touch (so that a button can be found); how long it takes to draw back; and to come in again
export const BOWL_EYE = { dist: 128, pitch: 0.6, lift: 1 }, TOP_EYE = { dist: 46, pitch: 0.13, lift: 5 };
const RING = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)]);

const bowlBy = (x, z) => { for (const n in LEA_FIELDS) { const T = basinTree(+n); if ((x - T.x) ** 2 + (z - T.z) ** 2 < (T.r + 16) ** 2) return T; } return null; };
/** what there is to draw back for at (x, z): BOWL_EYE in the basin or on its rim, TOP_EYE on a crest, null anywhere else. h(x, z): the ground (m) */
export function placeFor(x, z, h) {
  if (!leaFieldAt(x, z)) return null;
  const T = bowlBy(x, z); if (T) return BOWL_EYE;
  const y = h(x, z); if (y < 24 || inCrown(x, z, 14)) return null; // (nor in among the firs of a hilltop)
  let low = 0, over = 0; for (const [a, b] of RING) { const d = y - h(x + a * 60, z + b * 60); low += d / 8; over = Math.max(over, -d); }
  return low > 9 && over < 7 ? TOP_EYE : null; // (a crest: the land falls away nearly all round, and nothing by it stands higher)
}

export function createLeaStill(h, body = typeof document === 'undefined' ? null : document.body, on = typeof window === 'undefined' ? null : window) {
  let dx = 0, dz = 0, k = 0, still = 0, wait = WAIT, at = null, asked = false, touched = false, hid = false, kept = false;
  const hide = (v) => { if (v === hid) return; hid = v; if (body) body.classList.toggle('lea-still', v); };
  const stir = () => { touched = true; if (hid) hide(false); };
  if (on) for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) on.addEventListener(e, stir, { capture: true, passive: true });
  return {
    /** 0..1: how far back the eye has gone (eased) */ get k() { return k * k * (3 - 2 * k); }, get eye() { return at; }, /** m: from you to what the eye turns about (the basin's tree, or yourself) */ get dx() { return dx; }, get dz() { return dz; }, get hidden() { return hid; },
    /** one has set how far off the eye stands: it stays there, till one has gone on */
    keep() { kept = true; },
    /** near: 0..1 how much of a meadow is about; free: on foot, on the ground, moving nothing and with nothing open */
    update(dt, x, z, near, free) {
      if (near < 0.5 && k <= 0) { still = 0; touched = false; hide(false); return; }
      if (touched || !free) { still = 0; wait = free ? AGAIN : WAIT; touched = asked = false; if (!free) kept = false; } else if (!kept) still += dt;
      if (still > wait && !asked) { asked = true; at = placeFor(x, z, h); const T = at === BOWL_EYE ? bowlBy(x, z) : null; dx = T ? T.x - x : 0; dz = T ? T.z - z : 0; } // (asked once each time one comes to stand)
      const to = asked && !!at && near >= 0.5;
      k = to ? Math.min(1, k + dt / OUT) : Math.max(0, k - dt / BACK);
      hide(to && k > 0.03);
    },
  };
}
