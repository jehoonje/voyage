// Now and then, while you play, a line at the very top of the screen tells you about something you could do: small,
// pale, fading in and out on its own, never in the way. Every few minutes, a different one each time (round the whole
// list before any comes again); not during the first-visit walk, with the map open, at a menu or while a notice is up.
const NEW_TIPS = [
  'Tap another explorer to add them as a friend.',
  'By the sea, write a note, seal it in a bottle and let the waves carry it to someone.',
  'Bottles wash up on beaches. Open one for a note from another explorer and today’s fortune.',
  'At a camp telescope you can watch other explorers wandering far away.',
  'Rides that bump into each other bounce apart like bumper cars.',
  'The radio comes on when you ride. Tap the dial to change the station.',
  'Settings › Send a letter to the team: your idea flies off as a paper plane.',
  'Put up a sign with a few words. Everyone who passes can read it.',
  'Chop trees for wood, then build rafts, tents and more from the Make menu.',
  'Settings › Graphics › Low makes the game smoother on older phones.',
];
const FIRST = 90e3, EVERY = 150e3, HOLD = 7000;

export function createTips({ tt = (s) => s, lists = [], canShow = () => true }) {
  if (typeof document === 'undefined') return { update() {} };
  // only the short ones: two small lines at most up there
  const all = [...new Set([...lists.flat(), ...NEW_TIPS])].filter((k) => { const t = String(tt(k)); return t.length <= (/[가-힣]/.test(t) ? 52 : 96); });
  const el = document.createElement('div');
  el.id = 'gameTip'; el.setAttribute('aria-live', 'polite'); el.hidden = true;
  document.body.appendChild(el);
  let order = [], next = performance.now() + FIRST, hideAt = 0;
  const draw = () => {
    if (!order.length) { order = all.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
    return all[order.pop()];
  };
  /** clear of what is already at the top: below the radio's pill when it is showing, between the small map and the
   *  stats on a phone */
  function place() {
    const pill = document.getElementById('radioNow'), left = document.getElementById('leftStack'), stats = document.getElementById('stats');
    let top = 0, l = 12, r = innerWidth - 12;
    if (pill && !pill.hidden && !pill.classList.contains('gone') && pill.offsetWidth) top = pill.getBoundingClientRect().bottom + 6;
    else {
      if (left && left.offsetWidth) l = Math.max(l, left.getBoundingClientRect().right + 10);
      if (stats && stats.offsetWidth) r = Math.min(r, stats.getBoundingClientRect().left - 10);
      if (r - l < 150) { l = 12; r = innerWidth - 12; top = Math.max(left ? left.getBoundingClientRect().bottom : 0, stats ? stats.getBoundingClientRect().bottom : 0) + 6; }
    }
    el.style.top = top ? `${Math.round(top)}px` : '';
    el.style.left = `${Math.round(l)}px`; el.style.width = `${Math.round(r - l)}px`;
  }
  return {
    update() {
      const now = performance.now();
      if (hideAt && now > hideAt) { hideAt = 0; el.classList.remove('on'); setTimeout(() => { if (!el.classList.contains('on')) el.hidden = true; }, 900); }
      if (now < next || hideAt) return;
      if (!canShow()) { next = now + 8000; return; } // busy: try again a little later
      next = now + EVERY;
      el.textContent = tt(draw());
      el.hidden = false; place();
      void el.offsetWidth; el.classList.add('on');
      hideAt = now + HOLD;
    },
    /** testing aid */
    showNow() { next = 0; hideAt = 0; },
  };
}
export { NEW_TIPS };
