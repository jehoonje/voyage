// Nature textures painted at startup on <canvas> — zero download size.
// Leaves, needles, fronds, bark, grass, flowers and reeds are drawn stroke by stroke
// with seeded randomness, so every session gets the same look.
import * as THREE from 'three';

let s = 1;
const seed = (v) => { s = (v * 9973 + 7) % 2147483647 || 1; };
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + (b - a) * rnd();
const hsl = (h, sa, l, a = 1) => `hsla(${h},${sa}%,${l}%,${a})`;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function toTexture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  else t.premultiplyAlpha = true; // (a cut-out: its smaller copies then average the leaf's own colour and not the clear part's black; the shaders divide by the alpha again: vegetation.js foliage, grass.js)
  return t;
}

/** one leaf: pointed oval with a faint midrib. shade (the sprigs: leafCluster): a leaf is modelled, not flat — the
 *  leaves above it cast a soft shade on it, one half of it is turned to the light and the other away, it darkens
 *  toward the stalk and along its rim, and a big leaf shows its side veins. Painted once at startup: nothing more
 *  to draw or read in a frame. */
function leaf(ctx, x, y, len, w, ang, fill, vein, shade = false) {
  const sk = typeof shade === 'number' ? shade : 1; // (how strong its shading: lighter leaves take less, so they keep their brightness)
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const path = () => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w, -len * 0.45, 0, -len); ctx.quadraticCurveTo(-w, -len * 0.45, 0, 0); };
  if (shade) { // its shade on the leaves already painted under it (only there: the clear part stays clear)
    ctx.save(); ctx.globalCompositeOperation = 'source-atop';
    ctx.translate(len * 0.05, len * 0.07); path(); ctx.fillStyle = `rgba(8,18,4,${0.26 * sk})`; ctx.fill();
    ctx.restore();
  }
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  if (shade) {
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,215,0.15)'; ctx.fillRect(0, -len, w, len); // the half to the light
    ctx.fillStyle = `rgba(0,10,0,${0.07 * sk})`; ctx.fillRect(-w, -len, w, len); // the half away
    const g = ctx.createLinearGradient(0, 0, 0, -len * 0.55); g.addColorStop(0, `rgba(0,8,0,${0.15 * sk})`); g.addColorStop(1, 'rgba(0,8,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-w, -len, w * 2, len); // darker toward the stalk
    if (len > 26 && vein) { // side veins on a big leaf, swept toward the tip
      ctx.strokeStyle = vein; ctx.lineWidth = 0.55; ctx.globalAlpha = 0.55;
      for (let t = 0.18; t < 0.8; t += 0.13) {
        const yy = -len * t, reach = w * Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.95;
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.quadraticCurveTo(sd * reach * 0.5, yy - len * 0.05, sd * reach, yy - len * 0.11); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    }
    path(); ctx.strokeStyle = `rgba(0,12,0,${0.2 * sk})`; ctx.lineWidth = Math.max(0.8, w * 0.12); ctx.stroke(); // its rim (the inner half of the stroke: clipped)
    ctx.restore();
  }
  if (vein) {
    ctx.strokeStyle = vein; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len * 0.85); ctx.stroke();
  }
  ctx.restore();
}

/** a sprig of leaves on twigs, filling a ragged disc; top of the canvas = branch tip */
export function leafCluster({ size = 256, count = 260, len = [13, 20], width = 0.38, hue = [85, 110], sat = [32, 52], light = [20, 40], twig = 2.4, id = 1 }) {
  seed(id);
  const [c, ctx] = canvas(size, size), R = size / 2, k = size / 256;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = hsl(28, 30, between(18, 28));
    ctx.lineWidth = (twig - i * 0.25) * k;
    ctx.beginPath();
    ctx.moveTo(R + between(-8, 8) * k, size);
    ctx.quadraticCurveTo(R + between(-0.25, 0.25) * size, size * 0.6, R + between(-0.38, 0.38) * size, size * between(0.12, 0.45));
    ctx.stroke();
  }
  for (let i = 0; i < count; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R * 0.9;
    const x = R + Math.cos(a) * r, y = R + Math.sin(a) * r * 0.95;
    const L = between(len[0], len[1]) * k;
    const top = 1 - y / size; // leaves near the tip catch more light
    const l = between(light[0], light[1]) * (0.75 + 0.45 * top);
    const h = between(hue[0], hue[1]), sa = between(sat[0], sat[1]);
    leaf(ctx, x, y, L, L * width, a + Math.PI / 2 + between(-0.6, 0.6), hsl(h, sa, l), hsl(h, sa - 10, l + 10, 0.5), light[0] >= 28 ? 0.45 : 1);
  }
  return toTexture(c);
}

/** pine branch seen from above: twig from the trunk (left) to the tip (right), needles fanning out */
/**
 * Fir spray (as on Korean fir / Abies): a flat, fern-like spray — a central twig with side
 * branchlets angled forward, every twig thick with short needles; pale new growth at the tips.
 * Twig base at u = 0 (left), centre line at v = 0.5.
 */
function firSpray(id = 31) {
  seed(id);
  const [c, ctx] = canvas(256, 128);
  ctx.lineCap = 'round';
  const M = 64; // centre line
  // body of the spray: an overlapping mass of branchlets so the card reads solid at a distance
  const twig = (x0, y0, x1, y1, len, step, w) => {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(3, Math.floor(L / step)), a0 = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const young = Math.max(0, (t - 0.55) / 0.45); // pale new growth toward the tip
      for (const side of [-1, 1]) {
        const a = a0 + side * between(0.9, 1.25), ln = len * (1 - t * 0.45) * between(0.8, 1.1);
        ctx.strokeStyle = hsl(between(132, 150) - young * 38, between(28, 40) + young * 18, between(14, 24) + young * 20);
        ctx.lineWidth = w * between(0.85, 1.15);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * ln, y + Math.sin(a) * ln); ctx.stroke();
      }
    }
    ctx.strokeStyle = hsl(30, 25, 22); ctx.lineWidth = w * 0.9;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  // a soft dark core under the needles keeps the silhouette dense after mipmapping
  // (made of needles itself, crowded and in shade, not a flat dark shape: up close it reads as the spray's depth)
  for (let x = 0; x <= 236; x += 1.6) {
    const half = 30 - 24 * (x / 236);
    for (let n = 0; n < 5; n++) {
      const side = n % 2 ? 1 : -1, y = M + side * half * between(0.05, 1) * between(0.55, 1), len = between(5, 9), a = side * between(0.7, 1.2);
      ctx.strokeStyle = hsl(between(134, 148), between(30, 40), between(10, 17), 0.95); ctx.lineWidth = between(1.4, 2.2);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * 0.6); ctx.stroke();
    }
  }
  for (let k = 0; k < 12; k++) {
    const x = 6 + k * 19, t = x / 256, side = k % 2 ? 1 : -1;
    const len = (52 - 34 * t) * between(0.85, 1.1), a = side * between(0.6, 0.8);
    twig(x, M, x + Math.cos(a) * len, M + Math.sin(a) * len, 9 * (1 - t * 0.3), 2.6, 2.4);
  }
  twig(0, M, 252, M + between(-3, 3), 11, 2.4, 2.8);
  return toTexture(c);
}

/** willow strands: long hanging lines of narrow leaves; top of canvas = attachment */
function willowStrands(id = 5) {
  seed(id);
  const [c, ctx] = canvas(128, 512);
  // leaves all the way down each strand (they used to stop near the top and leave bare threads hanging), on the
  // strand itself, alternating sides, thinning and paling a little toward its tip, with the odd gap
  for (let k = 0; k < 7; k++) {
    const x = between(10, 118), drift = between(-0.15, 0.15), end = between(380, 510);
    ctx.strokeStyle = hsl(40, 25, 30); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + drift * end, end); ctx.stroke();
    let y = 0, side = 1;
    while (y < end - 6) {
      y += between(5, 9); side = -side;
      const t = y / end;
      if (rnd() < 0.08 + t * 0.12) continue; // a gap, more of them low down
      const len = between(16, 26) * (1 - t * 0.3);
      leaf(ctx, x + drift * y, y, len, len * 0.16, Math.PI + side * between(0.15, 0.5), hsl(between(70, 92), between(35, 50), between(26, 46)));
    }
  }
  return toTexture(c);
}

/** palm frond: midrib along x, leaflets swept back on both sides */
function palmFrond(id = 6) {
  seed(id);
  const [c, ctx] = canvas(512, 128);
  ctx.strokeStyle = hsl(60, 30, 35); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(505, 64); ctx.stroke();
  // each leaflet a blade that tapers from its base to a point, folded along its middle (one half to the light, the
  // other a shade darker), spaced and swept a little unevenly, now and then with a dry brown tip
  ctx.lineCap = 'round';
  for (let x = 10; x < 500; x += between(5.6, 8.4)) {
    const t = x / 512, len0 = 58 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 6;
    for (const side of [-1, 1]) {
      const len = len0 * between(0.9, 1.06), sweep = 0.55 * between(0.85, 1.15);
      const h = between(85, 105), sa = between(35, 50), l = between(24, 40), w0 = 4.8 * (1 - t * 0.45), dry = rnd() < 0.1;
      const at = (u) => { const a = 1 - u; return [a * a * x + 2 * a * u * (x + len * 0.3) + u * u * (x + len * sweep), a * a * 64 + 2 * a * u * (64 + side * len * 0.5) + u * u * (64 + side * len)]; };
      const N = 7;
      for (let k = 0; k < N; k++) {
        const [x0, y0] = at(k / N), [x1, y1] = at((k + 1) / N), u = (k + 0.5) / N;
        ctx.strokeStyle = dry && u > 0.78 ? hsl(34, 38, 34) : hsl(h, sa, l);
        ctx.lineWidth = Math.max(0.6, w0 * Math.pow(1 - u, 0.5));
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      // the fold: a fine light line down the lit half
      ctx.strokeStyle = hsl(h - 8, sa, l + 10, 0.3); ctx.lineWidth = Math.max(0.5, w0 * 0.28);
      ctx.beginPath(); const [fx, fy] = at(0.08); ctx.moveTo(fx, fy - side * 0.5);
      for (let k = 2; k <= 6; k++) { const [px, py] = at(k / 8); ctx.lineTo(px, py - side * 0.5); }
      ctx.stroke();
    }
  }
  return toTexture(c);
}

/** pōhutukawa, New Zealand's Christmas tree: a spray of thick dark elliptic leaves, and (in December and January, by
 *  the player's own calendar) its crimson flowers, round brushes of stamens tipped with gold, scattered over it */
function pohutukawaSpray(flowering) {
  const t = leafCluster({ id: 24, count: 230, len: [14, 21], width: 0.48, hue: [100, 125], sat: [26, 40], light: [15, 28], twig: 2.6 });
  if (!flowering) return t;
  seed(25);
  const ctx = t.image.getContext('2d'), S = t.image.width, R = S / 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R * 0.82, x = R + Math.cos(a) * r, y = R + Math.sin(a) * r * 0.95, n = 26, L = between(9, 14), hu = between(352, 362);
    for (let k = 0; k < n; k++) { // a brush of stamens, crimson, each with a pale gold anther
      const b = (k / n) * 6.283 + between(-0.15, 0.15), l = L * between(0.7, 1.05), ex = x + Math.cos(b) * l, ey = y + Math.sin(b) * l * 0.9;
      ctx.strokeStyle = hsl(hu, between(72, 86), between(34, 46)); ctx.lineWidth = between(1.1, 1.7);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      if (k % 2) { ctx.fillStyle = hsl(44, 55, 52, 0.75); ctx.beginPath(); ctx.arc(ex, ey, 0.6, 0, 6.283); ctx.fill(); } // (a tiny gold anther on some: the brush stays crimson)
    }
  }
  t.needsUpdate = true;
  return t;
}

/** cabbage-tree tuft (tī kōuka): long narrow sword-shaped leaves fanning up and out from one point 41% up the picture,
 *  the outer ones bowing over at their tips, and below that point the old dead leaves hanging as a straw-brown skirt */
function strapTuft(flowering = false, id = 23) {
  seed(id);
  const S = 256, [c, ctx] = canvas(S, S), ox = S / 2, oy = S * (1 - 0.414);
  ctx.lineCap = 'round';
  const blade = (ang, len, w, col, droop) => { // one leaf: a tapering blade, its tip bowed by its own weight
    const N = 9;
    let x = ox, y = oy, a = ang;
    for (let k = 0; k < N; k++) {
      const u = (k + 0.5) / N, step = len / N;
      a += droop * u * 0.11;
      const nx = x + Math.sin(a) * step, ny = y - Math.cos(a) * step;
      ctx.strokeStyle = col(u); ctx.lineWidth = Math.max(0.7, w * (1 - u * 0.85));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny;
    }
  };
  // the skirt first (behind): dead leaves hanging straight down, straw to brown
  for (let i = 0; i < 60; i++) { // (a shaggy skirt close round the stem: short, many, a little curled)
    const ang = Math.PI + between(-0.5, 0.5), l = between(30, 72), hu = between(30, 42), sa = between(25, 38), li = between(34, 56);
    blade(ang, l, between(3, 5), (u) => hsl(hu, sa, li - u * 8), between(-0.5, 0.5));
  }
  // the living leaves: the inner ones nearly upright and stiff, the outer ones longer, bowing over
  for (let i = 0; i < 70; i++) {
    const t = between(-1, 1), ang = t * 1.45, l = between(78, 118) * (0.85 + 0.25 * Math.abs(t)), hu = between(88, 112), sa = between(32, 48), li = between(24, 40);
    const young = Math.abs(t) < 0.3 && rnd() < 0.5;
    blade(ang, l, between(3.4, 5.4), (u) => hsl(hu - (young ? 10 : 0), sa, li + (young ? 8 : 0) + u * 5), Math.sign(t) * Math.abs(t) * 2.2);
  }
  if (flowering) { // late spring into summer (Nov, Dec): big sprays of tiny creamy flowers rising out of the tuft
    for (let p = 0; p < 2; p++) {
      const a0 = (p ? 1 : -1) * between(0.15, 0.4), L = between(70, 95), bx = ox + Math.sin(a0) * L, by = oy - Math.cos(a0) * L;
      ctx.strokeStyle = hsl(60, 25, 62); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(bx, by); ctx.stroke();
      for (let k = 0; k < 9; k++) { // its side branches, each crowded with flowers along its end
        const u = 0.35 + 0.65 * (k / 8), sx = ox + (bx - ox) * u, sy = oy + (by - oy) * u, side = k % 2 ? 1 : -1, bl = between(14, 26) * (1.15 - u * 0.5);
        const ex = sx + side * bl * 0.9, ey = sy - bl * 0.45;
        ctx.strokeStyle = hsl(60, 22, 66); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        for (let f = 0; f < 9; f++) { const v = 0.3 + 0.7 * (f / 8); ctx.fillStyle = hsl(52, 40, between(86, 94)); ctx.beginPath(); ctx.arc(sx + (ex - sx) * v + between(-1.5, 1.5), sy + (ey - sy) * v + between(-1.5, 1.5), between(1.1, 1.7), 0, 6.283); ctx.fill(); }
      }
    }
  }
  return toTexture(c);
}

/** fern frond: thin rachis along x, rows of small rounded pinnae tapering to the tip */
function fernFrond(id = 21) {
  seed(id);
  const [c, ctx] = canvas(512, 128);
  ctx.strokeStyle = hsl(80, 35, 26); ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(500, 64); ctx.stroke();
  for (let x = 14; x < 495; x += 9) {
    const t = x / 512, len = 50 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 4;
    for (const side of [-1, 1]) {
      const l = between(26, 40) * (0.8 + 0.4 * t), hu = between(92, 120);
      for (let k = 0; k < 6; k++) { // each pinna: a row of tiny lobes
        const u = k / 6, px = x + len * 0.25 * u, py = 64 + side * len * u;
        leaf(ctx, px, py, 9 * (1 - u * 0.5) + 3, 4, side > 0 ? Math.PI * 0.75 : Math.PI * 0.25, hsl(hu - u * 14, between(38, 52) + u * 6, l + u * 3), null, true); // (each lobe modelled; the newer outer ones a little paler and yellower)
      }
    }
  }
  return toTexture(c);
}

/** big tropical leaf (banana / elephant ear): stem at the bottom, broad blade with side veins */
function bigLeaf(id = 22) {
  seed(id);
  const [c, ctx] = canvas(256, 512);
  ctx.strokeStyle = hsl(85, 35, 30); ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(128, 512); ctx.lineTo(128, 330); ctx.stroke();
  const g = ctx.createLinearGradient(0, 330, 0, 10);
  g.addColorStop(0, hsl(105, 45, 22)); g.addColorStop(1, hsl(95, 50, 36));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(128, 335);
  ctx.bezierCurveTo(250, 300, 250, 90, 128, 8);
  ctx.bezierCurveTo(6, 90, 6, 300, 128, 335);
  ctx.fill();
  // tears where the wind has split the blade
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) {
    const y = between(60, 300), side = rnd() < 0.5 ? -1 : 1;
    ctx.lineWidth = between(1.5, 3); ctx.beginPath(); ctx.moveTo(128 + side * 120, y - 20); ctx.lineTo(128 + side * between(40, 80), y); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  // the blade's own shape, from here on: everything below stays on it (the veins used to run past its edge)
  ctx.save(); ctx.globalCompositeOperation = 'source-atop';
  const vein = (y, side) => { ctx.beginPath(); ctx.moveTo(128, y + 10); ctx.quadraticCurveTo(128 + side * 50, y, 128 + side * 105, y - 18); };
  // between each pair of side veins the blade bulges a little: shaded just above a vein, lit just below the next
  for (let y = 40; y < 320; y += 14) for (const side of [-1, 1]) {
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,14,0,0.13)'; ctx.save(); ctx.translate(0, -3); vein(y, side); ctx.stroke(); ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(235,255,190,0.08)'; ctx.save(); ctx.translate(0, 5); vein(y, side); ctx.stroke(); ctx.restore();
  }
  // a sheen down one side of the midrib, darker toward the rim
  const sh = ctx.createLinearGradient(20, 0, 236, 0);
  sh.addColorStop(0, 'rgba(0,12,0,0.22)'); sh.addColorStop(0.3, 'rgba(0,12,0,0)'); sh.addColorStop(0.5, 'rgba(255,255,220,0.12)'); sh.addColorStop(0.62, 'rgba(255,255,220,0)'); sh.addColorStop(1, 'rgba(0,12,0,0.2)');
  ctx.fillStyle = sh; ctx.fillRect(0, 0, 256, 340);
  ctx.strokeStyle = hsl(75, 35, 52, 0.7); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(128, 335); ctx.lineTo(128, 14); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeStyle = hsl(80, 30, 45, 0.45);
  for (let y = 40; y < 320; y += 14) for (const side of [-1, 1]) { vein(y, side); ctx.stroke(); }
  ctx.restore();
  return toTexture(c);
}

/** bark: vertical fissures over a base colour; birch gets dark horizontal lenticels */
function bark({ base, dark, light, birch = false, rings = 0, plates = 0, scales = 0, id = 7 }) {
  seed(id);
  const [c, ctx] = canvas(128, 256);
  ctx.fillStyle = base; ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 128, y = rnd() * 256, h = between(10, 50);
    ctx.strokeStyle = rnd() < 0.5 ? dark : light;
    ctx.globalAlpha = between(0.15, 0.5);
    ctx.lineWidth = between(0.8, 2.5);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + between(-3, 3), y + h); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (plates) { // an old trunk's bark: ridges parted by deep furrows that wander, split and stop, the ridges broken
    // now and then across, each lit along one edge (the picture is also the bump map: this is its relief)
    for (let k = 0; k < plates; k++) {
      let x = (k + between(0.1, 0.9)) * (128 / plates), y = between(-40, 0);
      while (y < 256) { // a furrow in pieces: each runs a while, drifting, then breaks and starts again close by
        const len = between(24, 80), w = between(1.6, 3.8), drift = between(-0.08, 0.08);
        const seg = (dx) => { ctx.beginPath(); for (let t = 0; t <= len; t += 6) ctx.lineTo(x + dx + drift * t + 1.2 * Math.sin((y + t) * 0.09 + k), y + t); };
        for (const dx of [0, -128, 128]) { // (round the trunk: it tiles)
          ctx.strokeStyle = 'rgba(255,238,205,0.21)'; ctx.lineWidth = 1.3; ctx.save(); ctx.translate(w * 0.85, 0); seg(dx); ctx.stroke(); ctx.restore();
          ctx.strokeStyle = dark; ctx.globalAlpha = between(0.42, 0.68); ctx.lineWidth = w; seg(dx); ctx.stroke(); ctx.globalAlpha = 1;
        }
        x += drift * len + between(-3, 3); y += len + between(2, 10);
      }
    }
    for (let i = 0; i < plates * 3; i++) { // the cross breaks between plates
      const x = rnd() * 128, y = rnd() * 256, w = between(4, 10);
      ctx.strokeStyle = dark; ctx.globalAlpha = 0.45; ctx.lineWidth = between(1, 1.6);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + between(-2, 2)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (rings) { // a palm's trunk: the scars of fallen fronds ring it, each segment a little swollen under its ring
    // (a whole number of rings to the picture's height, and waves that come round to where they began: it tiles)
    const step = 256 / rings;
    for (let k = 0; k < rings; k++) {
      const y0 = k * step + between(-1.5, 1.5), p1 = rnd() * 6.283, p2 = rnd() * 6.283, p3 = rnd() * 6.283, a1 = between(0.3, 1.1), a2 = between(0.2, 0.6), a3 = between(0.1, 0.4);
      const wave = (x, off) => { const u = (x / 128) * 6.283; return y0 + off + a1 * Math.sin(u + p1) + a2 * Math.sin(u * 3 + p2) + a3 * Math.sin(u * 7 + p3); };
      const g = ctx.createLinearGradient(0, y0, 0, y0 + step);
      g.addColorStop(0, 'rgba(0,0,0,0.11)'); g.addColorStop(0.35, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(255,240,210,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.05)');
      ctx.fillStyle = g; ctx.fillRect(0, y0, 128, step);
      for (const [col, off, w, al] of [[dark, 0, 2.4, 0.44], [light, -1.8, 1.3, 0.5]]) {
        ctx.strokeStyle = col; ctx.globalAlpha = al; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(0, wave(0, off));
        for (let x = 4; x <= 128; x += 4) ctx.lineTo(x, wave(x, off));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  if (scales) { // a date palm's trunk: the stubs of old leaf bases, a lattice of overlapping diamonds round it, each a
    // little proud (lit along its top edge, a dark gap under it). Whole columns and rows to the picture: it tiles
    const cols = scales, rows = scales * 2, w = 128 / cols, h = 256 / rows;
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const cx = (q + (r % 2) * 0.5) * w + between(-1, 1), cy = (r + 0.5) * h + between(-1, 1);
      for (const dx of [0, -128, 128]) {
        const x = cx + dx, d = (k) => { ctx.beginPath(); ctx.moveTo(x - w * 0.55 * k, cy); ctx.lineTo(x, cy - h * 0.62 * k); ctx.lineTo(x + w * 0.55 * k, cy); ctx.lineTo(x, cy + h * 0.62 * k); ctx.closePath(); };
        ctx.globalAlpha = 0.5; ctx.strokeStyle = dark; ctx.lineWidth = 2.4; d(1); ctx.stroke(); // the gap round it
        ctx.globalAlpha = between(0.12, 0.3); ctx.fillStyle = rnd() < 0.5 ? light : dark; d(0.82); ctx.fill(); // its own face, lighter or darker
        ctx.globalAlpha = 0.45; ctx.strokeStyle = light; ctx.lineWidth = 1.2; // its top edge in the light
        ctx.beginPath(); ctx.moveTo(x - w * 0.45, cy - h * 0.08); ctx.lineTo(x, cy - h * 0.52); ctx.lineTo(x + w * 0.45, cy - h * 0.08); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  if (birch) {
    // the lenticels: thin dark lens-shaped dashes across the trunk, some faint, some near black, a few in short rows
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 128, y = rnd() * 256, w = between(6, 30), t = between(1.6, 4.4), l = between(8, 22);
      const dash = (cx) => { ctx.beginPath(); ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx + w / 2, y - t, cx + w, y); ctx.quadraticCurveTo(cx + w / 2, y + t * 0.8, cx, y); ctx.fill(); };
      ctx.fillStyle = hsl(30, 10, l, between(0.55, 0.95));
      dash(x); if (x + w > 128) dash(x - 128); // (round the trunk: it tiles)
      if (rnd() < 0.25) { ctx.fillStyle = hsl(30, 10, l + 6, 0.6); dash(x + w + between(2, 6)); }
    }
    // where twigs fell: black chevrons, rough and wider than tall
    for (let i = 0; i < 4; i++) {
      const x = between(14, 114), y = between(20, 236), w = between(8, 14), h = between(3, 5);
      ctx.fillStyle = hsl(28, 12, between(6, 12), 0.9);
      // a dark brow arched over the twig's stub, thick and rough at its ends
      ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        ctx.lineWidth = h * between(0.55, 0.9);
        ctx.beginPath(); ctx.moveTo(x - w * between(0.85, 1.05), y + h * between(0.3, 0.6)); ctx.quadraticCurveTo(x + between(-2, 2), y - h * between(0.7, 1), x + w * between(0.85, 1.05), y + h * between(0.3, 0.6)); ctx.stroke();
      }
      ctx.fillStyle = hsl(28, 14, 20, 0.9); ctx.beginPath(); ctx.ellipse(x, y + h * 0.55, w * 0.16, h * 0.28, 0, 0, 6.283); ctx.fill();
    }
    // a few papery curls lifting: a bright edge with its own little shadow under it
    for (let i = 0; i < 6; i++) {
      const x = rnd() * 128, y = rnd() * 256, w = between(10, 22);
      ctx.fillStyle = 'rgba(70,55,40,0.35)'; ctx.fillRect(x, y + 1.2, w, 1.4);
      ctx.fillStyle = 'rgba(255,252,240,0.8)'; ctx.fillRect(x, y, w, 1.2);
    }
  }
  return toTexture(c, true);
}

/** a clump of tapered, curving blades rising from the bottom edge */
export function blades({ size = 256, count = 80, hue = [72, 102], sat = [30, 52], light = [20, 44], dry = 0.12, minH = 0.45, w = 4, id = 9 }) {
  seed(id);
  const [c, ctx] = canvas(size, size);
  for (let i = 0; i < count; i++) {
    const x0 = between(0.08, 0.92) * size, h = between(minH, 0.98) * size, bend = between(-0.35, 0.35) * h, bw = between(0.6, 1.2) * w;
    const isDry = rnd() < dry;
    const col = isDry ? hsl(between(38, 52), between(30, 45), between(45, 62)) : hsl(between(hue[0], hue[1]), between(sat[0], sat[1]), between(light[0], light[1]));
    const g = ctx.createLinearGradient(0, size, 0, size - h);
    g.addColorStop(0, isDry ? hsl(40, 25, 30) : hsl(95, 40, 12));
    g.addColorStop(0.45, col);
    g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0 - bw, size);
    ctx.quadraticCurveTo(x0 - bw * 0.5 + bend * 0.3, size - h * 0.55, x0 + bend, size - h);
    ctx.quadraticCurveTo(x0 + bw * 0.5 + bend * 0.3, size - h * 0.55, x0 + bw, size);
    ctx.fill();
    if (bw > 1.4) { // its keel: a fine pale line up the middle catching the light, fading out before the tip
      const m = ctx.createLinearGradient(0, size, 0, size - h);
      m.addColorStop(0, 'rgba(255,255,220,0)'); m.addColorStop(0.35, isDry ? 'rgba(255,245,215,0.18)' : 'rgba(230,255,190,0.13)'); m.addColorStop(0.85, 'rgba(255,255,220,0)');
      ctx.strokeStyle = m; ctx.lineWidth = Math.max(0.6, bw * 0.28);
      ctx.beginPath(); ctx.moveTo(x0, size); ctx.quadraticCurveTo(x0 + bend * 0.3, size - h * 0.55, x0 + bend * 0.92, size - h * 0.92); ctx.stroke();
    }
  }
  return [c, ctx];
}

function grass() { return toTexture(blades({ id: 9 })[0]); }

function flowers() {
  const [c, ctx] = blades({ count: 26, light: [22, 36], w: 2, minH: 0.5, dry: 0, id: 10 });
  const colours = [[0, 0, 96], [50, 90, 62], [275, 50, 62], [330, 60, 72], [210, 60, 70]];
  seed(11);
  for (let i = 0; i < 22; i++) {
    const x = between(20, 236), y = between(20, 120), [h, sa, l] = colours[Math.floor(rnd() * colours.length)], r = between(3, 6);
    // its own stem down to the ground (they used to float over the grass), with a leaf or two
    const sx = x + between(-14, 14), sh = hsl(between(90, 110), between(30, 42), between(24, 34));
    ctx.strokeStyle = sh; ctx.lineWidth = between(0.9, 1.4); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y + r * 0.6); ctx.quadraticCurveTo(x + (sx - x) * 0.2, y + (256 - y) * 0.55, sx, 256); ctx.stroke();
    for (let k = 0, n = 1 + Math.floor(rnd() * 2); k < n; k++) {
      const t = between(0.35, 0.75), lx = x + (sx - x) * t * t, ly = y + (256 - y) * t, side = rnd() < 0.5 ? -1 : 1;
      leaf(ctx, lx, ly, between(7, 12), between(1.6, 2.6), side * between(0.6, 1.1), sh);
    }
    // petals that darken toward the heart and catch the light at their tips, then the heart with its rim
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * 6.283, px = x + Math.cos(a) * r * 0.8, py = y + Math.sin(a) * r * 0.8;
      const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
      g.addColorStop(0, hsl(h, sa, l * 0.78)); g.addColorStop(1, hsl(h, sa, Math.min(98, l * 1.08)));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r * 0.7, 0, 6.283); ctx.fill();
    }
    ctx.fillStyle = hsl(38, 85, 36);
    ctx.beginPath(); ctx.arc(x, y, r * 0.46, 0, 6.283); ctx.fill();
    ctx.fillStyle = hsl(48, 92, 54);
    ctx.beginPath(); ctx.arc(x - r * 0.06, y - r * 0.06, r * 0.34, 0, 6.283); ctx.fill();
  }
  return toTexture(c);
}

function reeds() {
  const [c, ctx] = blades({ size: 256, count: 34, hue: [70, 95], sat: [25, 40], light: [22, 38], w: 2.9, minH: 0.7, dry: 0.15, id: 12 }); // (stems a little stouter: 2.2 px ones came apart in dots close by)
  seed(13);
  for (let i = 0; i < 6; i++) { // cattail heads
    const x = between(30, 226), y = between(10, 50), l = between(18, 26), hw = between(3.6, 4.6);
    ctx.strokeStyle = hsl(60, 25, 30); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y + 28); ctx.lineTo(x + between(-6, 6), 256); ctx.stroke();
    // the thin spike above the head (where its pollen was), then the velvet head: round in the light, darker at
    // its sides, a soft sheen down the lit side, and now and then a split letting out a tuft of pale fluff
    ctx.strokeStyle = hsl(40, 30, 32); ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x + between(-0.8, 0.8), y - between(6, 11)); ctx.stroke();
    const g = ctx.createLinearGradient(x - hw, 0, x + hw, 0);
    g.addColorStop(0, hsl(24, 45, l * 0.62)); g.addColorStop(0.42, hsl(26, 45, l * 1.12)); g.addColorStop(0.62, hsl(25, 45, l)); g.addColorStop(1, hsl(22, 45, l * 0.58));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y + 14, hw, 14, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,200,0.14)'; ctx.beginPath(); ctx.ellipse(x - hw * 0.3, y + 13, hw * 0.25, 10, 0, 0, 6.283); ctx.fill();
    if (rnd() < 0.35) { // a split head: its seed fluff bursting out
      const fy = y + between(6, 20), side = rnd() < 0.5 ? -1 : 1;
      for (let k = 0; k < 7; k++) { ctx.fillStyle = hsl(38, 25, between(78, 90), 0.75); ctx.beginPath(); ctx.arc(x + side * (hw + between(0, 3)), fy + between(-4, 4), between(1, 2.2), 0, 6.283); ctx.fill(); }
    }
  }
  return toTexture(c);
}

/** silver grass (억새): straw-gold leaves low down, tall thin stems, and slender silky plumes nodding at the top */
export function silverGrass() {
  const [c, ctx] = blades({ size: 256, count: 26, hue: [36, 50], sat: [28, 42], light: [34, 54], w: 2.2, minH: 0.35, dry: 0.4, id: 23 });
  seed(24);
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x0 = between(50, 206), x1 = x0 + between(-18, 18), y1 = between(46, 86), nod = rnd() < 0.5 ? -1 : 1;
    ctx.strokeStyle = hsl(40, 26, between(50, 62)); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x0, 256); ctx.quadraticCurveTo((x0 + x1) / 2, y1 + 80, x1, y1); ctx.stroke();
    // the plume: many fine strands rising off the stem's top, arching over and hanging down one side
    for (let k = 0; k < 22; k++) {
      const up = between(14, 40), out = nod * between(3, 16), hang = between(6, 30);
      const sx = x1 + between(-2, 2), sy = y1 + between(0, 10);
      const g = ctx.createLinearGradient(sx, sy, sx + out, sy - up);
      g.addColorStop(0, hsl(16, 26, 64, 0.85));
      g.addColorStop(0.4, hsl(between(34, 42), between(18, 30), between(80, 88), 0.85));
      g.addColorStop(1, hsl(42, 18, 95, 0.6));
      ctx.strokeStyle = g; ctx.lineWidth = between(0.7, 1.3);
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + out * 0.2, sy - up, sx + out * 0.9, sy - up, sx + out * 1.2, sy - up + hang);
      ctx.stroke();
      // its silk: fine hairs off the strand's outer half, catching the light
      const bz = (t) => { const a = 1 - t; return [a * a * a * sx + 3 * a * a * t * (sx + out * 0.2) + 3 * a * t * t * (sx + out * 0.9) + t * t * t * (sx + out * 1.2), a * a * a * sy + 3 * a * a * t * (sy - up) + 3 * a * t * t * (sy - up) + t * t * t * (sy - up + hang)]; };
      ctx.lineWidth = 0.5;
      const hr = (q, j) => { const v = Math.sin(sx * 12.99 + sy * 78.23 + k * 3.7 + q * 9.1 + j * 1.3) * 43758.55; return v - Math.floor(v); }; // (its own numbers: the plumes stay where they were)
      for (let q = 0; q < 4; q++) {
        const t = 0.45 + q * 0.13, [hx, hy] = bz(t), hl = 2.5 + hr(q, 0) * 2.5, ha = (-2.4 + hr(q, 1) * 1.7) * (nod > 0 ? 1 : -1);
        ctx.strokeStyle = hsl(40, 15, 88 + hr(q, 2) * 8, 0.55);
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ha) * hl * nod, hy + Math.sin(Math.abs(ha)) * hl * 0.6); ctx.stroke();
      }
    }
  }
  return c;
}

/** fallen maple leaves lying every which way (seen from above), crimson to amber with a few brown ones */
export function fallenLeaves() {
  const [c, ctx] = canvas(256, 256);
  seed(31);
  const maple = (x, y, r, ang, fill, vein) => {
    const outline = () => {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) { // five pointed lobes
        const a = i / 40 * Math.PI * 2 - Math.PI / 2;
        const lobe = Math.pow(Math.abs(Math.cos(a * 2.5)), 0.7), notch = Math.abs(((a + Math.PI * 1.5) % (Math.PI * 2)) - Math.PI) < 0.45 ? 0.55 : 1;
        const rr = r * (0.42 + 0.58 * lobe) * notch;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
    };
    // its shade on the leaves it lies on (only there: the clear part stays clear)
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.translate(x + r * 0.12, y + r * 0.16); ctx.rotate(ang); outline(); ctx.fillStyle = 'rgba(20,8,0,0.08)'; ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    outline(); ctx.fillStyle = fill; ctx.fill();
    // a leaf that has curled a little as it dried: lit toward one edge, darker toward the other, browner at the rim
    ctx.save(); outline(); ctx.clip();
    const g = ctx.createLinearGradient(-r * 0.55, -r * 0.55, r * 0.55, r * 0.55);
    g.addColorStop(0, 'rgba(255,240,200,0.3)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,10,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
    outline(); ctx.strokeStyle = 'rgba(70,30,5,0.1)'; ctx.lineWidth = Math.max(0.8, r * 0.1); ctx.stroke();
    const hh = (k) => { const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.7) * 43758.5453; return v - Math.floor(v); }; // (its own numbers: the leaves' places stay as they were)
    if (hh(0) < 0.3) { ctx.fillStyle = 'rgba(70,35,10,0.18)'; ctx.beginPath(); ctx.arc((hh(1) - 0.5) * r * 0.8, (hh(2) - 0.5) * r * 0.8, r * (0.1 + hh(3) * 0.1), 0, 6.283); ctx.fill(); } // a dark spot
    ctx.restore();
    ctx.strokeStyle = vein; ctx.lineWidth = 0.8;
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 1.2566; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, r * 0.9); ctx.stroke(); // stem
    ctx.restore();
  };
  for (let i = 0; i < 70; i++) {
    const rad = Math.hypot(between(-1, 1), between(-1, 1)); // fewer toward the card's edge, so cards don't show as squares
    const a = rnd() * 6.283, d = between(0, 108) * Math.min(1, 0.4 + rad * 0.5);
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const pick = rnd();
    const [h, sa, l] = pick < 0.35 ? [between(0, 8), between(65, 80), between(32, 42)] // crimson
      : pick < 0.65 ? [between(12, 24), between(75, 88), between(42, 52)] // scarlet-orange
      : pick < 0.88 ? [between(30, 42), between(78, 90), between(48, 58)] // amber
      : [between(18, 28), between(35, 50), between(26, 34)]; // dry brown
    maple(x, y, between(9, 16), rnd() * 6.283, hsl(h, sa, l), hsl(h, sa, l - 12, 0.8));
  }
  return c;
}

/** the blossom hills' wildflower carpet seen from above (grass.js): a drift of small pastel blooms over a few leaves,
 *  pink, white, cream, lilac and apricot, thinning toward the card's edge so the cards don't show as squares */
export function flowerHeads() {
  const [c, ctx] = canvas(256, 256);
  seed(57);
  const at = () => { const a = rnd() * 6.283, d = between(0, 112) * Math.min(1, 0.45 + Math.hypot(between(-1, 1), between(-1, 1)) * 0.45); return [128 + Math.cos(a) * d, 128 + Math.sin(a) * d]; };
  for (let i = 0; i < 60; i++) { const [x, y] = at(); leaf(ctx, x, y, between(10, 18), between(4, 7), rnd() * 6.283, hsl(between(80, 100), between(40, 55), between(38, 50)), hsl(90, 40, 30, 0.6)); }
  const tones = [[335, 72, 80], [345, 65, 86], [330, 55, 74], [0, 0, 97], [50, 40, 94], [285, 45, 82]];
  for (let i = 0; i < 95; i++) {
    const [x, y] = at(), [h, sa, l] = tones[Math.floor(rnd() * tones.length)], r = between(6, 11), n = 5 + Math.floor(rnd() * 3), a0 = rnd() * 6.283;
    const hh = h + between(-6, 6), ll = l + between(-4, 3);
    const petals = () => { for (let k = 0; k < n; k++) { const a = a0 + (k / n) * 6.283; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.34, a, 0, 6.283); ctx.fill(); } };
    // the bloom's soft shade on the leaves and blooms under it (only there: the clear part stays clear)
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.translate(r * 0.14, r * 0.18); ctx.fillStyle = 'rgba(30,20,30,0.2)'; petals(); ctx.restore();
    // petals deeper toward the heart, paler at their tips
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.1);
    g.addColorStop(0, hsl(hh, Math.min(100, sa + 12), ll - 12)); g.addColorStop(0.55, hsl(hh, sa, ll)); g.addColorStop(1, hsl(hh, Math.max(0, sa - 8), Math.min(99, ll + 5)));
    ctx.fillStyle = g; petals();
    ctx.fillStyle = hsl(between(42, 52), 85, 62); ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(120,70,10,0.45)'; for (let k = 0; k < 5; k++) { const a = a0 + k * 1.2566; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15, r * 0.05, 0, 6.283); ctx.fill(); } // the stamens' tips
  }
  // the clear pixels take a soft leaf green (a canvas keeps them black, and seen from afar, its smaller mipmaps
  // would muddy every bloom toward brown): handed over as raw pixels, so that colour survives
  const im = ctx.getImageData(0, 0, 256, 256), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a < 1) { d[i] = d[i] * a + 150 * (1 - a); d[i + 1] = d[i + 1] * a + 180 * (1 - a); d[i + 2] = d[i + 2] * a + 110 * (1 - a); }
  }
  return im;
}

let cache = null;
/** all textures, painted once */
export function natureTextures() {
  if (cache) return cache;
  cache = {
    broad: leafCluster({ id: 1 }),
    birch: leafCluster({ id: 2, count: 400, len: [8, 13], width: 0.42, hue: [68, 92], sat: [38, 55], light: [28, 50], twig: 1.4 }),
    jungle: leafCluster({ id: 4, count: 85, len: [40, 62], width: 0.5, hue: [95, 125], sat: [40, 55], light: [16, 34], twig: 3 }),
    bush: leafCluster({ id: 8, count: 300, len: [10, 16], width: 0.45, hue: [85, 115], sat: [30, 48], light: [18, 36] }),
    pine: firSpray(),
    willow: willowStrands(),
    palm: palmFrond(),
    strap: strapTuft([10, 11].includes(new Date().getMonth())), // (the cabbage trees in flower in Nov and Dec)
    pohutukawa: pohutukawaSpray([11, 0].includes(new Date().getMonth())), // (in flower over the southern summer: Dec and Jan)
    fern: fernFrond(),
    bigleaf: bigLeaf(),
    barkBrown: bark({ base: hsl(28, 22, 26), dark: hsl(25, 25, 12), light: hsl(30, 15, 42), plates: 8, id: 7 }),
    barkBirch: bark({ base: hsl(45, 12, 84), dark: hsl(40, 8, 60), light: hsl(45, 10, 95), birch: true, id: 14 }),
    barkPalm: bark({ base: hsl(32, 22, 42), dark: hsl(28, 25, 24), light: hsl(35, 18, 58), rings: 12, id: 15 }),
    barkDate: bark({ base: hsl(30, 26, 38), dark: hsl(26, 28, 20), light: hsl(36, 22, 56), scales: 6, id: 16 }),
    grass: grass(),
    flowers: flowers(),
    reeds: reeds(),
  };
  return cache;
}
