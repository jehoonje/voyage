// Realtime: see the players near you. The world is split into 512 m cells, each a broadcast channel.
// You publish to the cell you stand in and listen to the 2×2 block of cells nearest you, so anyone
// within ~256 m is always in view, and nobody far away costs anything.
//
// Messages (all small, all validated on arrival — they come from other players' browsers):
//   st   position, facing, speed and what you're doing (sitting, fishing, emote), ~4/s while moving
//   hi   name + character look (on joining a cell, every 10 s, and when someone asks "who")
//   who  "I see you but don't know your look"
//   ev   one-offs: an emote, an emoji, a catch, a fire or a sign appearing, a fire going out
//   dm   a word to one player near you (to: their id): asking to trade, an offer, ready, done (trade.js)
//
// Transports: Supabase Realtime broadcast, or (testing, ?net=local) BroadcastChannel between tabs.
//
// Presence: the cells only carry what is close by, so a second, world-wide presence channel says who is
// online anywhere on the continent and roughly where they stand ({ id, name, x, z, b: a beat }). The map draws them,
// the HUD counts them. Supabase's own presence is used in the real game; ?net=local stands in with the same
// BroadcastChannel the cells use (a heartbeat and a goodbye). One entry per open tab, bots never appear.
import * as THREE from 'three';
import { supabase } from './supabase.js';
import { createCharacter, sanitize, SCALE } from './character/character.js';
import { DEFAULT_SPEC } from './character/parts.js';
import { EMOTES, trophyPose, FIRE_SIT } from './emotes.js';
import { BAG_PARTS } from './seats.js';
import { SPECIES } from './fishing.js';
import { createEmojiPops, isEmoji } from './emoji.js';
import { t as tt } from './i18n.js';
import { isClean } from './clean.js';

// (only when it changes: setting it again to the same value still made the browser look at the page anew, a few times every frame)
const setHidden = (el, v) => { if (el.hidden !== v) el.hidden = v; };

const byD2 = (a, b) => a.d2 - b.d2;
const CELL = 512, SEND_MOVING = 0.1, SEND_IDLE = 3, HELLO_EVERY = 10, FORGET_AFTER = 15, MAX_AVATARS = 12;
// how far behind the others are drawn: their states are laid out on the sender's own clock (see receive), so this
// only has to cover one gap between their messages plus how late they arrive — measured per player, so a good link
// is drawn close to live (~0.15 s) and only a ragged one further back (up to half a second)
const DELAY_MIN = 0.12, DELAY_MAX = 0.5, MAX_AHEAD = 0.3;
export const MD_RE = /^(?:[su]|r:(?:scooter|buggy|hover)|b:(?:raft|rowboat|motor):[0-9](?::p:[A-Za-z0-9_-]{1,64})?|g|d|h:[tk]:-?\d{1,6}(?:\.\d)?:-?\d{1,5}(?:\.\d)?:-?\d{1,6}(?:\.\d)?)$/; // what they are riding or flying ('s': swimming in a diving suit; 'u': up on a UFO; ':p:<id>': along on <id>'s boat; 'h:…': on their grapple, grapple.js)
// anyone holding the public key can post to a cell, so a flood is capped on arrival:
// at most MAX_PEERS strangers are tracked at once, and each one gets a small message budget
const MAX_PEERS = 40, BURST = 30, REFILL = 12; // messages: a burst of 30, then 12 a second
// presence is rate-limited per client by Supabase (past it, the server closes the channel), so where you stand
// goes out at most every 15 s while you move and every 45 s while you don't: plenty for dots on a world map
const WORLD = 'presence:world', WORLD_GRID = 25, PRESENCE_EVERY = 15, PRESENCE_BEAT = 45, PRESENCE_MAX = 200, PRESENCE_FORGET = 30;
const REJOIN_SOON = 2, REJOIN_MIN = 30, REJOIN_MAX = 300; // s: after the channel is closed on us: wait, then join again. At once the first time (a tunnel, a lift), and backing off if it goes on so
/* Keeping the list honest. Each state says itself with a beat number (b) that changes every time it is tracked
   (at least every PRESENCE_BEAT), so an entry that stops changing has gone quiet even if the server still lists it
   (a phone put to sleep keeps its socket "open" for a while): past PRESENCE_STALE it is left off. Players on 1.1.1
   and older send no beat and are listed just as the server lists them. Your own entry coming back with the beat
   you sent is how a channel shows it still carries what you say; when it does not (ECHO_WAIT) it is joined anew.
   Out of sight for AWAY_AFTER (another app, a hidden tab) you are away: off everyone's list, and quiet to those
   near you; back in sight after RESUME_FRESH or more, the channel is joined anew, so the list is fresh at once. */
const PRESENCE_STALE = PRESENCE_BEAT * 3 + 15, ECHO_WAIT = 30, REFRESH_GAP = 120, AWAY_AFTER = 60, RESUME_FRESH = 20;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ACCOUNT_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|local-[a-z0-9]+)-[a-z0-9]+$/, accountIn = (id) => { const m = ACCOUNT_RE.exec(id || ''); return m ? m[1] : null; }; // (a guest's id has none)
const CLIPS_SHARED = new Set(['roast', 'drink']); // body clips another player can be seen playing
const DM_KINDS = new Set(['ask', 'yes', 'no', 'offer', 'ready', 'done', 'bye']); // what a direct word can be (trade.js)
const LOOK_KEYS = Object.keys(DEFAULT_SPEC);

const num = (v, lim = 1e6) => (typeof v === 'number' && isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
export const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) : '') || 'Explorer';
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const o = {};
  for (const k of LOOK_KEYS) if (k in l) o[k] = l[k];
  try { return sanitize(o); } catch { return null; }
}

function supabaseTransport() {
  return {
    join(name, onMsg) {
      const ch = supabase.channel(name, { config: { broadcast: { self: false, ack: false } } });
      let ready = false;
      const held = [], waiters = []; // said before the channel was listening: kept, then sent
      const post = (m) => ch.send({ type: 'broadcast', event: 'm', payload: m }).catch(() => {});
      ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload));
      ch.subscribe((status) => {
        ready = status === 'SUBSCRIBED'; if (!ready) return; // (the line gone: kept till it is back, and not sent some other way)
        for (const m of held.splice(0)) post(m);
        for (const fn of waiters.splice(0)) { try { fn(); } catch { /* a waiter's own problem */ } }
      });
      return {
        get ready() { return ready; },
        /** run once the channel is listening (now, if it already is) */
        onReady(fn) { if (ready) { try { fn(); } catch { /* the callback's own problem */ } } else waiters.push(fn); },
        send(m) { if (ready) post(m); else if (held.length < 32) held.push(m); },
        leave() { supabase.removeChannel(ch); },
      };
    },
  };
}
function localTransport() {
  return {
    join(name, onMsg) {
      const bc = new BroadcastChannel('voyage-' + name);
      bc.onmessage = (e) => onMsg(e.data);
      return { send(m) { bc.postMessage(m); }, leave() { bc.close(); } };
    },
  };
}

/* the world-wide "who is online" channel: Supabase presence, or a heartbeat over BroadcastChannel */
function supabasePresence() {
  return {
    join(key, onSync) {
      // the channel can be closed under us (a rate limit, a dropped connection, a server restart): then it
      // waits a while and joins again, longer each time it keeps failing, and tracks the last state again
      let pending = null, ready = false, ch = null, closed = false, wait = REJOIN_SOON, retryT = 0, okSince = 0;
      const read = () => { try { if (ch) onSync(ch.presenceState()); } catch { /* channel closing */ } };
      function open() {
        if (closed) return;
        ready = false;
        ch = supabase.channel(WORLD, { config: { presence: { key } } });
        const mine = ch;
        ch.on('presence', { event: 'sync' }, read);
        ch.on('presence', { event: 'join' }, read);
        ch.on('presence', { event: 'leave' }, read);
        ch.subscribe((status) => {
          if (mine !== ch || closed) return;
          if (status === 'SUBSCRIBED') { ready = true; okSince = Date.now(); if (pending) ch.track(pending).catch(() => {}); read(); }
          else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') again();
        });
      }
      function again() {
        if (closed || retryT) return;
        ready = false;
        if (okSince && Date.now() - okSince > 60e3) wait = REJOIN_SOON; okSince = 0; // it had been fine a good while: start short again
        if (wait > REJOIN_SOON) onSync({}); // (gone for longer than a moment: nobody known until we are back)
        const old = ch; ch = null;
        try { supabase.removeChannel(old); } catch { /* gone */ }
        retryT = setTimeout(() => { retryT = 0; open(); }, wait * 1000 * (0.8 + Math.random() * 0.4));
        wait = Math.max(REJOIN_MIN, Math.min(REJOIN_MAX, wait * 2));
      }
      open();
      return {
        track(state) { pending = state; if (ready && ch) ch.track(state).catch(() => {}); },
        /** off the list, still hearing who is on it */
        untrack() { pending = null; if (ready && ch) { try { ch.untrack().catch(() => {}); } catch { /* closing */ } } },
        /** whether the channel says it is joined */
        live() { return ready && !!ch; },
        /** join anew now (a fresh list), whatever wait there was */
        refresh() {
          if (closed) return;
          clearTimeout(retryT); retryT = 0; wait = REJOIN_SOON;
          const old = ch; ch = null; ready = false;
          if (old) { try { supabase.removeChannel(old); } catch { /* gone */ } }
          open();
        },
        leave() {
          closed = true; clearTimeout(retryT);
          if (ch) { try { ch.untrack().catch(() => {}); } catch { /* already gone */ } supabase.removeChannel(ch); ch = null; }
        },
      };
    },
  };
}
function localPresence() {
  return {
    join(key, onSync) {
      const bc = new BroadcastChannel('voyage-' + WORLD);
      const others = new Map(); // session key → { state, at }
      let mine = null;
      // hand the net the same shape Supabase's presenceState() has: { key: [state] }
      // (your own entry included, as Supabase's is)
      const emit = () => onSync({ ...Object.fromEntries([...others].map(([k, v]) => [k, [v.state]])), ...(mine ? { [key]: [mine] } : {}) });
      const beat = () => {
        const now = performance.now() / 1000;
        let gone = false;
        for (const [k, v] of others) if (now - v.at > PRESENCE_FORGET) { others.delete(k); gone = true; }
        if (gone) emit();
        if (mine) bc.postMessage({ k: key, s: mine });
      };
      bc.onmessage = (e) => {
        const m = e.data;
        if (!m || typeof m !== 'object' || typeof m.k !== 'string' || m.k === key) return;
        if (m.bye) { if (others.delete(m.k)) emit(); return; }
        others.set(m.k, { state: m.s, at: performance.now() / 1000 });
        emit();
      };
      const timer = setInterval(beat, 2000), bye = () => bc.postMessage({ k: key, bye: 1 });
      addEventListener('pagehide', bye);
      return {
        track(state) { mine = state; bc.postMessage({ k: key, s: state }); emit(); },
        untrack() { mine = null; bye(); },
        live() { return true; },
        refresh() { emit(); },
        leave() { clearInterval(timer); removeEventListener('pagehide', bye); bye(); bc.close(); },
      };
    },
  };
}

/**
 * ghost(md, id, char()) → a stand-in for what another player rides (or their grapple's line) ({ place(q, dt) → pose, show(on), dispose() }) or null;
 * share() → what you have put up nearby, told to the cells with your hello: { tent, scope, fires, signs, homes }
 */
/* roomPos(x, z, lx, lz) → { x, z, up } | null: someone in a house's room (rl, rz: where in it) is shown there with you
 * when you are in the same room; anyone else sees them in the cabin itself (x, y, z as sent) */
export function createNet({ scene: homeScene, camera, local = false, onEvent, ghost = null, share = null, hidePeer = null, warm = null, roomPos = null, seatedPose = null, onDeck = null, beastOf = null, ring = null }) {
  // ring: the blossom hills curled up into a ring (curl/loop.js): { across(x, z): one's place by the seam's other side, or null; beside(q): where someone stands as seen from here, or null }
  const transport = local ? localTransport() : supabaseTransport();
  const presence = local ? localPresence() : supabasePresence();
  // who is online anywhere, by their presence key (this tab's own entry is left out)
  const online = new Map(); // key → { id, name, x, z }
  const sessionKey = Math.random().toString(36).slice(2, 10); // two tabs of one player are two connections
  /* The id others see me by. One account on two devices or two tabs is two players, so it is not the
     account id alone: the session's own suffix keeps them apart, inside the 64-character ID_RE. */
  const peerIdOf = (base) => {
    const stem = (typeof base === 'string' ? base.replace(/[^A-Za-z0-9_-]/g, '') : '').slice(0, 48) || 'g';
    const id = stem + '-' + sessionKey;
    return ID_RE.test(id) ? id : 'g-' + sessionKey;
  };
  let presenceCh = null, presenceKey = null, presenceAt = 0, presenceSig = '', presenceBeat = 0;
  let beatN = 0, echoWant = -1, echoSince = 0, echoSeen = false, refreshedAt = -Infinity, lastState = null, staleAt = 0;
  const fresh = new Map(); // key → { sig, at }: when an entry last changed
  // out of sight: since when (wall clock, which keeps counting while a phone sleeps), and whether you are away
  let hiddenAt = 0, away = false, parked = false, shut = false; // (shut: friends may neither call one over nor come)
  const phone = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  try {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { if (!hiddenAt) hiddenAt = Date.now(); if (phone && enabled && presenceCh) { parked = true; echoWant = -1; presenceCh.untrack(); } } // (a phone stops a page put away within seconds: it says goodbye there and then, or one stood on everyone's list for minutes)
    });
  } catch { /* no document */ }
  const me = { id: null, base: null, name: 'Explorer', look: null };
  const joined = new Map(); // cell key → channel
  const peers = new Map();
  // timers run on the wall clock (not frame time, which is capped when frames are slow)
  let home = null, sendAt = 0, helloAt = 0, lastSig = '', whoT = 0, enabled = false;
  const labels = document.getElementById('names');
  // the other side of a sky lens (other/): its people are heard in cells of their own, OX metres off east, where nobody
  // walks at home; so an app that knows nothing of it never meets them, and those who are there meet each other
  let scene = homeScene, OX = 0;
  const pops = createEmojiPops(labels); // emoji over the others' heads

  /** presence state ({ key: [state] }) → the others online, and only them */
  function readPresence(state) {
    if (!state || typeof state !== 'object') return;
    lastState = state;
    const now = performance.now() / 1000, seen = new Set();
    const mine = state[presenceKey], ml = Array.isArray(mine) ? mine[mine.length - 1] : mine;
    if (ml && typeof ml === 'object') { echoSeen = true; if (ml.b === echoWant) echoWant = -1; }
    for (const key of Object.keys(state)) {
      if (key === presenceKey || seen.size >= PRESENCE_MAX) continue;
      const list = state[key], last = Array.isArray(list) ? list[list.length - 1] : list;
      if (!last || typeof last !== 'object') continue;
      if (Number.isFinite(last.b)) { // (1.1.2 and newer: gone quiet → left off)
        const sig = last.b + '|' + (last.presence_ref || ''), f = fresh.get(key);
        if (!f || f.sig !== sig) fresh.set(key, { sig, at: now });
        else if (now - f.at > PRESENCE_STALE) continue;
      }
      const id = typeof last.id === 'string' && ID_RE.test(last.id) ? last.id : key;
      const o = Array.isArray(last.o) && last.o.length === 2 && last.o.every((v) => Number.isFinite(v) && Math.abs(v) < 2e4) ? { x: last.o[0], z: last.o[1] } : null; // (on the other side of a sky lens: where there)
      online.set(key, { id, name: cleanName(last.name), x: num(last.x), z: num(last.z), o, nv: last.nv === 1, t: fresh.has(key) ? fresh.get(key).at : 0 });
      seen.add(key);
    }
    for (const key of [...online.keys()]) if (!seen.has(key)) online.delete(key);
    for (const key of [...fresh.keys()]) if (!(key in state)) fresh.delete(key);
  }
  /** forget the list and join the world channel anew (a fresh list arrives in a moment) */
  function refreshPresence(wall) {
    refreshedAt = wall; echoWant = -1;
    online.clear(); fresh.clear(); lastState = null;
    presenceAt = 0; presenceSig = ''; // and say where you are again straight away
    if (presenceCh) presenceCh.refresh();
  }
  function startPresence() { if (!presenceCh) presenceCh = presence.join((presenceKey = me.id || 'g-' + sessionKey), readPresence); }

  const cellOf = (x, z) => [Math.floor(x / CELL), Math.floor(z / CELL)];
  function wanted(x, z) {
    const [i, j] = cellOf(x, z), fx = x / CELL - i, fz = z / CELL - j;
    const di = fx < 0.5 ? -1 : 1, dj = fz < 0.5 ? -1 : 1;
    return [[i, j], [i + di, j], [i, j + dj], [i + di, j + dj]].map(([a, b]) => a + ':' + b);
  }
  function send(m) { if (home && joined.has(home)) joined.get(home).send({ ...m, i: me.id }); }
  const hello = () => { let w = null; try { w = share ? share() : null; } catch { /* nothing to show */ } send({ t: 'hi', n: me.name, l: me.look, w }); };

  function updateCells(x, z, too = null) {
    const want = new Set(wanted(x, z)); if (too) for (const k of wanted(too[0], too[1])) want.add(k);
    for (const [k, ch] of joined) if (!want.has(k)) { ch.leave(); joined.delete(k); }
    let fresh = false;
    for (const k of want) if (!joined.has(k)) { joined.set(k, transport.join('cell:' + k, receive)); fresh = true; }
    const [i, j] = cellOf(x, z), h = i + ':' + j;
    if (h !== home || fresh) { home = h; helloSoon(h); } // say hello once the channels are up
  }
  /** greet the cell as soon as its channel is listening (a fixed delay can land first and be lost) */
  function helloSoon(cell) {
    const ch = joined.get(cell);
    if (ch && ch.onReady) ch.onReady(() => { if (home === cell) hello(); });
    else setTimeout(hello, 400);
  }

  function peer(id) {
    let p = peers.get(id);
    if (!p) {
      if (peers.size >= MAX_PEERS) return null; // full: strangers past the cap are ignored until someone leaves
      p = { tokens: BURST, tokAt: performance.now() / 1000, id, name: 'Explorer', look: null, char: null, buf: [], heard: 0, st: {}, emote: null, emoteT: 0, trophy: 0, label: null, P: { x: 0, y: 0, z: 0, face: 0, grounded: true, swim: false, land: 0, vy: 0 }, fishing: false };
      p.label = document.createElement('div'); p.label.className = 'name peer'; p.label.textContent = p.name; setHidden(p.label, true);
      p.label.dataset.peer = id; // a tap on a player's name: their card (befriend, trade)
      labels.appendChild(p.label);
      peers.set(id, p);
    }
    return p;
  }
  function drop(p) {
    if (p.char) p.char.dispose();
    if (p.ghost) { p.ghost.dispose(); p.ghost = null; }
    if (beastOf && p.beast) beastOf(p, 0, 0);
    onEvent && onEvent({ type: 'gone', from: p.id });
    p.label.remove(); if (p.busy) { p.busy.remove(); p.busy = null; } pops.drop(p.id);
    peers.delete(p.id);
  }

  function receive(m) {
    if (!m || typeof m !== 'object' || typeof m.i !== 'string' || m.i === me.id || !ID_RE.test(m.i)) return;
    const p = peer(m.i), now = performance.now() / 1000;
    if (!p) return;
    p.tokens = Math.min(BURST, p.tokens + (now - p.tokAt) * REFILL); p.tokAt = now;
    if (p.tokens < 1) return; // over budget: dropped
    p.tokens -= 1;
    p.heard = now;
    if (m.t === 'st') {
      // lay their states out on their own clock (ts, ms), shifted onto ours by the smallest delay seen so far: the
      // network's jitter then no longer bunches them up or spreads them out, so the motion stays even
      let at = now;
      const ts = num(m.ts, 1e12) / 1000;
      if (ts > 0) {
        if (p.lastTs && ts <= p.lastTs) return; // late or repeated: already past it
        const o = now - ts;
        p.off = p.off === undefined || p.lastTs && ts - p.lastTs > 30 ? o : Math.min(o, p.off + (now - p.offAt) * 0.02); // creep up if the link slows
        // how this player's messages come: the gap between them, and how late the late ones are
        if (p.lastTs) p.gap = p.gap === undefined ? ts - p.lastTs : p.gap + (Math.min(1, ts - p.lastTs) - p.gap) * 0.1;
        p.offAt = now; p.lastTs = ts;
        at = ts + p.off;
        p.late = Math.max(now - at, (p.late || 0) * 0.97);
      }
      const md = typeof m.md === 'string' && MD_RE.test(m.md) ? (m.md === 'g' && m.ws ? 'w' : m.md) : ''; // (a wingsuit goes out as a paraglider with a mark on it: what the apps before it can draw)
      // (a diver below the old sea floor sends its true depth as dy: the 1.1.1 apps and before keep to y)
      const s = { at, x: num(m.x) - OX, y: Number.isFinite(m.dy) && Math.abs(m.dy) < 2000 ? m.dy : num(m.y, 2000), z: num(m.z), f: num(m.f, 10), v: Math.min(40, Math.abs(num(m.v))), sw: !!m.sw, si: !!m.si, fi: !!m.fi, g: m.g !== false, md, bt: Number.isInteger(m.bt) ? m.bt : 0, rc: m.rc === 1 };
      // in a house's room: where in it (its own frame, metres)
      if (Array.isArray(m.rm) && m.rm.length === 2 && m.rm.every((v) => Number.isFinite(v) && Math.abs(v) < 20)) { s.rl = m.rm[0]; s.rz = m.rm[1]; if (Number.isInteger(m.st) && m.st > 0 && m.st < 200) s.seat = m.st; } // (st: the kind of piece they sit on there)
      // a jump across the map (travel): start again from there, rather than sliding all the way
      const last = p.buf[p.buf.length - 1];
      if (last && (s.x - last.x) ** 2 + (s.z - last.z) ** 2 > 25 * 25) p.buf.length = 0;
      p.buf.push(s); if (p.buf.length > 16) p.buf.shift();
      if (!p.look && now - whoT > 2) { whoT = now; send({ t: 'who' }); }
    } else if (m.t === 'hi') {
      p.name = cleanName(m.n); if (!isClean(p.name)) p.name = '···'; p.label.textContent = p.name; // (a name with words off the list: hidden)
      if (m.w && typeof m.w === 'object' && onEvent) shared(p, m.w);
      const look = cleanLook(m.l);
      if (look && JSON.stringify(look) !== JSON.stringify(p.look)) {
        p.look = look;
        if (p.char) p.char.apply(look).catch(() => {}); // a body is built only once they are among the nearest (see update)
      }
    } else if (m.t === 'dm') {
      // a word meant for one player: only theirs to read, and only small, plain data
      if (m.to !== me.id || !DM_KINDS.has(m.k) || !m.d || typeof m.d !== 'object' || Array.isArray(m.d)) return;
      let size = 0; try { size = JSON.stringify(m.d).length; } catch { return; }
      if (size > 900) return;
      onEvent && onEvent({ type: 'dm', from: p.id, name: p.name, k: m.k, d: m.d });
    } else if (m.t === 'who') {
      helloAt = Math.min(helloAt, now + 0.3); // answer soon (several askers share one reply)
    } else if (m.t === 'ev') {
      const e = m.e;
      if (e === 'clip') { p.clip = CLIPS_SHARED.has(m.k) ? m.k : null; if (p.char) p.char.play(p.clip); } // e.g. roasting a fish
      else if (e === 'emote' && EMOTES[m.k]) {
        p.emote = m.k; p.emoteT = 0;
        if (m.k === 'call') { const q = p.buf[p.buf.length - 1]; if (q && onEvent) onEvent({ type: 'call', from: p.id, x: q.x, y: q.y, z: q.z }); } // (heard from where they stand)
      }
      else if (e === 'emote' && m.k === null) p.emote = null;
      else if (e === 'emoji' && isEmoji(m.k)) pops.show(p.id, m.k); // (over their head, see update)
      else if (e === 'catch' && SPECIES[m.sp]) {
        const cm = Math.round(Math.max(1, Math.min(200, num(m.cm))));
        if (m.big) p.trophy = 0.001;
        p.say = `${tt(SPECIES[m.sp].label)} · ${cm} cm${m.big ? '!' : ''}`; p.sayT = 4;
        onEvent && onEvent({ type: 'catch', from: p.id, name: p.name, species: m.sp, cm, big: !!m.big, near: true });
      } else if (e === 'fire' || e === 'fireOut' || e === 'sign' || e === 'signGone' || e === 'home' || e === 'homeGone' || e === 'bloom' || e === 'feast') {
        onEvent && onEvent({ ...m, type: e, from: p.id, by: p.name });
      }
    }
  }

  /** what another player has put up (their tent, telescope, fires and signs), checked and handed to the game */
  function shared(p, w) {
    const pt = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every((v) => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e6);
    const id = (v) => typeof v === 'string' && v.length <= 64 && /^[A-Za-z0-9_-]+$/.test(v);
    onEvent({
      type: 'share', from: p.id, by: p.name,
      tent: pt(w.t, 3) ? { x: w.t[0], z: w.t[1], face: w.t[2] } : null,
      scope: pt(w.s, 2) ? { x: w.s[0], z: w.s[1] } : null,
      fires: (Array.isArray(w.f) ? w.f.slice(0, 4) : []).filter((f) => Array.isArray(f) && id(f[0]) && pt(f.slice(1), 3)).map((f) => ({ id: f[0], x: f[1], z: f[2], lu: f[3] })),
      signs: (Array.isArray(w.g) ? w.g.slice(0, 4) : []).filter((g) => Array.isArray(g) && id(g[0]) && pt(g.slice(1), 3) && typeof g[4] === 'string').map((g) => ({ id: g[0], x: g[1], z: g[2], f: g[3], tx: g[4].slice(0, 40) })),
      // their house and igloo: [kind, x, z, face, tier, stage, shape]
      homes: (Array.isArray(w.h) ? w.h.slice(0, 2) : []).filter((h) => Array.isArray(h) && (h[0] === 'house' || h[0] === 'igloo') && pt(h.slice(1), 5) && typeof h[6] === 'string' && /^(?:[0-9a-f]{1,32}|w[A-Za-z0-9_-]{0,880})$/.test(h[6]))
        .map((h) => ({ kind: h[0], x: h[1], z: h[2], face: h[3], tier: h[4], stage: h[5], shape: h[6] })),
    });
  }

  const tmpV = new THREE.Vector3();
  const nearList = [], dropList = [], shown = new Set(); // (reused every frame by update)
  /** interpolated state of a peer at render time */
  function sampleAt(p, t) {
    const b = p.buf;
    if (!b.length) return null;
    if (t <= b[0].at) return b[0];
    for (let k = b.length - 1; k > 0; k--) {
      const a = b[k - 1], c = b[k];
      if (t >= a.at && t <= c.at) {
        const u = (t - a.at) / Math.max(1e-3, c.at - a.at);
        let df = c.f - a.f; df = Math.atan2(Math.sin(df), Math.cos(df));
        const r = a.rl !== undefined && c.rl !== undefined ? { rl: a.rl + (c.rl - a.rl) * u, rz: a.rz + (c.rz - a.rz) * u } : null;
        return { ...c, ...r, x: a.x + (c.x - a.x) * u, y: a.y + (c.y - a.y) * u, z: a.z + (c.z - a.z) * u, f: a.f + df * u, v: a.v + (c.v - a.v) * u };
      }
    }
    // past the newest (a message is late): carry on along their last heading for a moment, then hold
    const c = b[b.length - 1], a = b[b.length - 2];
    if (!a || c.v < 0.3 || c.at - a.at > 1) return c;
    const k = Math.min(t - c.at, MAX_AHEAD) / Math.max(1e-3, c.at - a.at);
    return { ...c, x: c.x + (c.x - a.x) * k, y: c.y + (c.y - a.y) * k, z: c.z + (c.z - a.z) * k };
  }

  return {
    get count() { let n = 0; for (const p of peers.values()) if (p.char && p.char.root.visible) n++; return n; },
    get peers() { return peers; },
    /** the rides other players are on, here and drawn: { id, x, z, md, f (heading), v (speed) } — to knock into */
    rides() { const out = []; for (const p of peers.values()) if (p.md && p.md !== 's' && p.md !== 'u' && p.md !== 'w' && p.char && p.char.root.visible) out.push({ id: p.id, x: p.P.x, z: p.P.z, md: p.md, f: p.P.face, v: p.v || 0 }); return out.filter((o) => !/:p:/.test(o.md) && o.md[0] !== 'h'); }, // (a rider along is on the driver's boat, not one of their own; on a grapple is no ride)
    /** everyone online in the world, you included (1 when nobody else is) */
    get online() { return 1 + this.onlinePeers.length; },
    /** the other explorers online, anywhere: [{ id, name, x, z }] for the map */
    get onlinePeers() {
      // the world-wide list, plus anyone you can actually see nearby who is missing from it (the world channel
      // can be briefly down; the players around you still count)
      const list = [...online.values()], ids = new Set(list.map((o) => o.id));
      for (const p of peers.values()) if (!ids.has(p.id) && p.heard && p.buf.length && performance.now() / 1000 - p.heard < FORGET_AFTER) { const b = p.buf[p.buf.length - 1]; list.push({ id: p.id, name: p.name, x: b.x, z: b.z, t: p.heard }); }
      // one person once: an account on two devices, or the page before this one, which the server has not yet let go of. The latest word counts; and not oneself
      const mine = accountIn(me.id), by = new Map(); for (const o of list) { const a = accountIn(o.id); if (a && (!by.has(a) || o.t >= by.get(a).t)) by.set(a, o); }
      return list.filter((o) => { const a = accountIn(o.id); return !a || (a !== mine && by.get(a) === o); });
    },
    /** testing aid */
    debug() { return [...peers.values()].map((p) => ({ id: p.id, name: p.name, look: !!p.look, char: !!p.char, ready: p.char ? p.char.ready : false, buf: p.buf.length, vis: p.char ? p.char.root.visible : false })); },
    /** who you are to others; call again when your name or look changes */
    setMe({ id, name, look }) {
      if (id && id !== me.base) { me.base = id; me.id = peerIdOf(id); }
      if (name) me.name = cleanName(name);
      if (look) me.look = look;
      if (enabled) hello();
    },
    /** friends may neither call one over nor come: told to everyone with where one stands */
    get shut() { return shut; }, set shut(v) { shut = !!v; presenceAt = 0; },
    start() { enabled = true; away = false; hiddenAt = 0; startPresence(); },
    stop() {
      enabled = false; echoWant = -1; fresh.clear(); lastState = null; for (const ch of joined.values()) ch.leave(); joined.clear(); home = null; for (const p of [...peers.values()]) drop(p);
      if (presenceCh) { presenceCh.leave(); presenceCh = null; } online.clear();
    },
    /** tell the players around you about yourself (and what you have put up) now, not at the next hello */
    announce() { if (enabled && me.id) hello(); },
    /** into another realm (scene2, ox metres off in the cells) or back home (null): everyone about you is let go of */
    realm(scene2 = null, ox = 0) { for (const p of [...peers.values()]) drop(p); scene = scene2 || homeScene; OX = scene2 ? ox : 0; for (const ch of joined.values()) ch.leave(); joined.clear(); home = null; sendAt = 0; lastSig = ''; },
    /** a one-off event to the players around you */
    event(e, data = {}) { if (enabled) send({ t: 'ev', e, ...data }); },
    /** a word to one player near you (they hear it through the cell you stand in) */
    direct(to, k, d = {}) { if (enabled && me.id && typeof to === 'string' && DM_KINDS.has(k)) send({ t: 'dm', to, k, d }); },
    /** the id the others know you by */
    get myId() { return me.id; },
    /** where a player near you last was, and their name: { id, name, x, z } or null */
    peerAt(id) {
      const p = peers.get(id);
      if (!p || !p.buf.length || performance.now() / 1000 - p.heard > FORGET_AFTER) return null;
      const b = p.buf[p.buf.length - 1];
      return { id, name: p.name, x: b.x, z: b.z };
    },
    /** the player whose body is under a tap at (cx, cy) on screen, nearest the tap: { id, name, sx, sy (above
     *  their head, on screen) } or null */
    pick(cx, cy) {
      let best = null, bd = Infinity;
      const w = innerWidth, h = innerHeight;
      for (const [id, p] of peers) {
        if (!p.char || !p.char.root.visible) continue;
        const { x, y, z } = p.P;
        tmpV.set(x, y + 0.1, z).project(camera); if (tmpV.z > 1) continue;
        const fx = (tmpV.x + 1) / 2 * w, fy = (1 - tmpV.y) / 2 * h;
        tmpV.set(x, y + 1.85, z).project(camera);
        const hx = (tmpV.x + 1) / 2 * w, hy = (1 - tmpV.y) / 2 * h;
        // distance from the tap to the line feet–head, against a body about a third as wide as tall (and never thin)
        const vx = hx - fx, vy = hy - fy, l2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((cx - fx) * vx + (cy - fy) * vy) / l2));
        const d = Math.hypot(cx - (fx + vx * t), cy - (fy + vy * t)), reach = Math.max(26, Math.sqrt(l2) * 0.3);
        if (d < reach && d < bd) { bd = d; best = { id, name: p.name, sx: hx, sy: hy }; }
      }
      return best;
    },
    /** s: { x, y, z, face, speed, swim, grounded, sitting, fishing } */
    update(dt, s) {
      if (!enabled || !me.id) return;
      const wall = performance.now() / 1000;
      // out of sight a while (another app, a hidden tab): away — off the list, quiet to those near you
      if (hiddenAt && document.visibilityState === 'hidden') {
        if (!away && Date.now() - hiddenAt > AWAY_AFTER * 1000) {
          away = true; echoWant = -1;
          if (presenceCh) presenceCh.untrack();
        }
        if (away) return;
      } else if (hiddenAt) {
        // back in sight: after a while away (or asleep), whatever the channel shows is old
        const gone = Date.now() - hiddenAt;
        hiddenAt = 0;
        if (away || gone > RESUME_FRESH * 1000) { away = false; helloAt = 0; sendAt = 0; parked = false; refreshPresence(wall); }
        else if (parked) { parked = false; presenceAt = 0; presenceSig = ''; } // (only a glance at something else: back on the list)
      }
      updateCells(s.x + OX, s.z, ring && !OX ? ring.across(s.x, s.z) : null);
      // send my state: often while it changes, now and then while still
      const sig = `${s.x.toFixed(1)},${s.y.toFixed(1)},${s.dy === undefined ? '' : s.dy.toFixed(1)},${s.z.toFixed(1)},${s.face.toFixed(2)},${s.swim},${s.sitting},${s.fishing},${s.md || ''}${s.bt || ''}${s.rc ? 'r' : ''},${s.rm ? s.rm.join(',') + ',' + (s.seat || 0) : ''}`;
      if ((sig !== lastSig && wall >= sendAt) || wall >= sendAt + SEND_IDLE) {
        lastSig = sig; sendAt = wall + SEND_MOVING;
        send({ t: 'st', ts: Math.round(performance.now()), x: +(s.x + OX).toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), f: +s.face.toFixed(3), v: +s.speed.toFixed(2), sw: s.swim, si: s.sitting, fi: s.fishing, g: s.grounded, md: s.md === 'w' ? 'g' : s.md || '', ...(s.md === 'w' ? { ws: 1 } : {}), ...(s.bt ? { bt: s.bt } : {}), ...(s.rc ? { rc: 1 } : {}), ...(s.rm ? { rm: s.rm, ...(s.seat ? { st: s.seat } : {}) } : {}), ...(s.dy !== undefined ? { dy: +s.dy.toFixed(2) } : {}) });
      }
      if (wall >= helloAt) { helloAt = wall + HELLO_EVERY; hello(); }
      // tell the whole world where I am standing (only when it changes, and now and then anyway)
      if (presenceCh && !parked && wall >= presenceAt) {
        presenceAt = wall + PRESENCE_EVERY;
        // only roughly: this channel reaches everyone online (the map's dots, a friend's whereabouts), so it says
        // which 25 m square you are in, never the spot; those near you get the exact one over the cells above
        // (over on the other side: at the lens you went in by, as far as the world at home can tell)
        const gx = Math.round((s.wx ?? s.x) / WORLD_GRID) * WORLD_GRID, gz = Math.round((s.wz ?? s.z) / WORLD_GRID) * WORLD_GRID;
        const over = s.ov ? [Math.round(s.x / WORLD_GRID) * WORLD_GRID, Math.round(s.z / WORLD_GRID) * WORLD_GRID] : null; // (and, for the apps that know of it, where over there)
        const sig = `${gx},${gz},${me.name},${over || ''}${shut ? '!' : ''}`;
        if (sig !== presenceSig || wall >= presenceBeat) {
          presenceSig = sig; presenceBeat = wall + PRESENCE_BEAT;
          beatN = (beatN + 1) % 1e6;
          if (echoSeen && echoWant < 0 && presenceCh.live()) { echoWant = beatN; echoSince = wall; } // (before: it can come back at once)
          presenceCh.track({ id: me.id, name: me.name, x: gx, z: gz, ...(over ? { o: over } : {}), ...(shut ? { nv: 1 } : {}), b: beatN });
        }
      }
      if (presenceCh) {
        // what I said never came back: the channel only thinks it is joined
        if (echoWant >= 0 && wall - echoSince > ECHO_WAIT) {
          echoWant = -1;
          if (presenceCh.live() && wall - refreshedAt > REFRESH_GAP) refreshPresence(wall);
        }
        // nothing heard for a while still has to age: look over the last list now and then
        if (lastState && wall >= staleAt) { staleAt = wall + 5; readPresence(lastState); }
      }

      // draw the players around me
      const now = performance.now() / 1000;
      // (the same few arrays each frame: nothing new to throw away 60 times a second)
      nearList.length = 0;
      for (const p of peers.values()) {
        if (!p.look || !p.buf.length || (hidePeer && hidePeer(p.id))) continue; // (someone you blocked: not drawn)
        const q0 = p.buf[p.buf.length - 1], q = (ring && ring.beside(q0)) || q0;
        p.d2 = (q.x - s.x) ** 2 + (q.z - s.z) ** 2;
        nearList.push(p);
      }
      nearList.sort(byD2);
      shown.clear();
      for (let i = 0; i < nearList.length && i < MAX_AVATARS; i++) shown.add(nearList[i]);
      // a crowd coming into view is dressed one body a frame, nearest first (each is a set of skinned meshes and
      // their materials: a dozen at once is a dropped frame), and shown only once its shaders are built
      let made = false, warming = false;
      for (const p of nearList) {
        if (!shown.has(p)) break;
        if (!p.char) {
          if (made) continue;
          made = true;
          p.char = createCharacter(scene, { cull: true }); p.char.root.visible = false; p.char.apply(p.look).catch(() => {}); if (p.clip) p.char.play(p.clip);
        } else if (p.char.ready && !p.warm && !warming && warm) {
          warming = true;
          p.warm = 'pending'; p.warmAt = now;
          const c = p.char;
          Promise.resolve().then(() => warm(c.root)).catch(() => {}).then(() => { if (p.char === c) p.warm = 'done'; });
        }
      }
      const w = innerWidth, h = innerHeight;
      dropList.length = 0;
      for (const p of peers.values()) if (now - p.heard > FORGET_AFTER) dropList.push(p);
      for (const p of dropList) drop(p);
      for (const p of peers.values()) {
        const vis = shown.has(p) && !!p.char && p.char.ready && (!warm || p.warm === 'done' || (p.warm === 'pending' && now - p.warmAt > 1.5)); // (never held back long)
        if (p.char) p.char.root.visible = vis;
        if (p.ghost) p.ghost.show(vis);
        if (!vis) { if (beastOf && p.beast) { beastOf(p, 0, dt); p.beast = 0; } setHidden(p.label, true); if (p.busy) p.busy.hidden = true; pops.place(p.id, dt); continue; }
        const want = Math.min(DELAY_MAX, Math.max(DELAY_MIN, Math.min(0.25, p.gap || 0.2) + (p.late || 0) + 0.03));
        p.delay = p.delay === undefined ? want : p.delay + (want - p.delay) * Math.min(1, dt * 1.5); // (eased: no lurch)
        let q = sampleAt(p, now - p.delay), seat = 0; if (ring) { const r = ring.beside(q); if (r) q = { ...q, ...r }; }
        // in the room you are in too: with you in there, not in the cabin's little outside
        if (roomPos && q.rl !== undefined) { const w = roomPos(q.x, q.z, q.rl, q.rz); if (w) { q = { ...q, x: w.x, y: q.y + w.up, z: w.z }; seat = q.seat || 0; } }
        Object.assign(p.P, { x: q.x, y: q.y, z: q.z, face: q.f, swim: q.sw, grounded: q.g }); p.v = q.v || 0;
        if (onDeck && q.g && !q.sw && !q.md && q.rl === undefined) onDeck(p.id, p.P, p.v, dt); // (on a rope bridge: on its planks as they hang here, bridges.js)
        // what they ride or fly: a stand-in under them, and the body posed on it
        if ((q.md || '') !== (p.md || '')) {
          if (p.ghost) { p.ghost.dispose(); p.ghost = null; }
          p.md = q.md || '';
          if (p.md && ghost) { try { p.ghost = ghost(p.md, p.id, () => p.char); } catch { p.ghost = null; } }
        }
        // what the body is doing: riding, a trophy, an emote, sitting, fishing, or walking about
        let pose = null;
        // (a ride may set them where they sit: on the boat as it is drawn this frame)
        if (p.ghost) { pose = p.ghost.place(q, dt, p.P) || null; if (pose) { p.emote = null; p.P.grounded = true; p.P.swim = false; } }
        if (pose) { /* on a ride: nothing else */ }
        else if (p.trophy > 0) { p.trophy += dt; pose = trophyPose(p.trophy); if (p.trophy > 2.8) p.trophy = 0; }
        else if (p.emote && q.v < 0.3) { p.emoteT += dt; const e = EMOTES[p.emote]; pose = e.pose(p.emoteT); if (e.dur && p.emoteT > e.dur) p.emote = null; }
        else if (q.si) pose = FIRE_SIT;
        else if (seat && seatedPose) { // on a chair or a bed in the room you are both in (over 100: getting up from it)
          const up = seat > 100, n = seat % 100; if (p.seatN !== n) { p.seatT = p.seatN === undefined || up ? 99 : 0; p.seatN = n; }
          p.seatT = Math.max(0, p.seatT + (up ? -1.25 : 1) * dt); pose = seatedPose(seat, p.char.fit, p.seatT);
          if (pose && pose.tilt !== undefined) { p.seatT = pose.at; p.P.tiltX = pose.tilt; p.P.tiltPivot = pose.tilt ? pose.pivot : 0; p.laid = true; }
        }
        if (!seat || p.ghost) { p.seatN = 0; if (p.laid) { p.laid = false; if (!p.ghost) p.P.tiltX = p.P.tiltPivot = 0; } }
        if (q.v >= 0.3) p.emote = null;
        if (q.fi !== p.fishing) { p.fishing = q.fi; p.clip = null; p.char.play(q.fi ? 'fishIdle' : null, { loop: true }); }
        if (p.clip && !q.si) { p.clip = null; p.char.play(null); } // stood up: the stick goes away
        if (p.char.suit) p.char.suit(p.md === 's');
        if (!!seat !== !!p.bagOff) { p.bagOff = !!seat; p.char.hideParts(BAG_PARTS, p.bagOff); } // (the bag off, as one's own is)
        p.char.animate(dt, p.P, q.v, pose);
        if (beastOf) { p.beast = beastOf(p, q.bt && !p.md && !pose && !q.sw ? q.bt : 0, dt); p.char.root.scale.setScalar(p.beast ? 1e-4 : SCALE); } // (in an animal mask: the animal in their place)
        if (p.ghost && p.ghost.after) p.ghost.after(); // (drawn from the body as it is posed: a grapple's line from the fists)
        // name tag (and what they just caught) above the head
        tmpV.set(p.P.x, p.P.y + (p.beast || 2.05), p.P.z).project(camera);
        const dist = Math.sqrt((p.P.x - s.x) ** 2 + (p.P.z - s.z) ** 2);
        if (tmpV.z > 1 || dist > 70) { setHidden(p.label, true); if (p.busy) p.busy.hidden = true; pops.place(p.id, dt); }
        else {
          setHidden(p.label, false);
          if (p.sayT > 0) { p.sayT -= dt; p.label.textContent = `${p.name} · ${p.say}`; p.label.classList.add('say'); }
          else if (p.label.classList.contains('say')) { p.label.textContent = p.name; p.label.classList.remove('say'); }
          const lx = Math.round(((tmpV.x + 1) / 2) * w), ly = Math.round(((1 - tmpV.y) / 2) * h);
          if (lx !== p.lx || ly !== p.ly) { p.lx = lx; p.ly = ly; p.label.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -100%)`; } // (whole pixels: no restyle for a sliver)
          if (q.rc !== !!p.busy) { if (p.busy) { p.busy.remove(); p.busy = null; } else { p.busy = document.createElement('div'); p.busy.className = 'busy-pop'; p.busy.textContent = tt('In a race'); p.label.parentNode.append(p.busy); } }
          if (p.busy) { p.busy.hidden = false; p.busy.style.transform = `translate(${lx}px, ${ly - 34}px) translate(-50%, -100%)`; } // (away at ECHO RACER, standing before who runs it: racer/door.js)
          pops.place(p.id, dt, lx, ly - (p.busy ? 66 : 26)); // an emoji: just above the name
          const op = Math.round(Math.max(0.35, 1 - dist / 70) * 50) / 50;
          if (op !== p.op) { p.op = op; p.label.style.opacity = String(op); }
        }
      }
    },
  };
}
