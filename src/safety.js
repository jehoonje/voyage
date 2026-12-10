// Keeping it kind round here. Anything someone else put in the world (a sign, a note in a bottle, a player and
// their name) has an "About this" sheet: report it to the team, or block the person — their signs, bottles and
// character stop showing for you, and their asks (trade, friends) don't reach you.
//  · blocks are kept with your look (store 'mjdr-hero'.blocked, never sent to anyone), so they follow your account
//    to your other devices; a guest's last this trip
//  · reports go to the team's inbox (public.reports, read in the dashboard; a sign that three people report comes
//    down by itself). What you report is hidden for you at once.
import { supabase } from './supabase.js';
import { store } from './store.js';
import { shown } from './clean.js';

const KEY = 'mjdr-hero', HIDDEN = 'echo-hidden';
const REASONS = [['abuse', 'Insults or bullying'], ['sexual', 'Sexual content'], ['spam', 'Ads or spam'], ['other', 'Something else']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createSafety({ tt = (s) => s, toast = () => {}, accountOf = () => null } = {}) {
  const listeners = new Set();
  const changed = () => listeners.forEach((f) => { try { f(); } catch { /* a listener's own problem */ } });
  const list = () => { const t = store.get(KEY); return t && Array.isArray(t.blocked) ? t.blocked : []; };
  const save = (l) => { const t = store.get(KEY) || {}; store.set(KEY, { ...t, blocked: l.slice(-200) }); };
  let hidden = new Set();
  try { hidden = new Set(JSON.parse(localStorage.getItem(HIDDEN) || '[]')); } catch { /* none kept */ }
  const keepHidden = () => { try { localStorage.setItem(HIDDEN, JSON.stringify([...hidden].slice(-300))); } catch { /* not kept */ } };

  const isBlocked = (id) => !!id && list().some((b) => b.id === id);
  /** a player in the world (peer id): blocked by their account, or — a guest — as who they are this time */
  const peerBlocked = (peer) => !!peer && (isBlocked(accountOf(peer)) || isBlocked(peer));
  const whoOf = ({ owner, peer }) => owner || accountOf(peer) || peer || null;
  function block(id, name) {
    if (!id || isBlocked(id)) return;
    save([...list(), { id, name: String(name || '').slice(0, 24), at: Date.now() }]);
    changed();
  }
  function unblock(id) { save(list().filter((b) => b.id !== id)); changed(); }

  async function report({ kind, id = null, owner = null, name = '', body = '', reason = 'other' }) {
    const row = { kind, target_id: id ? String(id).slice(0, 80) : null, target_owner: owner || null, target_name: String(name || '').slice(0, 40) || null, body: String(body || '').slice(0, 400) || null, reason };
    try {
      const { error } = await supabase.from('reports').insert(row);
      if (!error) return true;
    } catch { /* the inbox below */ }
    // (before the reports table is there: into the team's letters, so it still reaches someone)
    try {
      const { error } = await supabase.from('feedback').insert({ kind: 'bug', body: `[report:${kind}/${reason}] ${row.target_name || ''} ${row.target_owner || ''} ${row.target_id || ''}\n${row.body || ''}`.slice(0, 1000) });
      return !error;
    } catch { return false; }
  }

  /* ---------- the sheet ---------- */
  let el = null, cur = null;
  function build() {
    el = document.createElement('div');
    el.id = 'ugc'; el.className = 'ask'; el.hidden = true;
    el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ugH');
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
    el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && el && !el.hidden) { e.stopPropagation(); close(); } }, true);
  }
  const KIND = { sign: 'A sign', bottle: 'A note in a bottle', player: 'A player', home: 'A home' };
  function paint(step = 'menu') {
    const c = cur, name = shown(c.name, tt('(hidden)')) || tt('Someone');
    const quote = c.body ? `<blockquote class="ug-q">${esc(shown(c.body, tt('(hidden for its words)')))}</blockquote>` : '';
    let acts;
    if (step === 'menu') {
      acts = `<div class="ug-acts">
        <button type="button" class="go ghost" data-u="report">${esc(tt('Report'))}</button>
        <button type="button" class="go danger" data-u="block"${whoOf(c) ? '' : ' disabled'}>${esc(tt('Block {name}', { name }))}</button>
        <button type="button" class="link" data-u="close">${esc(tt('Close'))}</button></div>`;
    } else if (step === 'why') {
      acts = `<p class="ug-sub">${esc(tt('What is wrong with it?'))}</p><div class="ug-why">${REASONS.map(([k, w]) => `<button type="button" data-why="${k}">${esc(tt(w))}</button>`).join('')}</div>
        <button type="button" class="link" data-u="menu">${esc(tt('Back'))}</button>`;
    } else if (step === 'sure') {
      acts = `<p class="ug-sub">${esc(tt('{name}’s signs, notes and character will no longer show for you, and their asks won’t reach you. You can undo it in Settings › My info.', { name }))}</p>
        <div class="ug-acts"><button type="button" class="go danger" data-u="blockYes">${esc(tt('Block'))}</button><button type="button" class="link" data-u="menu">${esc(tt('Cancel'))}</button></div>`;
    }
    el.innerHTML = `<div class="ask-box ug-box"><small class="ug-k">${esc(tt(KIND[c.kind] || 'About this'))}</small><h2 id="ugH">${esc(name)}</h2>${quote}${acts}</div>`;
    const first = el.querySelector('button:not([disabled])'); if (first) first.focus({ preventScroll: true });
  }
  async function onClick(e) {
    const b = e.target.closest('button'); if (!b || !cur) return;
    e.stopPropagation();
    const u = b.dataset.u, c = cur;
    if (u === 'close') close();
    else if (u === 'report') paint('why');
    else if (u === 'block') paint('sure');
    else if (u === 'menu') paint('menu');
    else if (u === 'blockYes') {
      block(whoOf(c), c.name);
      close();
      toast('Block', tt('{name} is blocked', { name: shown(c.name, tt('Someone')) || tt('Someone') }), tt('Undo it in Settings › My info'));
    } else if (b.dataset.why) {
      el.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      const ok = await report({ kind: c.kind, id: c.id, owner: c.owner || accountOf(c.peer), name: c.name, body: c.body, reason: b.dataset.why });
      if (c.id) { hidden.add(c.kind + ':' + c.id); keepHidden(); changed(); }
      close();
      toast('Report', ok ? tt('Thanks · the team will look at it') : tt("Couldn't send it · try again later"), ok ? tt('It is hidden for you now') : '');
    }
  }
  function open(c) {
    if (typeof document === 'undefined') return;
    if (!el) build();
    cur = c; el.hidden = false; paint('menu');
  }
  function close() { if (el) el.hidden = true; cur = null; }

  return {
    isBlocked, peerBlocked,
    /** something reported (and so hidden for you): kind 'sign' | 'bottle' …, its id */
    isHidden: (kind, id) => hidden.has(kind + ':' + id),
    block, unblock, report,
    get blocked() { return list(); },
    get open() { return !!el && !el.hidden; },
    /** the sheet: { kind, id?, owner? (account), peer? (in the world), name, body? } */
    about: open, close,
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  };
}
