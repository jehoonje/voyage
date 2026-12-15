// The plaza's treats (src/xmasTreats.js, xmasParty.js, main.js): a gingerbread man eaten from the hand (twice as quick
// for 10 minutes, one at a time; it comes back to the plaza a minute later), the presents double-tapped once a Korean
// day for five crafting materials, and the felled tree back within 10 s.
//   node tools/xmas-treats-test.mjs
import { readFileSync } from 'fs';
import { GINGER, GIFT, EAT_LEN, eatPose, kstDay, giftReady, rollGift } from '../src/xmasTreats.js';
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const M = src('main.js'), X = src('xmasParty.js'), C = src('cooking.js'), K = src('i18n/ko.js'), PR = src('progress.js');

/* ---------- the gingerbread man ---------- */
ok('twice as quick, for 10 minutes', GINGER.mult === 2 && GINGER.secs === 600 && /progress\.addBuff\('ginger', GINGER\.mult - 1, GINGER\.secs\)/.test(M)
  && /\* \(1 \+ progress\.buff\('ginger'\)\.k\)/.test(M));
ok('one at a time: no second while the first still works', /const b = progress\.buff\('ginger'\);\s*\n\s*if \(b\.k\) \{ progress\.toast\('Gingerbread', tt\('Already full of gingerbread'\)/.test(M));
ok('the button by one, while not already eating', /mode = 'eatGinger'; label = tt\('Eat the gingerbread man'\)/.test(M) && /else if \(mode === 'eatGinger' && nearGinger\) eatGinger\(nearGinger\);/.test(M));
// the motion: the arm up to the mouth, three bites (the head dipping to each), down again; less of it at each bite
const f = (t) => eatPose(t);
ok('held up at the mouth for the bites', f(1.1).pose.armRX < -1.4 && f(1.1).pose.elbowR < -1.8);
ok('three bites: the head goes to the hand for each, and a third is gone after each', [0.8, 1.35, 1.9].every((b) => f(b).pose.headX > 0.1) && f(0.7).left === 1
  && Math.abs(f(1.0).left - 2 / 3) < 0.002 && Math.abs(f(1.5).left - 1 / 3) < 0.002 && f(2.0).left === 0);
ok('…and the arm down again at the end', Math.abs(f(EAT_LEN).pose.armRX) < 0.01 && EAT_LEN > 2 && EAT_LEN < 4);
ok('the gingerbread man rides the right fist while eaten', /hero\.point\('handR', \[0, -0\.07, 0\.03\], eating\.snack\.position\)/.test(M) && /gingerSnack\(\)/.test(X));
ok('walking off mid-bite finishes it at once (and the quickness still comes)', /const eatP = eatStep\(dt, inp\.mag > 0\.35 \|\| !onFoot \|\| P\.swim\)/.test(M) && /if \(eating\.t >= EAT_LEN \|\| moving\)/.test(M));
ok('eaten, it is gone from the plaza, and back a minute later, growing up out of the snow',
  /eatGinger\(gi\) \{ if \(!gi \|\| gi\.gone\) return false; gi\.gone = GINGER_BACK; gi\.m\.visible = false; gi\.solid\.eaten = true; return true; \}/.test(X)
  && /export const GINGER_BACK = 60;/.test(X) && /gi\.m\.scale\.setScalar\(gi\.sc \* Math\.max\(0\.02, ease\(1 - gi\.gone \/ GINGER_GROW\)\)\)/.test(X)
  && /for \(const s of P\.solids\) if \(!s\.eaten\) out\.push\(s\);/.test(X));
ok('the buff shows among the others', /tt\('Gingerbread'\)\} ×\$\{1 \+ gb\.k\}/.test(C));

/* ---------- the presents ---------- */
ok('the Korean day: it turns at midnight in Seoul (15:00 UTC)', kstDay(Date.UTC(2026, 11, 15, 14, 59)) === '2026-12-15' && kstDay(Date.UTC(2026, 11, 15, 15, 0)) === '2026-12-16');
ok('once a day: opened today, not again until tomorrow', !giftReady('2026-12-15', Date.UTC(2026, 11, 15, 3)) && giftReady('2026-12-15', Date.UTC(2026, 11, 15, 15, 1)) && giftReady('', Date.UTC(2026, 11, 15)));
let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const seen = new Set(); let allFive = true;
for (let i = 0; i < 300; i++) { const g = rollGift(rnd); const tot = Object.values(g).reduce((a, b) => a + b, 0); if (tot !== 5 || Object.keys(g).some((k) => !GIFT.from.includes(k))) allFive = false; Object.keys(g).forEach((k) => seen.add(k)); }
ok('five things each time, from the crafting materials (wood, iron, copper, crystal), at random', allFive && seen.size === 4 && GIFT.n === 5);
ok('a double tap on the presents, within reach, opens them', /if \(giftTap\(x, y\)\) return;/.test(M) && /giftRay\.ray\.intersectBox\(box, giftAt\)/.test(M)
  && /Math\.hypot\(hit\.x - P\.x, hit\.z - P\.z\) > GIFT\.reach/.test(M) && /t - lastTap\.t < 420/.test(M));
ok('the day kept with your progress (once a day for each player)', /openedGift\(day\) \{ st\.giftDay = String\(day\)\.slice\(0, 10\); dirty = true; \}/.test(PR) && /giftDay: st\.giftDay/.test(PR)
  && /progress\.openedGift\(kstDay\(now\)\)/.test(M) && /if \(!giftReady\(progress\.state\.giftDay, now\)\)/.test(M));
ok('a full bag: nothing taken, the day not used up', /if \(!kept\) \{ progress\.toast\('Presents', tt\('Your bag is full'\)/.test(M) && M.indexOf("tt('Your bag is full')") < M.indexOf('progress.openedGift('));

/* ---------- the tree: back within 10 s ---------- */
const after = +(/const REGROW_AFTER = ([\d.]+);/.exec(X) || [])[1], grow = +(/const REGROW = ([\d.]+);/.exec(X) || [])[1];
ok('a felled tree, once gone, is standing again within 10 s', after + grow <= 10 && after > 0 && grow > 2, `${after} s + ${grow} s growing`);

/* ---------- words ---------- */
ok('in Korean', ["'Eat the gingerbread man': '진저맨 먹기'", "'Twice as quick on your feet for 10 minutes'", "\"You have opened today's presents\"", "'A present for you'", "'Gingerbread': '진저맨'"].every((w) => K.includes(w)));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
