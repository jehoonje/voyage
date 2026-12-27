// "First found by" (worlddb.js claimFirst): the server takes every region key the game can send, the ones on named ground
// (walks.js, blossom.js, wonders.js) too, and still turns away what isn't one. Reads the rule from the newest migration.
//   node tools/region-firsts-test.mjs
import { readFileSync, readdirSync } from 'fs';
const { sample, biome, seasonPlace, BIOME_NAME } = await import('../src/world.js');
const { walkOf, WALK_KINDS } = await import('../src/walks.js');
const { FALLSES } = await import('../src/wonders.js');
const { LENSES } = await import('../src/lens.js');
let n = 0, bad = 0;
const ok = (what, cond) => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what); };
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// the rule as the server has it once every migration is in: the last one written wins
let format = null, most = 0;
for (const f of readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort()) {
  const s = src('supabase/migrations/' + f);
  const a = /region_firsts_region_format check \(region ~ '([^']+)'\)/.exec(s), b = /region_firsts_region_check check \(char_length\(region\) <= (\d+)\)/.exec(s);
  if (a) format = new RegExp(a[1]); if (b) most = +b[1];
}
const takes = (k) => format.test(k) && k.length <= most;
ok(`the rule is found: ${format}, ${most} letters`, !!format && most > 0);
ok('the game builds the key this way', /const rk = rx \+ ',' \+ rz \+ ',' \+ b \+ \(sp \? ',' \+ sp : ''\);/.test(src('src/progress.js')));

const REGION = +/export const REGION = (\d+);/.exec(src('src/progress.js'))[1];
// the key where you stand, as progress.js explore() makes it
const keyAt = (x, z) => { const sp = seasonPlace(x, z); return [Math.floor(x / REGION), Math.floor(z / REGION), biome(sample(x, z))].join(',') + (sp ? ',' + sp : ''); };

// every name of a place in the code, on every kind of ground, at the far end of the map
const names = new Set(Object.values(WALK_KINDS).map((K) => K.name));
for (const [f, re] of [['src/blossom.js', /export const blossomPlace = .*/], ['src/wonders.js', /export function wonderPlace[\s\S]*?\n}/]]) {
  for (const m of re.exec(src(f))[0].matchAll(/'([^']+)'/g)) names.add(m[1]);
}
ok(`the named places: ${[...names].join(', ')}`, names.size >= 7);
const far = Object.keys(BIOME_NAME).flatMap((b) => [`-99999,-99999,${b}`, ...[...names].map((p) => `-99999,-99999,${b},${p}`)]);
const no = far.filter((k) => !takes(k));
ok(`all ${far.length} kinds of key are taken${no.length ? ' — not: ' + no.slice(0, 3).join(' | ') : ''}`, !no.length);

// out on the ground: along the walks nearest the start, and round the falls and the lenses
const seen = new Map();
const stand = (x, z) => { const k = keyAt(x, z), p = k.split(',')[3] || ''; if (!seen.has(p)) seen.set(p, []); seen.get(p).push(k); };
for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
  const w = walkOf(i, j); if (!w) continue;
  for (let s = 0; s <= 20; s++) stand(w.bx0 + (w.bx1 - w.bx0) * s / 20, w.mid.z), stand(w.mid.x, w.bz0 + (w.bz1 - w.bz0) * s / 20);
}
for (const o of [...FALLSES, ...LENSES]) for (let a = 0; a < 12; a++) for (const r of [0, 40, 120, 400]) stand(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r);
for (const p of [...Object.values(WALK_KINDS).map((K) => K.name), 'Great falls', 'Sky lens']) {
  const ks = seen.get(p) || [];
  ok(`stood in "${p}" ${ks.length} times: every key taken (${ks[0]})`, ks.length > 0 && ks.every(takes));
}
ok('and on plain ground, as before', (seen.get('') || []).length > 0 && seen.get('').every(takes));

// what isn't a region is still turned away
for (const k of ['', '1,2', '1,2,forest,', '1,2,forest,maple', '1,2,forest,Maple forest,More', '1,2,Forest', 'a,b,forest', '123456,2,forest', '1,2,forest,<b>x</b>', '1,2,forest,Maple\nforest', '1,2,forest,A' + 'a'.repeat(40)]) ok(`turned away: ${JSON.stringify(k).slice(0, 50)}`, !takes(k));

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
