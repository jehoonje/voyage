// The server's rule for a home's shape (supabase/migrations) and the game's own (iglooBlocks.js SHAPE_RE) say the same,
// and Postgres can read it: a repeat count over 255 is an error there, which once turned every home away.
//   node tools/homes-db-test.mjs
import assert from 'assert';
import { readdirSync, readFileSync } from 'fs';
import { SHAPE_RE, MAX_BLOCKS } from '../src/iglooBlocks.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const dir = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const sql = (f) => readFileSync(new URL(f, dir), 'utf8').replace(/--.*$/gm, '');

// the two that were already run on the server with a count too big (20261225 puts them right)
const KNOWN = ['20261210b_igloo_blocks.sql', '20261210c_igloo_bigger.sql'];
for (const f of files) {
  const big = [...sql(f).matchAll(/\{(\d*)(?:,(\d*))?\}/g)].filter((m) => Number(m[1]) > 255 || Number(m[2]) > 255);
  ok(!big.length || KNOWN.includes(f), `${f}: no repeat count over 255 (${big.map((m) => m[0])})`);
}

// the last word on homes_shape_check
const last = files.filter((f) => /add constraint homes_shape_check/.test(sql(f))).pop();
const m = sql(last).match(/homes_shape_check check \(shape ~ '([^']+)' and char_length\(shape\) <= (\d+)\)/);
ok(m && !KNOWN.includes(last), `${last} has the rule in the form this test reads`);
const re = new RegExp(m[1]), max = Number(m[2]), server = (s) => re.test(s) && s.length <= max;
ok(max === 1 + 8 * MAX_BLOCKS, 'as long as the biggest igloo');
for (const s of ['0', 'efdfffff3', 'f'.repeat(32), 'f'.repeat(33), '', 'w', 'w' + 'aZ9_-012', 'w' + 'A'.repeat(880), 'w' + 'A'.repeat(1352), 'w' + 'A'.repeat(1920), 'w' + 'A'.repeat(1921), 'w!!', 'W0', "w'x", '0 '])
  ok(server(s) === SHAPE_RE.test(s), `the same answer for ${s.slice(0, 12)}… (${s.length})`);
console.log(`homes on the server: ${n} checks passed`);
