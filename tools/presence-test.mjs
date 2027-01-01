// Headless check of the world presence channel's upkeep (src/net.js): where you stand is sent only now and
// then (Supabase limits presence per client and closes the channel past it), and a closed channel is joined
// again after a wait, with the last state tracked again.
//   node tools/presence-test.mjs
import * as THREE from 'three';

const stub = () => ({ hidden: true, innerHTML: '', textContent: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, appendChild() {}, removeChild() {}, addEventListener() {}, setAttribute() {} });
globalThis.document = { getElementById: () => stub(), createElement: () => stub(), body: stub(), visibilityState: 'visible', addEventListener() {} };
globalThis.addEventListener = () => {}; globalThis.innerWidth = 800; globalThis.innerHeight = 600;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

// a fake Realtime: channels that subscribe at once and can be closed from outside, counting track calls
const { supabase } = await import('../src/supabase.js');
const made = [];
supabase.channel = (name) => {
  const ch = { name, tracks: 0, removed: false, cb: null, state: {},
    on() { return ch; },
    subscribe(cb) { ch.cb = cb; setTimeout(() => cb('SUBSCRIBED'), 5); return ch; },
    track() { ch.tracks++; return Promise.resolve('ok'); },
    send() { return Promise.resolve('ok'); },
    untrack() { return Promise.resolve('ok'); },
    presenceState() { return ch.state; } };
  made.push(ch);
  return ch;
};
supabase.removeChannel = (ch) => { if (ch) ch.removed = true; return Promise.resolve(); };

// time: fake timers, so the waits run instantly
let clock = 0; const timers = [];
const realNow = performance.now.bind(performance);
performance.now = () => clock * 1000;
Date.now = () => 1.8e12 + clock * 1000;
globalThis.setTimeout = (fn, ms) => { timers.push({ at: clock + ms / 1000, fn }); return timers.length; };
globalThis.clearTimeout = (id) => { if (timers[id - 1]) timers[id - 1].fn = null; };
const advance = (secs, net, s) => {
  const end = clock + secs;
  while (clock < end) {
    clock = Math.min(end, clock + 0.1);
    for (const t of timers) if (t.fn && t.at <= clock) { const f = t.fn; t.fn = null; f(); }
    if (net) net.update(0.1, s);
  }
};

const { createNet } = await import('../src/net.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const net = createNet({ scene: new THREE.Group(), camera: new THREE.PerspectiveCamera(), local: false, onEvent() {} });
net.setMe({ id: 'user1', name: 'Tester' });
net.start();
const s = { x: 0, y: 0, z: 0, face: 0, speed: 3, swim: false, sitting: false, fishing: false, grounded: true };
const world = () => made.filter((c) => c.name === 'presence:world');
advance(0.5, net, s);
ok('joins the world channel', world().length === 1);
// walk for a minute, moving every frame
const t0 = world()[0].tracks;
for (let i = 0; i < 600; i++) { s.x += 0.5; advance(0.1, net, s); }
const perMin = world()[0].tracks - t0;
ok('where you stand goes out only a few times a minute while you move', perMin >= 3 && perMin <= 5, `${perMin} per minute`);
// stand still for three minutes
const t1 = world()[0].tracks;
advance(180, net, s);
ok('and now and then while you stand still', world()[0].tracks - t1 >= 3 && world()[0].tracks - t1 <= 5, `${world()[0].tracks - t1} in 3 min`);

// someone else shows up on the channel
world()[0].state = { 'other-1': [{ id: 'other-1', name: 'Friend', x: 10, z: 10 }] };
world()[0].cb('SUBSCRIBED'); // a sync comes with the next subscribe callback in the fake
ok('another explorer is counted', net.online === 2, `online ${net.online}`);

// the server closes the channel (a rate limit)
world()[0].cb('CHANNEL_ERROR');
ok('a closed channel is let go; its explorers stay for the moment it takes', world()[0].removed && net.online === 2);
advance(4, net, s);
ok('back within a few seconds the first time', world().length === 2 && !world()[1].removed);
ok('and says where you stand again', world()[1].tracks >= 1, `${world()[1].tracks} track(s)`);
// closed again at once: the wait grows, and nobody is shown meanwhile
world()[1].cb('CLOSED'); advance(10, net, s);
ok('closed again: it does not rush back in, and nobody is listed', world().length === 2 && net.online === 1);
advance(40, net, s); ok('…and then comes back', world().length === 3);
world()[2].cb('CLOSED'); advance(40, net, s); ok('a third time: it waits longer still', world().length === 3);
advance(60, net, s); ok('…and comes back', world().length === 4);
// one person once
const U = '3f1c2a9e-1b2c-4d5e-8f90-0123456789ab', V = '4f1c2a9e-1b2c-4d5e-8f90-0123456789ab', ch = world()[3];
ch.state = { a: [{ id: U + '-old1', name: 'Una', x: 0, z: 0, b: 1 }], g: [{ id: 'g-abc-1', name: 'Guest', x: 5, z: 5, b: 1 }], h: [{ id: 'g-abc-2', name: 'Guest', x: 5, z: 5, b: 1 }] }; ch.cb('SUBSCRIBED'); advance(5, net, s);
ch.state = { ...ch.state, b: [{ id: U + '-new2', name: 'Una', x: 900, z: 0, b: 1, nv: 1 }] }; ch.cb('SUBSCRIBED');
{ const l = net.onlinePeers, u = l.filter((o) => o.id.startsWith(U)); ok('somebody on two devices, or back after a reload, is one person, where they last were', u.length === 1 && u[0].x === 900 && u[0].nv === true && l.length === 3 && net.online === 4, `${l.length} others`); }
net.setMe({ id: V }); ch.state = { ...ch.state, c: [{ id: V + '-else', name: 'Me', x: 1, z: 1, b: 1 }] }; ch.cb('SUBSCRIBED'); ok('and one’s own other device is not somebody else', net.online === 4);
net.stop();
ok('leaving stops the retries', (advance(400, null, s), world().length === 4));

performance.now = realNow;
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
