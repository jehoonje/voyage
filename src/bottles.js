// Message bottles. By the sea you write a note and set it afloat in a bottle: it goes from your hand into the water
// and drifts off, out of sight (yours can't be picked up again on its way), and some time later it washes up on a
// shore somewhere round about (a few hundred metres off, chosen where it is put in the database) — and waits there,
// for everyone, until someone finds it: walk up to it, or tap it. Inside is the note, with a lucky letter
// (fortunes.js) folded in, and it is kept in the bag's Notes. Only signed-in explorers' bottles travel to other
// people; a guest's still drifts away. Bottles you set afloat yourself never wash up for you.
import * as THREE from 'three';
import { sample, biome, WATER_LEVEL } from './world.js';
import { isClean } from './clean.js';
import { boggy } from './swamp.js';
import { lang } from './i18n.js';

const REACH = 2.6;          // how close you stand to pick one up
const SEA_REACH = 7;        // how close the open sea must be to set one afloat
const COOLDOWN = 90e3;      // between two of your bottles (ms)
const LOAD_EVERY = 25e3;    // ask for the ones nearby again after this long (or after a walk)
const KEY = 'echo-bottle-at';
const SHORES = [[280, 900], [90, 300], [20, 100], [0, 40]]; // how far off a bottle washes up (m), the first that has a shore

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
/** an underarm toss: the arm back, then swung out low and forward, the body leaning into it */
function tossPose(t) {
  const back = ease(t / 0.35), swing = ease((t - 0.35) / 0.25), down = ease((t - 0.95) / 0.45);
  const arm = (0.55 * back - 1.95 * swing) * (1 - down);
  return { ...STAND, armRX: arm, armRZ: 0.12, elbowR: -0.35 + 0.2 * swing, lean: (-0.06 * back + 0.22 * swing) * (1 - down), twist: (0.18 * back - 0.22 * swing) * (1 - down),
    legL: -0.18 * swing * (1 - down), kneeL: 0.04 + 0.2 * swing * (1 - down), headX: 0.12 * swing * (1 - down) };
}

export function createBottles({ scene, camera, P, progress, fx, models, db, hero, read, tt = (s) => s, name = () => '', isGuest = () => true, onChange = () => {}, skip = () => false, consent = null }) {
  const group = new THREE.Group(); scene.add(group); group.name ||= 'bottles'; // (?perf names it)
  const waiting = new Map(); // id → { id, x, z, from, g, seed }
  const drifting = [];       // your own on their way: { g, x, z, y, vx, vz, t, from: [x,y,z], to: [x,z] }
  let tossT = -1, loadedAt = null, loadedT = 0, loading = false, glintT = 0;
  const tmp = new THREE.Vector3(), proj = new THREE.Vector3();
  const NOTE_MAX = 160;

  /* a washed-up bottle can be tapped: a small note-shaped tag floats over each one in sight */
  const doc = typeof document !== 'undefined' ? document : null;
  const tags = doc ? doc.createElement('div') : null;
  if (tags) { tags.id = 'bottleTags'; tags.className = 'hud'; doc.body.appendChild(tags);
    tags.addEventListener('click', (e) => {
      const t = e.target.closest('[data-bottle]'); if (!t) return;
      e.stopPropagation();
      const b = waiting.get(t.dataset.bottle); if (!b) return;
      if (Math.hypot(b.x - P.x, b.z - P.z) > 5) { progress.toast('Message bottle', tt('A bottle washed up over there'), tt('Walk up to it to open it')); return; }
      api.open(b);
    });
  }
  function tagOf(b) {
    if (!tags) return null;
    if (!b.tag) {
      b.tag = doc.createElement('button'); b.tag.type = 'button'; b.tag.className = 'bt-tag'; b.tag.dataset.bottle = b.id;
      b.tag.setAttribute('aria-label', tt('Open the bottle'));
      b.tag.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v11H4z" fill="#f3e6c6"/><path d="M4 7l8 6 8-6" fill="none" stroke="#8a6a3e" stroke-width="1.6"/></svg>';
      tags.appendChild(b.tag);
    }
    return b.tag;
  }
  const dropTag = (b) => { if (b.tag) { b.tag.remove(); b.tag = null; } };

  /* the note you write before it goes in the bottle */
  let desk = null, onWrite = null;
  function buildDesk() {
    if (!doc || desk) return;
    desk = doc.createElement('form'); desk.id = 'noteDlg'; desk.className = 'hud dlg'; desk.hidden = true; desk.autocomplete = 'off';
    desk.innerHTML = `<b class="fb-h"></b><p class="fb-sub"></p><textarea id="noteText" maxlength="${NOTE_MAX}" rows="4"></textarea><small class="fb-count"></small>
      <div class="dlg-row"><button type="button" class="fb-cancel"></button><button type="submit" class="ok fb-send"></button></div>`;
    doc.body.appendChild(desk);
    const ta = desk.querySelector('textarea');
    const count = () => { desk.querySelector('.fb-count').textContent = `${ta.value.length} / ${NOTE_MAX}`; desk.querySelector('.fb-send').disabled = ta.value.trim().length < 1; };
    ta.addEventListener('input', count);
    desk.querySelector('.fb-cancel').addEventListener('click', () => { desk.hidden = true; onWrite = null; });
    desk.addEventListener('submit', (e) => { e.preventDefault(); const text = ta.value.trim(); if (!text) return; if (!isClean(text)) { desk.querySelector('.fb-count').textContent = tt('That word can’t go in a note · others read it'); return; } desk.hidden = true; if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur(); const f = onWrite; onWrite = null; if (f && f(text)) ta.value = ''; });
    desk.addEventListener('keydown', (e) => e.stopPropagation()); // typing isn't walking
    desk._count = count;
  }

  /** a bottle: the model when it has loaded, else a plain green glass one; lying on its side, cork to +x */
  function bottleMesh() {
    const g = new THREE.Group();
    const m = models && models.make ? models.make('bottle', { fit: 'y', size: 0.34 }) : null;
    if (m) { m.rotation.z = -Math.PI / 2; m.position.y = 0.06; g.add(m); }
    else {
      const glass = new THREE.MeshLambertMaterial({ color: 0x6f9c86, transparent: true, opacity: 0.85 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.24, 10), glass); body.rotation.z = Math.PI / 2; body.position.y = 0.065; g.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.1, 10), glass); neck.rotation.z = -Math.PI / 2; neck.position.set(0.16, 0.065, 0); g.add(neck);
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0xa97d4e })); cork.rotation.z = Math.PI / 2; cork.position.set(0.23, 0.065, 0); g.add(cork);
      const note = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 8), new THREE.MeshLambertMaterial({ color: 0xe6dcc4 })); note.rotation.z = Math.PI / 2; note.position.set(-0.01, 0.065, 0); g.add(note);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  const isSea = (x, z) => { const s = sample(x, z); return s.h < -0.3 && !s.riv && !boggy(s); };
  /** the way to the open sea from where you stand (an angle), or null when it isn't close */
  function seaWay() {
    const here = sample(P.x, P.z);
    if (here.h < -0.9) return null; // out of your depth
    if (boggy(here)) return null; // (not from a swamp: its pools go nowhere)
    let best = null, bestD = Infinity;
    for (let k = 0; k < 12; k++) {
      const a = P.face + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6); // straight ahead first, then round
      for (let d = 2; d <= SEA_REACH; d += 1.25) {
        if (isSea(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d)) { if (d < bestD) { bestD = d; best = a; } break; }
      }
      if (best !== null && k === 0) break;
    }
    return best;
  }
  /** a shore some way off where a bottle can wash up: dry sand (or grass) with the sea right beside it. It looks along
   *  lines going out from (x0, z0) for a place where land meets sea, one ring after another; the last ring is the beach
   *  underfoot, so whoever can set a bottle afloat has a shore for it to reach */
  function shoreNear(x0, z0, rings = SHORES) {
    const dry = (s) => s.h > 0.05 && s.h < 1.1 && !s.riv && !boggy(s) && s.lava < -2;
    for (const [r0, r1] of rings) {
      const step = Math.min(14, (r1 - r0) / 12), a0 = Math.random() * Math.PI * 2;
      for (let k = 0; k < 24; k++) {
        const a = a0 + k * 2.399963, sx = Math.sin(a), sz = Math.cos(a); // (each line well away from the last ones)
        const from = r0 + Math.random() * (r1 - r0) * (k < 12 ? 0.6 : 0.1);
        for (let r = from, was = null; r <= r1; r += step) {
          const up = sample(x0 + sx * r, z0 + sz * r).h > 0.15;
          if (was !== null && up !== was) { // the water's edge lies between this step and the last
            let lo = r - step, hi = r;
            for (let j = 0; j < 7; j++) { const m = (lo + hi) / 2; if ((sample(x0 + sx * m, z0 + sz * m).h > 0.15) === was) lo = m; else hi = m; }
            const e = was ? lo : hi, x = x0 + sx * e, z = z0 + sz * e; // (its dry side)
            if (dry(sample(x, z))) for (const off of [4, 8]) for (let j = 0; j < 8; j++) {
              const b = (j / 8) * Math.PI * 2;
              if (isSea(x + Math.sin(b) * off, z + Math.cos(b) * off)) return { x, z };
            }
          }
          was = up;
        }
      }
    }
    return null;
  }

  function place(b) {
    const s = sample(b.x, b.z);
    b.g.position.set(b.x, Math.max(s.h, WATER_LEVEL) + 0.01, b.z);
  }
  function forget(b) { group.remove(b.g); dropTag(b); waiting.delete(b.id); }
  /* the sea's replies to your bottles: when one is ready it washes up on the shore nearest you (when you're by the sea) */
  let replyAt = performance.now() + 20e3, replyBusy = false;
  async function seaReplies() {
    if (replyBusy || isGuest() || !db || !db.seaReplies || performance.now() < replyAt) return;
    replyAt = performance.now() + 60e3; replyBusy = true;
    try {
      if ([...waiting.values()].some((b) => b.sea)) return;
      const shore = seaWay() !== null ? shoreNear(P.x, P.z, [[4, 22]]) : null;
      if (!shore) return;
      const [r] = await db.seaReplies();
      if (!r) return;
      const g = bottleMesh(); g.rotation.y = Math.random() * Math.PI * 2;
      g.traverse((o) => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(0x7fc8ff), 0.45); } }); // (sea-blue glass)
      const b = { id: 'sea:' + r.id, sea: r.id, x: shore.x, z: shore.z, g, seed: Math.random() * 10 };
      place(b); group.add(g); waiting.set(b.id, b); onChange();
      progress.toast('Message bottle', tt('A blue bottle has washed up nearby'), tt('The sea wrote back'));
    } finally { replyBusy = false; }
  }
  async function load(force = false) {
    if (loading || !db) return;
    const now = performance.now();
    if (!force && loadedAt && Math.hypot(loadedAt[0] - P.x, loadedAt[1] - P.z) < 200 && now - loadedT < LOAD_EVERY) return;
    loading = true; loadedAt = [P.x, P.z]; loadedT = now;
    try {
      const rows = (await db.bottlesNear(P.x, P.z)).filter((r) => !skip(r)); // (not from someone you blocked)
      const keep = new Set(rows.map((r) => r.id));
      for (const [id, b] of waiting) if (!keep.has(id) && !String(id).startsWith('dbg') && !b.sea) forget(b);
      for (const r of rows) {
        if (waiting.has(r.id)) continue;
        const g = bottleMesh(); g.rotation.y = Math.random() * Math.PI * 2;
        const b = { ...r, g, seed: Math.random() * 10 };
        place(b); group.add(g); waiting.set(r.id, b);
      }
      onChange();
    } finally { loading = false; }
  }

  const lastAt = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };

  const api = {
    /** the toss in progress: a pose for the body (null when not) */
    get pose() { return tossT >= 0 ? tossPose(tossT) : null; },
    get busy() { return tossT >= 0; },
    /** a bottle washed up within reach, or null */
    near(x = P.x, z = P.z) {
      let best = null, bd = REACH;
      for (const b of waiting.values()) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
      return best;
    },
    /** standing by the open sea with a hand free */
    canFloat() { return tossT < 0 && seaWay() !== null; },
    /** the way to the sea from here (an angle), or null */
    seaAngle() { return seaWay(); },
    /** seconds until you can set the next one afloat (0: now) */
    get waitLeft() { return Math.max(0, Math.ceil((COOLDOWN - (Date.now() - lastAt())) / 1000)); },
    /** write the note first; then it goes in the bottle and the bottle goes in the sea. The very first time, whether
     *  Gemini may read it comes before that (aiConsent.js); either answer leads to the desk */
    write() {
      if (!doc) return false;
      if (consent && !isGuest() && consent.answer === null) { consent.ask().then(() => api.write()); return true; }
      buildDesk();
      desk.querySelector('.fb-h').textContent = tt('A note for the bottle');
      desk.querySelector('.fb-sub').textContent = tt('Whoever finds it on some far shore will read it. Be kind.');
      desk.querySelector('textarea').placeholder = tt('Write your note (up to {n} characters)', { n: NOTE_MAX });
      desk.querySelector('.fb-cancel').textContent = tt('Cancel');
      desk.querySelector('.fb-send').textContent = tt('Set it afloat');
      desk._count();
      onWrite = (text) => api.float(text);
      desk.hidden = false;
      setTimeout(() => desk.querySelector('textarea').focus(), 50);
      return true;
    },
    get writing() { return (!!desk && !desk.hidden) || (!!consent && consent.open); },
    get list() { return [...waiting.values()]; },
    /** throw one in: the arm swings, it arcs into the water and drifts off; it washes up somewhere else later */
    float(message = '') {
      const a = seaWay();
      if (a === null || tossT >= 0) return false;
      const guest = isGuest(), since = Date.now() - lastAt();
      if (since < COOLDOWN) { progress.toast('Message bottle', tt('Your last bottle has only just gone'), tt('Wait {s} s for the next one', { s: Math.ceil((COOLDOWN - since) / 1000) })); return false; }
      // its shore (a guest's stays a memory, and needs none). None anywhere: it can't go, so it isn't thrown
      const shore = guest ? null : shoreNear(P.x, P.z);
      if (!guest && !shore) { progress.toast('Message bottle', tt('The sea didn\'t take this one'), tt('Try from another beach')); return false; }
      try { localStorage.setItem(KEY, String(Date.now())); } catch { /* not kept */ }
      P.face = a; tossT = 0;
      // where it goes in: a few metres out into the sea
      let d = 3; while (d < SEA_REACH + 3 && !isSea(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d)) d += 0.5;
      const to = [P.x + Math.sin(a) * (d + 1), P.z + Math.cos(a) * (d + 1)];
      const g = bottleMesh(); g.visible = false; group.add(g);
      drifting.push({ g, t: -0.58, a, to, vx: Math.sin(a) * 0.95, vz: Math.cos(a) * 0.95, x: to[0], z: to[1], from: null, spin: (Math.random() - 0.5) * 0.6 });
      // off it goes into the shared sea; said to be gone only once it is
      const seen = new Promise((r) => setTimeout(r, 1300)); // (in the water by then)
      if (guest) { seen.then(() => progress.toast('Message bottle', tt('Off it goes on the waves'), tt('Sign in, and your bottles reach other explorers'))); return true; }
      const note = String(message).slice(0, NOTE_MAX);
      const gone = Promise.resolve(db.floatBottle({ x: shore.x, z: shore.z, name: name(), message: note, lang, ai: !!consent && consent.ok })).catch(() => null);
      Promise.all([gone, seen]).then(([r]) => {
        if (r && r.ok) {
          replyAt = performance.now() + 9 * 60e3; // (the sea writes back: look for it in a while)
          progress.toast('Message bottle', tt('Off it goes on the waves'), tt('One day it washes up on a shore, and someone opens it'));
          return;
        }
        const ta = desk && desk.querySelector('textarea'); if (ta && !ta.value) { ta.value = note; desk._count(); } // (their words are there for the next try)
        if (r && r.why === 'words') progress.toast('Message bottle', tt('The sea gave this one back'), tt('Notes travel to strangers: keep it kind, and leave out names and contacts'));
        else progress.toast('Message bottle', tt('The sea didn\'t take this one'), tt('Try again in a while'));
      });
      return true;
    },
    /** open the one in reach: yours to read if no one else got to it first */
    async open(b = api.near()) {
      if (!b) return false;
      forget(b); onChange();
      // the sea's own reply to one of yours
      if (b.sea) {
        const words = await db.readSeaReply(b.sea);
        fx.sparkle(b.x, b.g.position.y + 0.3, b.z, 12, 0x9fd8ff);
        if (words) { progress.gain(8); read({ from: tt('The sea'), note: words, sea: true }); }
        return !!words;
      }
      const got = String(b.id).startsWith('dbg') ? { ok: true, from: b.from, message: b.message } : await db.claimBottle(b.id);
      if (got && !got.ok) { progress.toast('Message bottle', tt('Someone opened this one just before you'), tt('Only the cork is left')); return false; }
      progress.gain(8);
      fx.sparkle(b.x, b.g.position.y + 0.3, b.z, 7, 0xbfe8d2);
      // in your language where the sea put it into it (the words as written kept underneath)
      const orig = (got && got.message) || b.message || '', mine = got && (lang === 'ko' ? got.ko : got.en);
      const note = mine && mine !== orig ? mine : orig;
      read({ from: (got && got.from) || b.from || '', note, orig: note !== orig ? orig : '', id: b.id, owner: b.owner || null });
      return true;
    },
    update(dt, now) {
      load(); seaReplies();
      if (tossT >= 0) { tossT += dt; if (tossT > 1.45) tossT = -1; }
      // your own, flying from the hand into the water, then drifting out, rocking, until it is gone from sight
      for (let i = drifting.length - 1; i >= 0; i--) {
        const f = drifting[i];
        f.t += dt;
        if (f.t < 0) continue; // the arm is still swinging
        if (!f.from) { hero.hand('R', tmp); f.from = [tmp.x, tmp.y, tmp.z]; f.g.visible = true; }
        const fly = 0.62;
        if (f.t < fly) { // the arc from the hand into the water
          const k = f.t / fly;
          f.g.position.set(f.from[0] + (f.to[0] - f.from[0]) * k, f.from[1] + (WATER_LEVEL - f.from[1]) * k + Math.sin(k * Math.PI) * 1.4, f.from[2] + (f.to[1] - f.from[2]) * k);
          f.g.rotation.set(k * 5, f.a, k * 3);
          continue;
        }
        if (!f.splashed) { f.splashed = true; fx.splash(f.to[0], WATER_LEVEL + 0.1, f.to[1], 8); }
        const u = f.t - fly;
        f.x += f.vx * dt * (1 + u * 0.06); f.z += f.vz * dt * (1 + u * 0.06);
        f.g.position.set(f.x, WATER_LEVEL - 0.03 + Math.sin(now / 420 + f.spin * 9) * 0.035, f.z);
        f.g.rotation.set(Math.sin(now / 600) * 0.25, f.a + f.spin * u, Math.sin(now / 520 + 1) * 0.2);
        const gone = u > 16 || Math.hypot(f.x - P.x, f.z - P.z) > 34;
        if (u > 13) f.g.scale.setScalar(Math.max(0.01, 1 - (u - 13) / 3)); // sinking into the swell, out of sight
        if (gone) { group.remove(f.g); drifting.splice(i, 1); }
      }
      // the ones waiting on the shore: rocked by the last of the waves, and a glint now and then to catch the eye
      glintT -= dt;
      for (const b of waiting.values()) {
        const wet = sample(b.x, b.z).h < 0.35, d = Math.hypot(b.x - P.x, b.z - P.z);
        b.g.rotation.x = wet ? Math.sin(now / 700 + b.seed) * 0.12 : 0;
        if (glintT <= 0 && d < 45) fx.sparkle(b.x, b.g.position.y + 0.18, b.z, 2, 0xe6fff4);
        // its tag, over it on the screen while it is in sight
        const tag = d < 40 && camera ? tagOf(b) : b.tag;
        if (!tag) continue;
        proj.set(b.x, b.g.position.y + 0.55, b.z).project(camera);
        const show = d < 40 && proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1;
        tag.hidden = !show;
        if (show) tag.style.transform = `translate(${((proj.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - proj.y) / 2 * innerHeight).toFixed(1)}px)`;
      }
      if (glintT <= 0) glintT = 2.2;
    },
    /** testing aid: wash one up right here */
    debugDrop(x, z, from = 'Mina', message = '') { const g = bottleMesh(); const b = { id: 'dbg' + Math.random(), x, z, from, message, g, seed: 1 }; place(b); group.add(g); waiting.set(b.id, b); return b; },
    reload() { return load(true); },
  };
  return api;
}
