// Dressing one of the people of the land (folk.js) beyond what the wardrobe has: x = { marks: [...], add: [...],
// barefoot, frown, scale, wide } over an ordinary look. The parts are swapped or added in the list the character is
// built from (character.js apply); marks are drawn on the face's own decal, so they cost no shapes at all.
import * as THREE from 'three';
import { TOPS, BOTTOMS } from './parts.js';


/** list: [{ kind, params, mat }] for the look s, changed in place. M: { cloth, plain, skin(marks) } */
export function dressFolk(list, s, x, M) {
  const body = s.body, has = (k) => (x.add || []).includes(k), g = TOPS[s.top].g;
  const add = (kind, params, mat) => list.push({ kind, params: { ...params, body }, mat });
  const drop = (...kinds) => { for (let i = list.length - 1; i >= 0; i--) if (kinds.includes(list[i].kind)) list.splice(i, 1); };
  if (x.marks && x.marks.length) for (const p of list) if (p.kind === 'head') p.mat = () => M.skin(x.marks.join(','));
  if (has('fedora')) {
    for (const p of list) if (p.kind === 'hair') p.params = { ...p.params, hat: 'fedora' };
    drop('hat');
    add('hat', { hat: 'fedora' }, () => M.cloth(x.hatColor ?? 0x4a4038, 'fleece', 22));
    add('fkBand', {}, () => M.cloth(0x1f1a17, 'cotton', 30));
  }
  if (has('straw')) { // (hair flattened under it as under a fedora)
    for (const p of list) if (p.kind === 'hair') p.params = { ...p.params, hat: 'straw' };
    drop('hat'); add('hat', { hat: 'straw' }, () => M.cloth(0xe0c078, 'knit', 26)); add('fkBand', { straw: true }, () => M.cloth(x.hatColor ?? 0xb04a5a, 'cotton', 30));
  }
  if (s.hat === 'pombeanie') for (const p of list) if (p.kind === 'hat' || p.kind === 'hair') p.params = { ...p.params, hat: 'pomhigh' }; // (their eyes to be seen)
  if (has('bald')) { drop('hair'); if (x.fringe) add('fkFringe', {}, () => M.plain(s.hairColor)); }
  if (has('longbeard')) add('fkLongbeard', {}, () => M.plain(s.hairColor));
  if (has('pockets')) { const g2 = g.inner ? { loose: 0.01, hood: 'none', collar: false, hem: 0.42 } : g; add('fkVest', { g: g2 }, () => M.cloth(x.vest ?? 0x8a7a50, 'canvas', 22)); add('fkPockets', { g: g2 }, () => M.cloth(x.vest2 ?? 0x6f6340, 'canvas', 22)); }
  if (has('scarf')) add('fkScarf', {}, () => M.cloth(x.scarf ?? 0xc84a4a, 'knit', 16));
  if (has('coat')) add('fkCoat', { hem: x.hem ?? 0.15 }, () => M.cloth(s.topColor, g.tex || 'canvas', 22));
  if (has('beard')) add('fkBeard', {}, () => M.plain(s.hairColor));
  if (has('tash')) add('fkTash', {}, () => M.plain(s.hairColor));
  if (has('lowbun')) { add('fkBun', {}, () => M.plain(s.hairColor)); add('fkPin', {}, () => M.plain(0x6a3a22)); }
  if (has('apron')) {
    const c = x.apron ?? 0xe4d9c0, tex = x.apronTex || 'canvas', skirt = BOTTOMS[s.bottom].g.type === 'skirt', long = skirt && (BOTTOMS[s.bottom].g.s || {}).hem < 0.2;
    add('fkBib', { g, w: 0.07, y1: 0.645 }, () => M.cloth(c, tex, 22)); add('fkStraps', { g, w: 0.07, y1: 0.645, neck: true }, () => M.cloth(c, tex, 22));
    add('fkApron', { hem: long ? 0.2 : 0.25, r: long ? 0.178 : 0.16, long }, () => M.cloth(c, tex, 22));
  }
  if (has('dungarees')) {
    const tex = BOTTOMS[s.bottom].tex || 'denim', q = g.inner ? { loose: 0.008, hood: 'none', collar: false, hem: 0.425, sleeve: 0.008 } : g; // (under an open jacket: over the shirt)
    add('fkBib', { g: q, w: 0.074, y1: 0.63 }, () => M.cloth(s.bottomColor, tex, 20)); add('fkStraps', { g: q, w: 0.074, y1: 0.63 }, () => M.cloth(s.bottomColor, tex, 20));
  }
  if (has('shawl')) add('fkShawl', { g }, () => M.cloth(x.shawl ?? 0x8a5a5a, 'knit', 16));
  if (x.barefoot) { drop('shoes', 'soles', 'socks'); add('fkFeet', {}, () => M.skin('')); }
}

/** what rides on the face as it is (rigid on the head): glasses, a turned-down mouth */
export function folkFace(face, s, x, { toon, plain }) {
  const has = (k) => (x.add || []).includes(k);
  if (has('glasses')) {
    const low = x.glassesLow ? 0.026 : 0, wire = plain(x.wire ?? 0x2a2622), y = 1.026 - low, z = 0.168 + low * 0.55, bar = (a, b, r) => {
      const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), wire);
      m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); face.add(m);
    };
    for (const sd of [-1, 1]) {
      const R = x.square ? 0.036 : 0.04, rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.0036, 6, x.square ? 4 : 26), wire);
      rim.position.set(sd * 0.061, y, z); rim.rotation.set(0, sd * 0.16, 0); if (x.square) { rim.geometry.rotateZ(Math.PI / 4); rim.scale.set(1.35, 1, 1); } face.add(rim);
      bar([sd * 0.1, y + 0.004, z - 0.008], [sd * 0.172, 1.03, 0.02], 0.0028);
    }
    bar([-0.022, y + 0.004, z + 0.004], [0.022, y + 0.004, z + 0.004], 0.0032);
  }
  // the mouth: turned up or down, lying on the face, and an open one that shows while they speak
  const was = face.getObjectByName('mouth'); if (was) was.visible = false;
  const lip = new THREE.MeshBasicMaterial({ color: 0x7a3428 }), arc = new THREE.Mesh(x.frown ? new THREE.TorusGeometry(0.025, 0.0038, 6, 18, Math.PI * 0.62).rotateZ(Math.PI * 0.19) : new THREE.TorusGeometry(0.024, 0.0038, 6, 18, Math.PI * 0.72).rotateZ(Math.PI + 0.36), lip);
  arc.position.set(0.004, x.frown ? 0.896 : 0.932, x.frown ? 0.1665 : 0.1795); arc.rotation.x = x.frown ? 0.32 : 0.4; if ((has('beard') || has('longbeard'))) arc.position.set(0, 0.948, 0.184); face.add(arc);
  const open = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 10).scale(1, 1, 0.42), new THREE.MeshBasicMaterial({ color: 0x4a1c16 }));
  open.position.set(0.002, (has('beard') || has('longbeard')) ? 0.934 : 0.918, 0.1665); open.visible = false; face.add(open);
  return { arc, open };
}

/** marks on the face's decal (256 px over the face: x −.16 … .16, y .84 … 1.16 from the bottom up). g: its 2D context */
export function drawMarks(g, marks) {
  const X = (x) => ((x + 0.16) / 0.32) * 256, Y = (y) => (1 - (y - 0.84) / 0.32) * 256;
  const soft = (x, y, r, c, a, sx = 1) => { g.save(); g.translate(X(x), Y(y)); g.scale(sx, 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.55, `rgba(${c},${a * 0.7})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); };
  const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1])); g.quadraticCurveTo(X(pts[1][0]), Y(pts[1][1]), X(pts[2][0]), Y(pts[2][1])); g.stroke(); };
  for (const m of marks) {
    const deep = m === 'W2';
    if (m === 'W1' || deep) { // crow's feet, the folds by the mouth; deeper: the forehead and under the eyes too
      const ink = `rgba(110,55,35,${deep ? 0.5 : 0.34})`, w = deep ? 2.4 : 1.8;
      for (const s of [-1, 1]) {
        for (const k of [-1, 0, 1]) line([[s * 0.106, 1.026 + k * 0.008], [s * 0.118, 1.026 + k * 0.014], [s * 0.128, 1.026 + k * 0.022]], w, ink);
        line([[s * 0.036, 0.968], [s * 0.056, 0.95], [s * 0.056, 0.92]], w, ink);
        if (deep) { line([[s * 0.03, 0.99], [s * 0.062, 0.976], [s * 0.096, 0.992]], w * 0.9, ink); line([[s * 0.012, 1.1], [s * 0.008, 1.09], [s * 0.012, 1.078]], w, ink); }
      }
      if (deep) for (const y of [1.128, 1.146]) line([[-0.07, y], [0, y + 0.007], [0.07, y]], w, ink);
    }
    if (m === 'SB') { soft(0, 0.995, 46, '196,72,46', 0.34, 2); soft(0, 0.985, 16, '206,70,48', 0.4); }
    if (m === 'DE') for (const s of [-1, 1]) soft(s * 0.061, 0.985, 18, '84,58,96', 0.5, 1.6);
    if (m === 'SU') { let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; soft(0, 0.9, 40, '70,62,60', 0.22, 2); g.fillStyle = 'rgba(48,40,38,.42)'; for (let i = 0; i < 260; i++) { const a = (r() - 0.5) * 2, y = 0.862 + r() * (0.055 + 0.06 * Math.abs(a)); if (Math.hypot(a * 0.13 / 1.6, y - 0.93) < 0.016) continue; g.fillRect(X(a * 0.13), Y(y), 1.5, 1.5); } }
    if (m === 'ST') for (const [x, y, r, a] of [[-0.09, 0.96, 17, 0.5], [-0.07, 0.945, 10, 0.4], [0.1, 1.075, 13, 0.4], [0.018, 0.99, 7, 0.45]]) soft(x, y, r, '38,32,30', a, 1.4);
    if (m === 'MD') for (const [x, y, r] of [[0.092, 0.955, 13], [0.075, 0.938, 8], [0.108, 0.975, 6], [-0.1, 0.985, 6]]) soft(x, y, r, '104,70,40', 0.85, 1.2);
    if (m === 'MK') for (const s of [-1, 1]) soft(s * 0.061, 1.035, 44, '255,236,214', 0.28, 1.15); // (paler where the goggles sit)
    if (m === 'SC') { line([[-0.105, 1.0], [-0.09, 0.97], [-0.086, 0.935]], 3.2, 'rgba(150,84,70,.62)'); line([[-0.103, 1.0], [-0.088, 0.97], [-0.084, 0.935]], 1.2, 'rgba(250,214,196,.6)'); for (const y of [0.985, 0.962]) line([[-0.108, y], [-0.095, y - 0.003], [-0.083, y - 0.004]], 1.2, 'rgba(150,84,70,.45)'); }
    if (m === 'PT') for (const [x, y, r, c, a] of [[-0.085, 0.965, 9, '232,118,44', 0.9], [-0.072, 0.978, 5, '232,118,44', 0.9], [0.098, 1.0, 7, '42,140,170', 0.85], [0.082, 0.945, 5, '244,239,226', 0.95], [0.012, 0.985, 6, '232,118,44', 0.75], [-0.1, 1.075, 5, '244,239,226', 0.9]]) soft(x, y, r, c, a, 1.15);
    if (m === 'PL') { g.save(); g.translate(X(0.088), Y(0.968)); g.rotate(-0.5); g.fillStyle = '#e9c9a0'; g.strokeStyle = 'rgba(120,80,50,.5)'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(-19, -7, 38, 14, 6); g.fill(); g.stroke(); g.fillStyle = '#f7ead6'; g.fillRect(-7, -6, 14, 12); g.restore(); }
  }
}
