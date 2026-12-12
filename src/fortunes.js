// A lucky letter: what a note in a glass bottle says. Twenty of today's fortunes, each drawn at random with a
// star rating, a lucky colour, a lucky number and a lucky place in the world, shown on a sheet of paper that
// unrolls in the middle of the screen (the bottles on the beach, and the ones other explorers set afloat).
export const FORTUNES = [
  'A small kindness you give today comes back twice by evening.',
  'Take the road you have been putting off. It is shorter than you think.',
  'An old friend is thinking of you. A short message will make their day.',
  'Luck hides near water today. Linger a little longer by the shore.',
  'What felt stuck starts to move. Keep going at your own pace.',
  'A pleasant surprise is coming your way, so keep your eyes open.',
  'Today rewards curiosity. Ask the question you were holding back.',
  'Rest is part of the journey. A quiet hour now saves a hard day later.',
  'Money comes in small streams today. Count the little wins.',
  'Someone admires how you handle things. Your calm is your strength.',
  'Try one new thing today, however small. It opens a door.',
  'Words land softly today. It is a good day to make up or say thanks.',
  'Your hunch is right. Trust the first answer that comes to you.',
  'A long wait is nearly over. Good news arrives within the week.',
  'Share a meal or a fire with someone today. Luck grows in company.',
  'Clear one small mess before evening, and your mind clears with it.',
  'A star is on your side tonight. Make a wish before you sleep.',
  'Slow down at the crossroads. The scenic way brings a lucky meeting.',
  'Your effort is quietly piling up. Soon it will show all at once.',
  'Laugh at something today. A light heart draws good things in.',
];
const COLORS = [['Sky blue', '#7cc4ef'], ['Coral', '#f08a73'], ['Forest green', '#4f9a5a'], ['Sunset orange', '#f2a23c'],
  ['Lavender', '#b49ae0'], ['Ivory', '#efe6cf'], ['Gold', '#e2b33c'], ['Navy', '#2f4f8a']];
const PLACES = ['By a campfire', 'On a beach', 'At a lookout', 'In a meadow', 'At an old ruin', 'On a mountaintop', 'In the forest', 'On the water'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
/** a fortune drawn at random: { text, stars (3–5), color: [name, css], number, place } */
export function drawFortune() {
  return { text: pick(FORTUNES), stars: 3 + Math.floor(Math.random() * 3), color: pick(COLORS), number: 1 + Math.floor(Math.random() * 99), place: pick(PLACES) };
}

/** the sheet of paper: show({ from }) — from: who set the bottle afloat (or nothing: the sea's own) */
export function createLetter({ tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s) } = {}) {
  if (typeof document === 'undefined') return { show() {}, get open() { return false; } };
  const el = document.createElement('div');
  el.id = 'letter'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ltTitle');
  el.innerHTML = `<div class="lt-paper">
    <small class="lt-k"></small>
    <h2 id="ltTitle"></h2>
    <p class="lt-note"></p>
    <p class="lt-orig" hidden></p>
    <p class="lt-sign"></p>
    <small class="lt-also"></small>
    <div class="lt-stars" aria-hidden="true"></div>
    <p class="lt-text"></p>
    <dl class="lt-lucky"><div><dt class="lt-c"></dt><dd><i class="lt-dot"></i><span class="lt-cv"></span></dd></div><div><dt class="lt-n"></dt><dd class="lt-nv"></dd></div><div><dt class="lt-p"></dt><dd class="lt-pv"></dd></div></dl>
    <p class="lt-from"></p>
    <button type="button" class="lt-close"></button>
    <button type="button" class="lt-about link" hidden></button>
  </div>`;
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s);
  let onClose = null;
  const close = () => { el.classList.remove('on'); setTimeout(() => { el.hidden = true; }, 260); if (onClose) { const f = onClose; onClose = null; f(); } };
  q('.lt-close').addEventListener('click', (e) => { e.stopPropagation(); close(); });
  let about = null;
  q('.lt-about').addEventListener('click', (e) => { e.stopPropagation(); const f = about; close(); if (f) f(); });
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  return {
    get open() { return !el.hidden; },
    /** from: a name, or '' (a bottle the sea brought); note: what they wrote; at: when you found it (a letter read
     *  again from the bag); then(): when it is put away */
    /** orig: the words as written, when note is the sea's translation of them; sea: the sea's own reply to yours */
    show({ from = '', note = '', orig = '', sea = false, fortune = drawFortune(), at = 0, then = null, about: aboutFn = null, aboutLabel = '' } = {}) {
      onClose = then;
      about = aboutFn; q('.lt-about').hidden = !aboutFn; q('.lt-about').textContent = aboutLabel; // someone's note: report it, or block them
      el.classList.toggle('has-note', !!note);
      q('.lt-k').textContent = note ? tt('A note in a bottle') : tt('A lucky letter');
      q('#ltTitle').textContent = sea ? tt('The sea wrote back') : note ? (from ? tt("{name}'s note", { name: from }) : tt("Someone's note")) : tt("Today's fortune");
      q('.lt-note').textContent = note;
      q('.lt-orig').hidden = !orig; q('.lt-orig').textContent = orig ? `${tt('As written')} · ${orig}` : '';
      q('.lt-sign').textContent = note && from ? `— ${from}` : '';
      q('.lt-also').textContent = note ? tt("And, folded inside, today's fortune") : '';
      q('.lt-stars').textContent = '★'.repeat(fortune.stars) + '☆'.repeat(5 - fortune.stars);
      q('.lt-stars').setAttribute('aria-label', tt('{n} of 5 stars', { n: fortune.stars }));
      q('.lt-text').textContent = tt(fortune.text);
      q('.lt-c').textContent = tt('Lucky colour'); q('.lt-cv').textContent = tt(fortune.color[0]); q('.lt-dot').style.background = fortune.color[1];
      q('.lt-n').textContent = tt('Lucky number'); q('.lt-nv').textContent = String(fortune.number);
      q('.lt-p').textContent = tt('Lucky place'); q('.lt-pv').textContent = tt(fortune.place);
      const when = at ? new Date(at).toLocaleDateString() : '';
      q('.lt-from').textContent = note ? (when ? tt('Found {date}', { date: when }) : '') : (from ? tt('— in a bottle {name} set afloat', { name: from }) : tt('— washed up by the sea')) + (when && !note ? ` · ${when}` : '');
      q('.lt-close').textContent = tt('Keep it');
      el.hidden = false; void el.offsetWidth; el.classList.add('on');
    },
  };
}
