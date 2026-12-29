// A first visit, before any sign-in: you're handed a random outfit and walked through the basics in five
// little scenes, each its own place and time of day, one day from its morning to its night —
//   1. a meadow in the morning: walk, look about, run, jump
//   2. the forest at midday: chop a tree
//   3. a sea beach in the afternoon: cast a line and land a fish
//   4. a mountain top in the late sun: the view, and then off it on a wing (tourView.js)
//   5. a clearing at dusk: make a campfire and sit by it; then everything on the screen goes away, the eye goes up
//      to the sky, and a whale swims over (tourView.js). And then the map — a little patch you've seen in all that
//      you haven't. Nothing says "travel far"; it shows it.
// Between scenes the screen goes dark, a title card names the next one, and you wake somewhere new.
// A ghost hand shows what to touch: it drags on the screen, taps the button the step needs, or holds it.
// When it's done onDone() hands over to the feature reel and then the sign-in card; skipped, straight to the card.
import * as THREE from 'three';
import { land as sample, biome } from './world.js';
import { findBank } from './guide.js';
import { t as tt } from './i18n.js';
import { PEAK, openWay, createVista, createWhaleSight } from './tourView.js';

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
  walk: { text: 'Walk to the light', hint: say('Touch the left side of the screen: a joystick appears under your thumb · push it to walk', 'Walk with W A S D or the arrow keys') },
  look: { text: 'Look around', hint: say('Drag the right half of the screen to look around', 'Drag with the mouse to turn · scroll to zoom'), meter: true },
  camset: { text: 'Camera settings', hint: 'How the camera turns can be changed in Settings · tap the gear', hl: ['setBtn'] },
  run: { text: 'Break into a run', hint: say('Tap Run, then push the joystick', 'Hold Shift while you walk'), hl: ['runBtn'], meter: true },
  jump: { text: 'Jump', hint: say('Tap Jump', 'Press Space'), hl: ['jumpBtn'] },
  chop: { text: 'Chop down a tree', hint: say('Walk up to the glowing tree and tap Chop', 'Walk up to the glowing tree and press E'), hl: ['ctxBtn'] },
  camp: { text: 'Light a campfire', hint: say('Tap Make, then Make camp', 'Press C, then choose Make camp'), hl: ['campBtn'] },
  warm: { text: 'Sit by the fire for a while', hint: 'However far you roam, you can always come back to your tent', meter: true },
  cast: { text: 'Cast a line', hint: say('Face the water and tap Cast', 'Face the water and press E'), hl: ['ctxBtn'] },
  catch: { text: 'Land your first fish', hint: say('Face the water and tap Cast', 'Face the water and press E') },
  vista: { text: 'A high place', hint: '' }, // (nothing on the screen: the view)
  wing: { text: 'Open your wing', hint: say('Tap Paraglide and step off into the air', 'Press E and step off into the air'), hl: ['ctxBtn'] },
  glide: { text: 'Fly', hint: say('Push the stick the way you want to go', 'Steer with W A S D or the arrow keys'), meter: true },
  whale: { text: 'Look up', hint: '' }, // (nothing on the screen: the sky)
  horizon: { text: 'See how far it goes', hint: 'That light is a long way off · and it is only the start', meter: true },
};
const SCENES = [
  { id: 'meadow', name: 'Morning in the meadow', line: 'Every long road starts with a few steps.', time: 0.31, steps: ['look', 'camset', 'walk', 'run', 'jump'], cam: [0.3, 8.5] },
  { id: 'forest', name: 'Into the trees', line: 'Wood keeps a traveller warm.', time: 0.45, steps: ['chop'], cam: [0.28, 8] },
  // the bank grass is tall: look down over the shoulder at the water
  // one step: cast, wait, HIT on the bite, reel it in — done only when a fish is landed
  { id: 'river', name: 'An afternoon by the sea', line: 'Something is biting.', time: 0.6, steps: ['catch'], cam: [0.62, 7] },
  { id: 'peak', name: 'Up where the wind is', line: 'You came all this way. Take a look.', time: 0.735, steps: ['vista', 'wing', 'glide'], cam: [0.16, 7] },
  { id: 'dusk', name: 'Dusk falls', line: 'Make camp before the dark comes in.', time: 0.762, steps: ['camp', 'warm', 'whale'], cam: [0.36, 7.5] },
];
const ALL = SCENES.flatMap((s) => s.steps);
// what each step lets you do: only the control it teaches (fishing is the exception — free, on a short leash)
const ALLOW = {
  look: ['look'], camset: ['look'], walk: ['move', 'look'], run: ['move', 'run'], jump: ['jump'],
  chop: ['move', 'look'], camp: ['move', 'look'], warm: ['look'], vista: [], wing: ['look'], glide: ['move', 'look', 'run'], whale: [], horizon: ['look'],
};
const LEASH = 18; // m: how far you may wander from where you started fishing
const LANE = 3.5; // m: the walk to the light keeps within this of the line from where you stood to the light
// what the action button may offer on each step: anything else (Chop by the fire, Pick flowers on the bank)
// stays hidden, so there is only ever the one thing to do
const CTX = { chop: ['chop'], wing: ['glide'], cast: ['fish'], catch: ['fish', 'reel'] };
const DONE_MS = 3000;  // the Done! burst plays out before the next goal shows
const CARD_MS = 5000;  // a title card stays up this long between scenes
const FLY = 15;        // s: a taste of flying, and on to the next scene (or on landing)
const NO_WING = 14;    // s: if the wing won't open (its model never came), on without it

/**
 * deps: the game's own pieces, plus
 *   base: [x, z] a gentle spot with trees and water close by
 *   teleport(x, z, face): put the player there (camera behind), world loaded
 *   setTime(t), holdSky(on): the clock and the weather for each scene
 *   campCost: wood a campfire takes
 *   glider: the paraglider; whales: the whales of the dusk (whales.js), who can be asked to come by
 *   onDone(completed): the walk is over (true) or was skipped (false)
 */
export function createTour({ scene, camera, P, cam, world, progress, actions, fires, fishing, inventory, map, base, teleport, setTime, holdSky, campCost, glider, whales, serverNow, touching = () => ({}), onDone }) {
  const $ = (id) => document.getElementById(id);
  const box = $('tour'), sceneEl = $('tourScene'), textEl = $('tourText'), hintEl = $('tourHint'), meterWrap = $('tourMeterWrap'), meterEl = $('tourMeter');
  const dotsEl = $('tourDots'), arrow = $('tourArrow'), distEl = $('tourDist'), finger = $('tourFinger'), tap = $('tourTap');
  const joyEl = $('joy'), joyHand = $('tourJoy'), half = $('tourHalf'), doneEl = $('tourDone');
  const ctxBtn = $('ctxBtn'), campMenu = $('campMenu'), skipBtn = $('tourSkip');
  const card = $('tourCard'), fade = $('fade');

  // a soft light pillar with a ring at its foot, over whatever the step is about
  const beacon = new THREE.Group();
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  beacon.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 14, 20, 1, true).translate(0, 7, 0), pillarMat));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.08; beacon.add(ring);
  beacon.visible = false; beacon.renderOrder = 950;
  scene.add(beacon);

  const vista = createVista({ P, camera }), sight = createWhaleSight({ P, camera, whales, setTime, secs: () => serverNow() / 1000 });
  let show = null, flew = 0; // (the view or the whale, while it has the screen; s in the air)
  /** the screen given over to what there is to see: every button and word off it (but Skip) */
  function bare(v) { show = v; document.body.classList.toggle('tour-bare', !!v); box.hidden = !!v || blocking; }

  let pausing = false; // between a Done! and the next goal
  let si = -1, step = -1, active = false, blocking = false, target = null, pulse = 0;
  let turned = 0, runT = 0, warmT = 0, woodAt = 0, caught = false, leash = null, lane = null, camLock = 0;
  const fwd = new THREE.Vector3();

  dotsEl.innerHTML = ALL.map(() => '<i></i>').join('');
  const dots = [...dotsEl.children];

  function setTarget(t) {
    target = t;
    beacon.visible = !!t;
    if (t) beacon.position.set(t.x, sample(t.x, t.z).h, t.z);
    beacon.scale.set(t && t.far ? 7 : 1, t && t.far ? 9 : 1, t && t.far ? 7 : 1); // a light far off has to read from far off
  }

  /* ---------- the ghost hand: what to touch next ---------- */
  let handKey = '';
  // (fixed-position buttons have no offsetParent, so ask for boxes instead)
  const visible = (el) => !!el && !el.hidden && el.getClientRects().length > 0;
  /**
   * mode: 'joy'   the real joystick pushed forward by a ghost thumb (gone while your own thumb is on it)
   *       'right' the right half of the screen blinks, a thumb sweeping in its middle (gone while you drag)
   *       'tap' | 'hold' on el
   *       ''      nothing to touch
   */
  function hand(mode, el) {
    const busy = touching();
    const showJoy = mode === 'joy' && TOUCH && !busy.joy;
    joyEl.classList.toggle('demo', showJoy);
    if (showJoy) {
      const r = joyEl.getBoundingClientRect();
      joyHand.style.transform = `translate(${Math.round(r.left + r.width / 2)}px, ${Math.round(r.top + r.height / 2)}px)`;
    }
    joyHand.hidden = !showJoy;
    const showHalf = mode === 'right' && !busy.look;
    const showLeft = showJoy; // the stick lives nowhere until touched: the whole left side blinks where a touch brings it up
    half.hidden = !(showHalf || showLeft); finger.hidden = !showHalf;
    half.dataset.side = showLeft ? 'left' : 'right';
    if (showHalf) finger.dataset.side = 'half';
    if (mode !== 'tap' && mode !== 'hold') { tap.hidden = true; handKey = mode; return; }
    const r = visible(el) ? el.getBoundingClientRect() : null;
    if (!r || !r.width) { tap.hidden = true; handKey = ''; return; }
    tap.hidden = false;
    if (tap.dataset.mode !== mode) tap.dataset.mode = mode;
    // the fingertip low on the button so its label stays readable; on a button at the very bottom of the
    // screen the hand reaches down from above instead (it would run off the edge otherwise);
    // a menu item is wide: tap near its right end so the words stay readable
    const wide = r.width > r.height * 1.8;
    const x = wide ? r.right - Math.min(34, r.width * 0.18) : r.left + r.width / 2;
    const fromAbove = !wide && r.bottom > innerHeight - 64;
    const y = fromAbove ? r.top + r.height * 0.28 : r.top + r.height * (wide ? 0.62 : 0.78);
    tap.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)${fromAbove ? ' rotate(180deg)' : ''}`;
    handKey = mode;
  }

  const ctx = (m) => visible(ctxBtn) && ctxBtn.dataset.mode === m;
  /** Make → (menu open) → the camp item: sit by the fire, or make one */
  function makeCampHand() {
    if (actions.sitting || (actions.busy && !actions.sitting)) return hand('');
    if (campMenu.hidden) return hand('tap', $('campBtn'));
    return hand('tap', campMenu.querySelector('[data-k="camp"]:not([disabled])'));
  }
  function guideHand(id, running) {
    if (id === 'walk') return hand('joy');
    if (id === 'look' || id === 'horizon') return hand('right');
    if (id === 'camset') return camLock ? hand('') : hand('tap', $('setBtn'));
    if (id === 'run') return running ? hand('joy') : hand('tap', $('runBtn'));
    if (id === 'jump') return hand('tap', $('jumpBtn'));
    if (id === 'wing') return ctx('glide') ? hand('tap', ctxBtn) : hand('');
    if (id === 'glide') return hand(flew < 5 ? 'joy' : '');
    if (id === 'chop') return ctx('chop') && !actions.busy ? hand('tap', ctxBtn) : hand(''); // no thumb on the stick here
    if (id === 'camp' || id === 'warm') return makeCampHand();
    if (id === 'cast') return ctx('fish') ? hand('tap', ctxBtn) : hand('');
    if (id === 'catch') {
      const st = fishing.state;
      if (st === 'bite') return hand('tap', ctxBtn);
      if (st === 'fight') return hand('hold', ctxBtn);
      if (st === 'off' && ctx('fish')) return hand('tap', ctxBtn);
    }
    return hand('');
  }
  /* the camera-settings step: tap the gear → the screen holds still for 2 s while the two camera switches in
     Settings are ringed → Done, the panel closes, on to the next step */
  const CAM_ROWS = ['setCamFollow', 'setCamSteer'];
  function camStep(dt) {
    const menu = $('setMenu');
    if (!camLock) {
      if (menu.hidden) return;
      camLock = 0.5;
      const tab = $('smTabGfx'); if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click(); // the camera switches live under Graphics
      document.body.classList.add('tour-lock');
      for (const id of CAM_ROWS) { const row = $(id) && $(id).closest('.sm-row'); if (row) { row.classList.add('tour-hl'); row.scrollIntoView({ block: 'nearest' }); } }
      hintEl.textContent = tt('These two switches change how the camera turns');
      return;
    }
    if (camLock < 1) camLock = performance.now(); // wall-clock: two real seconds, however the frames come
    if (performance.now() - camLock < 3500) return;
    document.body.classList.remove('tour-lock');
    for (const el of document.querySelectorAll('.sm-row.tour-hl')) el.classList.remove('tour-hl');
    if (!menu.hidden) $('setBtn').click(); // put the panel away
    next();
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
  /** a sea beach: open sand with the sea in front and plenty of dry land behind (a river bank can leave you
   *  stranded on a strip between channels) */
  function beachSpot(cx, cz) {
    for (let r = 20; r < 1600; r += 8) {
      for (let a = 0; a < Math.PI * 2; a += 8 / r) {
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, s = sample(x, z);
        if (s.h < 0.3 || s.h > 2.0 || s.riv || biome(s) !== 'beach') continue;
        for (let b = 0; b < Math.PI * 2; b += Math.PI / 12) {
          const sb = Math.sin(b), cb = Math.cos(b);
          let wet = false;
          for (let d = 3; d <= 6.5 && !wet; d += 0.5) { const w = sample(x + sb * d, z + cb * d); wet = w.h < -0.8 && !w.riv; }
          if (!wet || sample(x + sb * 1.2, z + cb * 1.2).h < 0.05) continue;
          const far = sample(x + sb * 40, z + cb * 40);
          if (far.h > -1 || far.riv) continue; // open sea out ahead, not a pond or a channel
          let land = true; // and the beach runs back onto the land behind you
          for (const d of [5, 12, 22, 35]) { const q = sample(x - sb * d, z - cb * d); if (q.h < 0.3 || q.riv) { land = false; break; } }
          if (land) return { x, z, face: b };
        }
      }
    }
    return null;
  }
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

  /** a high, open place with the land falling away before it: where to stand, and which way to look */
  function viewSpot(cx, cz) {
    const DIRS = 16, found = [];
    for (let r = 60; r <= 900; r += 60) {
      for (let a = 0; a < Math.PI * 2; a += 70 / r) {
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, s = sample(x, z);
        if (s.h < 6 || s.h > 48 || s.riv || flat(x, z) > 0.22) continue;
        // a top: nothing close by stands higher (so nothing walls in the camera behind you)
        let top = true;
        for (let k = 0; k < 8 && top; k++) { const b = (k / 8) * Math.PI * 2; if (sample(x + Math.sin(b) * 14, z + Math.cos(b) * 14).h > s.h + 0.6) top = false; }
        if (!top) continue;
        let total = 0, dirBest = 0, dirScore = -1;
        for (let k = 0; k < DIRS; k++) {
          const b = (k / DIRS) * Math.PI * 2;
          let open = 0;
          for (const d of [40, 90, 160, 260]) if (sample(x + Math.sin(b) * d, z + Math.cos(b) * d).h < s.h - 2) open++;
          total += open;
          if (open > dirScore) { dirScore = open; dirBest = b; }
        }
        found.push({ x, z, face: dirBest, score: total + s.h * 0.15 + dirScore * 2 });
      }
    }
    found.sort((p, q) => q.score - p.score);
    // the best few, until one has no trunk at your shoulder or where the camera stands behind you
    for (const c of found.slice(0, 40)) {
      world.update(c.x, c.z, true);
      if (world.nearestTree(c.x, c.z, 9)) continue;
      const bx = c.x - Math.sin(c.face) * 8, bz = c.z - Math.cos(c.face) * 8;
      if (world.nearestTree(bx, bz, 5)) continue;
      let clearAhead = true; // and the first stretch of the view is open too
      for (const d of [14, 24, 36]) if (world.nearestTree(c.x + Math.sin(c.face) * d, c.z + Math.cos(c.face) * d, 5)) { clearAhead = false; break; }
      if (!clearAhead) continue;
      return c;
    }
    return found[0] || null;
  }

  /** open, level ground well away from trees and water, so the fire is the only thing to do there */
  function campSpot(cx, cz, avoid, skyline = true) {
    for (let r = 20; r < 800; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += 6 / r) {
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (!dry(x, z) || flat(x, z) > 0.12) continue;
        if (avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < 40)) continue;
        let wet = false; // no water within 18 m
        for (let k = 0; k < 12 && !wet; k++) {
          const b = (k / 12) * Math.PI * 2;
          for (const d of [6, 12, 18]) { const q = sample(x + Math.sin(b) * d, z + Math.cos(b) * d); if (q.h < 0.6 || q.riv) { wet = true; break; } }
        }
        if (wet) continue;
        world.update(x, z, true);
        if (world.nearestTree(x, z, 14)) continue;
        if (skyline && !world.nearestTree(x, z, 60)) continue; // trees on the skyline, not around the fire
        return { x, z };
      }
    }
    return null;
  }

  const places = {};
  function plan() {
    const [bx, bz] = base;
    places.meadow = openSpot(bx, bz);
    places.forest = treeSpot(bx, bz) || { ...openSpot(bx, bz, [[places.meadow.x, places.meadow.z]], 40), face: 0 };
    const taken = [[places.meadow.x, places.meadow.z], [places.forest.x, places.forest.z]];
    places.dusk = campSpot(bx, bz, taken) || campSpot(bx, bz, taken, false) || openSpot(bx, bz, taken, 30);
    if (places.dusk.face === undefined) places.dusk = { ...places.dusk, face: openWay(places.dusk.x, places.dusk.z, -Math.PI / 2) }; // (under open sky, the last light ahead)
    places.peak = PEAK;
    places.river = beachSpot(bx, bz) || bankSpot(bx, bz); // fishing off a sea beach; a bank only if there is no beach about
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
      if (S.id === 'peak') vista.set(at);
      sceneEl.textContent = `${k + 1}/${SCENES.length}`;
      startStep(ALL.indexOf(S.steps[0]));
    };
    card.querySelector('small').textContent = tt('Chapter {n} / {all}', { n: k + 1, all: SCENES.length });
    card.querySelector('h2').textContent = tt(S.name);
    card.querySelector('p').textContent = tt(S.line);
    blocking = true; box.hidden = true; highlight(); hand(''); setTarget(null);
    if (first) { // the very start: the card over the dark, then the world fades in
      fade.classList.add('on'); card.hidden = false;
      requestAnimationFrame(() => card.classList.add('on'));
      setTimeout(go, 120);
      setTimeout(() => { card.classList.remove('on'); fade.classList.remove('on'); }, CARD_MS);
      setTimeout(() => { card.hidden = true; blocking = false; box.hidden = !!show; }, CARD_MS + 700);
      return;
    }
    fade.classList.add('on');
    setTimeout(() => { card.hidden = false; requestAnimationFrame(() => card.classList.add('on')); }, 650);
    setTimeout(go, 800);
    setTimeout(() => { card.classList.remove('on'); fade.classList.remove('on'); }, 650 + CARD_MS);
    setTimeout(() => { card.hidden = true; blocking = false; box.hidden = !!show; }, 650 + CARD_MS + 700);
  }

  function startStep(i) {
    step = i;
    const id = ALL[i], s = STEPS[id];
    textEl.textContent = tt(s.text);
    hintEl.textContent = tt(s.hint);
    meterWrap.hidden = !s.meter; meterEl.style.width = '0%';
    dots.forEach((d, k) => { d.className = k < i ? 'done' : k === i ? 'now' : ''; });
    highlight(s.hl);
    hand('');
    document.body.classList.toggle('tour-make', id === 'camp' || id === 'warm');
    document.body.classList.toggle('tour-warm', id === 'warm'); // the fire is lit: nothing more to make while you sit
    document.body.classList.toggle('tour-norun', i < ALL.indexOf('run'));   // buttons appear as they're taught
    document.body.classList.toggle('tour-nojump', i < ALL.indexOf('jump'));
    turned = 0; runT = 0; warmT = 0; camLock = 0; flew = 0;
    bare(id === 'vista' ? vista : id === 'whale' ? sight : null);
    if (show) show.start();
    leash = id === 'catch' ? { x: P.x, z: P.z } : null;
    lane = null;
    if (id !== 'catch') caught = false;
    woodAt = progress.count('wood');
    if (id !== 'horizon') setTarget(null);
    if (id === 'walk') {
      // straight ahead of the camera, on open ground
      const yaw = cam.yaw;
      let spot = null;
      for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.6, -1.6, Math.PI]) {
        const a = yaw + Math.PI + da, x = P.x + Math.sin(a) * 12, z = P.z + Math.cos(a) * 12;
        if (dry(x, z) && !world.nearestTree(x, z, 1.6)) { spot = { x, z }; break; }
      }
      const goal = spot || { x: P.x + 10, z: P.z };
      setTarget(goal);
      // unseen walls either side: from where you stand to the light, and nowhere else
      lane = { ax: P.x, az: P.z, bx: goal.x, bz: goal.z };
    } else if (id === 'chop') {
      const t = places.forest && places.forest.tree && !places.forest.tree.hidden ? places.forest.tree : world.nearestTree(P.x, P.z, 60);
      if (t) setTarget({ x: t.x, z: t.z });
    } else if (id === 'cast' && places.river) {
      setTarget(null);
    }
  }

  /** on from what there was to see: no tick for it, the next thing at once */
  function seen() { bare(null); advance(); }
  function next() {
    done();
    // the goal steps aside while Done! plays; the next one comes in after it
    pausing = true; box.hidden = true; hand(''); highlight();
    if (ALL[step] !== 'horizon') setTarget(null);
    setTimeout(() => { if (!active) return; pausing = false; advance(); }, DONE_MS);
  }
  function advance() {
    if (step + 1 >= ALL.length) { finish(); return; }
    let nextId = ALL[step + 1], k = SCENES.findIndex((S) => S.steps.includes(nextId));
    if (k !== si && SCENES[k].id === 'river' && !places.river) { // no beach or bank anywhere near: skip the fishing
      step = ALL.indexOf('catch');
      if (step + 1 >= ALL.length) { finish(); return; }
      nextId = ALL[step + 1]; k = SCENES.findIndex((S) => S.steps.includes(nextId));
    }
    if (k !== si) {
      if (nextId === 'camp') topUpWood();
      enterScene(k);
    }
    else { startStep(step + 1); box.hidden = false; }
  }

  /** a ribbon wipes across the screen and a tick draws itself on it, then it wipes away */
  function done() {
    doneEl.classList.remove('on'); void doneEl.offsetWidth; // start the animation over
    doneEl.hidden = false; doneEl.classList.add('on');
    document.body.classList.add('tour-done');
    clearTimeout(done.t); done.t = setTimeout(() => { doneEl.hidden = true; doneEl.classList.remove('on'); document.body.classList.remove('tour-done'); }, DONE_MS - 100);
    if (navigator.vibrate) navigator.vibrate(30);
  }

  /** one chop gives one to three pieces: the rest of a campfire's worth is lying about as branches */
  function topUpWood() {
    const need = campCost - progress.count('wood');
    if (need > 0) { progress.addItem('wood', need); inventory && inventory.flash(`Fallen branches · wood +${need}`); }
  }

  /** the last beat: the map, zoomed right out — the little you've seen in all that you haven't */
  function finish() {
    step = -1; blocking = true; highlight(); hand(''); setTarget(null);
    dots.forEach((d) => { d.className = 'done'; });
    textEl.textContent = tt('You know the basics');
    hintEl.textContent = tt('The rest is out there');
    meterWrap.hidden = true; arrow.hidden = true; distEl.textContent = ''; box.hidden = false;
    if (!map) { setTimeout(() => { if (active) end(true); }, 4000); return; }
    setTimeout(() => {
      if (!active) return;
      box.hidden = true;
      map.sweep(7500);
      card.querySelector('small').textContent = tt('Your map');
      card.querySelector('h2').textContent = tt('This is all you’ve seen');
      card.querySelector('p').textContent = tt('{km} km² so far · the continent goes on in every direction', { km: progress.areaKm2().toFixed(2) });
      card.classList.add('low'); card.hidden = false;
      document.body.classList.add('tour-finale');
      requestAnimationFrame(() => card.classList.add('on'));
    }, 3500); // a moment to read "You know the basics" first
    setTimeout(() => { if (active) { card.classList.remove('on'); } }, 15500);
    setTimeout(() => {
      if (!active) return;
      card.hidden = true; card.classList.remove('low');
      if (map.open) map.toggle();
      end(true);
    }, 16100);
  }

  function end(completed) {
    if (show) show.stop(); bare(null);
    active = false; step = -1; blocking = false; si = -1;
    box.hidden = true; skipBtn.hidden = true; card.hidden = true; card.classList.remove('low'); hand(''); highlight(); setTarget(null);
    document.body.classList.remove('tour-finale');
    if (map && map.open) map.toggle();
    document.body.classList.remove('touring', 'tour-make', 'tour-warm', 'tour-norun', 'tour-nojump', 'tour-done', 'tour-lock', 'tour-bare');
    lane = null;
    fishing.setEasy(false); holdSky(false);
    onDone && onDone(completed);
  }

  $('tourSkip').addEventListener('click', () => { if (active) end(false); });

  return {
    get active() { return active; },
    /** where the walk happens: a gentle spot with trees and water close by */
    setBase(b) { base = b; },
    /** the player can't move: a scene change is under way, or the walk is over */
    get blocking() { return active && (blocking || !!show); },
    /** the wing opens in the walk, whatever your level */
    get wingOpen() { return active && ALL[step] === 'wing'; },
    /** what there is to see has the camera: moves eye and look, true while it does (as folk.shot) */
    shot(dt, eye, look) { return active && show ? show.shot(dt, eye, look) : false; },
    /** the walker looks up at it */
    pose(p) { return active && show && p ? show.pose(p) : p; },
    /** may the action button offer this right now? (only what the step is about) */
    allowsCtx(mode) { return !active || (!blocking && !pausing && step >= 0 && (CTX[ALL[step]] || []).includes(mode)); },
    /** the tour lets you fish before fishing opens (Lv.2) */
    get fishingOpen() { return active; },
    /** which step is on (or '') — the game shows only the controls that step needs */
    get step() { return step >= 0 ? ALL[step] : ''; },
    /** may this control be used now? kind: 'move' | 'look' | 'run' | 'jump' (always, outside the walk) */
    allows(kind) {
      if (!active) return true;
      if (blocking || pausing || step < 0) return false;
      const a = ALLOW[ALL[step]];
      return !a || a.includes(kind);
    },
    /** where the current goal is, if anywhere (testing aid) */
    get target() { return target; },
    /** from: which scene to open on (0 normally; testing aid ?tourat=N) */
    start(from = 0) {
      from = Math.max(0, Math.min(SCENES.length - 1, from | 0));
      active = true;
      document.body.classList.add('touring');
      skipBtn.hidden = false;
      progress.reset();
      // the world for all four scenes is laid out behind a dark screen (it takes a moment)
      fade.classList.add('on');
      setTimeout(() => {
        plan();
        if (SCENES[from].id === 'dusk') topUpWood();
        if (SCENES[from].id === 'river' && !places.river) from = 0;
        enterScene(from, true);
      }, 80);
    },
    /** from the input: how far the camera was turned */
    look(dx, dy) { if (active && (ALL[step] === 'look' || ALL[step] === 'horizon')) turned += Math.abs(dx) * 0.006 + Math.abs(dy) * 0.004; },
    /** things that happen: 'jump' | 'caught' */
    event(e) {
      // a fish can bite fast on the easy river: one landed while the cast step is still handing over counts too
      if (e === 'caught' && active && step >= 0 && (ALL[step] === 'cast' || ALL[step] === 'catch')) { caught = true; return; }
      if (!active || step < 0 || blocking || pausing) return;
      const id = ALL[step];
      if (id === 'jump' && e === 'jump') next();
      else if (id === 'catch' && e === 'caught') caught = true;
    },
    update(dt, speed, running) {
      if (!active) return;
      pulse += dt;
      pillarMat.opacity = 0.25 + Math.sin(pulse * 3) * 0.1;
      ring.scale.setScalar(1 + Math.sin(pulse * 3) * 0.08);
      if (step < 0 || blocking || pausing) { if (handKey) hand(''); return; }
      const id = ALL[step];
      if (id === 'vista' || (id === 'wing' && !glider.active)) { P.x = places.peak.x; P.z = places.peak.z; P.vx = P.vz = 0; P.face = places.peak.face; } // (the snow up there is slippery)
      if (show) { if (handKey) hand(''); if (show.update(dt)) seen(); return; }
      guideHand(id, running);
      if (leash) { // fishing: free to move about, but not off out of the scene
        const dx = P.x - leash.x, dz = P.z - leash.z, d = Math.hypot(dx, dz);
        if (d > LEASH) { P.x = leash.x + dx / d * LEASH; P.z = leash.z + dz / d * LEASH; const out = (P.vx * dx + P.vz * dz) / d; if (out > 0) { P.vx -= out * dx / d; P.vz -= out * dz / d; } }
      }

      if (lane) { // the walk to the light: an unseen wall all round the way there
        const ex = lane.bx - lane.ax, ez = lane.bz - lane.az, len2 = ex * ex + ez * ez || 1;
        const k = Math.max(0, Math.min(1, ((P.x - lane.ax) * ex + (P.z - lane.az) * ez) / len2));
        const qx = lane.ax + ex * k, qz = lane.az + ez * k, dx = P.x - qx, dz = P.z - qz, d = Math.hypot(dx, dz);
        if (d > LANE) {
          const nx = dx / d, nz = dz / d;
          P.x = qx + nx * LANE; P.z = qz + nz * LANE;
          const out = P.vx * nx + P.vz * nz; if (out > 0) { P.vx -= out * nx; P.vz -= out * nz; } // slide along the wall
        }
      }
      if (id === 'walk' && target && Math.hypot(target.x - P.x, target.z - P.z) < 2.6) return next();
      if (id === 'look') { meterEl.style.width = Math.min(100, (turned / 2.4) * 100) + '%'; if (turned >= 2.4) return next(); }
      if (id === 'camset') camStep(dt);
      if (id === 'run') {
        if (running && speed > 3.4) runT += dt;
        meterEl.style.width = Math.min(100, (runT / 1.8) * 100) + '%';
        if (runT >= 1.8) return next();
      }
      if (id === 'wing') { warmT += dt; if (glider.active) { step++; startStep(step); return; } if (warmT > NO_WING && !ctx('glide') || warmT > 4 * NO_WING) { step++; return next(); } }
      if (id === 'glide') {
        flew += dt; meterEl.style.width = Math.min(100, (flew / FLY) * 100) + '%';
        if (flew >= FLY || !glider.active) return next();
      }
      if (id === 'chop' && progress.count('wood') > woodAt) return next();
      if (id === 'camp' && actions.sitting && actions.fire && actions.fire.mine && fires.isLit(actions.fire)) return next();
      if (id === 'warm') {
        if (!actions.sitting) { hintEl.textContent = tt(say('Tap Make, then Sit by the fire', 'Press C, then choose Sit by the fire')); }
        else { hintEl.textContent = tt(STEPS.warm.hint); warmT += dt; }
        meterEl.style.width = Math.min(100, (warmT / 4.5) * 100) + '%';
        if (warmT >= 4.5) return next();
      }
      if (id === 'cast' && fishing.active) return next();
      if (id === 'horizon') { // a long look: either turning about, or just standing and taking it in
        warmT += dt;
        const k = Math.min(1, Math.max(warmT / 6, turned / 2.2));
        meterEl.style.width = k * 100 + '%';
        if (k >= 1) return next();
      }
      if (id === 'catch') {
        const st = fishing.state;
        hintEl.textContent = tt(caught ? 'There it is!'
          : st === 'bite' ? say('Now · tap Strike!', 'Now · press E!')
          : st === 'fight' ? say('Hold the button to reel it in', 'Hold E to reel it in')
          : st === 'off' ? say('Cast again: face the water and tap Cast', 'Cast again: face the water and press E')
          : 'Wait for the float to sink…');
        if (caught && (warmT += dt) > 1.3) { caught = false; return next(); } // a beat to see the fish, then the tick
      }

      // the arrow: where the target is, relative to where the camera looks
      if (target) {
        const dx = target.x - P.x, dz = target.z - P.z, d = Math.hypot(dx, dz);
        camera.getWorldDirection(fwd);
        const ang = Math.atan2(dx, dz) - Math.atan2(fwd.x, fwd.z);
        arrow.style.transform = `rotate(${-ang}rad)`;
        arrow.hidden = d < 3;
        distEl.textContent = d < 3 ? tt('here') : `${Math.round(d)} m`;
      } else { arrow.hidden = true; distEl.textContent = ''; }
    },
  };
}
