// The Book of the Listeners (듣는 사람들의 책): who lived here, what they knew of the ring, and why the land is empty.
//
// Fourteen pages, cut under the ruins' altars; every altar you open for the first time gives the next one, whichever
// altar it is, so the story is read in its order. How many you have is how many altars you have opened (progress.js
// keeps those with your account), so whoever had opened some before this finds their pages waiting. Four more lines
// are written in the margins, in other hands: each comes of something met with, not found (kept on this device).
//
// It is there to be walked past. Nothing asks for it, nothing is gained by it but the reading. It does settle a few
// things the game had left lying about: why the runes go in their order and fall dark when they don't, what whales are
// doing over a hill, why one sock.
//
// The words here are English; the Korean is in i18n/ko.js, line for line, as with everything else.
export const PAGES = [
  ['The Ring', 'There is a ring in the sky. It is a thin disc of ice and dust, and they say that seen close it is cut all over with grooves.\n\nNo one has seen it close. We know all the same. In the evenings a sound comes out of it.'],
  ['The First Answer', 'The first to hear it was a child, who called her own name down the valley, and it came straight back. That much is only an echo, and everyone has had one.\n\nBut the next day, as the light went, with nobody calling, the name came back once more. It was yesterday\'s voice.'],
  ['Three Stones', 'So we stood stones. One mark for the low note, two for the middle, three for the high. Rung in their order, the ring leans in.\n\nOut of order, they go dark. They are not angry. They only want to hear it again from the beginning.'],
  ['Where the Water Was', 'The ring listened to the sea for far longer than it has listened to us, back when all these hills were under it. At sundown the whales go by at the height they swam then.\n\nThey don\'t know the water is gone. We met to talk over how to tell them, and in the end we agreed not to.'],
  ['What the Ring Cannot Write', 'Sound stays in the ring. Footsteps stay. Warmth does not.\n\nMy grandmother\'s voice comes every evening. That her hands were warm, only we know, and when we are gone it will not have happened.'],
  ['Things to Leave', 'So we agreed to put things under the altars. Nothing dear, someone said: the price of a thing gets talked about, and talk is kept.\n\nA cup with a name scratched in it. A sock. A stone with a smile. We chose what the ring could listen to all day and never understand.'],
  ['One Sock', 'Most of us thought both socks should go in. The woman who had knitted them shook her head. She would wear the other, she said, when she left.\n\nWherever the two of them ended up, they would both remember the same foot.'],
  ['The Die', 'There was a boy who lost every bet he made. His father cut him a die with a six on every face.\n\nHe went round beating the whole village with it, and the whole village failed to notice. Failing to notice makes no sound. That is why I am writing it down.'],
  ['Wet Clay', 'The day we laid the altar floor, the dog ran across it. Nobody said we should lay it again.\n\nHe died that winter. His feet still come running, about sundown. We wait and don\'t call him. If you call, your voice goes over the top of it, and the running stops.'],
  ['Not Enough Groove', 'It was somebody good at sums who found that the ring has an end. When the grooves are full, new sounds will be cut over old ones.\n\nFrom a certain evening there was one whale we could not hear. The market had been very loud that day.'],
  ['Learning to Be Quiet', 'We sewed cloth under our shoes and leather round our doors. We sang with our lips only. The children were best at it.\n\nAfter a month the whale came back. Everyone cried, and no one made a sound.'],
  ['Which Way We Went', 'For the old sounds to stay, it had to be quiet, and for it to be quiet we had to not be here. We would walk, each a different way.\n\nGo north and the ring sinks; go south and it climbs. We agreed to look up now and then, and guess by its height how far off the others were.'],
  ['The Empty Groove', 'While we walk away, empty track is being laid in the ring, with nothing on it. Some of us thought that a waste.\n\nBut leave land empty and someone comes. Their first step will sound very loud, I think.'],
  ['To Whoever Is Listening', 'If you are reading this, what is being written now is the sound of your feet.\n\nIf it gets too quiet, call down a valley. We left the stones standing so that something would answer. And go as far as you like. We left plenty of room.'],
];

/** the notes in the margins, in other people's hands: id → [title, words] */
export const MARGINS = {
  whale: ['In the margin, small', '"They went over again today. The light of the water was moving under their bellies. I had my head so far back that whoever was behind me put a hand to my shoulders to hold me up. I didn\'t turn round to see who."'],
  self: ['In the margin, in pencil', '"Met myself from yesterday. I was walking slower than I thought I did. Whatever I was looking at, I stopped and looked at it too. It was nothing much. I spent the whole evening on it."'],
  stone: ['In the margin, in a steady hand', '"Made it so the stones answer first. For a person to answer, a person would have to stay."'],
  far: ['On the back of the last page', '"The ring has come down by about two finger joints, so that is how far I am. Home is the way it goes up again. I have drawn it on my palm so as not to forget."'],
};

const KEY = 'echo-margins';
export function createSaga({ found = () => 0, store = null } = {}) {
  const st = store || { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* not kept */ } } };
  let margins = [];
  try { const v = JSON.parse(st.get() || '[]'); if (Array.isArray(v)) margins = v.filter((k) => MARGINS[k]); } catch { /* none yet */ }
  const count = () => Math.max(0, Math.min(PAGES.length, found() | 0));
  return {
    get count() { return count(); },
    get margins() { return margins; },
    /** what you have of it, in order: [{ n (its number; 0: a margin), title, text }] */
    list() { return [...PAGES.slice(0, count()).map(([title, text], i) => ({ n: i + 1, title, text })), ...margins.map((k) => ({ n: 0, title: MARGINS[k][0], text: MARGINS[k][1] }))]; },
    /** a note from the margins comes to light: it, or null when you had it already (or have no page to have margins) */
    margin(k) {
      if (!MARGINS[k] || margins.includes(k)) return null;
      margins.push(k); st.set(JSON.stringify(margins));
      return { n: 0, title: MARGINS[k][0], text: MARGINS[k][1] };
    },
  };
}

/** the page itself: words cut in dark stone, over the world. show(page, then) */
export function createPageView({ tt = (s) => s, total = PAGES.length } = {}) {
  if (typeof document === 'undefined') return { show() {}, get open() { return false; } };
  const el = document.createElement('div');
  el.id = 'page'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pgTitle');
  el.innerHTML = '<div class="pg-leaf"><svg class="pg-ring" viewBox="0 0 200 60" aria-hidden="true"><path d="M4 58A110 84 0 0 1 196 58"/><path d="M14 58A100 74 0 0 1 186 58"/><path d="M19 58A95 69 0 0 1 181 58"/><path d="M34 58A80 55 0 0 1 166 58"/><path d="M38 58A76 51 0 0 1 162 58"/></svg><small class="pg-n"></small><h2 id="pgTitle"></h2><div class="pg-text"></div><button type="button" class="pg-close"></button></div>';
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s);
  let then = null, t = 0;
  const close = () => { if (el.hidden) return; el.classList.remove('on'); clearTimeout(t); t = setTimeout(() => { el.hidden = true; }, 500); if (then) { const f = then; then = null; f(); } };
  q('.pg-close').addEventListener('click', (e) => { e.stopPropagation(); close(); });
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  addEventListener('keydown', (e) => { if (!el.hidden && (e.code === 'Escape' || e.code === 'KeyE')) { e.stopImmediatePropagation(); close(); } }, true);
  return {
    get open() { return !el.hidden; },
    close,
    show(page, after = null) {
      then = after; clearTimeout(t);
      q('.pg-n').textContent = page.n ? `${tt('The Book of the Listeners')} · ${page.n} / ${total}` : tt('The Book of the Listeners');
      q('#pgTitle').textContent = tt(page.title);
      const box = q('.pg-text'); box.replaceChildren();
      tt(page.text).split('\n\n').forEach((para, i) => { const p = document.createElement('p'); p.textContent = para; p.style.animationDelay = `${0.35 + i * 0.9}s`; box.appendChild(p); });
      q('.pg-close').textContent = tt('Close');
      el.classList.toggle('margin', !page.n);
      el.hidden = false; void el.offsetWidth; el.classList.add('on');
    },
  };
}
