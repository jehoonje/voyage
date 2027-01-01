// Headless checks for meeting camps (src/hubs.js) and friends (src/friends.js, its local backend: the same
// answers the database's friend_request / friend_accept / friend_list give).
//
//   node tools/social-test.mjs
import { meetingCamps, nearestCamp, busiestCamp, spotNear, HUB_N } from '../src/hubs.js';
import { sample, biome } from '../src/world.js';
import { sitesWithin } from '../src/landmarks.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { createFriends } = await import('../src/friends.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- meeting camps ---------- */
const hubs = meetingCamps();
ok('there are meeting camps', hubs.length === HUB_N, `${hubs.length}`);
ok('the same for everyone', JSON.stringify(hubs) === JSON.stringify(meetingCamps()));
ok('on gentle, dry, pleasant ground', hubs.every((h) => ['forest', 'meadow', 'jungle'].includes(biome(sample(h.x, h.z))) && h.y > 1));
ok('clear of mines, ruins and lookouts', hubs.every((h) => !['mine', 'ruin', 'lookout'].some((k) => sitesWithin(k, h.x, h.z, 50).length)));
ok('spread out, but not far from the middle', hubs.every((h) => Math.hypot(h.x, h.z) < 3600) && hubs.every((a, i) => hubs.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) > 300)));
{
  let good = 0;
  for (const h of hubs) for (let k = 0; k < 20; k++) { const s = spotNear(h); if (s && Math.hypot(s.x - h.x, s.z - h.z) < 9 && sample(s.x, s.z).h > 0.3) good++; }
  ok('a new player starts a few steps from a camp fire, on land', good === hubs.length * 20, `${good}`);
}
ok('nearest camp', nearestCamp(hubs[2].x + 5, hubs[2].z).id === hubs[2].id);
{
  const crowd = [{ x: hubs[3].x + 3, z: hubs[3].z }, { x: hubs[3].x - 4, z: hubs[3].z + 2 }, { x: hubs[1].x, z: hubs[1].z }];
  const b = busiestCamp(crowd, hubs[0].x, hubs[0].z);
  ok('the busiest camp is where most people are', b.id === hubs[3].id && b.n === 2);
  ok('with nobody about, the nearest', busiestCamp([], hubs[1].x, hubs[1].z).id === hubs[1].id);
}

/* ---------- friends ---------- */
const online = [];
const mk = (uid, name) => createFriends({ local: true, getMe: () => ({ uid, name, lvl: 3 }), getOnline: () => online });
const A = mk('local-anna', 'Anna'), B = mk('local-ben', 'Ben'), C = mk(null, 'Guest');
await A.start(); await B.start(); await C.start();
ok('a signed-in player gets a 6-letter friend code', /^[A-Z2-9]{6}$/.test(A.code) && A.code !== B.code, A.code);
ok('a guest has no friends list', !C.signedIn && (await C.add(A.code)) === 'guest');
ok('a bad code is caught before asking', (await B.add('12')) === 'bad_code');
ok('an unknown code', (await B.add('ZZZZZZ')) === 'not_found');
ok('your own code', (await A.add(A.code)) === 'self');
ok('a request is sent', (await B.add(A.code.toLowerCase())) === 'sent' && B.relation('local-anna') === 'outgoing');
ok('asking twice', (await B.add(A.code)) === 'pending');
await A.refresh();
ok('they see it as a request', A.incoming.length === 1 && A.incoming[0].name === 'Ben' && A.relation('local-ben') === 'incoming');
ok('accepting makes you friends', (await A.accept('local-ben')) === true);
await B.refresh();
ok('on both sides', A.friends.length === 1 && B.friends.length === 1 && B.friends[0].name === 'Anna');
ok('asking again: already friends', (await B.add(A.code)) === 'already');
online.push({ id: 'local-anna-x7k2', name: 'Anna', x: 120, z: -40 }, { id: 'g-abc-12', name: 'Someone', x: 0, z: 0 });
ok('an online friend has a place', B.friends[0].at && B.friends[0].at.x === 120);
online.push({ id: 'local-anna-new1', name: 'Anna', x: 900, z: 0, t: 5 }); ok('of two entries of theirs, the latest word', B.friends[0].at.x === 900);
online.at(-1).nv = true; ok('one who takes no visits cannot be called over', B.call('local-anna') === 'shut'); online.pop();
ok('a presence id maps back to its account (guests to none)', B.accountOf('local-anna-x7k2') === 'local-anna' && B.accountOf('g-abc-12') === null
  && B.accountOf('3f1c2a9e-1b2c-4d5e-8f90-0123456789ab-q1w2e3') === '3f1c2a9e-1b2c-4d5e-8f90-0123456789ab');
ok('asked first by them: adding them back makes you friends at once', await (async () => {
  const D = mk('local-dora', 'Dora'); await D.start();
  await D.addId('local-anna');
  return (await A.add((await (async () => D.code)()))) === 'accepted';
})());
ok('removing ends it on both sides', (await B.remove('local-anna')) !== 'error' && (await A.refresh(), !A.relation('local-ben')) && B.friends.length === 0);

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
