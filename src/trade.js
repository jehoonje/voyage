// Bartering with another player standing near you, and the card that opens when you tap a player's name.
//
// The card: their name, and two buttons — befriend them (friends.js) and ask to trade.
// The trade: one asks, the other accepts (askbar.js); then both see the same window — what you give, what you get,
// and your bag to put things up from. Changing either side takes back both "ready"s. When both are ready on the
// very same two lists, each side hands over its part and takes the other's, and says so ("done"); a "done" that
// arrives while you were ready on the same lists completes your side too, so one lost message doesn't strand it.
// Everything goes player to player over the cell you both stand in (net.js direct words); walk apart and it's off.
//
// Without a page (the tests) the same object runs the protocol with no window.

const NEAR = 30, APART = 42, ASK_SECS = 30, READY_EVERY = 2, GONE_AFTER = 8, MAX_KINDS = 12, MAX_N = 999;
const SID_RE = /^[a-z0-9]{4,16}$/;
const keyOf = (o) => Object.keys(o).filter((k) => o[k] > 0).sort().map((k) => `${k}:${o[k]}`).join(',');
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * net: { direct(to, k, d), peerAt(id) → { name, x, z } | null }
 * progress: { count(id), takeItem(id, n), addItem(id, n), slots() → { used, max } }
 * items: ITEMS (what can change hands, and how each looks); me() → { x, z }
 * ask: askbar.show; toast(kind, title, text); onTraded() after a trade (save)
 */
import { buzz } from './haptics.js';
export function createTrade({ net, progress, items, me, tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s), toast = () => {}, ask = () => () => {}, onTraded = () => {} }) {
  let st = null, withdrawAsk = null;
  const ui = typeof document === 'undefined' ? null : buildWindow();

  const dist = (at) => { const p = me(); return Math.hypot(at.x - p.x, at.z - p.z); };
  const sid = () => Math.random().toString(36).slice(2, 10).padEnd(6, '0');
  const say = (k, d = {}) => { if (st) net.direct(st.peer, k, { sid: st.sid, ...d }); };
  const clean = (o) => { // an offer that came over the wire: only things that exist, in sane numbers
    const out = {};
    if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
    for (const [id, n] of Object.entries(o).slice(0, MAX_KINDS)) {
      if (!Object.prototype.hasOwnProperty.call(items, id)) continue;
      const v = Math.floor(Number(n));
      if (v >= 1 && v <= MAX_N) out[id] = v;
    }
    return out;
  };

  /** room in the bag for what you would get, once what you give has gone */
  function roomFor(give, get) {
    const s = progress.slots();
    let used = s.used;
    for (const [id, n] of Object.entries(give)) if (!items[id].free && progress.count(id) <= n) used--;
    for (const id of Object.keys(get)) if (!items[id].free && (progress.count(id) - (give[id] || 0)) <= 0) used++;
    return used <= s.max;
  }
  const agreed = () => st && st.myReady && st.theirReady && st.theirReady.on
    && st.theirReady.mine === keyOf(st.theirs) && st.theirReady.theirs === keyOf(st.mine);

  function sendReady() { say('ready', { on: !!st.myReady, mine: keyOf(st.mine), theirs: keyOf(st.theirs) }); st.readyAt = 0; }
  function unready() { if (st.myReady) { st.myReady = false; } sendReady(); }

  function open(peer, name, theSid) {
    st = { sid: theSid, peer, name, phase: 'open', mine: {}, theirs: {}, myReady: false, theirReady: null, done: false, missing: 0, readyAt: 0, askT: 0 };
    render();
  }
  function end(why, quiet = false) {
    if (!st) return;
    const name = st.name, wasOpen = st.phase === 'open' && !st.done;
    if (why !== 'theirs') say('bye');
    st = null;
    render();
    if (quiet || !why) return;
    const msg = {
      gone: tt('{name} is gone', { name }), far: tt('You walked apart from {name}', { name }), theirs: tt('{name} closed the trade', { name }),
      noAnswer: tt('{name} did not answer', { name }), cancel: wasOpen ? tt('Trade called off') : tt('Request taken back'), room: tt('No room in your bag for all of that'),
      short: tt('You no longer have all you offered'),
    }[why];
    if (msg) toast('Trade', msg, '');
  }
  /** hand over your part and take theirs (once) */
  function execute() {
    if (!st || st.done) return;
    for (const [id, n] of Object.entries(st.mine)) if (progress.count(id) < n) { end('short'); return; }
    if (!roomFor(st.mine, st.theirs)) { end('room'); return; }
    for (const [id, n] of Object.entries(st.mine)) progress.takeItem(id, n);
    for (const [id, n] of Object.entries(st.theirs)) progress.addItem(id, n);
    st.done = true;
    const doneMsg = { sid: st.sid, mine: keyOf(st.mine), theirs: keyOf(st.theirs) }, to = st.peer;
    net.direct(to, 'done', doneMsg);
    for (const ms of [500, 1100]) setTimeout(() => net.direct(to, 'done', doneMsg), ms); // said again, in case it went astray
    const got = Object.entries(st.theirs).map(([id, n]) => `${tt(items[id].name)} ×${n}`).join(', ');
    buzz('success');
    toast('Trade', tt('Traded with {name}', { name: st.name }), got ? tt('You got {what}', { what: got }) : tt('A gift, given'));
    try { onTraded(); } catch { /* the saver's own problem */ }
    render();
    const was = st;
    setTimeout(() => { if (st === was) { st = null; render(); } }, 1400);
  }

  /* ---------- words from the other player ---------- */
  function hear(e) {
    const d = e.d || {}, theSid = typeof d.sid === 'string' && SID_RE.test(d.sid) ? d.sid : null;
    if (!theSid) return;
    if (e.k === 'ask') {
      if (st) { net.direct(e.from, 'no', { sid: theSid, busy: 1 }); return; }
      const at = net.peerAt(e.from);
      if (!at || dist(at) > APART) return;
      if (withdrawAsk) withdrawAsk();
      withdrawAsk = ask({
        key: 'trade:' + e.from, text: tt('{name} wants to trade', { name: e.name }), sub: tt('Swap things from your bags, face to face'),
        yesLabel: tt('Trade'), noLabel: tt('No thanks'), secs: ASK_SECS,
        yes: () => { withdrawAsk = null; if (st) { net.direct(e.from, 'no', { sid: theSid, busy: 1 }); return; } net.direct(e.from, 'yes', { sid: theSid }); open(e.from, e.name, theSid); },
        no: () => { withdrawAsk = null; net.direct(e.from, 'no', { sid: theSid }); },
      });
      pendingAsk = { from: e.from, sid: theSid };
      return;
    }
    if (e.k === 'bye' && pendingAsk && pendingAsk.from === e.from && pendingAsk.sid === theSid && withdrawAsk) { withdrawAsk(); withdrawAsk = null; pendingAsk = null; return; }
    if (!st || e.from !== st.peer || theSid !== st.sid) return;
    if (e.k === 'yes' && st.phase === 'asking') { st.phase = 'open'; render(); return; }
    if (e.k === 'no' && st.phase === 'asking') { const name = st.name; st = null; render(); toast('Trade', d.busy ? tt('{name} is busy trading', { name }) : tt('{name} said no', { name }), ''); return; }
    if (st.phase !== 'open') return;
    if (e.k === 'bye') { if (!st.done) end('theirs'); return; }
    if (st.done) return;
    if (e.k === 'offer') { st.theirs = clean(d.items); st.theirReady = null; unready(); render(); return; }
    if (e.k === 'ready') { st.theirReady = { on: !!d.on, mine: String(d.mine || ''), theirs: String(d.theirs || '') }; if (agreed()) execute(); render(); return; }
    if (e.k === 'done') { // they have handed over: if we were both ready on these very lists, finish our side too
      if (st.myReady && String(d.mine || '') === keyOf(st.theirs) && String(d.theirs || '') === keyOf(st.mine)) execute();
    }
  }
  let pendingAsk = null;

  /* ---------- your side ---------- */
  function request(peer) {
    if (st) { toast('Trade', tt('Finish the trade you are in first'), ''); return false; }
    const at = net.peerAt(peer);
    if (!at) return false;
    if (dist(at) > NEAR) { toast('Trade', tt('Walk up to {name} to trade', { name: at.name }), ''); return false; }
    st = { sid: sid(), peer, name: at.name, phase: 'asking', mine: {}, theirs: {}, myReady: false, theirReady: null, done: false, missing: 0, readyAt: 0, askT: 0 };
    net.direct(peer, 'ask', { sid: st.sid });
    toast('Trade', tt('Asked {name} to trade', { name: at.name }), tt('Waiting for an answer'));
    render();
    return true;
  }
  function put(id, n) { // how many of a thing you offer (0 takes it back)
    if (!st || st.phase !== 'open' || st.done || !items[id]) return;
    const v = Math.max(0, Math.min(progress.count(id), Math.floor(n)));
    if (v) st.mine[id] = v; else delete st.mine[id];
    if (Object.keys(st.mine).length > MAX_KINDS) { delete st.mine[id]; return; }
    say('offer', { items: st.mine });
    unready();
    render();
  }
  function ready(on = !(st && st.myReady)) {
    if (!st || st.phase !== 'open' || st.done) return;
    if (on && !roomFor(st.mine, st.theirs)) { st.note = tt('No room in your bag for all of that'); render(); return; }
    st.myReady = !!on; st.note = '';
    sendReady();
    if (agreed()) execute();
    render();
  }

  /** every frame: still close? still there? (and a "ready" said again now and then, in case one went astray) */
  function update(dt) {
    if (!st) return;
    if (st.phase === 'asking') { st.askT += dt; if (st.askT > ASK_SECS + 2) end('noAnswer'); return; }
    if (st.done) return;
    const at = net.peerAt(st.peer);
    if (!at) { st.missing += dt; if (st.missing > GONE_AFTER) end('gone'); return; }
    st.missing = 0;
    if (dist(at) > APART) { end('far'); return; }
    if (st.myReady && (st.readyAt += dt) > READY_EVERY) sendReady();
  }

  /* ---------- the window ---------- */
  function buildWindow() {
    const el = document.createElement('div');
    el.id = 'trade'; el.hidden = true; el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="tr-head"><b class="tr-title"></b><button type="button" class="tr-x close-x" aria-label="${esc(tt('Close'))}">✕</button></div>
      <div class="tr-cols">
        <section class="tr-side"><h4>${esc(tt('You give'))}<em class="tr-ok tr-mine-ok"></em></h4><ul class="tr-offer tr-mine"></ul></section>
        <span class="tr-swap" aria-hidden="true">⇄</span>
        <section class="tr-side"><h4>${esc(tt('You get'))}<em class="tr-ok tr-their-ok"></em></h4><ul class="tr-offer tr-theirs"></ul></section>
      </div>
      <h4 class="tr-bag-h">${esc(tt('Your bag · tap to put up'))}</h4>
      <ul class="tr-bag"></ul>
      <div class="tr-foot"><small class="tr-note"></small><button type="button" class="tr-go"></button></div>`;
    document.body.appendChild(el);
    el.querySelector('.tr-x').addEventListener('click', () => end('cancel'));
    el.querySelector('.tr-go').addEventListener('click', () => ready());
    el.querySelector('.tr-bag').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b && st) put(b.dataset.id, (st.mine[b.dataset.id] || 0) + 1); });
    el.querySelector('.tr-mine').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b && st) put(b.dataset.id, (st.mine[b.dataset.id] || 0) - 1); });
    return el;
  }
  const chip = (id, n, tap) => `<li${tap ? ` data-id="${esc(id)}" role="button" tabindex="0"` : ''}><span class="ico">${items[id].icon || ''}</span><b>${esc(tt(items[id].name))}</b><i>×${n}</i></li>`;
  function render() {
    if (!ui) return;
    const show = !!st && st.phase === 'open';
    ui.hidden = !show;
    document.body.classList.toggle('trading', show);
    if (!show) return;
    ui.querySelector('.tr-title').textContent = tt('Trade with {name}', { name: st.name });
    const mine = Object.entries(st.mine), theirs = Object.entries(st.theirs);
    ui.querySelector('.tr-mine').innerHTML = mine.length ? mine.map(([id, n]) => chip(id, n, true)).join('') : `<li class="none">${esc(tt('Nothing yet'))}</li>`;
    ui.querySelector('.tr-theirs').innerHTML = theirs.length ? theirs.map(([id, n]) => chip(id, n, false)).join('') : `<li class="none">${esc(tt('Nothing yet'))}</li>`;
    const theyOk = st.theirReady && st.theirReady.on && st.theirReady.mine === keyOf(st.theirs) && st.theirReady.theirs === keyOf(st.mine);
    ui.querySelector('.tr-mine-ok').textContent = st.myReady ? '✓' : '';
    ui.querySelector('.tr-their-ok').textContent = theyOk ? '✓' : '';
    const bag = Object.keys(items).filter((id) => progress.count(id) - (st.mine[id] || 0) > 0);
    ui.querySelector('.tr-bag').innerHTML = bag.length ? bag.map((id) => chip(id, progress.count(id) - (st.mine[id] || 0), true)).join('') : `<li class="none">${esc(tt('Your bag is empty'))}</li>`;
    const go = ui.querySelector('.tr-go');
    go.disabled = st.done;
    go.textContent = st.done ? tt('Traded') : st.myReady ? tt('Ready · waiting for {name}', { name: st.name }) : tt('Ready');
    go.classList.toggle('on', st.myReady);
    ui.querySelector('.tr-note').textContent = st.note || (st.done ? '' : theyOk && !st.myReady ? tt('{name} is ready · check and press Ready', { name: st.name })
      : tt('Changing either side takes back both Readys'));
  }

  return {
    request, hear, update, put, ready,
    close: () => end('cancel'),
    get active() { return !!st; },
    /** testing aid */
    get state() { return st; },
  };
}

/**
 * The card for another player: tap their name over their head. Their name; befriend them; ask to trade.
 * friends: friends.js; trade: createTrade's object
 */
export function createPlayerCard({ net, friends, trade, me, tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s), toast = () => {}, about = null }) {
  if (typeof document === 'undefined') return { open() {}, close() {}, chip() {}, refresh() {} };
  const el = document.createElement('div');
  el.id = 'pcard'; el.hidden = true; el.setAttribute('role', 'dialog');
  document.body.appendChild(el);
  let peer = null;
  const FR = {
    sent: 'Request sent', accepted: 'You are friends now', pending: 'Already asked · waiting for them', already: 'Already friends',
    self: 'That is you', not_found: 'Could not find them', full: 'Your friends list is full', guest: 'Sign in to add friends', error: 'Could not reach the server · try again',
  };
  function render() {
    const at = peer && net.peerAt(peer);
    if (!at) { close(); return; }
    const acc = friends.accountOf(peer), rel = acc ? friends.relation(acc) : '';
    const near = Math.hypot(at.x - me().x, at.z - me().z) <= NEAR;
    let fr;
    if (!friends.signedIn) fr = ['', tt('Sign in to add friends'), true];
    else if (!acc) fr = ['', tt('A guest · no friends list'), true];
    else if (rel === 'friend') fr = ['', tt('Friends ✓'), true];
    else if (rel === 'outgoing') fr = ['', tt('Request sent'), true];
    else if (rel === 'incoming') fr = ['accept', tt('Accept friend request'), false];
    else fr = ['add', tt('Add friend'), false];
    el.innerHTML = `<div class="pc-who"><i class="av">${esc((at.name || '?').trim().charAt(0).toUpperCase() || '?')}</i><b>${esc(at.name)}</b><button type="button" class="pc-x close-x" aria-label="${esc(tt('Close'))}">✕</button></div>`
      + `<div class="pc-acts"><button type="button" class="pc-fr" data-act="${fr[0]}"${fr[2] ? ' disabled' : ''}>${esc(fr[1])}</button>`
      + `<button type="button" class="pc-tr" data-act="trade"${near && !trade.active ? '' : ' disabled'}>${esc(trade.active ? tt('Trading') : near ? tt('Trade') : tt('Walk closer to trade'))}</button></div>`
      + (about ? `<button type="button" class="pc-about" data-act="about">${esc(tt('Report or block'))}</button>` : '');
  }
  function open(id) { peer = id; el.hidden = false; render(); }
  function close() { peer = null; el.hidden = true; }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.classList.contains('pc-x')) { close(); return; }
    const acc = peer && friends.accountOf(peer);
    if (b.dataset.act === 'trade') { if (trade.request(peer)) close(); return; }
    if (b.dataset.act === 'about' && about) { const at = net.peerAt(peer), id = peer; close(); about(id, at ? at.name : ''); return; }
    if (b.dataset.act === 'add' && acc) { b.disabled = true; const r = await friends.addId(acc); toast('Friends', tt(FR[r] || FR.error), ''); render(); return; }
    if (b.dataset.act === 'accept' && acc) { b.disabled = true; const r = await friends.accept(acc); toast('Friends', tt(r === true ? FR.accepted : FR.error), ''); render(); }
  });
  addEventListener('pointerdown', (e) => { if (!el.hidden && !el.contains(e.target) && !(e.target.closest && e.target.closest('[data-peer]'))) close(); }, true);
  /* a tap on someone's avatar: a small bubble over their head — their name, and Add friend (or where you stand
     with them); a tap on the name opens the whole card */
  const chip = document.createElement('div');
  chip.id = 'pchip'; chip.hidden = true;
  document.body.appendChild(chip);
  let chipPeer = null, chipT = 0;
  function friendState(id) {
    const acc = friends.accountOf(id), rel = acc ? friends.relation(acc) : '';
    if (!friends.signedIn) return ['', tt('Sign in to add friends')];
    if (!acc) return ['', tt('A guest · no friends list')];
    if (rel === 'friend') return ['', tt('Friends ✓')];
    if (rel === 'outgoing') return ['', tt('Request sent')];
    if (rel === 'incoming') return ['accept', tt('Accept friend request')];
    return ['add', tt('Add friend')];
  }
  function paintChip() {
    const at = chipPeer && net.peerAt(chipPeer);
    if (!at) { hideChip(); return; }
    const [act, text] = friendState(chipPeer);
    chip.innerHTML = `<button type="button" class="pk-name">${esc(at.name || '?')}</button><button type="button" class="pk-fr" data-act="${act}"${act ? '' : ' disabled'}>${act ? '+ ' : ''}${esc(text)}</button>`;
  }
  function hideChip() { chipPeer = null; chip.hidden = true; clearTimeout(chipT); }
  chip.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    const id = chipPeer;
    if (b.classList.contains('pk-name')) { hideChip(); open(id); return; }
    const acc = id && friends.accountOf(id);
    if (!acc || !b.dataset.act) return;
    b.disabled = true;
    if (b.dataset.act === 'add') { const r = await friends.addId(acc); toast('Friends', tt(FR[r] || FR.error), ''); }
    else { const r = await friends.accept(acc); toast('Friends', tt(r === true ? FR.accepted : FR.error), ''); }
    if (chipPeer === id) { paintChip(); clearTimeout(chipT); chipT = setTimeout(hideChip, 2500); }
  });
  addEventListener('pointerdown', (e) => { if (!chip.hidden && !chip.contains(e.target)) hideChip(); }, true);
  /** a tap found them (net.pick): the bubble at (sx, sy), just over their head */
  function showChip(id, sx, sy) {
    if (!net.peerAt(id)) return;
    close();
    chipPeer = id; paintChip();
    chip.hidden = false;
    const r = chip.getBoundingClientRect();
    chip.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - r.width - 8, sx - r.width / 2)))}px`;
    chip.style.top = `${Math.round(Math.max(8, sy - r.height - 10))}px`;
    clearTimeout(chipT); chipT = setTimeout(hideChip, 6000);
  }
  return { open, close, chip: showChip, get chipOpen() { return !chip.hidden; }, refresh: () => { if (!el.hidden) render(); if (!chip.hidden) paintChip(); }, get open_() { return peer; } };
}
