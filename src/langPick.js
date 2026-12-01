// The language picker: a flag in the top corner of the start screens (the first-visit card and the sign-in
// card). Tap it and the two choices open just beneath; pick one and the page starts over in it.
import { LANGS, lang, setLang } from './i18n.js';

const FLAG = {
  // the Stars and Stripes, simplified for 20 px: seven stripes and a canton
  en: `<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/>${[0, 2, 4, 6, 8, 10, 12].map((i) => `<rect y="${(i * 20) / 13}" width="30" height="${20 / 13}" fill="#c4283a"/>`).join('')}<rect width="13" height="${(7 * 20) / 13}" fill="#2a3a7a"/></svg>`,
  // Taegukgi to the official proportions (150×100): the circle half the height across, red over blue along the
  // top-left to bottom-right diagonal; trigrams half the circle long, bars 1/12 of it thick with 1/24 gaps,
  // a quarter of the circle out from its edge — 건 ☰ top-left, 감 ☵ top-right, 곤 ☷ bottom-right, 리 ☲ bottom-left
  ko: `<svg viewBox="0 0 150 100" aria-hidden="true"><rect width="150" height="100" fill="#fff"/><g transform="translate(75 50) rotate(33.69)"><circle r="25" fill="#cd2e3a"/><path d="M-25 0a12.5 12.5 0 0 0 25 0a12.5 12.5 0 0 1 25 0a25 25 0 0 1-50 0z" fill="#0047a0"/></g><g transform="translate(75 50)" fill="#000"><g transform="rotate(-56.31) translate(0 -45.833)"><rect x="-12.5" y="-8.333" width="25" height="4.167"/><rect x="-12.5" y="-2.083" width="25" height="4.167"/><rect x="-12.5" y="4.167" width="25" height="4.167"/></g><g transform="rotate(56.31) translate(0 -45.833)"><rect x="-12.5" y="-8.333" width="11.458" height="4.167"/><rect x="1.042" y="-8.333" width="11.458" height="4.167"/><rect x="-12.5" y="-2.083" width="25" height="4.167"/><rect x="-12.5" y="4.167" width="11.458" height="4.167"/><rect x="1.042" y="4.167" width="11.458" height="4.167"/></g><g transform="rotate(123.69) translate(0 -45.833)"><rect x="-12.5" y="-8.333" width="11.458" height="4.167"/><rect x="1.042" y="-8.333" width="11.458" height="4.167"/><rect x="-12.5" y="-2.083" width="11.458" height="4.167"/><rect x="1.042" y="-2.083" width="11.458" height="4.167"/><rect x="-12.5" y="4.167" width="11.458" height="4.167"/><rect x="1.042" y="4.167" width="11.458" height="4.167"/></g><g transform="rotate(-123.69) translate(0 -45.833)"><rect x="-12.5" y="-8.333" width="25" height="4.167"/><rect x="-12.5" y="-2.083" width="11.458" height="4.167"/><rect x="1.042" y="-2.083" width="11.458" height="4.167"/><rect x="-12.5" y="4.167" width="25" height="4.167"/></g></g></svg>`,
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
