// The house's room (cabin.js): the layout's short code (kept in the house's shape, read by the server and the
// players about you), where each piece may go, and the spots to sit, lie and warm up at.
//   node tools/cabin-test.mjs
import assert from 'assert';
import { CATALOG, BY_KEY, MAX_ITEMS, ROOM, FLOOR, DOOR_IN, encodeLayout, decodeLayout, canPlace, snapItem, toWall, baseOf, spotsOf, roofAt } from '../src/cabin.js';
import { SHAPE_RE } from '../src/iglooBlocks.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const S = (key, x, z, r = 0) => snapItem({ key, x, z, r });

/* ---------- the pieces ---------- */
const FIRST = ['stove', 'chandelier', 'woodLantern', 'oilLantern', 'diningTable', 'smallTable', 'simpleTable', 'chair', 'bench', 'armchair', 'bed', 'shelves', 'cabinet', 'crate', 'clock', 'pillows', 'pot'];
ok(FIRST.every((k, i) => CATALOG[i].key === k), "the first seventeen pieces where they always were (a layout's code names each by its place in the list)");
ok(new Set(CATALOG.map((c) => c.key)).size === CATALOG.length && CATALOG.length <= 64, 'each its own, and no more than the code can name (64)');
ok(CATALOG.every((c) => c.w > 0 && c.d > 0 && c.h > 0 && c.max >= 1 && (c.src || c.src === null)), 'each with a size, a most-of and the Poly Haven asset it stands for (or none: drawn here)');
ok(CATALOG.reduce((a, c) => a + c.max, 0) >= MAX_ITEMS, 'enough of them to fill the room');

/* ---------- the code ---------- */
ok(encodeLayout([]) === '0' && decodeLayout('0').length === 0, 'an empty room: "0", as a house always had');
const room = [S('bed', 2.6, -5.85), S('chair', 0, 0, Math.PI / 2), S('stove', -0.7, -1.2, 0.4), S('clock', 1.2, -2)];
const code = encodeLayout(room);
ok(code.startsWith('w_') && code.length === 2 + 5 * room.length, 'five characters a piece after a w_');
ok(SHAPE_RE.test(code) && /^(?:[0-9a-f]{1,32}|w[A-Za-z0-9_-]{0,880})$/.test(code), "within what the server and the players' news take for a shape");
const back = decodeLayout(code);
ok(back.length === room.length && back.every((it, i) => it.key === room[i].key && Math.abs(it.x - room[i].x) < 1e-9 && Math.abs(it.z - room[i].z) < 1e-9 && Math.abs(it.r - room[i].r) < 1e-9), 'and back the same');
ok(encodeLayout(back) === code, 'the same code again');
ok(SHAPE_RE.test(encodeLayout(Array.from({ length: MAX_ITEMS }, () => S('pot', 0, 0)))), 'a full room still fits');
ok(decodeLayout('w' + 'AAAA'.repeat(5)).length === BY_KEY.stove.max, 'no more of a piece than it allows, whatever the code says');
{ const old = decodeLayout('wA_gA'); ok(old.length === 1 && old[0].key === 'stove' && Math.abs(old[0].x - ROOM.x1) < 0.4 && Math.abs(old[0].z) < 0.4, 'an older code (four letters a piece) still reads, each piece where it was across the room'); }
ok(decodeLayout('wA$AA').length === 0 && decodeLayout('wAAA').length === 0 && decodeLayout('0123abc').length === 0, 'a broken code (or an igloo-like one): an empty room');

/* ---------- where things may go ---------- */
ok(canPlace([], S('bed', 2.6, -5.85)).ok, 'the bed against the back wall');
ok(Math.abs((ROOM.x1 - ROOM.x0) * (ROOM.z1 - ROOM.z0) / (8.1 * 6.4) - 4) < 0.1, 'four times the floor of the 8.1 × 6.4 m room');
ok(!canPlace([], snapItem({ key: 'clock', ...toWall(BY_KEY.clock, 1.25, -6.2) })).ok && !canPlace([], snapItem({ key: 'clock', ...toWall(BY_KEY.clock, 9.3, 3.6) })).ok, 'windows down the long walls and the ends too');
ok(!canPlace([], S('bed', 9.0, -1.5)).ok, 'not through the side wall');
ok(canPlace([], S('chair', DOOR_IN.x, DOOR_IN.z)).why === 'Keep the door clear', 'nothing just inside the door');
ok(!canPlace([S('bed', 2.6, -5.85)], S('stove', 2.6, -5.85)).ok, 'not on top of another piece');
ok(canPlace([S('stove', -0.7, -1.2), S('stove', -4, -1.2)], S('stove', 2, 0)).why === 'No more of these', 'two stoves at most');
ok(canPlace([], S('chair', -6.4, 5.95)).ok && canPlace([], S('chair', 8.9, 5.95)).ok, 'the room runs out past the cabin you see from outside: a chair in each far corner');
{ // a room set out the way people do still leaves the floor to walk about
  const set = [S('bed', 3.9, -5.85), S('diningTable', 1.25, -0.4), S('chair', -0.05, -0.4, Math.PI / 2), S('chair', 2.55, -0.4, -Math.PI / 2), S('stove', -2.1, -2.4, 0.6), S('armchair', -1.8, 1.0, Math.PI / 2), S('bench', 1.25, -6.0)];
  let all = true; const done = [];
  for (const it of set) { const r = canPlace(done, it); if (!r.ok) { all = false; console.log('  could not place', it.key, r.why); } done.push(it); }
  let free = 0, cells = 0;
  for (let x = ROOM.x0 + 0.4; x < ROOM.x1 - 0.4; x += 0.25) for (let z = ROOM.z0 + 0.4; z < ROOM.z1 - 0.4; z += 0.25) { cells++; if (canPlace(done, S('pot', x, z)).ok) free++; }
  ok(all && free / cells > 0.5, `furnished, more than half the floor is still free (${Math.round((100 * free) / cells)}%)`);
}
const w = toWall(BY_KEY.shelves, 1, -6.2);
ok(w.wall === 'back' && Math.abs(w.z - (ROOM.z0 + BY_KEY.shelves.d / 2)) < 0.1 && w.r === 0, 'shelves go back to the nearest wall, facing in');
const side = toWall(BY_KEY.cabinet, 9.1, -1.8);
ok(side.wall === 'right' && Math.abs(side.r + Math.PI / 2) < 1e-9 && canPlace([], snapItem({ key: 'cabinet', ...side })).ok, 'and to the side wall, turned');
ok(!canPlace([], snapItem({ key: 'shelves', ...toWall(BY_KEY.shelves, 4.1, 6.2) })).ok, 'not over the front window');
ok(!canPlace([], snapItem({ key: 'clock', ...toWall(BY_KEY.clock, DOOR_IN.x, 6.2) })).ok, 'nothing hung over the door');
ok(canPlace([], snapItem({ key: 'clock', ...toWall(BY_KEY.clock, 2.7, -6.2) })).ok, 'the clock on the back wall');
// small things: onto a table if over one
const tbl = S('smallTable', 2, 0.2), lamp = S('oilLantern', 2, 0.2);
ok(canPlace([tbl], lamp).ok && Math.abs(baseOf([tbl, lamp], lamp, 1) - BY_KEY.smallTable.top) < 1e-9, 'a lantern stands up on the table it is over');
ok(baseOf([lamp], lamp, 0) === 0, 'or on the floor');
ok(canPlace([S('bench', 1.6, -6.0)], S('pillows', 1.6, -6.0)).ok, 'cushions onto the bench');
ok(!canPlace([S('bench', 1.6, -6.0)], S('pot', 1.6, -6.0)).ok, 'but a pot not onto the bench');
const ch = S('chandelier', 1.25, 0);
ok(canPlace([S('diningTable', 1.25, 0)], ch).ok && baseOf([], ch) + FLOOR + BY_KEY.chandelier.h < roofAt(0), 'the chandelier hangs over the table, under the roof');

/* ---------- time spent there ---------- */
const sp = spotsOf(S('bench', 1.6, -6.0));
ok(sp.length === 2 && sp.every((s) => s.y === BY_KEY.bench.seat), 'two can sit on the bench');
const bed = spotsOf(S('bed', 2.6, -5.85))[0];
ok(Math.abs(bed.x - (S('bed', 2.6, -5.85).x + BY_KEY.bed.w / 2 - 0.22)) < 0.02 && bed.y === BY_KEY.bed.top, 'lying down from the foot of the bed');
const st = spotsOf(S('stove', 1, -1.2))[0];
ok(st.z > -1.2 && Math.abs(st.face - Math.PI) < 1e-9, 'warming up in front of the stove, facing it');

console.log(`cabin: ${n} checks passed`);
