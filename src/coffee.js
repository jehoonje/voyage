// Hand-drip coffee at the campfire, brewed the way it is really done, in 3D on a wooden board by the fire.
//
//   1. Grind   choose the grind (fine · medium · coarse) and 15 g of grounds fall into the paper filter
//   2. Heat    the gooseneck kettle sits on the grate; the fire flares and dies and the thermometer's needle swings
//              with it: catch it between 90 and 96 °C (a timing game, one tap)
//   3. Brew    on a scale with its own timer: tare it, start the timer (their buttons blink in turn), then hold the
//              kettle grip on the right and move it to pour: 30–45 g to bloom (the scale warns past 40 g), wait 30–45 s
//              (a ring counts it), then slow circles inside the dashed ring on the bed (not on the paper) up to 250 g
//              (1:16.7), and wait for it to run through. The finger never covers the dripper, so the stream shows.
//   4. Cup     the dripper comes off, and the cup is judged as a barista would: extraction yield and strength
//              (TDS) against the brewing chart's ideal box, from the grind, the water's heat, the bloom, how
//              evenly you poured, how much ran down the paper, and the total time
//
// Water behaves as in a cone: the grounds soak up about twice their weight before anything drips; the bed lets
// water through faster the higher it stands over it, slower for a fine grind; poured too high it runs over.
// The brew clock runs three times as fast as real time (a 3-minute brew takes a minute). Touch, mouse and keys.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const CLOCK = 3;                         // brew seconds per real second
const DOSE = 15, TARGET = 250;           // g of coffee, g of water (1:16.7)
const ABSORB = 2 * DOSE;                 // what the grounds hold back
const POUR_GPS = 5.2;                    // g per brew-second at a steady pour
const KETTLE_MAX = 340;                  // what the kettle holds
const BASE_MASS = 467.4;                 // server + dripper + paper on the scale
const GRIND = {
  fine: { label: 'Fine', drain: 0.2, ext: 1.6, size: 0.6 },
  medium: { label: 'Medium', drain: 0.3, ext: 0, size: 1 },
  coarse: { label: 'Coarse', drain: 0.48, ext: -1.9, size: 1.5 },
};
const EY_BOX = [18, 22], TDS_BOX = [1.15, 1.45];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/* ----------------------------- the props' measurements (metres; the board's top is y = 0) ----------------------------- */
const SCALE = { x: 0.04, z: 0.03, w: 0.17, d: 0.2, h: 0.024 };
const SERVER = { y: SCALE.h, h: 0.105 };
const DRIP = { y: SERVER.y + SERVER.h, base: 0.006, h: 0.078, rTip: 0.012, rTop: 0.057 };
DRIP.inBot = DRIP.y + DRIP.base + 0.002;             // the inside's lowest point
DRIP.rim = DRIP.inBot + DRIP.h;                       // and its brim
const rIn = (y) => DRIP.rTip + (DRIP.rTop - DRIP.rTip) * clamp((y - DRIP.inBot) / DRIP.h, 0, 1.2);
const GRATE = { x: -0.21, z: -0.01, y: 0.055 };
// grams (= cm³) held in the cone up to height y, and back
const VOL = [];
{
  let v = 0;
  for (let i = 0; i <= 200; i++) {
    const y = DRIP.inBot + (DRIP.h * 1.12) * (i / 200);
    if (i) { const r = rIn(y - DRIP.h * 1.12 / 400); v += Math.PI * r * r * (DRIP.h * 1.12 / 200) * 1e6; }
    VOL.push([y, v]);
  }
}
const yOfVol = (g) => { for (let i = 1; i < VOL.length; i++) if (VOL[i][1] >= g) { const [y0, v0] = VOL[i - 1], [y1, v1] = VOL[i]; return y0 + (y1 - y0) * (g - v0) / Math.max(1e-6, v1 - v0); } return VOL[VOL.length - 1][0]; };
const CAP = VOL.find(([y]) => y >= DRIP.rim)[1];       // brim-full

/* ----------------------------- textures drawn here ----------------------------- */
function canvasTex(w, h, paint, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
function woodTex() {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#7a4f2e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { // the grain: long wavy lines
      const y = rnd() * h, a = 0.05 + rnd() * 0.12;
      g.strokeStyle = rnd() < 0.5 ? `rgba(60,33,16,${a})` : `rgba(160,110,70,${a})`;
      g.lineWidth = 0.6 + rnd() * 2.2; g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.006 + i) * 6 + Math.sin(x * 0.03 + i * 3) * 1.5);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) { const x = rnd() * w, y = rnd() * h; const r = g.createRadialGradient(x, y, 2, x, y, 26); r.addColorStop(0, 'rgba(50,26,12,.55)'); r.addColorStop(1, 'rgba(50,26,12,0)'); g.fillStyle = r; g.beginPath(); g.ellipse(x, y, 40, 14, 0, 0, 7); g.fill(); }
    // the planks' seams
    g.fillStyle = 'rgba(30,16,8,.6)'; for (let k = 1; k < 3; k++) g.fillRect(0, (k * h) / 3 - 1, w, 2);
  });
}
function groundsTex(wet) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = wet ? '#2b1a10' : '#6a4529'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = rnd();
      g.fillStyle = wet ? `rgba(${70 + v * 50},${40 + v * 30},${20 + v * 18},.6)` : `rgba(${110 + v * 70},${70 + v * 45},${40 + v * 30},.7)`;
      const s = 0.8 + rnd() * 2.2; g.fillRect(rnd() * w, rnd() * h, s, s);
    }
  });
}
function cremaTex() {
  return canvasTex(256, 256, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    r.addColorStop(0, '#5a2f14'); r.addColorStop(0.8, '#3d1e0c'); r.addColorStop(1, '#2a1408');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(190,130,80,${0.08 + rnd() * 0.2})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 2, 0, 7); g.fill(); }
  });
}
function foamTex() {
  return canvasTex(256, 256, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(196,140,90,.95)'); r.addColorStop(0.7, 'rgba(150,95,55,.9)'); r.addColorStop(1, 'rgba(110,66,36,.9)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(235,205,160,${0.15 + rnd() * 0.35})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 2.6, 0, 7); g.fill(); }
  });
}
function softDot(color, inner = 0.05) {
  return canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, w * inner, w / 2, w / 2, w / 2);
    r.addColorStop(0, color); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
}
function flameTex() {
  return canvasTex(128, 256, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h * 0.72, 4, w / 2, h * 0.6, h * 0.5);
    r.addColorStop(0, 'rgba(255,240,190,1)'); r.addColorStop(0.25, 'rgba(255,170,60,.95)'); r.addColorStop(0.6, 'rgba(220,70,20,.55)'); r.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = r; g.beginPath(); g.moveTo(w / 2, 0); g.bezierCurveTo(w, h * 0.45, w * 0.95, h, w / 2, h); g.bezierCurveTo(w * 0.05, h, 0, h * 0.45, w / 2, 0); g.fill();
  });
}

/* ----------------------------- shapes ----------------------------- */
/** a tube whose radius goes from r0 to r1 along the curve */
function taperTube(curve, segs, radial, r0, r1) {
  const fr = curve.computeFrenetFrames(segs, false), pos = [], nor = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPointAt(t), r = mix(r0, r1, t), N = fr.normals[i], B = fr.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, cx = Math.cos(a), sx = Math.sin(a);
      const n = new THREE.Vector3().addScaledVector(N, cx).addScaledVector(B, sx);
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r); nor.push(n.x, n.y, n.z);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** a rounded box (a soft slab: the scale) */
function roundBox(w, h, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 3, curveSegments: 10 });
  g.rotateX(-Math.PI / 2); g.translate(0, 0.002, 0);
  return g;
}

/** onDrink(result) when Drink is tapped (the game shows it drunk, then does the cup's good itself) — without it,
 *  onDone({ stars, notes: [..], effect, temp, time }) straight away; onClose() when the game is put away */
export function createCoffee({ tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s), onDone = () => {}, onDrink = null, onClose = () => {} } = {}) {
  if (typeof document === 'undefined') return { open() {}, close() {}, get active() { return false; }, get state() { return null; }, tick() {}, press() {}, takeOff() {} };
  const root = document.createElement('div');
  root.id = 'coffee'; root.hidden = true;
  root.innerHTML = `<div class="cf-card" role="dialog" aria-label="${tt('Hand-drip coffee')}">
      <div class="cf-head"><b class="cf-title"></b><span class="cf-hint"></span><small class="cf-recipe"></small></div>
      <div class="cf-stage"><canvas class="cf-cv" aria-hidden="true"></canvas><canvas class="cf-hud" aria-hidden="true"></canvas></div>
      <div class="cf-foot">
        <span class="cf-steps"><i></i><i></i><i></i><i></i></span>
        <span class="cf-tools"><button type="button" class="cf-tare"></button><button type="button" class="cf-timer"></button></span>
        <span class="cf-acts"></span>
      </div>
      <div class="cf-done" hidden><div class="cf-stars"></div><b class="cf-taste"></b><canvas class="cf-chart" width="440" height="300" aria-hidden="true"></canvas><small class="cf-nums"></small><small class="cf-eff"></small><button type="button" class="cf-drink"></button></div>
      <button type="button" class="cf-x close-x" aria-label="${tt('Close')}">✕</button>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cv = $('.cf-cv'), hud = $('.cf-hud');

  /* ============================= the 3D scene (built the first time it opens) ============================= */
  let R = null; // { renderer, scene, camera, parts… }
  function build() {
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0a0c);
    scene.fog = new THREE.Fog(0x0d0a0c, 1.2, 2.6);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pm.dispose();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 6);

    // light: the fire, low and warm from the left; a cool night fill; a soft key from above front
    const fire = new THREE.PointLight(0xff8a3d, 1.4, 1.6, 1.6); fire.position.set(GRATE.x, 0.08, GRATE.z + 0.02); scene.add(fire);
    const key = new THREE.DirectionalLight(0xfff1e0, 1.25); key.position.set(0.35, 0.9, 0.6); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8aa0ff, 0.45); rim.position.set(-0.4, 0.5, -0.8); scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x3a3a55, 0x2a1a10, 0.5));

    // the board
    const wood = woodTex(); wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.4), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.72, metalness: 0 }));
    board.position.set(-0.06, -0.015, 0); scene.add(board);
    // far behind: the camp in the dark, a few warm out-of-focus glows
    const bokeh = softDot('rgba(255,170,90,.55)', 0.2);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokeh, transparent: true, depthWrite: false, opacity: 0.25 + rnd() * 0.35, fog: false }));
      s.position.set(-0.9 + rnd() * 1.8, 0.05 + rnd() * 0.45, -1.4 - rnd() * 0.6); s.scale.setScalar(0.06 + rnd() * 0.12); scene.add(s);
    }
    // contact shadows (soft dark ovals under each thing)
    const shadowTex = softDot('rgba(0,0,0,.75)', 0.25);
    const shadow = (x, z, w, d, o = 0.8) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: o })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.0008, z); scene.add(m); return m; };
    shadow(SCALE.x, SCALE.z, SCALE.w * 1.35, SCALE.d * 1.3, 0.75);

    /* --- the scale: soft black slab, a rubber top, an LCD and two buttons --- */
    const scaleG = new THREE.Group(); scaleG.position.set(SCALE.x, 0, SCALE.z); scene.add(scaleG);
    const slab = new THREE.Mesh(roundBox(SCALE.w, SCALE.h, SCALE.d, 0.014), new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.78, metalness: 0, envMapIntensity: 0.25 }));
    scaleG.add(slab);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.0016, 48), new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.95, envMapIntensity: 0.3 }));
    pad.position.set(0, SCALE.h + 0.0008, -0.012); scaleG.add(pad);
    const lcdC = document.createElement('canvas'); lcdC.width = 512; lcdC.height = 160;
    const lcdTex = new THREE.CanvasTexture(lcdC); lcdTex.colorSpace = THREE.SRGBColorSpace;
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.096, 0.03), new THREE.MeshBasicMaterial({ map: lcdTex, toneMapped: false }));
    lcd.rotation.x = -Math.PI / 2; lcd.position.set(0, SCALE.h + 0.0012, SCALE.d / 2 - 0.022); scaleG.add(lcd);
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x2c2d30, roughness: 0.6 });
    const mkBtn = (x, label) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.009, 0.003, 32), btnMat.clone());
      b.position.set(x, SCALE.h + 0.0015, SCALE.d / 2 - 0.022); scaleG.add(b);
      const tex = canvasTex(128, 128, (g) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 128, 128); g.fillStyle = '#cfd2d6'; g.font = '700 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 64, 66); });
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.016), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
      t.rotation.x = -Math.PI / 2; t.position.set(x, SCALE.h + 0.0032, SCALE.d / 2 - 0.022); scaleG.add(t);
      return b;
    };
    const btnTare = mkBtn(-0.064, 'T'), btnTime = mkBtn(0.064, '▶');

    /* --- the glass server, and the coffee in it --- */
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
    const sx = SCALE.x, sz = SCALE.z - 0.012;
    const server = new THREE.Mesh(lathe([[0, 0], [0.044, 0], [0.048, 0.004], [0.05, 0.02], [0.05, 0.07], [0.046, 0.095], [0.043, 0.102], [0.044, SERVER.h]]), glass);
    server.position.set(sx, SERVER.y, sz); server.renderOrder = 3; scene.add(server);
    const coffeeMat = new THREE.MeshPhysicalMaterial({ color: 0x0f0502, roughness: 0.2, transparent: true, opacity: 0.97, clearcoat: 0.8, envMapIntensity: 0.3 });
    const brew = new THREE.Mesh(new THREE.CylinderGeometry(0.0475, 0.0435, 1, 48), coffeeMat);
    brew.position.set(sx, SERVER.y, sz); brew.visible = false; brew.renderOrder = 2; scene.add(brew);
    const crema = new THREE.Mesh(new THREE.CircleGeometry(0.047, 48), new THREE.MeshPhysicalMaterial({ map: cremaTex(), roughness: 0.12, clearcoat: 1 }));
    crema.rotation.x = -Math.PI / 2; crema.visible = false; crema.renderOrder = 2; scene.add(crema);

    /* --- the ceramic dripper, its paper, the bed of grounds and the water over it --- */
    const dripG = new THREE.Group(); dripG.position.set(sx, 0, sz); scene.add(dripG);
    const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: 0.22, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.06, DRIP.base, 64), ceramic);
    base.position.y = DRIP.y + DRIP.base / 2; dripG.add(base);
    const wall = 0.0045;
    const cone = new THREE.Mesh(lathe([
      [DRIP.rTip + wall, DRIP.y + DRIP.base], [DRIP.rTop + wall, DRIP.rim - 0.002], [DRIP.rTop + wall + 0.004, DRIP.rim], [DRIP.rTop + 0.001, DRIP.rim + 0.0015],
      [DRIP.rTop, DRIP.rim], [DRIP.rTip, DRIP.inBot],
    ], 72), ceramic);
    dripG.add(cone);
    // the spiral ribs on the outside a V60 is known by, in relief
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10, y = DRIP.y + DRIP.base + 0.004 + t * (DRIP.h - 0.008), r = rIn(y) + wall + 0.0012, a = a0 + t * 0.9; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
      const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0012, 5), ceramic); dripG.add(rib);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0055, 12, 28, Math.PI * 1.15), ceramic);
    handle.position.set(-0.066, DRIP.y + 0.05, 0); handle.rotation.set(0, 0, Math.PI * 0.42); dripG.add(handle);
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf5efe2, roughness: 0.95, side: THREE.DoubleSide });
    const paperPts = []; for (let k = 0; k <= 14; k++) { const y = DRIP.inBot + 0.002 + (DRIP.h + 0.012) * (k / 14); paperPts.push([Math.max(0.003, rIn(y) - 0.0015), y]); }
    const paper = new THREE.Mesh(lathe(paperPts, 64), paperMat); dripG.add(paper);
    const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.012, DRIP.h + 0.01), paperMat);
    seam.position.set(0.02, DRIP.inBot + DRIP.h * 0.55, -0.028); seam.rotation.set(-0.55, 0.9, 0); dripG.add(seam);
    const dryTex = groundsTex(false), wetTex = groundsTex(true);
    const bedMat = new THREE.MeshStandardMaterial({ map: dryTex, roughness: 1 });
    const bed = new THREE.Mesh(new THREE.CircleGeometry(1, 64), bedMat);
    bed.rotation.x = -Math.PI / 2; bed.visible = false; dripG.add(bed);
    const slurryMat = new THREE.MeshPhysicalMaterial({ map: foamTex(), color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.88, clearcoat: 1 });
    const slurry = new THREE.Mesh(new THREE.CircleGeometry(1, 64), slurryMat);
    slurry.rotation.x = -Math.PI / 2; slurry.visible = false; dripG.add(slurry);
    // bloom bubbles: little domes that rise and pop
    const bubGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const bubMat = new THREE.MeshPhysicalMaterial({ color: 0xb98a5c, roughness: 0.2, transparent: true, opacity: 0.85, clearcoat: 1 });
    const bubbles = new THREE.InstancedMesh(bubGeo, bubMat, 40); bubbles.count = 0; dripG.add(bubbles);
    const bubs = [];
    // where to pour: a dashed ring on the bed (inside it the water goes through the coffee; outside, down the paper)
    const guide = new THREE.Group(); guide.visible = false; guide.rotation.x = -Math.PI / 2; dripG.add(guide);
    const guideMat = new THREE.MeshBasicMaterial({ color: 0xffc04a, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const guideDark = new THREE.MeshBasicMaterial({ color: 0x1a0d05, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 20; i++) { // amber dashes on a dark edge, so they read on dry grounds and on pale foam alike
      const a = (i / 20) * Math.PI * 2, l = (Math.PI * 2 / 20) * 0.55;
      const under = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.05, 3, 1, a - 0.03, l + 0.06), guideDark); under.renderOrder = 4; guide.add(under);
      const dash = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.01, 3, 1, a, l), guideMat); dash.position.z = 0.0004; dash.renderOrder = 5; guide.add(dash);
    }

    /* --- the gooseneck kettle --- */
    const steel = new THREE.MeshStandardMaterial({ color: 0xd2d5da, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.55, metalness: 0.1 });
    const kettle = new THREE.Group(); scene.add(kettle);
    const body = new THREE.Mesh(lathe([[0, 0], [0.05, 0], [0.057, 0.006], [0.06, 0.03], [0.058, 0.06], [0.05, 0.085], [0.036, 0.1], [0.03, 0.104]], 64), steel);
    kettle.add(body);
    const lid = new THREE.Mesh(lathe([[0.031, 0.103], [0.03, 0.109], [0.022, 0.114], [0, 0.116]], 48), steel); kettle.add(lid);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.008, 16, 12), new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.5 }));
    knob.position.y = 0.121; kettle.add(knob);
    const spoutCurve = new THREE.CatmullRomCurve3([[0.05, 0.016, 0], [0.085, 0.024, 0], [0.11, 0.055, 0], [0.126, 0.1, 0], [0.142, 0.128, 0], [0.16, 0.131, 0], [0.172, 0.124, 0]].map((p) => new THREE.Vector3(...p)));
    kettle.add(new THREE.Mesh(taperTube(spoutCurve, 48, 14, 0.0085, 0.0032), steel));
    const tip = new THREE.Object3D(); tip.position.copy(spoutCurve.getPointAt(1)); kettle.add(tip);
    const tipDir = spoutCurve.getTangentAt(1).clone(); // the way water leaves the spout (in the kettle's frame)
    const handleCurve = new THREE.CatmullRomCurve3([[-0.05, 0.088, 0], [-0.082, 0.098, 0], [-0.1, 0.07, 0], [-0.094, 0.035, 0], [-0.058, 0.02, 0]].map((p) => new THREE.Vector3(...p)));
    kettle.add(new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 24, 0.0068, 10), dark));
    // the thermometer through the lid, its dial turned to you
    const dialC = document.createElement('canvas'); dialC.width = dialC.height = 256;
    const dialTex = new THREE.CanvasTexture(dialC); dialTex.colorSpace = THREE.SRGBColorSpace;
    const dial = new THREE.Group(); dial.position.set(0.012, 0.13, 0.014); kettle.add(dial);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.03, 8), steel); stem.position.y = -0.012; dial.add(stem);
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.006, 40), steel); bezel.rotation.x = Math.PI / 2; dial.add(bezel);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.0145, 40), new THREE.MeshBasicMaterial({ map: dialTex, toneMapped: false })); face.position.z = 0.0031; dial.add(face);
    const kShadow = shadow(GRATE.x, GRATE.z, 0.16, 0.14, 0.5);

    /* --- the grate over the fire, and the flames --- */
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.7, metalness: 0.6 });
    const grate = new THREE.Group(); grate.position.set(GRATE.x, 0, GRATE.z); scene.add(grate);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.004, 8, 40), iron); ring.rotation.x = Math.PI / 2; ring.position.y = GRATE.y; grate.add(ring);
    for (let i = -2; i <= 2; i++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.136, 6), iron); bar.rotation.z = Math.PI / 2; bar.position.set(0, GRATE.y, i * 0.026); grate.add(bar); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, GRATE.y, 6), iron); leg.position.set(Math.cos(a) * 0.066, GRATE.y / 2, Math.sin(a) * 0.066); grate.add(leg); }
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), new THREE.MeshBasicMaterial({ map: softDot('rgba(255,110,30,.95)', 0.1), transparent: true, depthWrite: false, toneMapped: false }));
    coals.rotation.x = -Math.PI / 2; coals.position.y = 0.002; grate.add(coals);
    for (let i = 0; i < 6; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.09, 8), new THREE.MeshStandardMaterial({ color: 0x3b2516, roughness: 0.9 })); const a = (i / 6) * Math.PI; lg.rotation.set(Math.PI / 2, 0, a); lg.position.set(0, 0.008, 0); grate.add(lg); }
    const fl = flameTex(), flames = [];
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fl, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      s.userData = { x: (rnd() - 0.5) * 0.06, z: (rnd() - 0.5) * 0.05, ph: rnd() * 10, k: 0.7 + rnd() * 0.5 };
      grate.add(s); flames.push(s);
    }

    /* --- water: the stream from the spout, its splash, the drips under the dripper, steam --- */
    const waterMat = new THREE.MeshPhysicalMaterial({ color: 0xdbe9f2, roughness: 0.02, transparent: true, opacity: 0.72, clearcoat: 1, envMapIntensity: 2 });
    const stream = new THREE.Mesh(new THREE.BufferGeometry(), waterMat); stream.visible = false; scene.add(stream);
    const splash = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: 0xe8d2b8, transparent: true, opacity: 0.5, depthWrite: false }));
    splash.rotation.x = Math.PI / 2; splash.visible = false; scene.add(splash);
    const dropMat = new THREE.MeshPhysicalMaterial({ color: 0x4a240e, roughness: 0.05, transparent: true, opacity: 0.9, clearcoat: 1 });
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), dropMat, 24); drops.count = 0; scene.add(drops);
    const dripStream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), dropMat); dripStream.visible = false; scene.add(dripStream);
    const steamTex = softDot('rgba(255,255,255,.55)', 0.0), steam = [];
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 })); s.userData = { life: 0 }; scene.add(s); steam.push(s); }
    // grounds falling into the filter (the grind step)
    const fallGeo = new THREE.BoxGeometry(1, 1, 1), fallMat = new THREE.MeshStandardMaterial({ color: 0x6a4529, roughness: 1 });
    const falls = new THREE.InstancedMesh(fallGeo, fallMat, 90); falls.count = 0; scene.add(falls);

    R = { renderer, scene, camera, fire, kettle, tip, tipDir, dial, dialC, dialTex, lcdC, lcdTex, btnTare, btnTime, brew, crema, dripG, bed, bedMat, dryTex, wetTex, slurry, bubbles, bubs, guide, stream, splash, drops, dripStream, steam, falls, flames, coals, kShadow, sx, sz, camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), corr: new THREE.Vector2() };
  }

  /* ============================= state ============================= */
  let st = null, raf = 0, last = 0, pressing = false, audio = null;
  const aim = new THREE.Vector2(0, 0);   // where the spout is over the bed (metres from the dripper's axis)
  const aimWant = new THREE.Vector2(0, 0);
  function fresh() {
    return {
      step: 'grind', t: 0, grind: null, groundsIn: 0,
      temp: 79, tempOff: 0, phase: -Math.PI / 2, caught: -1, kettleAt: 0,
      water: 0, absorbed: 0, free: 0, server: 0, flow: 0, poured: false,
      tare: 0, timerOn: false, timer: 0, brewT: 0, firstPour: -1, segs: [], segOn: false,
      bypassG: 0, evenG: 0, spin: 0, prevAng: null, overflow: 0, overNow: false, swell: 0, wetness: 0,
      drawdown: 0, free0: 1, endT: 0, lift: 0, result: null, cam: 'grind',
    };
  }
  const mass = () => BASE_MASS + st.groundsIn * DOSE + st.water;   // what is on the scale
  const reading = () => {
    let g = mass() - st.tare;
    if (st.flow > 0.05) g += Math.sin(st.t * 40) * 0.25 * st.flow; // the stream's push makes it flicker
    return g;
  };

  /* ---------- sound: water from the gooseneck (filtered noise) ---------- */
  function water(on) {
    try {
      if (!audio) {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
        const gn = ac.createGain(); gn.gain.value = 0;
        src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start();
        audio = { ac, gn, bp };
      }
      if (audio.ac.state !== 'running') audio.ac.resume();
      audio.gn.gain.setTargetAtTime(on ? 0.06 : 0, audio.ac.currentTime, 0.06);
    } catch { audio = null; }
  }

  /* ============================= the steps and the words ============================= */
  function say(title, hint) {
    $('.cf-title').textContent = tt(title); $('.cf-hint').textContent = tt(hint);
    const n = { grind: 0, heat: 1, brew: 2, drain: 2, lift: 3, done: 4 }[st.step];
    root.querySelectorAll('.cf-steps i').forEach((el, i) => { el.classList.toggle('on', i === n); el.classList.toggle('past', i < n); });
  }
  function acts(list) { // the step's own buttons: [[label, fn, primary?]]
    const box = $('.cf-acts'); box.innerHTML = '';
    for (const [label, fn, primary] of list) { const b = document.createElement('button'); b.type = 'button'; b.className = primary ? 'cf-act' : 'cf-act ghost'; b.textContent = tt(label); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); box.appendChild(b); }
  }
  function tools(on) {
    $('.cf-tools').hidden = !on;
    $('.cf-tare').textContent = tt('Tare');
    $('.cf-timer').textContent = st.timerOn ? tt('Stop') : st.timer > 0 ? tt('Reset') : tt('Timer ▶');
  }
  function go(step) {
    st.step = step; st.t = 0;
    if (step === 'grind') {
      say('Grind the beans', 'Choose a grind: finer drains slower and pulls more out; coarser runs through quicker');
      acts(Object.entries(GRIND).map(([k, v]) => [v.label, () => chooseGrind(k), k === 'medium']));
      tools(false); st.cam = 'grind';
    } else if (step === 'heat') {
      say('Heat the water', 'Tap when the needle is in the green');
      acts([['Now!', takeOff, true]]); tools(false); st.cam = 'heat';
    } else if (step === 'brew') {
      acts([]); tools(true); st.cam = 'pour'; hintBrew();
    }
  }
  function chooseGrind(k) { if (st.step !== 'grind' || st.grind) return; st.grind = k; acts([]); }
  /** the heat's timing game: the needle is caught where it is, and the kettle comes off the fire at that */
  function takeOff() {
    if (!st || st.step !== 'heat' || st.caught >= 0) return;
    st.tempOff = st.temp; st.caught = 0; acts([]);
    const T = st.tempOff;
    say(T >= 90 && T <= 96 ? 'Just right' : T > 96 ? 'Too hot' : 'A little cool', `${Math.round(T)} °C`);
  }
  function tare() { if (!st || st.step === 'done') return; st.tare = mass(); press3d(R && R.btnTare); tools(st.step === 'brew' || st.step === 'drain'); }
  function timerBtn() {
    if (!st || st.step === 'done') return;
    if (st.timerOn) st.timerOn = false; else if (st.timer > 0) st.timer = 0; else st.timerOn = true;
    press3d(R && R.btnTime); tools(st.step === 'brew' || st.step === 'drain');
  }
  function press3d(b) { if (b) { b.userData.pressT = 0.18; } }
  let lastHint = '';
  function hintBrew() {
    let h;
    const n = st.segs.length - (st.segOn ? 1 : 0); // pours finished
    const tared = Math.abs(st.tare - (BASE_MASS + DOSE)) < 1;
    if (st.step === 'drain') h = ['Drawing down', 'Let the last of the water run through'];
    else if (!n && !st.segOn) h = tared || st.timerOn ? (st.timerOn ? ['Bloom', 'Hold the kettle on the right to pour · 30–45 g, then let go'] : ['Bloom', 'Start the timer, then hold to pour 30–45 g']) : ['Ready the scale', 'Tap the blinking buttons: tare, then the timer'];
    else if (st.segOn && n === 0) h = ['Bloom', 'Wet all the grounds · about 30–45 g, then let go'];
    else if (n === 1 && !st.segOn) h = ['Let it bloom', 'Wait until the ring turns green'];
    else h = ['Pour', 'Move the kettle in circles inside the ring · up to 250 g'];
    const key = h.join('|');
    if (key !== lastHint) { lastHint = key; say(h[0], h[1]); }
  }

  /* ============================= judging the cup (as a barista would) ============================= */
  function judge() {
    const gr = GRIND[st.grind || 'medium'];
    const T = st.tempOff, total = st.endT - st.firstPour;
    const bloomG = st.segs.length ? st.segs[0].g : 0;
    const bloomWait = st.segs.length > 1 ? st.segs[1].t0 - st.segs[0].t1 : 0;
    const bloomOk = bloomG >= 2 * DOSE * 0.9 && bloomG <= 3 * DOSE * 1.1, waitOk = bloomWait >= 25 && bloomWait <= 55;
    const poured = Math.max(1, st.water - bloomG);
    const even = clamp(st.evenG / poured, 0, 1), bypass = clamp(st.bypassG / Math.max(1, st.water), 0, 0.6);
    let ey = 19.6 + gr.ext + (T - 93) * 0.28 + 2.6 * Math.log(Math.max(60, total) / 165) + (bloomOk ? 0.3 : -0.7) + (waitOk ? 0.3 : -0.5) + (even - 0.5) * 1.4;
    ey *= 1 - bypass * 0.55;
    ey = clamp(ey, 12, 27);
    const yieldG = Math.max(60, st.water - ABSORB);
    const tds = (ey / 100) * DOSE / yieldG * 100;
    const inEY = ey >= EY_BOX[0] && ey <= EY_BOX[1], inTDS = tds >= TDS_BOX[0] && tds <= TDS_BOX[1];
    const near = Math.abs(ey - clamp(ey, EY_BOX[0], EY_BOX[1])) <= 1.2 && Math.abs(tds - clamp(tds, TDS_BOX[0], TDS_BOX[1])) <= 0.12;
    const stars = inEY && inTDS ? 3 : near ? 2 : 1;
    const notes = [];
    if (inEY && inTDS) notes.push('Sweet, clean and balanced');
    else if (ey < EY_BOX[0]) notes.push('Sour and thin: under-extracted');
    else if (ey > EY_BOX[1]) notes.push('Bitter and drying: over-extracted');
    else notes.push(tds < TDS_BOX[0] ? 'Balanced but watery' : 'Balanced but heavy');
    if (inEY && !inTDS) notes.push(tds < TDS_BOX[0] ? 'a little weak' : 'a little strong');
    if (T > 96.5) notes.push('water too hot'); else if (T < 89.5) notes.push('water too cool');
    if (!bloomOk || !waitOk) notes.push('bloom 30–45 g for 30–45 s');
    if (bypass > 0.12) notes.push('water ran down the paper');
    if (even < 0.45) notes.push('pour in circles');
    if (stars < 3 && total < 135) notes.push(st.grind === 'coarse' ? 'too quick: grind finer' : 'too quick');
    else if (stars < 3 && total > 230) notes.push(st.grind === 'fine' ? 'too slow: grind coarser' : 'too slow');
    if (st.overflow) notes.push('it ran over the brim');
    const effect = [null, { hp: 10, speed: 0.05, steady: 0.2, secs: 180 }, { hp: 15, speed: 0.08, steady: 0.35, secs: 300 }, { hp: 20, speed: 0.1, steady: 0.5, secs: 480 }][stars];
    return { stars, notes, effect, temp: Math.round(T), time: total, ey, tds, water: st.water, yieldG };
  }
  function finish() {
    pressing = false; water(false);
    st.step = 'done'; st.result = judge();
    const r = st.result;
    say('Your cup', `${r.temp} °C · ${mmss(r.time)} · ${DOSE} g : ${Math.round(r.water)} g`);
    acts([]); tools(false);
    $('.cf-stars').innerHTML = [1, 2, 3].map((k) => `<i class="${k <= r.stars ? 'on' : ''}">★</i>`).join('');
    $('.cf-taste').textContent = r.notes.map((n) => tt(n)).join(' · ');
    $('.cf-nums').textContent = tt('Extraction {ey}% · strength {tds}% TDS · {t} · {c} °C · {g} g', { ey: r.ey.toFixed(1), tds: r.tds.toFixed(2), t: mmss(r.time), c: r.temp, g: Math.round(r.yieldG) });
    $('.cf-eff').textContent = tt('Health +{hp} · {s}% quicker · steadier aim for {m} min', { hp: r.effect.hp, s: Math.round(r.effect.speed * 100), m: Math.round(r.effect.secs / 60) });
    $('.cf-drink').textContent = tt('Drink it');
    chart(r);
    $('.cf-done').hidden = false;
  }
  /** the brewing control chart: extraction across, strength up, the ideal box, your cup */
  function chart(r) {
    const c = $('.cf-chart'), g = c.getContext('2d'), W = c.width, H = c.height, L = 54, B = 40, T = 16, Rr = 16;
    const X = (ey) => L + (W - L - Rr) * clamp((ey - 14) / 12, 0, 1), Y = (tds) => H - B - (H - B - T) * clamp((tds - 0.9) / 0.8, 0, 1);
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(L, T, W - L - Rr, H - B - T);
    g.fillStyle = 'rgba(127,209,138,.22)'; g.fillRect(X(EY_BOX[0]), Y(TDS_BOX[1]), X(EY_BOX[1]) - X(EY_BOX[0]), Y(TDS_BOX[0]) - Y(TDS_BOX[1]));
    g.strokeStyle = 'rgba(127,209,138,.8)'; g.lineWidth = 2; g.strokeRect(X(EY_BOX[0]), Y(TDS_BOX[1]), X(EY_BOX[1]) - X(EY_BOX[0]), Y(TDS_BOX[0]) - Y(TDS_BOX[1]));
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '600 15px system-ui, sans-serif'; g.textAlign = 'center';
    for (let e = 14; e <= 26; e += 2) g.fillText(String(e), X(e), H - B + 20);
    g.textAlign = 'right'; for (let t = 1.0; t <= 1.65; t += 0.2) g.fillText(t.toFixed(1), L - 8, Y(t) + 5);
    g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(tt('Extraction %'), L + (W - L - Rr) / 2, H - 4);
    g.save(); g.translate(14, T + (H - B - T) / 2); g.rotate(-Math.PI / 2); g.fillText(tt('Strength % TDS'), 0, 0); g.restore();
    g.fillStyle = '#f2b53c'; g.strokeStyle = '#0a0a0a'; g.lineWidth = 3;
    g.beginPath(); g.arc(X(r.ey), Y(r.tds), 9, 0, Math.PI * 2); g.fill(); g.stroke();
  }

  /* ============================= every frame ============================= */
  function step(dt) {
    st.t += dt;
    const bdt = dt * CLOCK;
    // aim follows the finger, softly
    aim.lerp(aimWant, Math.min(1, dt * 10));
    if (st.step === 'grind') {
      if (st.grind) { st.groundsIn = Math.min(1, st.groundsIn + dt / 1.4); if (st.groundsIn >= 1 && st.t > 0.4) go('heat'); }
    } else if (st.step === 'heat') {
      // the fire flares and dies, and the needle swings with it (79–101 °C, about 2.8 s a swing)
      if (st.caught < 0) { st.phase += dt * (Math.PI * 2 / 2.8); st.temp = 90 + 11 * Math.sin(st.phase); }
      else { st.caught += dt; if (st.caught > 1.15) go('brew'); }
    }
    if (st.step === 'brew' || st.step === 'drain') {
      st.kettleAt = Math.min(1, st.kettleAt + dt / 0.9);
      st.temp = Math.max(80, st.temp - bdt * 0.012);
      if (st.firstPour >= 0) st.brewT += bdt;
      if (st.timerOn) st.timer += bdt;
      const canPour = st.step === 'brew' && st.kettleAt > 0.85 && st.water < KETTLE_MAX;
      st.flow = pressing && canPour ? Math.min(1, st.flow + dt * 3.5) : Math.max(0, st.flow - dt * 7);
      const q = POUR_GPS * st.flow * bdt;
      if (q > 0) {
        if (st.firstPour < 0) { st.firstPour = 0; st.brewT = 0; }
        if (!st.segOn) { st.segOn = true; st.segs.push({ t0: st.brewT, t1: st.brewT, g: 0 }); }
        const seg = st.segs[st.segs.length - 1]; seg.g += q; seg.t1 = st.brewT;
        st.water += q; st.poured = true;
        const a = Math.min(q, Math.max(0, ABSORB - st.absorbed)); st.absorbed += a; st.free += q - a;
        const r = aim.length();
        if (r > (rIn(levelY()) - 0.004) * 0.78) st.bypassG += q;          // on the paper: straight down the side
        // circles: the pour point turning about the middle
        const ang = Math.atan2(aim.y, aim.x);
        if (st.prevAng !== null && r > 0.006) { let d = ang - st.prevAng; d = Math.atan2(Math.sin(d), Math.cos(d)); st.spin = st.spin * 0.85 + Math.abs(d / Math.max(dt, 1e-3)) * 0.15; } else st.spin *= 0.9;
        st.prevAng = ang;
        if (st.segs.length > 1 && st.spin > 1.2) st.evenG += q;
        st.wetness = Math.min(1, st.wetness + q / 40);
      } else if (st.segOn && st.flow < 0.02) { st.segOn = false; st.prevAng = null; }
      // the bed: swells at the bloom, settles as it drains
      const sinceFirst = st.segs.length ? st.brewT - st.segs[0].t0 : 0;
      const blooming = st.segs.length && sinceFirst < 45;
      st.swell = mix(st.swell, blooming ? 1 : 0.15, Math.min(1, bdt * 0.12));
      // through the bed: faster the deeper the water over it, slower for fine grounds and while it blooms
      if (st.absorbed >= ABSORB * 0.95 && st.free > 0) {
        const c = GRIND[st.grind || 'medium'].drain * (blooming ? 0.45 : 1);
        const out = Math.min(st.free, c * Math.sqrt(st.free) * bdt);
        st.free -= out; st.server += out;
      }
      // over the brim
      const lvlG = bedVol() + st.free;
      if (lvlG > CAP) { st.free -= lvlG - CAP; st.server += 0; if (!st.overNow) { st.overNow = true; st.overflow++; } } else if (lvlG < CAP * 0.9) st.overNow = false;
      if (st.step === 'brew') {
        hintBrew();
        if (!pressing && st.flow < 0.02 && st.water >= 150 && (st.segs.length >= 2 || st.water >= 200)) { st.step = 'drain'; st.t = 0; st.free0 = Math.max(1, st.free); hintBrew(); acts([]); }
      } else if (st.step === 'drain') {
        if (pressing && st.water < KETTLE_MAX) { st.step = 'brew'; hintBrew(); } // one more pour after all
        if (st.free < 0.6) { st.drawdown += dt; if (st.drawdown > 0.6) { st.endT = st.brewT; st.step = 'lift'; st.t = 0; say('Off comes the dripper', ''); tools(false); st.cam = 'cup'; } } else st.drawdown = 0;
      }
    } else if (st.step === 'lift') {
      st.lift = Math.min(1, st.t / 1.3);
      st.flow = 0; st.kettleAt = Math.max(0, st.kettleAt - dt / 1.1); // the kettle goes back by the fire
      if (st.t > 1.7) finish();
    }
  }
  const bedVol = () => (st.groundsIn * DOSE * 2.4) * (1 + 0.14 * st.swell);     // the grounds' own room in the cone
  const finished = () => st.segs.length - (st.segOn ? 1 : 0);                      // pours done
  const tared = () => Math.abs(st.tare - (BASE_MASS + DOSE)) < 1;
  /** the scale asks for its buttons in turn at the start: tare, then the timer */
  const blinkTare = () => st.step === 'brew' && !tared() && st.water < 0.5;
  const blinkTimer = () => st.step === 'brew' && !blinkTare() && !st.timerOn && st.timer === 0 && finished() === 0;
  /** pouring the bloom past 40 g: 0 (fine) to 1 (45 g and over) */
  const bloomWarn = () => (st.segs.length === 1 && st.segOn ? clamp((st.segs[0].g - 36) / 9, 0, 1) : 0);
  const YAW = -0.18;                                                              // the camera's turn about the dripper
  const blinkOn = (hz) => Math.sin(performance.now() / 1000 * Math.PI * 2 * hz) > 0;
  const levelY = () => yOfVol(bedVol() + (st ? st.free : 0));

  /* ============================= drawing ============================= */
  const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  function paintLCD() {
    const c = R.lcdC, g = c.getContext('2d'), W = c.width, H = c.height;
    g.fillStyle = '#0a1210'; g.fillRect(0, 0, W, H);
    const on = st.step !== 'done';
    const wv = bloomWarn();
    g.fillStyle = !on ? '#2a4038' : wv > 0 ? `rgb(255,${Math.round(mix(181, 70, wv))},${Math.round(mix(60, 50, wv))})` : '#9ff0c4';
    if (wv > 0.45 && !blinkOn(2 + wv * 5)) g.fillStyle = 'rgba(255,90,60,.25)';
    g.textBaseline = 'alphabetic';
    const gr = reading();
    g.font = '700 78px ui-monospace, "SF Mono", Menlo, monospace'; g.textAlign = 'right';
    g.fillText(`${gr < 0 ? '-' : ''}${Math.abs(gr).toFixed(1)}`, W * 0.56, H * 0.7);
    g.font = '700 36px ui-monospace, monospace'; g.textAlign = 'left'; g.fillText('g', W * 0.575, H * 0.7);
    g.fillStyle = 'rgba(159,240,196,.25)'; g.fillRect(W * 0.66, H * 0.18, 3, H * 0.64);
    g.font = '700 50px ui-monospace, monospace'; g.textAlign = 'right';
    g.fillStyle = st.timerOn ? '#9ff0c4' : blinkTimer() ? (blinkOn(1.4) ? '#f2b53c' : 'rgba(242,181,60,.2)') : 'rgba(159,240,196,.55)';
    g.fillText(mmss(st.timer), W - 14, H * 0.68);
    R.lcdTex.needsUpdate = true;
  }
  function paintDial() {
    const c = R.dialC, g = c.getContext('2d'), w = c.width, m = w / 2;
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(m, m, m - 2, 0, Math.PI * 2); g.fill();
    const A = (T) => Math.PI * 0.75 + (clamp(T, 40, 110) - 40) / 70 * Math.PI * 1.5; // 40–110 °C over 270°
    g.lineWidth = 16; g.strokeStyle = 'rgba(80,170,100,.9)'; g.beginPath(); g.arc(m, m, m - 30, A(90), A(96)); g.stroke();
    g.strokeStyle = '#222'; g.lineWidth = 3;
    for (let T = 40; T <= 110; T += 10) { const a = A(T); g.beginPath(); g.moveTo(m + Math.cos(a) * (m - 22), m + Math.sin(a) * (m - 22)); g.lineTo(m + Math.cos(a) * (m - 44), m + Math.sin(a) * (m - 44)); g.stroke(); }
    g.fillStyle = '#222'; g.font = '700 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const T of [50, 70, 90, 110]) { const a = A(T); g.fillText(String(T), m + Math.cos(a) * (m - 66), m + Math.sin(a) * (m - 66)); }
    g.font = '700 22px system-ui, sans-serif'; g.fillText('°C', m, m + 56);
    const a = A(st.step === 'heat' ? st.temp : st.temp);
    g.strokeStyle = '#c0392b'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(m - Math.cos(a) * 18, m - Math.sin(a) * 18); g.lineTo(m + Math.cos(a) * (m - 40), m + Math.sin(a) * (m - 40)); g.stroke();
    g.fillStyle = '#333'; g.beginPath(); g.arc(m, m, 10, 0, Math.PI * 2); g.fill();
    R.dialTex.needsUpdate = true;
  }
  /** the kettle: on the grate while it heats; over the dripper, its spout tip above the pour point, once it is off */
  function placeKettle(dt) {
    const k = R.kettle, a = ease(st.kettleAt);
    const onGrate = { pos: V.set(GRATE.x - 0.01, GRATE.y + 0.004, GRATE.z), yaw: 0.35, tilt: 0 };
    // the pour pose: yawed so the spout faces the dripper from its right, tipped by how hard it pours
    const yaw = Math.PI - 0.25, tilt = -(0.22 + 0.42 * st.flow) * a - (pressing && a > 0.5 ? 0.06 : 0);
    k.rotation.set(0, mix(onGrate.yaw, yaw, a), tilt, 'YZX');
    k.updateMatrixWorld(true);
    // where the tip is with the kettle at the origin, rotated
    k.position.set(0, 0, 0); k.updateMatrixWorld(true);
    const tipW = R.tip.getWorldPosition(V2);
    const want = new THREE.Vector3(R.sx + aim.x + R.corr.x, DRIP.rim + 0.06 - 0.012 * st.flow, R.sz + aim.y + R.corr.y);
    const pourPos = want.sub(tipW);
    k.position.set(mix(onGrate.pos.x, pourPos.x, a), mix(onGrate.pos.y, pourPos.y, a) + Math.sin(a * Math.PI) * 0.06, mix(onGrate.pos.z, pourPos.z, a));
    k.updateMatrixWorld(true);
    R.kShadow.position.set(k.position.x, 0.0008, k.position.z); R.kShadow.material.opacity = 0.5 * (1 - a) + 0.18 * a;
  }
  function drawStream() {
    const s = R.stream;
    if (st.flow < 0.03) { s.visible = false; R.splash.visible = false; return; }
    const p0 = R.tip.getWorldPosition(new THREE.Vector3());
    const dir = R.tipDir.clone().transformDirection(R.kettle.matrixWorld);
    const sp = 0.25 + 0.35 * st.flow, ly = levelY() + 0.001;
    const pts = [];
    // a little ballistic arc from the lip down to the water
    for (let i = 0; i <= 12; i++) {
      const t = i / 12 * 0.6;
      const p = new THREE.Vector3(p0.x + dir.x * sp * t, p0.y + dir.y * sp * t - 4.9 * t * t, p0.z + dir.z * sp * t);
      pts.push(p); if (p.y <= ly) { p.y = ly; break; }
    }
    if (pts.length < 2) { s.visible = false; return; }
    s.geometry.dispose();
    s.geometry = taperTube(new THREE.CatmullRomCurve3(pts), 14, 8, 0.0022 + 0.0012 * st.flow, 0.0016 + 0.0008 * st.flow);
    s.visible = true;
    const end = pts[pts.length - 1];
    R.corr.x += (R.sx + aim.x - end.x) * 0.35; R.corr.y += (R.sz + aim.y - end.z) * 0.35;
    R.corr.clampLength(0, 0.06);
    R.splash.visible = true; R.splash.position.set(end.x, ly + 0.0005, end.z);
    const k = 0.006 + 0.002 * Math.sin(st.t * 30); R.splash.scale.set(k, k, k);
    // where it lands is where it goes (for the bed's look): the aim follows the real landing point
  }
  function drawDripper() {
    const lift = ease(st.lift);
    R.dripG.position.set(R.sx + lift * 0.16, lift * 0.06, R.sz - lift * 0.02);
    // the bed of grounds: a disc at its top, darker once wet, bubbling while it blooms
    const bv = bedVol();
    if (bv > 0.5) {
      const y = yOfVol(bv), r = rIn(y) - 0.0018;
      R.bed.visible = true; R.bed.position.y = y; R.bed.scale.set(r, r, 1);
      const wet = st.wetness > 0.2;
      if ((R.bedMat.map === R.wetTex) !== wet) { R.bedMat.map = wet ? R.wetTex : R.dryTex; R.bedMat.needsUpdate = true; }
      // a dome while it blooms: the middle raised
      R.bed.scale.z = 1;
      R.bed.position.y = y + 0.003 * st.swell;
    } else R.bed.visible = false;
    // the water over it
    if (st.free > 0.8) {
      const y = levelY(), r = rIn(y) - 0.0015;
      R.slurry.visible = true; R.slurry.position.y = y; R.slurry.scale.set(r, r, 1);
      R.slurry.rotation.z += 0.002 + st.flow * 0.02;
    } else R.slurry.visible = false;
    // the dashed ring: where to pour; it turns while you pour in circles (after the bloom)
    const gd = R.guide;
    gd.visible = st.step === 'brew' && st.kettleAt > 0.85;
    if (gd.visible) {
      const ly = Math.max(levelY(), bv > 0.5 ? yOfVol(bv) + 0.003 * st.swell : 0);
      gd.position.y = ly + 0.0016; gd.scale.setScalar((rIn(levelY()) - 0.004) * 0.78);
      if (finished() >= 1 || st.segs.length > 1) gd.rotation.z += 0.012;
    }
    // bloom bubbles
    const blooming = st.segs.length && st.brewT - st.segs[0].t0 < 45 && st.free < 25;
    if (blooming && Math.random() < 0.5 && R.bubs.length < 40) {
      const y = yOfVol(bv), r = (rIn(y) - 0.006) * Math.sqrt(Math.random()), a = Math.random() * 6.283;
      R.bubs.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: y + 0.003 * st.swell, s: 0, max: 0.0012 + Math.random() * 0.0028, life: 0.6 + Math.random() * 1.2 });
    }
    let n = 0;
    for (const b of R.bubs) {
      b.life -= 1 / 60; b.s = b.life > 0.2 ? Math.min(b.max, b.s + 0.0001) : b.s * 0.6;
      if (b.life > 0) { M.compose(V.set(b.x, b.y, b.z), Q.identity(), S.set(b.s, b.s * 0.8, b.s)); R.bubbles.setMatrixAt(n++, M); }
    }
    R.bubs.splice(0, R.bubs.length, ...R.bubs.filter((b) => b.life > 0));
    R.bubbles.count = n; R.bubbles.instanceMatrix.needsUpdate = true;
    // grounds falling in at the grind
    if (st.step === 'grind' && st.grind && st.groundsIn < 1) {
      let k = 0;
      for (let i = 0; i < 90; i++) {
        const ph = (st.t * 1.6 + i / 90) % 1, a = i * 2.4;
        const y = DRIP.rim + 0.12 - ph * (0.12 + DRIP.rim - yOfVol(Math.max(1, bedVol())));
        const r = 0.012 * Math.sqrt((i % 7) / 7);
        M.compose(V.set(R.sx + Math.cos(a) * r, y, R.sz + Math.sin(a) * r), Q.identity(), S.setScalar(0.0011 * GRIND[st.grind].size)); R.falls.setMatrixAt(k++, M);
      }
      R.falls.count = k; R.falls.instanceMatrix.needsUpdate = true;
    } else R.falls.count = 0;
  }
  function drawServer() {
    const g = st.server, h = clamp(g / (Math.PI * 0.047 * 0.047 * 1e6), 0, SERVER.h - 0.008); // its height in the glass
    R.brew.visible = h > 0.0006; R.brew.scale.set(1, Math.max(0.0005, h), 1); R.brew.position.y = SERVER.y + 0.002 + h / 2;
    R.crema.visible = R.brew.visible; R.crema.position.set(R.sx, SERVER.y + 0.0025 + h, R.sz); R.crema.scale.setScalar(h > 0.075 ? 0.93 : 1);
    // drips (or a thin trickle when it runs fast) from the dripper's tip to the coffee
    const rate = st.free > 0 && st.absorbed >= ABSORB * 0.95 ? GRIND[st.grind || 'medium'].drain * Math.sqrt(st.free) : 0;
    const top = DRIP.y - 0.001, bot = SERVER.y + 0.003 + h;
    if (rate > 2.2 && st.lift === 0) {
      R.dripStream.visible = true; const w = 0.0007 + rate * 0.00008;
      R.dripStream.scale.set(w, top - bot, w); R.dripStream.position.set(R.sx, (top + bot) / 2, R.sz);
    } else R.dripStream.visible = false;
    if (!R._drops) R._drops = [];
    if (rate > 0.15 && rate <= 2.2 && st.lift === 0 && Math.random() < rate * 0.5) R._drops.push({ y: top, v: 0 });
    let n = 0;
    for (const d of R._drops) { d.v += 9.8 / 60; d.y -= d.v / 60; if (d.y > bot) { M.compose(V.set(R.sx, d.y, R.sz), Q.identity(), S.set(0.0016, 0.0024, 0.0016)); R.drops.setMatrixAt(n++, M); } }
    R._drops = R._drops.filter((d) => d.y > bot);
    R.drops.count = n; R.drops.instanceMatrix.needsUpdate = true;
  }
  function drawSteam(dt) {
    const from = [];
    if (st.temp > 82 && st.step !== 'done') from.push(R.tip.getWorldPosition(new THREE.Vector3()));
    if (st.server > 40) from.push(new THREE.Vector3(R.sx, SERVER.y + SERVER.h, R.sz));
    for (const s of R.steam) {
      const u = s.userData;
      if (u.life <= 0 && from.length && Math.random() < dt * 6) { const f = from[Math.floor(Math.random() * from.length)]; s.position.copy(f); u.life = 1.6; u.vx = (Math.random() - 0.5) * 0.01; }
      if (u.life > 0) { u.life -= dt; s.position.y += dt * 0.045; s.position.x += u.vx * dt; const k = 1 - u.life / 1.6; s.scale.setScalar(0.012 + k * 0.05); s.material.opacity = Math.sin(k * Math.PI) * 0.16; } else s.material.opacity = 0;
    }
  }
  function drawFire(dt) {
    const t = st.t + st.firstPour;
    const flare = st.step === 'heat' && st.caught < 0 ? 1 + 0.4 * Math.cos(st.phase) : 1; // rising needle, roaring fire
    R.flames.forEach((s, i) => { const u = s.userData, f = (0.75 + 0.25 * Math.sin(performance.now() * 0.012 * u.k + u.ph) + 0.12 * Math.sin(performance.now() * 0.031 + i)) * flare;
      s.position.set(u.x, 0.022 + 0.018 * f, u.z); s.scale.set(0.035 * f, 0.07 * f, 1); s.material.opacity = 0.75; });
    R.fire.intensity = (1.25 + Math.sin(performance.now() * 0.02) * 0.15 + Math.sin(performance.now() * 0.047) * 0.1) * flare;
    void t; void dt;
  }
  /** the camera: frames what the step is about, easing from one to the next; fits the card's shape */
  const VIEWS = {
    grind: { look: [0.04, 0.13, 0.0], span: 0.3, h: 0.27, el: 0.72 },
    heat: { look: [-0.08, 0.11, 0.0], span: 0.5, h: 0.3, el: 0.42 },
    pour: { look: [0.08, 0.135, 0.0], span: 0.42, h: 0.36, el: 0.78 },
    cup: { look: [0.06, 0.09, 0.0], span: 0.34, h: 0.24, el: 0.42 },
  };
  function placeCamera(dt, snap = false) {
    const w = cv.clientWidth || 1, h = cv.clientHeight || 1, asp = w / h;
    const v = VIEWS[st.cam], f = THREE.MathUtils.degToRad(R.camera.fov);
    const d = Math.max((v.span / 2) / (Math.tan(f / 2) * asp), (v.h / 2) / Math.tan(f / 2)) * 1.08;
    const look = V.set(...v.look), pos = V2.set(look.x + Math.sin(YAW) * Math.cos(v.el) * d, look.y + Math.sin(v.el) * d, look.z + Math.cos(YAW) * Math.cos(v.el) * d);
    const k = snap ? 1 : Math.min(1, dt * 2.6);
    R.camPos.lerp(pos, k); R.camLook.lerp(look, k);
    R.camera.position.copy(R.camPos); R.camera.lookAt(R.camLook);
  }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { R.renderer.setSize(w, h, false); }
    R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
  }
  /* ============================= the flat signs over the scene (fewer words: gauges, rings, a grip) ============================= */
  let gripR = 50;                       // the kettle grip's radius (px)
  const GRIP_REACH = 1.25;              // the dripper's brim is this far out (× the grip's radius): circles inside it pour on the coffee
  const GREEN = '#6edc82', AMBER = '#f2b53c', RED = '#ff5a3c', MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
  const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
  function drawHUD() {
    const w = hud.clientWidth, h = hud.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (hud.width !== Math.round(w * dpr) || hud.height !== Math.round(h * dpr)) { hud.width = Math.round(w * dpr); hud.height = Math.round(h * dpr); }
    const g = hud.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const now = performance.now() / 1000;
    if (st.step === 'heat') heatGauge(g, w, h);
    else if (st.step === 'brew' || st.step === 'drain') { waterGauge(g, w, h, now); clockRing(g, w, h, now); grip(g, w, h, now); }
  }
  /** the heat: a big thermometer arc, its green 90–96 °C, the needle swinging; caught, it says how it went */
  function heatGauge(g, w, h) {
    const wide = w > h * 1.2; // on a wide screen it sits to the right, clear of the kettle on the fire
    const r = wide ? Math.min(h * 0.55, w * 0.19, 132) : Math.min(w * 0.36, h * 0.5, 132), cx = wide ? w - r - Math.max(40, w * 0.06) : w / 2, cy = h - Math.max(14, h * 0.04);
    const T0 = 76, T1 = 104, A = (T) => Math.PI + (clamp(T, T0, T1) - T0) / (T1 - T0) * Math.PI;
    const lw = Math.max(12, r * 0.15);
    g.fillStyle = 'rgba(10,8,8,.6)'; g.beginPath(); g.arc(cx, cy, r + lw, Math.PI, 0); g.closePath(); g.fill();
    g.lineCap = 'butt'; g.lineWidth = lw;
    const arc = (a, b, col) => { g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, r, a, b); g.stroke(); };
    arc(Math.PI, A(90), 'rgba(110,170,255,.32)');           // too cool
    arc(A(96), Math.PI * 2, 'rgba(255,90,60,.42)');          // too hot
    const caught = st.caught >= 0, T = caught ? st.tempOff : st.temp, ok = T >= 90 && T <= 96;
    const pop = caught ? Math.max(0, 1 - st.caught * 2.2) : 0;
    g.lineWidth = lw * (1 + (caught && ok ? pop * 0.5 : 0));
    arc(A(90), A(96), caught && !ok ? 'rgba(110,220,130,.45)' : GREEN);
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)';
    for (let t = 80; t <= 100; t += 5) { const a = A(t); g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - lw * 0.5), cy + Math.sin(a) * (r - lw * 0.5)); g.lineTo(cx + Math.cos(a) * (r - lw * 0.5 - 7), cy + Math.sin(a) * (r - lw * 0.5 - 7)); g.stroke(); }
    // the needle: a pointer across the band
    const a = A(T), c = Math.cos(a), s = Math.sin(a);
    g.strokeStyle = caught ? (ok ? GREEN : RED) : '#fff'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + c * (r * 0.5), cy + s * (r * 0.5)); g.lineTo(cx + c * (r + lw * 0.75), cy + s * (r + lw * 0.75)); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; circle(g, cx, cy, 5); g.fill();
    // the reading, big; once caught, a tick or a cross over it
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = caught ? (ok ? GREEN : RED) : '#fff';
    g.font = `700 ${Math.round(r * 0.3)}px ${MONO}`; g.fillText(`${Math.round(T)}°`, cx, cy - r * 0.14);
    if (caught) { g.font = `700 ${Math.round(r * 0.26 * (1 + pop * 0.4))}px system-ui, sans-serif`; g.fillText(ok ? '✓' : '✕', cx, cy - r * 0.5); }
  }
  /** the water so far, as a tall gauge on the left: the bloom's band (30–45 g) and the 250 g line */
  function waterGauge(g, w, h, now) {
    const x = 18, bw = 12, top = Math.max(14, h * 0.12), bot = h - Math.max(18, h * 0.1), MAX = 280;
    const Y = (v) => bot - (bot - top) * clamp(v / MAX, 0, 1);
    const n = finished(), v = st.water, wv = bloomWarn();
    g.fillStyle = 'rgba(10,8,8,.55)'; g.fillRect(x - 5, top - 5, bw + 10, bot - top + 10);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x, top, bw, bot - top);
    g.fillStyle = n >= 1 ? 'rgba(242,181,60,.18)' : 'rgba(242,181,60,.5)'; g.fillRect(x - 4, Y(45), bw + 8, Y(30) - Y(45));
    let col = '#8fd3ff';
    if (wv > 0) col = wv >= 1 && !blinkOn(5) ? 'rgba(255,90,60,.35)' : `rgb(255,${Math.round(mix(181, 70, wv))},${Math.round(mix(60, 50, wv))})`;
    else if (n >= 1 && v >= 238 && v <= 262) col = GREEN;
    else if (v > 262) col = AMBER;
    g.fillStyle = col; g.fillRect(x, Y(v), bw, bot - Y(v));
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, Y(250)); g.lineTo(x + bw + 6, Y(250)); g.stroke();
    g.font = `700 10px ${MONO}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const label = (t, y, col) => { g.lineWidth = 3.5; g.strokeStyle = 'rgba(10,8,8,.85)'; g.strokeText(t, x + bw + 9, y); g.fillStyle = col; g.fillText(t, x + bw + 9, y); };
    label('250', Y(250), 'rgba(255,255,255,.9)');
    label('30–45', Y(37.5), n >= 1 ? 'rgba(242,181,60,.6)' : AMBER);
    if (v > 0.5) { // the level now, with its number when it is clear of the marks
      const y = Y(v);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 9, y - 5); g.lineTo(x - 3, y); g.lineTo(x - 9, y + 5); g.fill();
      if (Math.abs(y - Y(250)) > 12 && Math.abs(y - Y(37.5)) > 12) { g.font = `700 12px ${MONO}`; label(`${Math.round(v)}`, y, '#fff'); }
    }
    void now;
  }
  /** a round clock at the top right: the bloom's wait (green from 30 to 45 s), then the last of it running through */
  function clockRing(g, w, h, now) {
    const n = finished(), waiting = st.step === 'brew' && n === 1 && !st.segOn, drain = st.step === 'drain';
    if (!waiting && !drain) return;
    const r = Math.min(30, Math.max(22, h * 0.07)), cx = w - r - 22, cy = r + 18, lw = 6;
    const A = (f) => -Math.PI / 2 + clamp(f, 0, 1) * Math.PI * 2;
    g.fillStyle = 'rgba(10,8,8,.6)'; circle(g, cx, cy, r + lw + 4); g.fill();
    g.lineWidth = lw; g.lineCap = 'butt'; g.strokeStyle = 'rgba(255,255,255,.14)'; circle(g, cx, cy, r); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (waiting) {
      const e = st.brewT - st.segs[0].t1, go = e >= 30 && e <= 45;
      g.strokeStyle = 'rgba(110,220,130,.4)'; g.beginPath(); g.arc(cx, cy, r, A(30 / 60), A(45 / 60)); g.stroke();
      g.strokeStyle = e < 30 ? AMBER : go ? GREEN : RED; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, r, A(0), A(e / 60)); g.stroke();
      if (go) { const p = (now % 1.1) / 1.1; g.lineWidth = 3; g.strokeStyle = `rgba(110,220,130,${1 - p})`; circle(g, cx, cy, r + lw + 4 + p * 14); g.stroke(); }
      g.fillStyle = go ? GREEN : '#fff'; g.font = `700 ${Math.round(r * 0.62)}px ${MONO}`; g.fillText(`${Math.floor(e)}`, cx, cy + 1);
    } else {
      const f = 1 - st.free / Math.max(1, st.free0);
      g.strokeStyle = AMBER; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, r, A(0), A(f)); g.stroke();
      // a drop falling through the middle
      const p = (now % 0.9) / 0.9, dy = -r * 0.42 + p * r * 0.84, s = r * 0.2;
      g.fillStyle = `rgba(180,110,60,${1 - p * 0.7})`;
      g.beginPath(); g.moveTo(cx, dy + cy - s * 1.5); g.bezierCurveTo(cx + s, dy + cy - s * 0.2, cx + s, dy + cy + s, cx, dy + cy + s); g.bezierCurveTo(cx - s, dy + cy + s, cx - s, dy + cy - s * 0.2, cx, dy + cy - s * 1.5); g.fill();
    }
  }
  /** a gooseneck kettle, drawn small (for the grip's knob) */
  function kettleGlyph(g, x, y, size, col) {
    g.save(); g.translate(x, y); g.scale(size / 12, size / 12);
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.9; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-6.5, 7); g.lineTo(5.5, 7); g.lineTo(4.4, -1.5); g.quadraticCurveTo(-0.5, -5.2, -5.4, -1.5); g.closePath(); g.fill();
    circle(g, -0.5, -5.4, 1.4); g.fill();
    g.beginPath(); g.moveTo(4.6, 4.5); g.quadraticCurveTo(8.6, 3.6, 9, -2.2); g.quadraticCurveTo(9.4, -5.6, 12, -6); g.stroke();
    g.beginPath(); g.moveTo(-5.6, -0.5); g.quadraticCurveTo(-11, 0.5, -6.6, 5.6); g.stroke();
    g.restore();
  }
  /** the kettle grip (bottom right): a map of the dripper seen from above; hold anywhere to pour and move to steer
     the spout, so the finger stays off the dripper and the stream shows */
  function grip(g, w, h, now) {
    const R0 = gripR = clamp(Math.min(w, h) * 0.17, 46, 64), cx = w - R0 - 20, cy = h - R0 - 20, k = DRIP.rTop / (R0 * GRIP_REACH);
    g.fillStyle = 'rgba(10,8,8,.55)'; circle(g, cx, cy, R0); g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)'; circle(g, cx, cy, R0); g.stroke();
    const zone = (rIn(levelY()) - 0.004) * 0.78 / k, n = finished(), circling = st.step === 'brew' && n >= 1 && !(n === 1 && !st.segOn);
    g.setLineDash([4, 5]); g.lineDashOffset = circling ? -now * 14 : 0; g.strokeStyle = 'rgba(255,255,255,.6)'; circle(g, cx, cy, zone); g.stroke(); g.setLineDash([]);
    if (circling && !pressing) { // an arrow going round: pour in circles
      const a0 = now * 1.6, a1 = a0 + Math.PI * 1.3, rr = zone;
      g.strokeStyle = AMBER; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, rr, a0, a1); g.stroke();
      const hx = cx + Math.cos(a1) * rr, hy = cy + Math.sin(a1) * rr, tx = -Math.sin(a1), ty = Math.cos(a1);
      g.fillStyle = AMBER; g.beginPath(); g.moveTo(hx + tx * 6, hy + ty * 6); g.lineTo(hx - tx * 2 + Math.cos(a1) * 5, hy - ty * 2 + Math.sin(a1) * 5); g.lineTo(hx - tx * 2 - Math.cos(a1) * 5, hy - ty * 2 - Math.sin(a1) * 5); g.fill();
    }
    // the knob: where the spout is over the dripper
    const c = Math.cos(YAW), s = Math.sin(YAW);
    const kx = cx + (c * aim.x - s * aim.y) / k, ky = cy + (s * aim.x + c * aim.y) / k, kr = R0 * 0.4;
    if (st.water < 0.5 && st.step === 'brew' && !blinkTare() && !blinkTimer() && !pressing) { // hold me
      const p = (now % 1.3) / 1.3; g.lineWidth = 3; g.strokeStyle = `rgba(242,181,60,${1 - p})`; circle(g, cx, cy, kr + p * R0 * 0.75); g.stroke();
    }
    g.fillStyle = pressing ? AMBER : 'rgba(245,242,236,.94)'; circle(g, kx, ky, kr); g.fill();
    kettleGlyph(g, kx - kr * 0.08, ky + kr * 0.04, kr * 0.78, '#141414');
  }

  function render(dt) {
    resize();
    placeKettle(dt);
    drawStream();
    drawDripper();
    drawServer();
    drawSteam(dt);
    drawFire(dt);
    for (const b of [R.btnTare, R.btnTime]) { const p = b.userData.pressT || 0; b.position.y = SCALE.h + 0.0015 - (p > 0 ? 0.0012 : 0); b.userData.pressT = Math.max(0, p - dt); }
    // the scale's signals: its buttons blink in turn at the start; past 40 g in the bloom the tare glows red
    const tNow = performance.now() / 1000, wv = bloomWarn(), bT = blinkTare(), bR = blinkTimer();
    const glow = (b, col, k) => { b.material.emissive.setHex(col); b.material.emissiveIntensity = k; };
    if (wv > 0) glow(R.btnTare, 0xff3a24, wv * (0.55 + 0.45 * Math.sin(tNow * (8 + wv * 18))));
    else glow(R.btnTare, 0xf2b53c, bT ? 0.5 + 0.5 * Math.sin(tNow * 6) : 0);
    glow(R.btnTime, 0xf2b53c, bR ? 0.5 + 0.5 * Math.sin(tNow * 6) : 0);
    const tb = $('.cf-tare'), rb = $('.cf-timer');
    tb.classList.toggle('blink', bT && !wv); tb.classList.toggle('warn', wv > 0 && wv < 1); tb.classList.toggle('danger', wv >= 1);
    rb.classList.toggle('blink', bR);
    paintLCD(); paintDial();
    placeCamera(dt);
    R.renderer.render(R.scene, R.camera);
    drawHUD();
    // the recipe card in the corner (the numbers to brew by)
    const rc = $('.cf-recipe');
    rc.textContent = st.step === 'grind' ? '' : `${DOSE} g · ${TARGET} g · 1:16.7 · 90–96 °C · ${tt('bloom')} 30–45 g / 30–45 s · 2:30–3:30`;
  }

  function loop(now) {
    if (!st) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (st.step !== 'done') step(dt);
    render(dt);
    raf = requestAnimationFrame(loop);
  }

  /* ============================= input ============================= */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pointAt(e) {
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, R.camera);
  }
  /* the kettle is held, not pointed: a press anywhere picks it up with the spout over the middle, and the finger's
     travel from there steers it (the grip at the bottom right maps the dripper's brim to its rim), so the
     finger never has to be over the dripper */
  let drag = null;
  function dragAim(e) {
    const k = DRIP.rTop / (gripR * GRIP_REACH), dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k, c = Math.cos(YAW), s = Math.sin(YAW);
    let x = c * dx + s * dy, z = -s * dx + c * dy; const l = Math.hypot(x, z), m = DRIP.rTop * 0.98;
    if (l > m) { x *= m / l; z *= m / l; }
    aimWant.set(x, z);
  }
  const brewing = () => st && (st.step === 'brew' || st.step === 'drain');
  cv.addEventListener('pointerdown', (e) => {
    if (!st || !R) return;
    pointAt(e);
    const hits = ray.intersectObjects([R.btnTare, R.btnTime], false);
    if (hits.length) { e.preventDefault(); if (hits[0].object === R.btnTare) tare(); else timerBtn(); return; }
    if (st.step === 'heat') { e.preventDefault(); takeOff(); return; } // the timing game: a tap anywhere catches it
    if (!brewing() || pressing) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; aimWant.set(0, 0);
    pressing = true; water(true);
  });
  cv.addEventListener('pointermove', (e) => { if (pressing && drag && e.pointerId === drag.id) dragAim(e); });
  const up = (e) => {
    if (e && drag && e.pointerId !== undefined && e.pointerId !== drag.id) return;
    drag = null;
    if (pressing) { pressing = false; water(false); aimWant.set(0, 0); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('.cf-tare').addEventListener('click', (e) => { e.stopPropagation(); tare(); });
  $('.cf-timer').addEventListener('click', (e) => { e.stopPropagation(); timerBtn(); });
  // Drink: every word and button fades off the board first, then the board itself, as the game takes the cup
  $('.cf-drink').addEventListener('click', () => {
    const r = st && st.result;
    if (!r || root.classList.contains('leaving')) return;
    if (!onDrink) { close(); onDone(r); return; }
    root.classList.add('leaving');
    onDrink(r);
    setTimeout(() => close(), 480);
  });
  $('.cf-x').addEventListener('click', () => close());
  addEventListener('keydown', (e) => {
    if (!st) return;
    e.stopPropagation(); // the game's own keys wait while you brew
    if (e.code === 'Space') {
      e.preventDefault();
      if (st.step === 'heat') takeOff();
      else if (st.step === 'done') $('.cf-drink').click();
      else if (!e.repeat && brewing()) { pressing = true; water(true); }
    }
    if (e.code === 'Enter') { e.preventDefault(); if (st.step === 'heat') takeOff(); else if (st.step === 'done') $('.cf-drink').click(); else if (st.step === 'grind') chooseGrind('medium'); }
    if (e.code === 'KeyT') tare();
    if (e.code === 'KeyR') timerBtn();
    if (e.code === 'Escape') close();
    const mv = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
    if (mv) { e.preventDefault(); aimWant.set(clamp(aimWant.x + mv[0] * 0.008, -0.05, 0.05), clamp(aimWant.y + mv[1] * 0.008, -0.05, 0.05)); }
  }, true);
  addEventListener('keyup', (e) => { if (st && e.code === 'Space') { drag = null; if (pressing) { pressing = false; water(false); } e.stopPropagation(); } }, true);

  let hideT = 0;
  function open() {
    if (!R) build();
    st = fresh(); pressing = false; drag = null; last = 0; aim.set(0, 0); aimWant.set(0, 0); lastHint = '';
    R.bubs.length = 0; R._drops = []; R.corr.set(0, 0);
    $('.cf-done').hidden = true;
    clearTimeout(hideT);
    root.hidden = false; root.classList.remove('on', 'leaving'); document.body.classList.add('brewing');
    void root.offsetWidth; root.classList.add('on'); // fades in, full screen
    go('grind');
    resize(); placeCamera(0, true);
    R.camPos.sub(R.camLook).multiplyScalar(1.35).add(R.camLook); // and the camera drifts in to the board
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function close() {
    if (!st) return;
    st = null; pressing = false; drag = null; water(false); cancelAnimationFrame(raf);
    root.classList.remove('on'); document.body.classList.remove('brewing');
    clearTimeout(hideT); hideT = setTimeout(() => { if (!st) { root.hidden = true; root.classList.remove('leaving'); } }, 600);
    onClose();
  }
  return {
    open, close,
    get active() { return !!st; },
    /** testing aid: the state, and ways to run it forward */
    get state() { return st; },
    tick(dt) { if (st && st.step !== 'done') step(dt); },
    press(on, x = 0, y = 0) { pressing = !!on; aimWant.set(x, y); aim.set(x, y); },
    takeOff, chooseGrind, tare, timerBtn,
  };
}
