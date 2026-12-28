// Signposts: a post with a board; the text (and who wrote it) is painted onto a canvas texture.
import * as THREE from 'three';

const postGeo = new THREE.BoxGeometry(0.1, 1.35, 0.1).translate(0, 0.67, 0);
const boardGeo = new THREE.BoxGeometry(1.3, 0.68, 0.05); // big enough to read from a few steps off
const postMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2c });

/** wrap to at most 3 lines that fit the board */
function wrap(ctx, text, max) {
  const words = text.split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= max) cur = t;
    else { if (cur) lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  // a single long word (no spaces, e.g. Korean without spaces) is broken by characters
  return lines.flatMap((l) => {
    if (ctx.measureText(l).width <= max) return [l];
    const out = []; let s = '';
    for (const ch of l) { if (ctx.measureText(s + ch).width > max) { out.push(s); s = ch; } else s += ch; }
    return s ? [...out, s] : out;
  }).slice(0, 3);
}

function boardTexture(text, by) {
  // drawn large and sharp: pale planed wood, the words in dark ink as big as fit in three lines, with a pale edge
  // round every letter so they stand off the grain (and read in the shade)
  const W = 1024, H = 536;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const wood = c.createLinearGradient(0, 0, 0, H); wood.addColorStop(0, '#d8b57f'); wood.addColorStop(1, '#c49a62');
  c.fillStyle = wood; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(110,70,35,.18)'; c.lineWidth = 3;
  for (let y = 30; y < H; y += 46) { c.beginPath(); c.moveTo(0, y + Math.sin(y) * 4); c.bezierCurveTo(W * 0.3, y - 6, W * 0.68, y + 7, W, y); c.stroke(); }
  c.strokeStyle = 'rgba(80,48,20,.55)'; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const fontAt = (px) => `800 ${px}px "Noto Sans KR", "Apple SD Gothic Neo", system-ui, sans-serif`;
  let size = 112, lines = [];
  for (; size >= 54; size -= 6) { c.font = fontAt(size); lines = wrap(c, text, W - 90); if (lines.length * size * 1.18 <= H - 130) break; }
  c.font = fontAt(size);
  const lh = size * 1.18, top = (H - 70) / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => {
    const y = top + i * lh;
    c.lineWidth = size * 0.16; c.strokeStyle = 'rgba(255,246,226,.85)'; c.strokeText(l, W / 2, y);
    c.fillStyle = '#24130a'; c.fillText(l, W / 2, y);
  });
  c.font = '600 40px "Noto Sans KR", system-ui, sans-serif'; c.fillStyle = 'rgba(48,26,10,.78)';
  c.fillText('— ' + by, W / 2, H - 52);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

/** hide(s): a sign not to put up for you (someone you blocked, one you reported); words(t): what may be shown of
 *  someone's words (safety.js, clean.js) */
export function createSigns(scene, { hide = () => false, words = (t) => t } = {}) {
  const signs = new Map(); // id → sign
  return {
    get list() { return [...signs.values()]; },
    has: (id) => signs.has(id),
    /** s: { id, x, y, z, face, text, ownerName, mine } */
    add(s) {
      if (signs.has(s.id)) return signs.get(s.id);
      if (!s.mine && hide(s)) return null;
      const g = new THREE.Group();
      g.position.set(s.x, s.y - 0.05, s.z); g.rotation.y = s.face || 0;
      const post = new THREE.Mesh(postGeo, postMat); post.castShadow = true;
      const tex = s.mine ? boardTexture(s.text, s.ownerName || 'someone') : boardTexture(words(s.text) || '···', words(s.ownerName || 'someone') || '···');
      // a little light of its own, so the words still read in shade and at dusk
      const face = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32 }), edge = new THREE.MeshLambertMaterial({ color: 0x7a5532 });
      const board = new THREE.Mesh(boardGeo, [edge, edge, edge, edge, face, face]);
      board.position.set(0, 1.2, 0.06); board.castShadow = true;
      g.add(post, board); scene.add(g);
      const o = { ...s, g, tex, mats: [face, edge] };
      // Someone else's sign comes in from far off: its board is handed to the graphics card as a picture made ready
      // off the page's thread (an ImageBitmap) and shown once that is done, a moment later. Handed over as a canvas,
      // the first frame it came into view stopped while the whole 1024×536 board was read back and copied (about
      // a sixth of a second for two of them on a phone). The same picture either way. (Your own sign: at once, as before.)
      if (!s.mine && typeof createImageBitmap === 'function') {
        board.visible = false;
        createImageBitmap(tex.image).then((bm) => {
          if (signs.get(s.id) !== o) { bm.close && bm.close(); return; } // (taken down meanwhile)
          tex.image = bm; tex.flipY = false; tex.repeat.set(1, -1); tex.offset.set(0, 1); // (a bitmap is not flipped on the way in: turned by its coordinates instead)
          tex.needsUpdate = true; o.bitmap = bm; board.visible = true;
        }, () => { board.visible = true; }); // (no bitmap: the canvas, as before)
      }
      signs.set(s.id, o);
      return o;
    },
    remove(id) {
      const o = signs.get(id); if (!o) return;
      scene.remove(o.g); o.tex.dispose(); o.mats.forEach((m) => m.dispose()); if (o.bitmap && o.bitmap.close) o.bitmap.close();
      signs.delete(id);
    },
    /** the nearest sign within r */
    nearest(x, z, r) {
      let best = null, bd = r * r;
      for (const o of signs.values()) { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; best = o; } }
      return best;
    },
    /** take down the ones that are now not to be shown (after a block or a report) */
    recheck() { for (const o of [...signs.values()]) if (!o.mine && hide(o)) this.remove(o.id); },
    /** drop signs far away (they're loaded again when you come back) */
    prune(x, z, R) { for (const o of [...signs.values()]) if ((o.x - x) ** 2 + (o.z - z) ** 2 > R * R) this.remove(o.id); },
  };
}
