// A moment of white (하얀 플래시): how one goes over into a land that curls up, and back. Everything on the screen but the picture
// itself goes first; then it turns white; in the white the lands change places; it clears, and only then do the buttons and the words
// come back. The same for every such land (roll/side.js). No three.js here.
//
//   const f = createFlash({ onStart });  f.start({ ready, act, done });  each frame f.tick(dt)
//   ready(): may the lands change now? asked each frame while it is all white; act(): change them; done(): all of it over
//   clear(): (may be left out) is the new land all there to be seen? The white stays till it is, up to LATE seconds, and through its first few pictures
export const HUSH = 0.16, GO = 0.2, HOLD = 0.1, COME = 0.85, BACK = 0.12, LATE = 4; // s: what lies on the screen fades, into the white, all white, out of it, a breath, the longest it waits

/** el: the white itself (made here, if there is a page) */
export function createFlash({ doc = typeof document !== 'undefined' ? document : null, onStart = () => {} } = {}) {
  const body = doc && doc.body; let el = null, mode = 'idle', t = 0, veil = 0, shown = -1, now = null, late = 0;
  if (body) { el = Object.assign(doc.createElement('div'), { id: 'rollVeil' }); el.hidden = true; body.appendChild(el); }
  const hush = (on) => { if (!body) return; body.classList.toggle('hushed', on); body.classList.toggle('unhush', !on); if (!on) setTimeout(() => body.classList.remove('unhush'), 700); };
  function paint() { const k = Math.max(0, Math.min(1, veil)); if (!el || Math.abs(k - shown) < 0.004) return; shown = k; el.hidden = k < 0.004; el.style.opacity = k.toFixed(3); }
  return {
    /** 'idle' | 'hush' (the screen is cleared) | 'close' (into the white, and all white) | 'open' (out of it) */
    get mode() { return mode; }, get veil() { return veil; }, get t() { return t; },
    /** going over, the lands not changed yet */
    get held() { return mode === 'hush' || mode === 'close'; }, get busy() { return mode !== 'idle'; },
    /** begin. at: 'white' starts out all white (the game opening inside) */
    start(o, at) { if (mode !== 'idle') return false; now = o; t = 0; hush(true); if (at === 'white') { mode = 'close'; veil = 1; } else { mode = 'hush'; onStart(); } paint(); return true; },
    tick(dt) {
      if (mode === 'idle') return; t += dt;
      if (mode === 'hush') { if (t >= HUSH) { mode = 'close'; t = 0; } }
      else if (mode === 'close') { veil = Math.min(1, veil + dt / GO); if (veil >= 1 && t > GO + HOLD * 0.5 && now.ready()) { now.act(); mode = 'open'; t = late = 0; } }
      else if (now.clear && late >= 0) { late += dt; t = 0; if (late > LATE || now.clear()) late = -1; }
      else { if (t > HOLD) veil = Math.max(0, veil - dt / COME); if (veil <= 0 && t > HOLD + COME + BACK) { const o = now; mode = 'idle'; now = null; hush(false); if (o.done) o.done(); } }
      paint();
    },
  };
}
