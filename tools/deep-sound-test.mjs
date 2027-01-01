// What one hears under the sea (src/deepSound.js) and how the sounds are led there (src/sfx.js sea, src/radio.js sea).
//   node tools/deep-sound-test.mjs
import { readFileSync, existsSync } from 'fs';
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// a sound engine that only remembers what was wired to what
const param = (v) => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; }, cancelScheduledValues() {} });
const started = []; const node = (kind, o = {}) => ({ kind, to: [], gain: param(1), frequency: param(350), Q: param(1), pan: param(0), playbackRate: param(1), connect(x) { this.to.push(x); return x; }, disconnect() {}, start() { started.push(this); }, stop() {}, ...o });
class AC { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = node('out'); } createGain() { return node('gain'); } createBiquadFilter() { return node('filter'); } createStereoPanner() { return node('pan'); } createBufferSource() { return node('src'); }
  createMediaElementSource() { return node('el'); } decodeAudioData(a) { return Promise.resolve({ duration: 1, length: 100, sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(100).fill(0.1), url: a }); } resume() { return Promise.resolve(); } }
const L = {}; globalThis.window = globalThis; globalThis.AudioContext = AC; globalThis.addEventListener = (k, f) => { (L[k] ||= []).push(f); }; globalThis.document ??= { addEventListener() {}, hidden: false }; globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.navigator ??= { userAgent: '' };
globalThis.fetch = (u) => Promise.resolve({ arrayBuffer: () => Promise.resolve(u) });
const D = await import('../src/deepSound.js'), { sfx, SOUNDS } = await import('../src/sfx.js'), { SWIM_Y } = await import('../src/physics.js');

/* ---------- how it changes with depth ---------- */
const ds = [0.3, 2, 5, 10, 20, 40], falls = (f) => ds.every((d, i) => !i || f(d) < f(ds[i - 1]));
ok('over the water every sound is as ever', D.airAt(0).hz === 20000 && D.airAt(0).gain === 1 && D.radioAt(0).hz === 20000 && D.radioAt(0).gain === 1);
ok('just under it the land is dull at once; the deeper the duller and softer, and never quite gone', D.airAt(0.3).hz < 800 && D.airAt(0.3).gain < 0.5 && falls((d) => D.airAt(d).hz) && falls((d) => D.airAt(d).gain) && D.airAt(60).gain > 0.05);
ok('the radio too, though it comes down with you: more of it stays, dull from the first', D.radioAt(0.3).hz < 450 && falls((d) => D.radioAt(d).hz) && falls((d) => D.radioAt(d).gain) && ds.every((d) => D.radioAt(d).gain > D.airAt(d).gain));
ok('the water itself: none of it above, then heavier and lower the deeper', D.bedAt(0).level === 0 && ds.every((d, i) => !i || (D.bedAt(d).level > D.bedAt(ds[i - 1]).level && D.bedAt(d).rate < D.bedAt(ds[i - 1]).rate && D.bedAt(d).hz < D.bedAt(ds[i - 1]).hz)));

ok('in or out is the camera\'s to say, how deep mostly the diver\'s', D.heardAt(0, 20) === 0 && D.heardAt(0.3, 10) > 6 && D.heardAt(5, 1) === 5 && D.heardAt(1, -1) === 1);

/* ---------- the way the sounds take ---------- */
for (const f of L.pointerdown) f(); sfx.fetch('amb:underwater'); await new Promise((r) => setTimeout(r, 30));
const way = (s) => { const w = []; let x = s; while (x) { w.push(x); x = x.to[0]; } return w; }, cut = (s) => Math.min(...way(s).filter((x) => x.kind === 'filter').map((x) => x.frequency.value)), loud = (s) => way(s).filter((x) => x.kind === 'gain').reduce((a, x) => a * x.gain.value, 1), play = (name, o) => { started.length = 0; sfx.play(name, { jitter: 0, ...o }); return started[0]; };
const at = (d) => { sfx.sea(d); sfx.update(); };
at(0); const dryChop = loud(play('chop')), step = loud(play('splash1', { vol: 0.7 })), far = play('treeFall', { at: { x: 15, z: 0 } }), dryFar = loud(far); ok('dry: nothing is cut', cut(far) === 20000 && cut(play('chop')) === 20000);
at(6); const wetFar = play('treeFall', { at: { x: 15, z: 0 } }); ok('under: a sound off on the land comes dull and small', Math.abs(cut(wetFar) - D.airAt(6).hz) < 1 && loud(wetFar) < dryFar * 0.35, `${cut(wetFar).toFixed(0)} Hz`);
const own = play('chop'); ok('what one does oneself down there is in the water: not so dull, and a little softer', cut(own) > 1000 && Math.abs(loud(own) / dryChop - 0.8) < 0.01);
ok('the menus stay clear', cut(play('menuDenied')) === Infinity);
const st = play('stroke'), stLoud = loud(st); at(14); const st2 = cut(play('stroke')); ok('a stroke is duller deep down', st2 < cut(st) + 1 && st2 < D.waterAt(6).hz);
sfx.update(); ok('nobody saying one is under, one is dry again', sfx.deep.eye === 0 && Math.round(sfx.deep.hz) === 20000); const above = play('stroke'); ok('and a diver\'s strokes are heard from above only faintly, through the water', cut(above) < 500 && loud(above) < stLoud * 0.5);
ok('going under and coming up are heard at one\'s own ears, uncut', (at(3), cut(play('plunge')) === 20000) && cut(play('surfacing')) === 20000);
// loudness as the ear has it (the files' loudest 400 ms, A-weighted, dB, measured) with their level here, against the swimming on top
const file = { stroke: -31.4, plunge: -36.3, surfacing: -28.5, 'amb:underwater': -31.5 }, db = (k) => file[k] + 20 * Math.log10(SOUNDS[k].vol), swim = -28.5 + 20 * Math.log10(SOUNDS.swim.vol);
ok('all of them as loud to the ear as swimming on top', Object.keys(file).every((k) => Math.abs(db(k) - swim) < 3), Object.keys(file).map((k) => `${k} ${(db(k) - swim).toFixed(1)}`).join(', ') + ' dB'); void step;
ok('the files are there', ['stroke', 'plunge', 'surfacing', 'amb:underwater'].every((k) => existsSync(new URL('../public/assets/sfx/' + SOUNDS[k].file, import.meta.url))) && /amb\/underwater\.mp3/.test(read('public/assets/LICENSES.md')));

/* ---------- in time with the arms ---------- */
const THREE = await import('three'), { BONES } = await import('../src/character/rig.js'), clip = (await import('../src/character/mocap.js')).default.swim, NB = BONES.length, ix = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
{ const B = BONES.map(() => new THREE.Object3D()); BONES.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : BONES[b.parent].pos; B[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]); if (b.parent >= 0) B[b.parent].add(B[i]); });
  const reach = []; for (let f = 0; f < clip.n; f++) { for (let b = 0; b < NB; b++) B[b].quaternion.fromArray(clip.q, (f * NB + b) * 4); B[0].updateMatrixWorld(true); const w = (k) => B[ix[k]].getWorldPosition(new THREE.Vector3()), h = w('hips'), ax = w('neck').sub(h).normalize(); reach.push((w('handL').sub(h).dot(ax) + w('handR').sub(h).dot(ax)) / 2); }
  const back = (u) => { const f = Math.round(u * clip.n); return reach[(f - 3 + clip.n) % clip.n] - reach[(f + 3) % clip.n]; }, all = reach.map((_, i) => back(i / clip.n)), top = Math.max(...all);
  ok('the sound swells as the hands press the water back hardest', D.PULLS.every((p) => back(p) > top * 0.7), D.PULLS.map((p) => (back(p) / top).toFixed(2)).join(' ')); }
{ const run = (per, rate, secs) => { let u = 3.2, k = 0; const when = []; for (let t = 0; t < secs; t += 1 / 60) { const v = u + per / 60; if (D.strokeDue(u, v, per, rate)) { k++; when.push(((v + (per * D.SWELL) / rate) % 1)); } u = v; } return { k, when }; };
  const a = run(0.53, 1.1, 60), b = run(0.16, 0.9, 60); ok('two strokes to each round, none lost and none twice, quick or slow', Math.abs(a.k - 0.53 * 60 * 2) <= 1 && Math.abs(b.k - 0.16 * 60 * 2) <= 1, `${a.k}, ${b.k} a minute`);
  ok('each begun early enough to be at its fullest on the pull', [...a.when, ...b.when].every((u) => D.PULLS.some((p) => Math.abs(u - p) < 0.02))); }

/* ---------- through the face of the water ---------- */
{ const said = [], P = { dive: false, swim: true, y: SWIM_Y, diveVy: 0 }, beds = new Map(), fake = { play: (k, o) => said.push(k), loop: (k, v) => beds.set(k, v), fetch() {}, sea() {} }, hero = { swimBeat: { u: 0, per: 0.4, w: 1 } }, S = D.createDeepSound({ P, hero, sfx: fake, radio: { sea() {} } });
  const go = (secs, eye, y = P.y) => { for (let t = 0; t < secs; t += 1 / 30) { P.y = y; hero.swimBeat.u += 0.4 / 30; S.update(1 / 30, { eye, hs: 2 }); } };
  go(2, 0); ok('swimming on top: none of it', !said.length && !beds.size); P.dive = true; S.plunge(); go(0.4, 0, SWIM_Y - 1); go(4, 3, -4); ok('down: one plunge, then strokes and the water round one', said.filter((k) => k === 'plunge').length === 1 && said.filter((k) => k === 'stroke').length >= 2 && beds.get('amb:underwater') > 0.5);
  for (let k = 0; k < 6; k++) { go(0.1, 0); go(0.1, 0.1); } ok('waves washing over the eye do not set them off again and again', said.filter((k) => k === 'plunge').length === 1 && said.filter((k) => k === 'surfacing').length <= 1);
  P.dive = false; said.length = 0; go(1.5, 1); go(1, 0, SWIM_Y); ok('up: once out into the air, and no more strokes from below', said.filter((k) => k === 'surfacing').length === 1 && !said.includes('stroke'), said.join(' ')); }
ok('the same in the sea of the other side, whose surf is heard now too', /d\.deepSound\(dt, \{ eye: under\.depth/.test(read('src/other/side.js')) && /sfx\.loop\('amb:beach', sea \* 0\.6\)/.test(read('src/other/side.js')) && /deepSound: \(dt, o\) => deepSound\.update\(dt, o\)/.test(read('src/main.js')));
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
