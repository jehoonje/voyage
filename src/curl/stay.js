// In the curled hills, and out of them (들어가고 나오기; jehoon, Dec 29: "어떠한 경우에도 조건외에는 말린상태가 풀려선 안돼"): who is in there, how far closed
// the land is, and the one or two moments of white it takes. No three.js here (tools/curl-test.mjs plays it through).
//
//   · from noon till seven everyone inside the edge (loop.js EDGE) is in it. Who is there as noon strikes sees the land rise round them, from where they
//     stand, with no white and nothing moved (jehoon, Dec 30: "공간이동하듯이하지말고 자연스레 말리는걸 볼수있게"): on the stroke, or, where a phone is still busy
//     getting ready what they will see (wait), as soon as it has. From the stroke on nobody flies: who is in the air is let down (main.js).
//     Who comes in later, by whatever way and from whatever side, sees it all go white once (../flash.js) and stands in it, on the ground.
//   · it comes undone at seven, and for who goes out over the edge; for nothing else. Rooms, water, great heights, the game put away or
//     opened anew: one is still in it.
//   · walking on across the way one comes round to where one was: over the seam one's true place goes back a ring's length, unseen.
//   · at seven it lies down, for everyone, as slowly as it rose. For that the ground has to be its own again, not the ring's: it is made ready out of sight
//     in the last moments before (d.stage), and put in the ring's place as the land begins to go (d.swap). Who is by the seam, or has been round, sees the
//     one melt into the other (d.melt).
import { NOON, SINKS, UP, DOWN, isUp } from './hours.js';
import { LOOP, J, EDGE, along, choose, suits, lay, close, unsew, round, inside, reach } from './loop.js';

const DAY = 960, LONG = 9, LEAD = 36, LATE = 30, PATIENT = 60; // s: a day; the longest it stays white, whatever is not ready yet; how long before seven the true ground is begun; how long after at the most it is waited for; and how long at noon
export const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };

/** land(x, z): the true ground; ready(): is all there that is seen in there?; settled(): and all that is seen flat again?; d: what it asks of the game (main.js) */
export function createStay({ C, land, flash, ready, settled, d }) {
  let mode = 'out', c = 0, was = null, px = NaN, pz = 0, waited = 0, turned = false, thrown = false, u = 0, late = 0; // mode: out | wait | rise | in | sink; u: how far on it is (0 … 1) in rising or sinking
  const far = (x, z) => { const u = along(x, z); return u >= J - 60 && u <= LOOP.C - J + 60; };
  const enter = () => { mode = 'in'; c = 1; late = 0; close(true); d.land(); }, leave = () => { mode = 'out'; c = 0; if (d.drop) d.drop(); close(false); };
  /** seven: the true ground is put under the land that still stands, and down it goes. */
  const sink = () => { d.swap(unsew()); mode = 'sink'; u = 0; late = 0; };
  /** one moment of white, and in it `turn` */
  function white(turn, then, start) {
    if (flash.busy) return; waited = 0; turned = false;
    flash.start({ ready: () => { if (!turned) { if (turn === enter && !ready() && waited < LONG) return false; turned = true; waited = 0; turn(); return false; } return then() || waited > 3; }, act() {}, done() {} }, start);
  }
  return {
    get mode() { return mode; }, get c() { return c; }, get held() { return flash.held; }, get in() { return mode !== 'out'; }, get closed() { return mode === 'in'; },
    /** nobody flies: from noon on, risen or not yet */
    get grounds() { return mode !== 'out'; },
    /** its stretch laid out for who is there or on the way there */
    plan(x, z) { if ((mode === 'out' || mode === 'wait') && !flash.busy && (!LOOP.set || !suits(x, z))) lay(choose(land, x, z, C)); },
    /** is there a way over the edge just now that turns it white? */
    open: (tod) => mode === 'in' || (mode === 'out' && isUp(tod)),
    /** one frame. (x, z): one's true place; tod: the shared hour; seen: one sees the land (not in a room with walls of its own); may: nothing else has one (the
     *  first walk, a tornado); fast: (testing) no white. Returns [dx, dz] when one is put back a ring's length, or null */
    step(dt, x, z, tod, seen, may, fast = false) {
      waited += dt; flash.tick(dt); const here = inside(x, z), up = isUp(tod), first = was === null, gone = first ? 0 : Math.hypot(x - px, z - pz), w = was || { here: false, up }; px = x; pz = z; was = { here, up }; let back = null;
      const over = (turn, then, start) => (seen && !fast ? white(turn, then, start) : (turn(), undefined));
      if (gone > 300 && mode === 'out') thrown = true;
      if (mode === 'wait' && (!here || !up || gone > 300)) { mode = 'out'; thrown = gone > 300; }
      if (flash.busy && mode === 'out') { if (!here) return null; } // (on the way in)
      else if (mode === 'out') {
        if (up && here && may) {
          if (w.here && !w.up && !first && gone < 300 && seen && !fast) { mode = 'wait'; late = 0; }
          else if (!fast || ready()) over(enter, () => true, first || thrown ? 'white' : undefined);
        }
        else { thrown = false; if (up && here) was.up = w.up; } // (kept from it just now by something else: still one who was there at noon)
      } else if (mode !== 'wait' && gone > 300) { // (elsewhere all at once: home, to a friend, carried off)
        if (!here) leave(); else { leave(); was.here = false; thrown = true; }
      } else if (mode !== 'wait' && w.here && !here && gone < 60 && mode !== 'sink') { over(leave, settled); }
      else if (!here && reach(x, z) > EDGE + 420) leave();
      else if (mode === 'in' && !flash.busy) {
        if (seen) { const a = along(x, z); if (a < -0.5 || a > LOOP.C + 0.5) { back = round(a < 0 ? -1 : 1); px += back[0]; pz += back[1]; was.here = inside(px, pz); } }
        if (!up && !seen) leave(); // (in a room of one's own: the land outside lies flat when one comes out)
        else if (!up || tod > SINKS - LEAD / DAY) {
          const need = LOOP.lap !== 0 || !far(px, pz), done = d.stage(px, pz, LOOP.lap !== 0);
          if (!up) { late += dt; if ((done || late > LATE) && (!need || d.melt() || late > LATE + 1)) sink(); }
        }
      }
      if (mode === 'wait') { late += dt; if (!seen || fast) enter(); else if ((ready() && far(x, z)) || late > PATIENT) { mode = 'rise'; u = late = 0; close(true); } }
      if (mode === 'rise') { u += dt / UP; c = ease(u); if (u >= 1) { c = 1; mode = 'in'; } }
      if (mode === 'sink') { u += dt / DOWN; c = 1 - ease(u); if (u >= 1) leave(); }
      return back;
    },
    reset() { leave(); was = null; },
  };
}
