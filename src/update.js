// As the game opens: the update window (the iOS app) and the notices (everywhere), both set from the dashboard
// with no new build (supabase/migrations/20261214_notices.sql).
//  · update: when the App Store has a newer version than the one installed. app_config 'ios' says how:
//    force (a window that stays until the game is updated: the default), suggest (with a Later button) or off;
//    its `min` always forces versions below it. Only from what the App Store itself says is out (its public
//    lookup), so nobody is asked for an update that can't be had yet.
//  · notices: a window each, one after another, in their days; once per device unless set to repeat.
// No network, a slow answer or anything odd: the game goes on as it is.
import { isApp, APP_SCHEME } from './native.js';
import { t as tt, isKo } from './i18n.js';

const LOOKUP = `https://itunes.apple.com/lookup?bundleId=${APP_SCHEME}&country=kr`;
const SEEN = 'echo-notices-seen';
const VER_RE = /^\d{1,6}(\.\d{1,6}){0,3}$/;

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

/** the update rule from app_config 'ios' → { mode, min } (anything odd: force, no min) */
export function readRule(value) {
  const v = value && typeof value === 'object' ? value : {};
  return { mode: ['force', 'suggest', 'off'].includes(v.mode) ? v.mode : 'force', min: typeof v.min === 'string' && VER_RE.test(v.min) ? v.min : null };
}

/** what to show for an update: 'force' | 'suggest' | null */
export function updateWanted(installed, store, rule) {
  if (!store || !installed || compareVersions(store, installed) <= 0) return null; // (nothing newer out yet)
  if (rule.min && compareVersions(installed, rule.min) < 0 && compareVersions(store, rule.min) >= 0) return 'force';
  return rule.mode === 'off' ? null : rule.mode;
}

/** the notices this player gets now, oldest first: [{ id, title, body, update }] */
export function pickNotices(rows, { app, version, ko, seen, now = Date.now() }) {
  const out = [];
  for (const n of Array.isArray(rows) ? rows : []) {
    if (!n || !Number.isFinite(n.id) || n.active === false) continue;
    if (Date.parse(n.starts_at) > now || !(Date.parse(n.ends_at) > now)) continue;
    if (n.audience === 'app' && !app) continue;
    if (n.audience === 'web' && app) continue;
    if (n.below_version) { if (!app || !version || compareVersions(version, n.below_version) >= 0) continue; }
    if (!n.repeat && seen.includes(n.id)) continue;
    const title = String((ko ? n.title_ko || n.title_en : n.title_en || n.title_ko) || '').slice(0, 80);
    const body = String((ko ? n.body_ko || n.body_en : n.body_en || n.body_ko) || '').slice(0, 600);
    if (!title && !body) continue;
    out.push({ id: n.id, title, body, update: n.action === 'update' && app, at: Date.parse(n.starts_at) });
  }
  return out.sort((a, b) => a.at - b.at || a.id - b.id).slice(0, 3);
}

/* ---------- what the store, the dashboard and the app say ---------- */
async function getJson(url) {
  try {
    const { CapacitorHttp } = await import('@capacitor/core'); // (the app's own request: no browser rules on it)
    const res = await CapacitorHttp.get({ url, connectTimeout: 6000, readTimeout: 6000 });
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  } catch {
    try { const r = await fetch(url, { cache: 'no-store' }); return await r.json(); } catch { return null; }
  }
}
const storeInfo = async () => readLookup(await getJson(LOOKUP + '&t=' + Date.now()));
async function db() { try { return (await import('./supabase.js')).supabase; } catch { return null; } }
async function rule() {
  try { const s = await db(); const { data } = await s.from('app_config').select('value').eq('key', 'ios').maybeSingle(); return readRule(data && data.value); }
  catch { return readRule(null); }
}
async function liveNotices() {
  try {
    const s = await db(), now = new Date().toISOString();
    const { data, error } = await s.from('notices').select('id,title_ko,body_ko,title_en,body_en,audience,below_version,action,repeat,starts_at,ends_at,active')
      .eq('active', true).lte('starts_at', now).gt('ends_at', now).order('starts_at').limit(10);
    return error ? [] : data || [];
  } catch { return []; }
}
const seenList = () => { try { const a = JSON.parse(localStorage.getItem(SEEN) || '[]'); return Array.isArray(a) ? a.filter(Number.isFinite) : []; } catch { return []; } };
const markSeen = (id) => { try { localStorage.setItem(SEEN, JSON.stringify([...new Set([...seenList(), id])].slice(-50))); } catch { /* */ } };

/* ---------- the windows ---------- */
let open = null; // the window up now ('force' stays for good)
const queue = [];
function windowOf({ title, body, buttons, stays }) {
  const el = document.createElement('div');
  el.className = 'mustUpdate' + (stays ? ' stays' : '');
  if (stays) el.id = 'mustUpdate';
  el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = '<div class="mu-card"><h2></h2><p></p><div class="mu-btns"></div></div>';
  const h = el.querySelector('h2'), p = el.querySelector('p');
  if (title) h.textContent = title; else h.remove();
  if (body) p.textContent = body; else p.remove();
  const row = el.querySelector('.mu-btns');
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = b.label; if (b.quiet) btn.className = 'quiet';
    btn.addEventListener('click', b.go);
    row.appendChild(btn);
  }
  for (const k of ['pointerdown', 'touchstart', 'keydown', 'wheel']) el.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  return el;
}
function show(w) {
  if (open && open.stays) return; // (the update that stays: nothing over it, nothing after it)
  if (open) { if (w.stays) { open.el.remove(); open = null; } else { queue.push(w); return; } }
  const close = () => { if (open && open.el === el) { el.remove(); open = null; if (w.done) w.done(); const next = queue.shift(); if (next) show(next); } };
  const el = windowOf({ ...w, buttons: w.buttons.map((b) => ({ ...b, go: () => b.go(close) })) });
  open = { el, stays: !!w.stays };
  document.body.appendChild(el);
  const first = el.querySelector('button'); if (first) first.focus();
}
const toStore = (url) => () => { location.href = url; }; // (the app hands a page off its own to the App Store)

/** the app's version: what it told the page as it started (ios SceneDelegate.swift), else the App plugin's. (Apps up to 1.6.0 could be built
 *  without that plugin: they never knew their own version, and showed no update window) */
export function installedVersion(info, told = globalThis.ECHO_APP_VERSION) { return [told, info && info.version].find((v) => typeof v === 'string' && VER_RE.test(v)) || null; }

let asked = ''; // the store version already offered (Later): not again this run
let noticesDone = false;
async function check(App) {
  if (open && open.stays) return;
  const app = !!App;
  const [info, store, r] = app ? await Promise.all([Promise.resolve(App.getInfo && App.getInfo()).catch(() => null), storeInfo(), rule()]) : [null, null, null];
  const version = app ? installedVersion(info) : null;
  const want = app ? updateWanted(version, store && store.version, r) : null;
  if (want === 'force') {
    show({ stays: true, title: tt('A new version is out'), body: tt('Update the game to keep playing'), buttons: [{ label: tt('Update'), go: toStore(store.url) }] });
    return;
  }
  if (want === 'suggest' && asked !== store.version) {
    asked = store.version;
    show({ title: tt('A new version is out'), body: tt('Update for the newest of the game'), buttons: [{ label: tt('Later'), quiet: true, go: (close) => close() }, { label: tt('Update'), go: toStore(store.url) }] });
  }
  if (noticesDone) return; // (notices: once a run, as the game opens)
  noticesDone = true;
  for (const n of pickNotices(await liveNotices(), { app, version, ko: isKo, seen: seenList() })) {
    const buttons = [{ label: tt('OK'), quiet: n.update && !!store, go: (close) => close() }];
    if (n.update && store) buttons.push({ label: tt('Update'), go: toStore(store.url) });
    show({ title: n.title, body: n.body, buttons, done: () => markSeen(n.id) });
  }
}

/** as the game opens (and in the app, each time it comes back to the front, for the update) */
export function watchForUpdate() {
  if (typeof document === 'undefined') return;
  if (!isApp()) { check(null).catch(() => {}); return; }
  import('@capacitor/app').then(({ App }) => {
    check(App).catch(() => {});
    // (back at the front: the page's own word for it, that needs no plugin)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(App).catch(() => {}); });
  }).catch(() => { check(null).catch(() => {}); });
}
