// Now and then, while you play, a line at the very top of the screen tells you about something you could do: small,
// pale, fading in and out on its own, never in the way. Said simply: what is worth trying, and what each level opens.
// Every few minutes, a different one each time (round the whole list before any comes again); not during the
// first-visit walk, with the map open, at a menu or while a notice is up.
const TIPS = [
  'Every new kind of land you step on raises your stats.',
  'The further you go, the more new abilities you will find.',
  'Tap the small map at the top left for the whole map. The places you found are on it.',
  'A "?" on the radar is a place you have not found yet.',
  'Climb a treehouse in the forest and you can see other explorers.',
  'Mushrooms and fruit in the forest raise your stats.',
  'Try a soak in a hot spring. You will feel good.',
  'Sit by a campfire to eat, rest and have fun. You will feel good.',
  'Make a tent and you can go back to it any time.',
  'Chop trees for wood, and make a raft or a tent from it.',
  'Some fish only bite at night, at dawn or in the rain.',
  'Dig ore in a mine and make better tools from it.',
  'Look for the constellations through a camp telescope at night.',
  'Tap another explorer to become friends.',
  'Put a note in a bottle by the sea and let it float. It will reach someone.',
  'Open a bottle washed up on the beach. There is a note and today’s fortune inside.',
  'Write a few words on a sign. Everyone who passes can read it.',
  'Rides that bump into each other bounce apart like bumper cars.',
  'The radio comes on when you ride. Tap the dial to change the station.',
  'You can send the team a note from Settings. It flies off as a paper plane.',
  'If the game stutters, set Graphics to Low in Settings.',
  // what each level opens, a line each
  'From Lv.2 you can fish by the water and ride a kick scooter.',
  'From Lv.4 you can ride a trail buggy.',
  'From Lv.5 you can build a rowboat.',
  'From Lv.6 you can ride a hovercraft and hunt in the hunting grounds.',
  'From Lv.7 you can build a motorboat.',
  'From Lv.8 you can paraglide from somewhere high.',
];
const FIRST = 90e3, EVERY = 150e3, HOLD = 7000;

export function createTips({ tt = (s) => s, canShow = () => true }) {
  if (typeof document === 'undefined') return { update() {} };
  const all = TIPS;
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
      // the top of the line level with the top of what stands either side (the small map, the clock)
      const tops = [left, stats].filter((e) => e && e.offsetWidth).map((e) => e.getBoundingClientRect().top);
      if (tops.length) top = Math.max(...tops) - 2; // (less the line's own half-leading, so the letters line up)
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
export { TIPS };
