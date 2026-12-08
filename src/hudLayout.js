// The top of the screen is shared: the character card (left), the map and bag buttons (right), and down the
// middle the place name and the first-visit walk's panel.
// Each middle piece keeps its own spot when there's room; on a narrow phone, where it would run into
// something, it drops to just below whatever it would touch. Measured, not guessed: the card grows
// with buff chips and the raft panel, and names are long or short.
const GAP = 6;
const ORDER = ['place', 'tour', 'compass']; // top to bottom, each clear of all before it
const FIXED = ['leftStack', 'stats', 'mapBtn', 'bagBtn', 'radioBtn', 'viewBtn', 'radioNow', 'tourSkip'];
const SETTLED = new Set(['radioNow']); // these move in by animation: measured where they come to rest, not mid-flight

function rectOf(el) {
  if (!el || el.hidden) return null;
  if (SETTLED.has(el.id)) {
    const w = el.offsetWidth, h = el.offsetHeight;
    return w > 0 && h > 0 ? { left: el.offsetLeft, right: el.offsetLeft + w, top: el.offsetTop, bottom: el.offsetTop + h, width: w, height: h } : null;
  }
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

export function createHudLayout() {
  const $ = (id) => document.getElementById(id);
  const els = ORDER.map((id) => [id, $(id)]).filter(([, el]) => el);
  let queued = false;

  // the bag sits under the ground figure by exactly the gap between the XP line and that figure
  function placeBag() {
    const bag = $('bagBtn'), xp = $('xptxt'), area = $('area'), radio = $('radioBtn'), view = $('viewBtn');
    if (!bag || !xp || !area) return;
    const a = area.getBoundingClientRect(), x = xp.getBoundingClientRect();
    if (!a.height || !x.height) return;
    bag.style.top = `${Math.round(a.bottom + Math.max(2, a.top - x.bottom))}px`;
    // the radio right under the bag — or, in the buggy's driver's seat (no bag, no figures), right under the gear
    const gear = $('setBtn'), seat = document.body.classList.contains('fpv') && !!gear;
    const over = (seat ? gear : bag).getBoundingClientRect();
    if (radio && over.height) radio.style.top = `${Math.round(over.bottom + (seat ? 12 : 8))}px`;
    // the buggy's view button: under the radio — except on a phone on its side behind the buggy, where a button more
    // down that column would push the place name into the buttons at the bottom: there it sits beside the radio
    if (view && radio) {
      const r = radio.getBoundingClientRect();
      if (r.height && !seat && innerHeight <= 500) { view.style.top = `${Math.round(r.top)}px`; view.style.right = `${Math.round(innerWidth - r.left + 8)}px`; }
      else if (r.height) { view.style.top = `${Math.round(r.bottom + 8)}px`; view.style.right = ''; }
    }
    // notices that sit at the side (while fishing) start below the last of the buttons on the right, never over them
    let low = 0;
    for (const id of ['stats', 'bagBtn', 'radioBtn', 'viewBtn']) { const e = $(id); if (!e || e.hidden) continue; const q = e.getBoundingClientRect(); if (q.height && q.right > innerWidth - 120) low = Math.max(low, q.bottom); }
    if (low) document.body.style.setProperty('--side-top', `${Math.round(low + 10)}px`);
  }

  function layout() {
    queued = false;
    placeBag();
    const taken = FIXED.map((id) => rectOf($(id))).filter(Boolean).map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
    for (const [, el] of els) {
      if (el.hidden || getComputedStyle(el).display === 'none') continue;
      el.style.top = ''; // its own spot first
      const r = rectOf(el);
      if (!r) continue;
      let top = r.top;
      for (let guard = 0; guard < 8; guard++) { // drop below anything it overlaps, until it overlaps nothing
        const hit = taken.find((o) => o.left < r.right + GAP && o.right > r.left - GAP && o.top < top + r.height + GAP && o.bottom > top - GAP);
        if (!hit) break;
        top = hit.bottom + GAP;
      }
      if (top !== r.top) el.style.top = `${Math.round(top)}px`;
      taken.push({ left: r.left, right: r.right, top, bottom: top + r.height });
    }
  }
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(layout); } };

  addEventListener('resize', request);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(request);
    for (const id of [...FIXED, ...ORDER]) { const el = $(id); if (el) ro.observe(el); }
  }
  // shown or hidden: lay out again (a change of size — a longer name, a new buff chip — is the ResizeObserver's)
  if (typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(request);
    for (const id of [...FIXED, ...ORDER]) { const el = $(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); }
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  request();
  return { request };
}
