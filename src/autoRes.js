/* automatic resolution: when frames run slow (a phone working hard), the scene is drawn at a little less than the
   screen's resolution and scaled up, step by step down to 65%; when there is room again it climbs back to full.
   A step at most every 1.5 s (down) or 4 s (up), so it never flickers between sizes.

   A phone can hold every page to 30 frames a second itself (iOS in Low Power Mode, or when it is hot). Then 33 ms
   is on time, not slow, and a smaller picture buys nothing: it only blurs. That shows itself: if the frames ran at
   ~33 ms at full size and still run at ~33 ms at the smallest size, with 42% of the pixels, the pixels were never
   the cost. From then the aim is 33 ms, and the picture climbs back to full; frames really slower than 33 ms still
   step it down. Frames at 60 again (the phone let go) end the hold. ?fps / the cool-phone switch (cap) set it outright. */
export const RES_MIN = 0.65;
export function createAutoRes({ setScale, cap = () => 0, max = 1 }) { // max: the most it climbs to (?sharp=90: 0.9, to try a phone at a little less than full)
  const st = { k: max, ms: 16.7, last: 0, slow: 0, quick: 0, held: 0, top: 0, floorT: 0, fast: 0, failK: 2, failWait: 30 };
  const aimOf = () => (cap() ? 1000 / cap() : st.held || 16.7);
  function tick(now, paused = false) {
    const dtm = st.last ? now - st.last : 16.7;
    st.last = now;
    if (dtm > 1000 || paused) return; // a pause (tab away, a dialog, ?bench measuring), not slowness
    const aim = aimOf();
    // A lone long frame among frames on time (the phone stopping a moment to put the picture on screen, with hardly
    // any work of ours in it: 0.12–0.15 s now and then) is not slowness a smaller picture would cure: left out of
    // the pace, so it neither steps the picture down nor keeps it from climbing back. Long frames one after another
    // (more than two) are slowness, and count.
    st.longRun = dtm > aim * 2.5 ? (st.longRun || 0) + 1 : 0;
    if (st.longRun && st.longRun <= 2) return;
    st.ms += (Math.min(dtm, 100) - st.ms) * 0.08;
    const s = dtm / 1000;
    // the phone's own hold, seen
    if (!cap()) {
      if (st.held) { st.fast = st.ms < 22 ? st.fast + s : 0; if (st.fast > 3) { st.held = 0; st.fast = 0; } }
      else if (st.k <= RES_MIN + 1e-6 && st.top) {
        st.floorT += s;
        if (st.floorT > 2.5) {
          if (st.top > 30 && st.top < 37.5 && Math.abs(st.ms - st.top) < st.top * 0.08) st.held = 1000 / 30;
          st.top = 0; st.floorT = 0;
        }
      }
    }
    const at30 = aim > 30; // (frames come only at 33 or 50 ms)
    st.slow = st.ms > aim * (at30 ? 1.2 : 1.44) ? st.slow + s : 0;
    st.quick = st.ms < aim * 1.11 ? st.quick + s : 0;
    if (st.slow > 1.5 && st.k > RES_MIN) {
      if (st.k >= max - 1e-6) { st.top = st.ms; st.floorT = 0; } // (the pace at full size, to compare at the smallest)
      if (at30) { if (st.k >= st.failK - 1e-6) st.failWait = Math.min(120, st.failWait * 2); st.failK = st.k; } // (too slow at this size: tried again later, each time later)
      st.k = Math.max(RES_MIN, +(st.k - 0.1).toFixed(2)); st.slow = 0; setScale(st.k);
    } else if (st.quick > 4 && st.k < max - 1e-6) {
      const up = Math.min(max, +(st.k + 0.1).toFixed(2));
      if (!at30 || up < st.failK - 1e-6 || st.quick > st.failWait) { st.k = up; st.quick = 0; setScale(st.k); }
    }
  }
  // a new pace asked for (the cool-phone switch): not slowness
  function repace() { st.ms = aimOf(); st.slow = st.quick = 0; st.failK = 2; st.failWait = 30; }
  return { st, tick, repace, aim: aimOf };
}
