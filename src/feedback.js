// The feedback box: a request, a review or a bug, written for the people who run the game, folded into a paper
// plane and thrown into the sky. The camera comes in close over your shoulder, you draw your arm back and throw,
// and the plane climbs away on the wind until it is a speck; meanwhile the note goes into the database
// (worlddb.sendFeedback), where only the admins can read it — in Settings, under the feedback box, for them.
import * as THREE from 'three';
import { sample } from './world.js';

const KINDS = [['request', 'Request'], ['review', 'Review'], ['bug', 'Something broke']];
const MAX = 500;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a, b, t) => a + (b - a) * t;
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };

// the throw, second by second (from the start of it all)
const T = { in: 0.55, raise: 0.55, wind: 1.15, release: 1.32, follow: 1.7, down: 2.6, gone: 5.3, out: 5.9 };

/** the body: the plane brought up, the arm drawn back behind the head, then thrown forward and up, and down again */
function throwPose(t) {
  const up = ease(t / T.raise);
  const wind = ease((t - T.raise) / (T.wind - T.raise));
  const thr = ease((t - T.wind) / (T.release - T.wind + 0.06));
  const after = ease((t - T.follow) / (T.down - T.follow));
  let armRX = mix(-1.25 * up, -2.95, wind), elbowR = mix(-1.5 * up, -1.85, wind);
  armRX = mix(armRX, -2.05, thr); elbowR = mix(elbowR, -0.12, thr);
  armRX = mix(armRX, 0, after); elbowR = mix(elbowR, -0.2, after);
  const lean = mix(mix(0, -0.1, wind), 0.24, thr) * (1 - after), twist = mix(mix(0, 0.3, wind), -0.22, thr) * (1 - after);
  return { ...STAND, armRX, elbowR, armRZ: mix(0.06, 0.22, wind) * (1 - after), armLX: -0.55 * wind * (1 - thr) * (1 - after), armLZ: -0.25 * wind * (1 - after),
    lean, twist, legL: -0.22 * thr * (1 - after), kneeL: 0.04 + 0.22 * thr * (1 - after), legR: 0.12 * thr * (1 - after), headX: -0.28 * thr * (1 - after * 0.6) };
}

/** a folded paper dart: nose along +z */
function planeGeometry() {
  const N = [0, 0, 0.2], L = [-0.12, 0.018, -0.14], R = [0.12, 0.018, -0.14], C = [0, 0, -0.14], K = [0, -0.045, -0.13], F = [0, -0.012, 0.09];
  const tris = [N, C, L, N, R, C, N, K, C, N, F, K];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
  g.computeVertexNormals();
  return g;
}

export function createFeedback({ scene, P, cam, hero, fx, progress, db, tt = (s) => s, name = () => '', canThrow = () => true }) {
  const doc = typeof document !== 'undefined' ? document : null;
  /* ---------------- the plane ---------------- */
  const paper = new THREE.MeshStandardMaterial({ color: 0xfbfaf3, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, flatShading: true });
  const plane = new THREE.Mesh(planeGeometry(), paper); plane.castShadow = true; plane.visible = false;
  // a ruled line or two of writing on the wings
  scene.add(plane);
  let t = -1, released = false, sent = null;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), hand = new THREE.Vector3(), tmp = new THREE.Vector3();
  const camFrom = new THREE.Vector3(), qFrom = new THREE.Quaternion(), want = new THREE.Vector3(), look = new THREE.Vector3(), lookNow = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), qWant = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  let face = 0, turn = 0, trailT = 0;

  function start() {
    t = 0; released = false;
    face = cam.yaw + Math.PI; P.face = face; // you throw it the way you are looking
    turn = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.14);
    plane.visible = false; plane.scale.setScalar(1.25);
  }

  /* ---------------- the writing desk ---------------- */
  let dlg = null, board = null, kind = 'request';
  function build() {
    if (!doc || dlg) return;
    dlg = doc.createElement('form'); dlg.id = 'fbDlg'; dlg.className = 'hud dlg'; dlg.hidden = true; dlg.autocomplete = 'off';
    dlg.innerHTML = `<b class="fb-h"></b><p class="fb-sub"></p><div class="fb-kinds" role="radiogroup"></div>
      <textarea id="fbText" maxlength="${MAX}" rows="5"></textarea><small class="fb-count"></small>
      <div class="dlg-row"><button type="button" class="fb-cancel"></button><button type="submit" class="ok fb-send"></button></div>`;
    doc.body.appendChild(dlg);
    const kinds = dlg.querySelector('.fb-kinds');
    kinds.innerHTML = KINDS.map(([k]) => `<button type="button" role="radio" data-k="${k}"></button>`).join('');
    kinds.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { kind = b.dataset.k; paintKinds(); } });
    const ta = dlg.querySelector('textarea');
    ta.addEventListener('input', () => { dlg.querySelector('.fb-count').textContent = `${ta.value.length} / ${MAX}`; dlg.querySelector('.fb-send').disabled = ta.value.trim().length < 2; });
    dlg.querySelector('.fb-cancel').addEventListener('click', () => { dlg.hidden = true; });
    dlg.addEventListener('submit', (e) => { e.preventDefault(); send(); });
    dlg.addEventListener('keydown', (e) => e.stopPropagation()); // typing isn't walking

    board = doc.createElement('div'); board.id = 'fbBoard'; board.className = 'hud'; board.hidden = true; board.setAttribute('role', 'dialog');
    board.innerHTML = `<div class="fbb-box"><div class="fbb-head"><b></b><button type="button" class="close-x fbb-close">✕</button></div><ul class="fbb-list"></ul></div>`;
    doc.body.appendChild(board);
    board.querySelector('.fbb-close').addEventListener('click', () => { board.hidden = true; });
    board.addEventListener('pointerdown', (e) => { if (e.target === board) board.hidden = true; });
    board.querySelector('.fbb-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-read]'); if (!b) return;
      const li = b.closest('li'), id = +li.dataset.id, read = b.dataset.read !== '1';
      b.dataset.read = read ? '1' : '0'; li.classList.toggle('read', read); b.textContent = tt(read ? 'Read' : 'Mark as read');
      await db.markFeedback(id, read);
    });
  }
  function paintKinds() {
    for (const b of dlg.querySelectorAll('[data-k]')) { const on = b.dataset.k === kind; b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); }
  }
  function openDesk() {
    build();
    dlg.querySelector('.fb-h').textContent = tt('A letter to the people who make the game');
    dlg.querySelector('.fb-sub').textContent = tt('Ask for something, tell us how it was, or report what broke. It flies off as a paper plane.');
    dlg.querySelectorAll('[data-k]').forEach((b) => { b.textContent = tt(KINDS.find(([k]) => k === b.dataset.k)[1]); });
    const ta = dlg.querySelector('textarea');
    ta.placeholder = tt('Write here (up to {n} characters)', { n: MAX });
    dlg.querySelector('.fb-cancel').textContent = tt('Cancel');
    dlg.querySelector('.fb-send').textContent = tt('Throw the paper plane');
    dlg.querySelector('.fb-count').textContent = `${ta.value.length} / ${MAX}`;
    dlg.querySelector('.fb-send').disabled = ta.value.trim().length < 2;
    paintKinds();
    dlg.hidden = false;
    setTimeout(() => ta.focus(), 50);
  }
  async function send() {
    const ta = dlg.querySelector('textarea'), body = ta.value.trim();
    if (body.length < 2) return;
    dlg.hidden = true;
    if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
    const fly = canThrow() && t < 0;
    if (fly) start();
    sent = db.sendFeedback({ kind, body, name: name(), lvl: progress.state.lvl || 1 }).then((ok) => {
      if (ok) { ta.value = ''; if (!fly) progress.toast('Feedback', tt('Your letter is on its way'), tt('Thank you · the team reads every one')); }
      else progress.toast('Feedback', tt('It couldn\'t be sent just now'), tt('What you wrote is kept · try again in a moment'));
      return ok;
    });
  }
  async function openBoard() {
    build();
    board.querySelector('.fbb-head b').textContent = tt('Feedback box');
    const list = board.querySelector('.fbb-list');
    list.innerHTML = `<li class="fbb-empty">${tt('Loading…')}</li>`;
    board.hidden = false;
    const rows = await db.feedbackList();
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const kindName = (k) => tt((KINDS.find(([x]) => x === k) || KINDS[0])[1]);
    list.innerHTML = rows.length ? rows.map((r) => `<li data-id="${r.id}" class="${r.read ? 'read' : ''}">
        <div class="fbb-meta"><span class="fbb-kind k-${esc(r.kind)}">${esc(kindName(r.kind))}</span><span>${esc(r.name || tt('Guest'))}${r.lvl ? ' · Lv.' + r.lvl : ''}</span><time>${esc(new Date(r.created_at).toLocaleString())}</time></div>
        <p>${esc(r.body)}</p><button type="button" data-read="${r.read ? '1' : '0'}">${tt(r.read ? 'Read' : 'Mark as read')}</button></li>`).join('')
      : `<li class="fbb-empty">${tt('No letters yet')}</li>`;
    return rows;
  }

  return {
    openDesk, openBoard,
    /** the throw is on: the controls wait, the camera is this module's */
    get active() { return t >= 0; },
    get pose() { return t >= 0 && t < T.down + 0.2 ? throwPose(t) : null; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      if (!released) {
        // in the hand: held by the right fist, nose forward and a little up
        hero.hand('R', hand);
        if (t > T.raise * 0.5) plane.visible = true;
        plane.position.copy(hand).add(tmp.set(0, 0.04, 0));
        plane.rotation.set(-0.35, face, 0, 'YXZ');
        if (t >= T.release) {
          released = true;
          pos.copy(plane.position);
          vel.set(Math.sin(face), 0, Math.cos(face)).multiplyScalar(7.2).add(tmp.set(0, 3.6, 0));
        }
      } else {
        // aloft: the wind lifts it, it leans into a slow curve, flutters, and climbs away to a speck
        const u = t - T.release;
        vel.applyAxisAngle(UP, turn * dt);
        vel.y += (2.1 - 0.3 * Math.min(1, u / 3)) * dt;
        vel.multiplyScalar(1 + 0.05 * dt);
        pos.addScaledVector(vel, dt);
        plane.position.copy(pos);
        m4.lookAt(tmp.copy(pos).sub(vel), pos, UP);
        plane.quaternion.setFromRotationMatrix(m4);
        plane.rotateZ(-turn * 1.4 + Math.sin(u * 9) * 0.1);
        plane.rotateX(Math.sin(u * 6.5) * 0.06);
        if ((trailT -= dt) <= 0 && u > 0.5) { trailT = 0.22; fx.sparkle(pos.x, pos.y, pos.z, 1, 0xffffff); }
        const fade = ease((t - (T.gone - 0.6)) / 0.6);
        plane.scale.setScalar(1.25 * (1 - fade) + 0.001);
        if (t > T.gone) plane.visible = false;
      }
      if (t > T.out) {
        t = -1; plane.visible = false;
        Promise.resolve(sent).then((ok) => { if (ok) progress.toast('Feedback', tt('Your paper plane is on its way'), tt('Thank you · the team reads every one')); });
      }
    },
    /** the camera: in close over your right shoulder, following the plane up into the sky; blended from (and back
     *  to) wherever the game's own camera is */
    aim(camera) {
      if (t < 0) return;
      const w = ease(t / T.in) * (1 - ease((t - T.gone) / (T.out - T.gone)));
      const fx_ = Math.sin(face), fz = Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face); // forward; right (−x side of the body, the camera's left… mirrored below)
      want.set(P.x - fx_ * 3.3 - rx * 1.25, P.y + 2.05, P.z - fz * 3.3 - rz * 1.25);
      want.y = Math.max(want.y, sample(want.x, want.z).h + 0.8);
      look.set(P.x + fx_ * 4, P.y + 1.45, P.z + fz * 4); // ahead of you, so you stand low in the frame
      if (released) { const k = ease((t - T.release) / 1.1) * 0.72; look.lerp(pos, k); }
      // never straight up at the sky: the eye rises at most so far above level
      tmp.subVectors(look, want); const flat = Math.hypot(tmp.x, tmp.z), maxUp = flat * Math.tan(0.62);
      if (tmp.y > maxUp) look.y = want.y + maxUp;
      lookNow.copy(look);
      camFrom.copy(camera.position); qFrom.copy(camera.quaternion);
      m4.lookAt(want, lookNow, UP); qWant.setFromRotationMatrix(m4);
      camera.position.lerpVectors(camFrom, want, w);
      camera.quaternion.slerpQuaternions(qFrom, qWant, w);
      camera.updateMatrixWorld();
    },
  };
}
