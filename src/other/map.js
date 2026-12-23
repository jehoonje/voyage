// The other side's map (다른 세계의 지도): the radar in the corner and the whole of it, drawn from the land itself (land.js)
// in squares of picture kept as they are made. Light where home's map is dark: pale sand, ink-dark rock, a mint sea
// going teal, a silver ring for the lens, spirals for the turning mists, and the line at twenty kilometres.
import { land, massifsNear, whirlsNear, piecesOf, SILVER, REACH } from './land.js';

const PX = 48; // a square's picture, points across
const TILE = 480; // m: a square at the finest level (10 m a point); each level up twice as wide
const LEVELS = 7;
export const INK = '#1d1838', SAND = [214, 208, 238], ROCK = [92, 80, 132], MINT = [176, 244, 226], DEEP = [52, 122, 138];
const S = {}, S2 = {};
/** the colour of the map at (x, z): [r, g, b]; e: how far to look for the slope (m) */
export function mapColour(x, z, e = 12) {
  land(x, z, S); const h = S.h, rock = S.rock;
  if (h < 0) { const k = Math.min(1, -h / 24) ** 0.7; return MINT.map((v, i) => v + (DEEP[i] - v) * k); }
  land(x + e, z + e, S2); const s = Math.max(-0.5, Math.min(0.5, (S2.h - h) / e)), k = 1 + s * 0.55 + Math.min(0.1, h / 1500), r = Math.min(1, rock * 1.4);
  return SAND.map((v, i) => Math.min(255, (v + (ROCK[i] - v) * r) * k));
}

export function createOtherMap({ P, tt, peers = () => [], onClose = () => {} }) {
  const tiles = new Map();
  let made = 0;
  function tile(l, i, j) {
    const k = l + ':' + i + ':' + j; let t = tiles.get(k); if (t) { tiles.delete(k); tiles.set(k, t); return t; }
    if (made >= budget) return null;
    made++;
    const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d'), im = g.createImageData(PX, PX), w = TILE * 2 ** l, st = w / PX;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const wx = i * w + (x + 0.5) * st, wz = j * w + (y + 0.5) * st, o = (y * PX + x) * 4, col = mapColour(wx, wz, Math.max(12, st));
      im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); tiles.set(k, c);
    if (tiles.size > 700) tiles.delete(tiles.keys().next().value);
    return c;
  }
  let budget = 2;
  /** the land onto a canvas: (cx, cz) in the middle, mpp metres to a pixel. True once it is all there */
  function paint(g, W, H, cx, cz, mpp, most) {
    made = 0; budget = most;
    const l = Math.max(0, Math.min(LEVELS - 1, Math.round(Math.log2((mpp * PX) / TILE * 1.4)))), w = TILE * 2 ** l;
    const x0 = Math.floor((cx - (W / 2) * mpp) / w), x1 = Math.floor((cx + (W / 2) * mpp) / w), z0 = Math.floor((cz - (H / 2) * mpp) / w), z1 = Math.floor((cz + (H / 2) * mpp) / w);
    let all = true; g.imageSmoothingEnabled = true;
    const order = []; for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) order.push([i, j, Math.hypot((i + 0.5) * w - cx, (j + 0.5) * w - cz)]);
    order.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of order) {
      const px = W / 2 + (i * w - cx) / mpp, py = H / 2 + (j * w - cz) / mpp, s = w / mpp, t = tile(l, i, j);
      if (t) { g.drawImage(t, 0, 0, PX, PX, px, py, s + 1, s + 1); continue; }
      all = false; // (a coarser one in its place, if there is one)
      for (let u = l + 1; u < LEVELS; u++) { const q = 2 ** (u - l), a = tiles.get(u + ':' + Math.floor(i / q) + ':' + Math.floor(j / q)); if (!a) continue; const f = PX / q, ox = ((i % q) + q) % q, oy = ((j % q) + q) % q; g.drawImage(a, ox * f, oy * f, f, f, px, py, s + 1, s + 1); break; }
    }
    return all;
  }
  const spiral = (g, x, y, r, c, w = 1.4) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let a = 0; a < 11; a += 0.4) { const q = (a / 11) * r; g[a ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); };
  function lens(g, x, y, r) {
    const d = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); d.addColorStop(0, '#ffffff'); d.addColorStop(0.55, '#c9cbe0'); d.addColorStop(1, '#7f80a6');
    g.beginPath(); g.arc(x, y, r + 2.5, 0, 6.3); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = d; g.fill();
  }
  function rocks(g, W, H, cx, cz, mpp, R) {
    for (const m of massifsNear(cx, cz, R, [])) {
      if (m.kind === 'arch') {
        const x = W / 2 + (m.x - cx) / mpp, y = H / 2 + (m.z - cz) / mpp, r = Math.max(5, m.span / mpp * 0.5);
        g.strokeStyle = INK; g.lineWidth = Math.max(2, r * 0.32); g.lineCap = 'round'; g.beginPath(); g.arc(x, y + r * 0.3, r, Math.PI, 0); g.stroke();
      } else if (mpp < 6) for (const q of piecesOf(m)) { const x = W / 2 + (q.x - cx) / mpp, y = H / 2 + (q.z - cz) / mpp, r = Math.max(1.5, q.w / mpp); g.beginPath(); g.moveTo(x, y - r * 1.5); g.lineTo(x + r, y + r * 0.7); g.lineTo(x - r, y + r * 0.7); g.closePath(); g.fillStyle = 'rgba(44,36,78,.85)'; g.fill(); }
    }
  }
  function you(g, x, y, k) {
    g.save(); g.translate(x, y); g.rotate(Math.atan2(Math.cos(P.face), Math.sin(P.face)));
    g.beginPath(); g.moveTo(15 * k, 0); g.lineTo(-10 * k, -9 * k); g.lineTo(-5 * k, 0); g.lineTo(-10 * k, 9 * k); g.closePath(); g.fillStyle = INK; g.strokeStyle = '#fff'; g.lineWidth = 3 * k; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore();
  }

  function radar(cv) {
    const g = cv.getContext('2d'), W = cv.width, R = W / 2, mpp = 640 / W, x0 = P.x, z0 = P.z, at = (x, z) => [R + (x - x0) / mpp, R + (z - z0) / mpp];
    g.save(); g.clearRect(0, 0, W, W); g.beginPath(); g.arc(R, R, R, 0, 6.3); g.clip(); g.fillStyle = '#cfcae6'; g.fillRect(0, 0, W, W);
    paint(g, W, W, x0, z0, mpp, 2);
    for (const w of whirlsNear(x0, z0, 340, [])) { const [x, y] = at(w.x, w.z); spiral(g, x, y, Math.max(7, w.r / mpp), 'rgba(112,72,190,.75)', 2.2); }
    rocks(g, W, W, x0, z0, mpp, 420);
    for (const p of peers()) { const [x, y] = at(p.x, p.z); if (Math.hypot(x - R, y - R) > R - 6) continue; g.beginPath(); g.arc(x, y, 5.5, 0, 6.3); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x, y, 3.6, 0, 6.3); g.fillStyle = '#c03e57'; g.fill(); }
    let [lx, ly] = at(SILVER.x, SILVER.z); const d = Math.hypot(lx - R, ly - R), far = d > R - 16; if (far) { lx = R + ((lx - R) / d) * (R - 16); ly = R + ((ly - R) / d) * (R - 16); }
    lens(g, lx, ly, far ? 9 : 12);
    you(g, R, R, 1); g.restore();
  }

  /* ---- the whole of it ---- */
  let el = null, cv = null, open = false, cx = 0, cz = 0, mpp = 20, raf = 0, stat = null;
  const fingers = new Map(); let span = 0;
  function build() {
    el = document.createElement('div'); el.id = 'owMap'; el.hidden = true;
    el.innerHTML = '<canvas></canvas><div class="om-top"><div><h2></h2><p></p></div><button type="button" class="om-x" aria-label=""><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="om-btns"><button type="button" data-z="in">+</button><button type="button" data-z="out">−</button><button type="button" data-z="me">◎</button></div>';
    document.body.appendChild(el); cv = el.querySelector('canvas'); stat = el.querySelector('p');
    el.querySelector('h2').textContent = tt('The Other Side'); const x = el.querySelector('.om-x'); x.setAttribute('aria-label', tt('Close')); x.addEventListener('click', () => toggle(false));
    for (const b of el.querySelectorAll('[data-z]')) b.addEventListener('click', () => { if (b.dataset.z === 'me') { cx = P.x; cz = P.z; } else zoom(b.dataset.z === 'in' ? 0.6 : 1.65); ask(); });
    cv.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); span = 0; try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
    cv.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY;
      if (fingers.size === 1) { cx -= dx * mpp; cz -= dy * mpp; } else { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (span) zoom(span / d); span = d; }
      const r = Math.hypot(cx, cz); if (r > REACH) { cx *= REACH / r; cz *= REACH / r; } ask();
    });
    const up = (e) => { fingers.delete(e.pointerId); span = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0015)); ask(); }, { passive: false });
    addEventListener('resize', () => { if (open) ask(); });
  }
  const zoom = (k) => { mpp = Math.max(2, Math.min(64000 / Math.min(innerWidth, innerHeight), mpp * k)); };
  const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function draw() {
    raf = 0; if (!open) return;
    const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#e9e6f6'; g.fillRect(0, 0, w, h);
    const at = (x, z) => [w / 2 + (x - cx) / mpp, h / 2 + (z - cz) / mpp], [ox, oy] = at(0, 0), R = REACH / mpp;
    g.save(); g.beginPath(); g.arc(ox, oy, R, 0, 6.3); g.clip();
    const all = paint(g, w, h, cx, cz, mpp, 5);
    const near = (Math.hypot(w, h) / 2) * mpp;
    if (mpp < 7) for (const q of whirlsNear(cx, cz, near, [])) { const [x, y] = at(q.x, q.z); spiral(g, x, y, Math.max(4, q.r / mpp), 'rgba(112,72,190,.7)', 1.3); }
    rocks(g, w, h, cx, cz, mpp, near + 600);
    g.restore();
    g.beginPath(); g.arc(ox, oy, R, 0, 6.3); g.strokeStyle = 'rgba(29,24,56,.7)'; g.lineWidth = 1.5; g.setLineDash([2, 6]); g.stroke(); g.setLineDash([]);
    { const [x, y] = at(SILVER.x, SILVER.z); lens(g, x, y, Math.max(9, SILVER.r / mpp)); g.font = '600 13px "Gowun Batang",serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.9)'; g.fillStyle = INK; g.strokeText(tt('Sky lens'), x, y + Math.max(9, SILVER.r / mpp) + 18); g.fillText(tt('Sky lens'), x, y + Math.max(9, SILVER.r / mpp) + 18); }
    for (const p of peers()) { const [x, y] = at(p.x, p.z); g.beginPath(); g.arc(x, y, 5, 0, 6.3); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x, y, 3.4, 0, 6.3); g.fillStyle = '#c03e57'; g.fill(); }
    { const [x, y] = at(P.x, P.z); you(g, x, y, 0.85); }
    const d = Math.hypot(P.x - SILVER.x, P.z - SILVER.z); stat.textContent = tt('{d} to the sky lens', { d: d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km' });
    if (!all) ask();
  }
  function toggle(on = !open) {
    if (on === open) return; if (!el) build();
    open = on; el.hidden = !on; document.body.classList.toggle('map-open', on);
    if (on) { cx = P.x; cz = P.z; mpp = 2600 / Math.min(innerWidth, innerHeight); draw(); } else { fingers.clear(); onClose(); }
  }
  return { radar, toggle, request: ask, get open() { return open; } };
}
