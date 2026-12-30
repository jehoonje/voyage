// Where one's feet can be on the other side (발 디딜 곳): the ground just as it is drawn, and the rock on it just as it
// is shaped. No three.js here (the tests walk into all of it).
//
// Each shape of rock (rocks.js sculpts them) is looked at once from straight above and kept as a sheet of heights, an
// arch as two (its top, and the underside one walks beneath). To ask about a place is to turn it into the rock's own
// measure and read the sheet: so what stops you is the very stone you see, whichever way it stands, at whatever size;
// and up on it you stand on it. physics.js makes walls of whatever rises too steeply (plain).
import { grovesNear, growingIn, bedsNear, crystalsOf } from './growth.js';
import { islesNear, isleThings } from './drift.js';
import { choirsNear, stonesOf } from './wild.js';
import { heightAt, canyonIn, canyonPieces, massifsNear, piecesOf, bouldersIn, BOULDER_CELL, CAVE, CAVE_MID, valePieces } from './land.js';
import { GROTTO, GROTTO_MID, valeNear } from './vale.js';
import { caveSheets, NU, NV, STEP, U0, V0, CHEST, CHEST2 } from './cave.js';

const HEAD = 1.72, NONE = -1e4; // m: as physics.js has the head over the feet
/** the sheets, by kind and shape: filled in as the rocks are made (rocks.js) */
export const SHEETS = { spire: [], arch: [], stone: [], shroom: [], crystal: [], isle: [], whale: [], pillar: [] };
/** what one can stand on that moves (driftView.js: the whales): solids, put where they are each frame */
export const MOVING = [];

/** a shape's sheet. pos: x, y, z of its corners; idx: its triangles (null: every three corners one); hollow: with its underside;
 *  thin: skins nearer each other than this are one (and it is solid all the way down) */
export function bakeSheet(pos, idx, n = 60, hollow = false, thin = 0.03) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) { if (pos[i] < x0) x0 = pos[i]; if (pos[i] > x1) x1 = pos[i]; if (pos[i + 2] < z0) z0 = pos[i + 2]; if (pos[i + 2] > z1) z1 = pos[i + 2]; }
  const nx = n, sx = (x1 - x0) / (nx - 3), nz = Math.max(5, Math.ceil((z1 - z0) / sx) + 3), st = sx, ox = x0 - st, oz = z0 - st;
  const top = new Float32Array(nx * nz).fill(NONE), under = hollow ? new Float32Array(nx * nz).fill(-NONE) : null, m = idx ? idx.length : pos.length / 3;
  for (let t = 0; t < m; t += 3) {
    const a = (idx ? idx[t] : t) * 3, b = (idx ? idx[t + 1] : t + 1) * 3, c = (idx ? idx[t + 2] : t + 2) * 3;
    const ax = (pos[a] - ox) / st, az = (pos[a + 2] - oz) / st, bx = (pos[b] - ox) / st, bz = (pos[b + 2] - oz) / st, cx = (pos[c] - ox) / st, cz = (pos[c + 2] - oz) / st;
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 1e-4)), j1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz) + 1e-4)); j <= j1; j++) {
      for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 1e-4)), i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) + 1e-4)); i <= i1; i++) {
        const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / det, v = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / det;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const y = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * u + (pos[c + 1] - pos[a + 1]) * v, k = j * nx + i;
        if (y > top[k]) top[k] = y; if (under && y < under[k]) under[k] = y;
      }
    }
  }
  if (under) for (let k = 0; k < top.length; k++) if (top[k] - under[k] < thin) under[k] = NONE; // (one skin only over it: rock all the way down)
  return { nx, nz, st, ox, oz, top, under, r: Math.max(Math.hypot(x0, z0), Math.hypot(x1, z1), Math.hypot(x0, z1), Math.hypot(x1, z0)) };
}
const R = { top: 0, under: 0 };
/** what the sheet says at (x, z), in the shape's own measure, into R; false: nothing of it there */
function read(s, x, z) {
  const u = (x - s.ox) / s.st, v = (z - s.oz) / s.st, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= s.nx - 1 || j >= s.nz - 1) return false;
  const f = u - i, g = v - j, k = j * s.nx + i; let w = 0, t = 0, b = 0, open = false;
  for (let q = 0; q < 4; q++) { const c = k + (q & 1) + (q >> 1) * s.nx, y = s.top[c]; if (y === NONE) continue; const p = (q & 1 ? f : 1 - f) * (q >> 1 ? g : 1 - g); w += p; t += y * p; if (s.under) { if (s.under[c] === NONE) open = true; else b += s.under[c] * p; } }
  if (w < 0.5) return false; // (out past its edge)
  R.top = t / w; R.under = !s.under || open ? NONE : b / w;
  return true;
}

/** a rock as it stands: its middle, its size, and the way it is turned (rocks.js put: yaw, then the two leans) */
function solidOf(kind, v, x, y, z, sx, sy, sz, yaw, tx, tz) {
  const c1 = Math.cos(tx), s1 = Math.sin(tx), c2 = Math.cos(yaw), s2 = Math.sin(yaw), c3 = Math.cos(tz), s3 = Math.sin(tz); // (three's Euler 'YXZ')
  return { kind, v, x, y, z, sx, sy, sz, leans: Math.abs(tx) + Math.abs(tz) > 1e-4, m: [c2 * c3 + s2 * s1 * s3, s2 * s1 * c3 - c2 * s3, s2 * c1, c1 * s3, c1 * c3, -s1, c2 * s1 * s3 - s2 * c3, s2 * s3 + c2 * s1 * c3, c2 * c1] };
}
export const pieceSolid = (q) => (q.solid || (q.solid = q.kind === 'arch' ? solidOf('arch', q.v % 2, q.x, q.y, q.z, q.w, q.h, q.w * 0.95, q.yaw, 0, 0) : solidOf('spire', q.v % 4, q.x, q.y, q.z, q.w * 1.5, q.h, q.w * 1.5, q.yaw, q.lean, q.lean * 0.7)));
export const stoneSolid = (b) => (b.solid || (b.solid = solidOf('stone', b.v % 6, b.x, b.y, b.z, b.s, b.s * 0.95, b.s, b.yaw, b.tip, b.tip * 0.5)));

// the hollow hill, and the chest in it (cave.js): sheets as the rest, at their own size
let hollow = null, hollow2 = null;
const caveSheet = (n) => { const q = caveSheets(n), top = q.top.slice(), under = q.under.slice(); for (let k = 0; k < top.length; k++) { if (!q.rock[k]) top[k] = NONE; under[k] = Math.max(-3, under[k]); } return { nx: NU, nz: NV, st: STEP, ox: U0, oz: V0, top, under, r: 90 }; };
/** a cave standing at C, and the chest in it */
function hillOf(C, chest) {
  SHEETS.cave = SHEETS.cave || []; const v = C.v || 0, K = C.k || 1; SHEETS.cave[v] = caveSheet(v);
  SHEETS.chest = [{ nx: 6, nz: 5, st: 0.35, ox: -0.875, oz: -0.7, top: new Float32Array(30).fill(0.95), under: null, r: 1.2 }];
  const s = Math.sin(C.yaw), c = Math.cos(C.yaw), S = Math.sin(chest.yaw), Q = Math.cos(chest.yaw);
  return [{ kind: 'cave', v, x: C.x, y: C.y, z: C.z, sx: K, sy: K, sz: K, leans: false, m: [s, 0, c, 0, 1, 0, c, 0, -s] }, { kind: 'chest', v: 0, x: chest.x, y: chest.y, z: chest.z, sx: 1, sy: 1, sz: 1, leans: false, m: [Q, 0, S, 0, 1, 0, -S, 0, Q] }];
}
const hill = () => hollow || (hollow = hillOf(CAVE, CHEST));
/** the violet vale's cave: the hill, the chest, and those of its crystals that stand on its floor */
const hill2 = () => hollow2 || (hollow2 = [...hillOf(GROTTO, CHEST2), ...[0, 1].map((v) => solidOf('gems', v, GROTTO_MID.x, GROTTO.y, GROTTO_MID.z, 1, 1, 1, 0, 0, 0))]); // (all of them at once, just as they are drawn: gemSheets.js)

/** a mushroom, a cluster of crystal (growth.js) */
export const growthSolid = (q) => (q.solid || (q.solid = q.kind === 'shroom' ? solidOf('shroom', q.v, q.x, q.y, q.z, q.w, q.h, q.w, q.yaw, 0, 0) : solidOf('crystal', q.v, q.x, q.y, q.z, q.s, q.s, q.s, q.yaw, 0, 0)));

const CELL = 32, cells = new Map(), found = [], grown = [], NOTHING = [];
/** the rocks that reach into the 32 m round a place */
function rocksBy(x, z) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i * 65536 + j; let l = cells.get(k); if (l) return l;
  const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL, half = CELL * 0.72; l = NOTHING;
  const add = (s, r) => { if (Math.hypot(s.x - cx, s.z - cz) < r + half) { if (l === NOTHING) l = []; l.push(s); } };
  for (const m of massifsNear(cx, cz, 760, found)) for (const q of piecesOf(m)) add(pieceSolid(q), (q.kind === 'arch' ? q.w * 1.5 : q.w * 2.3) + 2);
  { const c = canyonIn(cx, cz); if (c) for (const q of canyonPieces(c)) add(pieceSolid(q), (q.kind === 'arch' ? q.w * 1.5 : q.w * 2.3) + 2); }
  const b0 = Math.floor((cx - half - 9) / BOULDER_CELL), b1 = Math.floor((cx + half + 9) / BOULDER_CELL), c0 = Math.floor((cz - half - 9) / BOULDER_CELL), c1 = Math.floor((cz + half + 9) / BOULDER_CELL);
  for (let c = c0; c <= c1; c++) for (let b = b0; b <= b1; b++) for (const q of bouldersIn(b, c)) if (q.s > 0.75) add(stoneSolid(q), q.s * 0.8);
  for (const g of grovesNear(cx, cz, 90, grown)) for (const q of growingIn(g)) add(growthSolid(q), q.kind === 'shroom' ? q.w * 1.5 : q.s * 1.1);
  for (const q of islesNear(cx, cz, 40, grown)) { add(q.solid || (q.solid = solidOf('isle', q.v, q.x, q.y, q.z, q.r, q.r, q.r, q.yaw, 0, 0)), q.r * 1.3); for (const p of isleThings(q)) { growthSolid(p).floor = p.y - 0.5; add(p.solid, p.kind === 'shroom' ? p.w * 1.5 : p.s * 1.1); } }
  for (const q of choirsNear(cx, cz, 30, grown)) for (const p of stonesOf(q)) add(p.solid || (p.solid = solidOf('pillar', p.v, p.x, p.y, p.z, p.w, p.h, p.w, p.yaw, 0, 0)), p.w * 1.4);
  for (const b of bedsNear(cx, cz, 50, grown)) for (const q of crystalsOf(b)) add(growthSolid(q), q.s * 1.1);
  if (Math.hypot(cx - CAVE_MID.x, cz - CAVE_MID.z) < 90) for (const s of hill()) { if (l === NOTHING) l = []; l.push(s); }
  if (Math.hypot(cx - GROTTO_MID.x, cz - GROTTO_MID.z) < 120) for (const s of hill2()) add(s, s.kind === 'chest' ? 3 : 1e4);
  if (valeNear(cx, cz)) for (const q of valePieces()) add(pieceSolid(q), q.w * 2.3 + 2);
  if (cells.size > 500) cells.clear(); cells.set(k, l);
  return l;
}
const at = { top: NONE, under: Infinity };
/** the rock at (x, z) for a body whose feet are at y: at.top, how high it stands (NONE: none, or it passes overhead);
 *  at.under, the underside of what does pass overhead */
function rock(x, z, y) {
  at.top = NONE; at.under = Infinity; at.on = null; const l = rocksBy(x, z);
  for (let i = 0; i < l.length + MOVING.length; i++) {
    const s = i < l.length ? l[i] : MOVING[i - l.length];
    const sheet = SHEETS[s.kind] && SHEETS[s.kind][s.v]; if (!sheet) continue;
    const m = s.m, dx = x - s.x, dz = z - s.z; let lx = m[0] * dx + m[6] * dz, lz = m[2] * dx + m[8] * dz;
    if (Math.abs(lx) > s.sx * sheet.r || Math.abs(lz) > s.sz * sheet.r) continue;
    if (s.leans) { // (a leaning one: its skin straight above here, felt for from its foot up)
      let up = 0, got = false; for (let q = 0; q < 4; q++) { lx = m[0] * dx + m[3] * up + m[6] * dz; lz = m[2] * dx + m[5] * up + m[8] * dz; if (read(sheet, lx / s.sx, lz / s.sz)) { got = true; up = q < 2 ? Math.max(0, R.top * s.sy) : (up + Math.max(0, R.top * s.sy)) / 2; } else if (!got) up += s.sy * 0.25; else break; }
      if (!got) continue;
    } else if (!read(sheet, lx / s.sx, lz / s.sz)) continue;
    const lift = s.y + m[3] * lx + m[5] * lz, top = lift + m[4] * R.top * s.sy;
    if (R.under !== NONE) { const u = lift + m[4] * R.under * s.sy; if (y + HEAD <= u + 0.06) { if (u < at.under) at.under = u; continue; } }
    if (s.floor !== undefined && y + HEAD <= s.floor) { if (s.floor < at.under) at.under = s.floor; continue; } // (a crystal up on an isle: nothing of it below that)
    if (top > at.top) { at.top = top; at.on = s; }
  }
  return at;
}

/** how high the skin of solid s (upright) stands at (x, z), or null: nothing of it there */
export function topOf(s, x, z) {
  const sheet = SHEETS[s.kind] && SHEETS[s.kind][s.v]; if (!sheet) return null; const m = s.m, dx = x - s.x, dz = z - s.z, lx = m[0] * dx + m[6] * dz, lz = m[2] * dx + m[8] * dz;
  return read(sheet, lx / s.sx, lz / s.sz) ? s.y + m[3] * lx + m[5] * lz + m[4] * R.top * s.sy : null;
}

/** the ground's own height as drawn with steps of st metres (ground.js SMALL / SEG): flat between its corners */
export function createStand(st) {
  const known = new Map();
  const corner = (i, j) => { const k = (i + 40000) * 100000 + j + 40000; let h = known.get(k); if (h === undefined) { if (known.size > 30000) known.clear(); known.set(k, (h = heightAt(i * st, j * st))); } return h; };
  function drawn(x, z) {
    const u = x / st, v = z / st, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1);
    if ((i + j) & 1) return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g); // (the squares' diagonals go one way and the other by turns)
    return g >= f ? a + (c - a) * g + (d - c) * f : a + (b - a) * f + (d - b) * g;
  }
  return {
    drawn,
    /** the ground, or the rock on it, under feet at height y (left out: from up in the sky) */
    groundAt(x, z, y = 1e6) { return Math.max(drawn(x, z), rock(x, z, y).top); },
    /** which moving thing (MOVING) bears feet at (x, y, z), or null */
    riding(x, z, y) { if (!MOVING.length) return null; const q = rock(x, z, y); return q.on && q.on.kind === 'whale' && Math.abs(q.top - y) < 0.6 ? q.on : null; },
    /** the underside of the rock over one's head here, or Infinity */
    ceilingAt(x, z, y) { return rock(x, z, y).under; },
    /** is (x, y, z) inside rock? */
    inside(x, y, z) { const q = rock(x, z, y - HEAD + 0.01); return q.top > y; },
  };
}
/** (the rocks have changed shape: a downloaded one has come in) */
export const forgetRocks = () => cells.clear();
