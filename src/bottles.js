// Message bottles. By the sea you can set one afloat: it goes from your hand into the water and drifts off, out
// of sight, and some time later it washes up on a shore somewhere round about (a few hundred metres off, chosen
// where it is put in the database) — and waits there, for everyone, until someone finds it and opens it. Inside is a
// lucky letter (fortunes.js) with the name of whoever set it afloat. Only signed-in explorers' bottles travel to
// other people; a guest's still drifts away. Bottles you set afloat yourself never wash up for you.
import * as THREE from 'three';
import { sample, biome, WATER_LEVEL } from './world.js';

const REACH = 2.6;          // how close you stand to pick one up
const SEA_REACH = 7;        // how close the open sea must be to set one afloat
const COOLDOWN = 90e3;      // between two of your bottles (ms)
const LOAD_EVERY = 25e3;    // ask for the ones nearby again after this long (or after a walk)
const KEY = 'echo-bottle-at';

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
/** an underarm toss: the arm back, then swung out low and forward, the body leaning into it */
function tossPose(t) {
  const back = ease(t / 0.35), swing = ease((t - 0.35) / 0.25), down = ease((t - 0.95) / 0.45);
  const arm = (0.55 * back - 1.95 * swing) * (1 - down);
  return { ...STAND, armRX: arm, armRZ: 0.12, elbowR: -0.35 + 0.2 * swing, lean: (-0.06 * back + 0.22 * swing) * (1 - down), twist: (0.18 * back - 0.22 * swing) * (1 - down),
    legL: -0.18 * swing * (1 - down), kneeL: 0.04 + 0.2 * swing * (1 - down), headX: 0.12 * swing * (1 - down) };
}

export function createBottles({ scene, P, progress, fx, models, db, hero, letter, tt = (s) => s, name = () => '', isGuest = () => true, onChange = () => {} }) {
  const group = new THREE.Group(); scene.add(group);
  const waiting = new Map(); // id → { id, x, z, from, g, seed }
  const drifting = [];       // your own on their way: { g, x, z, y, vx, vz, t, from: [x,y,z], to: [x,z] }
  let tossT = -1, loadedAt = null, loadedT = 0, loading = false, glintT = 0;
  const tmp = new THREE.Vector3();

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

  const isSea = (x, z) => { const s = sample(x, z); return s.h < -0.3 && !s.riv; };
  /** the way to the open sea from where you stand (an angle), or null when it isn't close */
  function seaWay() {
    if (sample(P.x, P.z).h < -0.9) return null; // out of your depth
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
  /** a shore some way off where a bottle can wash up: dry sand (or grass) with the sea right beside it */
  function shoreNear(x0, z0) {
    for (const [r0, r1] of [[280, 900], [90, 300]]) {
      for (let k = 0; k < 90; k++) {
        const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0);
        const x = x0 + Math.sin(a) * r, z = z0 + Math.cos(a) * r, s = sample(x, z);
        if (s.h < 0.05 || s.h > 1.1 || s.riv) continue;
        for (let j = 0; j < 8; j++) {
          const b = (j / 8) * Math.PI * 2;
          if (isSea(x + Math.sin(b) * 4, z + Math.cos(b) * 4)) return { x: x + Math.sin(b) * 0.8, z: z + Math.cos(b) * 0.8 };
        }
      }
    }
    return null;
  }

  function place(b) {
    const s = sample(b.x, b.z);
    b.g.position.set(b.x, Math.max(s.h, WATER_LEVEL) + 0.01, b.z);
  }
  async function load(force = false) {
    if (loading || !db) return;
    const now = performance.now();
    if (!force && loadedAt && Math.hypot(loadedAt[0] - P.x, loadedAt[1] - P.z) < 200 && now - loadedT < LOAD_EVERY) return;
    loading = true; loadedAt = [P.x, P.z]; loadedT = now;
    try {
      const rows = await db.bottlesNear(P.x, P.z);
      const keep = new Set(rows.map((r) => r.id));
      for (const [id, b] of waiting) if (!keep.has(id)) { group.remove(b.g); waiting.delete(id); }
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

  return {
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
    get list() { return [...waiting.values()]; },
    /** throw one in: the arm swings, it arcs into the water and drifts off; it washes up somewhere else later */
    float() {
      const a = seaWay();
      if (a === null || tossT >= 0) return false;
      const since = Date.now() - lastAt();
      if (since < COOLDOWN) { progress.toast('Message bottle', tt('Your last bottle has only just gone'), tt('Wait {s} s for the next one', { s: Math.ceil((COOLDOWN - since) / 1000) })); return false; }
      try { localStorage.setItem(KEY, String(Date.now())); } catch { /* not kept */ }
      P.face = a; tossT = 0;
      // where it goes in: a few metres out into the sea
      let d = 3; while (d < SEA_REACH + 3 && !isSea(P.x + Math.sin(a) * d, P.z + Math.cos(a) * d)) d += 0.5;
      const to = [P.x + Math.sin(a) * (d + 1), P.z + Math.cos(a) * (d + 1)];
      const g = bottleMesh(); g.visible = false; group.add(g);
      drifting.push({ g, t: -0.58, a, to, vx: Math.sin(a) * 0.95, vz: Math.cos(a) * 0.95, x: to[0], z: to[1], from: null, spin: (Math.random() - 0.5) * 0.6 });
      // its shore, and off it goes into the shared sea (a guest's stays a memory)
      const shore = shoreNear(P.x, P.z);
      if (!isGuest() && shore) db.floatBottle({ x: shore.x, z: shore.z, name: name() }).then((ok) => { if (!ok) progress.toast('Message bottle', tt('The sea didn\'t take this one'), tt('Try again in a while')); });
      setTimeout(() => progress.toast('Message bottle', tt('Off it goes on the waves'), isGuest() ? tt('Sign in, and your bottles reach other explorers') : tt('One day it washes up on a shore, and someone opens it')), 1300);
      return true;
    },
    /** open the one in reach: yours to read if no one else got to it first */
    async open(b = this.near()) {
      if (!b) return false;
      group.remove(b.g); waiting.delete(b.id); onChange();
      const got = await db.claimBottle(b.id);
      if (got && !got.ok) { progress.toast('Message bottle', tt('Someone opened this one just before you'), tt('Only the cork is left')); return false; }
      progress.gain(8);
      fx.sparkle(b.x, b.g.position.y + 0.3, b.z, 7, 0xbfe8d2);
      letter.show({ from: (got && got.from) || b.from || '' });
      return true;
    },
    update(dt, now) {
      load();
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
        const wet = sample(b.x, b.z).h < 0.35;
        b.g.rotation.x = wet ? Math.sin(now / 700 + b.seed) * 0.12 : 0;
        if (glintT <= 0 && Math.hypot(b.x - P.x, b.z - P.z) < 45) fx.sparkle(b.x, b.g.position.y + 0.18, b.z, 2, 0xe6fff4);
      }
      if (glintT <= 0) glintT = 2.2;
    },
    /** testing aid: wash one up right here */
    debugDrop(x, z, from = 'Mina') { const g = bottleMesh(); const b = { id: 'dbg' + Math.random(), x, z, from, g, seed: 1 }; place(b); group.add(g); waiting.set(b.id, b); return b; },
    reload() { return load(true); },
  };
}
