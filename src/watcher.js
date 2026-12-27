// Watching other explorers through the camp telescope. At the eyepiece, besides the stars, you can turn the barrel
// down onto the land and pick out someone wandering about — another player in sight, or one of the explorers who
// roam the world — and follow them for as long as you like, round and close in the glass; "Someone else" swings to
// another, chosen at random. The camera stays at the telescope; the glass zooms so whoever it is fills about a
// third of the view however far off they are.
import * as THREE from 'three';
import { sample } from './world.js';

const FOLLOW = 3.2;          // how quickly the glass keeps up with them (1/s)
const FILL = 3.4;            // metres of the scene across the view's height (a figure fills about half)
const SWING = 9, CLOSE = 6.5;           // metres short of them, once something is in the way
const FOV_MIN = 1.2, FOV_MAX = 34, MAX_M = 260;

export function createWatcher({ camera, targets, hero = null, tt = (s) => s, onStop = () => {}, treeAt = () => false }) {
  const doc = typeof document !== 'undefined' ? document : null;
  let on = false, cur = null, from = null, fov0 = 0, seen = new Set(), ahead = 0.7, near = 0;
  let shut = false, openT = 0; // from the eyepiece itself: they are behind something, so the glass goes in close (till somebody else is picked)
  let side = 0, sideT = 0, near0 = 0; // looking close: which way round them the glass stands (turned off a trunk in the way)
  /** no tree trunk on the line from (ax, az) to (bx, bz) */
  const clear = (ax, az, bx, bz) => { for (let k = 0.15; k < 0.9; k += 0.12) if (treeAt(ax + (bx - ax) * k, az + (bz - az) * k)) return false; return true; };
  /** is the way from the eyepiece to them open: no trunk in it, and the land itself no higher than the line? */
  const open = () => { const p = cur.pos, y1 = p.y + 1; if (!clear(from.x, from.z, p.x, p.z)) return false; for (let k = 0.1; k < 0.95; k += 0.06) if (sample(from.x + (p.x - from.x) * k, from.z + (p.z - from.z) * k).h > from.y + (y1 - from.y) * k + 0.1) return false; return true; };
  let lastKey = ''; const last = new THREE.Vector3(), step = new THREE.Vector3();
  const look = new THREE.Vector3(), want = new THREE.Vector3();
  let bar = null;
  function build() {
    if (!doc || bar) return;
    bar = doc.createElement('div'); bar.id = 'watchBar'; bar.hidden = true;
    bar.innerHTML = '<div class="wb-who"><small></small><b></b></div><div class="wb-acts"><button type="button" class="wb-next"></button><button type="button" class="wb-stop"></button></div>';
    doc.body.appendChild(bar);
    bar.querySelector('.wb-next').addEventListener('click', (e) => { e.stopPropagation(); next(); });
    bar.querySelector('.wb-stop').addEventListener('click', (e) => { e.stopPropagation(); stop(); });
  }
  function paint() {
    if (!bar) return;
    bar.querySelector('small').textContent = tt('In the telescope');
    bar.querySelector('b').textContent = cur ? cur.name || tt('An explorer') : '';
    bar.querySelector('.wb-next').textContent = tt('Someone else');
    bar.querySelector('.wb-stop').textContent = tt('Step back');
  }
  /** who is in sight from the telescope, nearest first: [{ key, name, pos (a Vector3 that moves with them) }] */
  const inSight = () => targets().filter((t) => t.pos && from && Math.hypot(t.pos.x - from.x, t.pos.z - from.z) < MAX_M);
  function next() {
    const all = inSight();
    if (!all.length) return false;
    let pool = all.filter((t) => !seen.has(t.key) && (!cur || t.key !== cur.key));
    if (pool.some((t) => t.real)) pool = pool.filter((t) => t.real); // (other players before anyone else)
    if (!pool.length) { seen = new Set(cur ? [cur.key] : []); pool = all.filter((t) => !cur || t.key !== cur.key); }
    if (!pool.length) pool = all;
    cur = pool[Math.floor(Math.random() * pool.length)]; side = 0; sideT = 0; shut = false; openT = 0;
    seen.add(cur.key);
    paint();
    return true;
  }
  function stop() {
    if (!on) return;
    on = false; cur = null;
    if (bar) bar.hidden = true;
    if (doc) doc.body.classList.remove('watching');
    if (near0) { camera.near = near0; near0 = 0; }
    if (fov0) { camera.fov = fov0; camera.updateProjectionMatrix(); }
    if (hero) hero.root.visible = true;
    onStop();
  }
  return {
    get active() { return on; },
    /** how many are in sight from (x, y, z) (0: nobody to watch) */
    count(at) { const keep = from; from = at; const n = inSight().length; from = keep; return n; },
    /** at: the telescope's eyepiece {x, y, z}; out: how far in front of it the glass looks from; close: if set,
     *  the glass looks from this many metres short of them, low down (a treehouse's spyglass, in the woods: from
     *  above, the leaves between would fill the glass) */
    start(at, out = 0.7, close = 0) {
      build();
      from = { ...at }; ahead = out; near = close; side = 0; sideT = 0;
      seen = new Set(); cur = null; lastKey = '';
      if (!next()) return false;
      on = true; fov0 = camera.fov;
      look.copy(cur.pos).add(want.set(0, 1.2, 0));
      bar.hidden = false;
      doc.body.classList.add('watching');
      if (hero) hero.root.visible = false; // (you stand right beside the eyepiece: out of the glass's way)
      return true;
    },
    next, stop,
    /** the camera at the eyepiece, the glass on them */
    aim(dt) {
      if (!on) return;
      if (!cur || !cur.pos || Math.hypot(cur.pos.x - from.x, cur.pos.z - from.z) > MAX_M + 30) { if (!next()) { stop(); return; } } // gone out of sight
      want.copy(cur.pos); want.y += 1.15;
      if (cur.key === lastKey) { step.subVectors(want, last); if (step.lengthSq() < 9) look.add(step); } last.copy(want); lastKey = cur.key; // (along with them as they go: they stay in the middle, running too)
      { const far = look.distanceTo(want); if (far > SWING) look.lerp(want, 1 - SWING / far); } // (somebody else, a long way round: the last few metres of the swing only)
      look.lerp(want, Math.min(1, dt * FOLLOW));
      // from just in front of the eyepiece, toward them (clear of the telescope's own tube)
      const dx = look.x - from.x, dz = look.z - from.z, l = Math.hypot(dx, dz) || 1;
      if (!near && !shut && (openT -= dt) <= 0) { openT = 0.7; shut = !open(); }
      const near_ = near || (shut ? CLOSE : 0);
      if (near_ && l > near_ + 2) {
        const a0 = Math.atan2(-dx, -dz); // from them back toward the eyepiece
        if ((sideT -= dt) <= 0) {
          sideT = 0.8;
          const at = (s) => [look.x + Math.sin(a0 + s) * near_, look.z + Math.cos(a0 + s) * near_];
          if (!clear(...at(side), look.x, look.z)) {
            for (const s of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 3.14]) { if (clear(...at(s), look.x, look.z)) { side = s; break; } }
          }
        }
        const cx = look.x + Math.sin(a0 + side) * near_, cz = look.z + Math.cos(a0 + side) * near_;
        camera.position.set(cx, Math.max(sample(cx, cz).h, sample(look.x, look.z).h) + 2.4, cz);
        // and nothing between the glass and them (a bush, a fern, a branch at its very end): it is drawn from just before them on
        if (!near0) near0 = camera.near; camera.near = Math.max(1, camera.position.distanceTo(look) - 1.1);
      } else { if (near0) { camera.near = near0; near0 = 0; } camera.position.set(from.x + dx / l * ahead, from.y, from.z + dz / l * ahead); }
      camera.lookAt(look);
      const d = camera.position.distanceTo(look);
      const fov = THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan(FILL / 2 / Math.max(1, d))), FOV_MIN, FOV_MAX);
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}
