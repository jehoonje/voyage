// Friends: a short friend code per account, requests, and who of your friends is online (and where).
//
// The friendships live in Supabase (profiles + friendships, written only through RPCs that act as you), and
// where a friend stands comes from the world presence channel the map already uses (net.onlinePeers): a
// player's presence id is their account id plus a per-tab suffix. Guests have no account, so no friends.
//
// ?net=local (the tests) swaps the backend for one kept in localStorage, shared by the tabs of one browser,
// with the same answers the database gives.
import { supabase } from './supabase.js';

export const CALL_AGAIN = 20; // s: before the same friend can be called again
const POLL = 60; // s: how often the list is refreshed while you play (the fallback: a ping, below, brings it at once)

/* a nudge to another account: "your friends list changed, look again" — sent on a broadcast channel of its own per
   account (fr:<account id>), so a request, an answer or a removal shows on the other player's screen within a moment
   instead of at their next poll. It carries nothing: the list itself is only ever read through the database.
   The same channel brings a friend's call ('이리 와': come) and the answer to it. That says who it is from and no more, and is
   not taken at its word: it counts only from an account that is your friend and is online now, and where they stand comes
   from the presence channel (heard, below). An app from before knows only the nudge and lets it by. */
const inboxName = (id) => 'fr:' + id;
function supabaseInbox(uid, onPing, onCall) {
  const ch = supabase.channel(inboxName(uid), { config: { broadcast: { self: false, ack: false } } });
  ch.on('broadcast', { event: 'ping' }, () => onPing());
  ch.on('broadcast', { event: 'call' }, ({ payload }) => onCall(payload));
  let up = false; ch.subscribe((s) => { up = s === 'SUBSCRIBED'; });
  return {
    get up() { return up; },
    /** what: { from, k } → a friend's call or its answer; without it, the nudge */
    ping(id, what = null) {
      // (the other account's channel for a moment: joined, the nudge sent, left again)
      const to = supabase.channel(inboxName(id), { config: { broadcast: { self: false, ack: false } } });
      let done = false;
      const end = () => { if (done) return; done = true; setTimeout(() => supabase.removeChannel(to), 500); };
      to.subscribe((status) => {
        if (status === 'SUBSCRIBED') (what ? to.send({ type: 'broadcast', event: 'call', payload: what }) : to.send({ type: 'broadcast', event: 'ping', payload: {} })).catch(() => {}).finally(end);
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') end();
      });
      setTimeout(end, 8000);
    },
    close() { supabase.removeChannel(ch); },
  };
}
function localInbox(uid, onPing, onCall) {
  if (typeof BroadcastChannel === 'undefined') return { ping() {}, close() {} };
  const bc = new BroadcastChannel('echo-fr-inbox');
  bc.onmessage = (e) => { if (e.data && e.data.to === uid) { if (e.data.what) onCall(e.data.what); else onPing(); } };
  return { up: true, ping(id, what = null) { bc.postMessage({ to: id, ...(what ? { what } : {}) }); }, close() { bc.close(); } };
}
const CODE_RE = /^[A-Z2-9]{6}$/;

/** the database, acting as the signed-in player */
function supabaseBackend(uid) {
  const rpc = async (fn, args) => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw error;
    return data;
  };
  return {
    saveProfile: (name, lvl) => rpc('profile_save', { p_name: name, p_lvl: lvl }),
    list: () => rpc('friend_list'),
    request: (code, id) => rpc('friend_request', code ? { target_code: code } : { target_id: id }),
    accept: (id) => rpc('friend_accept', { other: id }),
    async remove(id) {
      const { error } = await supabase.from('friendships').delete()
        .or(`and(requester.eq.${uid},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${uid})`);
      if (error) throw error;
    },
  };
}

/** the same, in this browser's localStorage (testing) */
function localBackend(uid) {
  const K = 'echo-local-friends';
  const read = () => { try { return JSON.parse(localStorage.getItem(K)) || { profiles: {}, links: [] }; } catch { return { profiles: {}, links: [] }; } };
  const write = (d) => { try { localStorage.setItem(K, JSON.stringify(d)); } catch { /* not kept */ } };
  const pair = (l, a, b) => (l.r === a && l.a === b) || (l.r === b && l.a === a);
  return {
    async saveProfile(name, lvl) {
      const d = read();
      const p = d.profiles[uid] || { code: Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('') };
      d.profiles[uid] = { ...p, name, lvl };
      write(d);
      return d.profiles[uid].code;
    },
    async list() {
      const d = read();
      return d.links.filter((l) => l.r === uid || l.a === uid).map((l) => {
        const id = l.r === uid ? l.a : l.r, p = d.profiles[id] || { name: '?', lvl: 1 };
        return { id, name: p.name, lvl: p.lvl, status: l.s, incoming: l.a === uid };
      });
    },
    async request(code, id) {
      const d = read();
      if (!d.profiles[uid]) return 'no_profile';
      const other = code ? Object.keys(d.profiles).find((k) => d.profiles[k].code === code) : (d.profiles[id] ? id : null);
      if (!other) return 'not_found';
      if (other === uid) return 'self';
      const l = d.links.find((q) => pair(q, uid, other));
      if (l) {
        if (l.s === 'accepted') return 'already';
        if (l.r === other) { l.s = 'accepted'; write(d); return 'accepted'; }
        return 'pending';
      }
      d.links.push({ r: uid, a: other, s: 'pending' });
      write(d);
      return 'sent';
    },
    async accept(id) {
      const d = read(), l = d.links.find((q) => q.r === id && q.a === uid && q.s === 'pending');
      if (l) { l.s = 'accepted'; write(d); }
      return !!l;
    },
    async remove(id) { const d = read(); d.links = d.links.filter((q) => !pair(q, uid, id)); write(d); },
  };
}

/**
 * getMe() → { uid (null for a guest), name, lvl }; getOnline() → net.onlinePeers ([{ id, name, x, z }]);
 * onChange() after the list changes; onRequest(row) when a new request comes in while you play
 */
export function createFriends({ local = false, getMe, getOnline, onChange = () => {}, onRequest = () => {}, onCall = () => {} }) {
  let backend = null, uid = null, code = '', rows = [], loaded = false, pollT = 0, savedSig = '', busy = false;
  let inbox = null, pingT = 0, again = false;
  const seenIncoming = new Set();
  /* calling a friend over */
  const calledAt = new Map(), heardAt = new Map(), waitingOn = new Map(); // account → ms: when you called them, when they last called you, till when an answer of theirs counts
  function heard(m) {
    if (!m || typeof m !== 'object' || typeof m.from !== 'string' || !backend) return;
    const f = rows.find((r) => r.id === m.from && r.status === 'accepted'), at = f && whereIs(f.id), t = Date.now(); if (!f || !at) return;
    if (m.k === 'come') { if (t - (heardAt.get(f.id) || 0) < CALL_AGAIN * 1000 - 2000) return; heardAt.set(f.id, t); }
    else if (m.k === 'coming' || m.k === 'later') { if (!(waitingOn.get(f.id) > t)) return; waitingOn.delete(f.id); } else return;
    try { onCall({ k: m.k, id: f.id, name: f.name, at }); } catch { /* the UI's own problem */ }
  }
  const changed = () => { try { onChange(); } catch { /* the UI's own problem */ } };
  // what we last heard for this account, kept on this device: the Friends and My info tabs show it at once (even the
  // first time they are opened after signing in), and the server's answer replaces it a moment later
  const cacheKey = () => 'echo-friends:' + uid;
  const readCache = () => { try { const c = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); return c && Array.isArray(c.rows) ? c : null; } catch { return null; } };
  const writeCache = () => { if (!uid) return; try { localStorage.setItem(cacheKey(), JSON.stringify({ code, rows })); } catch { /* not kept */ } };

  /** the player is in (or has switched account): set up for them */
  async function start() {
    const me = getMe();
    clearTimeout(pollT);
    rows = []; loaded = false; code = ''; savedSig = ''; seenIncoming.clear();
    uid = me.uid || null;
    backend = uid ? (local ? localBackend(uid) : supabaseBackend(uid)) : null;
    if (inbox) { inbox.close(); inbox = null; }
    // nudged by another player (a request, an answer): look again now (a burst of nudges: once)
    listen();
    const cached = backend && readCache();
    if (cached) { rows = cached.rows; code = cached.code || ''; loaded = true; }
    changed();
    if (!backend) return;
    await saveProfile();
    await refresh(true);
    poll();
  }
  function listen() { if (inbox) { inbox.close(); inbox = null; } if (uid) { try { inbox = (local ? localInbox : supabaseInbox)(uid, () => { clearTimeout(pingT); pingT = setTimeout(() => refresh(), 250); }, heard); } catch { inbox = null; } } }
  /** back in sight after a while (a phone that slept): the line to one's friends looked after, and the list read anew */
  async function wake() { if (!backend) return; if (!local) { try { await supabase.auth.getSession(); } catch { /* as it is */ } } if (backend && inbox && !inbox.up) listen(); await refresh(); }
  function stop() { clearTimeout(pollT); clearTimeout(pingT); if (inbox) { inbox.close(); inbox = null; } backend = null; uid = null; rows = []; code = ''; changed(); }
  function poll() { clearTimeout(pollT); pollT = setTimeout(async () => { await saveProfile(); if (inbox && !inbox.up) listen(); await refresh(); if (backend) poll(); }, POLL * 1000); }

  /** your name and level, where your friends can read them (only when they change) */
  async function saveProfile() {
    if (!backend) return;
    const me = getMe(), sig = me.name + '|' + me.lvl;
    if (sig === savedSig) return;
    try { code = (await backend.saveProfile(me.name, me.lvl)) || code; savedSig = sig; writeCache(); changed(); } catch { /* next time */ }
  }

  async function refresh(first = false) {
    if (!backend) return;
    if (busy) { again = true; return; } // (asked while a look was under way: one more after it)
    busy = true;
    try {
      const list = await backend.list();
      rows = Array.isArray(list) ? list : [];
      loaded = true; writeCache();
      // a request no longer waiting (answered, declined, taken back) is forgotten: a new one from them asks again
      for (const id of [...seenIncoming]) if (!rows.some((r) => r.id === id && r.status === 'pending' && r.incoming)) seenIncoming.delete(id);
      for (const r of rows) {
        if (r.status !== 'pending' || !r.incoming || seenIncoming.has(r.id)) continue;
        seenIncoming.add(r.id);
        try { onRequest(r, first); } catch { /* the UI's own problem */ } // (also ones waiting when you sign in: the UI asks each only once)
      }
      changed();
    } catch { /* offline: keep what we had */ } finally { busy = false; }
    if (again) { again = false; refresh(); }
  }

  /** where a friend is, if they are online: their freshest presence entry */
  function whereIs(id) {
    let best = null; for (const o of getOnline() || []) if (typeof o.id === 'string' && o.id.startsWith(id + '-') && (!best || (o.t || 0) > (best.t || 0))) best = o;
    return best;
  }
  /** a presence id ('<account id>-<tab>') back to its account id; null for guests */
  const accountOf = (peerId) => {
    const m = typeof peerId === 'string' && /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|local-[a-z0-9]+)-[a-z0-9]+$/.exec(peerId);
    return m ? m[1] : null;
  };

  /** do something to the list, then nudge every account it touched (a new request, an answer, a removal) */
  const act = async (fn) => {
    if (!backend) return 'guest';
    const before = new Map(rows.map((r) => [r.id, r.status]));
    try {
      const r = await fn();
      await refresh();
      const after = new Map(rows.map((q) => [q.id, q.status]));
      if (inbox) for (const id of new Set([...before.keys(), ...after.keys()])) if (before.get(id) !== after.get(id)) inbox.ping(id);
      return r;
    } catch { return 'error'; }
  };

  return {
    start, stop, refresh, wake, saveProfile, whereIs, accountOf,
    get signedIn() { return !!backend; },
    get uid() { return uid; },
    get loaded() { return loaded; },
    /** your friend code ('' until the profile is saved) */
    get code() { return code; },
    /** friends (accepted), each with where they are when online */
    get friends() { return rows.filter((r) => r.status === 'accepted').map((r) => ({ ...r, at: whereIs(r.id) })); },
    get incoming() { return rows.filter((r) => r.status === 'pending' && r.incoming); },
    get outgoing() { return rows.filter((r) => r.status === 'pending' && !r.incoming); },
    /** what you are to this account: 'friend' | 'incoming' | 'outgoing' | '' */
    relation(id) { const r = rows.find((q) => q.id === id); return !r ? '' : r.status === 'accepted' ? 'friend' : r.incoming ? 'incoming' : 'outgoing'; },
    /** → sent | accepted | pending | already | self | not_found | full | bad_code | guest | error */
    add(codeText) {
      const c = String(codeText || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!CODE_RE.test(c)) return Promise.resolve('bad_code');
      return act(() => backend.request(c, null));
    },
    addId: (id) => act(() => backend.request(null, id)),
    /** call a friend over → 'called' | 'away' (not online now) | 'shut' (they take no calls) | 'wait' (called a moment ago) | 'error' */
    call(id) {
      const f = rows.find((r) => r.id === id && r.status === 'accepted'), t = Date.now(); if (!inbox || !f) return 'error';
      const at = whereIs(id); if (!at) return 'away'; if (at.nv) return 'shut'; if (t - (calledAt.get(id) || 0) < CALL_AGAIN * 1000) return 'wait';
      calledAt.set(id, t); waitingOn.set(id, t + 60e3); inbox.ping(id, { from: uid, k: 'come' }); return 'called';
    },
    /** your answer to their call */
    answer(id, coming) { if (inbox && rows.some((r) => r.id === id && r.status === 'accepted')) inbox.ping(id, { from: uid, k: coming ? 'coming' : 'later' }); },
    accept: (id) => act(() => backend.accept(id)),
    remove: (id) => act(() => backend.remove(id)),
  };
}
