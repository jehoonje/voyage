// The echoes, brought together (고리는 듣고 있었다). One idea runs through all of it: the world has a ring that listens,
// and in the hour of echoes it plays back what it heard (heavens.js). What follows from that:
//
//   echoCall.js   you call down a valley, and see and hear it come back; old ruins answer
//   whales.js     the sea that was here, and those who still swim in it
//   pastSelf.js   the ways you walked, walked again
//   saga.js       the book of those who lived here: a riddle under each altar, and each leads to a treasure (treasures.js)
//
// main.js makes this once, updates it once a frame, and tells it when somebody calls and when an altar opens.
import { sample } from './world.js';
import { sitesWithin } from './landmarks.js';
import { echoHour } from './heavens.js';
import { createEchoCall, echoesAround } from './echoCall.js';
import { createWhales, nightOf, podAt, whaleAt, COUNTRY } from './whales.js';
import { createWalkers } from './pastSelf.js';
import { createSaga, createPageView } from './saga.js';
import { createHum, call } from './echoVoice.js';

/** a voice of one's own: the pitch of a player's call, from their id */
export const pitchOf = (id) => { let h = 7; for (const c of String(id || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 0.84 + (h % 97) / 97 * 0.44; };

/** testing aid (?echo=whale|valley|ruin): somewhere near (x, z) to stand for each, { x, z, face }, or null */
export function placeFor(kind, x, z, secs) {
  const dry = (px, pz) => { const s = sample(px, pz); return s.h > 1.2 && !s.riv; };
  if (kind === 'whale') {
    const ci = Math.floor(x / COUNTRY), cj = Math.floor(z / COUNTRY), n = nightOf(secs), all = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = podAt(ci + i, cj + j, n); if (p) { const w = whaleAt(p, 0, secs + 25); all.push({ w, d: Math.hypot(w.x - x, w.z - z) }); } }
    all.sort((a, b) => a.d - b.d);
    for (const { w } of all) for (const off of [150, -150, 210, -210]) {
      const px = w.x + Math.cos(w.yaw) * off, pz = w.z - Math.sin(w.yaw) * off;
      if (dry(px, pz) && sample(px, pz).h < 40) return { x: px, z: pz, face: Math.atan2(w.x - px, w.z - pz) };
    }
  } else if (kind === 'valley') {
    let best = null;
    for (let r = 0, i = 0; r < 2600; r += 45, i++) {
      const a = i * 2.4, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (!dry(px, pz) || sample(px, pz).h > 30) continue;
      const es = echoesAround(px, sample(px, pz).h + 1.5, pz).filter((e) => e.d > 90 && e.d < 600), k = es.reduce((n, e) => n + e.k, 0);
      if (es.length && (!best || k > best.k)) best = { x: px, z: pz, k, face: es.sort((p, q) => q.k - p.k)[0].a };
      if (best && best.k > 2.4) break;
    }
    return best;
  } else if (kind === 'ruin') {
    const r = sitesWithin('ruin', x, z, 6000).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
    if (r) return { x: r.x + Math.sin(r.face) * 13, z: r.z + Math.cos(r.face) * 13, face: r.face + Math.PI };
  }
  return null;
}

/** tt: words; secs(): the world's seconds; time(): its time of day; busy(): something else has the screen;
 *  myId(): who you are (your voice); treasures: treasures.js (they answer a call too); place(id): the country a treasure lies in */
export function createEchoes({ scene, camera, P, progress, tt = (s) => s, secs, time, busy = () => false, myId = () => '', treasures = null, place = () => '' }) {
  const saga = createSaga({ found: () => progress.ruinsFound(), has: (id) => progress.finds.has(id), place, tt });
  const page = createPageView({ tt });
  const hum = createHum();
  const later = []; // { t (s), f, calm }: things to come; calm: not while something else has the screen
  const soon = (t, f, calm = false) => later.push({ t, f, calm });

  const cry = createEchoCall({ scene, camera, P, others: (x, z) => (treasures ? treasures.hear(x, z) : []) });
  const whales = createWhales({ scene });
  const walkers = createWalkers({ scene, clock: () => secs() * 1000, ruinNear: (x, z) => sitesWithin('ruin', x, z, 26)[0] || null });

  const heard = new Map(); // who called → when (ms): one voice can't fill the valley
  let view = null; // side(a)

  return {
    saga, page, whales, walkers, cry,
    /** you are reading a page */
    get reading() { return page.open; },
    /** you call out; false: the last one is still in the air. roofed: indoors, where it only rings in the room */
    call(roofed = false) {
      if (roofed) { call({ delay: 0.42, gain: 1.1, wet: 0.5, pitch: pitchOf(myId()) }); return true; }
      if (!cry.ready) return false;
      return cry.fire(P.x, P.y + 1.5, P.z, { mine: true, pitch: pitchOf(myId()) });
    },
    /** somebody else has called, from (x, y, z) */
    hear(id, x, y, z) {
      const now = performance.now();
      if (now - (heard.get(id) || -1e9) < 5000 || Math.hypot(x - P.x, z - P.z) > 900) return;
      heard.set(id, now); if (heard.size > 60) heard.delete(heard.keys().next().value);
      cry.fire(x, y + 1.5, z, { mine: false, pitch: pitchOf(id) });
    },
    /** an altar has opened for the first time: the next page (once its light has gone) */
    altar() {
      const n = saga.count, p = saga.list()[n - 1];
      if (p && progress.ruinsFound() <= n) soon(6.5, () => page.show(p), true);
    },
    /** the pages you have, to read again */
    show(i) { const p = saga.list()[i]; if (p) page.show(p); },
    /** every frame, once the camera is set. s: { indoors, under (the sea), afoot } */
    update(dt, now, s) {
      const t = time(), sec = secs(), k = s.indoors || s.under ? 0 : 1, hour = echoHour(t);
      for (let i = later.length - 1; i >= 0; i--) { const l = later[i]; if ((l.t -= dt) <= 0 && !(l.calm && (page.open || busy()))) { later.splice(i, 1); l.f(); } }
      const e = camera.matrixWorld.elements, vx = -e[8], vz = -e[10], va = Math.atan2(vx, vz); // which way the eye looks
      view = (a) => Math.sin(va - a);
      cry.update();
      whales.update(dt, now, P.x, P.z, sec, t, k, view);
      walkers.update(dt, now, P.x, P.z, t, nightOf(sec), s.afoot && k > 0, k);
      hum.level(hour * (k ? 1 : 0.25));

    },
    /** behind the title: the whales go over there too, without a sound (the sign-in music has the screen) */
    drift(dt, now) { const t = time(); whales.update(dt, now, camera.position.x, camera.position.z, secs(), t, 1, undefined, true); },
  };
}
