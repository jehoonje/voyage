// The rolled land's map (말린 길의 지도). The explorer's own map (../map.js) with this land on it: all of it lit from the start, cut
// open half way round from whoever looks, so that they stand in the middle of the loop and the way out lies the shorter way from them.
// Everything on it stands still.
import { CELL } from '../progress.js';
import { C, WALK0, WALK1, near, lakeAt, offRoad, avenueAt, cover, drawn, roadZ } from './land.js';
import { hash2 } from '../noise.js';

/** how far the way out is from (x, z), the short way round (m), as it is said */
export const away = (x, z = roadZ(0)) => { const d = Math.hypot(near(x), z - roadZ(0)); return d < 100 ? Math.max(5, Math.round(d / 5) * 5) : Math.round(d / 10) * 10; };

const RUST = [176, 74, 36], WINE = [126, 44, 32], GOLD = [206, 138, 58], STRAW = [198, 158, 98], PATH = [226, 198, 146], RIDGE = [212, 170, 116], WATER = [66, 142, 168], DEEP = [30, 88, 122], EXIT = '#fff1c4', INK = '#5a3a08';
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), N = C / CELL, O = {};
/** the colour of the land at (u, z): [r, g, b] */
export function mapColour(u, z) {
  const h = drawn(u, z), l = lakeAt(u, z); if (l > -0.02 && h < 0.4) return mix(WATER, DEEP, Math.min(1, Math.max(0, l * 2)));
  const c = cover(u, z, h, O), q = hash2(Math.floor(u / CELL) % N, Math.floor(z / CELL) + 5000); let t = mix(mix(RUST, WINE, Math.min(1, q * 1.3)), GOLD, q > 0.8 ? 0.55 : 0);
  t = mix(t, RIDGE, Math.min(1, c.pale)); t = mix(t, STRAW, avenueAt(u, z) * 0.55); if (offRoad(u, z) < CELL * 0.55) t = PATH;
  const s = Math.max(-0.35, Math.min(0.35, (drawn(u + 10, z + 10) - h) / 14)); return t.map((v) => Math.max(0, Math.min(255, v * (1 + s))));
}

export function createRollMap({ P, tt }) {
  const colours = new Map(), Z = [Math.floor(WALK0 / CELL), Math.ceil(WALK1 / CELL)]; let next = 0;
  const at = (i, j) => { const k = ((i % N) + N) % N, key = k * 4096 + j; let c = colours.get(key); if (!c) colours.set(key, (c = `rgb(${mapColour((k + 0.5) * CELL, (j + 0.5) * CELL).map((v) => v | 0)})`)); return c; };
  /** the way out: a doorway of light (r: half its height) */
  function door(g, x, y, r) {
    g.save(); g.lineJoin = 'round'; g.beginPath(); g.arc(x, y, r * 1.5, 0, 6.3); g.fillStyle = INK; g.fill(); g.lineWidth = r * 0.26; g.strokeStyle = EXIT; g.stroke();
    g.beginPath(); g.moveTo(x - r * 0.62, y + r * 0.9); g.lineTo(x - r * 0.62, y - r * 0.2); g.arc(x, y - r * 0.2, r * 0.62, Math.PI, 0); g.lineTo(x + r * 0.62, y + r * 0.9); g.closePath(); g.fillStyle = EXIT; g.fill(); g.restore();
  }
  const out = () => [P.x - near(P.x), roadZ(0)]; // (the nearer of the two sides of it one can come to)
  /** the road from x0 to x1, by a map's own measure; from: straight to it first from this far along */
  function road(g, to, x0, x1, w, ink, from) { g.beginPath(); if (from !== undefined) g.moveTo(...to(x0, from)); const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 16)); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, [a, b] = to(x, roadZ(x)); g[i || from !== undefined ? 'lineTo' : 'moveTo'](a, b); } g.lineWidth = w; g.strokeStyle = ink; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
  const dot = (c, name, extra = '') => `<span><i style="background:${c};${extra}"></i>${tt(name)}</span>`, rgb = (c) => `rgb(${c})`;
  return {
    whole: true, zoom: () => Math.max(2.4, Math.min(6, ((typeof innerWidth === 'number' ? innerWidth : 390) - 26) / N)),
    /** is there anything to be drawn of a cell: once round, and as far along as one can go */
    lit: (i, j) => j >= Z[0] && j < Z[1] && Math.abs((i + 0.5) * CELL - P.x) <= C / 2,
    colour: at,
    /** some more of its colours worked out before it is asked for */
    warm(n) { const all = N * (Z[1] - Z[0]); for (; n > 0 && next < all; n--, next++) at(next % N, Z[0] + Math.floor(next / N)); },
    get legend() { return dot(EXIT, 'Exit', `box-sizing:border-box;border:2px solid ${INK}`) + dot(rgb(PATH), 'The road round') + dot(rgb(RUST), 'Autumn wood') + dot(rgb(WATER), 'Lake') + dot(rgb(RIDGE), 'Ridge'); },
    stat: () => tt('Exit {m} m', { m: away(P.x, P.z) }) + ' · ' + tt('{km} km once round', { km: (C / 1000).toFixed(1) }),
    peers: () => [], key: (k) => k,
    marks(g, { w, h, toScreen, pinLabel, edgeArrow }) {
      const [x, z] = out(); road(g, toScreen, P.x - C / 2, P.x + C / 2, 2.5, 'rgba(255,246,222,.75)'); road(g, toScreen, P.x, x, 7, 'rgba(60,32,6,.85)', P.z); road(g, toScreen, P.x, x, 3.6, '#ffd25e', P.z);
      // where the map is cut open: the one side is the other
      g.save(); g.setLineDash([5, 5]); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.7)'; for (const s of [-1, 1]) { const [a, b] = toScreen(P.x + (s * C) / 2, WALK0), c = toScreen(P.x, WALK1)[1]; g.beginPath(); g.moveTo(a, b); g.lineTo(a, c); g.stroke(); } g.restore();
      { const [a, b] = toScreen(P.x, WALK1); pinLabel(tt('The two sides meet: it goes right round'), a, b + 14, '#ffffff', true); }
      const [a, b] = toScreen(x, z), t = tt('Exit {m} m', { m: away(P.x, P.z) }); if (a < -10 || b < -10 || a > w + 10 || b > h + 10) edgeArrow(a, b, w, h, EXIT, t, true); else { door(g, a, b, 9); pinLabel(t, Math.max(44, Math.min(w - 44, a)), b + 24, EXIT, true); }
    },
    radar(g, { toR, R, z }) {
      const [x, q] = out(), far = (R / z) * 1.1; road(g, toR, P.x - far, P.x + far, 9, 'rgba(255,246,222,.55)'); const e = Math.max(-far, Math.min(far, x - P.x)); road(g, toR, P.x, P.x + e, 12, 'rgba(60,32,6,.85)', P.z); road(g, toR, P.x, P.x + e, 7, '#ffd25e', P.z);
      let [a, b] = toR(x, q); const d = Math.hypot(a - R, b - R), rim = R - 24; if (d > rim) { const [c, f] = toR(P.x + e, roadZ(P.x + e)), l = Math.hypot(c - R, f - R) || 1; a = R + ((c - R) / l) * rim; b = R + ((f - R) / l) * rim; } door(g, a, b, 13);
    },
  };
}
