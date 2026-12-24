// The wheel: a round button up and to the left of Jump (four dots). Tapped, Travel · Ride · Make · Emote fly out of it,
// from the right, onto the places of the grapple, Jump, Run and the open place beside Run, and it turns into an ✕.
// One of the four tapped opens its menu as a tray along the bottom (#tray: all four menus are drawn in it).
//
// The menus themselves are still opened and closed by whoever owns them (main.js, vehicles.js), by their `hidden`.
// This only follows: whichever way a menu opens (a tap, a key) the tray's head and the ✕ come with it, and whichever
// way it closes, all of it is put away.
//
// body classes, for style.css:  wheel-open (the four are out) · wheel-closing (flying back) · tray-open (a menu is up)
export const TRAYS = { travelMenu: ['travelBtn', 'Travel'], rideMenu: ['rideBtn', 'Ride'], campMenu: ['campBtn', 'Make'], emoteMenu: ['emoteBtn', 'Emote'] };
const BACK_MS = 260; // style.css: the flight back

/**
 * What the wheel should do next (pure, so the tests can check it).
 * state: 'shut' | 'out' (the four are out) | 'tray'; ev: 'tap' the wheel, 'back' in the tray's head, 'menu' one opened,
 * 'none' the last one closed, 'away' a tap elsewhere. In the first-visit walk there is no wheel to go back to.
 */
export function wheelNext(state, ev, touring = false) {
  if (ev === 'menu') return 'tray';
  if (ev === 'tap') return state === 'shut' && !touring ? 'out' : 'shut';
  if (ev === 'back') return touring ? 'shut' : 'out';
  if (ev === 'none') return state === 'tray' ? 'shut' : state; // (out: gone back to the four on purpose)
  if (ev === 'away') return state === 'out' ? 'shut' : state; // (a tray's own menu closes itself, then 'none')
  return state;
}

export function createWheel({ tt, closeMenus, touring = () => false, onChange = () => {} }) {
  const $ = (id) => document.getElementById(id), body = document.body;
  const btn = $('wheelBtn'), tray = $('tray'), title = $('trayTitle'), back = $('trayBack');
  const menus = Object.keys(TRAYS).map($);
  let state = 'shut', timer = 0;

  function set(next) {
    if (next === state) return;
    const was = state; state = next;
    clearTimeout(timer);
    body.classList.remove('wheel-closing');
    body.classList.toggle('wheel-open', next === 'out');
    body.classList.toggle('tray-open', next === 'tray');
    if (next === 'shut' && was === 'out') { body.classList.add('wheel-closing'); timer = setTimeout(() => body.classList.remove('wheel-closing'), BACK_MS); }
    btn.setAttribute('aria-expanded', String(next !== 'shut'));
    btn.setAttribute('aria-label', tt(next === 'shut' ? 'Menu' : 'Close'));
    onChange(next);
  }
  const step = (ev) => set(wheelNext(state, ev, touring()));

  function follow() { // a menu opened or closed, by whatever way
    const up = menus.find((m) => !m.hidden);
    if (up) { tray.dataset.menu = up.id; title.textContent = tt(TRAYS[up.id][1]); title.dataset.ico = up.id; }
    if (tray.hidden !== !up) tray.hidden = !up; // (only when it changes: this very observer sees it)
    step(up ? 'menu' : 'none');
  }
  new MutationObserver(follow).observe(tray, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

  btn.addEventListener('click', (e) => { e.stopPropagation(); step('tap'); if (state === 'shut') closeMenus(); });
  back.addEventListener('click', (e) => { e.stopPropagation(); step('back'); closeMenus(); });
  const MINE = '#wheelBtn, #tray, #travelBtn, #rideBtn, #campBtn, #emoteBtn, #callBtn';
  addEventListener('pointerdown', (e) => { if (state === 'out' && !(e.target.closest && e.target.closest(MINE))) step('away'); }, true);
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && state !== 'shut') { step('tap'); set('shut'); closeMenus(); } });
  return { get state() { return state; }, close() { set('shut'); } };
}
