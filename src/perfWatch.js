// ?perf: where the page's time goes outside the game's own frame. A phone showed frames 50 to 76 ms apart while the
// frame's own work (drawing included) took 13 to 23 ms (jehoon's bench, 12-28 15:32): the rest went to something
// else. Here every timer, interval, other frame callback and event handler the page sets up is timed, by where in the
// code it was set up (file and place in the built file, matched to the source afterwards), and perfHud shows the
// three that took most in the last second. Imported first of all in main.js so it sees what every module sets up.
// Off unless ?perf is on the address: nothing is wrapped then.
export const watch = { on: false, acc: new Map(), total: 0, rafs: 0, own: null, gap: 0 }; // own: the game's frame loop (main.js), not counted here
const ON = typeof location !== 'undefined' && /[?&]perf\b/.test(location.search) && typeof window !== 'undefined';
if (ON) {
  watch.on = true;
  // where a callback was set up: the first frame of the stack outside this file, as file:line:col
  // (the third place in the stack: this function, the wrapper that called it, then whoever set it up)
  const site = () => {
    const s = (new Error().stack || '').split('\n'); let n = 0;
    for (const l of s) { const m = /([\w.-]+\.js):(\d+):(\d+)/.exec(l); if (m && ++n === 3) return `${m[1].replace(/-[\w-]{6,}(?=\.js)/, '')}:${m[2]}:${m[3]}`; }
    return '?';
  };
  const time = (kind, where, f) => function (...a) {
    const t = performance.now();
    try { return f.apply(this, a); } finally { const d = performance.now() - t, k = kind + ' ' + where; watch.acc.set(k, (watch.acc.get(k) || 0) + d); watch.total += d; }
  };
  const st = window.setTimeout, si = window.setInterval, raf = window.requestAnimationFrame;
  // a probe every 8 ms (not timed itself): the longest it waited past its time since the last frame is how long the
  // page's thread was held by anything at all (our code, the browser's own work: a clean-up of memory, laying out the
  // page). A long frame with the thread free was held elsewhere: the graphics card, or the screen's compositing
  let probeAt = performance.now();
  (function probe() { const t = performance.now(), late = t - probeAt - 8; if (late > watch.gap) watch.gap = late; probeAt = t; st.call(window, probe, 8); })();
  window.setTimeout = function (f, ...a) { return typeof f === 'function' ? st.call(window, time('timeout', site(), f), ...a) : st.call(window, f, ...a); };
  window.setInterval = function (f, ...a) { return typeof f === 'function' ? si.call(window, time('every', site(), f), ...a) : si.call(window, f, ...a); };
  // every frame callback but the game's own (its time is the frame's work, shown apart)
  window.requestAnimationFrame = function (f) { watch.rafs++; return raf.call(window, f === watch.own || typeof f !== 'function' ? f : time('frame', site(), f)); };
  const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener, wrapped = new WeakMap();
  EventTarget.prototype.addEventListener = function (type, f, o) {
    if (typeof f !== 'function') return add.call(this, type, f, o);
    let m = wrapped.get(f); if (!m) { m = new Map(); wrapped.set(f, m); }
    let w = m.get(type); if (!w) { w = time(type, site(), f); m.set(type, w); }
    return add.call(this, type, w, o);
  };
  EventTarget.prototype.removeEventListener = function (type, f, o) { const m = typeof f === 'function' && wrapped.get(f); return rem.call(this, type, (m && m.get(type)) || f, o); };
}
/** the last second's busiest outside the frame: [total ms, [[where, ms], ...]], and starts the next second */
export function takeWatch(n = 3) {
  const rows = [...watch.acc].sort((a, b) => b[1] - a[1]).slice(0, n);
  const out = [watch.total, rows]; watch.acc.clear(); watch.total = 0; return out;
}
