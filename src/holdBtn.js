// A button that is on for as long as it is held (꾹 누르는 버튼). The finger that pressed it is the button's until it is lifted:
// it may roll or slide off, and other fingers may be on the stick and the view meanwhile. (The page must not take such a
// finger for a scroll or a pinch of its own, which ends it: style.css, touch-action.)
/** can(): is it a button of this kind just now; set(on) */
export function holdButton(el, can, set) {
  if (!el) return; let id = null; const off = (e) => { if (e.pointerId === id) { id = null; set(false); } };
  el.addEventListener('pointerdown', (e) => { if (!can()) return; e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch { /* synthetic */ } set(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, off);
  el.addEventListener('contextmenu', (e) => e.preventDefault()); // (a long press asks for nothing else)
}
