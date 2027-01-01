// The waiting sheet (기다리는 화면): dark, and on it the game's own ECHO, drawn round as far as things have got, with not a word more (index.html
// #boot, opening.js). It is there from the page's very first paint, and comes back whenever something has to be made ready behind it: signing
// in, going into the world, over to somebody in the other one. Then it closes over the game as it opened the first time, the other way about:
// the dark comes in in slices, the mark on it, and once all is ready that is drawn to its end and the slices fall away.
// Each who needs it puts it up under a name of their own and takes that one down again; it goes once nobody holds it any more.
const root = typeof document === 'undefined' ? null : document.documentElement, held = new Map(); // who → { t, done }
let mark = null, phase = 'down', told = [], shut = [], beat = 0; // (the mark: opening.js; down | in | up | out; who waits for the sheet to be down, and who for it to be up)
const show = (v) => { if (!root) return; root.classList.toggle('hold', v); if (v) root.classList.remove('boot'); }; // (`boot`: the page's own, which goes by itself should the script never run)
const tick = () => { if (phase !== 'up' || !held.size) return; let k = 1; for (const { done } of held.values()) { let d = 0; try { d = done ? done() : 0; } catch { /* not yet there to be asked */ } k = Math.min(k, d); } if (mark.to) mark.to(k); };
const call = (l) => { for (const f of l.splice(0)) f(); };
function lay() {
  if (held.size && phase === 'down') {
    if (!mark) { show(true); phase = 'up'; call(shut); return; }
    phase = 'in'; const p = mark.cover(); show(true); Promise.race([p, sleep(2500)]).catch(() => {}).then(() => { phase = 'up'; call(shut); lay(); });
  } else if (!held.size && phase === 'up') {
    if (!mark) { down(); return; }
    phase = 'out'; Promise.race([mark.close(), sleep(4000)]).catch(() => {}).then(() => { const b = document.getElementById('boot'); if (!mark.soft) b.style.transition = 'none'; down(); void b.offsetWidth; b.style.transition = ''; });
  }
}
function down() { phase = 'down'; show(false); if (mark && !mark.soft) mark.clear(); call(told); lay(); }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const wait = {
  get on() { return held.size > 0; },
  /** it is to be seen, coming and going as well */
  get seen() { return phase !== 'down'; },
  has: (who) => held.has(who),
  /** most: ms, and then it goes whatever became of the one who put it up (an answer that never comes): nobody is left standing before it
   *  for good. done(): how much of what it waits for there is, 0 … 1 (the mark is drawn by it), or nothing where that cannot be told */
  raise(who, most = 45000, done = null) { const o = held.get(who); if (o) clearTimeout(o.t); held.set(who, { t: setTimeout(() => wait.drop(who), most), done }); lay(); },
  drop(who) { const o = held.get(who); if (!o) return; clearTimeout(o.t); held.delete(who); lay(); },
  /** the mark on the sheet. m: { cover(), close(): promises; to(k); clear(); soft: it only fades }. done: for who holds it already */
  bear(m, who, done) { mark = m; const o = held.get(who); if (o) o.done = done; clearInterval(beat); beat = setInterval(tick, 150); if (beat.unref) beat.unref(); tick(); },
  /** once the sheet lies over everything: only then may what is behind it be taken apart */
  covered: () => new Promise((r) => { if (phase === 'up') r(); else shut.push(r); }),
  /** once the sheet is down */
  gone: () => new Promise((r) => { if (!held.size && phase === 'down') r(); else told.push(r); }),
  /** once the page has drawn what it was last told (or a moment later, where nothing draws) */
  painted: () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))), sleep(400)]),
  /** until test() says so, or `most` ms. True if it did */
  async until(test, most) { const t0 = performance.now(); for (;;) { let ok = false; try { ok = test(); } catch { /* not yet there to be asked */ } if (ok) return true; if (performance.now() - t0 > most) return false; await sleep(50); } },
  /** until frames come evenly again (n in a row under `ms`), or `most` ms: a slow phone's never may */
  calm(n = 6, ms = 50, most = 2500) { return Promise.race([sleep(most), new Promise((r) => { let was = 0, k = 0; const f = (now) => { k = was && now - was < ms ? k + 1 : 0; was = now; if (k >= n) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); })]); },
};
