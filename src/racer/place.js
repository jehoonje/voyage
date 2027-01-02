// A place of its own to race in (맵의 장면): a scene with nothing in it but what is to be seen from the course, under the home world's own sky
// (sky.js, cloudSea.js), with the hour standing still. To whoever draws a race (raceView.js) it is what the other world is: { scene, view,
// update, prepare }. The air and the weather are told to every material through the same few numbers (airlight.js, atmos.js), whichever world is drawn: so they
// are kept as they were found when one comes here, and put back when one goes.
import * as THREE from 'three';
import { createEnvironment } from '../sky.js';
import { createCloudSea } from '../cloudSea.js';
import { AIR } from '../airlight.js';
import { ATMOS } from '../atmos.js';
import { windTime } from '../wind.js';

const mix = (a, b, t) => a + (b - a) * t, BIO = { desert: 0, jungle: 0, snow: 0, sea: 0, forest: 0, cold: 0, fire: 0, floor: 0, salt: 1 }; // (salt: no mist of its own at dawn: sky.js)
const KEPT = ['uAirSun', 'uAirUp', 'uAirHalo', 'uAirBand', 'uAirFar', 'uCloudA', 'uCloudB', 'uLeaL', 'uLeaF', 'uLeaE'], WET = ['wet', 'snow', 'rain', 'day'];

/** time: the hour (0..1, sky.js); cover: how much cloud; bio, wx: what land and weather the sky is to think it is over (sky.js); sky(x, z, o): how the place is where the eye is: o { meadow, near, far, clear, end } (m: where the haze begins, where it closes, how far
 *  clear air lets one see, where the land ends) */
export function createPlace({ renderer, time, cover = 0.4, sky, view = 2600, bio = null, wx: more = null }) {
  let kept = null; const enter = () => { kept ||= { air: Object.fromEntries(KEPT.map((k) => [k, { ...AIR[k].value }])), wet: Object.fromEntries(WET.map((k) => [k, ATMOS[k].value])) }; }; enter(); // (a sky, as soon as it is made, tells the air of it: whoever makes a place calls leave() when it stands)
  const scene = new THREE.Scene(), env = createEnvironment(scene, time), clouds = createCloudSea(renderer, env), wx = { cover, rain: 0, snow: 0, dust: 0, fog: 0, storm: 0, flash: 0, rainbow: 0, wet: 0, snowCover: 0, aurora: 0, ...more }, is_ = { ...BIO, ...bio }, o = { meadow: 0, near: 160, far: 2000, clear: 1400, end: 1750 }, is = {}, work = [], UP = new THREE.Vector3(), A = new THREE.Vector3();
  const U = { uT: windTime, uSunDir: env.skyUniforms.uDir, uSky: { value: env.light.hemiSky }, uGnd: { value: env.light.hemiGround }, uSun: { value: env.light.sunLin }, uMe: { value: new THREE.Vector4(1e6, 1e6, 0, 0) }, uFast: { value: 0 } };
  let done = 0, whole = 1, fresh = true; env.setVista(1);
  /** the air as the eye of camera c sees it */
  function air(c) { A.copy(env.skyUniforms.uDir.value).transformDirection(c.matrixWorldInverse); UP.set(0, 1, 0).transformDirection(c.matrixWorldInverse); Object.assign(AIR.uAirSun.value, { x: A.x, y: A.y, z: A.z }); Object.assign(AIR.uAirUp.value, { x: UP.x, y: UP.y, z: UP.z, w: c.position.y }); }
  const P = {
    scene, env, view, U, air, light: env.light, sunColor: env.waterUniforms.uSunCol.value, sky: { uniforms: env.skyUniforms }, /** testing aid */ wx, o, bio: is_,
    /** the air as it was before one came here */
    leave() { if (!kept) return; fresh = true; for (const k of KEPT) Object.assign(AIR[k].value, kept.air[k]); for (const k of WET) ATMOS[k].value = kept.wet[k]; kept = null; },
    /** what has to be made, one thing after another: steps() → an iterator; how much of the whole it is */
    add(steps, share = 1) { work.push({ steps, share, it: null }); whole += share; },
    /** ms of it; true once all is there */
    prepare(x, z, ms = 20) { void x; void z; const t0 = performance.now(); while (work.length && performance.now() - t0 < ms) { const w = work[0]; w.it ||= w.steps(); if (w.it.next().done) { done += w.share; work.shift(); } } return !work.length; },
    /** 0..1 */ get ready() { return work.length ? done / whole : 1; },
    update(dt, now, x, y, z, camera) {
      enter(); sky(camera.position.x, camera.position.z, is); const k = fresh ? 1 : 1 - Math.exp(-dt * 1.1); for (const q in is) o[q] = mix(o[q], is[q], k); fresh = false; windTime.value = now / 1000;
      env.follow(time); env.setMeadow(o.meadow); env.update(0, now, x, z, y, camera, is_, wx); for (let n = Math.abs(is.meadow - o.meadow) > 0.01 ? 4 : 1; n > 0; n--) clouds.tick(now, wx); // (they are worked out a sixteenth at a time: while the light changes, quicker, or the pieces would show)
      scene.fog.near = o.near; scene.fog.far = o.far; Object.assign(AIR.uAirFar.value, { x: o.clear, w: o.end }); AIR.uCloudA.value.w = 0; AIR.uLeaL.value.w = 0; AIR.uLeaF.value.w = 0; AIR.uLeaE.value.x = 0; AIR.uAirBand.value.w = o.mist ?? 7; if (P.tick) P.tick(dt, now, camera);
    },
    draw(now, camera, post) { if (P.before) P.before(camera); post.setSun(env.skyUniforms.uDir.value, env.waterUniforms.uSunCol.value, env.light.dusk, env.light.day, o.end, 0); post.render(scene, camera, now / 1000, env.light.dusk, env.light.night, env.aurora, env.skyUniforms); },
    /** the hour one sees it at (testing aid) */ set time(t) { time = t; fresh = true; },
    dispose() { P.leave(); clouds.texture.dispose(); scene.traverse((q) => { if (q.isLight && q.dispose) q.dispose(); if (q.isMesh || q.isPoints) { q.geometry.dispose(); for (const m of [q.material].flat()) if (!m.userData.shared) m.dispose(); } }); scene.clear(); },
  };
  return P;
}
