// In the iOS app: when the App Store has a newer version than the one installed, a window over everything that
// stays until the person updates (its one button opens the game's App Store page). Only in the app, and only
// from what the App Store itself says is out (its public lookup), so nobody is ever asked for an update that
// can't be had yet. No network, a slow answer or anything odd: the game goes on as it is.
import { isApp, APP_SCHEME } from './native.js';
import { t as tt } from './i18n.js';

const LOOKUP = `https://itunes.apple.com/lookup?bundleId=${APP_SCHEME}&country=kr`;

/** '1.10.2' vs '1.9' → 1 (a newer), 0 (the same), -1 (older); anything that isn't numbers → 0 */
export function compareVersions(a, b) {
  const pa = String(a || '').trim().split('.'), pb = String(b || '').trim().split('.');
  if (![...pa, ...pb].every((x) => /^\d{1,6}$/.test(x))) return 0;
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = Number(pa[i] || 0), y = Number(pb[i] || 0);
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

/** what the App Store says of the game: { version, url } | null */
export function readLookup(json) {
  const r = json && Array.isArray(json.results) ? json.results[0] : null;
  if (!r || typeof r.version !== 'string') return null;
  const url = typeof r.trackViewUrl === 'string' && /^https:\/\/apps\.apple\.com\//.test(r.trackViewUrl) ? r.trackViewUrl
    : Number.isFinite(r.trackId) ? `https://apps.apple.com/app/id${r.trackId}` : null;
  return url ? { version: r.version, url } : null;
}

async function storeInfo() {
  let json = null;
  try {
    const { CapacitorHttp } = await import('@capacitor/core'); // (the app's own request: no browser rules on it)
    const res = await CapacitorHttp.get({ url: LOOKUP + '&t=' + Date.now(), connectTimeout: 6000, readTimeout: 6000 });
    json = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  } catch {
    try { const r = await fetch(LOOKUP + '&t=' + Date.now(), { cache: 'no-store' }); json = await r.json(); } catch { return null; }
  }
  return readLookup(json);
}

let shown = false;
function block(url) {
  if (shown) return;
  shown = true;
  const el = document.createElement('div');
  el.id = 'mustUpdate';
  el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="mu-card"><h2></h2><p></p><button type="button"></button></div>`;
  el.querySelector('h2').textContent = tt('A new version is out');
  el.querySelector('p').textContent = tt('Update the game to keep playing');
  const btn = el.querySelector('button');
  btn.textContent = tt('Update');
  btn.addEventListener('click', () => { location.href = url; }); // (the app hands a page off its own to the App Store)
  for (const k of ['pointerdown', 'touchstart', 'keydown', 'wheel']) el.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  document.body.appendChild(el);
  btn.focus();
}

async function check(App) {
  if (shown) return;
  try {
    const [mine, store] = await Promise.all([App.getInfo(), storeInfo()]);
    if (store && mine && compareVersions(store.version, mine.version) > 0) block(store.url);
  } catch { /* the game goes on */ }
}

/** at launch, and each time the app comes back to the front */
export function watchForUpdate() {
  if (!isApp()) return;
  import('@capacitor/app').then(({ App }) => {
    check(App);
    App.addListener('resume', () => check(App));
  }).catch(() => {});
}
