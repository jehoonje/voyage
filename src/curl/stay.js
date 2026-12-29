// In the curled hills, and out of them (들어가고 나오기; jehoon, Dec 29: "어떠한 경우에도 조건외에는 말린상태가 풀려선 안돼"): who is in there, how far closed
// the land is, and the one or two moments of white it takes. No three.js here (tools/curl-test.mjs plays it through).
//
//   · from noon till seven everyone inside the edge (loop.js EDGE) is in it. Who is there at noon sees the land rise, by the shared clock;
//     who comes in, by whatever way and from whatever side, sees it all go white once (../flash.js) and stands in it, on the ground.
//   · it comes undone at seven, and for who goes out over the edge; for nothing else. Rooms, water, great heights, the game put away or
//     opened anew: one is still in it.
//   · walking on across the way one comes round to where one was: over the seam one's true place goes back a ring's length, unseen.
//   · at seven it lies down, by the clock. Who is by the seam, or has been round, has land before them that isn't there: for them it
//     turns white once more, and is flat.
import { NOON, SINKS, FLAT, UP, DOWN, isUp } from './hours.js';
import { LOOP, J, EDGE, along, choose, suits, lay, close, round, inside, reach } from './loop.js';

const DAY = 960, LONG = 9; // s: a day; the longest it stays white, whatever is not ready yet
export const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };

/** land(x, z): the true ground; ready(): is all there that is seen in there?; settled(): and all that is seen flat again?; d: what it asks of the game (main.js) */
export function createStay({ C, land, flash, ready, settled, d }) {
  let mode = 'out', c = 0, was = null, px = NaN, pz = 0, waited = 0, turned = false, thrown = false; // mode: out | rise | in | sink
  const far = (x, z) => { const u = along(x, z); return u >= J - 60 && u <= LOOP.C - J + 60; };
  const enter = () => { mode = 'in'; c = 1; close(true); d.land(); }, leave = () => { mode = 'out'; c = 0; close(false); };
  /** one moment of white, and in it `turn` */
  function white(turn, then, start) {
    if (flash.busy) return; waited = 0; turned = false;
    flash.start({ ready: () => { if (!turned) { if (turn === enter && !ready() && waited < LONG) return false; turned = true; waited = 0; turn(); return false; } return then() || waited > 3; }, act() {}, done() {} }, start);
  }
  return {
    get mode() { return mode; }, get c() { return c; }, get held() { return flash.held; }, get in() { return mode !== 'out'; }, get closed() { return mode === 'in'; },
    /** its stretch laid out for who is there or on the way there */
    plan(x, z) { if (mode === 'out' && !flash.busy && (!LOOP.set || !suits(x, z))) lay(choose(land, x, z, C)); },
    /** is there a way over the edge just now that turns it white? */
    open: (tod) => mode === 'in' || (mode === 'out' && isUp(tod)),
    /** one frame. (x, z): one's true place; tod: the shared hour; seen: one sees the land (not in a room with walls of its own); may: nothing else has one (the
     *  first walk, a tornado); fast: (testing) no white. Returns [dx, dz] when one is put back a ring's length, or null */
    step(dt, x, z, tod, seen, may, fast = false) {
      waited += dt; flash.tick(dt); const here = inside(x, z), up = isUp(tod), first = was === null, gone = first ? 0 : Math.hypot(x - px, z - pz), w = was || { here: false, up }; px = x; pz = z; was = { here, up }; let back = null;
      const over = (turn, then, start) => (seen && !fast ? white(turn, then, start) : (turn(), undefined));
      if (gone > 300 && mode === 'out') thrown = true;
      if (flash.busy && mode === 'out') { if (!here) return null; } // (on the way in)
      else if (mode === 'out') {
        if (up && here && may) {
          if (w.here && !w.up && !first && seen && !fast && tod < NOON + 3 / DAY && ready() && far(x, z) && !d.aloft()) { mode = 'rise'; close(true); }
          else if (!fast || ready()) over(enter, () => true, first || thrown ? 'white' : undefined);
        }
        else thrown = false;
      } else if (gone > 300) { // (elsewhere all at once: home, to a friend, carried off)
        if (!here) leave(); else { leave(); was.here = false; thrown = true; }
      } else if (w.here && !here && gone < 60 && mode !== 'sink') { over(leave, settled); }
      else if (!here && reach(x, z) > EDGE + 420) leave();
      else if (mode === 'rise' || mode === 'in') {
        if (!up) { if (tod < SINKS || tod > FLAT) leave(); else if (!LOOP.lap && far(x, z)) mode = 'sink'; else over(leave, settled); }
        else if (mode === 'rise') { c = ease((tod - NOON) * DAY / UP); if (c >= 1) { c = 1; mode = 'in'; } }
        else if (seen) { const u = along(x, z); if (u < -0.5 || u > LOOP.C + 0.5) { back = round(u < 0 ? -1 : 1); px += back[0]; pz += back[1]; was.here = inside(px, pz); } }
      }
      if (mode === 'sink') { c = 1 - ease((tod - SINKS) * DAY / DOWN); if (tod >= FLAT || tod < SINKS) leave(); }
      return back;
    },
    reset() { leave(); was = null; },
  };
}
