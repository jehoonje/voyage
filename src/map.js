// Full-screen exploration map: only revealed cells are drawn. Drag / pinch / wheel to navigate.
//
// Landmarks ride on it: a mine's mouth, a broken ring of columns and a treehouse lookout stand as pins
// on the land you have charted (or have spotted through a lookout's spyglass), so "where was that mine?" has an answer. A landmark still standing in the dark is
// not given away, but the nearest few show as a faint dashed pin, and while they are off the edge of
// the map a small arrow on the rim says which way to walk.
import { within, toRim } from './radarShape.js';
import { clamp, mix, sstep } from './noise.js';
import { land as sample, trueColor as groundColor, LAVA_LOOK } from './world.js';
import { CELL, OVER_CELLS } from './progress.js';
import { KINDS, landmarksIn, sitesWithin, LANDMARK_NAME, siteAt, LANDMARK_GRID } from './landmarks.js';
import { zonesNear, FIRE_ZONE } from './zones.js';
import { PERKS } from './perks.js';
const ZONE_INK = '#d8442e', GAME_INK = '#f3e3bf', PREDATOR_INK = '#ff5236';
import { t as tt, tn as ttn } from './i18n.js';

/** what the pins mean, asked for with the ? in the corner (the colours of the land need no telling): [icon, name] */
const KEY = [['hub', 'Meeting camp'], ['ruin', 'Ruin'], ['mine', 'Mine'], ['lookout', 'Lookout'], ['museum', 'Museum'], ['hint', 'Uncharted'], ['lens', 'Sky lens'], ['falls', 'Great falls'],
  ['zone', 'Hunting ground'], ['beacon', 'Beacon'], ['unlit', 'Unlit beacon'], ['link', 'Linked beacons'], ['rope', 'Rope bridge'], ['wood', 'Wooden bridge'], ['online', 'Online player'], ['friend', 'Friend']];
const HINT_M = 2800; // a landmark still in the dark this close shows as a faint pin (the nearest few)
const HINT_N = 3; // per kind
// zoom is screen pixels per map cell (16 m). Out to 1.5 the map is drawn as it always was; past that it may draw
// back as far as it takes to fit all the ground you have charted on one screen, but no further than ZOOM_FLOOR
const ZOOM_IN = 24, ZOOM_NEAR = 1.5, ZOOM_FLOOR = 0.02; // 0.02 px a cell: some 320 km across a phone
const FAR_SCAN = 6000; // landmark squares one look may work through before the map keeps to the ones you know
const ZONE_REACH = 30000; // hunting grounds are looked up this far from the middle of the map at most
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const MINE_INK = '#f2c35c', RUIN_INK = '#e6dcc6', LOOKOUT_INK = '#a9d48a', ONLINE_INK = '#7fe6d4', FRIEND_INK = '#ffb347', HUB_INK = '#ff8a3d', BRIDGE_INK = '#e8c08a';
const inkOf = (kind) => (kind === 'mine' ? MINE_INK : kind === 'lookout' ? LOOKOUT_INK : RUIN_INK);

/** how far away a place is, in the map's own words */
const far = (m) => (m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km');
/** the compass word for a step (dx, dz): the map's north is -z */
const bear = (dx, dz) => DIRS[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
/** 'Mine · 1.2 km north-east' */
const whereIs = (kind, d, dx, dz) => tt('{name} · {d} {dir}', { name: tt(LANDMARK_NAME[kind]), d: far(d), dir: tt(bear(dx, dz)) });

/**
 * extra: getCamps() → your camps [{ x, z, lit }], getHomes() → homes about [{ kind, x, z, mine }], getSpotted() → other explorers' fires seen through a spyglass [{ x, z }], getSigns() → nearby signs,
 * onTravel(camp) → travel there (only offered while sitting at a fire, via openTravel)
 */
/** a home's mark: a little house with a pitched roof, or an igloo's dome */
/** someone with something to tell you: a thick exclamation mark on a square with its corners rounded, as over their head */
function buoyPin(c, x, y, r) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#7fd0d4'; c.fill(); c.lineWidth = r * 0.24; c.strokeStyle = '#0f4a52'; c.stroke();
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x, y + r); c.moveTo(x - r, y); c.lineTo(x + r, y); c.strokeStyle = '#c9a36a'; c.stroke();
}
function folkPin(c, x, y, r) {
  c.beginPath(); c.roundRect ? c.roundRect(x - r, y - r, r * 2, r * 2, r * 0.52) : c.rect(x - r, y - r, r * 2, r * 2); c.fillStyle = '#0a0a0a'; c.fill(); c.lineWidth = r * 0.2; c.strokeStyle = '#f2b53c'; c.stroke();
  c.fillStyle = '#ff4a3d'; c.beginPath(); c.moveTo(x - r * 0.26, y - r * 0.64); c.lineTo(x + r * 0.26, y - r * 0.64); c.lineTo(x + r * 0.17, y + r * 0.18); c.lineTo(x - r * 0.17, y + r * 0.18); c.fill();
  c.beginPath(); c.arc(x, y + r * 0.5, r * 0.21, 0, Math.PI * 2); c.fill();
}
function homeIcon(c, x, y, r, fill, kind, ink = true) {
  c.beginPath();
  if (kind === 'igloo') { c.moveTo(x - r, y + r * 0.55); c.arc(x, y + r * 0.55, r, Math.PI, 0); c.closePath(); }
  else {
    c.moveTo(x - r, y - r * 0.05); c.lineTo(x, y - r); c.lineTo(x + r, y - r * 0.05);
    c.lineTo(x + r * 0.72, y - r * 0.05); c.lineTo(x + r * 0.72, y + r * 0.8); c.lineTo(x - r * 0.72, y + r * 0.8); c.lineTo(x - r * 0.72, y - r * 0.05);
    c.closePath();
  }
  c.fillStyle = fill; c.fill();
  if (ink) { c.lineWidth = 1.5; c.strokeStyle = '#1a1208'; c.stroke(); }
}

/** a rope bridge's mark: two posts and the deck hanging between them (r: half its width); up: a timber one's, its deck risen in the middle */
function bridgeIcon(c, x, y, r, up = false) {
  c.save(); c.lineCap = 'round';
  for (const [w, col] of [[r * 0.62, '#2a1d10'], [r * 0.28, BRIDGE_INK]]) {
    c.lineWidth = w; c.strokeStyle = col; c.beginPath();
    c.moveTo(x - r, y - r * 0.6); c.lineTo(x - r, y + r * 0.45); c.moveTo(x + r, y - r * 0.6); c.lineTo(x + r, y + r * 0.45);
    const k = up ? -0.8 : 0.8; // (how far the middle hangs down)
    c.moveTo(x - r, y - r * 0.45); c.quadraticCurveTo(x, y + r * (k - 0.45), x + r, y - r * 0.45);
    c.moveTo(x - r, y + r * 0.1); c.quadraticCurveTo(x, y + r * (k + 0.1), x + r, y + r * 0.1); c.stroke();
  }
  c.restore();
}

/** the rolled land's sign: a road that goes up, over and round to itself, among red trees */
function rolledIcon(c, x, y, r) {
  c.save(); c.setLineDash([]); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#fff3e2'; c.fill(); c.lineWidth = r * 0.18; c.strokeStyle = '#a8431a'; c.stroke();
  c.beginPath(); c.arc(x, y, r * 0.5, 0, Math.PI * 2); c.lineWidth = r * 0.24; c.strokeStyle = '#8a5a34'; c.stroke();
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76, r * 0.13, 0, Math.PI * 2); c.fillStyle = k % 2 ? '#e0702a' : '#c23f1c'; c.fill(); }
  c.restore();
}
/** the whorled meadow's sign: a round tree in a turn of grass (its way in: whorl/way.js) */
function whorlIcon(c, x, y, r) {
  c.save(); c.setLineDash([]); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#eef8dc'; c.fill(); c.lineWidth = r * 0.18; c.strokeStyle = '#2f6b3a'; c.stroke();
  c.beginPath(); for (let k = 0; k <= 26; k++) { const a = 1.1 + k * 0.2, q = r * (0.84 - k * 0.006); c[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } c.lineWidth = r * 0.14; c.strokeStyle = '#8dbb5c'; c.stroke();
  c.fillStyle = '#6b4a2c'; c.fillRect(x - r * 0.07, y, r * 0.14, r * 0.52); c.beginPath(); c.arc(x, y - r * 0.12, r * 0.38, 0, Math.PI * 2); c.fillStyle = '#3f8f45'; c.fill(); c.restore();
}
/** a great sandstorm's mark: a stout whirl of sand, wide above (r: half its height) */
function stormIcon(c, x, y, r) {
  c.beginPath(); c.arc(x, y, r * 1.5, 0, Math.PI * 2); c.fillStyle = '#3b2a18'; c.fill(); c.lineWidth = r * 0.24; c.strokeStyle = '#f0cf98'; c.stroke();
  c.lineCap = 'round'; c.strokeStyle = '#f0cf98'; c.lineWidth = r * 0.3;
  for (const [dy, w, dx] of [[-0.8, 0.92, 0.05], [-0.28, 0.7, -0.08], [0.24, 0.46, 0.08], [0.74, 0.22, -0.02]]) { c.beginPath(); c.moveTo(x + (dx - w) * r, y + (dy - 0.07) * r); c.quadraticCurveTo(x + dx * r, y + (dy + 0.24) * r, x + (dx + w) * r, y + (dy - 0.07) * r); c.stroke(); }
}

export function createMap(progress, getPlayer, extra = {}) {
  const $ = (id) => document.getElementById(id);
  const el = $('map'), cv = $('mapCv'), page = cv.getContext('2d'); let ctx = page;
  const st = progress.state;
  let showAll = false, open = false, zoom = 6, cx = 0, cz = 0, raf = 0, travel = false, moved = 0, liveT = 0, stormy = false;
  let picked = null; // the landmark last tapped: { kind, key, x, z, known }
  const colors = new Map(), tmp = [0, 0, 0];
  // a cheat: zoom out 27 times and then in 7 times, in a row, and the whole map lights up (the same again puts
  // it back). Only the drawing changes: nothing is added to your charted ground, your XP or your save.
  const CHEAT = { out: 27, in: 7, gap: 4000 };
  let revealAll = false, cheatOut = 0, cheatIn = 0, cheatAt = 0;
  // on the other side of a sky lens (other/map.js) it is that land's map: its cells are kept among yours, `off` cells
  // away east (progress.js OVER_CELLS); it colours them and sets its own marks, and nothing of home's is drawn
  let over = null;
  try { revealAll = localStorage.getItem('echo-map-all') === '1'; } catch { /* off */ }
  // (a land small enough to be shown whole, the rolled one: roll/map.js: `whole`, and lit(i, j) says what there is of it)
  const whole = () => !!(over && over.whole);
  const seen = (k) => (whole() ? over.lit(+k.slice(0, k.indexOf(',')), +k.slice(k.indexOf(',') + 1)) : revealAll || st.cells.has(over ? over.key(k) : k));
  function cheatPress(dir) {
    const now = Date.now();
    if (now - cheatAt > CHEAT.gap) { cheatOut = 0; cheatIn = 0; }
    cheatAt = now;
    if (dir < 0) { if (cheatIn) { cheatOut = 0; cheatIn = 0; } cheatOut++; return; }
    if (cheatOut !== CHEAT.out) { cheatOut = 0; cheatIn = 0; return; }
    if (++cheatIn < CHEAT.in) return;
    cheatOut = 0; cheatIn = 0;
    revealAll = !revealAll;
    try { localStorage.setItem('echo-map-all', revealAll ? '1' : ''); } catch { /* not remembered */ }
    if (progress.toast) progress.toast('Map', revealAll ? tt('The whole map is lit') : tt('Back to your own map'), revealAll ? tt('Do it again to put it back') : '');
    request();
  }
  /* the charted cells as numbers (kept in step with st.cells, which only grows, or is cleared on a fresh start),
     their bounds, and the same cells gathered into blocks of a few for a map drawn far out */
  let cellList = [], cellsSeen = 0, bbox = null; // (of the land the map is of now)
  const blocks = new Map(); // block size (cells) → flat [i, j, colour, …]
  let farDone = new Set(), farList = [], farUpTo = 0; // landmarks on or beside charted ground, gathered as it grows
  function syncCells() {
    const n = st.cells.size;
    if (n === cellsSeen || whole()) return;
    if (n < cellsSeen) { cellList = []; cellsSeen = 0; bbox = null; farDone = new Set(); farList = []; farUpTo = 0; }
    let k = 0;
    for (const key of st.cells) {
      if (k++ < cellsSeen) continue;
      const c = key.indexOf(','), j = +key.slice(c + 1); let i = +key.slice(0, c);
      if (i > OVER_CELLS / 2 !== !!over) continue; // (the other land's)
      if (over) i -= OVER_CELLS;
      cellList.push(i, j);
      if (!bbox) bbox = [i, i, j, j];
      else { if (i < bbox[0]) bbox[0] = i; if (i > bbox[1]) bbox[1] = i; if (j < bbox[2]) bbox[2] = j; if (j > bbox[3]) bbox[3] = j; }
    }
    cellsSeen = n;
    blocks.clear();
  }
  /** the charted cells in blocks of `step` cells a side, each block coloured by the first cell found in it */
  function blocksOf(step) {
    let b = blocks.get(step);
    if (b) return b;
    if (blocks.size > 4) blocks.clear();
    const have = new Set();
    b = [];
    for (let n = 0; n < cellList.length; n += 2) {
      const i = cellList[n], j = cellList[n + 1], bi = Math.floor(i / step) * step, bj = Math.floor(j / step) * step;
      const bk = bi + ',' + bj;
      if (have.has(bk)) continue;
      have.add(bk);
      b.push(bi, bj, cellColor(i, j, i + ',' + j));
    }
    blocks.set(step, b);
    return b;
  }
  /** how far the map may draw back from where it is looking: far enough to take in every cell you have charted
   *  (and where you stand), but never past ZOOM_FLOOR, and never less far than it always could */
  function minZoom() {
    syncCells();
    if (whole()) return Math.min(ZOOM_NEAR, over.zoom());
    if (!bbox) return ZOOM_NEAR;
    const w = cv.clientWidth || 360, h = cv.clientHeight || 640, p = getPlayer();
    const pi = p.x / CELL, pj = p.z / CELL;
    const lo0 = Math.min(bbox[0], pi), hi0 = Math.max(bbox[1] + 1, pi), lo1 = Math.min(bbox[2], pj), hi1 = Math.max(bbox[3] + 1, pj);
    const hx = Math.max(cx - lo0, hi0 - cx) + 2, hz = Math.max(cz - lo1, hi1 - cz) + 2;
    // keep clear of the buttons on the sides and the lines across the top and bottom
    const fit = Math.min(Math.max(w * 0.3, w / 2 - 40) / hx, Math.max(h * 0.25, h / 2 - 130) / hz);
    return clamp(fit, ZOOM_FLOOR, ZOOM_NEAR);
  }
  /** a zoom the hand asked for, held between all the way in and as far out as the charted ground needs */
  const zoomTo = (z) => clamp(z, Math.min(zoom, minZoom()), ZOOM_IN);
  /** the landmarks the map can name when it is drawn too far out to look the whole view up: those on or beside
   *  charted ground (gathered once as the ground grows), and those found or spotted through a spyglass */
  function knownLandmarks() {
    syncCells();
    for (; farUpTo < cellList.length; farUpTo += 2) {
      const i = cellList[farUpTo], j = cellList[farUpTo + 1];
      for (let t = 0; t < KINDS.length; t++) {
        const kind = KINDS[t], g = LANDMARK_GRID[kind];
        const ci0 = Math.floor((i - 1) * CELL / g), ci1 = Math.floor((i + 2) * CELL / g);
        const cj0 = Math.floor((j - 1) * CELL / g), cj1 = Math.floor((j + 2) * CELL / g);
        for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
          const nk = ((ci + 60000) * 120000 + (cj + 60000)) * 3 + t;
          if (farDone.has(nk)) continue;
          farDone.add(nk);
          const s = siteAt(kind, ci, cj);
          if (s) farList.push(s);
        }
      }
    }
    const out = farList.slice(), have = new Set(out.map((s) => s.kind + ':' + s.key));
    const add = (kind, key) => {
      if (have.has(kind + ':' + key)) return;
      const c = String(key).split(','), ci = +c[0], cj = +c[1];
      if (c.length !== 2 || !Number.isFinite(ci) || !Number.isFinite(cj)) return; // (a meeting camp's own mine: charted anyway)
      const s = siteAt(kind, ci, cj);
      if (s) { out.push(s); have.add(kind + ':' + key); }
    };
    for (const k of st.mines) add('mine', k);
    for (const k of st.ruins) add('ruin', k);
    if (st.spotted) for (const k of st.spotted) { const c = k.indexOf(':'); if (KINDS.includes(k.slice(0, c))) add(k.slice(0, c), k.slice(c + 1)); }
    return out;
  }
  const marks = []; // where each landmark was drawn last, for tapping
  const labelBoxes = []; let countShown = '';


  function cellColor(i, j, k) {
    if (over) return over.colour(i, j);
    let c = colors.get(k);
    if (c) return c;
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, s = sample(x, z);
    if (s.h < 0) {
      const t = sstep(0, -18, s.h);
      c = `rgb(${mix(96, 26, t) | 0},${mix(170, 78, t) | 0},${mix(205, 140, t) | 0})`;
    } else {
      LAVA_LOOK.wide = 14; groundColor(s, x, z, tmp, CELL); LAVA_LOOK.wide = 0; // (the lava's streams show on it; a map cell's colour: patterns finer than a cell drawn as their average)
      c = `rgb(${(tmp[0] * 255) | 0},${(tmp[1] * 255) | 0},${(tmp[2] * 255) | 0})`;
    }
    colors.set(k, c);
    return c;
  }

  /* ------------------------------- landmarks ------------------------------- */

  /** has this ground been walked (or its neighbour, so a pin on a charted edge is not lost)? */
  function charted(x, z) {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (seen(ci + di + ',' + (cj + dj))) return true;
    }
    return false;
  }
  /** a landmark the map may name plainly: on charted ground, or one you have already been to */
  const known = (s) => (s.kind === 'mine' ? st.mines.has(s.key) : s.kind === 'ruin' ? st.ruins.has(s.key) : false)
    || (st.spotted && st.spotted.has(s.kind + ':' + s.key)) || charted(s.x, s.z);

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  };

  /** a mine: a knoll with a gold rim and its timbered mouth lit */
  function minePin(sx, sy, r) {
    ctx.beginPath();
    ctx.moveTo(sx - r, sy + r * 0.72);
    ctx.bezierCurveTo(sx - r * 0.98, sy - r * 0.32, sx - r * 0.62, sy - r * 0.98, sx, sy - r * 0.98);
    ctx.bezierCurveTo(sx + r * 0.62, sy - r * 0.98, sx + r * 0.98, sy - r * 0.32, sx + r, sy + r * 0.72);
    ctx.closePath();
    ctx.fillStyle = '#2b2219'; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.6, r * 0.24); ctx.strokeStyle = MINE_INK; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.42, sy + r * 0.72);
    ctx.lineTo(sx - r * 0.42, sy + r * 0.12);
    ctx.arc(sx, sy + r * 0.12, r * 0.42, Math.PI, 0);
    ctx.lineTo(sx + r * 0.42, sy + r * 0.72);
    ctx.closePath();
    ctx.fillStyle = '#ffd071'; ctx.fill();
  }

  /** been there: a chunky painted tick over the pin's top right — a fat mint brushstroke with a dark rim and a
   *  glossy streak down it, like a dab of paint (the same little lean every time, by its key) */
  const beenThere = (s) => s.kind === 'ruin' && progress.visited && progress.visited('ruin', s.key);
  const wob = (key, k) => { let h = 2166136261; for (const ch of String(key) + ':' + k) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000 - 0.5; };
  function paintTick(c, sx, sy, r, key) {
    const s = Math.max(5.5, r * 0.95), cx = sx + r * 0.55, cy = sy - r * 0.45, lean = wob(key, 'lean') * 0.25;
    const pt = (x, y) => [cx + (x * Math.cos(lean) - y * Math.sin(lean)) * s, cy + (x * Math.sin(lean) + y * Math.cos(lean)) * s];
    const a = pt(-0.75, -0.05), b = pt(-0.22, 0.5), d = pt(0.95, -0.85), m1 = pt(-0.5, 0.27), m2 = pt(0.3, -0.22);
    const stroke = (w, col) => {
      c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(m1[0], m1[1] + s * 0.05, b[0], b[1]); c.quadraticCurveTo(m2[0], m2[1] + s * 0.08, d[0], d[1]);
      c.lineWidth = w; c.strokeStyle = col; c.stroke();
    };
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    stroke(s * 0.62, '#0a0a0a');            // the dark rim
    stroke(s * 0.42, '#5fdc9a');            // the paint
    c.globalAlpha = 0.55; c.translate(-s * 0.06, -s * 0.07); stroke(s * 0.12, '#e9fff2'); // a glossy streak
    c.restore();
    c.beginPath(); c.arc(b[0] + s * 0.05, b[1] + s * 0.22, s * 0.09, 0, Math.PI * 2); c.fillStyle = '#5fdc9a'; c.fill(); // a little drip
  }
  /** a ruin: two broken columns, a lintel across them and the rune that still glows */
  function ruinPin(sx, sy, r) {
    const colW = Math.max(2, r * 0.34), foot = sy + r * 0.78;
    const L = sx - r * 0.62, R = sx + r * 0.62;
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.1, r * 0.16); ctx.strokeStyle = '#2a2318';
    ctx.fillStyle = '#efe5cf';
    for (const [x, top] of [[L, sy - r * 0.16], [R, sy - r * 0.5]]) {
      ctx.beginPath(); ctx.rect(x - colW / 2, top, colW, foot - top); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.rect(L - colW * 0.9, sy - r * 0.9, R - L + colW * 1.8, colW * 1.3); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy + r * 0.2, Math.max(1.4, r * 0.22), 0, Math.PI * 2);
    ctx.fillStyle = '#7fe6c6'; ctx.fill();
  }

  /** a lookout: a round crown on a trunk, a little cabin with its red roof tucked into it */
  function lookoutPin(sx, sy, r) {
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.1, r * 0.16); ctx.strokeStyle = '#1d2615';
    ctx.fillStyle = '#5b3d26';
    ctx.beginPath(); ctx.rect(sx - r * 0.16, sy - r * 0.1, r * 0.32, r * 0.95); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy - r * 0.38, r * 0.72, 0, Math.PI * 2); ctx.fillStyle = '#4f7a35'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(sx - r * 0.3, sy - r * 0.18, r * 0.6, r * 0.4); ctx.fillStyle = '#c9a47a'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - r * 0.42, sy - r * 0.16); ctx.lineTo(sx, sy - r * 0.5); ctx.lineTo(sx + r * 0.42, sy - r * 0.16); ctx.closePath();
    ctx.fillStyle = '#b5523b'; ctx.fill(); ctx.stroke();
  }

  /** a landmark you have not walked to yet: a dashed ring and a question mark */
  function hintPin(sx, sy, r, ink) {
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24,20,15,.34)'; ctx.fill();
    ctx.setLineDash([2.6, 2.6]); ctx.lineWidth = 1.5; ctx.strokeStyle = ink; ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `700 ${Math.round(r * 1.45)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = ink; ctx.fillText('?', sx, sy + 0.5);
    ctx.restore();
  }

  function fallsPin(sx, sy, r) {
    ctx.beginPath(); ctx.moveTo(sx, sy - r * 1.5); ctx.quadraticCurveTo(sx + r, sy - r * 0.2, sx + r * 0.8, sy + r * 0.3);
    ctx.arc(sx, sy + r * 0.3, r * 0.8, 0, Math.PI); ctx.quadraticCurveTo(sx - r, sy - r * 0.2, sx, sy - r * 1.5);
    ctx.fillStyle = '#5bb4e8'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#f3f7fa'; ctx.stroke();
  }
  function lensPin(sx, sy, r) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(sx, sy + r * 0.9, r * 1.2, r * 0.38, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(178,158,132,.75)'; ctx.fill(); // (the bed)
    const gr = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
    gr.addColorStop(0, '#e9fbff'); gr.addColorStop(0.45, '#6cc4d8'); gr.addColorStop(1, '#1f6f88');
    ctx.beginPath(); ctx.arc(sx, sy - r * 0.35, r, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#f3f7fa'; ctx.stroke();
    ctx.restore();
  }
  function hubPin(sx, sy, r) {
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = HUB_INK; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#fff6e2'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy - r * 0.62); ctx.quadraticCurveTo(sx + r * 0.48, sy, sx, sy + r * 0.45); ctx.quadraticCurveTo(sx - r * 0.48, sy, sx, sy - r * 0.62);
    ctx.fillStyle = '#ffe08a'; ctx.fill();
  }
  function museumPin(sx, sy) {
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fillStyle = '#f3e7cc'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#6b4a22'; ctx.stroke();
    ctx.fillStyle = '#6b4a22';
    ctx.beginPath(); ctx.moveTo(sx - 6, sy - 2.5); ctx.lineTo(sx, sy - 6.5); ctx.lineTo(sx + 6, sy - 2.5); ctx.closePath(); ctx.fill(); // (the pediment)
    for (const dx of [-4.5, -1.5, 1.5, 4.5]) ctx.fillRect(sx + dx - 0.7, sy - 1.8, 1.4, 5.3); // (the columns)
    ctx.fillRect(sx - 6.2, sy + 3.6, 12.4, 1.6); // (the steps)
    ctx.restore();
  }
  function unlitPin(sx, sy) {
    ctx.beginPath(); ctx.moveTo(sx - 5, sy + 5); ctx.lineTo(sx + 5, sy + 5); ctx.lineTo(sx + 3, sy - 3); ctx.lineTo(sx - 3, sy - 3); ctx.closePath();
    ctx.fillStyle = '#8d8478'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#2a2622'; ctx.stroke();
  }
  function beaconPin(sx, sy) {
    ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, Math.PI * 2); ctx.fillStyle = '#3a2418'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffb060'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy - 5.5); ctx.quadraticCurveTo(sx + 4.2, sy, sx, sy + 4); ctx.quadraticCurveTo(sx - 4.2, sy, sx, sy - 5.5); ctx.fillStyle = '#ff8a2a'; ctx.fill();
  }
  function whoPin(sx, sy, friend) {
    ctx.beginPath(); ctx.arc(sx, sy, friend ? 6.4 : 5.4, 0, Math.PI * 2);
    ctx.fillStyle = friend ? 'rgba(255,179,71,.28)' : 'rgba(63,193,168,.22)'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, friend ? 4 : 3.3, 0, Math.PI * 2);
    ctx.fillStyle = friend ? FRIEND_INK : ONLINE_INK; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#08201d'; ctx.stroke();
  }
  /** the key behind the ?: each thing as it is drawn on the map itself, with its name */
  const ICONS = {
    hub: () => hubPin(11, 11, 8), ruin: () => ruinPin(11, 11, 8.5), mine: () => minePin(11, 12, 8), lookout: () => lookoutPin(11, 11.5, 9), museum: () => museumPin(11, 11), hint: () => hintPin(11, 11, 8, MINE_INK), lens: () => lensPin(11, 11.5, 7), falls: () => fallsPin(11, 12.5, 6.8),
    zone: () => {
      ctx.save(); ctx.beginPath(); ctx.arc(11, 11, 8.5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(216,68,46,.25)'; ctx.fill(); ctx.clip(); ctx.strokeStyle = 'rgba(216,68,46,.6)'; ctx.lineWidth = 1;
      for (let q = -20; q < 22; q += 4.5) { ctx.beginPath(); ctx.moveTo(q, 2); ctx.lineTo(q + 18, 20); ctx.stroke(); } ctx.restore();
      ctx.beginPath(); ctx.arc(11, 11, 8.5, 0, Math.PI * 2); ctx.setLineDash([4, 2.6]); ctx.lineWidth = 1.8; ctx.strokeStyle = ZONE_INK; ctx.stroke();
    },
    beacon: () => beaconPin(11, 11), unlit: () => { ctx.translate(11, 11); ctx.scale(1.35, 1.35); unlitPin(0, -1); },
    link: () => { ctx.setLineDash([5, 3.4]); ctx.lineWidth = 2.6; ctx.strokeStyle = '#ff963c'; ctx.beginPath(); ctx.moveTo(1, 16); ctx.lineTo(21, 6); ctx.stroke(); },
    rope: () => bridgeIcon(ctx, 11, 11, 8, false), wood: () => bridgeIcon(ctx, 11, 11, 8, true),
    online: () => { ctx.translate(11, 11); ctx.scale(1.4, 1.4); whoPin(0, 0, false); }, friend: () => { ctx.translate(11, 11); ctx.scale(1.35, 1.35); whoPin(0, 0, true); },
  };
  function keyIcon(name) {
    const c = document.createElement('canvas'); c.width = c.height = 66; c.setAttribute('aria-hidden', 'true'); const g = c.getContext('2d'); if (!g) return c; g.scale(3, 3);
    ctx = g; try { if (typeof name === 'function') name(g); else ICONS[name](); } finally { ctx = page; } return c;
  }
  let keyOf = null; // (which land's key has been laid out)
  function setKey(v) {
    const box = $('legend'); box.hidden = !v; $('mapKey').setAttribute('aria-expanded', String(v)); if (!v || keyOf === (over || KEY)) return; keyOf = over || KEY;
    box.replaceChildren(...(over ? over.means : KEY).map(([icon, name]) => { const q = document.createElement('span'), n = document.createElement('b'); n.textContent = tt(name); q.append(keyIcon(icon), n); return q; }));
  }
  $('mapKey').addEventListener('click', () => setKey($('legend').hidden));

  /** a small named pill, skipped when it would sit on top of one already drawn */
  function pinLabel(text, sx, sy, ink, force = false) {
    ctx.save();
    ctx.font = '600 10px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    const w = Math.ceil(ctx.measureText(text).width) + 10, h = 14;
    const x = Math.round(sx - w / 2), y = Math.round(sy - h / 2);
    const box = [x - 1, y - 1, x + w + 1, y + h + 1];
    if (!force) {
      for (const b of labelBoxes) if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) { ctx.restore(); return; }
    }
    labelBoxes.push(box);
    roundRect(x, y, w, h, 4);
    ctx.fillStyle = 'rgba(26,21,15,.84)'; ctx.fill();
    ctx.fillStyle = '#f6ecd8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, sx, sy + 0.5);
    ctx.restore();
  }

  /** a pin beyond the rim of the map: an arrow on the edge, pointing the way to walk */
  function edgeArrow(sx, sy, w, h, ink, text = '', force = false) {
    const pad = { top: w < 520 ? 128 : 94, bottom: w < 520 ? 160 : 120, left: 34, right: w < 520 ? 76 : 118 };
    const mx = w / 2, my = h / 2, dx = sx - mx, dy = sy - my;
    const kx = dx > 0 ? (w - pad.right - mx) / dx : dx < 0 ? (pad.left - mx) / dx : Infinity;
    const ky = dy > 0 ? (h - pad.bottom - my) / dy : dy < 0 ? (pad.top - my) / dy : Infinity;
    const k = Math.min(kx, ky);
    if (!isFinite(k) || k >= 1) return false;
    const ex = mx + dx * k, ey = my + dy * k, a = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(ex, ey); ctx.rotate(a + Math.PI / 2); // the tip looks the way the pin lies
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6.5, 5); ctx.lineTo(0, 2.2); ctx.lineTo(-6.5, 5); ctx.closePath();
    ctx.fillStyle = ink; ctx.globalAlpha = 0.92; ctx.fill();
    ctx.restore();
    if (text) pinLabel(text, ex - Math.cos(a) * (text.length * 2.9 + 11), ey - Math.sin(a) * 15, ink, force);
    return true;
  }

  function drawLandmarks(x0, x1, z0, z1, w, h, toScreen, p) {
    const onScreen = (sx, sy) => sx > -30 && sy > -30 && sx < w + 30 && sy < h + 30;
    // a view too wide to look up square by square keeps to the landmarks already known
    const scan = ((x1 - x0) / LANDMARK_GRID.mine + 1) * ((z1 - z0) / LANDMARK_GRID.mine + 1);
    const inView = scan > FAR_SCAN
      ? knownLandmarks().filter((s) => s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1)
      : landmarksIn(x0, x1, z0, z1);
    const chartedHere = inView.filter(known);
    if (showAll) { // the first-visit walk's last look: every mine, lookout and ruin out there, charted or not
      for (const s of inView) {
        if (known(s)) continue;
        const [sx, sy] = toScreen(s.x, s.z);
        if (onScreen(sx, sy)) hintPin(sx, sy, 5.2, inkOf(s.kind));
      }
    }

    // the nearest few still standing in the dark: a faint pin, or an arrow if they are off the map
    for (const kind of showAll || (extra.quiet && extra.quiet()) ? [] : KINDS) {
      const ink = inkOf(kind), near = [];
      for (const s of sitesWithin(kind, p.x, p.z, HINT_M)) {
        if (known(s)) continue;
        near.push(s);
        if (near.length >= HINT_N) break;
      }
      let seen = false;
      for (const s of near) {
        const [sx, sy] = toScreen(s.x, s.z);
        if (!onScreen(sx, sy)) continue;
        seen = true;
        hintPin(sx, sy, 6.4, ink);
        marks.push({ ...s, sx, sy, known: false });
      }
      // nothing of this kind in sight: point the way from the rim (unless its kind is already on the map)
      if (!seen && near.length && !chartedHere.some((s) => s.kind === kind)) {
        const [sx, sy] = toScreen(near[0].x, near[0].z);
        edgeArrow(sx, sy, w, h, ink, whereIs(kind, near[0].d, near[0].x - p.x, near[0].z - p.z));
      }
    }

    // charted ground: clear pins with their names
    const r = clamp(zoom * 1.15, 6.2, 9);
    for (const s of chartedHere) {
      const [sx, sy] = toScreen(s.x, s.z);
      if (!onScreen(sx, sy)) continue;
      if (s.kind === 'mine') minePin(sx, sy, r); else if (s.kind === 'lookout') lookoutPin(sx, sy, r); else ruinPin(sx, sy, r);
      if (beenThere(s)) paintTick(ctx, sx, sy, r, s.key); // been there: ticked in paint
      marks.push({ ...s, sx, sy, known: true });
      const isPicked = picked && picked.kind === s.kind && picked.key === s.key;
      if (zoom >= 4 && !isPicked) pinLabel(tt(LANDMARK_NAME[s.kind]), sx, sy + r + 10, inkOf(s.kind)); // the tapped one is named above instead
    }

    // what you last tapped: ringed, with how far it is from where you stand
    if (picked) {
      const m = marks.find((k) => k.kind === picked.kind && k.key === picked.key);
      if (m) {
        const ink = inkOf(m.kind);
        ctx.save();
        ctx.beginPath(); ctx.arc(m.sx, m.sy, r + 5, 0, Math.PI * 2);
        ctx.setLineDash([4, 3]); ctx.lineWidth = 1.6; ctx.strokeStyle = '#fff6e2'; ctx.stroke();
        ctx.restore();
        pinLabel(whereIs(m.kind, Math.hypot(m.x - p.x, m.z - p.z), m.x - p.x, m.z - p.z),
          m.sx, m.sy - r - 14, ink, true);
      }
    }
  }

  /* -------------------------------- drawing -------------------------------- */

  // the one ❗ to go to stands (quite still: it is there when you want it, and hurries nobody — jehoon, Dec 27) on a sheet of its own over the map and its legend, with how far it is; drawn along with the map, never a frame behind it under the finger
  const lights = []; let glowCv = null;
  function glow() {
    if (!cv.after) return; const on = open && !over && lights.length > 0; if (!glowCv && !on) return;
    if (!glowCv) { glowCv = document.createElement('canvas'); glowCv.id = 'mapGlow'; glowCv.setAttribute('aria-hidden', 'true'); cv.after(glowCv); }
    const c = glowCv.getContext('2d'), dpr = Math.min(devicePixelRatio, 2); if (glowCv.width !== cv.width || glowCv.height !== cv.height) { glowCv.width = cv.width; glowCv.height = cv.height; }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, glowCv.width, glowCv.height); if (!on) return;
    for (const [x, y, r, text] of lights) {
      folkPin(c, x, y, r);
      c.font = '700 12px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const tw = c.measureText(text).width + 14, ty = y + r + 16; c.fillStyle = '#f2b53c'; c.fillRect(x - tw / 2, ty - 10, tw, 20); c.fillStyle = '#0a0a0a'; c.fillText(text, x, ty + 0.5);
    }
  }
  function draw() {
    lights.length = 0;
    const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#171717'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.scale(1 / dpr, 1 / dpr); ctx.fillStyle = mapHatch(); ctx.fillRect(0, 0, w * dpr, h * dpr); ctx.restore();
    const i0 = Math.floor(cx - w / 2 / zoom) - 1, i1 = Math.ceil(cx + w / 2 / zoom) + 1;
    const j0 = Math.floor(cz - h / 2 / zoom) - 1, j1 = Math.ceil(cz + h / 2 / zoom) + 1;
    syncCells();
    if (whole() || revealAll || (i1 - i0 + 1) * (j1 - j0 + 1) <= cellsSeen) {
      // walk the view cell by cell (the whole map lit and zoomed far out: in blocks of a few cells, one colour each)
      const step = revealAll && !whole() ? Math.max(1, Math.ceil(2.5 / zoom)) : 1;
      const snap = (v) => Math.floor(v / step) * step;
      for (let j = snap(j0); j <= j1; j += step) {
        const sy = h / 2 + (j - cz) * zoom;
        for (let i = snap(i0); i <= i1; i += step) {
          const k = i + ',' + j;
          if (!seen(k)) continue;
          ctx.fillStyle = cellColor(i, j, k);
          ctx.fillRect(w / 2 + (i - cx) * zoom, sy, zoom * step + 0.6, zoom * step + 0.6);
        }
      }
    } else {
      // a wide view holds more cells than you have charted: draw your cells (drawn far out, a block of them to two pixels or so, so a far patch still shows)
      const step = zoom < 1 ? Math.ceil(2 / zoom) : 1;
      const list = step === 1 ? null : blocksOf(step), n = list ? list.length : cellList.length, by = list ? 3 : 2;
      const sz = zoom * step + 0.6;
      for (let q = 0; q < n; q += by) {
        const i = list ? list[q] : cellList[q], j = list ? list[q + 1] : cellList[q + 1];
        if (i + step < i0 || i > i1 || j + step < j0 || j > j1) continue;
        ctx.fillStyle = list ? list[q + 2] : cellColor(i, j, i + ',' + j);
        ctx.fillRect(w / 2 + (i - cx) * zoom, h / 2 + (j - cz) * zoom, sz, sz);
      }
    }
    // the land round lit beacons (beacons.js): drawn in for everyone, though not your own charted land (no XP)
    const bc = !over && extra.getBeacons ? extra.getBeacons() : null;
    if (bc && bc.lit.length && !revealAll) {
      const step = zoom < 1 ? Math.ceil(2 / zoom) : 1, rr = Math.ceil(bc.reveal / CELL), sz = zoom * step + 0.6;
      for (const b of bc.lit) {
        const bi = Math.floor(b.x / CELL), bj = Math.floor(b.z / CELL);
        if (bi + rr < i0 || bi - rr > i1 || bj + rr < j0 || bj - rr > j1) continue;
        for (let j = bj - rr; j <= bj + rr; j += step) for (let i = bi - rr; i <= bi + rr; i += step) {
          if ((i - bi) * (i - bi) + (j - bj) * (j - bj) > rr * rr || i < i0 || i > i1 || j < j0 || j > j1) continue;
          const k = i + ',' + j;
          if (step === 1 && st.cells.has(k)) continue;
          ctx.fillStyle = cellColor(i, j, k);
          ctx.fillRect(w / 2 + (i - cx) * zoom, h / 2 + (j - cz) * zoom, sz, sz);
        }
      }
    }
    const toScreen = (x, z) => [w / 2 + (x / CELL - cx) * zoom, h / 2 + (z / CELL - cz) * zoom];
    const p = getPlayer();
    marks.length = 0; labelBoxes.length = 0; // (whichever land it is of: kept from the drawing before, they would leave no room for a single name)
    // beacons: the links between lit ones (a line of fire), the lit ones as flames, the unlit near you as grey stones
    if (bc) {
      ctx.save(); ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,150,60,.85)'; ctx.setLineDash([7, 5]);
      for (const [ax, az, bx, bz] of bc.links) { const [x1, y1] = toScreen(ax, az), [x2, y2] = toScreen(bx, bz); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
      ctx.restore();
      for (const b of bc.unlit) {
        if (!charted(b.x, b.z)) continue; // (only where you have been: a beacon is found by going there)
        const [sx, sy] = toScreen(b.x, b.z);
        if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
        unlitPin(sx, sy);
      }
      for (const b of bc.lit) {
        const [sx, sy] = toScreen(b.x, b.z);
        if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
        beaconPin(sx, sy);
        if (zoom >= 3 && b.name) pinLabel(b.name, sx, sy + 17, '#8a3a10');
      }
    }
    if (over) over.marks(ctx, { w, h, zoom, toScreen, p, charted, pinLabel, edgeArrow, cell: CELL }); else {
    // the museum (museum.js): a little temple, always shown (a place everyone can find), its name close in
    const mu = extra.getMuseum ? extra.getMuseum() : null;
    if (mu) {
      const [sx, sy] = toScreen(mu.x, mu.z);
      if (sx > -20 && sy > -20 && sx < w + 20 && sy < h + 20) {
        museumPin(sx, sy);
        if (zoom >= 1.5) pinLabel(mu.name, sx, sy + 19, '#6b4a22');
      }
    }
    // salt flats (wonders.js SALTS): the ones within 20 km of you, charted or not, a white disc the size of the flat
    for (const sf of (extra.getSalts ? extra.getSalts() : [])) {
      const [sx, sy] = toScreen(sf.x, sf.z), rr = Math.max(7, sf.r / CELL * zoom);
      if (sx + rr < -20 || sy + rr < -20 || sx - rr > w + 20 || sy - rr > h + 20) continue;
      ctx.save();
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244,244,240,.55)'; ctx.fill();
      ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.strokeStyle = '#f7f7f2'; ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fillStyle = '#9aa3a8'; ctx.fill(); // (its middle)
      if (zoom >= 0.6) pinLabel(tt('Salt flat'), sx, sy + rr + 10, '#5d6a70');
    }
    // the great falls (wonders.js FALLSES): the ones within 20 km of you, a blue drop of water on its cliff's line
    for (const g of (extra.getFalls ? extra.getFalls() : [])) {
      const [sx, sy] = toScreen(g.x, g.z);
      if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
      const r = 7;
      fallsPin(sx, sy, r);
      if (zoom >= 0.6) pinLabel(tt('Great falls'), sx, sy + r + 12, '#2f6f9a');
    }
    // the sky lenses (lens.js LENSES): the ones within 20 km of you, a round drop with the sun's glint on it over its dry bed
    for (const L of (extra.getLenses ? extra.getLenses() : [])) {
      const [sx, sy] = toScreen(L.x, L.z);
      if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
      const r = 7.5;
      lensPin(sx, sy, r);
      if (zoom >= 0.6) pinLabel(tt('Sky lens'), sx, sy + r + 13, '#1f6f88');
    }
    // the blossom hills (blossom.js): the one place it is always spring, marked wherever you are — a pink land the size of
    // them with a cherry flower on it, always with its name
    const bl = extra.getBlossom ? extra.getBlossom() : null;
    if (bl) {
      const [sx, sy] = toScreen(bl.x, bl.z), rr = Math.max(16, bl.r / CELL * zoom), name = tt('Cherry blossom hills');
      if (sx + rr > 0 && sy + rr > 0 && sx - rr < w && sy - rr < h) {
        ctx.save();
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250,176,206,.42)'; ctx.fill();
        ctx.setLineDash([6, 4]); ctx.lineWidth = 2.4; ctx.strokeStyle = '#ee7fae'; ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.fillStyle = '#fff6fa'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#d6588c'; ctx.stroke();
        for (let k = 0; k < 5; k++) { // (five petals, notched at the tip as a cherry's are)
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(k * Math.PI * 0.4);
          ctx.beginPath(); ctx.moveTo(0, -1); ctx.bezierCurveTo(-5.4, -4, -4.4, -10, -1.4, -10.4); ctx.lineTo(0, -8.8); ctx.lineTo(1.4, -10.4); ctx.bezierCurveTo(4.4, -10, 5.4, -4, 0, -1);
          ctx.fillStyle = '#f58ab4'; ctx.fill(); ctx.restore();
        }
        ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#ffe08a'; ctx.fill();
        ctx.restore();
        pinLabel(name, sx, sy + 25, '#b03a70', true);
      }
    }
    // the hidden way into the rolled land (roll/gate.js): only for whoever has been in by it
    const rl = extra.getRolled ? extra.getRolled() : null;
    if (rl) { const [sx, sy] = toScreen(rl.x, rl.z); if (sx > -20 && sy > -20 && sx < w + 20 && sy < h + 20) { rolledIcon(ctx, sx, sy, 11); if (zoom >= 0.6) pinLabel(tt('The Rolled Autumn'), sx, sy + 23, '#a8431a', true); } }
    const wl = extra.getWhorled ? extra.getWhorled() : null;
    if (wl) { const [sx, sy] = toScreen(wl.x, wl.z); if (sx > -20 && sy > -20 && sx < w + 20 && sy < h + 20) { whorlIcon(ctx, sx, sy, 11); if (zoom >= 0.6) pinLabel(tt('The Whorled Meadow'), sx, sy + 23, '#2f6b3a', true); } }
    // the great sandstorms (tornado.js): each where it stands just now, the ground it reaches for ringed, from its rising
    // to its end (shrinking and fading with it)
    const storms = extra.getStorms ? extra.getStorms() : [];
    stormy = storms.length > 0;
    for (let n = 0; n < storms.length; n++) {
      const s = storms[n], [sx, sy] = toScreen(s.x, s.z), rr = Math.max(17, 340 / CELL * zoom) * (0.45 + 0.55 * s.k), name = tt('Great sandstorm');
      if (sx < -10 || sy < -10 || sx > w + 10 || sy > h + 10) continue;
      ctx.save(); ctx.globalAlpha = 0.3 + 0.7 * s.k;
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(214,160,92,.34)'; ctx.fill();
      ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.strokeStyle = '#b9803f'; ctx.stroke(); ctx.setLineDash([]);
      stormIcon(ctx, sx, sy, 5 + 3 * s.k); ctx.restore();
      if (zoom >= 0.6) pinLabel(name, sx, sy + 21, '#e0a860', true);
    }
    // signs: small posts
    for (const sg of (extra.getSigns ? extra.getSigns() : [])) {
      const [sx, sy] = toScreen(sg.x, sg.z);
      ctx.fillStyle = '#a77a4a'; ctx.strokeStyle = '#2a1a06'; ctx.lineWidth = 1.5;
      ctx.fillRect(sx - 5, sy - 9, 10, 6); ctx.strokeRect(sx - 5, sy - 9, 10, 6);
      ctx.beginPath(); ctx.moveTo(sx, sy - 3); ctx.lineTo(sx, sy + 3); ctx.stroke();
    }
    // your camps: flames (lit) or rings (cold); bigger in travel mode
    for (const c of (extra.getCamps ? extra.getCamps() : [])) {
      const [sx, sy] = toScreen(c.x, c.z), r = travel ? 11 : 7;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = c.lit ? '#f07a2a' : '#5a514a'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = travel ? '#f3ead6' : '#2a1a06'; ctx.stroke();
      if (c.lit) { ctx.beginPath(); ctx.moveTo(sx, sy - r * 0.7); ctx.quadraticCurveTo(sx + r * 0.5, sy, sx, sy + r * 0.45); ctx.quadraticCurveTo(sx - r * 0.5, sy, sx, sy - r * 0.7); ctx.fillStyle = '#ffd870'; ctx.fill(); }
    }
    // homes: yours in amber, everyone else's in grey (a little house, or a dome for an igloo)
    for (const hm of (extra.getHomes ? extra.getHomes() : [])) {
      const [sx, sy] = toScreen(hm.x, hm.z);
      homeIcon(ctx, sx, sy, travel ? 9 : 7, hm.mine ? '#f2b53c' : '#a3a3a3', hm.kind);
    }
    // other explorers' fires, seen through a spyglass: a flame in a dashed ring
    for (const f of (extra.getSpotted ? extra.getSpotted() : [])) {
      const [sx, sy] = toScreen(f.x, f.z), r = 7;
      ctx.save();
      ctx.beginPath(); ctx.arc(sx, sy, r + 3, 0, Math.PI * 2); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#f2b53c'; ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(sx, sy - r * 0.8); ctx.quadraticCurveTo(sx + r * 0.6, sy, sx, sy + r * 0.55); ctx.quadraticCurveTo(sx - r * 0.6, sy, sx, sy - r * 0.8);
      ctx.fillStyle = '#ffb14a'; ctx.fill();
    }
    // hunting grounds: always on the map, a red hatched ring (wolves and bears; Lv.6)
    {
      const vx = cx * CELL, vz = cz * CELL, reach = Math.min(ZONE_REACH, Math.hypot(w, h) / 2 / zoom * CELL);
      for (const zn of zonesNear(vx, vz, reach)) {
        const [sx, sy] = toScreen(zn.x, zn.z), rr = zn.r / CELL * zoom;
        if (sx + rr < -10 || sy + rr < -10 || sx - rr > w + 10 || sy - rr > h + 10) continue;
        ctx.save();
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 4), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(216,68,46,.16)'; ctx.fill();
        ctx.clip();
        ctx.strokeStyle = 'rgba(216,68,46,.32)'; ctx.lineWidth = 1;
        for (let k = -rr * 2; k < rr * 2; k += 7) { ctx.beginPath(); ctx.moveTo(sx + k - rr, sy - rr); ctx.lineTo(sx + k + rr, sy + rr); ctx.stroke(); }
        ctx.restore();
        ctx.save();
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 4), 0, Math.PI * 2);
        ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = ZONE_INK; ctx.stroke();
        ctx.restore(); // no words on it: the red hatching says it (the key explains it)
      }
    }
    // the burning ring (volcano.js), all of it one danger zone: a red band right round the world
    {
      const [ox, oy] = toScreen(0, 0), [r0, r1] = FIRE_ZONE.ring.map((r) => r / CELL * zoom), near = Math.hypot(Math.max(0, ox - w, -ox), Math.max(0, oy - h, -oy)), farC = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([a, b]) => Math.hypot(ox - a, oy - b)));
      if (farC > r0 && near < r1) {
        ctx.save(); ctx.beginPath(); ctx.arc(ox, oy, r1, 0, Math.PI * 2); ctx.arc(ox, oy, r0, 0, Math.PI * 2, true); ctx.fillStyle = 'rgba(216,68,46,.15)'; ctx.fill();
        ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = ZONE_INK; for (const r of [r0, r1]) { ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      }
    }
    // meeting camps: always on the map (everyone knows where they are), a flame in a pale ring with its name
    for (const hb of (extra.getHubs ? extra.getHubs() : [])) {
      const [sx, sy] = toScreen(hb.x, hb.z), r = travel ? 11 : 8;
      if (sx < -30 || sy < -30 || sx > w + 30 || sy > h + 30) continue;
      hubPin(sx, sy, r);
      if (zoom >= 2) pinLabel(tt('Meeting camp'), sx, sy + r + 10, HUB_INK);
    }
    // whoever comes next in a story you have begun (folk/): the ❗, no name
    for (const f of (extra.getFolk ? extra.getFolk() : [])) {
      const [sx, sy] = toScreen(f.x, f.z);
      if (sx < -30 || sy < -30 || sx > w + 30 || sy > h + 30) continue;
      folkPin(ctx, sx, sy, 8); // (no name under it: what to do is listed at the top, #mapQuest)
    }
    // and the one to go to now: fast to its own place, and off the screen with it (jehoon, Dec 31: not hung up at the edge)
    { const q = extra.getHead ? extra.getHead() : null;
      if (q && !travel) { const [sx, sy] = toScreen(q.x, q.z); lights.push([sx, sy, 12, tt('Go here · {d}', { d: far(q.d) })]); } }
    // the glass buoy you left on the water
    { const b = extra.getBuoy && extra.getBuoy(); if (b) { const [sx, sy] = toScreen(b[0], b[1]); if (sx > -20 && sy > -20 && sx < w + 20 && sy < h + 20) buoyPin(ctx, sx, sy, 8); } }
    // the rope bridges on the ground you have charted
    for (const b of (extra.getBridges ? extra.getBridges() : [])) {
      const [sx, sy] = toScreen(b.x, b.z);
      if (sx < -30 || sy < -30 || sx > w + 30 || sy > h + 30 || !(charted(b.ax, b.az) || charted(b.bx, b.bz))) continue;
      const r = clamp(zoom * 1.1, 5.5, 8);
      bridgeIcon(ctx, sx, sy, r, b.timber);
      if (zoom >= 4) pinLabel(tt(b.timber ? 'Wooden bridge' : 'Rope bridge'), sx, sy + r + 9, BRIDGE_INK);
    }
    // mines and old ruins, charted land plainly and the dark with a hint
    drawLandmarks((cx - w / 2 / zoom) * CELL, (cx + w / 2 / zoom) * CELL,
      (cz - h / 2 / zoom) * CELL, (cz + h / 2 / zoom) * CELL, w, h, toScreen, p);
    }
    // the other explorers online, wherever they are: a quiet dot each (an arrow on the rim when off the map) —
    // no names on the land itself, so the map stays a map
    const others = over ? over.peers() : extra.getOnline ? extra.getOnline() : [];
    let rimmed = 0;
    for (const o of others) {
      const [sx, sy] = toScreen(o.x, o.z);
      if (sx < -30 || sy < -30 || sx > w + 30 || sy > h + 30) {
        if (rimmed < 5 && edgeArrow(sx, sy, w, h, extra.isFriend && extra.isFriend(o.id) ? FRIEND_INK : ONLINE_INK)) rimmed++; // far away: which way to walk
        continue;
      }
      const friend = extra.isFriend && extra.isFriend(o.id);
      whoPin(sx, sy, friend);
      if (friend) pinLabel(o.name, sx, sy - 13, FRIEND_INK, true); // friends, and only friends, by name
    }
    if (extra.getOnline) {
      const mo = $('mapOnline');
      const today = extra.getVisits ? extra.getVisits() : null; // and how many came today
      // on your own (no one else on): no count shown — except to the admin
      const n = 1 + (over ? extra.getOnline() : others).length, showN = n > 1 || (extra.isAdmin && extra.isAdmin());
      if (mo) {
        const alone = n === 1 && today != null && today <= 1 && !showN, part = (cls, name, v) => `<span class="${cls}"><small>${tt(name)}</small><b>${ttn(v, '{n} person', '{n} people')}</b></span>`;
        const html = (showN ? part('now', 'Online now', n) : '') + (today != null && !alone ? part('', 'Visited today', today) : ''); if (html !== countShown) { countShown = html; mo.innerHTML = html; } // (only you, and only you all day: nothing to tell)
        mo.hidden = !html;
      }
    }
    glow();
    if (open) { clearTimeout(liveT); liveT = setTimeout(request, stormy ? 1000 : 3000); } // others move: keep the dots current while the map is up
    const px = w / 2 + (p.x / CELL - cx) * zoom, py = h / 2 + (p.z / CELL - cz) * zoom;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.cos(p.face), Math.sin(p.face)));
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0a0a0a'; ctx.lineWidth = 2.5;
    ctx.fill(); ctx.stroke();
    ctx.restore();
    let stat = travel ? tt('Tap one of your camps to travel there') : ''; // (how much one has seen is told in My info)
    if (picked && !travel) {
      stat = whereIs(picked.kind, Math.hypot(picked.x - p.x, picked.z - p.z), picked.x - p.x, picked.z - p.z) + (picked.known ? '' : ` (${tt('uncharted')})`);
    }
    $('mapStat').textContent = stat; $('mapStat').hidden = !stat;
    { // what you are in the middle of, very small under it: the quest and how far it is (the five nearest)
      const p = getPlayer(), q = (over || travel ? [] : extra.getFolk ? extra.getFolk() : []).map((f) => ({ ...f, d: Math.hypot(f.x - p.x, f.z - p.z) })).sort((a, b) => a.d - b.d).slice(0, 5).map((f) => { const d = f.d; return { id: extra.onGiveUp && f.id, s: f.plain ? f.quest : f.quest + ' · ' + (d < 950 ? Math.max(1, Math.round(d / 50)) * 50 + ' m' : (d / 1000).toFixed(1) + ' km') }; }), k = q.map((f) => (f.id || '') + f.s).join('\n'), box = $('mapQuest');
      if (box && k !== questsShown) { questsShown = k; box.replaceChildren(...q.map((f) => { const li = document.createElement('li'), s = document.createElement('span'); s.textContent = f.s; li.append(s); if (f.id) { const b = document.createElement('button'); b.type = 'button'; b.dataset.quit = f.id; b.textContent = tt('Give up'); li.append(b); } return li; })); box.hidden = !q.length; } }
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
  const center = () => { const p = getPlayer(); cx = p.x / CELL; cz = p.z / CELL; };

  function toggle() {
    open = !open;
    el.hidden = !open;
    if (typeof document !== 'undefined') document.body.classList.toggle('map-open', open); // (the radio's pill goes behind it)
    if (!open && $('quitDlg')) $('quitDlg').hidden = true;
    setKey(false); if (!open) { travel = false; picked = null; showAll = false; }
    if (open) { center(); request(); }
  }
  /** open the map to pick a camp to travel to (zoomed out to show them all) */
  function openTravel() {
    travel = true;
    const camps = extra.getCamps ? extra.getCamps() : [], p = getPlayer();
    let farAway = 0; for (const c of camps) farAway = Math.max(farAway, Math.abs(c.x - p.x), Math.abs(c.z - p.z));
    if (!open) toggle();
    zoom = clamp((Math.min(cv.clientWidth, cv.clientHeight) * 0.42) / Math.max(4, farAway / CELL), Math.min(ZOOM_NEAR, minZoom()), 12);
    request();
  }
  $('closeMap').addEventListener('click', toggle);
  if ($('mapQuest') && $('mapQuest').addEventListener) $('mapQuest').addEventListener('click', (e) => { const b = e.target.closest('[data-quit]'); if (b && extra.onGiveUp) extra.onGiveUp(+b.dataset.quit, b.previousSibling.textContent.split(' · ')[0]); });
  $('zin').addEventListener('click', () => { zoom = Math.min(ZOOM_IN, zoom * 1.5); cheatPress(1); request(); });
  $('zout').addEventListener('click', () => { zoom = zoomTo(zoom / 1.5); cheatPress(-1); request(); });
  $('zme').addEventListener('click', () => { center(); request(); });

  const ptrs = new Map();
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const p = ptrs.get(e.pointerId);
    if (ptrs.size === 1) {
      moved += Math.abs(e.clientX - p[0]) + Math.abs(e.clientY - p[1]);
      cx -= (e.clientX - p[0]) / zoom; cz -= (e.clientY - p[1]) / zoom;
    } else {
      const o = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1];
      const d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
      if (d0 > 0) zoom = zoomTo((zoom * d1) / d0);
    }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    request();
  });
  const up = (e) => {
    const tap = ptrs.size === 1 && moved < 8 && e.type === 'pointerup';
    ptrs.delete(e.pointerId);
    if (!tap) return;
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (travel) {
      if (!extra.onTravel) return;
      // a tap in travel mode: the camp under the finger
      const w = cv.clientWidth, h = cv.clientHeight;
      let best = null, bd = 22 * 22;
      for (const c of (extra.getCamps ? extra.getCamps() : [])) {
        const sx = w / 2 + (c.x / CELL - cx) * zoom, sy = h / 2 + (c.z / CELL - cz) * zoom, d = (sx - mx) ** 2 + (sy - my) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      if (best) { toggle(); extra.onTravel(best); }
      return;
    }
    // a tap on a landmark names it in the line at the top; a second tap lets it go
    let best = null, bd = 20 * 20;
    for (const m of marks) { const d = (m.sx - mx) ** 2 + (m.sy - my) ** 2; if (d < bd) { bd = d; best = m; } }
    picked = best && !(picked && picked.kind === best.kind && picked.key === best.key)
      ? { kind: best.kind, key: best.key, x: best.x, z: best.z, known: best.known } : null;
    request();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { zoom = zoomTo(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); request(); }, { passive: true });
  addEventListener('resize', () => { if (open) request(); });

  /* --------------------------------- the radar ---------------------------------
     The corner of the HUD: the same map, small and round, north up, the player in the middle.
     Ground you have walked shows in its colours, the rest is hatched dark; your camps burn on it, and
     the nearest mine and ruin you have not found yet sit on the rim as a "?", pointing the way. */
  let hatch = null, bigHatch = null;
  /** the map's own hatch, at screen pixels */
  function mapHatch() {
    if (bigHatch) return bigHatch;
    const t = document.createElement('canvas'); t.width = t.height = 14;
    const tc = t.getContext('2d');
    tc.fillStyle = '#171717'; tc.fillRect(0, 0, 14, 14);
    tc.strokeStyle = '#222222'; tc.lineWidth = 3; tc.beginPath(); tc.moveTo(-3, 17); tc.lineTo(17, -3); tc.moveTo(-3, 3); tc.lineTo(3, -3); tc.moveTo(11, 17); tc.lineTo(17, 11); tc.stroke();
    bigHatch = ctx.createPattern(t, 'repeat');
    return bigHatch;
  }
  var questsShown = ''; // (what the list under the map's title holds now)
  let radarK = 1; // zoom: in a hunting ground the radar draws in (about 130 m to the rim) so the game round you spreads out
  function radar(rcv) {
    const want = extra.radarZoom && !over ? extra.radarZoom() : 1;
    radarK += (want - radarK) * 0.35; if (Math.abs(want - radarK) < 0.01) radarK = want;
    const rc = rcv.getContext('2d'), S = rcv.width, R = S / 2, z = S / 40 * radarK; // about 20 cells (320 m) out to the rim
    if (!hatch) {
      const t = document.createElement('canvas'); t.width = t.height = 8;
      const tc = t.getContext('2d');
      tc.fillStyle = '#171717'; tc.fillRect(0, 0, 8, 8);
      tc.strokeStyle = '#262626'; tc.lineWidth = 2; tc.beginPath(); tc.moveTo(-2, 10); tc.lineTo(10, -2); tc.moveTo(-2, 2); tc.lineTo(2, -2); tc.moveTo(6, 10); tc.lineTo(10, 6); tc.stroke();
      hatch = rc.createPattern(t, 'repeat');
    }
    const p = getPlayer(), pi = p.x / CELL, pj = p.z / CELL;
    rc.save();
    rc.clearRect(0, 0, S, S);
    // (its outline is cut out by the page: style.css #radar, radarShape.js)
    rc.fillStyle = hatch; rc.fillRect(0, 0, S, S);
    const n = Math.ceil(R / z) + 1, ci = Math.floor(pi), cj = Math.floor(pj);
    for (let j = cj - n; j <= cj + n; j++) {
      const sy = R + (j - pj) * z;
      for (let i = ci - n; i <= ci + n; i++) {
        const k = i + ',' + j;
        if (!seen(k)) continue;
        rc.fillStyle = cellColor(i, j, k);
        rc.fillRect(R + (i - pi) * z, sy, z + 0.7, z + 0.7);
      }
    }
    const toR = (x, y) => [R + (x / CELL - pi) * z, R + (y / CELL - pj) * z];
    if (over) over.radar(rc, { toR, R, z: z / CELL, charted }); else {
    // hunting grounds within reach: their red edge
    for (const zn of zonesNear(p.x, p.z, R / z * CELL * 1.42)) {
      const [sx, sy] = toR(zn.x, zn.z), rr = zn.r / CELL * z;
      rc.beginPath(); rc.arc(sx, sy, rr, 0, Math.PI * 2);
      rc.fillStyle = 'rgba(216,68,46,.14)'; rc.fill();
      rc.setLineDash([5, 4]); rc.lineWidth = 2.5; rc.strokeStyle = ZONE_INK; rc.stroke(); rc.setLineDash([]);
    }
    { const [ox, oy] = toR(0, 0); for (const q of FIRE_ZONE.ring) { const rr = q / CELL * z; if (Math.abs(Math.hypot(ox - R, oy - R) - rr) > R * 1.42) continue; rc.beginPath(); rc.arc(ox, oy, rr, 0, Math.PI * 2); rc.setLineDash([5, 4]); rc.lineWidth = 2.5; rc.strokeStyle = ZONE_INK; rc.stroke(); rc.setLineDash([]); } } // (the burning ring's two edges)
    // in a hunting ground, the game round you: prey as pale dots, wolves and bears red, a fallen one as a ring
    for (const a of (extra.getGame ? extra.getGame() : [])) {
      if (a.butchered) continue;
      const [sx, sy] = toR(a.x, a.z);
      if (within(sx - R, sy - R, R) < 6) continue;
      rc.beginPath(); rc.arc(sx, sy, 5, 0, Math.PI * 2); rc.fillStyle = '#0a0a0a'; rc.fill();
      rc.beginPath(); rc.arc(sx, sy, a.dead ? 2.6 : 3.2, 0, Math.PI * 2);
      if (a.dead) { rc.lineWidth = 1.6; rc.strokeStyle = GAME_INK; rc.stroke(); }
      else { rc.fillStyle = a.sp.predator ? PREDATOR_INK : GAME_INK; rc.fill(); }
    }
    // the nearest great sandstorm: where it stands, or on the rim the way to it (as far as it is seen)
    { const s = extra.getStorms ? extra.getStorms()[0] : null;
      if (s && s.d < 3300) {
        const [sx, sy] = toRim(...toR(s.x, s.z), R, 17);
        rc.save(); rc.globalAlpha = 0.35 + 0.65 * s.k; stormIcon(rc, sx, sy, 8.5); rc.restore();
      } }
    // whoever comes next in a story you have begun: where they are, or on the rim the way to them
    for (const f of (extra.getFolk ? extra.getFolk() : [])) {
      const [sx, sy] = toRim(...toR(f.x, f.z), R, 14);
      folkPin(rc, sx, sy, 10);
    }
    // the one to go to now: where it is, or on the rim the way to it
    { const q = extra.getHead ? extra.getHead() : null;
      if (q) { const [sx, sy] = toRim(...toR(q.x, q.z), R, 16);
        folkPin(rc, sx, sy, 11); } }
    { const q = extra.getRolled ? extra.getRolled() : null; if (q) { const [sx, sy] = toR(q.x, q.z); if (within(sx - R, sy - R, R) > 9) rolledIcon(rc, sx, sy, 9); } }
    { const q = extra.getWhorled ? extra.getWhorled() : null; if (q) { const [sx, sy] = toR(q.x, q.z); if (within(sx - R, sy - R, R) > 9) whorlIcon(rc, sx, sy, 9); } }
    // your camps
    for (const c of (extra.getCamps ? extra.getCamps() : [])) {
      const [sx, sy] = toR(c.x, c.z);
      if (within(sx - R, sy - R, R) < 8) continue;
      rc.beginPath(); rc.arc(sx, sy, 9, 0, Math.PI * 2); rc.fillStyle = '#0a0a0a'; rc.fill();
      rc.beginPath(); rc.moveTo(sx, sy - 6); rc.quadraticCurveTo(sx + 5, sy, sx, sy + 5); rc.quadraticCurveTo(sx - 5, sy, sx, sy - 6);
      rc.fillStyle = c.lit ? '#f2b53c' : '#7a7a7a'; rc.fill();
    }
    // your homes
    for (const hm of (extra.getHomes ? extra.getHomes() : [])) {
      if (!hm.mine) continue;
      const [sx, sy] = toR(hm.x, hm.z);
      if (within(sx - R, sy - R, R) < 8) continue;
      rc.beginPath(); rc.arc(sx, sy, 9, 0, Math.PI * 2); rc.fillStyle = '#0a0a0a'; rc.fill();
      homeIcon(rc, sx, sy, 5.5, '#f2b53c', hm.kind, false);
    }
    // landmarks: the ones you know as gold dots; the nearest unknown of each kind as a "?" (on the rim if it is farther)
    for (const kind of KINDS) {
      let hinted = false;
      for (const s of sitesWithin(kind, p.x, p.z, HINT_M)) {
        let [sx, sy] = toR(s.x, s.z);
        const isKnown = known(s);
        if (isKnown) {
          if (within(sx - R, sy - R, R) < 8) continue;
          rc.beginPath(); rc.arc(sx, sy, 7, 0, Math.PI * 2); rc.fillStyle = '#0a0a0a'; rc.fill();
          rc.beginPath(); rc.arc(sx, sy, 4, 0, Math.PI * 2); rc.fillStyle = inkOf(kind); rc.fill();
          if (beenThere(s)) paintTick(rc, sx, sy, 6, s.key);
          continue;
        }
        if (hinted) continue;
        hinted = true;
        [sx, sy] = toRim(sx, sy, R, 14);
        rc.beginPath(); rc.arc(sx, sy, 11, 0, Math.PI * 2); rc.fillStyle = '#0a0a0a'; rc.fill();
        rc.setLineDash([3, 3]); rc.lineWidth = 2.5; rc.strokeStyle = '#f2b53c'; rc.stroke(); rc.setLineDash([]);
        rc.font = '400 15px Anton, Impact, sans-serif'; rc.textAlign = 'center'; rc.textBaseline = 'middle';
        rc.fillStyle = '#f2b53c'; rc.fillText('?', sx, sy + 1);
      }
    }
    }
    // the other explorers online: a small dot each, wherever they are on the continent
    for (const o of (over ? over.peers() : extra.getOnline ? extra.getOnline() : [])) {
      const [sx, sy] = toR(o.x, o.z);
      if (within(sx - R, sy - R, R) < 6) continue;
      rc.beginPath(); rc.arc(sx, sy, 5.5, 0, Math.PI * 2); rc.fillStyle = '#0a0a0a'; rc.fill();
      rc.beginPath(); rc.arc(sx, sy, 3.4, 0, Math.PI * 2); rc.fillStyle = ONLINE_INK; rc.fill();
    }
    // you
    rc.translate(R, R);
    rc.rotate(Math.atan2(Math.cos(p.face), Math.sin(p.face)));
    rc.beginPath(); rc.moveTo(15, 0); rc.lineTo(-10, -10); rc.lineTo(-4, 0); rc.lineTo(-10, 10); rc.closePath();
    rc.fillStyle = '#ffffff'; rc.strokeStyle = '#0a0a0a'; rc.lineWidth = 3; rc.lineJoin = 'round';
    rc.fill(); rc.stroke();
    rc.restore();
  }

  /** the map of the other side (o: other/map.js) from now on, or home's again (null) */
  function setOver(o) {
    if (open) toggle();
    $('mapKey').hidden = !!o && !o.means.length; over = o; cellList = []; cellsSeen = 0; bbox = null; blocks.clear(); farDone = new Set(); farList = []; farUpTo = 0; picked = null; marks.length = 0; zoom = o && o.zoom ? o.zoom() : 6;
  }
  /** open zoomed all the way out: the little you have seen, in all that you haven't (the first-visit walk's last beat) */
  function wide() { if (!open) toggle(); travel = false; zoom = 3; center(); request(); }
  /** opens close in on where you are, then draws back as far as the map goes, every landmark pinned on the way:
   *  how small what you've walked is, and how much land lies out there */
  function sweep(ms = 4500) {
    if (!open) toggle();
    travel = false; showAll = true; center();
    const z0 = 12, z1 = 1.5, t0 = performance.now();
    const tick = () => {
      if (!open) return;
      const k = Math.min(1, (performance.now() - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      zoom = z0 * Math.pow(z1 / z0, e);
      request();
      if (k < 1) requestAnimationFrame(tick);
    };
    tick();
  }
  return { toggle, setOver, openTravel, wide, sweep, request, radar, get open() { return open; } };
}
