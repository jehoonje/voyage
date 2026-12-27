// Now and then, while you play, a line at the very top of the screen tells you about something you could do: small,
// pale, fading in and out on its own, never in the way. Said simply: what is worth trying, and what each level opens.
// Every few minutes, a different one each time (round the whole list before any comes again); not during the
// first-visit walk, with the map open, at a menu or while a notice is up.
const TIPS = [
  'New land you step on raises your stats.',
  'The further you go, the more you can do.',
  'Tap the small map for the whole map.',
  'A "?" on the radar: a place not found yet.',
  'From a treehouse you can see other players.',
  'Mushrooms and fruit raise your stats.',
  'Soak in a hot spring. You will feel good.',
  'Rest by a campfire. You will feel good.',
  'From a tent you can always find your way back.',
  'Wood makes rafts and tents.',
  'Some fish bite only at night or in the rain.',
  'The fish you catch change with the weather.',
  'Ore from mines makes better tools.',
  'At night, find the stars with a telescope.',
  'Tap another player to become friends.',
  'Float a note in a bottle out to sea.',
  'A bottle on the beach holds a note.',
  'Everyone can read the signs you put up.',
  'Rides that bump bounce apart.',
  'The radio comes on when you ride.',
  'Send us a note from Settings.',
  'Stuttering? Set Graphics to Low.',
  // what each level opens, a line each
  'Lv.2: fishing and a kick scooter.',
  'Someone at the plaza has a trail buggy for whoever helps them.',
  'Lv.5: build a rowboat.',
  'Lv.6: the hovercraft and hunting.',
  'Lv.7: build a motorboat.',
  'Lv.8: paragliding from up high.',
];
// (a tip a level brings by itself, firstTips.js, keeps out of here till the level after)
const FIRST = 90e3, EVERY = 150e3, HOLD = 7000;

export function createTips({ tt = (s) => s, canShow = () => true, may = () => true }) {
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
  const told = []; // lines to say first (tell)
  const pick = () => { if (told.length) return told.shift(); let s = draw(); for (let k = 0; k < all.length && !may(s); k++) s = draw(); return s; };
  /** clear of what is already at the top: below the radio's pill when it is showing, between the small map and the
   *  stats on a phone */
  function place() {
    const pill = document.getElementById('radioNow'), left = document.getElementById('leftStack'), stats = document.getElementById('stats');
    let top = 0, l = 12, r = innerWidth - 12;
    if (pill && !pill.hidden && !pill.classList.contains('gone') && pill.offsetWidth) top = pill.getBoundingClientRect().bottom + 6;
    else {
      // the letters' top level with the clock's ("AM 11:13", top right): the same glyph top, whatever the two sizes
      const clock = document.getElementById('clock');
      if (clock && clock.offsetWidth) {
        const cs = getComputedStyle(clock), ts = getComputedStyle(el);
        const lh = (c) => (parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.2);
        const glyph = clock.getBoundingClientRect().top + (lh(cs) - parseFloat(cs.fontSize)) / 2;
        top = glyph - (lh(ts) - parseFloat(ts.fontSize)) / 2 + 1.5; // (+1.5: the clock's display face sits its letters lower in the line)
      }
      // from over the round map's empty top-right corner to just short of the clock row
      const radar = document.getElementById('radar'), row = document.getElementById('clockRow');
      const lr = radar && radar.offsetWidth ? radar.getBoundingClientRect() : left && left.offsetWidth ? left.getBoundingClientRect() : null;
      if (lr) l = Math.max(l, lr.left + lr.width * 0.8);
      const rr = row && row.offsetWidth ? row.getBoundingClientRect() : stats && stats.offsetWidth ? stats.getBoundingClientRect() : null;
      if (rr) r = Math.min(r, rr.left - 8);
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
      el.textContent = tt(pick());
      el.hidden = false; place();
      void el.offsetWidth; el.classList.add('on');
      hideAt = now + HOLD;
    },
    /** say this one next, and before long */
    tell(line, soon = 20e3) { if (told.includes(line)) return; told.push(line); next = Math.min(next, Math.max(performance.now(), hideAt) + soon); },
    /** testing aid */
    showNow() { next = 0; hideAt = 0; },
  };
}
export { TIPS };
