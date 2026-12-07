// Your camp out in the world: a tent you pitch and sleep in, and a telescope you set up to read the
// night sky. Both are real CC0 models (public/assets/models, see LICENSES.md), both are solid things
// the walker bumps into, and both are remembered in the save.
//
//   E by the tent      rest: a long fade, a rested buff (+speed) and a little XP, once in a while
//   E by the telescope look up: the camera turns to the sky and a constellation is drawn, its name
//                      and line recorded in the journal (once; after that the sky is just the sky)
//
// The tent is pitched from the Camp menu (8 wood) and the telescope set up there too (5 wood, iron,
// crystal). Pitching again moves them.
import * as THREE from 'three';
import { models } from './glb.js';
import { sample } from './world.js';

import { t as tt } from './i18n.js';

const STUFF = { wood: 'Wood', iron: 'Iron ore', quartz: 'Crystal', copper: 'Copper ore', coal: 'Coal' };
const costLine = (cost, count) => Object.entries(cost).map(([k, v]) => `${tt(STUFF[k] || k)} ${count(k)}/${v}`).join(' · ');

export const TENT_COST = { wood: 8 };
export const SCOPE_COST = { wood: 5, iron: 1, quartz: 1 };
export const REST_MS = 6 * 60e3; // the tent will rest you again after this long
export const REST_BUFF = { k: 0.12, secs: 240 }; // +12% pace for four minutes
export const REST_XP = 12;
export const STAR_XP = 25;

/** the eight constellations the telescope can find, with a line of their own */
export const CONSTELLATIONS = [
  { id: 'plough', name: 'The Plough', line: 'Seven stars that point the way north', stars: [[0.1, 0.62], [0.23, 0.66], [0.36, 0.7], [0.49, 0.71], [0.55, 0.55], [0.44, 0.28], [0.3, 0.3]], lines: [[0, 1], [1, 2], [2, 3], [2, 4], [3, 4], [4, 5], [5, 6], [6, 1]] },
  { id: 'hunter', name: 'The Hunter', line: 'A belt of three, a sword below it', stars: [[0.17, 0.36], [0.2, 0.72], [0.35, 0.44], [0.47, 0.5], [0.59, 0.46], [0.55, 0.66], [0.63, 0.16], [0.44, 0.18]], lines: [[0, 2], [2, 3], [3, 4], [4, 1], [0, 1], [3, 5], [2, 7], [4, 6]] },
  { id: 'swan', name: 'The Swan', line: 'A long cross flying down the river of stars', stars: [[0.35, 0.82], [0.4, 0.6], [0.45, 0.38], [0.63, 0.24], [0.18, 0.52], [0.52, 0.55], [0.62, 0.58]], lines: [[0, 1], [1, 2], [2, 3], [1, 4], [1, 5], [1, 6]] },
  { id: 'crown', name: 'The Crown', line: 'A small arc of stars, like a jewelled half-ring', stars: [[0.28, 0.62], [0.37, 0.49], [0.48, 0.44], [0.6, 0.47], [0.7, 0.56], [0.56, 0.6]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5]] },
  { id: 'serpent', name: 'The Serpent', line: 'It coils up from the horizon, holding a cup', stars: [[0.2, 0.2], [0.3, 0.32], [0.27, 0.46], [0.38, 0.58], [0.52, 0.6], [0.58, 0.44], [0.52, 0.3], [0.4, 0.14]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]] },
  { id: 'ship', name: 'The Ship', line: 'A broad hull of dim stars, and a mast', stars: [[0.12, 0.58], [0.26, 0.66], [0.42, 0.68], [0.58, 0.64], [0.74, 0.58], [0.42, 0.4], [0.42, 0.2], [0.42, 0.86]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [2, 5]] },
  { id: 'twins', name: 'The Twins', line: 'Two pale stars side by side, hands together', stars: [[0.28, 0.22], [0.34, 0.38], [0.4, 0.56], [0.6, 0.24], [0.56, 0.4], [0.52, 0.58], [0.44, 0.72], [0.48, 0.84]], lines: [[0, 1], [1, 2], [3, 4], [4, 5], [2, 6], [5, 6], [6, 7]] },
  { id: 'lantern', name: 'The Lantern', line: 'One bright star in a little square of four', stars: [[0.34, 0.36], [0.58, 0.32], [0.62, 0.62], [0.36, 0.66], [0.48, 0.48]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [2, 4]] },
];
const STAR_OF = Object.fromEntries(CONSTELLATIONS.map((c) => [c.id, c]));

/* a resting pose: down on one knee inside the tent door, then sitting */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const REST = { ...STAND, drop: -0.72, back: -0.28, lean: 0.12, legL: -1.9, legR: -1.75, kneeL: 1.45, kneeR: 1.4, armLX: -0.75, armRX: -0.75, armLZ: 0.12, armRZ: -0.12, elbowL: -0.6, elbowR: -0.6, headX: 0.2 };

/** how long the hands are busy: a tent is pitched in a couple of seconds, a telescope a little longer */
export const BUILD_SECS = { tent: 2.6, scope: 3.2 };

/** now defaults to this device's clock; the game hands in the shared server clock (see clock.js) */
export function createCamp({ scene, world, P, progress, fx, time = () => Date.now(), build = null }) {
  const group = new THREE.Group();
  scene.add(group);
  let tent = null, scope = null; // { x, y, z, face, g }
  let resting = 0, restPhase = '', restDone = false; // seconds into a rest
  let campJob = false; // a tent or a telescope going up behind the work gauge
  let observing = null, lookT = 0, lookCool = 0; // the constellation on show
  let mixer = null, tilt = null; // the telescope's own tilt animation
  let lampPivot = null, lampGlow = null; // the lantern hanging by the tent, swinging a little
  let skyCon = null, skyT = 0, skyTw = 0; // what is drawn on the star canvas, and its slow twinkle
  const fadeEl = typeof document !== 'undefined' ? document.getElementById('fade') : null;

  const starsSeen = () => (progress.state.stars ? [...progress.state.stars] : []);
  const bygone = (id) => starsSeen().includes(id);

  /* ---------------------------------- the tent ---------------------------------- */

  function clearGround(x, z, r = 1.2) {
    const h = sample(x, z).h;
    if (h < 0.25) return null; // in the water
    const e = r;
    const gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
    if (Math.hypot(gx, gz) / (2 * e) > 0.6) return null; // too steep to lie on
    if (world.nearestTree && world.nearestTree(x, z, r + 1)) return null;
    return h;
  }

  function pay(cost, what) {
    for (const [id, n] of Object.entries(cost)) if (progress.count(id) < n) {
      progress.toast(what, tt('Not enough materials'), costLine(cost, (k) => progress.count(k)));
      return false;
    }
    for (const [id, n] of Object.entries(cost)) progress.takeItem(id, n);
    return true;
  }

  /** what a piece of work needs, without taking it */
  function has(cost) { return Object.entries(cost).every(([id, n]) => progress.count(id) >= n); }
  function shortOf(cost, what) {
    progress.toast(what, tt('Not enough materials'), costLine(cost, (k) => progress.count(k)));
  }

  /** run a build behind the gauge; without a gauge (tests) it is done at once */
  function begin(label, secs, done) {
    if (!build || !build.start) return done();
    const ok = build.start({
      label, secs,
      done: () => { campJob = false; done(); },
      onCancel: () => { campJob = false; },
    });
    if (ok) { campJob = true; build.anchor(P.x, P.z); }
    return ok;
  }

  /** the tent and the little camp around it: a bedroll, a chair, a lantern by the door */
  /* your name, small, over your tent (a sprite: it faces the camera from any side) */
  let ownerName = '';
  function nameTag(name) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const c = cv.getContext('2d');
    c.font = '600 30px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    const w = Math.min(244, c.measureText(name).width + 28);
    c.fillStyle = 'rgba(12,14,16,.55)';
    c.beginPath(); c.roundRect ? c.roundRect(128 - w / 2, 10, w, 44, 22) : c.rect(128 - w / 2, 10, w, 44); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(name, 128, 33, 230);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(1.05, 0.26, 1); sp.position.y = 2.9; sp.renderOrder = 3; sp.name = 'nameTag';
    return sp;
  }
  function tagTent(g, peak = g.userData.peak || 2.2, name = g.userData.owner ?? ownerName) {
    g.userData.peak = peak;
    const old = g.getObjectByName('nameTag');
    if (old) { g.remove(old); old.material.map.dispose(); old.material.dispose(); }
    if (!name) return;
    const tag = nameTag(name);
    tag.position.y = peak + 0.22; // just over the tent's peak
    g.add(tag);
  }
  function dressTent(g, name) {
    if (name !== undefined) g.userData.owner = name; // someone else's tent: their name over it
    const m = models.make('bellTent', { fit: 'x', size: 3.6 });
    let peak = 1.7;
    if (m) { m.updateMatrixWorld(true); const top = new THREE.Box3().setFromObject(m).max.y; if (isFinite(top)) peak = top; g.add(m); }
    else { // the model has not arrived yet: a canvas cone stands in for it
      const canvas = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.7, 9), new THREE.MeshLambertMaterial({ color: 0xc0764e }));
      canvas.position.y = 0.85; g.add(canvas);
    }
    tagTent(g, peak, g.userData.owner ?? ownerName);
    const bed = models.make('sleepingBag', { fit: 'z', size: 1.9 });
    if (bed) { bed.position.set(1.95, 0.02, 0.45); bed.rotation.y = 0.5; g.add(bed); }
    const chair = models.make('campChair', { fit: 'y', size: 0.86 });
    if (chair) { chair.position.set(-1.95, 0, 0.6); chair.rotation.y = -0.6; g.add(chair); }
    // the lantern hangs on a crooked pole by the door, so it can swing in the night air
    lampPivot = null; lampGlow = null;
    const pole = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x7d5c3a });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.62, 6), wood);
    shaft.position.y = 0.81; pole.add(shaft);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6), wood);
    arm.position.set(-0.21, 1.6, 0); arm.rotation.z = Math.PI * 0.5; pole.add(arm);
    pole.position.set(0.75, 0, 1.5);
    pole.rotation.y = 0.5;
    const hook = new THREE.Group(); // the swinging part: the lantern under the arm
    hook.position.set(-0.4, 1.56, 0);
    const lamp = models.make('campLantern', { fit: 'y', size: 0.34 });
    if (lamp) { lamp.position.y = -0.34; hook.add(lamp); }
    else {
      const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.22, 6), new THREE.MeshLambertMaterial({ color: 0x6c6a63 }));
      tin.position.y = -0.2; hook.add(tin);
    }
    lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    lampGlow.position.y = -0.24; // in the glass, where the flame sits
    hook.add(lampGlow);
    pole.add(hook);
    g.add(pole);
    lampPivot = hook;
  }

  /** where a bit of the camp stands, once the group is turned to face the hiker */
  function localOf(x, z, face, lx, lz) {
    return { x: x + Math.cos(face) * lx + Math.sin(face) * lz, z: z - Math.sin(face) * lx + Math.cos(face) * lz };
  }

  /** pitch (or move) the tent just ahead of the hiker: checked now, stood up when the gauge fills */
  function pitchTent() {
    if (restPhase || observing || campJob) { progress.toast('Tent', tt('Finish what you are doing first'), tt('Step back from the telescope')); return false; }
    if (P.swim || !P.grounded) { progress.toast('Tent', tt("Can't pitch it here"), tt('Try dry land')); return false; }
    const x = P.x + Math.sin(P.face) * 2.4, z = P.z + Math.cos(P.face) * 2.4;
    const y = clearGround(x, z, 1.9);
    if (y === null) { progress.toast('Tent', tt('Not enough room here'), tt('Find flat, dry, open ground')); return false; }
    if (!tent && !has(TENT_COST)) { shortOf(TENT_COST, 'Tent'); return false; }
    return begin(tt(tent ? 'Moving the tent' : 'Pitching the tent'), BUILD_SECS.tent, () => placeTent(x, y, z));
  }

  function placeTent(x, y, z) {
    if (!tent && !pay(TENT_COST, 'Tent')) return false; // the wood was spent elsewhere meanwhile
    if (tent) { group.remove(tent.g); lampPivot = null; lampGlow = null; }
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const face = P.face + Math.PI; // the door looks back at you
    g.rotation.y = face;
    dressTent(g);
    group.add(g);
    tent = { x, y, z, face, g };
    progress.state.tent = { x, z, y, face };
    progress.toast('Tent', tt('Tent pitched'), '');
    progress.gain(8);
    return true;
  }

  /** a rest: the hero sits down, the screen dims, and the road feels shorter afterwards */
  function rest() {
    if (restPhase) return false;
    if (observing) return false; // the eye is still at the barrel: step back first (the panel says so)
    if (campJob || (build && build.busy)) return false;
    if (!tent) return false;
    const left = (progress.state.restAt || 0) + REST_MS - time();
    if (left > 0) {
      progress.toast('Tent', tt("You're already rested"), tt('Rest again in {n} min', { n: Math.ceil(left / 60000) }));
      return false;
    }
    P.vx = P.vz = 0;
    resting = 0; restPhase = 'down'; restDone = false;
    return true;
  }

  /* ---------------------------------- the telescope ---------------------------------- */

  function telescopeModel() {
    const g = new THREE.Group();
    const m = models.make('telescope', { fit: 'y', size: 1.7 });
    if (m) g.add(m);
    else {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 8), new THREE.MeshLambertMaterial({ color: 0x39404c }));
      tube.position.y = 1.1; tube.rotation.z = 0.6; g.add(tube);
    }
    // the file brings its own 'tilt' clip: the barrel lifts to the sky while you look through it
    const clips = models.clips ? models.clips('telescope') : [];
    if (mixer) { mixer.stopAllAction(); mixer = null; tilt = null; }
    if (clips.length) {
      mixer = new THREE.AnimationMixer(g);
      tilt = mixer.clipAction(clips[0]);
      tilt.setLoop(THREE.LoopOnce, 1);
      tilt.clampWhenFinished = true;
      tilt.play();
      tilt.paused = true;
    }
    return g;
  }

  function setTelescope() {
    if (restPhase || observing || campJob) { progress.toast('Telescope', tt('Finish what you are doing first'), tt('Step back from the telescope')); return false; }
    if (P.swim || !P.grounded) { progress.toast('Telescope', tt("Can't set it up here"), tt('Try dry land')); return false; }
    const x = P.x + Math.sin(P.face + 1.6) * 2.2, z = P.z + Math.cos(P.face + 1.6) * 2.2;
    const y = clearGround(x, z, 1.1);
    if (y === null) { progress.toast('Telescope', tt('Not enough room here'), tt('Find flat, dry, open ground')); return false; }
    if (!scope && !has(SCOPE_COST)) { shortOf(SCOPE_COST, 'Telescope'); return false; }
    return begin(tt(scope ? 'Moving the telescope' : 'Setting up the telescope'), BUILD_SECS.scope, () => placeScope(x, y, z));
  }

  function placeScope(x, y, z) {
    if (!scope && !pay(SCOPE_COST, 'Telescope')) return false;
    if (scope) group.remove(scope.g);
    const g = telescopeModel();
    g.position.set(x, y, z);
    g.rotation.y = P.face;
    group.add(g);
    scope = { x, y, z, g };
    progress.state.scope = { x, z, y };
    progress.toast('Telescope', tt('Telescope set up'), tt('On a clear night, look up · every star has a name'));
    progress.gain(8);
    return true;
  }

  /** look up: pick the next constellation the player has not seen, or any one of them */
  function look() {
    if (observing) return stopLooking();
    if (restPhase) return false; // a rest is in progress: lie still until it is done
    if (campJob || (build && build.busy)) return false; // something is going up under the gauge
    if (!scope) return false;
    const unseen = CONSTELLATIONS.filter((c) => !bygone(c.id));
    const pick = unseen.length ? unseen[Math.floor(Math.random() * unseen.length)] : CONSTELLATIONS[Math.floor(Math.random() * CONSTELLATIONS.length)];
    observing = { con: pick, first: !bygone(pick.id), t: 0 };
    lookT = 0; skyT = 0; skyTw = 0;
    if (tilt) { tilt.reset(); tilt.paused = false; tilt.play(); } // the barrel lifts to the sky
    P.vx = P.vz = 0;
    if (!progress.state.stars) progress.state.stars = [];
    // named and written down before it is drawn, so the count on the panel includes it
    if (observing.first) { progress.state.stars.push(pick.id); progress.gain(STAR_XP); }
    drawSky(pick);
    const panel = document.getElementById('stars');
    if (panel) panel.hidden = false;
    if (observing.first) progress.toast('A constellation', tt(pick.name), `${tt(pick.line)} · +${STAR_XP} XP`);
    return true;
  }
  function stopLooking() {
    if (!observing) return false;
    observing = null;
    if (tilt) { tilt.paused = true; }
    const panel = document.getElementById('stars');
    if (panel) panel.hidden = true;
    return true;
  }

  /** the canvas with the stars and their lines */
  /** the field stars behind the constellation: fixed where they are, brighter than before so the
   *  pane reads as a sky and not a black tile (computed once per constellation) */
  function fieldStars() {
    const out = [];
    for (let i = 0; i < 110; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1;
      const y = (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1;
      out.push([x, y, 0.275 + ((i % 7) / 7) * 0.38, (i % 11) / 11]);
    }
    return out;
  }
  let skyField = null;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /** the canvas with the stars and their lines; tw is the twinkle phase (0 when it is still) */
  function drawSky(con = skyCon, tw = 0) {
    if (!con) return;
    skyCon = con;
    const cv = typeof document !== 'undefined' ? document.getElementById('starCv') : null;
    if (!cv || !cv.getContext) return;
    if (!skyField) skyField = fieldStars();
    const W = cv.width, H = cv.height;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.28, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, 'rgba(30,40,74,0.96)');
    bg.addColorStop(1, 'rgba(7,10,22,0.99)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // the scatter of faint field stars, a few of them breathing
    for (const [fx, fy, fa, ph] of skyField) {
      const a = clamp01(fa + (tw ? Math.sin(tw * 1.7 + ph * 6.283) * 0.14 : 0));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#dbe8ff';
      const s = 1.3 + (ph > 0.75 ? 0.7 : 0);
      ctx.fillRect(fx * W, fy * H, s, s);
    }
    ctx.globalAlpha = 1;
    // the constellation: a soft wide halo under a crisp line, so it reads on any screen
    const line = (w, style) => {
      ctx.beginPath();
      for (const [a, b] of con.lines) {
        ctx.moveTo(con.stars[a][0] * W, con.stars[a][1] * H);
        ctx.lineTo(con.stars[b][0] * W, con.stars[b][1] * H);
      }
      ctx.strokeStyle = style; ctx.lineWidth = w; ctx.stroke();
    };
    line(6, 'rgba(110,170,255,0.20)');
    line(2.2, 'rgba(186,222,255,0.92)');
    for (let i = 0; i < con.stars.length; i++) {
      const [sx, sy] = con.stars[i];
      const x = sx * W, y = sy * H;
      const pulse = tw ? 1 + Math.sin(tw * 1.3 + i * 1.1) * 0.12 : 1;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 14 * pulse);
      glow.addColorStop(0, 'rgba(255,255,240,1)');
      glow.addColorStop(0.35, 'rgba(210,235,255,0.55)');
      glow.addColorStop(1, 'rgba(150,195,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 14 * pulse, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#fffef6';
      ctx.beginPath(); ctx.arc(x, y, 2.9, 0, 6.283); ctx.fill();
    }
    const nameEl = document.getElementById('stName'), descEl = document.getElementById('stDesc'), cnt = document.getElementById('stCount');
    if (nameEl) nameEl.textContent = tt(con.name);
    if (descEl) descEl.textContent = tt(con.line);
    if (cnt) cnt.textContent = tt('{n} of {all} constellations found', { n: starsSeen().length, all: CONSTELLATIONS.length });
  }

  /* ---------------------------------- walking into them ---------------------------------- */

  /* other players' tents and telescopes, as they tell us (net 'share'): drawn and solid, nothing more */
  const others = new Map(); // peer id → { tent: { x, y, z, face, g } | null, scope: { x, y, z, g } | null }
  function showOther(id, name, t, sc) {
    let o = others.get(id);
    if (!o) { o = { tent: null, scope: null }; others.set(id, o); }
    const same = (a, b) => a && b && Math.abs(a.x - b.x) < 0.05 && Math.abs(a.z - b.z) < 0.05;
    if (!same(o.tent, t)) {
      if (o.tent) { group.remove(o.tent.g); o.tent = null; }
      if (t) {
        const g = new THREE.Group(), y = sample(t.x, t.z).h;
        g.position.set(t.x, y, t.z); g.rotation.y = t.face || 0;
        const keep = [lampPivot, lampGlow]; // dressing a tent takes over the lantern that swings: keep ours
        dressTent(g, name);
        [lampPivot, lampGlow] = keep;
        g.userData.dressed = !!models.ready;
        group.add(g); o.tent = { x: t.x, y, z: t.z, face: t.face || 0, g };
        if (world.hideTreesNear) world.hideTreesNear(t.x, t.z, 2.2);
      }
    } else if (o.tent && o.tent.g.userData.owner !== name) tagTent(o.tent.g, undefined, name);
    if (!same(o.scope, sc)) {
      if (o.scope) { group.remove(o.scope.g); o.scope = null; }
      if (sc) { const g = telescopeModel(), y = sample(sc.x, sc.z).h; g.position.set(sc.x, y, sc.z); group.add(g); o.scope = { x: sc.x, y, z: sc.z, g }; }
    }
  }
  function hideOther(id) {
    const o = others.get(id);
    if (!o) return;
    if (o.tent) group.remove(o.tent.g);
    if (o.scope) group.remove(o.scope.g);
    others.delete(id);
  }
  function tentSolids(t, out) {
    out.push({ x: t.x, z: t.z, r: 1.7, top: t.y + 1.5, kind: 'tent' });
    const bed = localOf(t.x, t.z, t.face, 1.95, 0.45);
    out.push({ x: bed.x, z: bed.z, r: 0.5, top: t.y + 0.5, kind: 'bedroll' });
    const chair = localOf(t.x, t.z, t.face, -1.95, 0.6);
    out.push({ x: chair.x, z: chair.z, r: 0.34, top: t.y + 0.55, kind: 'chair' });
    const lamp = localOf(t.x, t.z, t.face, 0.75, 1.5);
    out.push({ x: lamp.x, z: lamp.z, r: 0.18, top: t.y + 1.7, kind: 'lantern-pole' });
  }

  /** solid circles: the tent is a big one, the telescope a small one */
  function colliders() {
    const out = [];
    for (const o of others.values()) {
      if (o.tent && Math.abs(o.tent.x - P.x) < 40 && Math.abs(o.tent.z - P.z) < 40) tentSolids(o.tent, out);
      if (o.scope) out.push({ x: o.scope.x, z: o.scope.z, r: 0.4, top: Infinity, kind: 'telescope' });
    }
    if (tent) {
      out.push({ x: tent.x, z: tent.z, r: 1.7, top: tent.y + 1.5, kind: 'tent' });
      const bed = localOf(tent.x, tent.z, tent.face, 1.95, 0.45);
      out.push({ x: bed.x, z: bed.z, r: 0.5, top: tent.y + 0.5, kind: 'bedroll' });
      const chair = localOf(tent.x, tent.z, tent.face, -1.95, 0.6);
      out.push({ x: chair.x, z: chair.z, r: 0.34, top: tent.y + 0.55, kind: 'chair' });
      const lamp = localOf(tent.x, tent.z, tent.face, 0.75, 1.5);
      out.push({ x: lamp.x, z: lamp.z, r: 0.18, top: tent.y + 1.7, kind: 'lantern-pole' });
    }
    if (scope) out.push({ x: scope.x, z: scope.z, r: 0.4, top: Infinity, kind: 'telescope' });
    return out;
  }

  /** the tent or the telescope within reach, if any (for the action button) */
  function nearTent(maxD = 2.6) { return tent && Math.hypot(tent.x - P.x, tent.z - P.z) < maxD ? tent : null; }
  function nearScope(maxD = 2.2) { return scope && Math.hypot(scope.x - P.x, scope.z - P.z) < maxD ? scope : null; }

  function nextConstellation() {
    const unseen = CONSTELLATIONS.filter((c) => !bygone(c.id));
    return unseen[0] || null;
  }

  return {
    get pitch() { return tent ? { ...tent, g: undefined } : null; },
    get scope() { return scope ? { ...scope, g: undefined } : null; },
    get observing() { return !!observing; },
    get constellation() { return observing ? observing.con : null; },
    get busy() { return !!restPhase; },
    get building() { return campJob; },
    /** the telescope's own tilt clip is running (the barrel lifting to the sky) */
    get tilting() { return !!tilt && tilt.isRunning() && !tilt.paused; },
    pitchTent, rest, setTelescope, look, stopLooking,
    /** your tent (a pitched one is kept in the save and stands until you pitch it somewhere else): { x, y, z, face } */
    get tent() { return tent ? { x: tent.x, y: tent.y, z: tent.z, face: tent.face } : (progress.state.tent || null); },
    /** the name written over your tent */
    setOwner(name) { ownerName = (name || '').slice(0, 16); if (tent) tagTent(tent.g); },
    nearTent, nearScope, colliders, nextConstellation, showOther, hideOther,
    /** what others are shown of yours: your tent and telescope */
    get shareable() { return { tent: tent ? [+tent.x.toFixed(2), +tent.z.toFixed(2), +tent.face.toFixed(3)] : null, scope: scope ? [+scope.x.toFixed(2), +scope.z.toFixed(2)] : null }; },
    starsSeen, total: CONSTELLATIONS.length,
    /** after a save loads: put back a tent and a telescope that were left standing */
    restore() {
      const t = progress.state.tent, s = progress.state.scope;
      // a camp pitched before its models finished unpacking is dressed again now
      if (tent && !tent.g.userData.dressed) {
        while (tent.g.children.length) tent.g.remove(tent.g.children[0]);
        dressTent(tent.g);
        tent.g.userData.dressed = true;
      }
      for (const o of others.values()) if (o.tent && !o.tent.g.userData.dressed) {
        const g = o.tent.g, name = g.userData.owner, keep = [lampPivot, lampGlow];
        while (g.children.length) g.remove(g.children[0]);
        dressTent(g, name); [lampPivot, lampGlow] = keep; g.userData.dressed = true;
      }
      if (scope && !scope.g.userData.dressed) {
        while (scope.g.children.length) scope.g.remove(scope.g.children[0]);
        scope.g.add(telescopeModel());
        scope.g.userData.dressed = true;
      }
      if (t && !tent) {
        const g = new THREE.Group();
        g.position.set(t.x, t.y, t.z);
        const face = t.face || 0;
        g.rotation.y = face;
        dressTent(g);
        group.add(g); tent = { ...t, face, g };
        if (world.hideTreesNear) world.hideTreesNear(t.x, t.z, 2.2);
      }
      if (s && !scope) {
        const g = telescopeModel();
        g.position.set(s.x, s.y, s.z);
        group.add(g); scope = { ...s, g };
      }
    },
    /** the camera in the telescope: a slow drift across the sky */
    aim(camera, now) {
      if (!observing || !scope) return;
      const t = now / 1000;
      const yaw = (P.face + Math.PI) + Math.sin(t * 0.08) * 0.16;
      const pitch = 0.82 + Math.sin(t * 0.11) * 0.05;
      const eyeX = scope.x + Math.sin(P.face + Math.PI) * 0.55;
      const eyeZ = scope.z + Math.cos(P.face + Math.PI) * 0.55;
      const eyeY = scope.y + 1.75;
      camera.position.set(eyeX, eyeY, eyeZ);
      camera.lookAt(eyeX + Math.sin(yaw) * Math.cos(pitch), eyeY + Math.sin(pitch), eyeZ + Math.cos(yaw) * Math.cos(pitch));
      camera.updateMatrixWorld();
    },
    /** per-frame: a rest in progress, and the look-up timer */
    update(dt, now) {
      if (restPhase) {
        resting += dt;
        if (restPhase === 'down' && resting > 0.9) { if (fadeEl) fadeEl.classList.add('on'); restPhase = 'rest'; resting = 0; }
        else if (restPhase === 'rest' && resting > 1.5) {
          restPhase = 'up'; resting = 0; restDone = true;
          progress.state.restAt = time();
          progress.addBuff('speed', REST_BUFF.k, REST_BUFF.secs);
          progress.gain(REST_XP);
          progress.toast('Rested', tt('The road feels shorter'), tt('+{p}% pace for {m} min', { p: Math.round(REST_BUFF.k * 100), m: Math.round(REST_BUFF.secs / 60) }) + ` · +${REST_XP} XP`);
        } else if (restPhase === 'up' && resting > 0.5) {
          if (fadeEl) fadeEl.classList.remove('on');
          restPhase = ''; resting = 0;
        }
        return REST;
      }
      if (mixer) mixer.update(dt);
      // the lantern by the tent swings on its hook, slower than the fire flickers
      if (lampPivot) {
        const t = now / 1000;
        lampPivot.rotation.z = Math.sin(t * 0.9) * 0.075 + Math.sin(t * 2.3) * 0.012;
        lampPivot.rotation.x = Math.sin(t * 0.63 + 1.2) * 0.045;
        if (lampGlow) lampGlow.material.opacity = 0.44 + Math.sin(t * 3.1) * 0.07 + Math.sin(t * 7.7) * 0.03;
      }
      if (lookCool > 0) lookCool = Math.max(0, lookCool - dt);
      if (observing && (!scope || Math.hypot(scope.x - P.x, scope.z - P.z) > 3.2)) stopLooking(); // walked off
      // the sky pane breathes while you look through the barrel (about six frames a second)
      if (observing) { skyT += dt; skyTw += dt; if (skyT > 0.16) { skyT = 0; drawSky(skyCon, skyTw); } }
      void now;
      return null;
    },
    /** testing aid */
    debug() {
      return {
        tent: tent ? { x: +tent.x.toFixed(1), z: +tent.z.toFixed(1) } : null,
        scope: scope ? { x: +scope.x.toFixed(1), z: +scope.z.toFixed(1) } : null,
        stars: starsSeen().length, observing: observing ? observing.con.id : null, resting: restPhase, tilt: !!tilt,
      };
    },
    CONSTELLATIONS,
  };
}
