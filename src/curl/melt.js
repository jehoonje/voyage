// One picture melting into the next (stay.js, at seven): the last one drawn is laid over the game for a moment, and fades. For when what is seen changes places
// while nothing should seem to: the same land, made anew a hand's breadth otherwise, or another land coming where this one was.
const FADE = 1100; // ms

export function createMelt(canvas) {
  let el = null, want = false, held = 0;
  return {
    /** the picture as it is, please. True once it lies there: now things may change */
    taken() { if (held) { held = 0; let n = 0; const go = () => { if (++n < 3) requestAnimationFrame(go); else { el.style.transition = `opacity ${FADE}ms ease-in-out`; el.style.opacity = '0'; setTimeout(() => { el.hidden = true; el.width = el.height = 1; }, FADE + 80); } }; requestAnimationFrame(go); return true; } want = true; return false; },
    /** right after a picture was drawn, while it can still be read */
    after(from) {
      if (!want) return; want = false; if (!el) { el = document.createElement('canvas'); el.id = 'curlMelt'; el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; canvas.after(el); }
      el.width = from.width; el.height = from.height; try { el.getContext('2d').drawImage(from, 0, 0); } catch { /* it just changes, then */ } el.style.transition = 'none'; el.style.opacity = '1'; el.hidden = false; held = 1;
    },
  };
}
