// The house's room furniture (cabin.js CATALOG, public/assets/models/cabin): the pieces added in 1.2 and their files.
//   node tools/cabin-decor-test.mjs
// An older app (1.1.1 and before) knows only the first seventeen pieces: a room with new ones in it must still read
// there, the old pieces where they stand and the new ones left out. Each file is light, its look matches its catalog
// size, and every piece has its Korean name.
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { CATALOG, CATS, BY_KEY, ROOM, MAX_ITEMS, WALL_H, encodeLayout, decodeLayout, canPlace, snapItem, toWall, baseOf, spotsOf } from '../src/cabin.js';
import { CABIN_FILES } from '../src/cabinFiles.js';
import { SHAPE_RE } from '../src/iglooBlocks.js';
import ko from '../src/i18n/ko.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('PASS ', m); };
const S = (key, x, z, r = 0) => snapItem({ key, x, z, r });

/* ---------- an older app reading a room with new pieces in it ---------- */
// the 1.1.1 reader, as it shipped: the list it knew, and the code read the same way
const OLD = CATALOG.slice(0, 17).map((c, i) => ({ ...c, id: i }));
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function oldDecode(shape) {
  const out = [];
  if (typeof shape !== 'string' || shape[0] !== 'w') return out;
  const wide = shape[1] === '_', from = wide ? 2 : 1, per = wide ? 5 : 4;
  if ((shape.length - from) % per) return out;
  const count = {};
  for (let i = from; i + per <= shape.length && out.length < 60; i += per) {
    const d = Array.from({ length: per }, (_, k) => B64.indexOf(shape[i + k]));
    if (d.some((q) => q < 0)) return [];
    const nn = d.reduce((a, b) => a * 64 + b, 0), v = [Math.floor(nn / 2 ** 22), Math.floor(nn / 2 ** 13) % 512, Math.floor(nn / 16) % 512, nn % 16];
    const c = OLD[v[0]];
    if (!c || v[3] >= 16) continue;
    if ((count[c.key] = (count[c.key] || 0) + 1) > c.max) continue;
    out.push({ key: c.key });
  }
  return out;
}
const mixed = [S('bed', 2.6, -2.65), S('rockingChair', 0, 0), S('rugRound', 1, 1), S('chair', -2, 0, Math.PI / 2), snapItem({ key: 'frame', ...toWall(BY_KEY.frame, 2.5, -3.0) }), S('stove', -2, -2)];
const code = encodeLayout(mixed);
ok(SHAPE_RE.test(code) && code.length === 2 + 5 * mixed.length, 'a room with new pieces still makes a code the server takes');
const old = oldDecode(code);
ok(old.map((o) => o.key).join() === 'bed,chair,stove', 'an older app reads it: its own pieces in their places, the new ones left out');
ok(decodeLayout(code).map((o) => o.key).join() === mixed.map((o) => o.key).join(), 'and this one reads all of it back');
const onlyOld = [S('bed', 2.6, -2.65), S('chair', 0, 0), S('pot', 1, 1)];
ok(oldDecode(encodeLayout(onlyOld)).length === 3, 'a room of the old pieces reads the same in both');
ok(decodeLayout('w_' + B64[63] + 'AAAA').length === 0, 'a piece from a newer app than this one (an id past the list): left out, no error');

/* ---------- the pieces ---------- */
ok(CATALOG.length >= 40 && CATALOG.length <= 64, `${CATALOG.length} pieces, within the 64 the code can name`);
ok(CATALOG.every((c) => CATS.includes(c.cat)) && CATS.every((k) => CATALOG.some((c) => c.cat === k)), 'each in one of the Decorate tabs, and no tab empty');
ok(CATALOG.reduce((a, c) => a + c.max, 0) >= MAX_ITEMS, 'enough to fill a room');
ok(CATALOG.filter((c) => c.place === 'wall').every((c) => c.h < WALL_H - 0.3), 'wall pieces stand under the logs’ top');
ok(CATALOG.filter((c) => c.place === 'hang').every((c) => c.at - c.h / 2 > 0.6 && c.at + c.h / 2 < WALL_H), 'hung pieces sit on the wall, off the floor and under the eaves');
ok(CATALOG.filter((c) => c.use === 'sit').every((c) => c.seat > 0.3 && c.seat <= 0.7 && c.seat <= c.h), 'every seat at a height you can sit at (the tall bench: 0.65 m)');
ok(CATALOG.filter((c) => c.top).every((c) => c.top <= c.h + 1e-9), 'every surface at or under the top of its piece');

/* ---------- where the new ones go ---------- */
const rug = S('rugWool', 1.2, 0.4);
ok(canPlace([], rug).ok && baseOf([], rug) < 0.01, 'a rug lies flat on the floor');
ok(canPlace([rug], S('diningTable', 1.2, 0.4)).ok && canPlace([S('diningTable', 1.2, 0.4)], rug).ok, 'a table stands on a rug, and a rug goes under a table');
ok(!canPlace([rug], S('rugRound', 1.6, 0.4)).ok, 'but not a rug over another rug');
ok(canPlace([], S('rugRound', 1.25, ROOM.z1 - 1.2)).ok, 'a rug may lie at the door (you walk over it)');
const ns = S('nightstand', 4, -2.2), lamp = S('candles', 4, -2.2);
ok(canPlace([ns], lamp).ok && Math.abs(baseOf([ns, lamp], lamp, 1) - BY_KEY.nightstand.top) < 1e-9, 'candles up on the nightstand');
const sofa = S('sofa', -1.5, -2.6);
ok(canPlace([sofa], S('pillows', -1.5, -2.6)).ok && Math.abs(baseOf([sofa, S('pillows', -1.5, -2.6)], S('pillows', -1.5, -2.6), 1) - BY_KEY.sofa.top) < 1e-9, 'cushions onto the sofa');
ok(spotsOf(S('woodSofa', 0, 0)).length === 3 && spotsOf(S('sofa', 0, 0)).length === 2, 'three sit on the settee, two on the sofa');
const fr = snapItem({ key: 'frame', ...toWall(BY_KEY.frame, 2.5, -3.0) });
ok(canPlace([], fr).ok && !canPlace([fr], snapItem({ key: 'mirror', ...toWall(BY_KEY.mirror, 2.55, -3.0) })).ok, 'a picture on the back wall, and not a mirror over it');
ok(!canPlace([], snapItem({ key: 'painting', ...toWall(BY_KEY.painting, 1.25, -3.0) })).ok, 'not over a window');
ok(canPlace([], snapItem({ key: 'bookcase', ...toWall(BY_KEY.bookcase, -2.7, 1.8) })).ok, 'the bookcase against the end wall, beside its window');

/* ---------- their files ---------- */
const glb = (f) => { const b = fs.readFileSync(f), len = b.readUInt32LE(12); return { size: b.length, json: JSON.parse(b.slice(20, 20 + len).toString()) }; };
const withFile = CATALOG.filter((c) => c.src);
ok(withFile.every((c) => CABIN_FILES[c.key] === `assets/models/cabin/${c.key}.glb` && fs.existsSync(path.join(ROOT, 'public', CABIN_FILES[c.key]))), `each of the ${withFile.length} pieces from Poly Haven has its file in`);
ok(Object.keys(CABIN_FILES).every((k) => BY_KEY[k]), 'and no file for a piece that is not in the list');
let worst = 0, worstKey = '', tris = 0, propOff = [];
for (const c of withFile) {
  const { size, json } = glb(path.join(ROOT, 'public', CABIN_FILES[c.key]));
  if (size > worst) { worst = size; worstKey = c.key; }
  ok(json.extensionsRequired && json.extensionsRequired.includes('EXT_meshopt_compression'), `${c.key}: meshopt-packed, ${Math.round(size / 1024)} KB`);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let t = 0;
  for (const m of json.meshes) for (const p of m.primitives) {
    const acc = json.accessors[p.attributes.POSITION];
    t += (p.indices !== undefined ? json.accessors[p.indices].count : acc.count) / 3;
    // (a quantized position is scaled back by its node; the packer leaves POSITION as floats, so min/max are metres)
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], acc.min[k]); hi[k] = Math.max(hi[k], acc.max[k]); }
  }
  tris += t;
  const sx = hi[0] - lo[0], sy = hi[1] - lo[1], sz = hi[2] - lo[2], k = c.w / sx;
  // its look and its catalog size agree: scaled to the catalog width, its depth and height are the catalog's
  if (Math.abs(sz * k - c.d) > Math.max(0.03, c.d * 0.08) || Math.abs(sy * k - c.h) > Math.max(0.03, c.h * 0.08)) propOff.push(`${c.key} ${(sz * k).toFixed(2)}×${(sy * k).toFixed(2)} vs ${c.d}×${c.h}`);
  ok(t <= 3100 && json.materials.length <= 3, `${c.key}: ${t} triangles, ${json.materials.length} material(s)`);
}
ok(worst < 400 * 1024, `every file under 400 KB (the largest, ${worstKey}: ${Math.round(worst / 1024)} KB)`);
ok(!propOff.length, `each file the shape its catalog size says${propOff.length ? ': ' + propOff.join(', ') : ''}`);
console.log(`  (all ${withFile.length} files: ${Math.round(tris)} triangles)`);

/* ---------- the words ---------- */
const missing = CATALOG.map((c) => c.name).concat(['Seats', 'Tables', 'Storage', 'Lights', 'Decor']).filter((w) => !ko[w]);
ok(!missing.length, `every piece and tab has its Korean name${missing.length ? ' — missing: ' + missing.join(', ') : ''}`);

console.log(`\nall ${n} checks passed`);
