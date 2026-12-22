// The Book of the Listeners (듣는 사람들의 책): what the ones who lived here left of themselves, cut under the ruins'
// altars. Each page is a riddle, and each riddle leads to one of the treasures they hid (treasureList.js has the words
// and the places; treasures.js puts them in the world).
//
// Every altar you open for the first time gives the next page, whichever altar it is. How many you have is how many
// altars you have opened (progress.js keeps those with your account), so whoever had opened some before this finds their
// pages waiting. A page whose treasure you have found says so. Nothing hurries you: they have waited a while.
//
// The words are English in the list; the Korean is in i18n/ko.js, line for line, as with everything else.
import { TREASURES, TREASURE_IDS } from './treasureList.js';

/** the pages, in the book's order: [{ id (its treasure), title, riddle }] */
export const PAGES = TREASURE_IDS.map((id) => ({ id, title: TREASURES[id].title, riddle: TREASURES[id].riddle }));

/** found(): how many altars have been opened; has(id): is that treasure found; place(id): the name of the country it lies in; tt: words */
export function createSaga({ found, has = () => false, place = () => '', tt = (s) => s }) {
  const count = () => Math.max(0, Math.min(PAGES.length, found() | 0));
  return {
    get count() { return count(); },
    /** what you have of it, in order: [{ n (its number), title, text, done (its treasure's name, once found), treasure (id) }], in your language */
    list() { return PAGES.slice(0, count()).map((p, i) => ({ n: i + 1, title: tt(p.title), text: tt(p.riddle, { place: place(p.id) }), done: has(p.id) ? tt(TREASURES[p.id].name) : '', treasure: p.id })); },
  };
}

/** the page itself: words cut in dark stone, over the world. show(page, then) */
export function createPageView({ tt = (s) => s, total = PAGES.length } = {}) {
  if (typeof document === 'undefined') return { show() {}, get open() { return false; } };
  const el = document.createElement('div');
  el.id = 'page'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pgTitle');
  el.innerHTML = '<div class="pg-leaf"><svg class="pg-ring" viewBox="0 0 200 60" aria-hidden="true"><path d="M4 58A110 84 0 0 1 196 58"/><path d="M14 58A100 74 0 0 1 186 58"/><path d="M19 58A95 69 0 0 1 181 58"/><path d="M34 58A80 55 0 0 1 166 58"/><path d="M38 58A76 51 0 0 1 162 58"/></svg><small class="pg-n"></small><h2 id="pgTitle"></h2><div class="pg-text"></div><p class="pg-hint"></p><button type="button" class="pg-close"></button></div>';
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
      q('.pg-n').textContent = `${tt('The Book of the Listeners')} · ${page.n} / ${total}`;
      q('#pgTitle').textContent = page.title;
      const box = q('.pg-text'); box.replaceChildren();
      page.text.split('\n\n').forEach((para, i) => { const p = document.createElement('p'); p.textContent = para; p.style.animationDelay = `${0.35 + i * 0.9}s`; box.appendChild(p); });
      q('.pg-close').textContent = tt('Close');
      q('.pg-hint').textContent = page.done ? tt('Found: {what}', { what: page.done }) : tt('Call out near it and the treasure answers');
      el.classList.toggle('done', !!page.done);
      el.hidden = false; void el.offsetWidth; el.classList.add('on');
    },
  };
}
