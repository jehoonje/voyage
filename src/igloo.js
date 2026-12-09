// Building an igloo, in 3D and full screen, through your own eyes (as the coffee is made: coffee.js).
//
// An empty snowfield, the igloo's ring trodden into it and its doorway marked toward you. Drag across the snow and a
// saw cuts a block out of it; keep dragging and you carry it (it swings a little, heavy, on its way); let go over the
// wall and it settles into the nearest place a block can go — a block needs one under it, so the rings climb in turn,
// each block across the joint below — sliding in, bumping, dusting snow. Let go anywhere else and it falls and breaks.
// Drag a laid block off again to take it back (if nothing rests on it). Walk round with the arrows, or drag the sky.
// The doorway can't be walled up: once the ground ring is closed a tunnel is cut out to it, and the igloo can be called
// done whenever you like — it stays the shape you made it (iglooShape.js keeps that shape as a few hex digits).
import * as THREE from 'three';
import { SLOTS, LAYABLE, IG, IG_R, supported, groundDone, slotFrame, blockGeometry, tunnelGeometry, encode, decode } from './iglooShape.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const REACH = 4.5;             // you cut blocks within this of your feet (m)
const CLEAR = IG_R + 0.3;      // …and not inside the ring or right at its foot
const CUT_LEN = 0.5;           // how far the saw must run before the block comes free (m)
const SNAP_PX = 120;           // a carried block finds its place within this many pixels of the finger
const LAND = 0.34;             // seconds for a block to swing into its place

/**
 * tt: the game's words; sfx: its sounds (optional)
 * onChange(shapeHex)         a block laid or taken back (kept in the save at once)
 * onSave(shapeHex, done)     the game put away: the igloo as it stands, and whether it is called done
 * onClose(done)              after that
 */
export function createIglooGame({ tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s), sfx = null, onChange = () => {}, onSave = () => {}, onClose = () => {} } = {}) {
  if (typeof document === 'undefined') return { open() {}, close() {}, get active() { return false; } };
  const root = document.createElement('div');
  root.id = 'igloo'; root.hidden = true;
  root.innerHTML = `<div class="ig-card" role="dialog" aria-label="${tt('Build your igloo')}">
      <div class="ig-stage"><canvas class="ig-cv" aria-hidden="true"></canvas></div>
      <div class="ig-head"><b class="ig-title">${tt('Build your igloo')}</b><span class="ig-hint"></span></div>
      <div class="ig-foot">
        <button type="button" class="ig-turn" data-d="-1" aria-label="${tt('Walk round to the left')}">◀</button>
        <button type="button" class="ig-turn" data-d="1" aria-label="${tt('Walk round to the right')}">▶</button>
        <span class="ig-gap"></span>
        <span class="ig-count"></span>
        <button type="button" class="ig-done">${tt('Done')}</button>
      </div>
      <button type="button" class="ig-x close-x" aria-label="${tt('Close')}">✕</button>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cv = $('.ig-cv');

  /* ============================= the scene (built the first time it opens) ============================= */
  let R = null;
  function snowTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#f3f6fa'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = Math.random(); g.fillStyle = `rgba(${170 + v * 60},${190 + v * 50},${215 + v * 35},${0.07 + Math.random() * 0.1})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2); }
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); } // glints
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.anisotropy = 4;
    return t;
  }
  function soft(size = 64) { // a round soft dot (puffs of snow, flakes)
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }
  function build() {
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the colours as they are written, as the world draws them (main.js)
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    // a pale winter sky, deeper overhead, warm low down where the sun sits
    const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256;
    { const g = sky.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#5f80aa'); gr.addColorStop(0.5, '#a9c1dc'); gr.addColorStop(0.78, '#e4e0dc'); gr.addColorStop(1, '#f2ebe2'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); }
    const skyTex = new THREE.CanvasTexture(sky);
    scene.background = skyTex;
    scene.fog = new THREE.Fog(0xd6dfe9, 26, 100);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 220);
    // the world's light (sky.js): a cool sky over a pale ground, and a low warm sun from the side, so each block's
    // faces turn from bright to blue-grey and the joints between them show
    scene.add(new THREE.HemisphereLight(0xc8dbf4, 0xa2b0c0, 0.72 * Math.PI));
    const sun = new THREE.DirectionalLight(0xfff1dc, 0.78 * Math.PI); sun.position.set(-8, 7, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    // the snowfield: flat where you build, soft drifts further out
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220, 110, 110), new THREE.MeshLambertMaterial({ map: snowTex(), color: 0xf2f6fb }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    { const p = ground.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y); const k = clamp((d - 9) / 24, 0, 1); p.setZ(i, k * (Math.sin(x * 0.13) * 0.6 + Math.cos(y * 0.11 + x * 0.05) * 0.8 + Math.sin(x * 0.031 - y * 0.027) * 2.4)); }
      ground.geometry.computeVertexNormals(); }
    scene.add(ground);
    // far off: snowy firs, and white hills in the haze
    const firMat = new THREE.MeshLambertMaterial({ color: 0x2c4a3c }), capMat = new THREE.MeshLambertMaterial({ color: 0xeef3f8 });
    const cone1 = new THREE.ConeGeometry(1, 1, 7), trunk = new THREE.CylinderGeometry(0.08, 0.1, 1, 5), trunkMat = new THREE.MeshLambertMaterial({ color: 0x3e3024 });
    for (let i = 0; i < 54; i++) {
      const a = (i / 54) * Math.PI * 2 + Math.random() * 0.09, d = 22 + Math.random() * 34, h = 3 + Math.random() * 4.5;
      const f = new THREE.Group(); f.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      const t = new THREE.Mesh(trunk, trunkMat); t.scale.set(1, h * 0.25, 1); t.position.y = h * 0.12; f.add(t);
      for (let k = 0; k < 3; k++) { // three tiers of boughs, snow on each
        const r = h * (0.34 - k * 0.08), y = h * (0.28 + k * 0.24);
        const c = new THREE.Mesh(cone1, firMat); c.scale.set(r, h * 0.4, r); c.position.y = y + h * 0.2; f.add(c);
        const s = new THREE.Mesh(cone1, capMat); s.scale.set(r * 0.72, h * 0.16, r * 0.72); s.position.y = y + h * 0.33; f.add(s);
      }
      scene.add(f);
    }
    const hillMat = new THREE.MeshLambertMaterial({ color: 0xe6edf5 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3, m = new THREE.Mesh(new THREE.ConeGeometry(20 + Math.random() * 16, 11 + Math.random() * 14, 8), hillMat);
      m.position.set(Math.sin(a) * 85, 0, Math.cos(a) * 85); scene.add(m);
    }
    // the ring trodden into the snow, the doorway marked in red toward you, a stick either side of it
    // (a ring lies in its own x-y plane; laid flat, its +y points to -z: the doorway, toward +z, is at -90°)
    const ring = new THREE.Mesh(new THREE.RingGeometry(IG.Ri - 0.04, IG_R + 0.06, 72), new THREE.MeshBasicMaterial({ color: 0x6f8fb8, transparent: true, opacity: 0.45, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; scene.add(ring);
    for (const r of [IG.Ri - 0.04, IG_R + 0.06]) { // its two edges drawn a little darker: a groove trodden into the snow
      const e = new THREE.Mesh(new THREE.RingGeometry(r - 0.025, r + 0.025, 96), new THREE.MeshBasicMaterial({ color: 0x4f6f98, transparent: true, opacity: 0.55, depthWrite: false }));
      e.rotation.x = -Math.PI / 2; e.position.y = 0.013; scene.add(e);
    }
    const doorMark = new THREE.Mesh(new THREE.RingGeometry(IG.Ri - 0.04, IG_R + 0.06, 12, 1, -Math.PI / 2 - 0.34, 0.68), new THREE.MeshBasicMaterial({ color: 0xd24a2c, transparent: true, opacity: 0.8, depthWrite: false }));
    doorMark.rotation.x = -Math.PI / 2; doorMark.position.y = 0.015; scene.add(doorMark);
    const stickMat = new THREE.MeshLambertMaterial({ color: 0x4e3a28 }), ragMat = new THREE.MeshLambertMaterial({ color: 0xd8412f, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.0, 6), stickMat);
      st.position.set(s * 0.72, 0.45, IG_R + 0.55); st.rotation.z = s * 0.08; st.castShadow = true; scene.add(st);
      const rag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), ragMat);
      rag.position.set(s * 0.72 + 0.08, 0.88, IG_R + 0.55); scene.add(rag);
    }
    const blockMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff });
    // where a block can go now (pale blue), and the one it will go to (warm)
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x5f9cff, transparent: true, opacity: 0.28, depthWrite: false });
    const ghostHot = new THREE.MeshBasicMaterial({ color: 0xffb938, transparent: true, opacity: 0.62, depthWrite: false });
    const laid = new THREE.Group(); scene.add(laid);
    const ghosts = new THREE.Group(); scene.add(ghosts);
    // the saw's groove, growing as you drag; the hollows left in the snow where blocks came out
    const cutMark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x5a7da8, transparent: true, opacity: 0.6, depthWrite: false }));
    cutMark.rotation.x = -Math.PI / 2; cutMark.visible = false; scene.add(cutMark);
    const hollowMat = new THREE.MeshBasicMaterial({ color: 0x8aa6ca, transparent: true, opacity: 0.4, depthWrite: false });
    const hollowGeo = new THREE.PlaneGeometry(1.04, 0.4);
    const hollows = new THREE.Group(); scene.add(hollows);
    // where to start: a block's outline on the snow, breathing ("cut here")
    const hint = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0x2f62a8, transparent: true, opacity: 0.7, depthWrite: false }));
    hint.rotation.x = -Math.PI / 2; scene.add(hint);
    // snow puffs, and a light snowfall
    const puffTex = soft(64), puffs = [];
    for (let i = 0; i < 70; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData = { life: 0, v: new THREE.Vector3(), size: 1 }; scene.add(s); puffs.push(s); }
    const FLAKES = 420, fp = new Float32Array(FLAKES * 3);
    for (let i = 0; i < FLAKES; i++) { fp[i * 3] = (Math.random() - 0.5) * 30; fp[i * 3 + 1] = Math.random() * 12; fp[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    const flakeGeo = new THREE.BufferGeometry(); flakeGeo.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ map: soft(32), size: 0.07, transparent: true, depthWrite: false, opacity: 0.85 }));
    flakes.frustumCulled = false; scene.add(flakes);
    const chunkGeo = new THREE.BoxGeometry(0.16, 0.12, 0.14);
    const tunnel = new THREE.Group(); scene.add(tunnel);
    for (const g of tunnelGeometry()) { const m = new THREE.Mesh(g, blockMat); m.castShadow = m.receiveShadow = true; tunnel.add(m); }
    R = { renderer, scene, camera, sun, blockMat, ghostMat, ghostHot, laid, ghosts, cutMark, hollowMat, hollowGeo, hollows, hint, puffs, flakes, chunkGeo, chunks: [], tunnel, slotGeo: new Map(), frames: SLOTS.map((s) => slotFrame(s)) };
  }

  /* ============================= state ============================= */
  let filled = new Set(), wasDone = false, raf = 0, last = 0, hideT = 0, open_ = false;
  let view = 0, viewWant = 0, camH = 1.75, viewR = 5, bump = 0, doneShown = false;
  let drag = null;   // { id, x, y, start (on the snow, while sawing), sky, view0 }
  let carry = null;  // { mesh, vel, target, q (its turn, before the swing), slot (where it would go), home (where it was lifted from) }
  const flying = []; // blocks on their way: into a place { mesh, slot, from, fromQ, t } or down to the snow { mesh, vel, spin, t }
  const geoOf = (slot) => { if (!R.slotGeo.has(slot.id)) R.slotGeo.set(slot.id, blockGeometry(slot)); return R.slotGeo.get(slot.id); };
  const frame = (slot) => R.frames[slot.id];
  const play = (name, o) => { if (sfx) try { sfx.play(name, o); } catch { /* no sound */ } };
  function layAt(slot) { // a block standing in its place
    const m = new THREE.Mesh(geoOf(slot), R.blockMat); m.castShadow = m.receiveShadow = true;
    const f = frame(slot); m.position.copy(f.pos); m.quaternion.copy(f.quat); m.userData.slot = slot.id;
    R.laid.add(m); return m;
  }
  function relay() {
    while (R.laid.children.length) R.laid.remove(R.laid.children[0]);
    for (const s of SLOTS) if (filled.has(s.id)) layAt(s);
    R.tunnel.visible = groundDone(filled);
  }
  const ringsUp = () => { let top = -1; for (const s of SLOTS) if (filled.has(s.id)) top = Math.max(top, s.ring); return top; };
  function words(note = '') {
    const n = filled.size;
    $('.ig-count').textContent = tt('{n} / {all} blocks', { n, all: LAYABLE });
    $('.ig-done').disabled = !groundDone(filled);
    $('.ig-hint').textContent = note || (!n ? tt('Drag across the snow to cut a block, then carry it to the ring')
      : !groundDone(filled) ? tt('Close the ground ring · the doorway stays open')
        : n < LAYABLE ? tt('Lay the rings higher, each block across a joint below · or tap Done') : tt('The dome is closed! Tap Done'));
  }
  /** can this block come off: does everything else still stand without it */
  function liftable(id) {
    const without = new Set(filled); without.delete(id);
    for (const s of SLOTS) {
      if (!without.has(s.id) || s.ring === 0) continue;
      const t = new Set(without); t.delete(s.id);
      if (!supported(s, t)) return false;
    }
    return true;
  }

  /* ============================= input ============================= */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), V = new THREE.Vector3(), OUT = new THREE.Vector3(), FEET = new THREE.Vector3(), SZ = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function rayAt(e) { const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, R.camera); }
  function groundHit(e, out) { rayAt(e); return ray.ray.intersectPlane(groundPlane, out); }
  const canCut = (p) => !!p && Math.hypot(p.x, p.z) > CLEAR && p.distanceTo(FEET.set(R.camera.position.x, 0, R.camera.position.z)) < REACH;
  /** the place a carried block would go: of the places a block can stand now, the one nearest the finger on screen
   *  (and turned toward you: the near side of the dome is the one you can reach) */
  function nearestSlot(e) {
    const r = cv.getBoundingClientRect();
    let best = null, bd = SNAP_PX * SNAP_PX;
    for (const s of SLOTS) {
      if (!supported(s, filled)) continue;
      const f = frame(s);
      OUT.set(0, 0, 1).applyQuaternion(f.quat);
      const facing = V.copy(R.camera.position).sub(f.pos).normalize().dot(OUT);
      if (facing < -0.2) continue;
      V.copy(f.pos).project(R.camera);
      if (V.z > 1) continue;
      const sx = (V.x * 0.5 + 0.5) * r.width + r.left, sy = (-V.y * 0.5 + 0.5) * r.height + r.top;
      const d = (sx - e.clientX) ** 2 + (sy - e.clientY) ** 2 - facing * 600;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function onDown(e) {
    if (!R || !open_ || drag) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
    // a laid block: take it back off (when nothing rests on it)
    rayAt(e);
    const hit = !carry && ray.intersectObjects(R.laid.children, false)[0];
    if (hit) {
      const id = hit.object.userData.slot;
      if (liftable(id)) {
        filled.delete(id); R.laid.remove(hit.object);
        const m = hit.object; m.scale.set(1, 1, 1); R.scene.add(m);
        carry = { mesh: m, vel: new THREE.Vector3(0, 1.5, 0), target: m.position.clone(), q: m.quaternion.clone(), slot: SLOTS[id], home: SLOTS[id] };
        R.tunnel.visible = groundDone(filled);
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        ghostsOn(); ghostHot(carry.slot);
        puff(hit.point, 4); play('pluck', { rate: 0.6 });
        words(); onChange(encode(filled));
        return;
      }
      hit.object.userData.shake = 0.35;
      words(tt('A block above rests on this one'));
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sky: true, view0: viewWant };
      return;
    }
    const p = groundHit(e, new THREE.Vector3());
    if (canCut(p)) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: p.clone() }; R.hint.visible = false; }
    else drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sky: true, view0: viewWant }; // turning round the igloo
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.sky) { viewWant = drag.view0 - ((e.clientX - drag.x) / Math.max(240, cv.clientWidth)) * 2.6; return; }
    if (carry) { aimCarry(e); return; }
    if (!drag.start) return;
    const p = groundHit(e, new THREE.Vector3());
    if (!p) return;
    // the saw's groove along the snow, from where you began toward the finger (a block's length at most)
    const d = Math.min(1.0, p.distanceTo(drag.start)), a = Math.atan2(p.z - drag.start.z, p.x - drag.start.x);
    R.cutMark.visible = d > 0.04;
    R.cutMark.position.set(drag.start.x + Math.cos(a) * d / 2, 0.02, drag.start.z + Math.sin(a) * d / 2);
    R.cutMark.scale.set(Math.max(0.02, d), 0.36, 1);
    R.cutMark.rotation.set(-Math.PI / 2, 0, -a);
    if (Math.random() < 0.25) puff(p, 1, 0.4);
    if (d >= CUT_LEN) cutOut(drag.start, a);
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    R.cutMark.visible = false;
    if (carry) letGo();
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, onUp);
  root.querySelectorAll('.ig-turn').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); viewWant += Number(b.dataset.d) * Math.PI / 4; }));
  $('.ig-done').addEventListener('click', () => { if (groundDone(filled)) close(true); });
  $('.ig-x').addEventListener('click', () => close(false));
  addEventListener('keydown', (e) => {
    if (!open_) return;
    e.stopPropagation(); // the game's own keys wait while you build
    if (e.code === 'Escape') close(false);
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') viewWant -= Math.PI / 4;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') viewWant += Math.PI / 4;
    if (e.code === 'Enter' && groundDone(filled)) close(true);
  }, true);

  /** the block comes free of the snow: it lifts into your hands, and a hollow is left where it was */
  function cutOut(start, a) {
    drag.start = null;
    R.cutMark.visible = false;
    const geo = new THREE.BoxGeometry(1.0, 0.42, 0.36, 4, 2, 2);
    { // a hand-sawn block: its edges eased, a little uneven, a cold blue in its shadows
      const p = geo.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const ex = Math.abs(x) / 0.5, ey = Math.abs(y) / 0.21, ez = Math.abs(z) / 0.18;
        const k = 1 - 0.07 * Math.max(0, ex + ey + ez - 2.2);
        p.setXYZ(i, x * k + (Math.random() - 0.5) * 0.008, y * k, z * k);
        const t = 0.93 + Math.random() * 0.05;
        col.push(0.87 * t, 0.92 * t, 1.0 * t);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    }
    const m = new THREE.Mesh(geo, R.blockMat); m.castShadow = true; m.userData.own = true;
    const mid = new THREE.Vector3(start.x + Math.cos(a) * 0.5, 0, start.z + Math.sin(a) * 0.5);
    m.position.set(mid.x, -0.12, mid.z); m.rotation.y = -a;
    R.scene.add(m);
    carry = { mesh: m, vel: new THREE.Vector3(0, 3.4, 0), target: new THREE.Vector3(mid.x, 0.85, mid.z), q: m.quaternion.clone(), slot: null, home: null };
    const h = new THREE.Mesh(R.hollowGeo, R.hollowMat); h.rotation.set(-Math.PI / 2, 0, -a); h.position.set(mid.x, 0.015, mid.z);
    R.hollows.add(h); if (R.hollows.children.length > 40) R.hollows.remove(R.hollows.children[0]);
    puff(mid, 9); play('chop', { rate: 0.62 });
    ghostsOn();
  }
  /** where the carried block wants to be: just off its place in the wall (glowing there) when one is near the finger,
   *  else over the snow under it */
  function aimCarry(e) {
    const s = nearestSlot(e);
    if (s !== carry.slot) { carry.slot = s; ghostHot(s); }
    if (s) {
      const f = frame(s);
      OUT.set(0, 0, 1).applyQuaternion(f.quat);
      carry.target.copy(f.pos).addScaledVector(OUT, 0.5).add(V.set(0, 0.18, 0));
      return;
    }
    // over the snow under the finger (never right in your face: at least a few steps out along the same line)
    const p = groundHit(e, V);
    const d = p ? clamp(p.distanceTo(R.camera.position), 3.2, 8) : 3.4;
    carry.target.copy(ray.ray.origin).addScaledVector(ray.ray.direction, d);
    carry.target.y = Math.max(0.45, carry.target.y + 0.4);
  }
  function ghostsOn() {
    ghostsOff();
    for (const s of SLOTS) {
      if (!supported(s, filled)) continue;
      const g = new THREE.Mesh(geoOf(s), R.ghostMat);
      const f = frame(s); g.position.copy(f.pos); g.quaternion.copy(f.quat); g.userData.slot = s.id;
      R.ghosts.add(g);
    }
  }
  function ghostHot(s) { for (const g of R.ghosts.children) g.material = s && g.userData.slot === s.id ? R.ghostHot : R.ghostMat; }
  function ghostsOff() { while (R.ghosts.children.length) R.ghosts.remove(R.ghosts.children[0]); }
  function letGo() {
    const c = carry; carry = null;
    ghostsOff();
    if (c.slot && supported(c.slot, filled)) {
      // into its place: it swings over, turns true and sets down with a bump
      filled.add(c.slot.id);
      flying.push({ mesh: c.mesh, slot: c.slot, from: c.mesh.position.clone(), fromQ: c.mesh.quaternion.clone(), t: 0 });
      onChange(encode(filled));
      words();
      return;
    }
    // nowhere to go: it drops into the snow and breaks
    flying.push({ mesh: c.mesh, slot: null, vel: c.vel.clone().multiplyScalar(0.5), spin: new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4), t: 0 });
    words(c.home ? tt('Taken back · it broke in the snow') : '');
  }

  /* ============================= snow ============================= */
  function puff(at, n, size = 1) {
    let k = 0;
    for (const s of R.puffs) {
      if (k >= n) break;
      if (s.userData.life > 0) continue;
      s.visible = true; s.position.set(at.x + (Math.random() - 0.5) * 0.6, at.y + 0.1 + Math.random() * 0.2, at.z + (Math.random() - 0.5) * 0.6);
      s.userData.life = (0.9 + Math.random() * 0.5) * size; s.userData.size = size;
      s.userData.v.set((Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4);
      k++;
    }
  }
  function burst(m) { // a dropped block breaks into lumps that tumble and melt away
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Mesh(R.chunkGeo, R.blockMat); c.castShadow = true;
      c.position.set(m.position.x + (Math.random() - 0.5) * 0.7, m.position.y + Math.random() * 0.2, m.position.z + (Math.random() - 0.5) * 0.3);
      const s = 0.6 + Math.random() * 0.8; c.scale.setScalar(s);
      c.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3), spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, 0), life: 1.6, s };
      R.scene.add(c); R.chunks.push(c);
    }
    puff(m.position, 10);
    play('mine', { rate: 0.55 });
    R.scene.remove(m);
    if (m.userData.own) m.geometry.dispose();
  }

  /* ============================= every frame ============================= */
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
  function step(dt, now) {
    // walking round: the view eases to where you asked; your eye rises as the dome does
    view += (viewWant - view) * Math.min(1, dt * 5);
    const up = ringsUp();
    camH += ((1.75 + Math.max(0, up - 1) * 0.14) - camH) * Math.min(1, dt * 2);
    bump *= Math.exp(-dt * 14);
    const cx = Math.sin(view) * viewR, cz = Math.cos(view) * viewR;
    R.camera.position.set(cx, camH - bump * 0.03, cz);
    R.camera.lookAt(Math.sin(view) * 1.0, 0.15 + Math.max(0, up) * 0.12, Math.cos(view) * 1.0);
    // the place to start cutting, until the first block comes free
    R.hint.visible = !filled.size && !carry && !drag && !flying.length;
    if (R.hint.visible) {
      const fx = -Math.sin(view), fz = -Math.cos(view), lx = -Math.cos(view), lz = Math.sin(view); // ahead, and to the left
      R.hint.position.set(cx + fx * 2.3 + lx * 0.3, 0.02, cz + fz * 2.3 + lz * 0.3);
      R.hint.scale.set(1.25, 0.6, 1);
      R.hint.rotation.set(-Math.PI / 2, 0, view);
      R.hint.material.opacity = 0.35 + 0.3 * Math.sin(now / 260);
    }
    // the carried block: on a spring toward where it should be, heavy, swinging a little behind the finger
    if (carry) {
      const m = carry.mesh;
      V.copy(carry.target).sub(m.position);
      carry.vel.addScaledVector(V, 55 * dt).multiplyScalar(Math.exp(-8 * dt));
      carry.vel.y -= 1.6 * dt;
      m.position.addScaledVector(carry.vel, dt);
      const want = carry.slot ? frame(carry.slot).quat : tmpQ.setFromEuler(tmpE.set(0, view, 0));
      carry.q.slerp(want, Math.min(1, dt * 7));
      m.quaternion.copy(carry.q).multiply(tmpQ.setFromEuler(tmpE.set(clamp(carry.vel.z * 0.05, -0.3, 0.3), 0, clamp(-carry.vel.x * 0.05, -0.3, 0.3))));
    }
    // laying and dropping
    for (let i = flying.length - 1; i >= 0; i--) {
      const b = flying[i]; b.t += dt;
      if (b.slot) {
        const f = frame(b.slot), k = ease(Math.min(1, b.t / LAND));
        b.mesh.position.lerpVectors(b.from, f.pos, k).addScaledVector(UP, Math.sin(k * Math.PI) * 0.22);
        b.mesh.quaternion.slerpQuaternions(b.fromQ, f.quat, k);
        if (b.t >= LAND) {
          R.scene.remove(b.mesh); if (b.mesh.userData.own) b.mesh.geometry.dispose();
          const m = layAt(b.slot); m.userData.land = 0.28;
          puff(f.pos, 6); play('chop', { rate: 0.45, vol: 0.8 }); bump = 1;
          flying.splice(i, 1);
          const tun = groundDone(filled);
          if (tun && !R.tunnel.visible) { puff(V.set(0, 0.4, IG_R + 0.6), 14); words(tt('The ground ring is closed: the doorway is cut through')); }
          R.tunnel.visible = tun;
          if (filled.size === LAYABLE && !doneShown) { doneShown = true; for (let n = 0; n < 3; n++) puff(V.set(0, IG.Ri * IG.ys + 0.2, 0), 8, 1.4); words(); }
        }
      } else {
        b.vel.y -= 9.8 * dt; b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += b.spin.x * dt; b.mesh.rotation.z += b.spin.z * dt;
        if (b.mesh.position.y < 0.22) { burst(b.mesh); flying.splice(i, 1); }
      }
    }
    // a block just set down squashes and settles; one that holds others up shivers when you try to lift it
    for (const m of R.laid.children) {
      const f = frame(SLOTS[m.userData.slot]);
      if (m.userData.land > 0) { m.userData.land -= dt; const k = Math.max(0, m.userData.land / 0.28); m.scale.set(1 + 0.04 * k, 1 - 0.08 * k, 1 + 0.04 * k); }
      if (m.userData.shake > 0) {
        m.userData.shake -= dt;
        if (m.userData.shake > 0) m.position.copy(f.pos).addScaledVector(OUT.set(1, 0, 0).applyQuaternion(f.quat), Math.sin(m.userData.shake * 70) * 0.018);
        else m.position.copy(f.pos);
      }
    }
    for (const s of R.puffs) {
      const u = s.userData; if (u.life <= 0) continue;
      u.life -= dt; s.position.addScaledVector(u.v, dt); u.v.multiplyScalar(Math.exp(-2 * dt));
      const k = Math.max(0, u.life); s.scale.setScalar((0.25 + (1.4 - k) * 0.5) * u.size); s.material.opacity = Math.min(1, k) * 0.7;
      if (u.life <= 0) s.visible = false;
    }
    for (let i = R.chunks.length - 1; i >= 0; i--) {
      const c = R.chunks[i], u = c.userData; u.life -= dt;
      u.v.y -= 9.8 * dt; c.position.addScaledVector(u.v, dt); c.rotation.x += u.spin.x * dt; c.rotation.y += u.spin.y * dt;
      if (c.position.y < 0.06) { c.position.y = 0.06; u.v.multiplyScalar(0.3); u.v.y = Math.abs(u.v.y) * 0.3; u.spin.multiplyScalar(0.5); }
      c.scale.setScalar(u.s * Math.max(0.01, Math.min(1, u.life)));
      if (u.life <= 0) { R.scene.remove(c); R.chunks.splice(i, 1); }
    }
    // the snowfall drifts down round you
    const fpos = R.flakes.geometry.attributes.position, a = fpos.array;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * (0.5 + (i % 7) * 0.06); a[i] += Math.sin(now / 900 + i) * dt * 0.15;
      if (a[i + 1] < 0) { a[i + 1] = 10 + Math.random() * 2; a[i] = cx + (Math.random() - 0.5) * 30; a[i + 2] = cz + (Math.random() - 0.5) * 30; }
    }
    fpos.needsUpdate = true;
  }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const asp = w / h;
    // a tall phone stands back a little and sees more, so the whole ring stays in view
    viewR = clamp(5 + (1.2 - asp) * 1.3, 5, 6);
    const fov = clamp(50 + (1.2 - asp) * 30, 50, 70);
    R.renderer.getSize(SZ);
    if (SZ.x !== w || SZ.y !== h) R.renderer.setSize(w, h, false);
    if (R.camera.aspect !== asp || R.camera.fov !== fov) { R.camera.aspect = asp; R.camera.fov = fov; R.camera.updateProjectionMatrix(); }
  }
  function loop(now) {
    if (!open_) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    resize(); step(dt, now);
    R.renderer.render(R.scene, R.camera);
    raf = requestAnimationFrame(loop);
  }

  /* ============================= open, close ============================= */
  /** shape: the igloo as it stands; done: it was already called finished */
  function open(shape = '0', done = false) {
    if (!R) build();
    filled = decode(shape); wasDone = !!done; doneShown = filled.size === LAYABLE;
    carry = null; drag = null; flying.length = 0; last = 0;
    ghostsOff();
    while (R.hollows.children.length) R.hollows.remove(R.hollows.children[0]);
    view = viewWant = 0; camH = 1.75; bump = 0;
    relay(); words();
    clearTimeout(hideT);
    root.hidden = false; root.classList.remove('on'); void root.offsetWidth; root.classList.add('on');
    document.body.classList.add('igloo-on');
    open_ = true;
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function close(done = false) {
    if (!open_) return;
    if (carry) { R.scene.remove(carry.mesh); if (carry.home) filled.add(carry.home.id); else carry.mesh.geometry.dispose(); carry = null; } // a block in hand goes back where it was
    for (const b of flying) { R.scene.remove(b.mesh); if (b.mesh.userData.own) b.mesh.geometry.dispose(); } // (those on their way into place are counted already)
    flying.length = 0;
    for (const c of R.chunks) R.scene.remove(c);
    R.chunks.length = 0;
    ghostsOff();
    const keep = groundDone(filled) && (done || wasDone);
    open_ = false; cancelAnimationFrame(raf);
    onSave(encode(filled), keep);
    root.classList.remove('on'); document.body.classList.remove('igloo-on');
    hideT = setTimeout(() => { if (!open_) root.hidden = true; }, 560);
    onClose(keep);
  }
  return {
    open, close,
    get active() { return open_; },
    /** testing aids */
    get filled() { return filled; },
    lay(id) { const s = SLOTS[id]; if (!R || !s || !supported(s, filled)) return false; filled.add(id); layAt(s); R.tunnel.visible = groundDone(filled); words(); onChange(encode(filled)); return true; },
    turn(d) { viewWant += d * Math.PI / 4; },
    /** where a point of the game's scene is on the screen (client px): a slot's middle by number, or 'hint' */
    screenOf(what) {
      if (!R) return null;
      const p = what === 'hint' ? R.hint.position.clone() : what === 'carry' ? (carry ? carry.mesh.position.clone() : null) : frame(SLOTS[what]).pos.clone();
      if (!p) return null;
      p.project(R.camera);
      const r = cv.getBoundingClientRect();
      return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
    },
    get carrying() { return !!carry; },
  };
}
