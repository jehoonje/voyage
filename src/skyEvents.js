// Sky events (정시 집결): twice a day, at set hours, a meteor shower or an aurora over one of the meeting camps
// (hubs.js), forecast hours ahead, so whoever is about gathers in the same place at the same time.
//
//   when     each day at 13:00 and 21:00 (Korean time); the event starts with the first nightfall in the game after
//            that hour (a game day is 16 minutes, hubs' nights ~6), and runs two nights (the day between, a lull)
//   what     meteors or an aurora (by turns, as the date falls), over one of the four meeting camps (likewise)
//   told     a forecast from six hours before (a notice as you come in; on the map, the camp ringed with the time),
//            ten minutes before, and as it starts: a bell rings out and a notice says where
//   seen     meteors streak across the night sky above the camp, seen within ~1.5 km of it (brightest close);
//            the aurora hangs over it, seen from further (sky.js setEventAurora)
//   reward   being at the camp (within 120 m) for 40 s of its nights: XP, once an event
//
// All of it from the server's clock and the camps (which the terrain alone decides): the same for every player, with
// nothing to store or send. The apps before this one simply don't have it.
import * as THREE from 'three';
import { dayFractionAt } from './clock.js';
import { DAY_LENGTH } from './sky.js';
import { HUB_N } from './hubs.js';

export const SLOTS_KST = [13, 21]; // hours of the day (Korean time) the events are set for
export const KINDS = ['meteors', 'aurora'];
export const FORECAST_H = 6; // hours before the set hour the forecast is out
export const NIGHT_FROM = 0.84, NIGHT_TO = 0.16; // the dark part of a game night (clock.js: 0.75 sunset, 0.25 sunrise)
export const REWARD_R = 120, REWARD_S = 40, REWARD_XP = 200;
export const SEE_R = { meteors: 1500, aurora: 2600 }; // m: seen from this far from the camp (fading out over the last part)
const GAME_DAY = DAY_LENGTH * 1000, NIGHT = ((NIGHT_TO + 1 - NIGHT_FROM) % 1) * GAME_DAY;
const KST = 9 * 3600e3, DAY = 86400e3;
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** the first moment at or after ms when the game's night is dark (NIGHT_FROM) */
export function nightfallAfter(ms) {
  const t = dayFractionAt(ms), dt = (((NIGHT_FROM - t) % 1) + 1) % 1;
  return ms + dt * GAME_DAY;
}

/** the event set for KST day (days since the epoch, Korean time) at hour h */
export function eventFor(kstDay, h) {
  const set = kstDay * DAY + h * 3600e3 - KST; // that hour, Korean time, as server ms
  const start = nightfallAfter(set);
  const d = new Date(kstDay * DAY), id = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}-${h}`;
  const kind = KINDS[hashStr(id + 'k') % KINDS.length], camp = hashStr(id + 'c') % HUB_N;
  return {
    id, kind, camp, set, start,
    nights: [[start, start + NIGHT], [start + GAME_DAY, start + GAME_DAY + NIGHT]],
    end: start + GAME_DAY + NIGHT,
    forecastFrom: set - FORECAST_H * 3600e3,
  };
}

/** the event that concerns time now: the one on (or between its nights), else the next one forecast; or null */
export function eventNow(now) {
  const kd = Math.floor((now + KST) / DAY);
  const list = [];
  for (let d = kd - 1; d <= kd + 1; d++) for (const h of SLOTS_KST) list.push(eventFor(d, h));
  list.sort((a, b) => a.start - b.start);
  for (const e of list) if (now >= e.forecastFrom && now < e.end) return e;
  return null;
}

/** where an event stands at time now: 'soon' (forecast, not begun), 'on' (a night of it), 'lull' (the day between) */
export function phaseOf(e, now) {
  if (now < e.start) return 'soon';
  for (const [a, b] of e.nights) if (now >= a && now < b) return 'on';
  return now < e.end ? 'lull' : 'over';
}

/** how strong it is at a place dist (m) from the camp, at time now: 0..1 (it swells in and dies away with the night) */
export function strengthAt(e, now, dist) {
  let k = 0;
  for (const [a, b] of e.nights) k = Math.max(k, sst(a, a + 25e3, now) * (1 - sst(b - 25e3, b, now)));
  const R = SEE_R[e.kind];
  return k * (1 - sst(R * 0.4, R, dist));
}

/** a camp's direction from the middle of the land, as one of eight compass words (English keys) */
export function campDir(c) {
  const a = Math.atan2(c.x, -c.z); // 0 = north (−z), clockwise
  const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; // (i18n keys the game has)
  return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/* ---------- the meteors: bright streaks across the night sky, a head and a fading tail ---------- */
const STREAKS = 14;
function createMeteors(scene) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(-0.5, 0, 0); // (its head at x = 0, its tail running back to −1)
  const group = new THREE.Group();
  group.renderOrder = 5;
  scene.add(group);
  const list = [];
  for (let i = 0; i < STREAKS; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uA;
        void main(){ float along = vUv.x, across = 1. - abs(vUv.y * 2. - 1.);
          float a = pow(along, 2.2) * pow(across, 1.6) * uA;
          vec3 c = mix(vec3(.55, .75, 1.), vec3(1.6, 1.5, 1.25), pow(along, 6.));
          gl_FragColor = vec4(c * a * 2.8, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.renderOrder = 5;
    group.add(m);
    list.push({ m, t: 0, life: 0, wait: Math.random() * 3, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, speed: 0 });
  }
  const R = 260 /* inside the camera's far plane (320 m) */, tmp = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), head = new THREE.Vector3(), basis = new THREE.Matrix4();
  return {
    /** k: 0..1 how strong the shower is here; toward: the camp's direction (unit, flat) the radiant leans to */
    update(dt, camera, k, toward) {
      for (const s of list) {
        if (s.life <= 0) {
          s.m.visible = false;
          if (k < 0.02) continue;
          s.wait -= dt * k;
          if (s.wait > 0) continue;
          // a new one: somewhere up the sky (leaning toward the camp), falling down and across
          const az = Math.atan2(toward.x, toward.z) + (Math.random() - 0.5) * 2.6, el = 0.35 + Math.random() * 0.75;
          s.from.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(R);
          const across = Math.random() * Math.PI * 2;
          s.dir.set(Math.cos(across) * 0.8, -0.55 - Math.random() * 0.4, Math.sin(across) * 0.8).normalize();
          s.len = 22 + Math.random() * 38; s.speed = 130 + Math.random() * 110;
          s.life = s.t = 0.5 + Math.random() * 0.8;
          s.wait = 0.2 + Math.random() * 1.2;
        }
        s.life -= dt;
        const age = 1 - s.life / s.t;
        head.copy(s.from).addScaledVector(s.dir, s.speed * age * s.t).add(camera.position);
        // its long side along its fall, turned to face the eye
        tmp.copy(camera.position).sub(head).normalize();
        side.crossVectors(s.dir, tmp).normalize();
        nrm.crossVectors(side, s.dir).normalize();
        const len = s.len * Math.min(1, age * 4), wid = 1.8;
        basis.makeBasis(tmp.copy(s.dir).multiplyScalar(len), side.multiplyScalar(wid), nrm);
        basis.setPosition(head);
        s.m.matrix.copy(basis); s.m.matrixWorldNeedsUpdate = true;
        s.m.material.uniforms.uA.value = k * Math.sin(Math.min(1, age) * Math.PI) * 1.4;
        s.m.visible = true;
      }
    },
    group,
  };
}

/**
 * The events as you play: told when they're coming and when they start, seen where they are, rewarded once.
 * opts: { scene, env (sky.js: setEventAurora), progress (toast, gain), sfx, camps () => meetingCamps(),
 *         now () => server ms, tt (i18n), seen: Set-like store of event ids already rewarded }
 */
export function createSkyEvents({ scene, env, progress, sfx, camps, now, tt, store, force = null }) {
  const meteors = createMeteors(scene);
  let told = { forecast: '', soon: '', start: '' }, stay = 0, cur = null, phase = '', camp = null;
  const seen = new Set((store && store.load()) || []);
  const toward = new THREE.Vector3(0, 0, 1);
  const when = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const what = (e) => tt(e.kind === 'meteors' ? 'Meteor shower' : 'Aurora');
  const where = (c) => tt('{dir} meeting camp', { dir: tt(campDir(c)) });

  return {
    /** the event on the map: { x, z, kind, phase, label } or null */
    get mapMark() {
      if (!cur || !camp) return null;
      const t = now();
      const label = phase === 'on' ? tt('{what} now!', { what: what(cur) }) : phase === 'lull' ? tt('{what} · again next night', { what: what(cur) }) : tt('{what} · {time}', { what: what(cur), time: when(cur.start) });
      return { x: camp.x, z: camp.z, kind: cur.kind, phase, label, left: Math.max(0, cur.start - t) };
    },
    get event() { return cur; },
    get phase() { return phase; },
    update(dt, P, camera) {
      const t = now(), list = camps();
      // a preview (?sky=meteors|aurora): one on now, at the camp nearest you, all night long (pin the clock to a night: &t=0.9)
      if (force && list) {
        let best = 0; list.forEach((c, i) => { if (Math.hypot(c.x - P.x, c.z - P.z) < Math.hypot(list[best].x - P.x, list[best].z - P.z)) best = i; });
        if (!force.ev) force.ev = { id: 'preview', kind: force.kind, camp: best, set: t, start: t, nights: [[t - 60e3, t + 864e5]], end: t + 864e5, forecastFrom: t };
        force.ev.camp = best; // (it follows you: travel to another camp and it is there)
      }
      const e = force ? force.ev || null : eventNow(t);
      cur = e; camp = e && list && list[e.camp] ? list[e.camp] : null;
      if (!e || !camp) { phase = ''; env.setEventAurora(0); meteors.update(dt, camera, 0, toward); return; }
      phase = phaseOf(e, t);
      // the notices: the forecast once (as you come in, or as it goes out), ten minutes before, and as it starts
      if (told.forecast !== e.id && phase === 'soon') {
        told.forecast = e.id;
        progress.toast('Sky forecast', tt('{what} at {time}', { what: what(e), time: when(e.start) }), tt('{where} · on the map', { where: where(camp) }));
      }
      if (told.soon !== e.id && phase === 'soon' && e.start - t < 10 * 60e3) {
        told.soon = told.forecast = e.id;
        progress.toast('Sky forecast', tt('{what} in {m} minutes', { what: what(e), m: Math.max(1, Math.round((e.start - t) / 60e3)) }), where(camp));
      }
      if (told.start !== e.id && phase === 'on') {
        told.start = told.soon = told.forecast = e.id;
        sfx.play('bell', { jitter: 0 });
        progress.toast('Sky event', tt('{what} has begun', { what: what(e) }), tt('{where} · on the map', { where: where(camp) }));
      }
      const dist = Math.hypot(P.x - camp.x, P.z - camp.z);
      const k = strengthAt(e, t, dist);
      env.setEventAurora(e.kind === 'aurora' ? k : 0);
      toward.set(camp.x - P.x, 0, camp.z - P.z); if (toward.lengthSq() < 1) toward.set(0, 0, 1); toward.normalize();
      meteors.update(dt, camera, e.kind === 'meteors' ? k : 0, toward);
      // being there: once an event
      if (phase === 'on' && dist < REWARD_R && !seen.has(e.id)) {
        stay += dt;
        if (stay >= REWARD_S) {
          seen.add(e.id); stay = 0;
          if (store) store.save([...seen].slice(-12));
          progress.gain(REWARD_XP);
          progress.toast('Sky event', tt(e.kind === 'meteors' ? 'You watched the meteor shower' : 'You watched the aurora'), `+${REWARD_XP} XP`);
        }
      } else if (dist >= REWARD_R) stay = 0;
    },
  };
}
