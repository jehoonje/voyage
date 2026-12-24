// Clothes from the lookbook (src/character/parts.js TOPS / BOTTOMS / SHOES): each one in the lists (all shared, by choice)
// with its Korean name and colour slots, baking whole on both bodies, no skin coming through it, layering cleanly at the
// waist, and the bags and straps lying on it rather than inside it.
//   node tools/outfit-test.mjs
import { readFileSync } from 'fs';
import { bake } from '../src/character/bake.js';
import { BONES } from '../src/character/rig.js';
import { partShape, kit, TOPS, BOTTOMS, SHOES, BODY_KEYS, forBody } from '../src/character/parts.js';

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const NEW_TOPS = ['sherpa', 'stripeknit', 'snapfleece', 'tee', 'rugby', 'zipsweat', 'workjacket'];
const NEW_BOTTOMS = ['jeans', 'chinos', 'cordpants', 'miniskirt', 'quiltskirt', 'cordskirt', 'longskirt'];
const NEW_SHOES = ['dad', 'hightop'];
const OLD = { tops: ['black', 'shell', 'block', 'wind', 'windbreaker', 'cinched', 'armband', 'softshell', 'knit'], bottoms: ['wide', 'cargo', 'camo', 'balloon', 'shorts', 'cargoshorts', 'skirt'], shoes: ['trail', 'camo', 'boot', 'rain'] };

/* ---------- the lists ---------- */
ok('the clothes that were there are all still there', OLD.tops.every((k) => TOPS[k]) && OLD.bottoms.every((k) => BOTTOMS[k]) && OLD.shoes.every((k) => SHOES[k]));
ok('added from the lookbook: 7 tops, 7 bottoms, 2 pairs of shoes', NEW_TOPS.every((k) => TOPS[k]) && NEW_BOTTOMS.every((k) => BOTTOMS[k]) && NEW_SHOES.every((k) => SHOES[k]));
ok('clothes are shared: every top, bottom and pair of shoes is offered to both bodies', [TOPS, BOTTOMS, SHOES].every((cat) => BODY_KEYS.every((b) => forBody(cat, b).length === Object.keys(cat).length)));
const ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');
const names = [...Object.values(TOPS).flatMap((t) => [t.name, t.accentName]), ...Object.values(BOTTOMS).map((b) => b.name), ...Object.values(SHOES).map((s) => s.name)];
const miss = names.filter((s) => !ko.includes(`'${s}':`));
ok('every piece (and every top\'s second colour) has its Korean name', miss.length === 0, miss.join(', '));
ok('colour slots: every top has its colour and a named second one; bottoms and shoes their colour (shoes a sole too)',
  Object.values(TOPS).every((t) => Number.isInteger(t.c) && Number.isInteger(t.accent) && t.accentName) && Object.values(BOTTOMS).every((b) => Number.isInteger(b.c)) && Object.values(SHOES).every((s) => Number.isInteger(s.c) && Number.isInteger(s.sole)));
const cr = readFileSync(new URL('../src/creator.js', import.meta.url), 'utf8'), bots = readFileSync(new URL('../src/bots.js', import.meta.url), 'utf8');
ok('a random look keeps a plain cloth (denim, corduroy) in a colour; only printed ones (camo, floral) go white to show the print',
  NEW_BOTTOMS.every((k) => BOTTOMS[k].c !== 0xffffff) && /BOTTOMS\[bottom\]\.c === 0xffffff \? 0xffffff/.test(cr) && /BOTTOMS\[bottom\]\.c === 0xffffff \? 0xffffff/.test(bots));

/* ---------- parts each piece is made of, baked on both bodies ---------- */
function topParts(t) {
  const g = TOPS[t].g, P = [['top', { g }]];
  if (g.zones) (g.zoneColors || ['accent']).forEach((_, i) => P.push(['topZone', { g, zone: i }]));
  if (g.zip !== false && !g.tee) P.push(['zip', { g }]);
  for (const k of ['placket', 'shirtcollar', 'neckrib']) if (g[k]) P.push([k, { g }]);
  if (g.inner) P.push(['inner', {}]);
  if (g.arms) P.push(['arms', {}]);
  return P;
}
const whole = [];
for (const body of BODY_KEYS) {
  for (const t of NEW_TOPS) for (const [k, p] of topParts(t)) if (bake(k, { ...p, body }, 3).position.length < 90) whole.push(`${t}/${k}/${body}`);
  for (const b of NEW_BOTTOMS) { const B = BOTTOMS[b], k = B.g.type === 'skirt' ? 'skirt' : 'bottom'; if (bake(k, { ...(k === 'skirt' ? { s: B.g.s } : { g: B.g }), body }, 3).position.length < 90) whole.push(`${b}/${body}`); }
  for (const s of NEW_SHOES) for (const k of ['shoes', 'soles']) if (bake(k, { type: s, body }, 3).position.length < 90) whole.push(`${s}/${k}/${body}`);
}
ok('every new piece (and what goes on it: zones, collar, placket, rib, inner layer) bakes on both bodies', whole.length === 0, whole.join(' '));

/* ---------- nothing of the body comes through ---------- */
// the legs' skin, wherever trousers or a skirt cover it (between the hem and the waist), stays inside the cloth
const through = [];
for (const body of BODY_KEYS) {
  const legs = bake('legs', { body }, 2).position, Y = kit(body).Y;
  for (const b of [...NEW_BOTTOMS, ...OLD.bottoms]) {
    const B = BOTTOMS[b], sk = B.g.type === 'skirt', f = partShape(sk ? 'skirt' : 'bottom', sk ? { s: B.g.s, body } : { g: B.g, body }).sdf;
    const hem = Y(sk ? (B.g.s ? B.g.s.hem : 0.29) : B.g.type === 'shorts' ? 0.27 : B.g.type === 'balloon' ? 0.09 : 0.072) + 0.012, top = Y(0.43);
    let out = 0;
    for (let i = 0; i < legs.length; i += 3) { const y = legs[i + 1]; if (y > hem && y < top && f(legs[i], y, legs[i + 2]) > 0) out++; }
    if (out) through.push(`${b}/${body}:${out}`);
  }
}
ok('no leg comes through any trousers or skirt, on either body', through.length === 0, through.join(' '));
// trousers and shorts: wide, and still two legs — clear air between them from below the crotch to the hem, in the full mesh
// and in the coarser copy (the shadow, a figure far off); their outside, pockets and seat as wide as they were. Each leg's
// cloth goes with its own leg alone, or a web would stretch between them when they part (the breaststroke's kick)
const trousers = Object.keys(BOTTOMS).filter((b) => BOTTOMS[b].g.type !== 'skirt'), other = BONES.map((b) => b.side || 0);
const legs2 = [];
for (const body of BODY_KEYS) for (const b of trousers) {
  const g = BOTTOMS[b].g, f = partShape('bottom', { g, body }).sdf, was = partShape('bottom', { g: { ...g, split: false }, body }).sdf, { Y, Yinv } = kit(body);
  const hem = g.type === 'shorts' ? 0.28 : g.type === 'balloon' ? 0.1 : 0.085, tag = `${b}/${body}`;
  for (let y = hem; y <= 0.3; y += 0.01) for (let z = -0.09; z <= 0.09; z += 0.01) if (f(0, Y(y), z) < 0.009) { legs2.push(`${tag} joined at ${y.toFixed(2)}`); z = 1; y = 1; }
  if (f(0, Y(0.38), 0) > 0) legs2.push(`${tag} open above the crotch`);
  const outer = (s, y) => { let x = 0.2; while (x > 0.03 && s(x, Y(y), 0) > 0) x -= 0.0005; return x; };
  for (let y = hem; y <= 0.42; y += 0.02) if (Math.abs(outer(f, y) - outer(was, y)) > 0.0011) { legs2.push(`${tag} outside moved at ${y.toFixed(2)}`); break; }
  for (const q of [1.6, 3.2]) { // no triangle bridges the middle below the crotch
    const m = bake('bottom', { g, body }, q), at = (i, k) => m.position[m.index[i] * 3 + k];
    for (let i = 0; i < m.index.length; i += 3) { const x = [at(i, 0), at(i + 1, 0), at(i + 2, 0)], top = Math.max(at(i, 1), at(i + 1, 1), at(i + 2, 1)); if (Yinv(top) < 0.3 && Math.min(...x) < 0 && Math.max(...x) > 0) { legs2.push(`${tag} ×${q} bridged`); break; } }
    for (let v = 0; v < m.skinIndex.length; v++) { const p = (v >> 2) * 3; if (Yinv(m.position[p + 1]) < 0.3 && m.skinWeight[v] > 0 && m.position[p] * other[m.skinIndex[v]] < 0) { legs2.push(`${tag} ×${q} pulled by the other leg`); break; } }
  }
}
ok('all trousers and shorts keep their two legs apart (both bodies, near and far, swimming too), as wide outside as before', trousers.length === 9 && legs2.length === 0, legs2.join(' · '));
// bare arms under a tee: covered by the sleeve at the shoulder; the layer under an open jacket shows only in its opening
for (const body of BODY_KEYS) {
  const top = partShape('top', { g: TOPS.workjacket.g, body }).sdf, inner = bake('inner', { body }, 2).position, Y = kit(body).Y, w = TOPS.workjacket.g.open;
  let out = 0;
  for (let i = 0; i < inner.length; i += 3) {
    const x = inner[i], y = inner[i + 1], z = inner[i + 2];
    const yr = kit(body).Yinv(y), inGap = z > 0.01 && Math.abs(x) < w + 0.05 * Math.min(1, Math.max(0, (0.7 - yr) / 0.3)) + 0.004;
    if (!inGap && top(x, y, z) > 0.001) out++;
  }
  ok(`${body}: the work jacket's inner layer shows only down its open front`, out < inner.length / 3 * 0.01, `${out} of ${inner.length / 3} outside the gap`);
  const arms = bake('arms', { body }, 2).position, tee = partShape('top', { g: TOPS.tee.g, body }).sdf;
  let bare = 0, under = 0;
  for (let i = 0; i < arms.length; i += 3) { if (tee(arms[i], arms[i + 1], arms[i + 2]) < 0) under++; else bare++; }
  ok(`${body}: under the T-shirt the arms are bare below the sleeve and covered above it`, bare > 0 && under > 0, `${bare} bare, ${under} under the sleeve`);
}

/* ---------- at the waist: where the top and the bottom cross (one tucked in, then over) they must not lie on each other for
   long (they'd flicker): how much of the waist band they spend within 0.8 mm of each other, no more than the tops there were */
const width = (f, y, d) => { if (f(0, y, 0) > 0) return 0; let r = 0; while (r < 0.3 && f(d[0] * r, y, d[1] * r) < 0) r += 0.0005; return r; };
function touching(t, b, body) {
  const Y = kit(body).Y, T = partShape('top', { g: TOPS[t].g, body }).sdf, B = BOTTOMS[b], sk = B.g.type === 'skirt';
  const Bf = partShape(sk ? 'skirt' : 'bottom', sk ? { s: B.g.s, body } : { g: B.g, body }).sdf;
  let close = 0, all = 0;
  for (let yr = 0.37; yr <= 0.5; yr += 0.005) for (let a = 0; a < 6.283; a += 0.3) {
    const d = [Math.cos(a), Math.sin(a)], rt = width(T, Y(yr), d), rb = width(Bf, Y(yr), d);
    if (rt > 0 && rb > 0) { all++; if (Math.abs(rb - rt) < 0.0008) close++; }
  }
  return close / Math.max(1, all);
}
const flicker = [];
for (const body of BODY_KEYS) for (const b of ['wide', 'jeans', 'chinos', 'miniskirt', 'longskirt']) {
  const worst = Math.max(...OLD.tops.map((t) => touching(t, b, body)));
  for (const t of NEW_TOPS) { const v = touching(t, b, body); if (v > worst + 0.01) flicker.push(`${t}+${b}/${body} ${(v * 100).toFixed(1)}% > ${(worst * 100).toFixed(1)}%`); }
}
ok('tops and bottoms meet cleanly at the waist on both bodies (lying on each other no more than the old tops do)', flicker.length === 0, flicker.join(' · '));

/* ---------- bags and straps lie on the new tops no deeper than on the loosest jacket there was ---------- */
const ACC = [['straps', { sternum: true, hipBelt: true }], ['vest', {}], ['slingStrap', {}], ['sling', {}], ['rope', {}], ['ropeBelt', {}]];
const buried = (t, k, p, body) => {
  const ts = partShape('top', { g: TOPS[t].g, body }).sdf, over = TOPS[t].g.over, q = bake(k, over ? { ...p, body, over } : { ...p, body }, 3).position;
  let m = 0; for (let i = 0; i < q.length; i += 3) if (ts(q[i], q[i + 1], q[i + 2]) < -0.001) m++;
  return m / (q.length / 3);
};
const deep = [];
for (const body of BODY_KEYS) for (const [k, p] of ACC) {
  const ref = buried('wind', k, p, body) + 0.06;
  for (const t of NEW_TOPS) { const v = buried(t, k, p, body); if (v > ref) deep.push(`${t}/${k}/${body} ${(v * 100).toFixed(0)}% > ${(ref * 100 - 6).toFixed(0)}%`); }
}
ok('straps, vest, sling and belts lie on every new top (no deeper than on the crinkle wind jacket)', deep.length === 0, deep.join(' · '));

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
