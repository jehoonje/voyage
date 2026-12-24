// A whole catch, start to finish, in English and in Korean: cast, wait, strike, (fight), reel, land.
// The catch pays its XP once and the rod goes back to rest. (A translation-helper mix-up once threw
// inside landed(): the XP was paid, the state never left 'reel', and it paid again every frame.)
//
//   node tools/fishing-test.mjs            (English)
//   node tools/fishing-test.mjs ko         (Korean)
import * as THREE from 'three';

const LANG = process.argv[2] === 'ko' ? 'ko' : 'en';
// the i18n module reads these when it loads
globalThis.window = globalThis;
globalThis.location = { search: `?lang=${LANG}`, href: 'http://x/' };
globalThis.localStorage = { getItem: () => null, setItem() {}, key: () => null, length: 0 };
Object.defineProperty(globalThis, 'navigator', { value: { languages: [LANG], language: LANG }, configurable: true });
const els = new Map();
const stub = (id) => ({ id, hidden: true, textContent: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {} });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub(id)); return els.get(id); }, documentElement: {} };
globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(() => {}); // (its fish never come: it goes on all the same)

const { createFishing } = await import('../src/fishing.js');
const { findBank } = await import('../src/guide.js');
const { sample } = await import('../src/world.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  [${LANG}] ${name}${extra ? '  ' + extra : ''}`); };

// a bank to fish from
let bank = null;
for (let r = 0; r < 8000 && !bank; r += 400) for (let a = 0; a < 6.283 && !bank; a += 0.7) bank = findBank(Math.cos(a) * r, Math.sin(a) * r, 200);
const P = { x: bank.x, y: sample(bank.x, bank.z).h, z: bank.z, face: bank.face, vx: 0, vz: 0, grounded: true, swim: false };

let xp = 0, gains = 0;
const toasts = [], items = {};
const progress = {
  perks: { bite: 1, strike: 0 }, buff: () => ({ k: 0 }), state: { lvl: 6 },
  gain(n) { xp += n; gains++; }, toast(k, a, b) { toasts.push([k, a, b]); },
  logCatch: () => ({ first: true }), addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
};
const hero = { clipTime: 0, root: new THREE.Group(), play() { this.clipTime = 0; }, hand(side, v) { v.set(P.x, P.y + 1.2, P.z); } };
const fx = { splash() {}, smoke() {} };
const states = [];
const fishing = createFishing({ scene: new THREE.Scene(), P, hero, progress, fx, getWeather: () => 'fair', onPickup() {}, onCatch() {}, onState: (s) => states.push(s) });

ok('a bank was found to fish from', !!bank && fishing.canFish());
const DT = 1 / 30;
let landedCount = 0;
for (let round = 0; round < 3; round++) {
  const before = gains;
  ok(`round ${round + 1}: cast`, fishing.start());
  let guard = 0, threw = null;
  try {
    while (fishing.state !== 'off' && guard++ < 30 * 120) {
      hero.clipTime += DT;
      fishing.setHold(fishing.state === 'fight' && (guard % 10) < 6); // reel in, easing off now and then
      if (fishing.state === 'bite') fishing.reel();
      fishing.update(DT);
    }
  } catch (e) { threw = e; }
  ok(`round ${round + 1}: no error along the way`, !threw, threw ? String(threw) : '');
  ok(`round ${round + 1}: the rod comes back to rest`, fishing.state === 'off', fishing.state);
  const paid = gains - before;
  if (states.includes('show') || states.includes('trophy')) landedCount++;
  ok(`round ${round + 1}: XP paid at most once`, paid <= 1, `${paid} payouts`);
  states.length = 0;
}
ok('at least one fish was landed', landedCount > 0 && Object.keys(items).length > 0, JSON.stringify(items));
ok('every landed fish paid exactly once', gains === Object.values(items).reduce((a, b) => a + b, 0), `${gains} payouts, ${JSON.stringify(items)}`);
ok('catch messages are text', toasts.every((q) => typeof q[1] === 'string' && typeof q[2] === 'string'));
if (LANG === 'ko') ok('and in Korean', toasts.some((q) => /[가-힣]/.test(q[1] + q[2])), JSON.stringify(toasts.slice(-2)));

console.log(failed === 0 ? `\n[${LANG}] fishing checks passed` : `\n[${LANG}] ${failed} fishing check(s) failed`);
process.exit(failed ? 1 : 0);
