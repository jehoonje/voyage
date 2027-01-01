// The other side's map (다른 세계의 지도). It is the explorer's own map (../map.js), the same hatch, the same cells lit as one
// walks them, only of this land: what this gives it is the colour of a cell, the marks on it (the silver lens, the
// rocks and the whirls one has been to) and the words. All of it is turned inside out on the screen with the rest of
// the interface (style.css body.other), so the colours are handed over already turned, to come out as they are here.
import { GROTTO_MID, VALE, valePoint, riverMid, valeNear } from './vale.js';
import { land, CAVE_MID, canyonsNear, gorgeAt, gorgePoint, massifsNear, whirlsNear, piecesOf, SILVER, REACH } from './land.js';
import { grovesNear, bedsNear } from './growth.js';
import { islesNear } from './drift.js';
import { fieldsNear, choirsNear } from './wild.js';
import { CELL, OVER_CELLS } from '../progress.js';
import { NOVA } from '../racer/spot.js';

export const SAND = [92, 82, 176], ROCK = [40, 32, 74], MINT = [104, 232, 204], DEEP = [10, 88, 100], VIOLET = [158, 128, 240];
const S = {}, S2 = {};
/** the colour of the land at (x, z), as it is: [r, g, b]; e: how far to look for the slope (m) */
export function mapColour(x, z, e = 12) {
  land(x, z, S); const h = S.h, rock = S.rock;
  if (h < 0 && valeNear(x, z)) return VIOLET; // (the violet vale's river)
  if (h < 0) { const k = Math.min(1, -h / 24) ** 0.7; return MINT.map((v, i) => v + (DEEP[i] - v) * k); }
  land(x + e, z + e, S2); const s = Math.max(-0.5, Math.min(0.5, (S2.h - h) / e)), k = 1 + s * 0.7 + Math.min(0.12, h / 1200), r = Math.min(1, rock * 1.4);
  return SAND.map((v, i) => Math.max(0, Math.min(255, (v + (ROCK[i] - v) * r) * k)));
}
/** a colour as it has to be drawn to come out as itself */
const turned = (r, g, b, a = 1) => `rgba(${255 - r | 0},${255 - g | 0},${255 - b | 0},${a})`;
const PALE = turned(236, 230, 255), DARK = turned(24, 18, 52), SILVERY = turned(214, 216, 236), ROSE = turned(255, 157, 180), STONE = turned(150, 134, 214), CURL = turned(206, 176, 255), GOLD = turned(255, 214, 120), GLOW = turned(126, 240, 214), GEM = turned(190, 150, 255);

export function createOtherMap({ P, tt, peers = () => [], whales = () => [] }) {
  const colours = new Map(), ms = [], ws = [], cs = [], gs = [], bs = [], is = [], fs = [], ch = [];
  const spiral = (g, x, y, r, w) => { g.strokeStyle = CURL; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let a = 0; a < 11; a += 0.4) { const q = (a / 11) * r; g[a ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); };
  function lens(g, x, y, r) {
    const d = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); d.addColorStop(0, turned(255, 255, 255)); d.addColorStop(0.55, SILVERY); d.addColorStop(1, turned(120, 118, 176));
    g.beginPath(); g.arc(x, y, r + 2, 0, 6.3); g.fillStyle = DARK; g.fill(); g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = d; g.fill();
  }
  /** a rock's mark: a crown of spires, a range, or an arch */
  function stone(g, kind, x, y, r) {
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = DARK; g.fillStyle = STONE; g.lineWidth = Math.max(1.4, r * 0.2); g.beginPath();
    if (kind === 'arch') { g.arc(x, y + r * 0.45, r * 0.85, Math.PI, 0); g.lineTo(x + r * 0.45, y + r * 0.45); g.arc(x, y + r * 0.45, r * 0.45, 0, Math.PI, true); g.closePath(); }
    else if (kind === 'canyon') { for (const s of [-1, 1]) { g.moveTo(x + s * r * 0.22, y - r * 0.7); g.lineTo(x + s * r, y - r * 0.7); g.lineTo(x + s * r, y + r * 0.7); g.lineTo(x + s * r * 0.35, y + r * 0.7); g.lineTo(x + s * r * 0.35, y + r * 0.1); g.lineTo(x + s * r * 0.12, y + r * 0.1); g.closePath(); } }
    else if (kind === 'mount') { g.moveTo(x - r, y + r * 0.6); g.lineTo(x - r * 0.25, y - r * 0.7); g.lineTo(x + r * 0.15, y - r * 0.1); g.lineTo(x + r * 0.45, y - r * 0.5); g.lineTo(x + r, y + r * 0.6); g.closePath(); }
    else { g.moveTo(x - r * 0.8, y + r * 0.6); g.lineTo(x - r * 0.5, y - r * 0.2); g.lineTo(x - r * 0.25, y + r * 0.2); g.lineTo(x, y - r); g.lineTo(x + r * 0.25, y + r * 0.2); g.lineTo(x + r * 0.5, y - r * 0.4); g.lineTo(x + r * 0.8, y + r * 0.6); g.closePath(); }
    g.stroke(); g.fill();
  }
  /** what grows: two mushrooms, a great one and one beside it; or a cluster of crystal */
  function grown(g, kind, x, y, r) {
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = DARK; g.lineWidth = Math.max(1.4, r * 0.2); g.fillStyle = kind === 'grove' ? GLOW : GEM; g.beginPath();
    if (kind === 'grove') for (const [ox, oy, k] of [[-0.2, 0.05, 1], [0.62, 0.42, 0.58]]) { const X = x + ox * r, Y = y + oy * r, q = r * k; g.moveTo(X - q * 0.85, Y); g.quadraticCurveTo(X - q * 0.7, Y - q * 0.95, X, Y - q * 0.95); g.quadraticCurveTo(X + q * 0.7, Y - q * 0.95, X + q * 0.85, Y); g.lineTo(X + q * 0.17, Y); g.lineTo(X + q * 0.24, y + r * 0.85); g.lineTo(X - q * 0.24, y + r * 0.85); g.lineTo(X - q * 0.17, Y); g.closePath(); }
    else for (const [ox, h, w, s] of [[-0.42, 0.95, 0.24, -0.34], [0.44, 0.8, 0.22, 0.34], [0, 1.7, 0.3, 0]]) { const X = x + ox * r, b = y + r * 0.8, t = b - h * r, q = w * r; g.moveTo(X - q, b); g.lineTo(X + s * r * 0.6 - q, t + q * 1.4); g.lineTo(X + s * r, t); g.lineTo(X + s * r * 0.6 + q, t + q * 1.4); g.lineTo(X + q, b); g.closePath(); }
    g.stroke(); g.fill();
  }
  /** an isle: a flat top, a ragged foot; and a whale as it swims (yaw) */
  function isle(g, x, y, r) { g.lineJoin = 'round'; g.strokeStyle = DARK; g.fillStyle = STONE; g.lineWidth = Math.max(1.4, r * 0.2); g.beginPath(); for (const [i, [a, b]] of [[-1, -0.25], [1, -0.25], [0.7, 0.2], [0.38, 0.25], [0.12, 1], [-0.2, 0.4], [-0.45, 0.62], [-0.7, 0.15]].entries()) g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r); g.closePath(); g.stroke(); g.fill(); g.fillStyle = GLOW; g.fillRect(x - r * 0.95, y - r * 0.5, r * 1.9, r * 0.28); }
  function whale(g, x, y, r, yaw) { g.save(); g.translate(x, y); g.rotate(-yaw); g.lineJoin = 'round'; g.strokeStyle = DARK; g.fillStyle = CURL; g.lineWidth = 2; g.beginPath(); g.moveTo(0, r); g.quadraticCurveTo(r * 0.5, r * 0.5, r * 0.14, -r * 0.6); g.lineTo(r * 0.5, -r); g.lineTo(0, -r * 0.8); g.lineTo(-r * 0.5, -r); g.lineTo(-r * 0.14, -r * 0.6); g.quadraticCurveTo(-r * 0.5, r * 0.5, 0, r); g.stroke(); g.fill(); g.restore(); }
  /** a ring of five stones; a flower */
  function low(g, kind, x, y, r) { g.strokeStyle = DARK; g.lineWidth = Math.max(1.2, r * 0.18); for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57, X = x + Math.cos(a) * r * 0.72, Y = y + Math.sin(a) * r * 0.72; g.beginPath(); if (kind === 'choir') g.rect(X - r * 0.16, Y - r * 0.32, r * 0.32, r * 0.64); else g.arc(X - Math.cos(a) * r * 0.2, Y - Math.sin(a) * r * 0.2, r * 0.36, 0, 6.3); g.fillStyle = kind === 'choir' ? STONE : ROSE; g.stroke(); g.fill(); } if (kind !== 'choir') { g.beginPath(); g.arc(x, y, r * 0.24, 0, 6.3); g.fillStyle = GOLD; g.fill(); } }
  /** ECHO RACER: a chequered flag */
  function flag(g, x, y, r) { const q = r * 0.34; g.lineJoin = 'round'; g.strokeStyle = DARK; g.lineWidth = r * 0.5; g.strokeRect(x - q * 1.5, y - r, q * 4, q * 3); g.fillStyle = PALE; g.fillRect(x - q * 1.5, y - r, q * 4, q * 3); g.fillStyle = DARK; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) & 1) g.fillRect(x - q * 1.5 + i * q, y - r + j * q, q, q); g.fillStyle = GOLD; g.fillRect(x - q * 1.5 - r * 0.16, y - r * 1.1, r * 0.2, r * 2.1); }
  const met = (q, charted) => charted(q.x, q.z) || [0, 1, 2, 3].some((a) => charted(q.x + Math.cos(a * 1.571) * q.r * 0.7, q.z + Math.sin(a * 1.571) * q.r * 0.7));
  /** the hollow hill under the sea: a dark mouth in a mound, once one has been there; till then a mark that asks */
  /** has any of a canyon been seen: along its gorge */
  const seen = (c, charted) => { for (let q = -4; q <= 4; q++) { const u = (q / 4) * c.r * 0.92, p = gorgePoint(c, u, gorgeAt(c, u)); if (charted(p.x, p.z)) return true; } return charted(c.x, c.z); };
  /** the violet vale: seen, once one has stood anywhere along its river; its mark at its middle, its cave's by itself */
  const VALE_MID = valePoint(VALE.len * 0.56, riverMid(VALE.len * 0.56)), valeSeen = (charted) => { for (let u = 60; u < VALE.len; u += 130) { const p = valePoint(u, riverMid(u)); if (charted(p.x, p.z)) return true; } return false; };
  function hollow(g, x, y, r, known) {
    g.lineJoin = 'round';
    if (!known) { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = DARK; g.fill(); g.setLineDash([3, 3]); g.lineWidth = 2.2; g.strokeStyle = GOLD; g.stroke(); g.setLineDash([]); g.font = `400 ${Math.round(r * 1.4)}px Anton, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = GOLD; g.fillText('?', x, y + 1); return; }
    g.beginPath(); g.arc(x, y + r * 0.5, r, Math.PI, 0); g.closePath(); g.fillStyle = STONE; g.strokeStyle = DARK; g.lineWidth = 2; g.stroke(); g.fill(); g.beginPath(); g.arc(x, y + r * 0.5, r * 0.45, Math.PI, 0); g.closePath(); g.fillStyle = DARK; g.fill();
  }
  const HINT = 2800, HINT_V = 4200, HINT_C = 3400, HINT_G = 1500; // m: within this it is asked about, as home's mines and ruins are
  const NAME = { spires: 'Rock spires', arch: 'Rock arch', mount: 'Rock mountain' };
  const away = (d) => (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km');
  const dot = (c, name, extra = '') => `<span><i style="background:${c};${extra}"></i>${tt(name)}</span>`, rgb = (c) => turned(...c);
  return {
    /** the key a cell of this map has among the explorer's */
    key: (k) => { const c = k.indexOf(','); return +k.slice(0, c) + OVER_CELLS + k.slice(c); },
    colour(i, j) {
      const k = i * 65536 + j; let c = colours.get(k); if (c) return c;
      c = turned(...mapColour((i + 0.5) * CELL, (j + 0.5) * CELL)); if (colours.size > 60000) colours.clear(); colours.set(k, c); return c;
    },
    get legend() { return dot(rgb(SAND), 'Navy sand') + dot(rgb(ROCK), 'Dark rock') + dot(rgb(MINT), 'Mint shallows') + dot(rgb(DEEP), 'Teal deep') + dot(SILVERY, 'Sky lens', 'border-radius:50%') + dot('none', 'Whirl', `box-sizing:border-box;border:2px solid ${CURL};border-radius:50%`) + dot('#7fe6d4', 'Explorers online', 'border-radius:50%'); },
    stat: (km2) => tt('{km} km² explored here', { km: km2.toFixed(2) }) + ' · ' + tt('{d} to the sky lens', { d: away(Math.hypot(P.x - SILVER.x, P.z - SILVER.z)) }),
    peers,
    /** on the open map: g, and its measures (map.js draw) */
    marks(g, { w, h, zoom, toScreen, charted, pinLabel, edgeArrow, cell }) {
      const [ox, oy] = toScreen(0, 0), cx = ((w / 2 - ox) / zoom) * cell, cz = ((h / 2 - oy) / zoom) * cell, near = Math.min(REACH, ((Math.hypot(w, h) / 2) / zoom) * cell + 400);
      if (zoom > 1.2) for (const q of whirlsNear(cx, cz, near, ws)) if (!q.great && charted(q.x, q.z)) { const [x, y] = toScreen(q.x, q.z); spiral(g, x, y, Math.max(5, (q.r / cell) * zoom), 1.6); }
      if (zoom > 0.25) for (const m of massifsNear(cx, cz, near, ms)) {
        if (!charted(m.x, m.z) && !piecesOf(m).some((q) => charted(q.x, q.z))) continue;
        const [x, y] = toScreen(m.x, m.z), r = Math.max(6, Math.min(10, zoom * 1.6)); stone(g, m.kind, x, y, r); if (zoom >= 4) pinLabel(tt(NAME[m.kind]), x, y + r + 11, STONE);
      }
      g.beginPath(); g.arc(ox, oy, (REACH / cell) * zoom, 0, 6.3); g.strokeStyle = ROSE; g.lineWidth = 1.5; g.setLineDash([2, 6]); g.stroke(); g.setLineDash([]); // (as far as one can go)
      { const known = charted(CAVE_MID.x, CAVE_MID.z), [x, y] = toScreen(CAVE_MID.x, CAVE_MID.z); if (known || Math.hypot(P.x - CAVE_MID.x, P.z - CAVE_MID.z) < HINT) { hollow(g, x, y, known ? 9 : 7.5, known); if (known && zoom >= 2) pinLabel(tt('Hollow hill'), x, y + 17, STONE); } }
      { const known = charted(GROTTO_MID.x, GROTTO_MID.z), [x, y] = toScreen(GROTTO_MID.x, GROTTO_MID.z); if (known || Math.hypot(P.x - GROTTO_MID.x, P.z - GROTTO_MID.z) < HINT_V) { hollow(g, x, y, known ? 9 : 7.5, known); if (known) grown(g, 'crystal', x + 9, y + 3, 5); if (known && zoom >= 2) pinLabel(tt('Crystal cave'), x, y + 17, GEM); }
        if (valeSeen(charted)) { const [a, b] = toScreen(VALE_MID.x, VALE_MID.z); stone(g, 'canyon', a, b, 10); if (zoom >= 0.8) pinLabel(tt('The Violet Vale'), a, b + 21, GEM); } }
      if (zoom > 0.25) for (const c of canyonsNear(cx, cz, near, cs)) { const known = seen(c, charted), [x, y] = toScreen(c.x, c.z); if (known) { stone(g, 'canyon', x, y, 9); if (zoom >= 1.2) pinLabel(tt('Rock canyon'), x, y + 20, STONE); } else if (Math.hypot(P.x - c.x, P.z - c.z) < HINT_C) hollow(g, x, y, 7.5, false); }
      if (zoom > 1.2) for (const b of bedsNear(cx, cz, near, bs)) if (b.big && met(b, charted)) { const [x, y] = toScreen(b.x, b.z); grown(g, 'crystal', x, y, 6.5); if (zoom >= 4) pinLabel(tt('Crystal field'), x, y + 17, GEM); }
      if (zoom > 0.25) for (const q of grovesNear(cx, cz, near, gs)) { const known = met(q, charted), [x, y] = toScreen(q.x, q.z); if (known) { grown(g, 'grove', x, y, 8.5); if (zoom >= 1.6) pinLabel(tt('Mushroom grove'), x, y + 19, GLOW); } else if (Math.hypot(P.x - q.x, P.z - q.z) < HINT_G) hollow(g, x, y, 7.5, false); }
      if (zoom > 0.25) for (const q of islesNear(cx, cz, near, is)) if (met(q, charted) || Math.hypot(P.x - q.x, P.z - q.z) < HINT_G) { const [x, y] = toScreen(q.x, q.z); isle(g, x, y, 8); if (zoom >= 1.6) pinLabel(tt('Hanging isle'), x, y + 18, STONE); }
      if (zoom > 1.2) for (const q of fieldsNear(cx, cz, near, fs)) if (met(q, charted)) { const [x, y] = toScreen(q.x, q.z); low(g, 'bloom', x, y, 7); if (zoom >= 4) pinLabel(tt('Sleeping flowers'), x, y + 17, ROSE); }
      if (zoom > 0.25) for (const q of choirsNear(cx, cz, near, ch)) { const known = met(q, charted), [x, y] = toScreen(q.x, q.z); if (known) { low(g, 'choir', x, y, 9); if (zoom >= 1.6) pinLabel(tt('Singing stones'), x, y + 19, STONE); } else if (Math.hypot(P.x - q.x, P.z - q.z) < 1000) hollow(g, x, y, 7.5, false); }
      for (const q of whales()) { const [x, y] = toScreen(q.solid.x, q.solid.z); whale(g, x, y, 9, q.solid.yaw - Math.PI / 2); if (zoom >= 1.6) pinLabel(tt('Sky whale'), x, y + 19, CURL); } // (seen in the sky; the last but one, so that a name on the land does not come and go as one drifts by)
      { const [x, y] = toScreen(NOVA.x, NOVA.z); flag(g, x, y, 9); if (zoom >= 1.6) pinLabel('ECHO RACER', x, y + 20, GOLD); }
      // the lens, always: the way home
      if (ox < -10 || oy < -10 || ox > w + 10 || oy > h + 10) edgeArrow(ox, oy, w, h, SILVERY, tt('Sky lens') + ' ' + away(Math.hypot(P.x, P.z)), true);
      else { lens(g, ox, oy, Math.max(8, (SILVER.r / cell) * zoom * 0.7)); pinLabel(tt('Sky lens'), ox, oy + Math.max(8, (SILVER.r / cell) * zoom * 0.7) + 13, SILVERY, true); }
    },
    /** in the corner: toR a place on it, R its radius, z pixels to a metre */
    radar(g, { toR, R, z, charted }) {
      for (const q of whirlsNear(P.x, P.z, R / z, ws)) if (!q.great && charted(q.x, q.z)) { const [x, y] = toR(q.x, q.z); spiral(g, x, y, Math.max(7, q.r * z), 2.2); }
      for (const m of massifsNear(P.x, P.z, R / z, ms)) for (const q of piecesOf(m)) if (charted(q.x, q.z)) { const [x, y] = toR(q.x, q.z); if (Math.hypot(x - R, y - R) < R - 6) stone(g, q.kind === 'arch' ? 'arch' : 'spires', x, y, Math.max(6, Math.min(12, q.h * z * 0.18))); }
      { let [x, y] = toR(CAVE_MID.x, CAVE_MID.z); const d = Math.hypot(x - R, y - R), known = charted(CAVE_MID.x, CAVE_MID.z); if (known ? d < R - 8 : d / z < HINT) { if (d > R - 14) { x = R + ((x - R) / d) * (R - 14); y = R + ((y - R) / d) * (R - 14); } hollow(g, x, y, known ? 9 : 10, known); } }
      { let [x, y] = toR(GROTTO_MID.x, GROTTO_MID.z); const d = Math.hypot(x - R, y - R), known = charted(GROTTO_MID.x, GROTTO_MID.z); if (known ? d < R - 8 : d / z < HINT_V) { if (d > R - 14) { x = R + ((x - R) / d) * (R - 14); y = R + ((y - R) / d) * (R - 14); } hollow(g, x, y, known ? 9 : 10, known); if (known) grown(g, 'crystal', x + 9, y + 3, 6); } }
      for (const c of canyonsNear(P.x, P.z, HINT_C, cs)) { let [x, y] = toR(c.x, c.z); const d = Math.hypot(x - R, y - R), known = seen(c, charted); if (d / z > HINT_C || (known && d > R - 8)) continue; if (d > R - 14) { x = R + ((x - R) / d) * (R - 14); y = R + ((y - R) / d) * (R - 14); } if (known) stone(g, 'canyon', x, y, 10); else hollow(g, x, y, 10, false); }
      for (const b of bedsNear(P.x, P.z, R / z, bs)) if (b.big && met(b, charted)) { const [x, y] = toR(b.x, b.z); if (Math.hypot(x - R, y - R) < R - 8) grown(g, 'crystal', x, y, 8); }
      for (const q of grovesNear(P.x, P.z, HINT_G, gs)) { let [x, y] = toR(q.x, q.z); const d = Math.hypot(x - R, y - R), known = met(q, charted); if (d / z > HINT_G || (known && d > R - 8)) continue; if (d > R - 14) { x = R + ((x - R) / d) * (R - 14); y = R + ((y - R) / d) * (R - 14); } if (known) grown(g, 'grove', x, y, 10); else hollow(g, x, y, 10, false); }
      for (const q of islesNear(P.x, P.z, R / z, is)) { const [x, y] = toR(q.x, q.z); if (Math.hypot(x - R, y - R) < R - 8) isle(g, x, y, 9); }
      for (const q of fieldsNear(P.x, P.z, R / z, fs)) if (met(q, charted)) { const [x, y] = toR(q.x, q.z); if (Math.hypot(x - R, y - R) < R - 8) low(g, 'bloom', x, y, 8); }
      for (const q of choirsNear(P.x, P.z, R / z, ch)) { const [x, y] = toR(q.x, q.z); if (Math.hypot(x - R, y - R) < R - 9) { if (met(q, charted)) low(g, 'choir', x, y, 10); else hollow(g, x, y, 10, false); } }
      for (const q of whales()) { const [x, y] = toR(q.solid.x, q.solid.z); if (Math.hypot(x - R, y - R) < R - 8) whale(g, x, y, 11, q.solid.yaw - Math.PI / 2); }
      { const [x, y] = toR(NOVA.x, NOVA.z); if (Math.hypot(x - R, y - R) < R - 10) flag(g, x, y, 11); }
      let [x, y] = toR(SILVER.x, SILVER.z); const d = Math.hypot(x - R, y - R), far = d > R - 15; if (far) { x = R + ((x - R) / d) * (R - 15); y = R + ((y - R) / d) * (R - 15); }
      lens(g, x, y, far ? 9 : 12);
    },
  };
}
