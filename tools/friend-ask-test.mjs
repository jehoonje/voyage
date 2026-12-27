// Headless checks for a friend request reaching the other player (src/friends.js, its local backend, and the window
// in src/main.js):
//   · sending a request nudges the other account, whose list is read again at once (not at the next minute's poll)
//     and who is asked in a window
//   · the window stays until it is answered: ✕ declines, Accept makes you friends; nothing else closes it
//   · a request answered elsewhere (or taken back) takes its window away; one left unanswered comes back next time
//
//   node tools/friend-ask-test.mjs
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { createFriends } = await import('../src/friends.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- the nudge: B's request reaches A at once ---------- */
const asked = [], ONLINE = [], CALLS = [];
const mk = (uid, name, onRequest = () => {}) => createFriends({ local: true, getMe: () => ({ uid, name, lvl: 3 }), getOnline: () => ONLINE, onRequest, onCall: (c) => CALLS.push({ me: uid.slice(6), ...c }) });
const A = mk('local-anna', 'Anna', (r) => asked.push(r)), B = mk('local-ben', 'Ben');
await A.start(); await B.start();
ok('nothing waiting at first', A.incoming.length === 0 && asked.length === 0);
const sent = await B.add(A.code);
ok('Ben sends Anna a request', sent === 'sent');
await wait(600); // (the nudge travels, Anna's list is read again)
ok('Anna has it within a moment, without waiting for the poll', A.incoming.length === 1 && A.incoming[0].id === 'local-ben');
ok('and is asked about it', asked.length === 1 && asked[0].name === 'Ben');

/* ---------- answering: the other side hears at once too ---------- */
await A.accept('local-ben');
await wait(600);
ok('Anna accepts: Ben sees the friendship within a moment', B.relation('local-anna') === 'friend' && B.friends.length === 1);
await B.remove('local-anna');
await wait(600);
ok('Ben removes Anna: gone on her side within a moment', A.relation('local-ben') === '');
await B.add(A.code); await wait(600);
ok('a new request after that asks again', asked.length === 2);
await A.remove('local-ben'); await wait(600);
ok('declining (what ✕ does) takes it off both sides', A.incoming.length === 0 && B.outgoing.length === 0);
await B.add(A.code); await wait(600);
await B.remove('local-anna'); await wait(600);
ok('a request taken back by the sender is gone from Anna\'s list too', A.incoming.length === 0);
/* ---------- calling a friend over ('이리 와') ---------- */
{ await B.add(A.code); await wait(600); await A.accept('local-ben'); await wait(600);
  CALLS.length = 0; ONLINE.length = 0; ok('not online: said so, and nothing sent', B.call('local-anna') === 'away');
  ONLINE.push({ id: 'local-anna-t1', name: 'Anna', x: 10, z: 20 }, { id: 'local-ben-t1', name: 'Ben', x: 300, z: 40 });
  ok('Ben calls Anna over', B.call('local-anna') === 'called'); await wait(100);
  ok('Anna hears who, and where they stand as the world has it', CALLS.length === 1 && CALLS[0].me === 'anna' && CALLS[0].k === 'come' && CALLS[0].name === 'Ben' && CALLS[0].at.x === 300, JSON.stringify(CALLS));
  ok('not over and over', B.call('local-anna') === 'wait');
  A.answer('local-ben', true); await wait(100); ok('her answer comes back, once', CALLS.length === 2 && CALLS[1].me === 'ben' && CALLS[1].k === 'coming'); A.answer('local-ben', true); await wait(100); ok('  and no answer to what was not asked', CALLS.length === 2);
  const bc = new BroadcastChannel('echo-fr-inbox'); ONLINE.push({ id: 'local-eve-t1', name: 'Eve', x: 0, z: 0 }); for (const what of [{ from: 'local-eve', k: 'come' }, { from: 'local-nobody', k: 'come' }, 'x', { k: 'come' }, { from: 'local-ben', k: 'zap' }]) bc.postMessage({ to: 'local-anna', what }); await wait(100); bc.close();
  ok('a call from someone who is no friend, or that makes no sense, is not heard', CALLS.length === 2);
}
A.stop(); B.stop();

/* ---------- the window (main.js) ---------- */
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const win = main.slice(main.indexOf('function frShowNext()'), main.indexOf('function frCheckOpen()'));
ok('the window has ✕ and Accept, and no "Later"', win.includes('class="fr-x"') && win.includes('class="go fr-yes"') && !win.includes("tt('Later')"));
ok('✕ declines the request', /x\.onclick = async \(\) => \{[\s\S]{0,120}await friends\.remove\(r\.id\)/.test(win));
ok('Accept makes you friends', /yes\.onclick = async \(\) => \{[\s\S]{0,120}await friends\.accept\(r\.id\)/.test(win));
ok('nothing else closes it (no tap outside, no timer)', !/frModal\.addEventListener|setTimeout\(\(\) => \{ ?frModal\.hidden/.test(main));
ok('it is asked every time you play until answered (no "asked once" record)', !main.includes('echo-fr-asked'));
ok('answered elsewhere or taken back: its window goes', /onChange: \(\) => \{ renderSocial\(\); frCheckOpen\(\); \}/.test(main) && /!frStillAsking\(frShowing\.id\)\) \{ frModal\.hidden = true;/.test(main));
const fr = readFileSync(new URL('../src/friends.js', import.meta.url), 'utf8');
ok('in the game, the nudge rides a broadcast channel per account and carries nothing', /const inboxName = \(id\) => 'fr:' \+ id;/.test(fr) && /event: 'ping', payload: \{\}/.test(fr));

console.log(failed ? `\n${failed} FAILED` : '\nall friend-request checks passed');
process.exit(failed ? 1 : 0);
