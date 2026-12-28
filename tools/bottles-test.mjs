// Headless checks for the message bottles (src/bottles.js): from every beach a signed-in explorer's note reaches the
// server, with a dry shore by the sea for it to wash up on, and the game says it is gone only once the server has it.
//
//   node tools/bottles-test.mjs
import * as THREE from 'three';
import { sample } from '../src/world.js';
import { boggy } from '../src/swamp.js';
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { createBottles } = await import('../src/bottles.js');
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const P = { x: 0, y: 0, z: 0, face: 0 };
let sent = [], said = [], answer = async () => ({ ok: true }), guest = false;
const mk = () => createBottles({ scene: new THREE.Scene(), camera: null, P, progress: { toast: (k, t, s) => said.push([t, s]), gain() {} }, fx: { splash() {}, sparkle() {} },
  models: null, hero: { hand() {} }, read() {}, isGuest: () => guest, db: { bottlesNear: async () => [], floatBottle: (o) => { sent.push(o); return answer(o); } } });

/* beaches all over the land, from the first plaza to past the burning ring */
let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const beaches = [], look = mk();
for (let k = 0; beaches.length < 150; k++) {
  const r = [300, 1500, 5000, 15000, 45000][k % 5] * Math.sqrt(rnd()), a = rnd() * 6.283, sx = Math.sin(a * 7), sz = Math.cos(a * 7);
  for (let i = 0; i < 80; i++) {
    P.x = Math.sin(a) * r + sx * i * 10; P.z = Math.cos(a) * r + sz * i * 10;
    const h = sample(P.x, P.z).h;
    if (h > -0.9 && h < 3 && look.canFloat()) { beaches.push([P.x, P.z]); break; }
  }
}
let tries = 0, wet = 0, near = 0;
const bySea = (x, z) => { for (let i = 0; i < 16; i++) for (const r of [4, 8]) if (sample(x + Math.sin(i * 0.3927) * r, z + Math.cos(i * 0.3927) * r).h < -0.25) return true; return false; };
answer = async () => ({ ok: false }); // (nothing said about these)
for (const [x, z] of beaches) for (let t = 0; t < 6; t++) {
  P.x = x; P.z = z; mem.clear(); tries++;
  const n = sent.length; mk().float('hello');
  if (sent.length === n) continue;
  const o = sent.at(-1), s = sample(o.x, o.z);
  if (!(s.h > 0 && s.h < 1.2) || s.riv || boggy(s) || !bySea(o.x, o.z)) wet++;
  if (Math.hypot(o.x - x, o.z - z) < 90) near++;
}
ok('every bottle set afloat goes to the server', sent.length === tries, `${sent.length}/${tries} from ${beaches.length} beaches`);
ok('each to a dry shore with the sea beside it', wet === 0, `${wet} odd`);
ok('and nearly all of them well away', near < tries * 0.02, `${near} within 90 m`);
await wait(1500);

/* what is said, and when */
[P.x, P.z] = beaches[0];
const toss = async (reply, asGuest = false) => { mem.clear(); sent = []; said = []; guest = asGuest; answer = reply; mk().float('hello'); await wait(1500); };
const GONE = 'Off it goes on the waves', has = (t) => said.some((s) => s[0] === t);
await toss(async () => ({ ok: true })); ok('kept by the server: gone', has(GONE) && said.length === 1);
let late; await toss(() => new Promise((r) => { late = r; })); ok('no answer yet: nothing said', said.length === 0);
late({ ok: true }); await wait(20); ok('the answer comes: gone', has(GONE) && said.length === 1);
await toss(async () => ({ ok: false })); ok('not kept: said so, and never that it is gone', !has(GONE) && has("The sea didn't take this one"));
await toss(async () => { throw new Error('offline'); }); ok('no connection: the same', !has(GONE) && has("The sea didn't take this one"));
await toss(async () => ({ ok: false, why: 'words' })); ok('its words turned back: said so', !has(GONE) && has('The sea gave this one back'));
await toss(async () => ({ ok: true }), true); ok('a guest: nothing sent, and told to sign in', sent.length === 0 && said.length === 1 && /^Sign in/.test(said[0][1]));

const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
ok('in Korean', [GONE, 'Try from another beach'].every((k) => ko.includes(`'${k}':`)));
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
