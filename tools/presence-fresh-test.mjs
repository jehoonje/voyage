// Headless check that the "who is online" list stays honest (src/net.js): someone who stops beating is left off
// it even when the server still lists them, players on older builds (no beat) are listed as before, a channel
// that has quietly stopped carrying what you say is joined anew, a hidden app goes off everyone's list after a
// minute, and coming back to the app joins anew at once so the friends list and the map are fresh.
//   node tools/presence-fresh-test.mjs
import * as THREE from 'three';

const stub = () => ({ hidden: true, innerHTML: '', textContent: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, appendChild() {}, removeChild() {}, addEventListener() {}, setAttribute() {} });
const docListeners = [];
globalThis.document = { getElementById: () => stub(), createElement: () => stub(), body: stub(), visibilityState: 'visible', addEventListener(type, fn) { if (type === 'visibilitychange') docListeners.push(fn); } };
globalThis.addEventListener = () => {}; globalThis.innerWidth = 800; globalThis.innerHeight = 600;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const setVisible = (v) => { document.visibilityState = v ? 'visible' : 'hidden'; for (const f of docListeners) f(); };

// time: fake timers, so the waits run instantly
let clock = 0; const timers = [];
const realNow = performance.now.bind(performance);
performance.now = () => clock * 1000;
Date.now = () => 1.8e12 + clock * 1000;
globalThis.setTimeout = (fn, ms) => { timers.push({ at: clock + (ms || 0) / 1000, fn }); return timers.length; };
globalThis.clearTimeout = (id) => { if (timers[id - 1]) timers[id - 1].fn = null; };

// a fake Realtime: presence channels that echo your own track back (as Supabase does) unless told not to
const { supabase } = await import('../src/supabase.js');
const made = [];
let ref = 0, selfEcho = true;
supabase.channel = (name, opts) => {
  const key = opts?.config?.presence?.key;
  const ch = { name, key, tracks: [], untracks: 0, sends: 0, removed: false, dead: false, cb: null, state: {}, handlers: [],
    on(type, filter, fn) { if (type === 'presence') ch.handlers.push(fn); return ch; },
    subscribe(cb) { ch.cb = cb; setTimeout(() => cb('SUBSCRIBED'), 50); return ch; },
    sync() { if (!ch.dead && !ch.removed) for (const f of ch.handlers) f(); },
    track(s) {
      ch.tracks.push(s);
      if (!ch.dead && selfEcho) setTimeout(() => { ch.state = { ...ch.state, [key]: [{ ...s, presence_ref: String(++ref) }] }; ch.sync(); }, 200);
      return Promise.resolve('ok');
    },
    untrack() { ch.untracks++; const st = { ...ch.state }; delete st[key]; ch.state = st; return Promise.resolve('ok'); },
    send() { ch.sends++; return Promise.resolve('ok'); },
    presenceState() { return ch.state; } };
  made.push(ch);
  return ch;
};
supabase.removeChannel = (ch) => { if (ch) ch.removed = true; return Promise.resolve(); };

const { createNet } = await import('../src/net.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const world = () => made.filter((c) => c.name === 'presence:world');
const live = () => world().filter((c) => !c.removed).at(-1);
const cellSends = () => made.filter((c) => c.name !== 'presence:world').reduce((n, c) => n + c.sends, 0);
const s = { x: 0, y: 0, z: 0, face: 0, speed: 0, swim: false, sitting: false, fishing: false, grounded: true };
let net = null;
const advance = (secs, frames = true) => {
  const end = clock + secs;
  while (clock < end - 1e-9) {
    clock = Math.min(end, clock + 0.1);
    for (const t of timers) if (t.fn && t.at <= clock) { const f = t.fn; t.fn = null; f(); }
    if (frames && net) net.update(0.1, s);
  }
};
// others, as the server would list them on whichever world channel is live
const others = {};
let otherRef = 1000;
const put = (key, state) => { others[key] = [{ ...state, presence_ref: String(++otherRef) }]; const ch = live(); ch.state = { ...ch.state, ...others }; ch.sync(); };
const ids = () => net.onlinePeers.map((o) => o.id).sort().join(',');

net = createNet({ scene: new THREE.Group(), camera: new THREE.PerspectiveCamera(), local: false, onEvent() {} });
net.setMe({ id: 'me', name: 'Tester' });
net.start();
advance(1);
ok('joins the world channel and says where it stands', world().length === 1 && live().tracks.length >= 1);
const t0 = live().tracks[0];
ok('what it says carries a beat beside id, name, x, z (older builds read only those four)',
  ['id', 'name', 'x', 'z'].every((k) => k in t0) && Number.isFinite(t0.b), JSON.stringify(t0));

// an old build (no beat) and a new one (beats every 45 s) join; a third new one freezes (asleep, socket half-open)
put('old-1', { id: 'old-1', name: 'Old', x: 0, z: 0 });
put('new-1', { id: 'new-1', name: 'New', x: 25, z: 0, b: 1 });
put('zzz-1', { id: 'zzz-1', name: 'Sleepy', x: 50, z: 0, b: 7 });
advance(0.2);
ok('all three are listed', ids() === 'new-1,old-1,zzz-1', ids());
let nb = 1;
for (let i = 0; i < 5; i++) { advance(45); put('new-1', { id: 'new-1', name: 'New', x: 25, z: 0, b: ++nb }); }
advance(5);
ok('someone whose beat stopped is left off after a while, though the server still lists them',
  ids() === 'new-1,old-1' && 'zzz-1' in live().state, ids());
ok('the map count follows', net.online === 3, `online ${net.online}`);
put('zzz-1', { id: 'zzz-1', name: 'Sleepy', x: 50, z: 0, b: 8 });
ok('…and is back as soon as they beat again', ids() === 'new-1,old-1,zzz-1', ids());
ok('a player on an older build (no beat) stays listed as long as the server lists them', ids().includes('old-1'));
delete others['zzz-1']; { const st = { ...live().state }; delete st['zzz-1']; live().state = st; live().sync(); }
ok('someone who leaves is gone at once', ids() === 'new-1,old-1', ids());

// own entry keeps coming back: no needless rejoins over ten minutes (beats from new-1 keep it listed)
const before = world().length;
for (let i = 0; i < 13; i++) { advance(45); put('new-1', { id: 'new-1', name: 'New', x: 25, z: 0, b: ++nb }); }
ok('a healthy channel is not joined again', world().length === before, `${world().length - before} rejoin(s)`);

// the channel goes quiet without closing (what it says never comes back)
live().dead = true;
advance(110);
ok('a channel that quietly stopped carrying what you say is joined anew', world().length === before + 1 && world()[before - 1].removed, `${world().length} channel(s)`);
advance(1);
ok('…and you say where you are on it again', live().tracks.length >= 1);
put('new-1', { id: 'new-1', name: 'New', x: 25, z: 0, b: ++nb });
ok('…and the list comes back from it', ids() === 'new-1,old-1', ids());

// hidden (another app, a hidden tab): a short look away changes nothing
let n0 = world().length, tr0 = live().tracks.length;
setVisible(false); advance(10); setVisible(true); advance(1);
ok('a short look away (10 s) changes nothing', world().length === n0 && live().untracks === 0);
// a minute away: off the list and quiet nearby; the worker tick keeps calling update meanwhile
setVisible(false);
advance(30);
ok('half a minute out of sight: still listed', live().untracks === 0);
advance(35);
ok('a minute out of sight: off everyone\'s list', live().untracks === 1);
tr0 = live().tracks.length; const c0 = cellSends();
advance(120);
ok('…and it says nothing more while away (world or nearby)', live().tracks.length === tr0 && cellSends() === c0, `${live().tracks.length - tr0} track(s), ${cellSends() - c0} send(s)`);
// meanwhile someone else left and someone joined; back in sight, the list is fresh at once
n0 = world().length;
delete others['new-1']; others['late-1'] = [{ id: 'late-1', name: 'Late', x: 0, z: 25, b: 1, presence_ref: 'x' }];
setVisible(true);
advance(0.1);
ok('back in sight: the world channel is joined anew', world().length === n0 + 1);
ok('…the old list is not shown meanwhile', !ids().includes('new-1'), ids());
live().state = { ...live().state, ...others }; advance(0.2); live().sync();
ok('…the fresh list shows who is there now', ids() === 'late-1,old-1', ids());
advance(1);
ok('…and you are on it again', live().tracks.length >= 1 && cellSends() > c0);

// a phone asleep (no frames, no timers at all), back after five minutes
const tSleep = clock; setVisible(false);
clock += 300; // nothing ran
n0 = world().length;
setVisible(true); advance(0.1);
ok('woken after a sleep of five minutes: joined anew at once', world().length === n0 + 1, `${clock - tSleep | 0} s`);

// a server that never echoes your own entry: never a rejoin on that account
net.stop();
selfEcho = false;
const net2 = createNet({ scene: new THREE.Group(), camera: new THREE.PerspectiveCamera(), local: false, onEvent() {} });
n0 = world().length;
net2.setMe({ id: 'me2', name: 'Two' }); net2.start(); net = net2;
advance(600);
ok('with no echo of your own entry, it never churns the channel', world().length === n0 + 1, `${world().length - n0} join(s)`);
net2.stop();

// a phone: its page is stopped within seconds of being put away, so it says goodbye at once
selfEcho = true; globalThis.matchMedia = () => ({ matches: true });
const net3 = createNet({ scene: new THREE.Group(), camera: new THREE.PerspectiveCamera(), local: false, onEvent() {} }); net3.setMe({ id: 'me3', name: 'Three' }); net3.start(); net = net3; advance(2);
{ const c = live(), u = c.untracks; setVisible(false); ok('a phone put away is off the list at once', c.untracks === u + 1); const k = c.tracks.length; advance(8); ok('…and says nothing meanwhile', c.tracks.length === k); setVisible(true); advance(0.5); ok('a glance at something else: back on it at once, on the same channel', live() === c && c.tracks.length === k + 1);
  net3.shut = true; advance(0.3); ok('no visits: told to everyone at once', c.tracks.at(-1).nv === 1); net3.shut = false; advance(0.3); ok('and taken back as fast', !('nv' in c.tracks.at(-1))); }
net3.stop();

performance.now = realNow;
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
