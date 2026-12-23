// The graphics setting (Settings → Graphics): Low · Auto · High. Read once when the game loads (it sets how far the
// world streams round you and how sharp the shadows are), so changing it restarts the game. Auto is how it has
// always been: a phone a little lighter than a computer.
const KEY = 'echo-quality';
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
let pick = 'auto';
try { const v = typeof localStorage !== 'undefined' && localStorage.getItem(KEY); if (v === 'low' || v === 'high') pick = v; } catch { /* auto */ }
export const QUALITY = pick;
const PRESETS = {
  low: { chunkRadius: 2, shadowMap: touch ? 512 : 1024, pixelRatio: 1.25, light: 0, smaa: 0 },
  auto: { chunkRadius: touch ? 2 : 3, shadowMap: touch ? 1024 : 2048, pixelRatio: 1.75, light: 1, smaa: touch ? 0 : 1 }, // (a phone: its pixels are small, and the frame time goes to the sea and the sky)
  high: { chunkRadius: 3, shadowMap: 2048, pixelRatio: 2, light: 1, smaa: 1 },
};
/** { chunkRadius (chunks streamed round you), shadowMap (px), pixelRatio (the most device pixels per CSS px drawn),
 *  light (post.js: the light in the air — haze toward the sun, light shafts, bloom — 0 off),
 *  smaa (post.js: the last pass that smooths stair-stepped edges — leaves, grass, thin branches — 0 off) } */
export const Q = PRESETS[pick];
/** keep a new setting for the next start */
export function setQuality(v) { try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* not kept */ } }
