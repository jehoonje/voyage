// What the people of the land wear and have that a hiker does not (folkParts.js puts them on): a beard, a moustache, a
// long coat, a fedora, an apron, a shawl, dungarees, a knot of hair at the nape, bare feet. Distance fields like
// parts.js, on the m body's heights, so the same worker bakes them (parts.js hands over any part whose kind starts 'fk').
import { smin, smax, cone, ellipsoid, roundBox, clamp } from './sculpt.js';

/** cloth lying over a surface f, `out` m proud of it, where mask is negative (solid down into the body, so it stays whole
 *  on the coarser grids too) */
const over = (f, out, mask) => (x, y, z) => smax(f(x, y, z) - out, mask(x, y, z), 0.003);
/** the front of a skirt's cone, hanging from the waist to `hem` */
const panel = (K, hem, r1, w) => {
  const k = K.seat[0] / 0.112;
  return (x, y, z) => smax(cone(x, y, z / 0.82, [0, 0.455, 0], [0, hem, 0], 0.13 * k, r1 * k) * 0.82, Math.max(Math.abs(x) - w - 0.02 * clamp((0.44 - y) * 5, 0, 1), 0.05 - z, y - 0.47, hem - y), 0.004);
};

/** kind, params, the body's kit K, and parts.js's own head and top: { sdf, box, cell, bones } */
export function folkShape(kind, p, K, { head, makeTop }) {
  switch (kind) {
    case 'fkBeard': { // short, along the jaw and up to the ears, the mouth left clear
      const sdf = (x, y, z) => {
        const ax = Math.abs(x), top = 0.955 + 0.35 * Math.max(0, ax - 0.075); // (the line it starts at: low by the mouth, up to the ears)
        const lip = Math.hypot(x / 1.5, y - 0.934) - 0.017;
        return smax(smax(head(x, y, z) - 0.0085 - 0.0022 * Math.sin(x * 210) * Math.sin(y * 190 + z * 60), Math.max(y - top, 0.868 - y, -0.005 - z), 0.012), -lip, 0.006);
      };
      return { sdf, box: [[-0.19, 0.84, -0.03], [0.19, 1.04, 0.2]], cell: 0.0036, bones: 'skull' };
    }
    case 'fkLongbeard': { // full, from ear to ear and down over the chest
      const sdf = (x, y, z) => {
        const ax = Math.abs(x), top = 0.955 + 0.35 * Math.max(0, ax - 0.075), lip = Math.hypot(x / 1.5, y - 0.934) - 0.017, curl = 0.0035 * Math.sin(x * 130 + y * 20) * Math.sin(y * 70 + z * 30);
        const jaw = smax(head(x, y, z) - 0.013 - curl, Math.max(y - top, 0.865 - y, -0.005 - z), 0.012);
        const fall = cone(x / 1.35, y, (z - 0.03) / 0.9, [0, 0.885, 0.1], [0, 0.7, 0.115], 0.072, 0.022) * 0.9 - curl;
        return smax(smin(jaw, fall, 0.03), -lip, 0.006);
      };
      return { sdf, box: [[-0.19, 0.64, -0.03], [0.19, 1.04, 0.25]], cell: 0.0042, bones: 'skull' };
    }
    case 'fkFringe': { // what is left of the hair: a band from ear to ear round the back
      const sdf = (x, y, z) => smax(head(x, y, z) - 0.014 - 0.003 * Math.sin(Math.atan2(x, z) * 26 + y * 50), Math.max(y - 1.075 - 0.02 * clamp(-z * 6, 0, 1), 0.955 - y, z - 0.03, 0.05 - Math.hypot(x, z)), 0.012);
      return { sdf, box: [[-0.21, 0.93, -0.21], [0.21, 1.12, 0.06]], cell: 0.0042, bones: 'skull' };
    }
    case 'fkScarf': { // wound twice round the neck, one end hanging in front
      const wind = (x, y, z, h, r) => { const q = Math.hypot(x / 1.12, (z - 0.012) / 0.98) - r; return Math.hypot(q, (y - h - 0.02 * (z < 0 ? 1 : -1) * Math.min(1, Math.abs(z) * 8)) / 1.15) - 0.029; };
      const sdf = (x, y, z) => {
        let d = smin(wind(x, y, z, 0.79, 0.1), wind(x, y, z, 0.83, 0.088), 0.01) + 0.0018 * Math.sin(Math.atan2(x, z) * 34);
        const end = smax(Math.abs(z - 0.135 - 0.02 * clamp((0.76 - y) * 5, 0, 1)) - 0.012, Math.max(Math.abs(x - 0.055 - 0.01 * Math.sin(y * 22)) - 0.036, y - 0.8, 0.585 + 0.006 * Math.sign(Math.sin(x * 420)) - y), 0.008);
        return smin(d, end, 0.012);
      };
      return { sdf, box: [[-0.17, 0.57, -0.14], [0.17, 0.89, 0.19]], cell: 0.0042, bones: 'top' };
    }
    case 'fkVest': case 'fkPockets': { // a vest of pockets over the top, open in front; and the pockets on it
      const f = makeTop({ ...p.g, loose: (p.g.loose ?? 0.022) + 0.007, hood: 'none', collar: false, crinkle: false, open: 0, hem: 0.4, short: false }, K);
      const body = (x, y, z) => Math.max(Math.abs(x) - 0.128 - 0.02 * clamp((0.62 - y) * 6, 0, 1), y - 0.725, 0.4 - y, z > 0 ? 0.026 - Math.abs(x) : -1);
      if (kind === 'fkVest') return { sdf: over(f, 0.007, body), box: [[-0.18, 0.38, -0.17], [0.18, 0.76, 0.18]], cell: 0.0044, bones: 'top' };
      const pk = (x, y) => { const ax = Math.abs(x); return Math.min(Math.max(Math.abs(ax - 0.078) - 0.032, Math.abs(y - 0.475) - 0.036), Math.max(Math.abs(ax - 0.074) - 0.025, Math.abs(y - 0.6) - 0.028)); };
      return { sdf: over(f, 0.0185, (x, y, z) => Math.max(pk(x, y), 0.02 - z)), box: [[-0.14, 0.42, 0.02], [0.14, 0.65, 0.2]], cell: 0.0038, bones: 'top' };
    }
    case 'fkTash': // a moustache: two full wings from under the nose, turned up a little at the ends
      return { sdf: (x, y, z) => { const ax = Math.abs(x); return smin(cone(ax, y, z, [0.006, 0.953, 0.186], [0.04, 0.945, 0.177], 0.0105, 0.0095), cone(ax, y, z, [0.04, 0.945, 0.177], [0.062, 0.957, 0.166], 0.0095, 0.004), 0.008); },
        box: [[-0.08, 0.92, 0.14], [0.08, 0.985, 0.21]], cell: 0.0026, bones: 'skull' };
    case 'fkBun': { // a low knot at the nape, wound round, with a pin through it
      const c = [0, 0.985, -0.196];
      return { sdf: (x, y, z) => smin(ellipsoid(x, y, z, c, [0.058, 0.05, 0.046]) - 0.0035 * Math.sin(Math.atan2(y - c[1], x) * 2 + Math.hypot(x, y - c[1]) * 150), cone(x, y, z, [0, 1.02, -0.16], c, 0.05, 0.035), 0.02),
        box: [[-0.09, 0.9, -0.27], [0.09, 1.09, -0.1]], cell: 0.0042, bones: 'skull' };
    }
    case 'fkPin': return { sdf: (x, y, z) => cone(x, y, z, [-0.085, 0.995, -0.205], [0.085, 0.978, -0.205], 0.0052, 0.0042), box: [[-0.1, 0.96, -0.225], [0.1, 1.01, -0.185]], cell: 0.0024, bones: 'skull' };
    case 'fkBand': { // the ribbon round a hat's crown
      const crown = p.straw ? strawCrown : fedoraCrown;
      return { sdf: (x, y, z) => smax(Math.abs(crown(x, y, z) - 0.002) - 0.0035, Math.abs(y - 1.158) - 0.016, 0.003), box: [[-0.22, 1.13, -0.24], [0.22, 1.19, 0.21]], cell: 0.0034, bones: 'skull' };
    }
    case 'fkCoat': { // a coat's long skirts: from under the jacket down to the shins, open down the front
      const k = K.seat[0] / 0.112, hem = p.hem ?? 0.15;
      const sdf = (x, y, z) => {
        let d = cone(x, y, z / 0.84, [0, 0.47, 0], [0, hem, 0], 0.142 * k, 0.182 * k) * 0.84;
        d -= 0.0035 * Math.sin(Math.atan2(x, z) * 8) * clamp((0.42 - y) * 8, 0, 1);
        d = smax(Math.abs(d) - 0.0105, Math.max(hem - y, y - 0.475), 0.006);
        return smax(d, -Math.max(Math.abs(x) - 0.016 - 0.07 * clamp((0.46 - y) / 0.3, 0, 1), 0.02 - z), 0.005);
      };
      return { sdf, box: [[-0.24, hem - 0.02, -0.21], [0.24, 0.5, 0.21]], cell: 0.0048, bones: 'longskirt' };
    }
    case 'fkBib': case 'fkStraps': { // the front of an apron or dungarees over the top, and what holds it up
      const f = makeTop(p.g, K), w = p.w ?? 0.075, y1 = p.y1 ?? 0.65;
      if (kind === 'fkBib') return { sdf: over(f, 0.0095, (x, y, z) => Math.max(Math.abs(x) - w - 0.03 * clamp((0.5 - y) * 6, 0, 1), y - y1, 0.385 - y, 0.012 - z)), box: [[-0.15, 0.37, 0], [0.15, y1 + 0.02, 0.18]], cell: 0.0042, bones: 'top' };
      const sx = w - 0.014;
      return { sdf: over(f, 0.0105, (x, y, z) => { const c = p.neck ? Math.max(0.048, sx - Math.max(0, y - y1) * 0.5) : sx - (z < 0 ? 0.35 * Math.max(0, 0.7 - y) : 0); return Math.max(Math.abs(Math.abs(x) - c) - 0.0125, (z > 0 ? y1 - 0.02 : p.neck ? 0.7 : 0.42) - y); }),
        box: [[-0.14, 0.4, -0.17], [0.14, 0.83, 0.18]], cell: 0.0036, bones: 'top' };
    }
    case 'fkApron': return { sdf: panel(K, p.hem ?? 0.24, p.r ?? 0.165, 0.112), box: [[-0.17, (p.hem ?? 0.24) - 0.02, 0], [0.17, 0.49, 0.2]], cell: 0.0044, bones: p.long ? 'longskirt' : 'skirt' };
    case 'fkShawl': { // over the shoulders and the upper arms, its two ends crossed and hanging in front
      const f = makeTop({ ...p.g, loose: (p.g.loose ?? 0.022) + 0.012, sleeve: (p.g.sleeve ?? 0.014) + 0.016, hood: 'none', collar: false, crinkle: false, open: 0, short: false, hem: 0.36 }, K);
      const sdf = (x, y, z) => {
        const back = 0.545 - 0.09 * clamp(1 - Math.abs(x) / 0.16, 0, 1), front = 0.6 + 0.12 * clamp(1 - Math.abs(x) / 0.1, 0, 1);
        const low = z < 0 ? back : back + (front - back) * clamp(z / 0.05, 0, 1);
        let d = smax(f(x, y, z), Math.max(low - y - 0.004 * Math.sin(x * 260), y - 0.742), 0.006);
        for (const s of [-1, 1]) d = smin(d, cone(x, y, z, [s * 0.05, 0.7, 0.1], [-s * 0.012, 0.6, 0.128], 0.02, 0.016), 0.012); // the ends
        return d;
      };
      return { sdf, box: [[-0.26, 0.42, -0.17], [0.26, 0.78, 0.19]], cell: 0.0046, bones: 'top' };
    }
    case 'fkFeet': { // bare feet, toes and all
      const one = (x, y, z, a, s) => {
        const c = a[0] * 1.04;
        let d = smin(cone(x, y, z, [a[0], 0.1, -0.004], [a[0], 0.034, -0.004], 0.021, 0.03), ellipsoid(x, y, z, [c, 0.024, 0.045], [0.037, 0.024, 0.07]), 0.03);
        for (let i = 0; i < 5; i++) d = smin(d, ellipsoid(x, y, z, [c - s * (0.026 - i * 0.0128), 0.013, 0.114 - i * i * 0.0021], [0.0095 - (i ? 0.002 : -0.001), 0.011, 0.015]), 0.005);
        return smax(d, -y, 0.004);
      };
      return { sdf: (x, y, z) => Math.min(one(x, y, z, K.L0.an, -1), one(x, y, z, K.L1.an, 1)), box: [[-0.14, -0.01, -0.06], [0.14, 0.13, 0.15]], cell: 0.0036, bones: 'feet' };
    }
  }
  throw new Error('unknown part ' + kind);
}

/** a fedora: a pinched crown with a dent along its top, and a brim dipped at the front */
const fedoraCrown = (x, y, z) => {
  const pinch = 0.026 * clamp((y - 1.19) / 0.08, 0, 1) * clamp((z + 0.02) / 0.12, 0, 1);
  let d = smax(cone(x, y, z / 1.06, [0, 1.1, -0.018], [0, 1.25, -0.012], 0.19, 0.152 - pinch) * 1.0, Math.max(1.128 - y, y - 1.276), 0.03);
  return smax(d, -ellipsoid(x, y, z, [0, 1.292, -0.01], [0.034, 0.03, 0.12]), 0.02);
};
export const fedora = (x, y, z) => {
  const r = Math.hypot(x, (z + 0.015) / 1.08), h = 1.133 + 0.03 * clamp((Math.abs(x) - 0.12) / 0.14, 0, 1) - 0.035 * clamp((z - 0.12) / 0.18, 0, 1);
  return smin(fedoraCrown(x, y, z), smax(Math.abs(y - h) - 0.0055, Math.max(r - 0.285, 0.15 - r), 0.005), 0.012);
};
/** a straw hat: a round crown and a broad brim that dips a little all round */
const strawCrown = (x, y, z) => smax(cone(x, y, z / 1.06, [0, 1.1, -0.018], [0, 1.225, -0.014], 0.188, 0.158), Math.max(1.128 - y, y - 1.25), 0.045);
export const straw = (x, y, z) => {
  const q = Math.hypot(x, (z + 0.015) / 1.04), a = Math.atan2(x, z), h = 1.142 - 0.05 * clamp((q - 0.17) / 0.17, 0, 1) ** 1.4 + 0.007 * Math.sin(a * 3 + 1);
  return smin(strawCrown(x, y, z), smax(Math.abs(y - h) - 0.0062 - 0.0012 * Math.sin(q * 300), Math.max(q - 0.335, 0.15 - q), 0.005), 0.014);
};
