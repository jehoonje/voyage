// Hairstyles (src/character/parts.js HAIR / HAIR_SDF): each in the creator's 공용 / 남 / 여 lists with a Korean name,
// each baking whole on both bodies (nothing cut off by its box), none coming through any hat, and none much slower
// to bake than the hairstyles that were there before.
//   node tools/hair-test.mjs
import { readFileSync } from 'fs';
import { bake } from '../src/character/bake.js';
import { partShape, HAIR, HAIR_OWN, HATS, BODY_KEYS, forBody, byBody } from '../src/character/parts.js';

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const OLD = ['crop', 'sidepart', 'bob', 'curly', 'long', 'ponytail', 'sidebraid', 'spiky', 'bun', 'twinbraid'];
const ADDED_F = ['pixie', 'straightbob', 'shagbob', 'curlybob', 'volcurls', 'layered', 'wolflong', 'curlymop', 'shortperm', 'curlyupdo'];
const ADDED_M = ['textured', 'tousled', 'slick', 'shaggy', 'mullet', 'wavy', 'tucked', 'curlymid', 'longshag'];
const keys = Object.keys(HAIR);

/* ---------- the lists ---------- */
ok('the ten that were there are all still there (a saved look keeps its hair; an older app knows these)', OLD.every((k) => keys.includes(k)));
ok('nineteen added from the lookbook: ten for 여, nine for 남', ADDED_F.every((k) => HAIR[k] && HAIR[k].body === 'f') && ADDED_M.every((k) => HAIR[k] && HAIR[k].body === 'm'));
ok('every hairstyle is shared (no body) or for m or f', keys.every((k) => !HAIR[k].body || BODY_KEYS.includes(HAIR[k].body)));
const L = { m: byBody(HAIR, 'm'), f: byBody(HAIR, 'f') };
ok('the existing ten sorted too: shared crop, side part, long, ponytail, bun; 여 the bob, curls and braids; 남 spiky',
  L.f.shared.join() === 'crop,sidepart,long,ponytail,bun' && ['bob', 'curly', 'sidebraid', 'twinbraid'].every((k) => HAIR[k].body === 'f') && HAIR.spiky.body === 'm');
ok('each body is offered its own and the shared ones, never the other\'s', forBody(HAIR, 'f').every((k) => HAIR[k].body !== 'm') && forBody(HAIR, 'm').every((k) => HAIR[k].body !== 'f'),
  `여 ${forBody(HAIR, 'f').length} · 남 ${forBody(HAIR, 'm').length}`);
ok('hair somebody of the story has of her own (Nova) is in none of the lists', Object.keys(HAIR_OWN).join() === 'longperm' && !HAIR.longperm);
const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
const missing = keys.filter((k) => !ko.includes(`'${HAIR[k].name}':`));
ok('every hairstyle has its Korean name', missing.length === 0, missing.join(', '));

/* ---------- whole, on both bodies ---------- */
const cut = [];
for (const k of [...keys, ...Object.keys(HAIR_OWN)]) for (const body of BODY_KEYS) {
  const s = partShape('hair', { hair: k, body }), q = bake('hair', { hair: k, body }, 3).position, eps = s.cell * 3 * 0.6;
  if (q.length < 300) { cut.push(`${k}/${body}: empty`); continue; }
  let hit = '';
  for (let i = 0; i < q.length; i += 3) for (let a = 0; a < 3; a++) {
    if (q[i + a] < s.box[0][a] + eps && !hit.includes('-' + 'xyz'[a])) hit += '-' + 'xyz'[a];
    if (q[i + a] > s.box[1][a] - eps && !hit.includes('+' + 'xyz'[a])) hit += '+' + 'xyz'[a];
  }
  if (hit && !(k === 'ponytail' && hit === '-z')) cut.push(`${k}/${body}: ${hit}`); // (the ponytail's tip has always grazed the back of its box)
}
ok('every hairstyle bakes whole on both bodies (its box cuts nothing off: a cut leaves a hole)', cut.length === 0, cut.join(' · '));

/* ---------- under every hat: nothing comes through ---------- */
const hats = Object.keys(HATS).filter((h) => h !== 'none'), through = [], above = [];
for (const k of keys) for (const hat of hats) {
  const hs = partShape('hat', { hat }).sdf, q = bake('hair', { hair: k, hat }, 3).position;
  let inside = 0, over = 0;
  for (let i = 0; i < q.length; i += 3) {
    const x = q[i], y = q[i + 1], z = q[i + 2];
    if (hs(x, y, z) < -0.002) inside++; // hair surface inside the hat's own stuff: it shows through it
    if (hat !== 'visor' && y > 1.13 + 0.05 * Math.max(0, -z) + 0.015 && hat !== 'pombeanie' && hat !== 'bandana') over++; // above a cap's rim
  }
  if (inside) through.push(`${k}+${hat}:${inside}`);
  if (over) above.push(`${k}+${hat}:${over}`);
}
ok(`no hairstyle comes through any hat (${keys.length} × ${hats.length}: bills, bands, brims, a bandana's tails)`, through.length === 0, through.slice(0, 8).join(' '));
ok('under a cap, nothing of the hair is left above its rim', above.length === 0, above.slice(0, 8).join(' '));
const pom = bake('hair', { hair: 'long', hat: 'pombeanie' }, 3).position, ban = bake('hair', { hair: 'long', hat: 'bandana' }, 3).position;
const maxY = (q, f) => { let m = 0; for (let i = 0; i < q.length; i += 3) if (f(q[i + 2])) m = Math.max(m, q[i + 1]); return m; };
ok('…the pom-pom beanie and the bandana come lower, and the hair stops where they do', maxY(pom, (z) => z > 0) < 1.065 && maxY(ban, (z) => z > 0) < 1.085, `${maxY(pom, (z) => z > 0).toFixed(3)} ${maxY(ban, (z) => z > 0).toFixed(3)}`);
const vis = bake('hair', { hair: 'curly', hat: 'visor' }, 3).position;
ok('…a visor is only a band: the hair still goes on over the top', maxY(vis, () => true) > 1.2);
const bare = bake('hair', { hair: 'long' }, 1.6), plain = bake('hair', { hair: 'long', cut: 0 }, 1.6);
ok('no hat: the hair is as it is (and the old cut: 0 still means no cut)', bare.position.length === plain.position.length && bare.position.every((v, i) => v === plain.position[i]));

/* ---------- bake time: the new ones no heavier than the ones that were there ---------- */
const time = (k) => { let b = 1e9; for (let r = 0; r < 3; r++) { const t = performance.now(); bake('hair', { hair: k }, 1.6); b = Math.min(b, performance.now() - t); } return b; }; // (best of three: a busy machine stalls a run now and then)
time('crop');
const tOld = OLD.map(time), tNew = [...ADDED_F, ...ADDED_M].map(time);
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
ok('the added hairstyles bake about as fast as the old ones (on average, and the slowest)', avg(tNew) < avg(tOld) * 1.5 && Math.max(...tNew) < Math.max(...tOld) * 1.8, // (one slowest sample is noisy: more room there)
  `avg ${Math.round(avg(tOld))} → ${Math.round(avg(tNew))} ms · slowest ${Math.round(Math.max(...tOld))} → ${Math.round(Math.max(...tNew))} ms`);

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
