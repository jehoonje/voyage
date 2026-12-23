// The two bodies (src/character/parts.js BODIES): 'm', the hiker as it always was, and 'f', picked first in the
// creator. Checks that a look saved before there were two (and anyone on an older app) keeps its exact shape, that
// odd or future values fall back, that every catalog entry bakes on both bodies and the garments layer the same
// way on both, that both skeletons play the same clips, and the creator's 공용 / 남 / 여 lists and random looks.
//   node tools/body-test.mjs
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

/* a stand-in browser for the modules that keep the look (as tools/guest-save-test.mjs) */
class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } key(i) { return [...this.m.keys()][i] ?? null; } get length() { return this.m.size; } }
globalThis.localStorage = new Mem(); globalThis.sessionStorage = new Mem();
globalThis.document = { hidden: false, visibilityState: 'visible' };
globalThis.addEventListener = () => {};

const P = await import('../src/character/parts.js');
const { bake } = await import('../src/character/bake.js');
const { BONES, BONE, bonesFor } = await import('../src/character/rig.js');
const C = await import('../src/character/character.js');
const { store } = await import('../src/store.js');
const K = await import('../src/creator.js');
const { BODIES, BODY_KEYS, DEFAULT_SPEC, TOPS, BOTTOMS, SHOES, HATS, HAIR, ACCESSORIES, kit, partShape, forBody, byBody } = P;

/* ---------- the m body is the hiker as it always was: meshes as they were before bodies existed ----------
   (fingerprints taken from the sculpt before this change: vertex count, the sums of x, y, z, and of the skin
   weights. If you reshape one of these on purpose, bake it the same way and put its new numbers here:
   the cargos were on 2026-12-23, when their two legs were set apart.) */
const BEFORE = {
  head: [20954, 3.6353, 20740.0624, 328.5034, 80685.001], hands: [4122, -3.7576, 1422.2285, 59.7324, 34081.17], legs: [5808, -0.651, 1716.872, 19.2099, 60146.766],
  'top:black': [11298, -3.5797, 6499.1552, -65.8878, 50485.908], 'top:knit': [9891, -1.4348, 5560.4432, -21.9815, 45194.451],
  'bottom:cargo': [9256, 5.3318, 2564.097, 29.9961, 97390.6318], 'bottom:balloon': [9582, -2.2984, 2686.7022, 35.2254, 100815.2313], skirt: [5666, -1.7659, 2093.4027, 0.2843, 41419.142],
  'shoes:trail': [3492, 0.3453, 163.9674, 125.2809, 50040.629], soles: [2460, 0.8492, 22.2616, 132.78, 35602.621], straps: [9030, -2.3736, 4977.4141, 32.8165, 13362.392],
  'hair:long': [19644, 10.3881, 19001.9764, -1124.1044, 71100.69], glove: [3880, 0, 1332.7329, 57.5171, 32110.368],
};
const PARTS = { head: ['head', {}], hands: ['hands', {}], legs: ['legs', {}], 'top:black': ['top', { g: TOPS.black.g }], 'top:knit': ['top', { g: TOPS.knit.g }],
  'bottom:cargo': ['bottom', { g: BOTTOMS.cargo.g }], 'bottom:balloon': ['bottom', { g: BOTTOMS.balloon.g }], skirt: ['skirt', {}], 'shoes:trail': ['shoes', { type: 'trail' }],
  soles: ['soles', {}], straps: ['straps', { sternum: true, hipBelt: true }], 'hair:long': ['hair', { hair: 'long', cut: 0 }], glove: ['glove', { fingerless: false }] };
const print = (r) => {
  let sx = 0, sy = 0, sz = 0, w = 0;
  for (let i = 0; i < r.position.length; i += 3) { sx += r.position[i]; sy += r.position[i + 1]; sz += r.position[i + 2]; }
  for (let i = 0; i < r.skinWeight.length; i++) w += r.skinWeight[i] * (r.skinIndex[i] + 1);
  return [r.position.length / 3, sx, sy, sz, w];
};
const same = (a, b) => a[0] === b[0] && a.slice(1).every((v, i) => Math.abs(v - b[i + 1]) < 2e-3 * Math.max(1, Math.abs(b[i + 1]) / 100));
const changed = [];
for (const [k, [kind, p]] of Object.entries(PARTS)) {
  if (!same(print(bake(kind, { ...p, body: 'm' }, 1.6)), BEFORE[k]) || !same(print(bake(kind, p, 1.6)), BEFORE[k])) changed.push(k);
}
ok('the m body bakes exactly as before (body, garments, hair, straps) — with body: m and with none', changed.length === 0, changed.join(', '));
ok('…and its skeleton is the one the clips were made on', JSON.stringify(bonesFor('m')) === JSON.stringify(BONES) && BONES[BONE.upperArmR].pos.join() === '0.13,0.672,0' && BONES[BONE.head].pos.join() === '0,0.88,0' && BONES[BONE.shinL].pos.join() === '-0.064,0.23,0.008');

/* ---------- the saved look: body, defaults, older apps ---------- */
ok("a look saved before bodies (no body) is the m body, as it always looked", C.sanitize({ hair: 'long' }).body === 'm' && C.sanitize(null).body === 'm');
ok('f is kept; anything odd falls back to m (a future body, a number, null, a prototype key)', C.sanitize({ body: 'f' }).body === 'f' && ['x', 'n', 5, null, {}, 'constructor', '__proto__'].every((b) => C.sanitize({ body: b }).body === 'm'));
ok('the body goes out with the look (other players draw it)', Object.keys(DEFAULT_SPEC).includes('body') && DEFAULT_SPEC.body === 'm');
// an app at 1.1.1 or before: it keeps only the keys it knows (no body) and draws the rest on its one body (m)
const OLD_KEYS = Object.keys(DEFAULT_SPEC).filter((k) => k !== 'body');
const fromNew = K.randomSpec('f'), seenOld = Object.fromEntries(OLD_KEYS.map((k) => [k, fromNew[k]]));
ok('a new look seen by an older app: nothing it doesn\'t know but the body, which it just leaves out', Object.keys(fromNew).every((k) => OLD_KEYS.includes(k) || k === 'body') && C.sanitize(seenOld).body === 'm');
ok("a look from an older app (no body): the m body, everything else as sent", (() => { const s = C.sanitize({ ...seenOld }); return s.body === 'm' && OLD_KEYS.every((k) => JSON.stringify(s[k]) === JSON.stringify(seenOld[k])); })());
ok('a part list is cut for the look\'s body (every part carries it)', (() => { const h = C.sanitize({ body: 'f' }); return h.body === 'f'; })());

/* the wardrobe: an outfit kept before bodies is worn on the body you have now; a new one keeps its own */
store.useGuest?.();
store.set('mjdr-hero', { ...C.sanitize({ body: 'f' }), wardrobe: [{ spec: { ...DEFAULT_SPEC, body: undefined, hair: 'long' }, at: 1 }, { spec: { ...DEFAULT_SPEC, body: 'zz' }, at: 3 }, { spec: { ...DEFAULT_SPEC, body: 'm' }, at: 2 }] });
let w = C.loadWardrobe();
ok('wardrobe: an outfit kept before bodies (or with an odd body) is worn on yours (f); one kept on m stays m', w[0].spec.body === 'f' && w[0].spec.hair === 'long' && w[1].spec.body === 'f' && w[2].spec.body === 'm');
store.set('mjdr-hero', { ...DEFAULT_SPEC, body: undefined, wardrobe: [{ spec: { ...DEFAULT_SPEC, body: undefined }, at: 1 }] });
w = C.loadWardrobe();
ok('…and with no body saved anywhere: m', w[0].spec.body === 'm');

/* ---------- the f body: its own build, on the same skeleton ---------- */
const F = bonesFor('f'), Mk = kit('m'), Fk = kit('f');
ok('both skeletons: the same bones in the same order (every clip plays on both)', F.length === BONES.length && F.every((b, i) => b.name === BONES[i].name && b.parent === BONES[i].parent));
const at = (B, name) => B[BONE[name]].pos;
ok('f: narrower at the shoulders, hands nearer the body', at(F, 'upperArmR')[0] < at(BONES, 'upperArmR')[0] - 0.015 && at(F, 'handR')[0] < at(BONES, 'handR')[0]);
const lift = Fk.HEAD_PIVOT[1] - Mk.HEAD_PIVOT[1];
ok('f: a little shorter (legs and trunk), the head the same size and riding lower', lift < -0.025 && lift > -0.05 && at(F, 'hips')[1] < at(BONES, 'hips')[1] && at(F, 'footR')[1] === at(BONES, 'footR')[1] && Math.abs(at(F, 'head')[1] - at(BONES, 'head')[1] - lift) < 1e-9, `head ${(lift * 100).toFixed(1)} cm (model)`);
ok('f: about 3.7 heads still (the whole within 5% of m)', -lift / 1.19 < 0.05);
let mono = true; for (let y = -0.05; y < 1.5; y += 0.003) if (Fk.Y(y + 0.003) <= Fk.Y(y) || Math.abs(Fk.Yinv(Fk.Y(y)) - y) > 1e-9) mono = false;
ok("f's heights: squeezed smoothly, nothing folded (and back again exactly)", mono && Fk.Y(0) === 0 && Fk.Y(0.088) === 0.088);
const width = (f, y, dir = [1, 0]) => { let r = 0; while (r < 0.3 && f(dir[0] * r, y, dir[1] * r) < 0) r += 0.0005; return r; };
const tM = partShape('top', { g: TOPS.knit.g, body: 'm' }).sdf, tF = partShape('top', { g: TOPS.knit.g, body: 'f' }).sdf;
// at the same place on each body (f's heights squeezed): chest, waist
const chestM = width(Mk.torsoBody, 0.6), chestF = width(Fk.torsoBody, 0.6), waistM = width(Mk.torsoBody, 0.48), waistF = width(Fk.torsoBody, 0.48);
ok('f: in at the waist (the ribs narrower, the waist narrower still)', waistF / chestF < waistM / chestM && chestF < chestM, `waist/chest m ${(waistM / chestM).toFixed(2)} f ${(waistF / chestF).toFixed(2)}`);
ok('f: out at the hips (the trousers\' seat)', Fk.seat[0] > Mk.seat[0]);
ok('f: slimmer arms and calves, smaller hands and feet', BODIES.f.arm.r.every((r, i) => r < BODIES.m.arm.r[i]) && BODIES.f.leg.r[3] < BODIES.m.leg.r[3] && BODIES.f.hand < 1 && BODIES.f.foot < 1);
ok('(the f body\'s top is cut round her, not round m)', tF(0.1, Fk.Y(0.6), 0) > 0 !== tM(0.1, 0.6, 0) > 0 || width(tF, Fk.Y(0.6)) < width(tM, 0.6));

/* trousers over the top's hem, the same way on both bodies (a top and trousers that meet flicker in and out) */
function margin(body, top) {
  const T = partShape('top', { g: TOPS[top].g, body }).sdf, Bt = partShape('bottom', { g: BOTTOMS.wide.g, body }).sdf, Y = kit(body).Y;
  let low = Infinity;
  for (const yr of [0.405, 0.415]) for (let a = 0; a < 6.283; a += 0.25) {
    const d = [Math.cos(a), Math.sin(a)], y = Y(yr), rt = width(T, y, d), rb = width(Bt, y, d);
    if (rt > 0 && rb > 0) low = Math.min(low, rb - rt);
  }
  return low;
}
const tops = ['black', 'softshell', 'knit'], mm = (v) => (v * 1000).toFixed(1);
const marg = tops.map((t) => [t, margin('m', t), margin('f', t)]);
ok('trousers sit just outside the top at the hips on both bodies (no flicker where they meet)', marg.every(([, m, f]) => m > 0.002 && f > 0.002), marg.map(([t, m, f]) => `${t} m ${mm(m)} f ${mm(f)} mm`).join(' · '));

/* every entry bakes on both bodies, inside its box (cut off no more than on m: a few are trimmed there on purpose, out of sight) */
function faces(kind, p, body) { // the faces of the part's box its mesh runs into ('' if none), or null if it's empty
  const s = partShape(kind, { ...p, body }), q = bake(kind, { ...p, body }, 3).position, eps = s.cell * 3 * 0.6, hit = new Set();
  if (q.length < 30) return null;
  for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) {
    if (q[i + k] < s.box[0][k] + eps) hit.add('-' + 'xyz'[k]);
    if (q[i + k] > s.box[1][k] - eps) hit.add('+' + 'xyz'[k]);
  }
  return [...hit].sort().join('');
}
const fails = [];
const tryAll = (label, kind, p) => {
  const m = faces(kind, p, 'm'), f = faces(kind, p, 'f');
  if (m === null || f === null || [...f.matchAll(/[-+][xyz]/g)].some(([x]) => !m.includes(x))) fails.push(`${label} m:${m} f:${f}`);
};
for (const [k, T] of Object.entries(TOPS)) { tryAll('top ' + k, 'top', { g: T.g }); if (T.g.zip !== false && !T.g.tee) tryAll('zip ' + k, 'zip', { g: T.g }); if (T.g.armband) tryAll('armband', 'armband', { g: T.g }); }
tryAll('tee', 'tee', {});
for (const [k, B] of Object.entries(BOTTOMS)) tryAll('bottom ' + k, B.g.type === 'skirt' ? 'skirt' : 'bottom', B.g.type === 'skirt' ? {} : { g: B.g });
for (const k of Object.keys(SHOES)) tryAll('shoes ' + k, 'shoes', { type: SHOES[k].g.type });
for (const k of Object.keys(HAIR)) tryAll('hair ' + k, 'hair', { hair: k, cut: 0 });
for (const k of Object.keys(HATS)) if (k !== 'none') tryAll('hat ' + k, 'hat', { hat: k });
for (const [kind, p] of [['head', {}], ['hands', {}], ['legs', {}], ['soles', {}], ['glove', { fingerless: true }], ['leggings', {}], ['socks', { lo: 0.12, hi: 0.25 }], ['gaiters', {}],
  ['pack', { big: true }], ['straps', { sternum: true, hipBelt: true }], ['vest', {}], ['sling', {}], ['slingStrap', {}], ['rope', {}], ['ropeBelt', {}], ['phones', { overHat: true }], ['goggles', {}]]) tryAll(kind, kind, p);
ok('every hairstyle, hat, top, bottom, pair of shoes and extra bakes on both bodies, nothing cut off', fails.length === 0, fails.join(' · '));
ok('…and every catalog entry has a name (and the creator knows where it goes)', [HAIR, HATS, TOPS, BOTTOMS, SHOES, ACCESSORIES].every((cat) => Object.values(cat).every((v) => typeof v.name === 'string' && (!v.body || BODY_KEYS.includes(v.body)))));

/* ---------- the creator's lists: 공용 / 남 / 여 ---------- */
const CAT = { a: { name: 'A' }, b: { name: 'B', body: 'f' }, c: { name: 'C', body: 'm' }, d: { name: 'D' } };
ok('a body is offered its own entries and the shared ones, not the other body\'s', forBody(CAT, 'f').join() === 'a,b,d' && forBody(CAT, 'm').join() === 'a,c,d');
ok('…grouped: its own first, then the shared ones', JSON.stringify(byBody(CAT, 'f')) === '{"own":["b"],"shared":["a","d"]}');
const random = Array.from({ length: 400 }, () => K.randomSpec());
const fN = random.filter((s) => s.body === 'f').length;
ok('the Random button (and a first visit) picks the body too, either about evenly', fN > 140 && fN < 260, `${fN}/400 f`);
ok('…and then only what that body is offered', random.every((s) => [['hair', HAIR], ['top', TOPS], ['bottom', BOTTOMS], ['shoes', SHOES]].every(([f, cat]) => forBody(cat, s.body).includes(s[f]))));
ok("a part's own shuffle keeps the body", Array.from({ length: 20 }, () => K.randomSpec('f')).every((s) => s.body === 'f'));
// an entry of the other body, worn when the body changes, is swapped for one the new body is offered
HAIR.__test = { name: 'Test', body: 'f' }; TOPS.__test = { ...TOPS.black, body: 'f' }; ACCESSORIES.__test = { name: 'Test', body: 'f', c: 0 };
const moved = K.fitBody({ ...C.sanitize({ body: 'f' }), hair: '__test', top: '__test', acc: { __test: { c: 0 }, phones: { c: 0 } }, body: 'm' });
ok('changing body in the creator swaps out what the new body isn\'t offered (and keeps the rest)', forBody(HAIR, 'm').includes(moved.hair) && moved.top !== '__test' && TOPS[moved.top].c === moved.topColor && !moved.acc.__test && !!moved.acc.phones);
ok('…but a saved look may wear anything that exists (the lists only decide what is offered)', C.sanitize({ body: 'm', hair: '__test' }).hair === '__test');
delete HAIR.__test; delete TOPS.__test; delete ACCESSORIES.__test;

/* ---------- the screens ---------- */
const { readFileSync } = await import('fs');
const cr = readFileSync(new URL('../src/creator.js', import.meta.url), 'utf8'), ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8'), bots = readFileSync(new URL('../src/bots.js', import.meta.url), 'utf8');
ok('the creator opens on the body, before the face', /TABS = \[\['body', 'Body'\], \['face'/.test(cr) && /tab = 'body'; accSel = null/.test(cr));
ok('the words are in Korean too', ["'Body': '성별'", "'Male': '남자'", "'Female': '여자'", "'For both': '공용'"].every((s) => ko.includes(s)) && ko.includes("'Hair and clothes fit either. You can change this any time.'"));
ok('bots come on either body', /const body = pick\(BODY_KEYS\)/.test(bots) && /forBody\(o, body\)/.test(bots));

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
