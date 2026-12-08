// Watching other explorers through the camp telescope. At the eyepiece, besides the stars, you can turn the barrel
// down onto the land and pick out someone wandering about — another player in sight, or one of the explorers who
// roam the world — and follow them for as long as you like, round and close in the glass; "Someone else" swings to
// another, chosen at random. The camera stays at the telescope; the glass zooms so whoever it is fills about a
// third of the view however far off they are.
import * as THREE from 'three';

const FOLLOW = 3.2;          // how quickly the glass keeps up with them (1/s)
const FILL = 3.4;            // metres of the scene across the view's height (a figure fills about half)
const FOV_MIN = 1.2, FOV_MAX = 34, MAX_M = 260;

export function createWatcher({ camera, targets, hero = null, tt = (s) => s, onStop = () => {} }) {
  const doc = typeof document !== 'undefined' ? document : null;
  let on = false, cur = null, from = null, fov0 = 0, seen = new Set();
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
    if (!pool.length) { seen = new Set(cur ? [cur.key] : []); pool = all.filter((t) => !cur || t.key !== cur.key); }
    if (!pool.length) pool = all;
    cur = pool[Math.floor(Math.random() * pool.length)];
    seen.add(cur.key);
    paint();
    return true;
  }
  function stop() {
    if (!on) return;
    on = false; cur = null;
    if (bar) bar.hidden = true;
    if (doc) doc.body.classList.remove('watching');
    if (fov0) { camera.fov = fov0; camera.updateProjectionMatrix(); }
    if (hero) hero.root.visible = true;
    onStop();
  }
  return {
    get active() { return on; },
    /** how many are in sight from (x, y, z) (0: nobody to watch) */
    count(at) { const keep = from; from = at; const n = inSight().length; from = keep; return n; },
    /** at: the telescope's eyepiece {x, y, z} */
    start(at) {
      build();
      from = { ...at };
      seen = new Set(); cur = null;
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
      look.lerp(want, Math.min(1, dt * FOLLOW));
      // from just in front of the eyepiece, toward them (clear of the telescope's own tube)
      const dx = look.x - from.x, dz = look.z - from.z, l = Math.hypot(dx, dz) || 1;
      camera.position.set(from.x + dx / l * 0.7, from.y, from.z + dz / l * 0.7);
      camera.lookAt(look);
      const d = camera.position.distanceTo(look);
      const fov = THREE.MathUtils.clamp(2 * THREE.MathUtils.radToDeg(Math.atan(FILL / 2 / Math.max(1, d))), FOV_MIN, FOV_MAX);
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}
