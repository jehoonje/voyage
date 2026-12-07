// The explorer's compass, taken out of the bag: a brass pocket compass held up on screen. No words on it at all —
// the card under the glass turns as you turn (its red-tipped point is north), and the needle swings round to the
// nearest mine, settling with a little wobble the way a real needle does. The crystal set in its pivot glows
// brighter the closer the mine is.
//
// Drawn on its own canvas, only while it is out. getView() → { bearing (where the camera looks, radians, same
// measure as atan2(dx, dz)), target: { x, z } | null, x, z }.
import { t as tt } from './i18n.js';

const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** paper grain for the dial, made once */
function grain(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  let s = 1234567;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 46;
    img.data[i] = v; img.data[i + 1] = v * 0.97; img.data[i + 2] = v * 0.9; img.data[i + 3] = 26;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function createCompassView({ getView, onClose = () => {} }) {
  const wrapEl = document.createElement('div');
  wrapEl.id = 'compassView';
  wrapEl.hidden = true;
  wrapEl.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button" class="cv-close"></button>';
  wrapEl.querySelector('.cv-close').setAttribute('aria-label', tt('Put the compass away'));
  document.body.appendChild(wrapEl);
  const cv = wrapEl.querySelector('canvas'), ctx = cv.getContext('2d');
  const paper = grain(128);
  let open = false, raf = 0, last = 0;
  // the card and the needle each swing on a damped spring (the needle a little livelier)
  const card = { a: 0, v: 0 }, needle = { a: 0, v: 0 }, glow = { k: 0 };
  let px = 0, wander = 0;

  function spring(o, target, dt, k, damp) {
    const d = wrap(target - o.a);
    o.v += (d * k - o.v * damp) * dt;
    o.a = wrap(o.a + o.v * dt);
  }

  function size() {
    const w = wrapEl.clientWidth || 240, dpr = Math.min(2.5, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) { cv.width = cv.height = Math.round(w * dpr); }
    px = cv.width;
  }

  /* ---------- the drawing ---------- */
  function draw() {
    const S = px, c = S / 2, R = S * 0.44; // R: outside of the case
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    // its shadow on whatever is behind
    ctx.beginPath(); ctx.ellipse(c + R * 0.04, c + R * 0.08, R * 1.0, R * 1.0, 0, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.filter = `blur(${S * 0.02}px)`; ctx.fill(); ctx.filter = 'none';

    // the bow (the ring at the top it hangs from) and its stem
    ctx.lineWidth = R * 0.07;
    const bow = ctx.createLinearGradient(c - R * 0.2, c - R * 1.3, c + R * 0.2, c - R * 1.0);
    bow.addColorStop(0, '#f3dc94'); bow.addColorStop(0.5, '#a8812f'); bow.addColorStop(1, '#5e4214');
    ctx.strokeStyle = bow;
    ctx.beginPath(); ctx.ellipse(c, c - R * 1.12, R * 0.16, R * 0.13, 0, 0, TAU); ctx.stroke();
    const stem = ctx.createLinearGradient(c - R * 0.09, 0, c + R * 0.09, 0);
    stem.addColorStop(0, '#6d5018'); stem.addColorStop(0.45, '#f1d78c'); stem.addColorStop(1, '#6d5018');
    ctx.fillStyle = stem;
    ctx.beginPath(); ctx.roundRect(c - R * 0.085, c - R * 1.03, R * 0.17, R * 0.12, R * 0.03); ctx.fill();

    // the brass case: lit from the upper left, a bevel round its rim, a knurled edge
    const brass = ctx.createLinearGradient(c - R, c - R, c + R, c + R);
    brass.addColorStop(0, '#f6e3a2'); brass.addColorStop(0.35, '#c99d45'); brass.addColorStop(0.7, '#8a6424'); brass.addColorStop(1, '#4e360f');
    ctx.beginPath(); ctx.arc(c, c, R, 0, TAU); ctx.fillStyle = brass; ctx.fill();
    for (let i = 0; i < 140; i++) { // knurling
      const a = (i / 140) * TAU, lit = 0.5 + 0.5 * Math.cos(a + 2.36);
      ctx.strokeStyle = `rgba(${lit > 0.5 ? '255,240,200' : '40,25,5'},${0.12 + Math.abs(lit - 0.5) * 0.4})`;
      ctx.lineWidth = S * 0.003;
      ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * R * 0.965, c + Math.sin(a) * R * 0.965); ctx.lineTo(c + Math.cos(a) * R * 0.998, c + Math.sin(a) * R * 0.998); ctx.stroke();
    }
    const bevel = ctx.createLinearGradient(c + R, c + R, c - R, c - R);
    bevel.addColorStop(0, '#f8e7ad'); bevel.addColorStop(0.5, '#a07a33'); bevel.addColorStop(1, '#3f2b0b');
    ctx.beginPath(); ctx.arc(c, c, R * 0.93, 0, TAU); ctx.fillStyle = bevel; ctx.fill();
    ctx.beginPath(); ctx.arc(c, c, R * 0.86, 0, TAU); ctx.fillStyle = '#2a1d08'; ctx.fill(); // the dark lip under the glass

    // the dial: old paper, darker toward its rim
    const Rd = R * 0.84;
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, Rd, 0, TAU); ctx.clip();
    const dial = ctx.createRadialGradient(c - Rd * 0.2, c - Rd * 0.25, Rd * 0.1, c, c, Rd);
    dial.addColorStop(0, '#f4ecd6'); dial.addColorStop(0.7, '#e4d6b2'); dial.addColorStop(1, '#bba878');
    ctx.fillStyle = dial; ctx.fillRect(c - Rd, c - Rd, Rd * 2, Rd * 2);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(paper, c - Rd, c - Rd, Rd * 2, Rd * 2);
    ctx.globalCompositeOperation = 'source-over';

    // the card turns with you: ticks every 5°, longer every 15° and 30°; the rose; north's red point
    ctx.translate(c, c); ctx.rotate(card.a);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, big = i % 6 === 0, mid = i % 3 === 0;
      const r0 = Rd * (big ? 0.8 : mid ? 0.85 : 0.88);
      ctx.strokeStyle = big ? '#2b241b' : 'rgba(43,36,27,.75)';
      ctx.lineWidth = S * (big ? 0.0075 : 0.004);
      ctx.beginPath(); ctx.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0); ctx.lineTo(Math.sin(a) * Rd * 0.95, -Math.cos(a) * Rd * 0.95); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(43,36,27,.7)'; ctx.lineWidth = S * 0.003;
    for (const rr of [0.77, 0.955]) { ctx.beginPath(); ctx.arc(0, 0, Rd * rr, 0, TAU); ctx.stroke(); }
    // the rose: four long points and four short ones, each half light and half dark
    const point = (a, len, w, light, dark) => {
      const sx = Math.sin(a), cy = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx * len, cy * len); ctx.lineTo(nx * w, ny * w); ctx.closePath(); ctx.fillStyle = light; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx * len, cy * len); ctx.lineTo(-nx * w, -ny * w); ctx.closePath(); ctx.fillStyle = dark; ctx.fill();
    };
    for (let k = 0; k < 4; k++) point(k * Math.PI / 2 + Math.PI / 4, Rd * 0.46, Rd * 0.07, '#d9cba7', '#6f6250');
    for (let k = 1; k < 4; k++) point(k * Math.PI / 2, Rd * 0.7, Rd * 0.1, '#efe4c8', '#3b342b');
    point(0, Rd * 0.74, Rd * 0.11, '#e2bd62', '#7a5418'); // north, in brass (the red belongs to the needle)
    // a small fleur at north's tip, in place of a letter
    ctx.fillStyle = '#8a5f1a';
    ctx.beginPath(); ctx.moveTo(0, -Rd * 0.92); ctx.lineTo(Rd * 0.045, -Rd * 0.83); ctx.lineTo(-Rd * 0.045, -Rd * 0.83); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, Rd * 0.13, 0, TAU); ctx.fillStyle = '#e9ddbd'; ctx.fill();
    ctx.strokeStyle = 'rgba(43,36,27,.6)'; ctx.lineWidth = S * 0.003; ctx.stroke();
    ctx.restore();

    // the needle: red to the mine, blued steel behind; it throws a soft shadow on the card
    const nl = Rd * 0.8, nw = Rd * 0.075;
    const drawNeedle = (shadow) => {
      ctx.save();
      ctx.translate(c + (shadow ? S * 0.012 : 0), c + (shadow ? S * 0.018 : 0)); ctx.rotate(needle.a);
      const half = (dir, a, b) => {
        ctx.beginPath(); ctx.moveTo(0, -nl * dir); ctx.lineTo(nw, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = shadow ? 'rgba(40,25,10,.28)' : a; ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -nl * dir); ctx.lineTo(-nw, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = shadow ? 'rgba(40,25,10,.28)' : b; ctx.fill();
      };
      if (shadow) ctx.filter = `blur(${S * 0.006}px)`;
      half(1, '#e05a45', '#9c2516');
      half(-0.78, '#56636e', '#1d252c');
      ctx.restore();
    };
    drawNeedle(true);
    drawNeedle(false);
    // the pivot: a brass cap, and in it the crystal, glowing as the mine draws near
    const cap = ctx.createRadialGradient(c - R * 0.02, c - R * 0.03, 0, c, c, R * 0.075);
    cap.addColorStop(0, '#fff2c0'); cap.addColorStop(0.5, '#c49a40'); cap.addColorStop(1, '#5c3f10');
    ctx.beginPath(); ctx.arc(c, c, R * 0.075, 0, TAU); ctx.fillStyle = cap; ctx.fill();
    const g = glow.k;
    if (g > 0.02) {
      const halo = ctx.createRadialGradient(c, c, 0, c, c, R * (0.12 + g * 0.16));
      halo.addColorStop(0, `rgba(160,240,255,${0.45 * g})`); halo.addColorStop(1, 'rgba(160,240,255,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(c, c, R * (0.12 + g * 0.16), 0, TAU); ctx.fill();
    }
    ctx.beginPath(); // the crystal: a little cut gem
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.lineTo(c + Math.cos(a) * R * 0.04, c + Math.sin(a) * R * 0.04); }
    ctx.closePath();
    const gem = ctx.createLinearGradient(c - R * 0.04, c - R * 0.04, c + R * 0.04, c + R * 0.04);
    gem.addColorStop(0, `rgb(${200 + 55 * g},255,255)`); gem.addColorStop(1, `rgb(${40 + 80 * g},${120 + 90 * g},${150 + 80 * g})`);
    ctx.fillStyle = gem; ctx.fill();

    // the glass: a broad soft sheen from the upper left, a bright sliver at its edge, the rim's own shadow
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, Rd, 0, TAU); ctx.clip();
    const rim = ctx.createRadialGradient(c, c, Rd * 0.75, c, c, Rd);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(30,18,4,.35)');
    ctx.fillStyle = rim; ctx.fillRect(c - Rd, c - Rd, Rd * 2, Rd * 2);
    const sheen = ctx.createLinearGradient(c - Rd, c - Rd, c + Rd * 0.2, c + Rd * 0.2);
    sheen.addColorStop(0, 'rgba(255,255,255,.34)'); sheen.addColorStop(0.45, 'rgba(255,255,255,.06)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath(); ctx.ellipse(c - Rd * 0.25, c - Rd * 0.3, Rd * 0.95, Rd * 0.62, -0.75, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = S * 0.006; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c, c, Rd * 0.94, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = S * 0.004;
    ctx.beginPath(); ctx.arc(c, c, Rd * 0.94, Math.PI * 0.18, Math.PI * 0.3); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function frame(now) {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    size();
    const v = getView();
    // where things lie on the screen, clockwise from straight up: (the way you look) − (their bearing)
    card.a === 0 && card.v === 0 && (card.a = wrap(v.bearing - Math.PI));
    spring(card, v.bearing - Math.PI, dt, 30, 7); // north lies at bearing π (the map's north is −z)
    if (v.target) {
      const tb = Math.atan2(v.target.x - v.x, v.target.z - v.z), d = Math.hypot(v.target.x - v.x, v.target.z - v.z);
      spring(needle, v.bearing - tb, dt, 46, 3.2);
      glow.k += (Math.max(0, Math.min(1, 1 - (d - 40) / 900)) - glow.k) * Math.min(1, dt * 2);
    } else { // nothing to point at: it drifts, unsure
      wander += dt * 0.35;
      spring(needle, needle.a + Math.sin(wander * 1.7) * 0.8 + Math.sin(wander * 0.6) * 0.6, dt, 6, 2.5);
      glow.k += (0 - glow.k) * Math.min(1, dt * 2);
    }
    draw();
  }

  function setOpen(o) {
    if (o === open) return;
    open = o;
    if (o) {
      wrapEl.hidden = false;
      card.a = 0; card.v = 0; needle.v = 9; // it swings round as it comes out
      requestAnimationFrame(() => wrapEl.classList.add('on'));
      last = performance.now(); raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
      wrapEl.classList.remove('on');
      setTimeout(() => { if (!open) wrapEl.hidden = true; }, 260);
      onClose();
    }
  }
  wrapEl.querySelector('.cv-close').addEventListener('click', () => setOpen(false));
  addEventListener('keydown', (e) => { if (open && e.code === 'Escape') setOpen(false); });

  return {
    get open() { return open; },
    show: () => setOpen(true),
    hide: () => setOpen(false),
    toggle: () => setOpen(!open),
  };
}
