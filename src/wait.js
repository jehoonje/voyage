// The waiting sheet (기다리는 화면): dark, with rings going out from its middle and not a word on it (index.html #boot). It is there from the page's
// very first paint, and comes back whenever something has to be made ready behind it: signing in, going into the world. Each who needs
// it puts it up under a name of their own and takes that one down again; it goes once nobody holds it any more.
const root = typeof document === 'undefined' ? null : document.documentElement, held = new Map();
let closing = null, going = null, told = []; // (the first opening's own way of going: opening.js; it, while it goes; who waits for the sheet to be down)
const lay = () => {
  if (!root) return; if (!held.size && closing) { const c = closing; closing = null; going = Promise.race([c.close(), sleep(4000)]).catch(() => {}).then(() => { const b = document.getElementById('boot'); b.style.transition = c.soft ? '' : 'none'; going = null; if (c.soft && !held.size) { lay(); setTimeout(c.clear, 600); return; } c.clear(); lay(); void b.offsetWidth; b.style.transition = ''; }); }
  const up = held.size > 0 || !!going; root.classList.toggle('hold', up); if (up) root.classList.remove('boot'); else { const l = told; told = []; for (const f of l) f(); }
}; // (`boot`: the page's own, which goes by itself should the script never run)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const wait = {
  get on() { return held.size > 0; },
  has: (who) => held.has(who),
  /** far: on the way to the other side of a sky lens (violet, as its own sheet is). most: ms, and then it goes whatever became of
   *  the one who put it up (an answer that never comes): nobody is left standing before it for good */
  raise(who, far = false, most = 45000) { clearTimeout(held.get(who)); held.set(who, setTimeout(() => wait.drop(who), most)); if (root) root.classList.toggle('hold-far', far); lay(); },
  drop(who) { clearTimeout(held.get(who)); held.delete(who); lay(); },
  /** c: { close(): a promise, clear(), soft: it only fades }: how the sheet goes the first time nobody holds it any more */
  first(c) { closing = c; },
  /** once the sheet is down */
  gone: () => new Promise((r) => { if (!held.size && !going) r(); else told.push(r); }),
  /** once the page has drawn what it was last told (or a moment later, where nothing draws) */
  painted: () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))), sleep(400)]),
  /** until test() says so, or `most` ms. True if it did */
  async until(test, most) { const t0 = performance.now(); for (;;) { let ok = false; try { ok = test(); } catch { /* not yet there to be asked */ } if (ok) return true; if (performance.now() - t0 > most) return false; await sleep(50); } },
  /** until frames come evenly again (n in a row under `ms`), or `most` ms: a slow phone's never may */
  calm(n = 6, ms = 50, most = 2500) { return Promise.race([sleep(most), new Promise((r) => { let was = 0, k = 0; const f = (now) => { k = was && now - was < ms ? k + 1 : 0; was = now; if (k >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); })]); },
};
