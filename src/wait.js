// The waiting sheet (기다리는 화면): dark, with rings going out from its middle and not a word on it (index.html #boot). It is there from the page's
// very first paint, and comes back whenever something has to be made ready behind it: signing in, going into the world. Each who needs
// it puts it up under a name of their own and takes that one down again; it goes once nobody holds it any more.
const root = typeof document === 'undefined' ? null : document.documentElement, held = new Map();
const lay = () => { if (!root) return; root.classList.toggle('hold', held.size > 0); if (held.size) root.classList.remove('boot'); }; // (`boot`: the page's own, which goes by itself should the script never run)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const wait = {
  get on() { return held.size > 0; },
  has: (who) => held.has(who),
  /** far: on the way to the other side of a sky lens (violet, as its own sheet is). most: ms, and then it goes whatever became of
   *  the one who put it up (an answer that never comes): nobody is left standing before it for good */
  raise(who, far = false, most = 45000) { clearTimeout(held.get(who)); held.set(who, setTimeout(() => wait.drop(who), most)); if (root) root.classList.toggle('hold-far', far); lay(); },
  drop(who) { clearTimeout(held.get(who)); held.delete(who); lay(); },
  /** once the page has drawn what it was last told (or a moment later, where nothing draws) */
  painted: () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))), sleep(400)]),
  /** until test() says so, or `most` ms. True if it did */
  async until(test, most) { const t0 = performance.now(); for (;;) { let ok = false; try { ok = test(); } catch { /* not yet there to be asked */ } if (ok) return true; if (performance.now() - t0 > most) return false; await sleep(50); } },
  /** until frames come evenly again (n in a row under `ms`), or `most` ms: a slow phone's never may */
  calm(n = 6, ms = 50, most = 2500) { return Promise.race([sleep(most), new Promise((r) => { let was = 0, k = 0; const f = (now) => { k = was && now - was < ms ? k + 1 : 0; was = now; if (k >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); })]); },
};
