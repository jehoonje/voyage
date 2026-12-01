// After the first-visit walk: what else is out there, as full-screen shots from the game itself
// (made by tools/showcase-shots.py), one after another like stories — tap the right side for the next,
// the left for the one before. The last one fades out onto the sign-in card.
import { t as tt } from './i18n.js';

export const SLIDES = [
  { id: 'together', kicker: 'You are not alone out here', title: 'Other explorers', text: 'Everyone nearby shares your world, name above their head. Wave, cheer or clap, and they often wave back.' },
  { id: 'fire', kicker: 'Pull up a log', title: 'Share a fire', text: 'Sit at anyone’s campfire. Cook your catch for a burst of speed, and travel between the camps you’ve made.' },
  { id: 'mine', kicker: 'Into the mountains', title: 'Mines and gear', text: 'Follow timbered tunnels into the rock for iron, copper, coal and crystal. Craft a pickaxe, a lantern, boots and a compass.' },
  { id: 'stars', kicker: 'When night falls', title: 'Read the sky', text: 'Pitch a tent to rest, set up a telescope, and find all eight constellations turning overhead.' },
  { id: 'ride', kicker: 'Go farther', title: 'Rides and rafts', text: 'The higher your level, the faster the rides you can call. Or lash logs into a raft and row down the river.' },
  { id: 'outdoors', kicker: 'Everything out here', title: 'Peaks, snow and sky', text: 'Climb the snowfields (find enough of them and you get crampons), camp on the snow, then run off a slope and paraglide down. Below, boats wait on the water.' },
  { id: 'ruins', kicker: 'Leave your mark', title: 'Ruins and first finds', text: 'Touch the runes in the order the altar shows. Reach a region before anyone else and your name stays on the map.' },
];
const DWELL = 8000; // ms on each slide before it moves on by itself (time to read the line and look at the shot)
const src = (id, land) => `/assets/showcase/${id}-${land ? 'l' : 'p'}.webp`;
const landscape = () => matchMedia('(orientation: landscape)').matches;

/** start fetching the shots for this screen's shape (during the walk, so they're there in time) */
export function preloadShowcase() {
  const land = landscape();
  for (const s of SLIDES) { const im = new Image(); im.decoding = 'async'; im.src = src(s.id, land); }
}

export function createShowcase({ onDone }) {
  const $ = (id) => document.getElementById(id);
  const root = $('show'), slidesEl = $('shSlides'), bars = $('shBars'), goBtn = $('shGo');
  slidesEl.innerHTML = SLIDES.map((s) => `<figure class="sh-slide" data-id="${s.id}">
      <picture><source media="(orientation: landscape)" srcset="${src(s.id, true)}"><img src="${src(s.id, false)}" alt="" decoding="async"></picture>
      <figcaption><small>${tt(s.kicker)}</small><h2>${tt(s.title)}</h2><p>${tt(s.text)}</p></figcaption>
    </figure>`).join('');
  bars.innerHTML = SLIDES.map(() => '<span><i></i></span>').join('');
  const slides = [...slidesEl.children], fills = [...bars.querySelectorAll('i')];
  let i = -1, timer = 0, open = false, closing = false;

  function show(k) {
    k = Math.max(0, Math.min(SLIDES.length - 1, k));
    i = k;
    slides.forEach((el, n) => el.classList.toggle('on', n === k));
    fills.forEach((f, n) => {
      f.style.transition = 'none';
      f.style.width = n < k ? '100%' : '0%';
      if (n === k) { void f.offsetWidth; f.style.transition = `width ${DWELL}ms linear`; f.style.width = '100%'; }
    });
    const last = k === SLIDES.length - 1;
    goBtn.hidden = !last;
    clearTimeout(timer);
    if (!last) timer = setTimeout(() => show(i + 1), DWELL);
  }

  function close() {
    if (!open || closing) return;
    closing = true; clearTimeout(timer);
    root.classList.add('out'); // the reel fades away onto the sign-in card
    onDone && onDone();
    setTimeout(() => { root.hidden = true; root.classList.remove('on', 'out'); open = false; closing = false; }, 1100);
  }

  $('shNext').addEventListener('click', () => { if (i < SLIDES.length - 1) show(i + 1); else close(); });
  $('shPrev').addEventListener('click', () => show(i - 1));
  $('shSkip').addEventListener('click', close);
  goBtn.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.code === 'ArrowRight' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); $('shNext').click(); }
    else if (e.code === 'ArrowLeft') show(i - 1);
    else if (e.code === 'Escape') close();
  });

  return {
    get open() { return open; },
    start() {
      open = true; root.hidden = false;
      requestAnimationFrame(() => { root.classList.add('on'); show(0); });
    },
  };
}
