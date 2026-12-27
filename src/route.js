// The way on foot from here to a place (goals.js: the arrow of the early goals). Whoever is new cannot climb a gorge's wall or
// come up out of a river just anywhere, so the arrow does not simply point across them: it goes round by the bridges, the
// paths up and the gentle slopes. A search over the ground in squares, done a little at a time (step), so no frame waits
// for it. Pure: tools/route-test.mjs.
export const CELL = 5, STEEP = 0.85, WALL = 1.15, LOOK = 70, FAR_OUT = 26000; // m a square; rise per m that is still a walk; m: how far ahead one is led; squares looked at before the nearest way found will do
const RUN = 4.8, SWIM = 2.5, WET = -1;

/** land: { h(x, z), slick(x, z) (snow underfoot that slips on half the slope), bridges: [{ ax, az, bx, bz, L }] } */
export function createRoute(land, from, to) {
  const X0 = to.x, Z0 = to.z, cellOf = (x, z) => [Math.round((x - X0) / CELL), Math.round((z - Z0) / CELL)], id = (i, j) => (i + 4096) * 8192 + j + 4096;
  const N = new Map(), heap = []; // id → { i, j, h, t, back, done }
  const node = (i, j) => { const k = id(i, j); let n = N.get(k); if (!n) { const x = X0 + i * CELL, z = Z0 + j * CELL; N.set(k, (n = { k, i, j, x, z, h: Math.max(land.h(x, z), WET), t: Infinity, f: Infinity, back: null, done: false })); } return n; };
  const push = (n) => { heap.push(n); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p].f <= heap[c].f) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { let m = c; const l = 2 * c + 1; if (l < heap.length && heap[l].f < heap[m].f) m = l; if (l + 1 < heap.length && heap[l + 1].f < heap[m].f) m = l + 1; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const left = (n) => Math.hypot(n.i, n.j) * CELL / RUN;
  const links = new Map(); // over a bridge: from the square before one end to the one past the other
  for (const b of land.bridges || []) { const dx = (b.bx - b.ax) / b.L, dz = (b.bz - b.az) / b.L, A = cellOf(b.ax - dx * 3, b.az - dz * 3), B = cellOf(b.bx + dx * 3, b.bz + dz * 3); for (const [p, q] of [[A, B], [B, A]]) { const k = id(...p); if (!links.has(k)) links.set(k, []); const fwd = p === A, via = []; for (let u = -3; u <= b.L + 3; u += (b.L + 6) / Math.ceil((b.L + 6) / 4)) { const w = fwd ? u : b.L - u; via.push({ x: b.ax + dx * w, z: b.az + dz * w }); } links.get(k).push({ to: q, L: b.L + 6, via }); } }
  const s = node(...cellOf(from.x, from.z)); s.t = 0; s.f = left(s); push(s); let best = s, seen = 0, path = null;
  const reach = (n, m, t, via = null) => { if (t < m.t - 1e-6) { m.t = t; m.back = n; m.via = via; m.f = t + left(m); push(m); } };
  function finish(n, whole) { path = []; for (let q = n; q; q = q.back) { path.push({ x: q.x, z: q.z }); if (q.via) path.push(...[...q.via].reverse()); } path.reverse(); if (whole) path.push({ x: X0, z: Z0 }); path.whole = whole; }
  return {
    /** a while longer: n squares more. True once there is a way (path; path.whole: all the way there) */
    step(n = 60) {
      while (!path && n-- > 0) {
        if (!heap.length || seen >= FAR_OUT) { finish(best, false); break; }
        const c = pop(); if (c.done) continue; c.done = true; seen++; if (left(c) < left(best)) best = c;
        if (Math.abs(c.i) <= 1 && Math.abs(c.j) <= 1) { finish(c, true); break; }
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue; const m = node(c.i + di, c.j + dj); if (m.done) continue; const l = Math.hypot(di, dj) * CELL;
          if (m.h <= WET) { if (c.h - m.h < l * STEEP * 1.3) reach(c, m, c.t + l / SWIM); continue; }
          const g = (m.h - c.h) / l, lim = land.slick && land.slick(m.x, m.z) ? STEEP * 0.55 : STEEP; if (Math.abs(g) > lim) continue;
          const mid = Math.max(land.h((m.x + c.x) / 2, (m.z + c.z) / 2), WET); if (Math.abs(mid - c.h) > l * 0.5 * STEEP * 1.25 || Math.abs(m.h - mid) > l * 0.5 * STEEP * 1.25) continue; // (no wall or ditch between the two)
          if (Math.abs(g) > 0.3 || Math.abs(mid - (c.h + m.h) / 2) > 0.7) { const q = (u) => Math.max(land.h(c.x + (m.x - c.x) * u, c.z + (m.z - c.z) * u), WET), a = q(0.25), b = q(0.75), most = l * 0.25 * WALL; if (Math.abs(a - c.h) > most || Math.abs(mid - a) > most || Math.abs(b - mid) > most || Math.abs(m.h - b) > most) continue; }
          reach(c, m, c.t + (l / RUN) * (1 + Math.max(0, g) * 1.3));
        }
        const over = links.get(c.k); if (over) for (const o of over) reach(c, node(...o.to), c.t + o.L / RUN, o.via);
      }
      return !!path;
    },
    get path() { return path; }, get seen() { return seen; },
  };
}

/** can one walk straight from a to b? (over a bridge too: deck(x, z) is its height there, or null) */
export function straight(land, a, b) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 1.4); const hAt = (x, z) => { const d = land.deck ? land.deck(x, z) : null; return Math.max(land.h(x, z), d ?? -1e9); };
  let was = hAt(a.x, a.z); if (was < WET) return false;
  for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, h = hAt(x, z); if (h < WET || Math.abs(h - was) > (L / n) * (land.slick && land.slick(x, z) ? STEEP * 0.6 : STEEP) * 1.2) return false; was = h; }
  return true;
}
/** how far off the way p is, and the point of it to make for now: as far ahead as one can walk to straight, up to LOOK m */
export function ahead(land, path, p) {
  let k = 0, off = Infinity, at = path[0]; // the bit of the way (from point k to the next) that is nearest, and where on it
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (l * l))), x = a.x + dx * u, z = a.z + dz * u, d = Math.hypot(x - p.x, z - p.z);
    if (d <= off) { off = d; k = i; const on = Math.min(1, u + 2 / l); at = { x: a.x + dx * on, z: a.z + dz * on }; }
  }
  let to = -1, run = 0; const end = path.length - 1;
  for (let i = k + 1, c = 0; i <= end; i++) { run += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z); if (run > LOOK && to > 0) break; if (i !== end && ++c % 3 !== 1) continue; if (!straight(land, p, path[i])) break; to = i; }
  if (to < 0) { if (off > 1.6) return { off, i: k, x: at.x, z: at.z, last: false }; to = Math.min(k + 1, end); } // (nowhere straight to: back on to the way first, or on along it)
  return { off, i: to, x: path[to].x, z: path[to].z, last: to === end };
}
