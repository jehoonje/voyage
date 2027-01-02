// Racing friends (VERSUS): a room with a code of four letters, up to eight in it, over a broadcast channel of its own. Nobody runs the
// race for the others: each flies their own craft on their own device and says where it is, twelve times a second; whoever made the
// room lines them up, says when, and flies the crew that fills the empty places. Everything that arrives is checked: it comes from someone else's browser.
import { supabase } from '../supabase.js';
import { SHIP } from './ships.js';
import { isClean } from '../clean.js';
import { MAPS, HOME, byNo, mapOf } from './maps.js';

export const SEATS = 8, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', EVERY = 1 / 12, LOST = 7; // (no I, no O: read out loud they are 1 and 0); s without a word: gone
export const newCode = (rnd = Math.random) => Array.from({ length: 4 }, () => LETTERS[Math.floor(rnd() * LETTERS.length)]).join('');
export const isCode = (c) => typeof c === 'string' && c.length === 4 && [...c].every((l) => LETTERS.includes(l));
const num = (v, lim) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0), ID = /^[a-z0-9]{6,16}$/;
const nameOf = (n) => { const s = (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) : '') || 'Racer'; return isClean(s) ? s : '···'; }, shipOf = (s) => (typeof s === 'string' && Object.hasOwn(SHIP, s) ? s : 'echo1');
const OLD = [mapOf(HOME).no], KNOWN = MAPS.map((m) => m.no); // (an app from before there were maps says nothing of them: it knows the one)
/** a word off the channel → what it says, or null: [kind, …] */
export function hear(m) {
  if (!m || typeof m !== 'object' || !ID.test(m.i || '')) return null; const i = m.i;
  if (m.t === 'hi') return { t: 'hi', i, name: nameOf(m.n), ship: shipOf(m.s), host: m.h === 1, ask: m.a === 1, busy: m.b === 1, knows: Array.isArray(m.k) ? m.k.slice(0, 60).filter((v) => Number.isInteger(v)) : OLD, map: (byNo(m.c) || mapOf(HOME)).id };
  if (m.t === 'bye' || m.t === 'rd' || m.t === 'gr') return { t: m.t, i };
  if (m.t === 'go') { const at = m.c === undefined ? mapOf(HOME) : byNo(m.c); if (!at || !Array.isArray(m.g) || m.g.length < 2 || m.g.length > SEATS) return null; const g = m.g.map((q) => (Array.isArray(q) && (ID.test(q[0]) || /^bot[0-7]$/.test(q[0])) ? { id: q[0], name: nameOf(q[1]), ship: shipOf(q[2]) } : null)); return g.every(Boolean) && new Set(g.map((q) => q.id)).size === g.length ? { t: 'go', i, grid: g, map: at.id, laps: Math.max(1, Math.min(5, Math.round(num(m.l, 9)) || 3)) } : null; }
  if (m.t === 'st' && Array.isArray(m.c) && m.c.length <= SEATS) return { t: 'st', i, c: m.c.map((q) => (Array.isArray(q) && q.length >= 11 && (ID.test(q[0]) || /^bot[0-7]$/.test(q[0])) ? { id: q[0], x: num(q[1], 2e4), y: num(q[2], 2e3), z: num(q[3], 2e4), yaw: num(q[4], 10), vx: num(q[5], 500), vz: num(q[6], 500), steer: num(q[7], 1), boost: q[8] === 1, wreck: q[9] === 1, far: num(q[10], 1e6), time: q[11] > 0 ? num(q[11], 3600) : 0, laps: Array.isArray(q[12]) ? q[12].slice(0, 5).map((v) => num(v, 3600)) : [] } : null)).filter(Boolean) };
  return null;
}
function line(name, on, local) {
  if (local) { const b = new BroadcastChannel('voyage-' + name); b.onmessage = (e) => on(e.data); setTimeout(() => ready(), 30); let fn = null; const ready = () => { if (fn) fn(); }; return { send: (m) => b.postMessage(m), leave: () => b.close(), onReady(f) { fn = f; } }; }
  const ch = supabase.channel(name, { config: { broadcast: { self: false, ack: false } } }); let up = false, fn = null, lost = null; ch.on('broadcast', { event: 'm' }, ({ payload }) => on(payload)); ch.subscribe((s) => { if (s === 'SUBSCRIBED') { up = true; if (fn) fn(); } else if ((s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') && lost) lost(); });
  return { send: (m) => { if (up) ch.send({ type: 'broadcast', event: 'm', payload: m }).catch(() => {}); }, leave: () => { supabase.removeChannel(ch); }, onReady(f) { fn = f; if (up) f(); }, onLost(f) { lost = f; } };
}
/** me: { name, ship }; host: made it, rather than came by its code; map: where whoever makes it would race. on: { change(), start({ grid, laps, map }), lost() } */
export function openRoom(code, { me, host, map = HOME, local = false, on }) {
  const id = Array.from({ length: 10 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join(''), folk = new Map(), net = new Map(); let live = false, gone = false, sendAt = 0, hiT = 0, racing = false, mineIn = false, green = false, since = 0; const set_ = new Set(); const budget = new Map();
  const now = () => performance.now() / 1000, say = (m) => ch.send({ ...m, i: id }), hi = (ask = 0) => say({ t: 'hi', n: me.name, s: me.ship, h: host ? 1 : 0, a: ask, b: racing ? 1 : 0, k: KNOWN, ...(host ? { c: mapOf(map).no } : {}) });
  const ch = line('racer:' + code, (raw) => {
    const m = hear(raw); if (!m || m.i === id || gone) return; const t = now(), b = budget.get(m.i) || { k: 40, t }; b.k = Math.min(40, b.k + (t - b.t) * 24); b.t = t; if (b.k < 1) return; b.k -= 1; budget.set(m.i, b);
    if (m.t === 'hi') { if (!folk.has(m.i) && folk.size >= SEATS - 1) return; const was = folk.get(m.i); folk.set(m.i, { id: m.i, name: m.name, ship: m.ship, host: m.host, busy: m.busy, knows: m.knows, map: m.map, at: t }); if (m.ask) hi(); if (!was || was.ship !== m.ship || was.name !== m.name || was.busy !== m.busy || was.map !== m.map || was.knows.length !== m.knows.length) on.change(); }
    else if (m.t === 'bye') { if (folk.delete(m.i)) on.change(); } else if (m.t === 'rd') set_.add(m.i); else if (m.t === 'gr') { const f = folk.get(m.i); if (f && f.host) green = true; }
    else if (m.t === 'go') { const f = folk.get(m.i); if (f && f.host && !host && !racing && m.grid.some((q) => q.id === id)) { racing = true; set_.clear(); mineIn = green = false; on.start({ grid: m.grid, laps: m.laps, map: m.map }); } }
    else if (m.t === 'st') { const f = folk.get(m.i); if (f) f.at = t; for (const q of m.c) { if (q.id !== m.i && !(f && f.host && q.id.startsWith('bot'))) continue; net.set(q.id, { ...q, at: 0, heard: t }); } }
  }, local);
  ch.onReady(() => { live = true; hi(1); on.change(); }); if (ch.onLost) ch.onLost(() => on.lost());
  return {
    id, code, host, net, get live() { return live; }, get folk() { return [{ id, name: me.name, ship: me.ship, host, you: true }, ...folk.values()].sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0) || (a.id < b.id ? -1 : 1)); }, get hosted() { return host || [...folk.values()].some((f) => f.host); },
    setShip(s) { me.ship = s; hi(); on.change(); },
    /** where it is to be: as whoever made the room chose; but where everybody there knows of it, and else on the first map. behind: that it is so */
    get map() { const h = [...folk.values()].find((f) => f.host), to = host ? map : h ? h.map : HOME; return this.behind ? HOME : to; }, get behind() { const h = [...folk.values()].find((f) => f.host), no = mapOf(host ? map : h ? h.map : HOME).no; return [...folk.values()].some((f) => !f.knows.includes(no)); },
    setMap(id) { if (!host) return; map = mapOf(id).id; hi(); on.change(); },
    /** whoever made it: off they go, everyone in it and as many of the crew as there are places for */
    start(grid, laps) { const at = this.map, go = { t: 'go', g: grid.map((q) => [q.id, q.name, q.ship]), l: laps, c: mapOf(at).no }; racing = true; set_.clear(); mineIn = green = false; say(go); setTimeout(() => say(go), 350); on.start({ grid, laps, map: at }); },
    /** the course is up here: once it is so for everybody (or a good while has gone by) whoever made the room gives the word, and all the lamps begin together */
    ready() { if (!mineIn) { mineIn = true; since = now(); } say({ t: 'rd' }); if (host && !green && ([...folk.keys()].every((k) => set_.has(k)) || now() - since > 14)) { green = true; say({ t: 'gr' }); setTimeout(() => say({ t: 'gr' }), 200); } return green || now() - since > 20; },
    /** back in the room after a race */
    rest() { racing = false; set_.clear(); mineIn = green = false; net.clear(); hi(1); },
    /** once a frame; mine: the craft flown here */
    tick(dt, mine = null) { const t = now(); if ((hiT -= dt) <= 0) { hiT = 2.5; hi(); let ch2 = false; for (const [k, f] of folk) if (t - f.at > (racing ? 14 : LOST)) { folk.delete(k); ch2 = true; } if (ch2) on.change(); }
      if (mine && (sendAt -= dt) <= 0) { sendAt = EVERY; const r = (v, k = 10) => Math.round(v * k) / k; say({ t: 'st', c: mine.map((c) => [c.id, r(c.x), r(c.y), r(c.z), r(c.yaw, 1000), r(c.vx), r(c.vz), r(c.steer, 100), c.boosting ? 1 : 0, c.wreck > 0 ? 1 : 0, r(c.far), c.done && !c.est ? r(c.time, 1000) : 0, c.done ? c.lapT.map((v) => r(v, 1000)) : []]) }); } },
    leave() { if (gone) return; gone = true; say({ t: 'bye' }); setTimeout(() => ch.leave(), 120); },
  };
}
