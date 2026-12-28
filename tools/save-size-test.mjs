// A save with a very big map: the server's limit (supabase/migrations) leaves room for it, packed or not, and an app from
// before the packing (src/cellPack.js) can play on a packed save and hand it back with nothing of the map missing.
//   node tools/save-size-test.mjs
import assert from 'assert';
import { readdirSync, readFileSync } from 'fs';
import { PACK_OVER, cellBytes, unpackCells, createCellKeeper } from '../src/cellPack.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const dir = new URL('../supabase/migrations/', import.meta.url);
const limits = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').replace(/--.*$/gm, '').matchAll(/saves_size check \(pg_column_size\(progress\) < (\d+)\)/g)].map((m) => Number(m[1])));
const LIMIT = limits.pop();
ok(LIMIT >= 2_000_000 && PACK_OVER <= 1_700_000, 'a map is packed well before the first limit there was, whichever the server has');

// a made-up walk: long bends, a few cells wide
const land = new Set();
for (let s = 7, a = 0, x = 0, z = 0; land.size < 175_000;) {
  s = (s * 16807) % 2147483647; a += (s / 2147483647 - 0.5) * 0.35; x += Math.cos(a); z += Math.sin(a);
  if (Math.hypot(x, z) > 1500) a = Math.atan2(-z, -x);
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 17) land.add((Math.round(x) + i) + ',' + (Math.round(z) + j));
}
const whole = (list, sets) => { const h = new Set(unpackCells(list)); return sets.every((s) => [...s].every((k) => h.has(k))); };
ok(cellBytes(land) > 1_900_000 && cellBytes(land) < LIMIT * 0.6, 'an older app may write this map in full, with room to walk on');

const packed = createCellKeeper()(land);
ok(cellBytes(packed) < 300_000 && whole(packed, [land]), 'packed it is a fraction of that, and whole');

// the older app: new Set(save.cells) as it opens, plain cells added as you walk, [...cells] as it saves
let row = packed; const walked = new Set();
for (let visit = 0; visit < 5; visit++) {
  const st = new Set(row);
  for (let i = 0; i < 400; i++) for (const k of [(visit * 400 + i) + ',9000', (i - 200) + ',' + visit]) { st.add(k); walked.add(k); } // (new ground, and ground it knows already)
  row = JSON.parse(JSON.stringify([...st]));
}
ok(whole(row, [land, walked]), 'nothing is missing after five visits with the older app');
const again = createCellKeeper()(new Set(unpackCells(row)));
ok(whole(again, [land, walked]) && cellBytes(again) < 300_000, 'the newer one takes it all in, and packs it again');
const old = [...new Set([...land, ...packed])]; // both open at once: the older app joins its full map with the packed one
ok(whole(old, [land]) && cellBytes(old) < LIMIT * 0.6, 'the two joined by the older app still fit');
console.log(`the size of a save: ${n} checks passed`);

// the keeper reads only what is new since its last call (a big map was gone through from its top every five seconds)
{
  const { createCellKeeper, packCells } = await import('../src/cellPack.js');
  const set = new Set(); for (let i = 0; i < 400; i++) for (let j = 0; j < 400; j++) if ((i * 7 + j * 3) % 11) set.add(i + ',' + j);
  const keep = createCellKeeper(1000), ref = (s, upTo, packed) => packed.concat([...s].slice(upTo));
  let packed = keep(set), upTo = set.size, same = true;
  for (let r = 0; r < 5; r++) { for (let k = 0; k < 40; k++) set.add((900 + r) + ',' + k); const out = keep(set); if (JSON.stringify(out) !== JSON.stringify(ref(set, upTo, packed))) same = false; }
  let t0 = performance.now(); for (let r = 0; r < 20; r++) { set.add('7777,' + r); keep(set); } const per = (performance.now() - t0) / 20;
  const okk = same && per < 2;
  console.log(`${okk ? 'PASS' : 'FAIL'}  a save after a little more exploring reads only the new cells, and gives the same list  ${per.toFixed(2)} ms a save, ${set.size} cells`);
  if (!okk) process.exitCode = 1;
}
