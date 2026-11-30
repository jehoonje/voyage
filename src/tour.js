// A first visit, before any sign-in: you're handed a random outfit and walked through the basics in four
// little scenes, each its own place and time of day —
//   1. a meadow in the morning: walk, look about, run, jump
//   2. the forest at midday: chop a tree
//   3. a clearing at dusk: make a campfire and sit by it
//   4. the river at dawn: cast a line and land a fish
// Between scenes the screen goes dark, a title card names the next one, and you wake somewhere new.
// When it's done (or skipped) onDone() hands over to the feature reel and then the sign-in card.
import * as THREE from 'three';
import { sample, biome } from './world.js';
import { findBank } from './guide.js';

export const TOUR_KEY = 'voyage-tour-v1';

/** should this visit start with the tour? (only the very first one, and never on the way back from a sign-in) */
export function wantsTour(q = new URLSearchParams(location.search)) {
  if (q.has('notour')) return false;
  if (q.has('tour')) return true;
  if (q.has('code') || q.has('error') || q.has('error_description') || q.has('reset') || /access_token|error_description/.test(location.hash)) return false;
  try {
    if (localStorage.getItem(TOUR_KEY)) return false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (/^sb-.+-auth-token$/.test(k) || k.startsWith('voyage-save:')) return false; // been here before, signed in
    }
  } catch { return false; } // no storage: we couldn't remember it was seen, so don't make it a chore every visit
  return true;
}
/** 'done' (walked the whole way) or 'skipped' */
export function markTour(how) { try { localStorage.setItem(TOUR_KEY, how); } catch { /* storage unavailable */ } }
export function tourResult() { try { return localStorage.getItem(TOUR_KEY); } catch { return null; } }

const TOUCH = matchMedia('(pointer: coarse)').matches;
const say = (touch, keys) => (TOUCH ? touch : keys);

/* ---------- the steps ---------- */
const STEPS = {
  walk: { text: 'Walk to the light', hint: say('Drag on the left side of the screen to walk', 'W A S D or the arrow keys to walk'), finger: 'left' },
  look: { text: 'Look around', hint: say('Drag on the right side to turn the camera · pinch to zoom', 'Drag with the mouse to turn the camera · scroll to zoom'), finger: 'right', meter: true },
  run: { text: 'Break into a run', hint: say('Tap Run, then walk', 'Hold Shift while you walk'), hl: ['runBtn'], meter: true },
  jump: { text: 'Jump', hint: say('Tap Jump', 'Press Space'), hl: ['jumpBtn'] },
  chop: { text: 'Chop down a tree', hint: say('Walk up to the glowing tree and tap Chop tree', 'Walk up to the glowing tree and press E'), hl: ['ctxBtn'] },
  camp: { text: 'Light a campfire', hint: say('Tap Make, then Make camp', 'Press C, then pick Make camp'), hl: ['campBtn'] },
  warm: { text: 'Sit a while by the fire', hint: 'A camp stays where you leave it · come back later and light it again', meter: true },
  cast: { text: 'Cast a line', hint: say('Face the water and tap Fish', 'Face the water and press E'), hl: ['ctxBtn'] },
  catch: { text: 'Land your first fish', hint: 'Wait for the float to dip under…' },
};
const SCENES = [
  { id: 'meadow', name: 'Morning in the meadow', line: 'First, find your feet.', time: 0.31, steps: ['walk', 'look', 'run', 'jump'], cam: [0.3, 8.5] },
  { id: 'forest', name: 'Into the trees', line: 'Wood keeps a traveller warm.', time: 0.45, steps: ['chop'], cam: [0.28, 8] },
  { id: 'dusk', name: 'Dusk falls', line: 'Make camp before the dark comes in.', time: 0.762, steps: ['camp', 'warm'], cam: [0.36, 7.5] },
  // the bank grass is tall: look down over the shoulder at the water
  { id: 'river', name: 'Dawn at the river', line: 'Something is biting.', time: 0.272, steps: ['cast', 'catch'], cam: [0.62, 7] },
];
const ALL = SCENES.flatMap((s) => s.steps);

/**
 * deps: the game's own pieces, plus
 *   base: [x, z] a gentle spot with trees and water close by
 *   teleport(x, z, face): put the player there (camera behind), world loaded
 *   setTime(t), holdSky(on): the clock and the weather for each scene
 *   campCost: wood a campfire takes
 *   onDone(completed): the walk is over (true) or was skipped (false)
 */
export function createTour({ scene, camera, P, cam, world, progress, actions, fires, fishing, inventory, base, teleport, setTime, holdSky, campCost, onDone }) {
  const $ = (id) => document.getElementById(id);
  const box = $('tour'), sceneEl = $('tourScene'), textEl = $('tourText'), hintEl = $('tourHint'), meterWrap = $('tourMeterWrap'), meterEl = $('tourMeter');
  const dotsEl = $('tourDots'), arrow = $('tourArrow'), distEl = $('tourDist'), finger = $('tourFinger');
  const card = $('tourCard'), fade = $('fade');

  // a soft light pillar with a ring at its foot, over whatever the step is about
  const beacon = new THREE.Group();
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  beacon.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 14, 20, 1, true).translate(0, 7, 0), pillarMat));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.08; beacon.add(ring);
  beacon.visible = false; beacon.renderOrder = 950;
  scene.add(beacon);

  let si = -1, step = -1, active = false, blocking = false, target = null, pulse = 0;
  let turned = 0, runT = 0, warmT = 0, woodAt = 0, caught = false;
  const fwd = new THREE.Vector3();

  dotsEl.innerHTML = ALL.map(() => '<i></i>').join('');
  const dots = [...dotsEl.children];

  function setTarget(t) {
    target = t;
    beacon.visible = !!t;
    if (t) beacon.position.set(t.x, sample(t.x, t.z).h, t.z);
  }
  function highlight(ids = []) {
    for (const el of document.querySelectorAll('.tour-hl')) el.classList.remove('tour-hl');
    for (const id of ids) { const el = $(id); if (el) el.classList.add('tour-hl'); }
  }

  /* ---------- where each scene happens (all close to one another, around the base) ---------- */
  const flat = (x, z, e = 1.6) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
  const dry = (x, z) => { const s = sample(x, z); return s.h > 0.9 && s.h < 16 && !s.riv && biome(s) !== 'sea'; };
  /** open, level ground with no tree in the way, trees not far off; away from `avoid` */
  function openSpot(cx, cz, avoid = [], minR = 0) {
    for (let r = minR; r < 260; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += 5 / Math.max(r, 5)) {
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (!dry(x, z) || flat(x, z) > 0.16) continue;
        if (avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < 40)) continue;
        world.update(x, z, true);
        if (world.nearestTree(x, z, 7)) continue;
        if (!world.nearestTree(x, z, 40)) continue; // a clearing, not a bare plain
        // the walk to the light: somewhere ahead that is just as easy going
        return { x, z };
      }
    }
    return { x: cx, z: cz };
  }
  /** a few steps from a tree, facing it, with open ground to walk up */
  function treeSpot(cx, cz) {
    for (let r = 0; r < 240; r += 10) {
      for (let a = 0; a < Math.PI * 2; a += 10 / Math.max(r, 10)) {
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        world.update(x, z, true);
        const t = world.nearestTree(x, z, 30);
        if (!t) continue;
        for (let b = 0; b < Math.PI * 2; b += Math.PI / 8) {
          const px = t.x + Math.sin(b) * 6.5, pz = t.z + Math.cos(b) * 6.5;
          if (!dry(px, pz) || flat(px, pz) > 0.25) continue;
          let clear = true; // the path in is free of other trunks
          for (let d = 1.5; d <= 5; d += 1) { const q = world.nearestTree(t.x + Math.sin(b) * d, t.z + Math.cos(b) * d, 1.2); if (q && q !== t) { clear = false; break; } }
          if (!clear) continue;
          return { x: px, z: pz, face: Math.atan2(t.x - px, t.z - pz), tree: t };
        }
      }
    }
    return null;
  }

  /** a bank to fish from: dry, gentle ground with open water a few steps ahead; facing the water */
  function bankSpot(cx, cz) {
    const g = findBank(cx, cz, 160);
    if (g) return { x: g.x, z: g.z, face: g.face };
    for (let r = 8; r < 900; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += 6 / r) {
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, s = sample(x, z);
        if (s.h < 0.2 || s.h > 2.8 || s.riv || flat(x, z, 1) > 0.4) continue;
        for (let b = 0; b < Math.PI * 2; b += Math.PI / 12) {
          // the same test the rod makes: water 2.5–8 m out in the way you face
          let wet = false;
          for (let d = 3; d <= 6.5 && !wet; d += 0.5) wet = sample(x + Math.sin(b) * d, z + Math.cos(b) * d).h < -0.8;
          if (!wet || sample(x + Math.sin(b) * 1.2, z + Math.cos(b) * 1.2).h < 0.05) continue; // not straight off a drop into it
          return { x, z, face: b };
        }
      }
    }
    return null;
  }

  const places = {};
  function plan() {
    const [bx, bz] = base;
    places.meadow = openSpot(bx, bz);
    places.forest = treeSpot(bx, bz) || { ...openSpot(bx, bz, [[places.meadow.x, places.meadow.z]], 40), face: 0 };
    places.dusk = openSpot(bx, bz, [[places.meadow.x, places.meadow.z], [places.forest.x, places.forest.z]], 30);
    places.river = bankSpot(bx, bz);
  }

  /* ---------- scenes ---------- */
  function enterScene(k, first = false) {
    const S = SCENES[k];
    const go = () => {
      si = k;
      actions.leave(); if (fishing.active) fishing.cancel();
      for (const f of [...fires.list]) if (f.mine) fires.remove(f); // last night's camp stays behind
      const at = places[S.id] || places.meadow;
      setTime(S.time); holdSky(true);
      if (S.id === 'meadow') teleport(at.x, at.z, Math.random() * Math.PI * 2);
      else teleport(at.x, at.z, at.face ?? Math.random() * Math.PI * 2);
      [cam.pitch, cam.dist] = S.cam; cam.cur = cam.dist;
      if (S.id === 'forest' && at.tree) at.tree.hidden = at.tree.busy = false;
      if (S.id === 'river') fishing.setEasy(true);
      sceneEl.textContent = `${k + 1}/${SCENES.length} · ${S.name}`;
      startStep(ALL.indexOf(S.steps[0]));
    };
    card.querySelector('small').textContent = `Part ${k + 1} of ${SCENES.length}`;
    card.querySelector('h2').textContent = S.name;
    card.querySelector('p').textContent = S.line;
    blocking = true; box.hidden = true; highlight(); finger.hidden = true; setTarget(null);
    if (first) { // the very start: the card over the dark, then the world fades in
      fade.classList.add('on'); card.hidden = false;
      requestAnimationFrame(() => card.classList.add('on'));
      setTimeout(go, 120);
      setTimeout(() => { card.classList.remove('on'); fade.classList.remove('on'); }, 2300);
      setTimeout(() => { card.hidden = true; blocking = false; box.hidden = false; }, 2750);
      return;
    }
    fade.classList.add('on');
    setTimeout(() => { card.hidden = false; requestAnimationFrame(() => card.classList.add('on')); }, 380);
    setTimeout(go, 520);
    setTimeout(() => { card.classList.remove('on'); fade.classList.remove('on'); }, 2500);
    setTimeout(() => { card.hidden = true; blocking = false; box.hidden = false; }, 2950);
  }

  function startStep(i) {
    step = i;
    const id = ALL[i], s = STEPS[id];
    textEl.textContent = s.text;
    hintEl.textContent = s.hint;
    meterWrap.hidden = !s.meter; meterEl.style.width = '0%';
    dots.forEach((d, k) => { d.className = k < i ? 'done' : k === i ? 'now' : ''; });
    highlight(s.hl);
    finger.hidden = !TOUCH || !s.finger; finger.dataset.side = s.finger || '';
    document.body.classList.toggle('tour-make', id === 'camp' || id === 'warm');
    turned = 0; runT = 0; warmT = 0;
    woodAt = progress.count('wood');
    setTarget(null);
    if (id === 'walk') {
      // straight ahead of the camera, on open ground
      const yaw = cam.yaw;
      let spot = null;
      for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.6, -1.6, Math.PI]) {
        const a = yaw + Math.PI + da, x = P.x + Math.sin(a) * 12, z = P.z + Math.cos(a) * 12;
        if (dry(x, z) && !world.nearestTree(x, z, 1.6)) { spot = { x, z }; break; }
      }
      setTarget(spot || { x: P.x + 10, z: P.z });
    } else if (id === 'chop') {
      const t = places.forest && places.forest.tree && !places.forest.tree.hidden ? places.forest.tree : world.nearestTree(P.x, P.z, 60);
      if (t) setTarget({ x: t.x, z: t.z });
    } else if (id === 'cast' && places.river) {
      setTarget(null);
    }
  }

  function next() {
    const id = ALL[step];
    progress.toast('Nice!', STEPS[id].text, '');
    if (step + 1 >= ALL.length) { finish(); return; }
    const nextId = ALL[step + 1], k = SCENES.findIndex((S) => S.steps.includes(nextId));
    if (k !== si) {
      if (SCENES[k].id === 'river' && !places.river) { finish(); return; } // no fishable bank anywhere near: end on the fire
      if (nextId === 'camp') topUpWood();
      enterScene(k);
    }
    else startStep(step + 1);
  }

  /** one chop gives one to three pieces: the rest of a campfire's worth is lying about as branches */
  function topUpWood() {
    const need = campCost - progress.count('wood');
    if (need > 0) { progress.addItem('wood', need); inventory && inventory.flash(`Fallen branches · wood +${need}`); }
  }

  function finish() {
    step = -1; blocking = true; highlight(); finger.hidden = true; setTarget(null);
    dots.forEach((d) => { d.className = 'done'; });
    textEl.textContent = 'You know the basics';
    hintEl.textContent = 'There is a lot more out here…';
    meterWrap.hidden = true; arrow.hidden = true; distEl.textContent = '';
    setTimeout(() => { if (active) end(true); }, 2600);
  }

  function end(completed) {
    active = false; step = -1; blocking = false; si = -1;
    box.hidden = true; card.hidden = true; finger.hidden = true; highlight(); setTarget(null);
    document.body.classList.remove('touring', 'tour-make');
    fishing.setEasy(false); holdSky(false);
    onDone && onDone(completed);
  }

  $('tourSkip').addEventListener('click', () => { if (active) end(false); });

  return {
    get active() { return active; },
    /** where the walk happens: a gentle spot with trees and water close by */
    setBase(b) { base = b; },
    /** the player can't move: a scene change is under way, or the walk is over */
    get blocking() { return active && blocking; },
    /** the tour lets you fish before Lv.3 */
    get fishingOpen() { return active; },
    /** which step is on (or '') — the game shows only the controls that step needs */
    get step() { return step >= 0 ? ALL[step] : ''; },
    /** from: which scene to open on (0 normally; testing aid ?tourat=N) */
    start(from = 0) {
      from = Math.max(0, Math.min(SCENES.length - 1, from | 0));
      active = true;
      document.body.classList.add('touring');
      progress.reset();
      // the world for all four scenes is laid out behind a dark screen (it takes a moment)
      fade.classList.add('on');
      setTimeout(() => {
        plan();
        if (from >= 2) topUpWood();
        if (SCENES[from].id === 'river' && !places.river) from = 0;
        enterScene(from, true);
      }, 80);
    },
    /** from the input: how far the camera was turned */
    look(dx, dy) { if (active && ALL[step] === 'look') turned += Math.abs(dx) * 0.006 + Math.abs(dy) * 0.004; },
    /** things that happen: 'jump' | 'caught' */
    event(e) {
      if (!active || step < 0 || blocking) return;
      const id = ALL[step];
      if (id === 'jump' && e === 'jump') next();
      else if (id === 'catch' && e === 'caught') caught = true;
    },
    update(dt, speed, running) {
      if (!active) return;
      pulse += dt;
      pillarMat.opacity = 0.25 + Math.sin(pulse * 3) * 0.1;
      ring.scale.setScalar(1 + Math.sin(pulse * 3) * 0.08);
      if (step < 0 || blocking) return;
      const id = ALL[step];

      if (id === 'walk' && target && Math.hypot(target.x - P.x, target.z - P.z) < 2.6) return next();
      if (id === 'look') { meterEl.style.width = Math.min(100, (turned / 2.4) * 100) + '%'; if (turned >= 2.4) return next(); }
      if (id === 'run') {
        if (running && speed > 3.4) runT += dt;
        meterEl.style.width = Math.min(100, (runT / 1.8) * 100) + '%';
        if (runT >= 1.8) return next();
      }
      if (id === 'chop' && progress.count('wood') > woodAt) return next();
      if (id === 'camp' && actions.sitting && actions.fire && actions.fire.mine && fires.isLit(actions.fire)) return next();
      if (id === 'warm') {
        if (!actions.sitting) { hintEl.textContent = TOUCH ? 'Tap Make, then Sit by the fire' : 'Press C, then pick Sit by the fire'; }
        else { hintEl.textContent = STEPS.warm.hint; warmT += dt; }
        meterEl.style.width = Math.min(100, (warmT / 4.5) * 100) + '%';
        if (warmT >= 4.5) return next();
      }
      if (id === 'cast' && fishing.active) return next();
      if (id === 'catch') {
        const st = fishing.state;
        hintEl.textContent = caught ? 'There it is!'
          : st === 'bite' ? say('Now — tap Strike!', 'Now — press E!')
          : st === 'fight' ? say('Hold the button to reel it in', 'Hold E to reel it in')
          : st === 'off' ? say('Cast again: face the water and tap Fish', 'Cast again: face the water and press E')
          : 'Wait for the float to dip under…';
        if (caught && (st === 'off' || st === 'show' || st === 'trophy') && (st === 'off' || (warmT += dt) > 1.6)) { caught = false; return next(); }
      }

      // the arrow: where the target is, relative to where the camera looks
      if (target) {
        const dx = target.x - P.x, dz = target.z - P.z, d = Math.hypot(dx, dz);
        camera.getWorldDirection(fwd);
        const ang = Math.atan2(dx, dz) - Math.atan2(fwd.x, fwd.z);
        arrow.style.transform = `rotate(${-ang}rad)`;
        arrow.hidden = d < 3;
        distEl.textContent = d < 3 ? 'here' : `${Math.round(d)} m`;
      } else { arrow.hidden = true; distEl.textContent = ''; }
    },
  };
}
