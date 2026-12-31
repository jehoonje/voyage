// The whorled meadow's map (휘감긴 초원의 지도): the explorer's own map (../map.js) with this land on it, all of it lit from the start and cut open half way
// round from whoever looks, as the rolled autumn's is (../roll/map.js). On it stands the tree, and nothing leads to it: it is the way out.
import { CELL } from '../progress.js';
import { C, WALK0, WALK1, TREE, near, drawn, goldAt, crestAt, dayAt, fromTree, BOWL } from './land.js';
import { hash2 } from '../noise.js';

/** how far the tree is from (x, z), the short way round (m), as it is said */
export const away = (x, z) => { const d = fromTree(x, z); return d < 100 ? Math.max(5, Math.round(d / 5) * 5) : Math.round(d / 10) * 10; };

const DEEP = [38, 84, 78], GREEN = [92, 146, 74], STRAW = [186, 198, 108], LAWN = [128, 178, 88], INK = '#234a2c', EXIT = '#f4ffd2';
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), N = C / CELL;
/** the colour of the land at (u, z): [r, g, b] */
export function mapColour(u, z) {
  const q = hash2(Math.floor(u / CELL) % N, Math.floor(z / CELL) + 7000); let t = mix(mix(DEEP, GREEN, 0.45 + 0.45 * q), STRAW, Math.min(1, goldAt(u, z) * 0.45 + crestAt(u, z) * 0.6)); if (fromTree(u, z) < BOWL) t = LAWN;
  t = mix(DEEP, t, 0.45 + 0.55 * dayAt(z)); const s = Math.max(-0.3, Math.min(0.3, (drawn(u + 8, z + 8) - drawn(u, z)) / 12)); return t.map((v) => Math.max(0, Math.min(255, v * (1 + s))));
}

export function createWhorlMap({ P, tt }) {
  const colours = new Map(), Z = [Math.floor(WALK0 / CELL), Math.ceil(WALK1 / CELL)]; let next = 0;
  const at = (i, j) => { const k = ((i % N) + N) % N, key = k * 4096 + j; let c = colours.get(key); if (!c) colours.set(key, (c = `rgb(${mapColour((k + 0.5) * CELL, (j + 0.5) * CELL).map((v) => v | 0)})`)); return c; };
  /** the tree (r: half its height) */
  function tree(g, x, y, r) {
    g.save(); g.beginPath(); g.arc(x, y, r * 1.5, 0, 6.3); g.fillStyle = INK; g.fill(); g.lineWidth = r * 0.26; g.strokeStyle = EXIT; g.stroke();
    g.fillStyle = EXIT; g.fillRect(x - r * 0.12, y, r * 0.24, r * 0.95); g.beginPath(); g.arc(x, y - r * 0.25, r * 0.62, 0, 6.3); g.fill(); g.restore();
  }
  const out = () => [P.x + near(TREE.u - P.x), TREE.z];
  const dot = (c, name, extra = '') => `<span><i style="background:${c};${extra}"></i>${tt(name)}</span>`, rgb = (c) => `rgb(${c})`;
  return {
    whole: true, zoom: () => Math.max(2.4, Math.min(6, ((typeof innerWidth === 'number' ? innerWidth : 390) - 26) / N)),
    /** is there anything to be drawn of a cell: once round, and as far along as one can go */
    lit: (i, j) => j >= Z[0] && j < Z[1] && Math.abs((i + 0.5) * CELL - P.x) <= C / 2,
    colour: at,
    /** some more of its colours worked out before it is asked for */
    warm(n) { const all = N * (Z[1] - Z[0]); for (; n > 0 && next < all; n--, next++) at(next % N, Z[0] + Math.floor(next / N)); },
    get legend() { return dot(EXIT, 'The tree that takes you back', `box-sizing:border-box;border:2px solid ${INK}`) + dot(rgb(GREEN), 'Long grass') + dot(rgb(STRAW), 'Winding ridge'); },
    stat: () => tt('Tree {m} m', { m: away(P.x, P.z) }) + ' · ' + tt('{km} km once round', { km: (C / 1000).toFixed(1) }),
    peers: () => [], key: (k) => k,
    marks(g, { w, h, toScreen, pinLabel, edgeArrow }) {
      // where the map is cut open: the one side is the other
      g.save(); g.setLineDash([5, 5]); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.7)'; for (const s of [-1, 1]) { const [a, b] = toScreen(P.x + (s * C) / 2, WALK0), c = toScreen(P.x, WALK1)[1]; g.beginPath(); g.moveTo(a, b); g.lineTo(a, c); g.stroke(); } g.restore();
      { const [a, b] = toScreen(P.x, WALK1); pinLabel(tt('The two sides meet: it goes right round'), a, b + 14, '#ffffff', true); }
      const [x, z] = out(), [a, b] = toScreen(x, z), t = tt('Tree {m} m', { m: away(P.x, P.z) }); if (a < -10 || b < -10 || a > w + 10 || b > h + 10) edgeArrow(a, b, w, h, EXIT, t, true); else { tree(g, a, b, 9); pinLabel(t, Math.max(44, Math.min(w - 44, a)), b + 24, EXIT, true); }
    },
    radar(g, { toR, R }) { const [x, q] = out(); let [a, b] = toR(x, q); const d = Math.hypot(a - R, b - R), rim = R - 24; if (d > rim) { a = R + ((a - R) / d) * rim; b = R + ((b - R) / d) * rim; } tree(g, a, b, 13); },
  };
}
