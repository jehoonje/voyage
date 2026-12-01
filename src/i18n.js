// Two languages: English and Korean. The English text is the key; Korean comes from src/i18n/ko.js.
//   t('Unlocks at Lv.{n}', { n: 4 })  → 'Unlocks at Lv.4' / 'Lv.4에 열려요'
// The language is chosen once per page load (the flag on the start card saves a choice and reloads),
// so modules may translate while they set up. In HTML, data-i18n marks text to translate (its English
// text is the key), data-i18n-ph a placeholder and data-i18n-aria an aria-label.
import KO from './i18n/ko.js';

const KEY = 'voyage-lang';
export const LANGS = [
  { id: 'en', name: 'English' },
  { id: 'ko', name: '한국어' },
];

function initial() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null; // testing aid
  if (q === 'en' || q === 'ko') return q;
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'ko') return s; } catch { /* storage unavailable */ }
  const nav = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : [];
  return nav.some((l) => /^ko\b/i.test(l || '')) ? 'ko' : 'en';
}
export const lang = typeof window === 'undefined' ? 'en' : initial();
export const isKo = lang === 'ko';

const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined && v[k] !== null ? String(v[k]) : m)) : s);
/** the text in the current language, with {name} places filled from v */
export function t(s, v) {
  if (s === undefined || s === null) return '';
  return fill(isKo && KO[s] !== undefined ? KO[s] : s, v);
}
/** one of two forms by count: tn(n, '{n} explorer nearby', '{n} explorers nearby') */
export const tn = (n, one, many, v = {}) => t(n === 1 ? one : many, { n, ...v });

/** save a choice and start over in it */
export function setLang(id) {
  try { localStorage.setItem(KEY, id); } catch { /* storage unavailable */ }
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  location.replace(u.toString());
}

/** translate the marked HTML under root (once, at start) */
export function applyDom(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) {
    const key = el.dataset.i18n || el.textContent.trim();
    el.dataset.i18n = key;
    el.textContent = t(key);
  }
  for (const el of root.querySelectorAll('[data-i18n-ph]')) {
    const key = el.dataset.i18nPh || el.getAttribute('placeholder') || '';
    el.dataset.i18nPh = key; el.setAttribute('placeholder', t(key));
  }
  for (const el of root.querySelectorAll('[data-i18n-aria]')) {
    const key = el.dataset.i18nAria || el.getAttribute('aria-label') || '';
    el.dataset.i18nAria = key; el.setAttribute('aria-label', t(key));
  }
  document.title = t('The Unknown Continent');
}
