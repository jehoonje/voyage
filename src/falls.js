// Hard landings: falling from high without the grapple (off a cliff, a mountain top, letting go of the wing) lands
// you with a thud, and you are slow for a while (DAZE_SECS), quicker and quicker until you're yourself again.
// A drop no higher than your own jumps reach (and a bit; never less than 8 m) is nothing. A fall off a grapple
// wire (P.flung), onto water, or while the tour runs doesn't count.
export const DAZE_SECS = 5, DAZE_SLOW = 0.3; // s; how slow you are just after (share of your pace)
export const FALL_MIN = 20; // m

/** onHard(h): called on a hard landing, with how far you fell */
/** soft(): on feather shoes (folk/rewards.js) one lands lightly however far it was */
export function createFalls(P, onHard, soft = () => false) {
  let top = null, wire = false, wasAir = false, daze = 0;
  const hurtFrom = () => Math.max(FALL_MIN, (P.jumpReach || 0) + 2);
  return {
    get dazed() { return daze > 0; },
    /** your pace while dazed: DAZE_SLOW just after, back to 1 at the end, the last of it coming quickest */
    get pace() { return daze > 0 ? DAZE_SLOW + (1 - DAZE_SLOW) * (1 - daze / DAZE_SECS) ** 2 : 1; },
    /** how high a fall has to be to hurt, for you now */
    get hurtFrom() { return hurtFrom(); },
    /** the wing let go of up here: the fall starts now */
    startAt(y) { top = y; wire = false; wasAir = true; },
    /** each frame after physics.step. free: on foot under the physics (not on a wing, a ride, a wire); quiet: no harm (the tour) */
    update(dt, free, quiet = false) {
      if (daze > 0) daze = Math.max(0, daze - dt);
      if (!free || P.swim) { top = null; wire = false; wasAir = false; return false; }
      if (!P.grounded) {
        top = Math.max(top ?? P.y, P.y);
        if (P.flung) wire = true;
        wasAir = true;
        return false;
      }
      let hard = false;
      if (wasAir && top !== null && !wire && !quiet) {
        const h = top - P.y;
        if (h > hurtFrom() && !soft()) { daze = DAZE_SECS; hard = true; onHard(h); }
      }
      top = null; wire = false; wasAir = false;
      return hard;
    },
    reset() { top = null; wire = false; wasAir = false; daze = 0; },
  };
}
