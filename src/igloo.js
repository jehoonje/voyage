// Building an igloo, in 3D and full screen, through your own eyes (as the coffee is made: coffee.js).
//
// A snowfield, the building ground marked in the middle with its doorway kept clear toward you, and round it a dotted
// ring of good packed snow. Drag along that snow and a saw cuts a block as long as you drag (short ones for the tight
// rings near the top, a long one to close the roof); it lifts out and waits. Drag it into the middle and let go: it
// settles wherever you set it — on the snow or on the blocks already there — turned to run round the middle and slid
// snug against its neighbours. Then it has to stand: a block that hangs too far in falls (packed snow leans on its
// neighbours in the ring, so a closed ring can lean in further than a lone block), and what rested on it falls with it
// (iglooBlocks.js works out what stands). Close the walls and the roof and it is done. A laid block with nothing on it
// can be dragged off again. Walk round it with the arrows, or drag the sky (up and down to look from higher).
import * as THREE from 'three';
import { BL, QUARRY, BUILD_R, DOOR, MAX_BLOCKS, place, unstable, restingOn, enclosure, encodeBlocks, decodeBlocks, blockGeo, blockMatrix, lenOf, nextSlots, freeSlots, windowMat, ringAt, geoFor, baseRing, slotEdgesFor, entranceGeo, entranceAt, entranceSpan, hasEntrance } from './iglooBlocks.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const LAND = 0.3;              // seconds for a block to swing into its place
const AUTO_FLY = 0.34;         // auto-build: seconds a block flies from the snow to its place
const SAW_MIN = 0.4;           // m: a saw stroke this long cuts a block out (every block BL.L long)
const UP = new THREE.Vector3(0, 1, 0);

/**
 * tt: the game's words; sfx: its sounds (optional)
 * onChange(shape)            a block laid, fallen or taken back (kept in the save at once)
 * onSave(shape, done)        the game put away: the igloo as it stands, and whether it is closed (done)
 * onClose(done)              after that
 */
export function createIglooGame({ tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s), sfx = null, onChange = () => {}, onSave = () => {}, onClose = () => {} } = {}) {
  if (typeof document === 'undefined') return { open() {}, close() {}, get active() { return false; } };
  const root = document.createElement('div');
  root.id = 'igloo'; root.hidden = true;
  root.innerHTML = `<div class="ig-card" role="dialog" aria-label="${tt('Build your igloo')}">
      <div class="ig-stage"><canvas class="ig-cv" aria-hidden="true"></canvas></div>
      <div class="ig-guide" hidden><span class="ig-pulse" aria-hidden="true"></span><span class="ig-finger" aria-hidden="true"></span><span class="ig-bubble"></span></div>
      <div class="ig-head"><b class="ig-title">${tt('Build your igloo')}</b>
        <ol class="ig-steps">${['Saw a block', 'Carry it', 'Ring by ring', 'Close the roof'].map((w, i) => `<li data-s="${i + 1}"><i>${i + 1}</i><span>${tt(w)}</span></li>`).join('')}</ol>
        <span class="ig-hint"></span></div>
      <div class="ig-foot">
        <button type="button" class="ig-turn" data-d="-1" aria-label="${tt('Walk round to the left')}">◀</button>
        <button type="button" class="ig-turn" data-d="1" aria-label="${tt('Walk round to the right')}">▶</button>
        <button type="button" class="ig-reset" aria-label="${tt('Knock it all down')}">↺</button>
        <button type="button" class="ig-door" aria-pressed="false">${tt('Entrance')}</button>
        <button type="button" class="ig-win" aria-pressed="false">${tt('Window')}</button>
        <button type="button" class="ig-auto">${tt('Auto-build')}</button>
        <span class="ig-gap"></span>
        <span class="ig-count"></span>
        <button type="button" class="ig-done">${tt('Done')}</button>
      </div>
      <button type="button" class="ig-x close-x" aria-label="${tt('Close')}">✕</button>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cv = $('.ig-cv'), guide = $('.ig-guide'), bubble = guide.querySelector('.ig-bubble');

  /* ============================= the scene (built the first time it opens) ============================= */
  let R = null;
  function snowTex(bright = false) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = bright ? '#fbfdff' : '#f3f6fa'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { const v = Math.random(); g.fillStyle = `rgba(${170 + v * 60},${190 + v * 50},${215 + v * 35},${(bright ? 0.04 : 0.07) + Math.random() * 0.1})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2); }
    for (let i = 0; i < (bright ? 260 : 90); i++) { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); } // glints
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
  /** a dotted circle lying on the snow */
  function dots(r, color, opacity, n = Math.round(r * 18)) {
    const geo = new THREE.BufferGeometry(), pos = [];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 0.5) / n) * Math.PI * 2;
      for (const [a, rr] of [[a0, r - 0.03], [a1, r - 0.03], [a1, r + 0.03], [a0, r - 0.03], [a1, r + 0.03], [a0, r + 0.03]]) pos.push(Math.sin(a) * rr, 0, Math.cos(a) * rr);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    m.position.y = 0.014; return m;
  }
  function build() {
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the colours as they are written, as the world draws them (main.js)
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256;
    { const g = sky.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#5f80aa'); gr.addColorStop(0.5, '#a9c1dc'); gr.addColorStop(0.78, '#e4e0dc'); gr.addColorStop(1, '#f2ebe2'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); }
    scene.background = new THREE.CanvasTexture(sky);
    scene.fog = new THREE.Fog(0xd6dfe9, 26, 100);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 220);
    // the world's light (sky.js): a cool sky over a pale ground, and a low warm sun from the side, so each block's
    // faces turn from bright to blue-grey and the joints between them show
    scene.add(new THREE.HemisphereLight(0xc8dbf4, 0xa2b0c0, 0.72 * Math.PI));
    const sun = new THREE.DirectionalLight(0xfff1dc, 0.78 * Math.PI); sun.position.set(-8, 9, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220, 110, 110), new THREE.MeshLambertMaterial({ map: snowTex(), color: 0xf2f6fb }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    { const p = ground.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y); const k = clamp((d - 14) / 24, 0, 1); p.setZ(i, k * (Math.sin(x * 0.13) * 0.6 + Math.cos(y * 0.11 + x * 0.05) * 0.8 + Math.sin(x * 0.031 - y * 0.027) * 2.4)); }
      ground.geometry.computeVertexNormals(); }
    scene.add(ground);
    const firMat = new THREE.MeshLambertMaterial({ color: 0x2c4a3c }), capMat = new THREE.MeshLambertMaterial({ color: 0xeef3f8 });
    const cone1 = new THREE.ConeGeometry(1, 1, 7), trunk = new THREE.CylinderGeometry(0.08, 0.1, 1, 5), trunkMat = new THREE.MeshLambertMaterial({ color: 0x3e3024 });
    for (let i = 0; i < 54; i++) {
      const a = (i / 54) * Math.PI * 2 + Math.random() * 0.09, d = 22 + Math.random() * 34, h = 3 + Math.random() * 4.5;
      const f = new THREE.Group(); f.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      const t = new THREE.Mesh(trunk, trunkMat); t.scale.set(1, h * 0.25, 1); t.position.y = h * 0.12; f.add(t);
      for (let k = 0; k < 3; k++) {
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
    // the building ground: a trodden circle with a darker edge; the doorway's lane in red, a stick either side
    const yard = BUILD_R + 0.35;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(yard, 64), new THREE.MeshBasicMaterial({ color: 0x8eaacb, transparent: true, opacity: 0.18, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.011; scene.add(floor);
    const edge = new THREE.Mesh(new THREE.RingGeometry(yard - 0.03, yard + 0.03, 96), new THREE.MeshBasicMaterial({ color: 0x4f6f98, transparent: true, opacity: 0.6, depthWrite: false }));
    edge.rotation.x = -Math.PI / 2; edge.position.y = 0.012; scene.add(edge);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, yard + 0.3), new THREE.MeshBasicMaterial({ color: 0xd24a2c, transparent: true, opacity: 0.32, depthWrite: false }));
    lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.013, (yard + 0.3) / 2); scene.add(lane);
    const stickMat = new THREE.MeshLambertMaterial({ color: 0x4e3a28 }), ragMat = new THREE.MeshLambertMaterial({ color: 0xd8412f, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.0, 6), stickMat);
      st.position.set(s * (DOOR.w / 2 + 0.06), 0.45, yard + 0.25); st.rotation.z = s * 0.08; st.castShadow = true; scene.add(st);
      const rag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), ragMat);
      rag.position.set(s * (DOOR.w / 2 + 0.06) + 0.08, 0.88, yard + 0.25); scene.add(rag);
    }
    // the ring of good snow to cut from: fresher, glinting, between two dotted lines
    const quarry = new THREE.Mesh(new THREE.RingGeometry(QUARRY[0], QUARRY[1], 96, 1), new THREE.MeshLambertMaterial({ map: snowTex(true), color: 0xd9ecff, transparent: true, opacity: 0.9, depthWrite: false }));
    quarry.rotation.x = -Math.PI / 2; quarry.position.y = 0.008; quarry.receiveShadow = true; scene.add(quarry);
    const qIn = dots(QUARRY[0], 0x2f5f9e, 0.75), qOut = dots(QUARRY[1], 0x2f5f9e, 0.6);
    scene.add(qIn, qOut);
    const blockMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff });
    const ghostOk = new THREE.MeshBasicMaterial({ color: 0x7fd3ff, transparent: true, opacity: 0.38, depthWrite: false });
    const ghostBad = new THREE.MeshBasicMaterial({ color: 0xff6a55, transparent: true, opacity: 0.4, depthWrite: false });
    const ghost = new THREE.Mesh(blockGeo(), ghostOk); ghost.visible = false; scene.add(ghost);
    // the places the next blocks go: pale blocks with a blue outline, breathing (iglooBlocks.nextSlots)
    const slotMat = new THREE.MeshBasicMaterial({ color: 0xa8dcff, transparent: true, opacity: 0.22, depthWrite: false });
    const slotEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(BL.L - 0.02, BL.H - 0.02, BL.D - 0.02));
    const slotLine = new THREE.LineBasicMaterial({ color: 0x2f62a8, transparent: true, opacity: 0.7, depthWrite: false });
    const slots = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(blockGeo(BL.L), slotMat); m.add(new THREE.LineSegments(slotEdges, slotLine));
      m.visible = false; m.renderOrder = 2; scene.add(m); slots.push(m);
    }
    const laid = new THREE.Group(); scene.add(laid);
    // the entrance: an arched porch over the doorway (the Entrance button puts it up, or takes it down)
    const entrance = new THREE.Mesh(entranceGeo(), blockMat); entrance.castShadow = entrance.receiveShadow = true; entrance.visible = false; scene.add(entrance);
    const cutMark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x5a7da8, transparent: true, opacity: 0.6, depthWrite: false }));
    cutMark.rotation.x = -Math.PI / 2; cutMark.visible = false; scene.add(cutMark);
    const hollowMat = new THREE.MeshBasicMaterial({ color: 0x8aa6ca, transparent: true, opacity: 0.4, depthWrite: false });
    const hollows = new THREE.Group(); scene.add(hollows);
    // where to start: a block's outline on the good snow, breathing
    const hint = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0x2f62a8, transparent: true, opacity: 0.7, depthWrite: false }));
    hint.rotation.x = -Math.PI / 2; scene.add(hint);
    const puffTex = soft(64), puffs = [];
    for (let i = 0; i < 80; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData = { life: 0, v: new THREE.Vector3(), size: 1 }; scene.add(s); puffs.push(s); }
    const FLAKES = 420, fp = new Float32Array(FLAKES * 3);
    for (let i = 0; i < FLAKES; i++) { fp[i * 3] = (Math.random() - 0.5) * 30; fp[i * 3 + 1] = Math.random() * 12; fp[i * 3 + 2] = (Math.random() - 0.5) * 30; }
    const flakeGeo = new THREE.BufferGeometry(); flakeGeo.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ map: soft(32), size: 0.07, transparent: true, depthWrite: false, opacity: 0.85 }));
    flakes.frustumCulled = false; scene.add(flakes);
    const chunkGeo = new THREE.BoxGeometry(0.16, 0.12, 0.14);
    { const n = chunkGeo.attributes.position.count, c = []; for (let i = 0; i < n; i++) c.push(0.85, 0.9, 0.97); chunkGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); } // (the blocks' material takes its colour from the vertices)
    R = { renderer, scene, camera, blockMat, entrance, sticks: scene.children.filter((o) => o.isMesh && (o.material === stickMat || o.material === ragMat)), ghostOk, ghostBad, ghost, laid, cutMark, hollowMat, hollows, hint, puffs, flakes, chunkGeo, chunks: [], slots, slotMat, slotLine };
  }

  /* ============================= state ============================= */
  let blocks = [], meshes = [], raf = 0, last = 0, hideT = 0, open_ = false;
  let view = 0, viewWant = 0, elev = 0.3, elevWant = 0.3, viewR = 6, topH = 0, bump = 0;
  let drag = null;     // { id, x, y, kind: 'saw' | 'sky' | 'carry', start, view0, elev0 }
  let waiting = null;  // a block cut and lifted out, lying on the snow: { mesh, l }
  let carry = null;    // { mesh, l, vel, q, target, cand }
  let winMode = false; // tapping a wall block turns it into a window of clear ice (and back)
  let free = [];       // every place a block can go now (freeSlots): a carried block near one goes straight into it
  let auto = null; // auto-build under way: { t (till the next block), n (blocks so far) }
  let closed = false, cutThisTime = 0, placedThisTime = 0, note = '', noteT = 0, cascadeT = 0;
  let sug = { kind: '', slots: [] }; // where the next blocks go
  const flying = [];   // blocks swinging into place: { mesh, b, from, fromQ, t }
  const falling = [];  // blocks toppling and falling: { mesh, phase, pivot, axis, th, om, p0, q0, vel, spin }
  const play = (name, o) => { if (sfx) try { sfx.play(name, o); } catch { /* no sound */ } };
  const blockMesh = (geo, win = false) => { const m = new THREE.Mesh(geo, win ? windowMat() : R.blockMat); m.castShadow = !win; m.receiveShadow = true; if (win) m.renderOrder = 1; return m; };
  const poseOf = (m, b) => { blockMatrix(b, m.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); return m; };
  function addLaid(b, fresh = false) {
    const m = poseOf(blockMesh(fresh ? blockGeo(lenOf(b)) : geoFor(b, baseRing(blocks.concat([b]))), !!b.win), b); m.userData.b = b;
    blocks.push(b); meshes.push(m); R.laid.add(m);
    return m;
  }
  function removeLaid(i) {
    const m = meshes[i];
    blocks.splice(i, 1); meshes.splice(i, 1); R.laid.remove(m);
    return m;
  }
  function relay() {
    while (R.laid.children.length) R.laid.remove(R.laid.children[0]);
    const list = blocks; blocks = []; meshes = [];
    for (const b of list) addLaid(b);
  }
  let entrance = false; // the arched porch over the doorway
  const shape = () => encodeBlocks(blocks, { entrance });
  function showEntrance() {
    if (!R) return;
    R.entrance.visible = entrance; if (entrance) { const sp = entranceSpan(blocks); R.entrance.geometry = entranceGeo(sp.depth); R.entrance.position.set(0, 0, sp.z0); }
    for (const o of R.sticks) o.visible = !entrance;
    const b = $('.ig-door'); b.setAttribute('aria-pressed', String(entrance)); b.classList.toggle('on', entrance);
  }
  function say(text, secs = 3) { note = text; noteT = secs; words(); }
  function words() {
    const n = blocks.length;
    $('.ig-count').textContent = tt('Blocks {n}', { n });
    $('.ig-done').disabled = !closed || !entrance || !!auto;
    $('.ig-door').classList.toggle('nudge', closed && !entrance && !auto);
    $('.ig-win').classList.toggle('on', winMode); $('.ig-win').setAttribute('aria-pressed', String(winMode));
    $('.ig-auto').disabled = closed || !!auto; $('.ig-auto').classList.toggle('on', !!auto);
    root.classList.toggle('ig-busy', !!auto);
    let h;
    if (note) h = note;
    else if (drag && drag.kind === 'saw') h = tt('Saw along the snow, then let go');
    else if (carry) h = carry.cand ? (carry.cand.ok ? tt('Let go to set it here') : tt(carry.cand.why)) : tt('Bring it into the circle');
    else if (waiting) h = tt('Drag the block into the circle and let go');
    else if (winMode) h = tt('Tap a wall block to make it a window · tap again to undo');
    else if (closed) h = entrance ? tt('Walls and roof are closed! Tap Done') : tt('Put up the entrance to finish');
    else if (!n) h = tt('Drag along the snow in the dotted ring to saw a block');
    else if (sug.kind === 'cap') h = tt('Nearly there: two blocks across the top close it');
    else h = tt('Fill the pale places · each ring a step further in, until the roof closes');
    $('.ig-hint').textContent = h;
    // the steps along the top: what you're doing now, and what's done
    const now = closed ? 5 : n ? (sug.kind === 'cap' ? 4 : 3) : carry || waiting ? 2 : 1;
    root.querySelectorAll('.ig-steps li').forEach((li) => { const k = +li.dataset.s; li.classList.toggle('on', k === now); li.classList.toggle('done', k < now); });
  }
  /** the closed walls and roof: Done lights up (and the first time, a puff of snow over the top) */
  function checkClosed() {
    const was = closed;
    closed = enclosure(blocks).closed && !falling.length;
    if (closed && !was) {
      say(entrance ? tt('Walls and roof are closed! Tap Done') : tt('Walls and roof are closed! Put up the entrance to finish'), 4);
      for (let k = 0; k < 3; k++) puff(new THREE.Vector3(0, topH + 0.2, 0), 9, 1.4);
      play('pluck', { rate: 0.8 });
    }
  }
  function changed() { sug = nextSlots(blocks); free = auto ? [] : freeSlots(blocks); checkClosed(); showEntrance(); words(); onChange(shape()); }
  /** what can't stand now falls (and then whatever that leaves without a footing, a moment later) */
  function settle() {
    const u = unstable(blocks);
    if (!u.length) { cascadeT = 0; changed(); return; }
    u.sort((a, b) => b.i - a.i);
    for (const e of u) {
      const m = removeLaid(e.i);
      topple(m, e);
    }
    say(tt('It couldn’t balance and fell'), 2.5);
    play('mine', { rate: 0.5 });
    cascadeT = 0.35;
    changed();
  }

  /* ============================= input ============================= */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), V = new THREE.Vector3(), SZ = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function rayAt(e) { const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, R.camera); }
  function groundHit(e, out) { rayAt(e); return ray.ray.intersectPlane(groundPlane, out); }
  const inQuarry = (p) => !!p && Math.hypot(p.x, p.z) > QUARRY[0] - 0.1 && Math.hypot(p.x, p.z) < QUARRY[1] + 0.2;
  function onDown(e) {
    if (!R || !open_ || drag || auto) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
    const base = { id: e.pointerId, x: e.clientX, y: e.clientY };
    rayAt(e);
    // the block waiting on the snow: pick it up
    if (waiting && ray.intersectObject(waiting.mesh, false).length) { startCarry(waiting.mesh, waiting.l, null); waiting = null; drag = { ...base, kind: 'carry' }; return; }
    // a laid block: take it back off, if nothing rests on it
    const hit = ray.intersectObjects(meshes, false)[0];
    if (winMode) { // (or, making windows: turn it to clear ice, or back to snow)
      const i = hit ? meshes.indexOf(hit.object) : -1, b = i >= 0 ? blocks[i] : null;
      if (b && ringAt(b)) {
        if (b.win) delete b.win; else b.win = true;
        hit.object.material = b.win ? windowMat() : R.blockMat; hit.object.castShadow = !b.win; hit.object.renderOrder = b.win ? 1 : 0;
        hit.object.userData.land = 0.2; puff(hit.point, 4, 0.7); play('pluck', { rate: b.win ? 1.6 : 1.1, vol: 0.7 });
        changed();
      } else if (b) say(tt('The top stays snow'), 1.5);
      drag = { ...base, kind: 'sky', view0: viewWant, elev0: elevWant };
      return;
    }
    if (hit) {
      const i = meshes.indexOf(hit.object);
      if (i >= 0 && !restingOn(blocks, i).length) {
        const b = blocks[i], m = removeLaid(i);
        startCarry(m, lenOf(b), b);
        drag = { ...base, kind: 'carry' };
        play('pluck', { rate: 0.6 }); puff(hit.point, 4);
        settle(); // (its neighbours may have leant on it)
        return;
      }
      if (i >= 0) { hit.object.userData.shake = 0.35; say(tt('A block above rests on this one'), 2); }
      drag = { ...base, kind: 'sky', view0: viewWant, elev0: elevWant };
      return;
    }
    const p = groundHit(e, new THREE.Vector3());
    if (inQuarry(p) && !carry) { drag = { ...base, kind: 'saw', start: p.clone(), len: 0, a: 0 }; R.hint.visible = false; words(); return; }
    drag = { ...base, kind: 'sky', view0: viewWant, elev0: elevWant }; // turning round the igloo, or looking from higher
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.kind === 'sky') {
      const w = Math.max(240, cv.clientWidth), h = Math.max(240, cv.clientHeight);
      viewWant = drag.view0 - ((e.clientX - drag.x) / w) * 2.6;
      elevWant = clamp(drag.elev0 + ((e.clientY - drag.y) / h) * 1.6, 0.1, 1.15);
      return;
    }
    if (drag.kind === 'carry') { if (carry) aimCarry(e); return; }
    const p = groundHit(e, new THREE.Vector3());
    if (!p) return;
    // the saw's groove along the snow, from where you began toward the finger (every block the same length)
    const d = Math.min(BL.L, p.distanceTo(drag.start)), a = Math.atan2(p.z - drag.start.z, p.x - drag.start.x);
    drag.len = d; drag.a = a;
    R.cutMark.visible = d > 0.04;
    R.cutMark.material.color.setHex(d >= SAW_MIN ? 0x2f62a8 : 0x7d97b8);
    R.cutMark.position.set(drag.start.x + Math.cos(a) * d / 2, 0.02, drag.start.z + Math.sin(a) * d / 2);
    R.cutMark.scale.set(Math.max(0.02, d), BL.D, 1);
    R.cutMark.rotation.set(-Math.PI / 2, 0, -a);
    if (Math.random() < 0.25) puff(p, 1, 0.4);
    words();
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    R.cutMark.visible = false;
    if (d.kind === 'saw') {
      if (d.len >= SAW_MIN) cutOut(d.start, d.a, BL.L);
      else say(tt('Drag a little further to saw a block'), 2);
      words();
      return;
    }
    if (d.kind === 'carry' && carry) letGo();
  }
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, onUp);
  root.querySelectorAll('.ig-turn').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); viewWant += Number(b.dataset.d) * Math.PI / 4; }));
  $('.ig-reset').addEventListener('click', () => { if (!auto) knockDown(); });
  $('.ig-auto').addEventListener('click', (e) => { e.stopPropagation(); startAuto(); });
  $('.ig-door').addEventListener('click', () => {
    entrance = !entrance;
    if (R && entrance) { const z = entranceSpan(blocks).front - 1; for (let k = 0; k < 3; k++) puff(new THREE.Vector3(0, 0.6 + k * 0.6, z + 0.5), 6, 0.9); play('chop', { rate: 0.5, vol: 0.8 }); bump = 1; }
    say(tt(entrance ? 'The entrance is up · walk in upright' : 'The entrance is down'), 2.5);
    changed();
  });
  $('.ig-done').addEventListener('click', () => { if (closed && entrance) close(true); });
  $('.ig-win').addEventListener('click', (e) => { e.stopPropagation(); if (auto) return; winMode = !winMode; if (winMode && carry) winMode = false; say(winMode ? tt('Tap a wall block to make it a window · tap again to undo') : '', winMode ? 3 : 0); words(); });
  $('.ig-x').addEventListener('click', () => close(false));
  addEventListener('keydown', (e) => {
    if (!open_) return;
    e.stopPropagation(); // the game's own keys wait while you build
    if (e.code === 'Escape') close(false);
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') viewWant -= Math.PI / 4;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') viewWant += Math.PI / 4;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') elevWant = clamp(elevWant + 0.2, 0.1, 1.15);
    if (e.code === 'ArrowDown' || e.code === 'KeyS') elevWant = clamp(elevWant - 0.2, 0.1, 1.15);
    if (e.code === 'Enter' && closed && entrance) close(true);
  }, true);

  /** the saw goes round: the block lifts out of the snow and lies beside its hollow, waiting to be carried */
  function cutOut(start, a, l) {
    if (waiting) { burst(waiting.mesh); waiting = null; }
    const mid = new THREE.Vector3(start.x + Math.cos(a) * l / 2, 0, start.z + Math.sin(a) * l / 2);
    const m = blockMesh(blockGeo(l));
    m.position.set(mid.x, -BL.H / 2, mid.z); m.rotation.set(0, -a, 0);
    m.userData.rise = { t: 0, y0: -BL.H / 2, y1: BL.H / 2 + 0.02 };
    R.scene.add(m);
    waiting = { mesh: m, l };
    const h = new THREE.Mesh(new THREE.PlaneGeometry(l + 0.04, BL.D), R.hollowMat); h.rotation.set(-Math.PI / 2, 0, -a); h.position.set(mid.x, 0.015, mid.z);
    R.hollows.add(h); if (R.hollows.children.length > 40) { const o = R.hollows.children[0]; R.hollows.remove(o); o.geometry.dispose(); }
    puff(mid, 9); play('chop', { rate: 0.62 });
    cutThisTime++;
    words();
  }
  function startCarry(m, l, from) {
    R.scene.add(m); m.scale.set(1, 1, 1); m.userData.rise = null;
    carry = { mesh: m, l, vel: new THREE.Vector3(0, 2, 0), target: m.position.clone().add(V.set(0, 0.6, 0)), q: m.quaternion.clone(), cand: null, from };
    R.ghost.geometry = blockGeo(l);
    words();
  }
  /** where the block would go from here: set on whatever the finger points at (the snow in the circle, a block's top,
   *  or beside a block's face), then turned, slid snug and dropped onto its footing (iglooBlocks.place) */
  /** the free place whose middle is nearest the finger on screen, within a thumb's width of it (or null) */
  function nearestFree(e) {
    const r = cv.getBoundingClientRect(), reach = Math.max(44, Math.min(r.width, r.height) * 0.09);
    let best = null, bd = reach;
    for (const b of free) {
      V.set(b.x, b.y + BL.H / 2, b.z).project(R.camera);
      if (V.z > 1) continue;
      const d = Math.hypot(r.left + (V.x + 1) / 2 * r.width - e.clientX, r.top + (1 - V.y) / 2 * r.height - e.clientY);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function aimCarry(e) {
    rayAt(e);
    const hit = ray.intersectObjects(meshes, false)[0];
    let want = null;
    if (hit) {
      const b = hit.object.userData.b, n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (n.y > 0.6) want = { x: hit.point.x, z: hit.point.z, y: b.y + BL.H };
      else {
        const nh = Math.hypot(n.x, n.z) || 1, nx = n.x / nh, nz = n.z / nh, r = Math.hypot(hit.point.x, hit.point.z) || 1;
        const radial = Math.abs((nx * hit.point.x + nz * hit.point.z) / r) > 0.7;
        const ext = (radial ? BL.D : carry.l) / 2 + 0.01;
        want = { x: hit.point.x + nx * ext, z: hit.point.z + nz * ext, y: b.y };
      }
    } else {
      const p = ray.ray.intersectPlane(groundPlane, V);
      if (p && Math.hypot(p.x, p.z) < BUILD_R + 0.9) want = { x: p.x, z: p.z, y: 0 };
    }
    // near a free place on screen (a gap in a course, the block over the doorway, the next place up): straight into it
    const snap = nearestFree(e);
    if (snap) want = { x: snap.x, z: snap.z, y: snap.y, yaw: snap.yaw };
    if (want) {
      if (!snap) want.yaw = view;
      want.l = carry.l;
      carry.cand = place(blocks, want);
      const b = carry.cand.b;
      poseOf(R.ghost, b); R.ghost.material = carry.cand.ok ? R.ghostOk : R.ghostBad; R.ghost.visible = true;
      carry.target.set(b.x, b.y + BL.H / 2 + 0.45, b.z);
      carry.want = carry.cand.ok ? new THREE.Quaternion().setFromAxisAngle(UP, b.yaw) : null;
    } else {
      carry.cand = null; R.ghost.visible = false; carry.want = null;
      const p = ray.ray.intersectPlane(groundPlane, V);
      const d = p ? clamp(p.distanceTo(R.camera.position), 3.2, 18) : 3.4;
      carry.target.copy(ray.ray.origin).addScaledVector(ray.ray.direction, d);
      carry.target.y = Math.max(0.5, carry.target.y + 0.4);
    }
    words();
  }
  function letGo() {
    const c = carry; carry = null;
    R.ghost.visible = false;
    if (c.cand && c.cand.ok) {
      if (c.from && c.from.win) c.cand.b.win = true; // (a window stays a window, moved)
      flying.push({ mesh: c.mesh, b: c.cand.b, from: c.mesh.position.clone(), fromQ: c.mesh.quaternion.clone(), t: 0 });
    } else {
      // nowhere it can go: down into the snow, and it breaks
      falling.push({ mesh: c.mesh, phase: 'free', vel: c.vel.clone().multiplyScalar(0.4), spin: new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4) });
      if (c.from) say(tt('Taken back · it broke in the snow'), 2);
    }
    words();
  }
  /** a block that can't stand: it tips over the edge that held it (or just drops, with nothing under it) */
  function topple(m, e) {
    const [dx, dz] = e.dir, alone = !dx && !dz;
    R.scene.add(m);
    if (alone) { falling.push({ mesh: m, phase: 'free', vel: new THREE.Vector3(0, 0, 0), spin: new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2) }); return; }
    const pivot = new THREE.Vector3(e.at[0], m.position.y - BL.H / 2, e.at[1]);
    falling.push({ mesh: m, phase: 'tip', pivot, axis: new THREE.Vector3(dz, 0, -dx).normalize(), th: 0, om: 0.4, p0: m.position.clone(), q0: m.quaternion.clone() });
  }
  /** knock the lot down and start again */
  function knockDown() {
    if (!blocks.length) return;
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i], m = removeLaid(i), r = Math.hypot(b.x, b.z) || 1;
      topple(m, { at: [b.x, b.z], dir: [b.x / r + (Math.random() - 0.5) * 0.4, b.z / r + (Math.random() - 0.5) * 0.4] });
    }
    play('mine', { rate: 0.45 });
    changed();
  }

  /* ============================= auto-build ============================= */
  /** the igloo builds itself, fast: block after block flies up out of the snow into the next place the guide shows,
   *  quicker and quicker, round and up, the view turning slowly round it, until both halves of the cap are on */
  function startAuto() {
    if (!R || closed || auto) return;
    if (carry) { R.scene.remove(carry.mesh); carry = null; R.ghost.visible = false; }
    if (waiting) { R.scene.remove(waiting.mesh); waiting = null; }
    drag = null;
    winMode = false; auto = { t: 0.15, n: 0 };
    say(tt('Building it for you…'), 3);
    play('chop', { rate: 0.6 });
    words();
  }
  function stepAuto(dt) {
    viewWant += dt * 0.55; elevWant += (0.42 - elevWant) * Math.min(1, dt * 2);
    auto.t -= dt;
    while (auto && auto.t <= 0) {
      const s = closed ? null : nextSlots(blocks), sl = s && s.slots[0];
      if (!sl) { endAuto(); return; }
      const r = place(blocks, { x: sl.x, z: sl.z, y: sl.y, l: BL.L, yaw: sl.yaw });
      if (!r.ok) { endAuto(); return; }
      const m = addLaid(r.b, true), to = m.position.clone(), toQ = m.quaternion.clone();
      // up out of the snow in front of you, a little to either side
      const a = view + (Math.random() - 0.5) * 1.4, rr = QUARRY[0] + 0.6 + Math.random() * 1.6;
      const from = new THREE.Vector3(Math.sin(a) * rr, 0.1, Math.cos(a) * rr);
      m.userData.fly = { t: 0, from, to, q0: new THREE.Quaternion().setFromAxisAngle(UP, a + Math.PI / 2), toQ, n: auto.n };
      m.position.copy(from); m.quaternion.copy(m.userData.fly.q0);
      m.userData.carve = AUTO_FLY + 0.05; m.userData.quiet = auto.n % 3 !== 0;
      if (auto.n % 4 === 0) puff(from, 3, 0.7);
      auto.n++; placedThisTime++;
      auto.t += Math.max(0.03, 0.12 - auto.n * 0.0022);
      changed();
      if (closed) { auto.t = AUTO_FLY + 0.1; auto.last = true; }
    }
  }
  function endAuto() {
    const done = closed;
    auto = null; changed();
    if (done && !entrance) { entrance = true; const z = entranceSpan(blocks).front - 1; for (let k = 0; k < 3; k++) puff(new THREE.Vector3(0, 0.6 + k * 0.6, z + 0.5), 6, 0.9); play('chop', { rate: 0.5, vol: 0.8 }); bump = 1; changed(); say(tt('The entrance is up · walk in upright') + ' · ' + tt('Tap Done'), 4); }
    if (!done) say(tt('It can’t finish this one by itself · knock it down to start again'), 3.5);
    words();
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
  function burst(m) { // a block that falls breaks into lumps that tumble and melt away
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Mesh(R.chunkGeo, R.blockMat); c.castShadow = true;
      c.position.set(m.position.x + (Math.random() - 0.5) * 0.7, Math.max(0.1, m.position.y) + Math.random() * 0.2, m.position.z + (Math.random() - 0.5) * 0.3);
      const s = 0.6 + Math.random() * 0.8; c.scale.setScalar(s);
      c.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3), spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, 0), life: 1.6, s };
      R.scene.add(c); R.chunks.push(c);
    }
    puff(m.position, 10);
    play('mine', { rate: 0.55 });
    R.scene.remove(m);
  }

  /* ============================= the guide ============================= */
  let guideFor = '', guideText = '';
  const SUG_WORDS = { start: 'Set it here · then on round the circle', ring: 'Next to it, on round the ring', up: 'One row up, a step further in', cap: 'Last ones: across the top' };
  function showGuide(on, kind = 'cut') {
    const text = !on ? '' : kind === 'cut' ? tt('Drag along the snow here to saw a block') : kind === 'carry' ? tt('Now drag the block into the circle') : tt(SUG_WORDS[sug.kind] || SUG_WORDS.ring);
    if (guideFor === (on ? kind : '') && text === guideText) return;
    guideFor = on ? kind : ''; guideText = text;
    guide.hidden = !on;
    if (on) {
      guide.querySelector('.ig-bubble').textContent = text;
      guide.classList.toggle('carry', kind === 'carry');
      guide.classList.toggle('slot', kind === 'slot');
      guide.classList.remove('pop'); void guide.offsetWidth; guide.classList.add('pop');
    }
  }
  /** which help shows now: how to saw (the first few blocks), to pick up the block that's waiting, where it goes */
  function chooseGuide() {
    if (closed || (drag && drag.kind === 'saw')) showGuide(false);
    else if (carry) showGuide(!!sug.slots.length, 'slot');
    else if (waiting) showGuide(true, 'carry');
    else if (blocks.length < 3 && !flying.length) showGuide(true, 'cut');
    else showGuide(false);
  }
  const SPOTS = [];
  for (const r of [0.9, 1.5, 0.5, 2.1].map((d) => QUARRY[0] + d)) for (const a of [0, 0.35, -0.35, 0.6, -0.6, 0.85, -0.85]) SPOTS.push([r, a]);
  /** the guide over the good snow in front of you (a spot that is in view, low on the screen), or over the waiting block */
  function placeGuide() {
    if (!guideFor) return;
    const r = cv.getBoundingClientRect();
    let p = null;
    if (guideFor === 'carry' && waiting) p = waiting.mesh.position.clone();
    else if (guideFor === 'slot') { const b = sug.slots[0]; p = b ? new THREE.Vector3(b.x, b.y + BL.H, b.z) : null; }
    else {
      for (const [rr, da] of SPOTS) {
        const a = view + da; V.set(Math.sin(a) * rr, 0, Math.cos(a) * rr).project(R.camera);
        if (V.z < 1 && V.x > -0.7 && V.x < 0.7 && V.y < -0.15 && V.y > -0.75) { p = new THREE.Vector3(Math.sin(a) * rr, 0, Math.cos(a) * rr); break; }
      }
      if (p) { R.hint.position.set(p.x, 0.02, p.z); R.hint.rotation.set(-Math.PI / 2, 0, view); R.hint.scale.set(1.25, 0.6, 1); }
    }
    if (!p) { guide.style.opacity = '0'; return; }
    p.project(R.camera);
    guide.style.opacity = '';
    const gx = (p.x * 0.5 + 0.5) * r.width;
    guide.style.left = `${gx}px`;
    guide.style.top = `${(-p.y * 0.5 + 0.5) * r.height}px`;
    // the words stay on the screen (their tail still points at the spot)
    const bw = bubble.offsetWidth, room = 10;
    const dx = Math.max(room + bw / 2 - gx, Math.min(0, r.width - room - bw / 2 - gx));
    bubble.style.setProperty('--dx', `${Math.round(dx)}px`);
  }

  /* ============================= every frame ============================= */
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), A = new THREE.Vector3();
  function step(dt, now) {
    if (noteT > 0 && (noteT -= dt) <= 0) { note = ''; words(); }
    if (cascadeT > 0 && (cascadeT -= dt) <= 0) settle();
    // round the igloo, higher or lower; standing back and up as it rises
    view += (viewWant - view) * Math.min(1, dt * 5);
    elev += (elevWant - elev) * Math.min(1, dt * 5);
    let top = 0; for (const b of blocks) top = Math.max(top, b.y + BL.H);
    topH += (top - topH) * Math.min(1, dt * 2);
    bump *= Math.exp(-dt * 14);
    const dist = viewR + topH * 0.35, ty = 0.35 + topH * 0.45;
    const cx = Math.sin(view) * Math.cos(elev) * dist, cz = Math.cos(view) * Math.cos(elev) * dist;
    R.camera.position.set(cx, Math.max(1.2, ty + Math.sin(elev) * dist) - bump * 0.03, cz);
    R.camera.lookAt(0, ty, 0);
    // the pale places the next blocks go (the one the carried block would take is the ghost)
    const showSlots = !closed && sug.slots.length && (carry || waiting || blocks.length);
    const pulse = 0.5 + 0.5 * Math.sin(now / 320);
    R.slotMat.opacity = carry ? 0.18 + 0.16 * pulse : 0.1 + 0.08 * pulse; R.slotLine.opacity = carry ? 0.55 + 0.35 * pulse : 0.35;
    const taken = carry && carry.cand && carry.cand.ok ? carry.cand.b : null;
    R.slots.forEach((m, i) => {
      const b = showSlots ? sug.slots[i] : null;
      m.visible = !!b && !(taken && Math.hypot(taken.x - b.x, taken.z - b.z) < 0.05 && Math.abs(taken.y - b.y) < 0.05);
      if (m.visible) { const g = geoFor(b, baseRing(blocks)); if (m.geometry !== g) { m.geometry = g; m.children[0].geometry = slotEdgesFor(g); } poseOf(m, b); }
    });
    chooseGuide();
    R.hint.visible = !blocks.length && !waiting && !carry && !(drag && drag.kind === 'saw') && guideFor === 'cut';
    if (R.hint.visible) R.hint.material.opacity = 0.35 + 0.3 * Math.sin(now / 260);
    placeGuide();
    // a cut block rising out of the snow
    if (waiting && waiting.mesh.userData.rise) {
      const u = waiting.mesh.userData.rise; u.t += dt;
      waiting.mesh.position.y = u.y0 + (u.y1 - u.y0) * ease(u.t / 0.45);
      if (u.t > 0.45) waiting.mesh.userData.rise = null;
    }
    // the carried block: on a spring toward where it would go, heavy, swinging a little behind the finger
    if (carry) {
      const m = carry.mesh;
      V.copy(carry.target).sub(m.position);
      carry.vel.addScaledVector(V, 55 * dt).multiplyScalar(Math.exp(-8 * dt));
      carry.vel.y -= 1.6 * dt;
      m.position.addScaledVector(carry.vel, dt);
      carry.q.slerp(carry.want || tmpQ.setFromAxisAngle(UP, view), Math.min(1, dt * 7));
      m.quaternion.copy(carry.q).multiply(tmpQ.setFromEuler(tmpE.set(clamp(carry.vel.z * 0.05, -0.3, 0.3), 0, clamp(-carry.vel.x * 0.05, -0.3, 0.3))));
    }
    // auto-build: the next blocks fly in
    if (auto) { if (auto.last) { auto.t -= dt; if (auto.t <= 0) endAuto(); } else stepAuto(dt); }
    for (const m of meshes) {
      const f = m.userData.fly; if (!f) continue;
      f.t += dt; const k = Math.min(1, f.t / AUTO_FLY), e = ease(k);
      m.position.lerpVectors(f.from, f.to, e).addScaledVector(UP, Math.sin(k * Math.PI) * (1.2 + f.to.y * 0.35));
      m.quaternion.slerpQuaternions(f.q0, f.toQ, e);
      if (k >= 1) {
        m.userData.fly = null; m.position.copy(f.to); m.quaternion.copy(f.toQ); m.userData.land = 0.28;
        if (f.n % 2 === 0) puff(f.to, 3, 0.8);
        if (f.n % 3 === 0) { play('chop', { rate: 0.5 + Math.random() * 0.15, vol: 0.55 }); bump = Math.max(bump, 0.5); }
      }
    }
    // setting down: it swings over, turns true and lands with a bump; then it has to stand
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]; f.t += dt;
      const k = ease(Math.min(1, f.t / LAND));
      const to = A.set(f.b.x, f.b.y + BL.H / 2, f.b.z);
      f.mesh.position.lerpVectors(f.from, to, k).addScaledVector(UP, Math.sin(k * Math.PI) * 0.2);
      f.mesh.quaternion.slerpQuaternions(f.fromQ, tmpQ.setFromAxisAngle(UP, f.b.yaw), k);
      if (f.t >= LAND) {
        flying.splice(i, 1);
        R.scene.remove(f.mesh);
        const fresh = place(blocks, { x: f.b.x, z: f.b.z, y: f.b.y, l: f.b.l, yaw: f.b.yaw }); // (still room? something may have fallen meanwhile)
        if (!fresh.ok || Math.abs(fresh.b.y - f.b.y) > 0.01) { burst(f.mesh); continue; }
        const m = addLaid(f.b, true); m.userData.land = 0.28; m.userData.carve = 0.42; // (trimmed to the dome in a moment)
        puff(to, 6); play('chop', { rate: 0.45, vol: 0.8 }); bump = 1;
        placedThisTime++;
        settle();
      }
    }
    // toppling and falling: over the edge on its pivot, then free, then into the snow in pieces
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i], m = f.mesh;
      if (f.phase === 'tip') {
        f.om += (9 + 14 * Math.sin(f.th)) * dt; f.th += f.om * dt;
        tmpQ.setFromAxisAngle(f.axis, f.th);
        m.position.copy(f.p0).sub(f.pivot).applyQuaternion(tmpQ).add(f.pivot);
        m.quaternion.copy(tmpQ).multiply(f.q0);
        if (f.th > 0.85) { // off its edge: falling free, still turning
          f.phase = 'free';
          const r = A.copy(m.position).sub(f.pivot);
          f.vel = new THREE.Vector3().crossVectors(f.axis.clone().multiplyScalar(f.om), r);
          f.spin = f.axis.clone().multiplyScalar(f.om);
        }
      } else {
        f.vel.y -= 9.8 * dt; m.position.addScaledVector(f.vel, dt);
        tmpQ.setFromEuler(tmpE.set(f.spin.x * dt, f.spin.y * dt, f.spin.z * dt)); m.quaternion.premultiply(tmpQ);
        if (m.position.y < 0.24) { burst(m); falling.splice(i, 1); if (!falling.length) checkClosed(); }
      }
    }
    // a block just set down squashes and settles; one that holds others up shivers when you try to lift it
    for (const m of meshes) {
      if (m.userData.land > 0) { m.userData.land -= dt; const k = Math.max(0, m.userData.land / 0.28); m.scale.set(1 + 0.04 * k, 1 - 0.08 * k, 1 + 0.04 * k); }
      if (m.userData.carve > 0 && (m.userData.carve -= dt) <= 0) { // trimmed: its faces shaved to the round of the dome, a little spray of snow
        m.geometry = geoFor(m.userData.b, baseRing(blocks));
        if (!m.userData.quiet) { puff(m.position, 5, 0.6); play('pluck', { rate: 1.35, vol: 0.6 }); }
      }
      if (m.userData.shake > 0) {
        m.userData.shake -= dt;
        poseOf(m, m.userData.b);
        if (m.userData.shake > 0) m.position.x += Math.sin(m.userData.shake * 70) * 0.018;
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
    // a tall phone stands back a little and sees more, so the whole circle stays in view
    viewR = clamp(12 + (1.2 - asp) * 2.6, 12, 14.5); // (room for the whole igloo, seven metres across, and the snow to cut in front)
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
  /** shape: the igloo as it stands */
  function open(shapeStr = '') {
    if (!R) build();
    blocks = decodeBlocks(shapeStr); relay(); entrance = hasEntrance(shapeStr); showEntrance();
    carry = null; drag = null; waiting = null; auto = null; winMode = false; flying.length = 0; falling.length = 0; last = 0; note = ''; cascadeT = 0;
    R.ghost.visible = false;
    while (R.hollows.children.length) { const o = R.hollows.children[0]; R.hollows.remove(o); o.geometry.dispose(); }
    view = viewWant = 0; elev = elevWant = 0.3; bump = 0; topH = 0;
    for (const b of blocks) topH = Math.max(topH, b.y + BL.H);
    cutThisTime = placedThisTime = 0;
    closed = enclosure(blocks).closed;
    sug = nextSlots(blocks);
    guideFor = '__'; chooseGuide();
    words();
    clearTimeout(hideT);
    root.hidden = false; root.classList.remove('on'); void root.offsetWidth; root.classList.add('on');
    document.body.classList.add('igloo-on');
    open_ = true;
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function close(done = false) {
    if (!open_) return;
    // a block in hand goes back where it was (one cut and not yet laid is left in the snow)
    if (carry) { R.scene.remove(carry.mesh); if (carry.from) blocks.push(carry.from); carry = null; }
    if (waiting) { R.scene.remove(waiting.mesh); waiting = null; }
    auto = null; for (const m of meshes) if (m.userData.fly) { m.userData.fly = null; poseOf(m, m.userData.b); }
    for (const f of flying) { R.scene.remove(f.mesh); if (place(blocks, f.b).ok) blocks.push(f.b); }
    flying.length = 0;
    for (const f of falling) R.scene.remove(f.mesh);
    falling.length = 0;
    for (const c of R.chunks) R.scene.remove(c);
    R.chunks.length = 0;
    // whatever can't stand is gone by the time you are back
    for (let guard = 0; guard < 20; guard++) { const u = unstable(blocks); if (!u.length) break; u.sort((a, b) => b.i - a.i).forEach((e) => blocks.splice(e.i, 1)); }
    R.ghost.visible = false; showGuide(false);
    const whole = enclosure(blocks).closed, keep = whole && entrance; // (done as the Done button has it: closed, and a way in)
    open_ = false; cancelAnimationFrame(raf);
    onSave(shape(), keep, whole && !entrance);
    root.classList.remove('on'); document.body.classList.remove('igloo-on');
    hideT = setTimeout(() => { if (!open_) root.hidden = true; }, 560);
    onClose(keep || done);
  }
  return {
    open, close,
    get active() { return open_; },
    /** testing aids */
    get blocks() { return blocks; },
    get closed() { return closed; },
    get carrying() { return !!carry; },
    get aimOk() { return !!(carry && carry.cand && carry.cand.ok); },
    get waiting() { return !!waiting; },
    /** set a block straight down (as if carried there and let go): → place()'s answer */
    lay(want) { if (!R) return null; const r = place(blocks, { l: BL.L, yaw: view, ...want }); if (r.ok) { addLaid(r.b); settle(); } return r; },
    /** where the next blocks would go (iglooBlocks.nextSlots) */
    get next() { return sug; },
    preview(want) { return place(blocks, { l: BL.L, yaw: view, ...want }); },
    turn(d) { viewWant += d * Math.PI / 4; },
    look(e) { elevWant = clamp(e, 0.1, 1.15); },
    /** where a point of the game's scene is on the screen (client px): [x, y, z], 'hint' or 'waiting' */
    screenOf(what) {
      if (!R) return null;
      const p = what === 'hint' ? R.hint.position.clone() : what === 'waiting' ? (waiting ? waiting.mesh.position.clone() : null) : new THREE.Vector3(...what);
      if (!p) return null;
      p.project(R.camera);
      const r = cv.getBoundingClientRect();
      return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
    },
    get maxBlocks() { return MAX_BLOCKS; },
  };
}
