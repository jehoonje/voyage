// The language picker: a flag in the top corner of the start screens (the first-visit card and the sign-in
// card). Tap it and the two choices open just beneath; pick one and the page starts over in it.
import { LANGS, lang, setLang } from './i18n.js';

const FLAG = {
  // the Stars and Stripes, simplified for 20 px: seven stripes and a canton
  en: `<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/>${[0, 2, 4, 6, 8, 10, 12].map((i) => `<rect y="${(i * 20) / 13}" width="30" height="${20 / 13}" fill="#c4283a"/>`).join('')}<rect width="13" height="${(7 * 20) / 13}" fill="#2a3a7a"/></svg>`,
  // Taegukgi: the red-and-blue circle and the four trigrams, simplified for 20 px
  ko: `<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/>
    <g transform="translate(15 10) rotate(33.7)"><circle r="5" fill="#cd2e3a"/><path d="M-5 0a2.5 2.5 0 0 0 5 0a2.5 2.5 0 0 1 5 0a5 5 0 0 1-10 0z" fill="#0047a0"/></g>
    <g fill="#111">${[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([sx, sy]) => `<g transform="translate(${15 + sx * 9.2} ${10 + sy * 5.6}) rotate(${sx * sy > 0 ? 56.3 : -56.3})"><rect x="-2.2" y="-1.6" width="4.4" height=".75"/><rect x="-2.2" y="-.38" width="4.4" height=".75"/><rect x="-2.2" y=".85" width="4.4" height=".75"/></g>`).join('')}</g></svg>`,
};

export function createLangPicker() {
  const $ = (id) => document.getElementById(id);
  const root = $('langPick'), btn = $('langBtn'), list = $('langList');
  const cur = LANGS.find((l) => l.id === lang) || LANGS[0];
  $('langFlag').innerHTML = FLAG[cur.id];
  btn.title = cur.name; // the flag alone on screen; its name for a pointer that hovers
  list.innerHTML = LANGS.map((l) => `<button type="button" role="option" class="lang-opt" data-lang="${l.id}" aria-selected="${l.id === lang}">
      <span class="flag">${FLAG[l.id]}</span><span>${l.name}</span><svg class="chk" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5"/></svg></button>`).join('');

  const setOpen = (open) => { list.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(list.hidden); });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    setOpen(false);
    if (b.dataset.lang === lang) return;
    const fade = $('fade'); if (fade) fade.classList.add('on'); // a soft cut to the same screen, in the other language
    setTimeout(() => setLang(b.dataset.lang), 260);
  });
  addEventListener('pointerdown', (e) => { if (!list.hidden && !root.contains(e.target)) setOpen(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

  // only over the start screens: the first-visit card and the sign-in card
  const watch = () => {
    const show = !$('start').hidden || !$('tourIntro').hidden;
    root.hidden = !show;
    if (!show) setOpen(false);
  };
  const mo = new MutationObserver(watch);
  for (const id of ['start', 'tourIntro']) mo.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
  watch();
  return { refresh: watch };
}
