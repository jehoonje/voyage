// Sound effects: soft, close-up sounds for what you do (a jump, an axe in wood, a match struck) and quiet
// beds under what goes on for a while (an engine, the wind on a wing, rain, a fire nearby, swimming).
//
// Everything is kept low on purpose: a master level well under full, every sound at its own level from the
// pack's manifest (public/assets/sfx/), and a little random pitch so repeats do not sound stamped. Sounds
// out in the world (a fire, a falling tree) fade with distance from the player.
//
//   sfx.play(name, { vol, rate, at: { x, z } })   a one-shot
//   sfx.loop(name, level, rate)                    a bed: call every frame with its wanted level (0 = off);
//                                                  levels glide, and a bed nobody asks for fades out
//
// The place ambiences (amb/: forest, beach, a river … see soundscape.js) are long and many, so they are
// fetched only when first wanted and let go of again a minute after they fall silent.
//
//   sfx.music(name, level, fade)                   the menus' music (assets/music/<name>.mp3), streamed and
//                                                  looped; another name cross-fades to it, null fades out
//   sfx.plaza(level)                               the plazas' music (plazaMusic.js): call often with its level
//                                                  (0 = off); its pieces follow one another, shuffled
//
// Browsers only start audio after a tap or a key, so the context is made (and resumed) on the first one.
// Without Web Audio (the headless tests) every call quietly does nothing.

const BASE = 'assets/sfx/';
import { soundBuzz } from './haptics.js';
import { PLAZA_TRACKS, nextTrack } from './plazaMusic.js';
import { airAt, waterAt, bedAt } from './deepSound.js';
export const SOUNDS = {
  jump: { file: '01_jump.mp3', vol: 0.5 },
  fishCast: { file: '02_fishing_cast.mp3', vol: 0.6 },
  fishSplash: { file: '03_fishing_splash.mp3', vol: 0.7 },
  car: { file: '04_car_engine_loop.wav', vol: 0.5, loop: true },
  boatMotor: { file: '05_boat_motor_loop.wav', vol: 0.55, loop: true },
  row: { file: '06_rowing_paddle.mp3', vol: 0.55 },
  swim: { file: '07_swim_loop.wav', vol: 0.55, loop: true },
  ignite: { file: '08_campfire_ignite.mp3', vol: 0.65 },
  fire: { file: '09_campfire_loop.wav', vol: 0.6, loop: true },
  chop: { file: '10_axe_chop.mp3', vol: 0.55 },
  treeFall: { file: '11_tree_fall.mp3', vol: 0.7 },
  wind: { file: '12_paragliding_loop.wav', vol: 0.6, loop: true },
  mine: { file: '14_mining_pick.mp3', vol: 0.5 },
  pluck: { file: '15_harvest_pluck.mp3', vol: 0.55 },
  levelup: { file: '16_levelup.mp3', vol: 0.5 },
  flashJump: { file: '17_flash_jump.mp3', vol: 0.18 }, // the second jump in the air: a deep, punchy pat! (at 30 %: it is a loud file)
  statUp: { file: '18_stat_up.mp3', vol: 0.55 }, // your stats go up: a new terrain's perk, a buff from food, rest or coffee
  menuDenied: { file: '19_menu_denied.mp3', vol: 0.5, ui: true }, // a menu item that can't be chosen yet, pressed
  openSettings: { file: '20_open_settings.mp3', vol: 0.55, ui: true }, // the settings screen opening
  // a foot coming down in water (wading.js): three small splashes, and a bigger one for a run or a landing
  splash1: { file: '21_splash_step_1.mp3', vol: 0.55 },
  splash2: { file: '21_splash_step_2.mp3', vol: 0.55 },
  splash3: { file: '21_splash_step_3.mp3', vol: 0.55 },
  splash4: { file: '21_splash_step_4.mp3', vol: 0.6 },
  bigSplash: { file: '22_big_splash.mp3', vol: 0.2 }, // into the water from a height: a dive, a fall, a landing
  // under the sea (deepSound.js), all as loud to the ear as swimming on top of it. sea: in the water itself · ear: at one's own ears (they carry the change in them)
  stroke: { file: '23_underwater_stroke.mp3', vol: 0.82, sea: true },
  plunge: { file: '24_plunge_under.mp3', vol: 1.35, ear: true },
  surfacing: { file: '25_break_surface.mp3', vol: 0.55, ear: true },
};
// the place ambiences: very soft, a bed under everything, slow to come and go
for (const n of ['beach', 'beach-rainny', 'forest', 'forest-night', 'forest-rainy', 'grassfield', 'grassfield-night', 'grassfield-rainny',
  'desert-and-mountainpeak', 'mountainpeak-and-desert-rainny', 'river', 'river-rainny', 'waterfall', 'cave', 'storm',
  'falls-near', 'falls-far', 'rapids', // (the great falls, wonders.js)
  'swamp', 'swamp-night', 'swamp-rainy']) { // (the swamps, swamp.js)
  SOUNDS['amb:' + n] = { file: 'amb/' + n + '.mp3', vol: 0.24, loop: true, lazy: true, glide: 1.6 };
}
SOUNDS['amb:underwater'] = { file: 'amb/underwater.mp3', vol: 1, loop: true, lazy: true, glide: 0.3, sea: true }; // (there at once, as the eye goes under)
const MUSIC = 0.6; // the menus' music, at full level (the tracks are mastered quiet)
const MASTER = 0.17; // the whole lot, kept well under the game: a soft layer, not a soundtrack
const HEAR = 26; // a sound out in the world fades to nothing this far away (m)
const KEY = 'echo-sfx-off';
// the sound settings (Settings › Sound): effects and the background (the menus' music and the place ambiences) are
// switched and levelled apart; each level 0..1 scales its bus
const BG_KEY = 'echo-bg-off', SFX_VOL_KEY = 'echo-sfx-vol', BG_VOL_KEY = 'echo-bg-vol';
const isBg = (name) => name.startsWith('amb:');
/** muffled (Settings open): the world's sounds as if through a wall — this much of their level, the highs cut here */
const MUFFLE_GAIN = 0.4, MUFFLE_HZ = 600;

/** a short silent WAV, as a blob URL (for the iOS unlock below) */
function silentWav() {
  const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

/** where a looping sound really starts and ends: some browsers (Safari) keep the MP3 encoder's few
 *  milliseconds of silence at either end, which would be heard as a tick each time the loop comes round.
 *  The close-up loops are WAV (no padding at all); this is for the rest. */
function seam(b) {
  const n = b.length, lim = Math.min(4096, n >> 3);
  const loud = (i) => { for (let c = 0; c < b.numberOfChannels; c++) if (Math.abs(b.getChannelData(c)[i]) > 3e-4) return true; return false; };
  let a = 0, z = n - 1;
  while (a < lim && !loud(a)) a++;
  while (z > n - 1 - lim && !loud(z)) z--;
  b.loopA = a < lim ? a / b.sampleRate : 0;
  b.loopZ = z > n - 1 - lim ? (z + 1) / b.sampleRate : b.duration;
}

function createSfx() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let echoes = []; // (echo.js: where your sounds come back from)
  let ctx = null, master = null, ambBus = null, uiBus = null, world = null, duck = null, muffled = false, on = true, bgOn = true, sfxVol = 1, bgVol = 1, listener = { x: 0, z: 0 };
  const buffers = new Map(), loading = new Map(), beds = new Map();
  // menu music: one <audio> per track, routed through Web Audio so its level can be set (and faded) everywhere,
  // iPhones included (they ignore an <audio>'s own volume)
  const tracks = new Map();
  // under the sea (sea()): the air's sounds go through a veil (two low-passes, one after the other, and a level), and so does the plazas' music;
  // what is in the water has a way round it (seaBus, seaBed), and what is at one's ears has too (earBus)
  let airV = null, plazaV = null, seaBus = null, seaBed = null, seaF = null, seaG = null, bedF = null, earBus = null, eye = 0, eyeWas = 0, asked = false;
  const veil = (to) => { const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), g = ctx.createGain(); for (const f of [a, b]) { f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.value = 20000; } a.connect(b).connect(g).connect(to); return { a, b, g, in: a }; };
  function steep() { // every filter to where the depth of the eye has it
    const t = ctx.currentTime, cross = eye > 0 !== eyeWas > 0, k = cross ? 0.045 : 0.2, set = (p, v) => p.setTargetAtTime(v, t, k), A = airAt(eye), W = waterAt(eye), B = bedAt(eye); eyeWas = eye;
    for (const v of [airV, plazaV]) { set(v.a.frequency, A.hz); set(v.b.frequency, A.hz); set(v.g.gain, A.gain); }
    set(seaF.frequency, W.hz); set(seaG.gain, W.gain); set(bedF.frequency, B.hz);
  }
  let musicBus = null, wantTrack = null, wantLevel = 0, wantFade = 1.2;
  function track(name) {
    let t = tracks.get(name);
    if (t) return t;
    const el = new Audio('assets/music/' + name + '.mp3');
    el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
    t = { el, gain: null };
    if (ctx) { t.gain = ctx.createGain(); t.gain.gain.value = 0; ctx.createMediaElementSource(el).connect(t.gain).connect(musicBus); }
    tracks.set(name, t);
    return t;
  }
  function applyMusic() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const [name, t] of tracks) {
      if (!t.gain) { t.gain = ctx.createGain(); t.gain.gain.value = 0; ctx.createMediaElementSource(t.el).connect(t.gain).connect(musicBus); }
      const to = name === wantTrack ? wantLevel : 0;
      t.gain.gain.cancelScheduledValues(now);
      t.gain.gain.setValueAtTime(t.gain.gain.value, now);
      t.gain.gain.linearRampToValueAtTime(to, now + Math.max(0.05, wantFade));
      if (to > 0 && t.el.paused) t.el.play().catch(() => {});
      clearTimeout(t.pause);
      if (to === 0 && !t.el.paused) t.pause = setTimeout(() => { if (name !== wantTrack || !wantLevel) t.el.pause(); }, wantFade * 1000 + 200);
    }
  }
  // the plazas' music: one <audio> going from piece to piece, through a gain of its own (the background's volume
  // setting under it), faded in and out as you come and go
  let plazaEl = null, plazaGain = null, plazaLast = -1, plazaWant = 0, plazaPause = 0;
  function plazaPlay() {
    plazaLast = nextTrack(plazaLast);
    plazaEl.src = 'assets/music/plaza/' + PLAZA_TRACKS[plazaLast] + '.mp3';
    plazaEl.play().catch(() => {});
  }
  function plazaApply() {
    if (!ctx || ctx.state !== 'running') return;
    if (!plazaEl) {
      if (!(plazaWant > 0)) return;
      plazaEl = new Audio(); plazaEl.preload = 'auto'; plazaEl.crossOrigin = 'anonymous';
      plazaEl.addEventListener('ended', () => { if (plazaWant > 0) plazaPlay(); }); // the next piece
      plazaGain = ctx.createGain(); plazaGain.gain.value = 0;
      ctx.createMediaElementSource(plazaEl).connect(plazaGain).connect(plazaV.in);
    }
    plazaGain.gain.setTargetAtTime((bgOn ? bgVol : 0) * plazaWant, ctx.currentTime, 0.5);
    if (plazaWant > 0) {
      clearTimeout(plazaPause); plazaPause = 0;
      if (plazaEl.paused) { if (plazaEl.src && !plazaEl.ended) plazaEl.play().catch(() => {}); else plazaPlay(); }
    } else if (!plazaEl.paused && !plazaPause) {
      plazaPause = setTimeout(() => { plazaPause = 0; if (!(plazaWant > 0)) plazaEl.pause(); }, 3000); // (faded out first)
    }
  }
  try { on = localStorage.getItem(KEY) !== '1'; } catch { /* default on */ }
  const readVol = (k) => { try { const v = parseFloat(localStorage.getItem(k)); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; } catch { return 1; } };
  try { bgOn = localStorage.getItem(BG_KEY) !== '1'; } catch { /* default on */ }
  sfxVol = readVol(SFX_VOL_KEY); bgVol = readVol(BG_VOL_KEY);
  const fxLevel = () => (on ? MASTER * sfxVol : 0), ambLevel = () => (bgOn ? MASTER * bgVol : 0), musicLevel = () => (bgOn ? MUSIC * bgVol : 0);
  /** every bus to where the settings say, gliding */
  function levels() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(fxLevel(), t, 0.08);
    uiBus.gain.setTargetAtTime(fxLevel(), t, 0.08);
    ambBus.gain.setTargetAtTime(ambLevel(), t, 0.08);
    for (const [b, v] of [[seaBus, fxLevel()], [earBus, fxLevel()], [seaBed, ambLevel()]]) b.gain.setTargetAtTime(v, t, 0.08);
    musicBus.gain.setTargetAtTime(musicLevel(), t, 0.08);
    if (plazaEl) plazaApply(); // (the plaza's music under the background's volume too)
  }

  function load(name) {
    if (!ctx || buffers.has(name) || loading.has(name)) return;
    const S = SOUNDS[name];
    loading.set(name, fetch(BASE + S.file).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a))
      .then((b) => { if (S.loop) seam(b); buffers.set(name, b); }).catch(() => { /* a missing sound stays silent */ }));
  }
  // iPhones mute web audio when the ring switch is on silent, unless the page says it plays media: newer
  // Safari takes that from navigator.audioSession; older ones from a (silent) <audio> element playing
  let keepAwake = null;
  function playbackSession() {
    try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch { /* not settable */ }
    if (keepAwake || !/iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))) return;
    try {
      keepAwake = document.createElement('audio');
      keepAwake.setAttribute('x-webkit-airplay', 'deny');
      keepAwake.preload = 'auto'; keepAwake.loop = true; keepAwake.src = silentWav();
      keepAwake.play().catch(() => { keepAwake = null; });
    } catch { keepAwake = null; }
  }
  function wake() {
    if (!AC) return;
    if (on || bgOn) playbackSession();
    if (!ctx) {
      try { ctx = new AC(); } catch { return; }
      // the world's sounds (effects and place ambiences) go through a low-pass and a level of their own, so the settings
      // screen can make them sound far off and muffled (muffle); the screen's own sounds (S.ui) go round it, clear
      world = ctx.createBiquadFilter(); world.type = 'lowpass'; world.Q.value = 0.7; world.frequency.value = muffled ? MUFFLE_HZ : 20000;
      duck = ctx.createGain(); duck.gain.value = muffled ? MUFFLE_GAIN : 1;
      world.connect(duck).connect(ctx.destination);
      master = ctx.createGain(); master.gain.value = fxLevel(); airV = veil(world); plazaV = veil(ctx.destination); master.connect(airV.in);
      ambBus = ctx.createGain(); ambBus.gain.value = ambLevel(); ambBus.connect(airV.in); // the place ambiences
      seaF = ctx.createBiquadFilter(); seaF.type = 'lowpass'; seaF.Q.value = 0.5; seaF.frequency.value = 480; seaG = ctx.createGain(); seaG.gain.value = 0.35; bedF = ctx.createBiquadFilter(); bedF.type = 'lowpass'; bedF.Q.value = 0.5; bedF.frequency.value = 1500;
      seaBus = ctx.createGain(); seaBus.gain.value = fxLevel(); seaBus.connect(seaF).connect(seaG).connect(world);
      seaBed = ctx.createGain(); seaBed.gain.value = ambLevel(); seaBed.connect(bedF).connect(world);
      earBus = ctx.createGain(); earBus.gain.value = fxLevel(); earBus.connect(world);
      uiBus = ctx.createGain(); uiBus.gain.value = fxLevel(); uiBus.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = musicLevel(); musicBus.connect(ctx.destination);
      for (const name in SOUNDS) if (!SOUNDS[name].lazy) load(name);
    }
    if (ctx.state === 'suspended') ctx.resume().then(applyMusic).catch(() => {});
    for (const [name, t] of tracks) if (t.prime) { t.prime = false; t.el.play().then(() => { if (name !== wantTrack || !wantLevel) t.el.pause(); }).catch(() => {}); } // (soon to be wanted: started once by a tap, an iPhone lets it play later without one; not heard till then)
    // the music wanted before the first tap starts now (an <audio> has to be started from a tap on iPhones)
    if (wantTrack && wantLevel > 0) { const t = track(wantTrack); if (t.el.paused) t.el.play().catch(() => {}); applyMusic(); }
    if (plazaWant > 0) plazaApply(); // (the plaza's music too: an <audio> has to be started from a tap on iPhones)
  }
  if (AC) {
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (on || bgOn) ctx.resume().catch(() => {}); });
  }
  const near = (at) => (at ? Math.max(0, 1 - Math.hypot(at.x - listener.x, at.z - listener.z) / HEAR) ** 1.6 : 1);

  return {
    /** the sound engine's state, for ?perf: 'running', 'suspended', 'interrupted' or 'none' */
    get audioState() { return ctx ? ctx.state : 'none'; },
    /** a sound made on the spot (thunder.js): fn(ctx, out) is called with the audio context and the world's sound bus
     *  (its level, the muffle, the mute all apply), only while audio is running and the sounds are on */
    synth(fn) { if (!ctx || ctx.state !== 'running' || !on) return; try { fn(ctx, master); } catch { /* left silent */ } },
    /** for checking: the audio context's state and how many sounds are ready */
    get status() { return { ctx: ctx ? ctx.state : 'none', ready: buffers.size, music: [...tracks].map(([n, t]) => n + (t.el.paused ? ' paused ' : ' playing ') + (t.gain ? t.gain.gain.value.toFixed(2) : '-')), beds: [...beds].filter(([, b]) => b.src).map(([n, b]) => n + ' ' + (b.gain ? b.gain.gain.value.toFixed(3) : '')) }; },
    get enabled() { return on; },
    set enabled(v) {
      on = !!v;
      try { localStorage.setItem(KEY, on ? '' : '1'); } catch { /* not remembered */ }
      levels();
    },
    /** the settings screen: the world's sounds go far off and muffled (on), or come back (off); its own sounds stay clear */
    muffle(v) {
      muffled = !!v;
      if (!ctx) return;
      const t = ctx.currentTime;
      world.frequency.cancelScheduledValues(t); duck.gain.cancelScheduledValues(t);
      world.frequency.setTargetAtTime(muffled ? MUFFLE_HZ : 20000, t, muffled ? 0.06 : 0.12);
      duck.gain.setTargetAtTime(muffled ? MUFFLE_GAIN : 1, t, muffled ? 0.06 : 0.12);
    },
    get muffled() { return muffled; },
    /** the ears are d m under the sea (0: over it): call each frame while they are (deepSound.js); not called, they are dry again at the next update() */
    sea(d) { asked = true; eye = Math.max(0, +d || 0); },
    /** the depth the ears are at — testing aid, with what the air's sounds are cut to */
    get deep() { return { eye, hz: airV ? airV.a.frequency.value : 0, gain: airV ? airV.g.gain.value : 0 }; },
    /** have this sound in, it may be wanted any moment */
    fetch(name) { if (ctx && !buffers.has(name)) load(name); },
    /** the background: the menus' music and the place ambiences (forest, beach, river …) */
    get bgEnabled() { return bgOn; },
    set bgEnabled(v) {
      bgOn = !!v;
      try { localStorage.setItem(BG_KEY, bgOn ? '' : '1'); } catch { /* not remembered */ }
      if (bgOn) wake();
      levels();
    },
    /** how loud the effects are, 0..1 (on top of each sound's own level) */
    get sfxVolume() { return sfxVol; },
    set sfxVolume(v) { sfxVol = Math.max(0, Math.min(1, +v || 0)); try { localStorage.setItem(SFX_VOL_KEY, String(sfxVol)); } catch { /* not kept */ } levels(); },
    /** how loud the background is, 0..1 */
    get bgVolume() { return bgVol; },
    set bgVolume(v) { bgVol = Math.max(0, Math.min(1, +v || 0)); try { localStorage.setItem(BG_VOL_KEY, String(bgVol)); } catch { /* not kept */ } levels(); },
    /** the menus' music: name (null = none), its level 0..1, over fade seconds */
    music(name, level = 1, fade = 1.2) {
      wantTrack = name; wantLevel = name ? level : 0; wantFade = fade;
      if (!AC) return;
      if (name) track(name);
      applyMusic();
    },
    /** a piece that will be wanted soon: on its way already, and from its beginning */
    cue(name) { if (!AC || (name === wantTrack && wantLevel)) return; const t = track(name); if (t.el.currentTime > 0) t.el.currentTime = 0; t.prime = true; },
    get playing() { return wantTrack && wantLevel ? { name: wantTrack, level: wantLevel } : null; },
    /** the plazas' music at this level 0..1 (0 = fade out); call often (main.js: a few times a second) */
    plaza(level) {
      const v = Math.max(0, Math.min(1, +level || 0));
      if (v === plazaWant && (v === 0 || (plazaEl && !plazaEl.paused))) return;
      plazaWant = v;
      if (AC) plazaApply();
    },
    get plazaStatus() { return { want: plazaWant, track: plazaLast >= 0 ? PLAZA_TRACKS[plazaLast] : null, playing: !!plazaEl && !plazaEl.paused, gain: plazaGain ? +plazaGain.gain.value.toFixed(3) : 0 }; },
    /** sounds made on the spot, note by note (echoVoice.js): build(ctx, out) wires them to the effects' bus. False when
     *  nothing can be heard now (sound off, or no tap yet) */
    make(build) {
      if (!ctx || !on || ctx.state !== 'running') return false;
      try { build(ctx, master); return true; } catch { return false; }
    },
    /** where the ears are (the player), for sounds placed in the world */
    listen(x, z) { listener.x = x; listener.z = z; },
    play(name, { vol = 1, rate = 1, at = null, jitter = 0.06, ui = false, pan = 0 } = {}) {
      soundBuzz(name, { rate, vol, far: at ? Math.hypot(at.x - listener.x, at.z - listener.z) : 0 }); // (the iOS app: a tap in the hand too)
      if (!ctx || !on || ctx.state !== 'running') return;
      const b = buffers.get(name), S = SOUNDS[name];
      if (!b || !S) return;
      // with the ears under water, what one does there oneself is in the water too, and a little softer; what is far off, up on the land, is not
      const wet = eye > 0 && !S.ui && !ui && !S.ear, own = wet && !S.sea && (!at || (eye > 2 && Math.hypot(at.x - listener.x, at.z - listener.z) < 12));
      const g = S.vol * vol * near(at) * (own ? 0.8 : 1);
      if (g < 0.01) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = b;
      src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
      gain.gain.value = g;
      let end = gain; if (pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = pan; gain.connect(end); }
      src.connect(gain); end.connect(S.ui || ui ? uiBus : S.ear ? earBus : S.sea || own ? seaBus : master); // (an interface sound stays clear while the world is muffled)
      src.start();
      // your own sounds come back off the cliffs round you (echo.js): later, quieter, duller
      if (!at && !S.ui && !ui && !S.loop && !wet && !S.sea && !S.ear) for (const e of echoes) {
        const s2 = ctx.createBufferSource(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter();
        s2.buffer = b; s2.playbackRate.value = src.playbackRate.value;
        lp.type = 'lowpass'; lp.frequency.value = 2600 / (1 + e.delay);
        g2.gain.value = g * e.gain * 0.55;
        s2.connect(lp).connect(g2).connect(master);
        s2.start(ctx.currentTime + e.delay);
      }
    },
    /** the echoes where you stand now (echo.js echoesAt): your own sounds are played again with them */
    setEcho(list) { echoes = list || []; },
    /** two rides knocking together, bumper-car style: a rubbery thump and a springy boing (made here, no file).
     *  k 0..1: how hard */
    bump(k = 0.6) {
      if (!ctx || !on || ctx.state !== 'running') return;
      const t = ctx.currentTime, out = ctx.createGain();
      out.gain.value = Math.min(1, 0.35 + 0.65 * k) * 2.6; out.connect(master);
      const thump = ctx.createOscillator(), tg = ctx.createGain();
      thump.type = 'sine'; thump.frequency.setValueAtTime(150, t); thump.frequency.exponentialRampToValueAtTime(52, t + 0.18);
      tg.gain.setValueAtTime(0.9, t); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      thump.connect(tg).connect(out); thump.start(t); thump.stop(t + 0.24);
      const boing = ctx.createOscillator(), bg = ctx.createGain(), wob = ctx.createOscillator(), wg = ctx.createGain();
      boing.type = 'triangle'; boing.frequency.setValueAtTime(330 + Math.random() * 60, t); boing.frequency.exponentialRampToValueAtTime(170, t + 0.32);
      wob.frequency.value = 22; wg.gain.value = 18; wob.connect(wg).connect(boing.frequency);
      bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.32, t + 0.015); bg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      boing.connect(bg).connect(out); boing.start(t); wob.start(t); boing.stop(t + 0.38); wob.stop(t + 0.38);
      const n = ctx.createBufferSource(), nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const ng = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; ng.gain.value = 0.5;
      n.buffer = nb; n.connect(f).connect(ng).connect(out); n.start(t);
    },
    /** a hard landing from a height: a deep body-thud into the ground, a crunch of earth under it (k 0..1: how hard) */
    thud(k = 0.8) {
      if (!ctx || !on || ctx.state !== 'running') return;
      const t = ctx.currentTime, out = ctx.createGain();
      out.gain.value = (0.6 + 0.4 * k) * 3.2; out.connect(master);
      const low = ctx.createOscillator(), lg = ctx.createGain();
      low.type = 'sine'; low.frequency.setValueAtTime(120, t); low.frequency.exponentialRampToValueAtTime(36, t + 0.3);
      lg.gain.setValueAtTime(0.0001, t); lg.gain.exponentialRampToValueAtTime(1, t + 0.006); lg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      low.connect(lg).connect(out); low.start(t); low.stop(t + 0.45);
      const len = Math.floor(ctx.sampleRate * 0.32), nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.07));
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.8; ng.gain.value = 0.9;
      n.buffer = nb; n.connect(f).connect(ng).connect(out); n.start(t);
    },
    /** a bed's wanted level this frame (0..1, already counting distance if it has a place) */
    loop(name, level, rate = 1) {
      const S = SOUNDS[name];
      if (!S) return;
      let bed = beds.get(name);
      if (!bed) beds.set(name, (bed = { want: 0, rate: 1, src: null, gain: null, asked: false }));
      bed.want = Math.max(bed.want, Math.max(0, Math.min(1, level)));
      bed.rate = rate; bed.asked = true;
      if (S.lazy && level > 0.002) { load(name); bed.used = Date.now(); }
    },
    /** once a frame, after everything has asked for its beds: glide each toward its level */
    update() {
      if (!asked) eye = 0; asked = false;
      if (ctx && (eye > 0 !== eyeWas > 0 || Math.abs(eye - eyeWas) > 0.15)) steep();
      for (const [name, bed] of beds) {
        const want = bed.asked ? bed.want : 0;
        bed.asked = false; bed.want = 0;
        if (!ctx || ctx.state !== 'running') continue;
        const b = buffers.get(name), S = SOUNDS[name], on0 = S.lazy ? 0.002 : 0.01;
        if (!bed.src && want > on0 && b) {
          bed.gain = ctx.createGain(); bed.gain.gain.value = 0; bed.gain.connect(S.sea ? seaBed : isBg(name) ? ambBus : master);
          bed.src = ctx.createBufferSource(); bed.src.buffer = b; bed.src.loop = true;
          const a = b.loopA || 0, z = b.loopZ || b.duration;
          if (a > 0 || z < b.duration) { bed.src.loopStart = a; bed.src.loopEnd = z; }
          bed.src.connect(bed.gain);
          bed.src.start(0, a + Math.random() * (z - a)); // not always from the top
        }
        if (!bed.src) continue;
        const t = ctx.currentTime;
        bed.gain.gain.setTargetAtTime(S.vol * want, t, S.glide || (want > 0.01 ? 0.25 : 0.4));
        bed.src.playbackRate.setTargetAtTime(bed.rate, t, 0.2);
        if (want <= on0) {
          bed.idle = (bed.idle || 0) + 1;
          if (bed.idle > (S.glide ? 600 : 240)) { try { bed.src.stop(); } catch { /* already */ } bed.src.disconnect(); bed.gain.disconnect(); bed.src = bed.gain = null; bed.idle = 0; }
        } else bed.idle = 0;
      }
      // a place ambience silent for a minute: let its decoded sound go (it is fetched again if wanted)
      const now = Date.now();
      for (const [name, bed] of beds) {
        if (SOUNDS[name].lazy && !bed.src && buffers.has(name) && now - (bed.used || 0) > 60e3) { buffers.delete(name); loading.delete(name); }
      }
    },
    /** how loud a sound placed at (x, z) is for the player (0..1) */
    near: (x, z) => near({ x, z }),
  };
}

export const sfx = createSfx();
