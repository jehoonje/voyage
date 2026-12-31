// The radio: twenty real stations from round the world, one for each kind of music, picked on a dial the way you
// pick a station in a car in GTA — each station's kind of music written round the wheel like the spokes of a prize
// wheel, Off among them; drag round it and let go, and the one at the marker plays. It comes on by itself when you get on a ride and goes off when you get down;
// on foot you can turn it on from its button. Tuning hisses with static until the station's stream comes in; a
// station that won't answer says so and you can turn the dial on.
//
// The streams are the stations' own free public streams (https, played by an <audio> element — no API, no key).
// Until you choose: the indie station at a fifth of full volume. What you choose is kept on this device.

/** how the playing-now pill fits the gap at the top between the map and the level: 'full' (name and all),
 *  'eq' (just the equaliser: the gap is too narrow for the name) or 'below' (not even that: under the map) */
export const NOW_FULL = 104, NOW_EQ = 60;
export function nowMode(room, hasMap = true) {
  if (room >= NOW_FULL || !hasMap) return 'full';
  return room >= NOW_EQ ? 'eq' : 'below';
}

export const STATIONS = [
  { id: 'groove', name: 'Groove Salad', genre: 'Chill', where: 'USA', url: 'https://ice1.somafm.com/groovesalad-128-mp3', hue: 160 },
  { id: 'slowfocus', name: 'NTS Slow Focus', genre: 'Ambient', where: 'UK', url: 'https://stream-mixtape-geo.ntslive.net/mixtape', hue: 200 },
  { id: 'cafedelmar', name: 'Café del Mar', genre: 'Balearic', where: 'Spain', url: 'https://streams.radio.co/se1a320b47/listen', hue: 30 },
  { id: 'secretagent', name: 'Secret Agent', genre: 'Lounge', where: 'USA', url: 'https://ice6.somafm.com/secretagent-128-mp3', hue: 280 },
  { id: 'fip', name: 'FIP', genre: 'Eclectic', where: 'France', url: 'https://icecast.radiofrance.fr/fip-midfi.mp3?id=radiofrance', hue: 330 },
  { id: 'current', name: 'The Current', genre: 'Indie', where: 'USA', url: 'https://current.stream.publicradio.org/current.mp3', hue: 15 },
  { id: 'paradise', name: 'Radio Paradise', genre: 'Rock & more', where: 'USA', url: 'https://stream.radioparadise.com/mp3-192', hue: 45 },
  { id: 'fiprock', name: 'FIP Rock', genre: 'Rock', where: 'France', url: 'https://icecast.radiofrance.fr/fiprock-midfi.mp3?id=radiofrance', hue: 0 },
  { id: 'metal', name: 'Metal Detector', genre: 'Metal', where: 'USA', url: 'https://ice1.somafm.com/metal-128-mp3', hue: 350 },
  { id: 'jazz24', name: 'Jazz24', genre: 'Jazz', where: 'USA', url: 'https://knkx-live-a.edge.audiocdn.com/6285_256k', hue: 220 },
  { id: 'afrojazz', name: 'Jazz Radio Afro', genre: 'Afro jazz', where: 'France', url: 'https://jazz-radio-afro.ice.infomaniak.ch/jazz-radio-afro.mp3', hue: 25 },
  { id: 'fipgroove', name: 'FIP Groove', genre: 'Funk & soul', where: 'France', url: 'https://icecast.radiofrance.fr/fipgroove-midfi.mp3?id=radiofrance', hue: 300 },
  { id: 'hiphop', name: '90s90s Hip-Hop', genre: 'Hip-hop', where: 'Germany', url: 'https://streams.90s90s.de/hiphop/mp3-192', hue: 50 },
  { id: 'fipelectro', name: 'FIP Electro', genre: 'Electronic', where: 'France', url: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3?id=radiofrance', hue: 190 },
  { id: 'fipreggae', name: 'FIP Reggae', genre: 'Reggae', where: 'France', url: 'https://icecast.radiofrance.fr/fipreggae-midfi.mp3?id=radiofrance', hue: 110 },
  { id: 'fipworld', name: 'FIP World', genre: 'World', where: 'France', url: 'https://icecast.radiofrance.fr/fipworld-midfi.mp3?id=radiofrance', hue: 70 },
  { id: 'wfmt', name: 'WFMT', genre: 'Classical', where: 'USA', url: 'https://wfmt.streamguys1.com/main-source', hue: 240 },
  { id: 'folkalley', name: 'Folk Alley', genre: 'Folk', where: 'USA', url: 'https://freshgrass.streamguys1.com/folkalley-128mp3', hue: 90 },
  { id: 'jpop', name: 'LISTEN.moe', genre: 'J-pop', where: 'Japan', url: 'https://listen.moe/fallback', hue: 320 },
  { id: 'kpop', name: 'LISTEN.moe K-pop', genre: 'K-pop', where: 'Japan', url: 'https://listen.moe/kpop/fallback', hue: 260 },
];
const KEY = 'echo-radio';

import { createStreamPlayer } from './radioStream.js';
import { radioAt } from './deepSound.js';

/** muffled (Settings open): what's left of the radio — its level, and the low-pass's corner */
const MUFFLE_GAIN = 0.45, MUFFLE_HZ = 650;

export function createRadio({ tt = (s) => s, onState = () => {} } = {}) {
  const $ = (id) => document.getElementById(id);
  const wheel = $('radioWheel'), btn = $('radioBtn'), nowEl = $('radioNow');
  // until you choose otherwise: the indie station, quietly (a fifth of full volume)
  let prefs = { st: Math.max(0, STATIONS.findIndex((s) => s.id === 'current')), vol: 0.2, ride: true, on: false };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* defaults */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* not kept */ } };

  /* Two ways to play. On most devices an <audio> element's own volume works, and the radio is just that. On an
     iPhone or iPad it is fixed at full, and wiring the element into Web Audio is unreliable there; so the radio
     reads and decodes the stream itself and plays it through a gain (radioStream.js) — the radio's 100% is the
     phone's own volume. That needs the station to allow it (CORS); one that won't is played the plain way, at the
     phone's volume, and the dial says so under the slider. */
  const hasAudio = typeof Audio !== 'undefined';
  const direct = hasAudio ? new Audio() : null;
  const volumeWorks = (() => { if (!direct) return true; const v = direct.volume; direct.volume = 0.5; const ok = Math.abs(direct.volume - 0.5) < 0.01; direct.volume = v; return ok; })();
  const apple = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const canStream = typeof fetch === 'function' && typeof ReadableStream !== 'undefined' && hasAudio;
  const DEBUG_STREAM = typeof location !== 'undefined' && /[?&]radiowa=1/.test(location.search); // testing: the decoder on any device
  const DEBUG_SRC = typeof location !== 'undefined' && /[?&]radiosrc=([^&]+)/.exec(location.search); // testing: every station plays this
  const urlOf = (s) => (DEBUG_SRC ? decodeURIComponent(DEBUG_SRC[1]) : s.url);
  const useStream = canStream && (apple || !volumeWorks || DEBUG_STREAM);
  const stream = useStream ? createStreamPlayer() : null;
  const noStream = new Set(); // stations that won't be read (no CORS, or a format the decoder doesn't know)
  let via = 'element', vol = null, retries = 0;
  if (direct) { direct.preload = 'none'; direct.setAttribute('playsinline', ''); }
  let on = false, byRide = false, status = 'off', tuneT = 0;

  /* the audio context: the stream's pieces and the static while tuning */
  let ac = null, hiss = null, filt = null, filt2 = null, muffled = false, eye = 0; // filt: the low-pass the settings screen closes (muffle), and the sea (filt2 with it: steeper); eye: how far under the ears are
  const cut = () => Math.min(muffled ? MUFFLE_HZ : 20000, radioAt(eye).hz), left = () => (muffled ? MUFFLE_GAIN : 1) * radioAt(eye).gain;
  function ctx() {
    if (ac && ac.state === 'closed') { ac = null; vol = null; hiss = null; filt = filt2 = null; } // gone for good (the system took it): a new one
    if (!ac) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ } // play through the silent switch, like a music app
      const AC = window.AudioContext || window.webkitAudioContext;
      try { ac = new AC({ latencyHint: 'playback', sampleRate: 44100 }); } catch { ac = new AC(); } // most stations are 44.1 kHz: no resampling
      vol = ac.createGain(); vol.gain.value = prefs.vol * left();
      filt = ac.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = 0.7; filt.frequency.value = cut();
      filt2 = ac.createBiquadFilter(); filt2.type = 'lowpass'; filt2.Q.value = 0.6; filt2.frequency.value = radioAt(eye).hz;
      vol.connect(filt).connect(filt2).connect(ac.destination);
    }
    wake();
    return ac;
  }
  /** a context that isn't running plays nothing — not the static, not a decoded station. A phone suspends it when
   *  it was made outside a touch, and an iPhone 'interrupts' it when other sound takes over for a moment (another
   *  player, a call, the plain player of a station that won't be decoded); it doesn't come back by itself. So:
   *  ask again now, at the next touch, and every second while the radio is on. */
  function wake() {
    if (!ac || ac.state === 'running' || ac.state === 'closed') return;
    try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* not now */ }
  }
  let wasRunning = true;
  function watchCtx() {
    if (!ac) return;
    const run = ac.state === 'running';
    if (run && !wasRunning && on && via === 'stream' && status === 'on') { tuneT = performance.now(); status = 'tuning'; staticOn(); render(); play(STATIONS[prefs.st]); } // back: pick the station up live again (not the backlog)
    wasRunning = run;
  }
  if (typeof addEventListener === 'function') {
    for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, () => { if (on || hiss) wake(); }, { capture: true, passive: true });
  }
  function setVolume() {
    const k = left();
    if (direct) direct.volume = useStream ? 1 : prefs.vol * k;
    if (vol) vol.gain.setTargetAtTime(prefs.vol * k, ac.currentTime, 0.05);
    if (hiss) hiss.g.gain.value = 0.12 * prefs.vol * radioAt(eye).gain;
    const note = $('rwVolNote');
    if (note) note.hidden = !(useStream && on && via === 'element');
  }
  function staticOn() {
    try {
      ctx();
      if (hiss) return;
      const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 3 : 1);
      const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.6;
      const g = ac.createGain(); g.gain.value = 0.12 * prefs.vol;
      src.connect(bp); bp.connect(g); g.connect(filt); src.start();
      hiss = { src, g };
    } catch { hiss = null; }
  }
  function staticOff() {
    if (!hiss) return;
    const h = hiss; hiss = null;
    try { h.g.gain.setTargetAtTime(0, ac.currentTime, 0.08); setTimeout(() => { try { h.src.stop(); } catch { /* gone */ } }, 400); } catch { /* gone */ }
  }

  /* what's on: the station's name comes up large under the top of the screen, then shrinks up into a small pill at
     the top and stays there while the radio plays (a tap on it brings up the dial); gone when the radio is off */
  let dockT = 0, goneT = 0, wakeT = 0;
  function showBanner(text, sub, quiet = false) {
    if (!nowEl) return;
    clearTimeout(dockT); clearTimeout(goneT);
    nowEl.querySelector('b').textContent = text; nowEl.querySelector('small').textContent = sub || '';
    const fresh = nowEl.hidden || nowEl.classList.contains('gone');
    nowEl.hidden = false; nowEl.classList.remove('gone');
    if (wheel && !wheel.hidden) { nowEl.classList.remove('intro', 'enter'); fitNow(); return; } // the dial is up: its own name flies up there when it closes
    if (quiet) { // on with a ride: the pill just fades in where it lives, no large name first
      nowEl.classList.remove('intro');
      if (fresh) { nowEl.classList.remove('enter'); void nowEl.offsetWidth; nowEl.classList.add('enter'); dockT = setTimeout(() => nowEl.classList.remove('enter'), 500); }
      fitNow();
      return;
    }
    if (fresh) { nowEl.classList.add('snap', 'intro', 'enter'); void nowEl.offsetWidth; nowEl.classList.remove('snap'); } // straight in, large
    else nowEl.classList.add('intro'); // already up there: it comes down large again, then goes back up
    fitNow();
    dockT = setTimeout(() => nowEl.classList.remove('intro', 'enter'), 2300);
  }
  /** the pill stays clear of the map on the left and the level and buttons on the right: as wide as the gap
   *  between them allows; where the gap is too narrow for the name (a small phone held upright) only the
   *  equaliser shows, in its place at the top; and only where even that won't fit, the whole pill goes just
   *  under the map. Measured on screen, so Settings › Interface size counts. */
  function fitNow() {
    if (!nowEl || nowEl.hidden) return;
    // measured against the map itself (round or folded), not what hangs under it (health, buffs), so the pill
    // doesn't drop down when those come and go
    const map = [$('radar'), $('radarMini')].map((e) => e && e.getBoundingClientRect()).find((r) => r && r.width > 0);
    const st = $('stats');
    const L = map ? map.right : 0, R = st ? innerWidth - st.getBoundingClientRect().left : 0;
    const room = innerWidth - 2 * (Math.max(L, R) + 8);
    const mode = nowMode(room, !!map);
    nowEl.classList.toggle('eq-only', mode === 'eq');
    if (mode === 'eq') nowEl.setAttribute('aria-label', nowEl.querySelector('b').textContent); else nowEl.removeAttribute('aria-label');
    if (mode === 'full') { nowEl.style.maxWidth = Math.min(320, Math.max(104, room)) + 'px'; nowEl.style.top = ''; }
    else if (mode === 'eq') { nowEl.style.maxWidth = Math.min(320, innerWidth - 2 * (R + 10)) + 'px'; nowEl.style.top = ''; } // (wide enough for the large name as it comes in)
    else { nowEl.style.maxWidth = Math.min(320, innerWidth - 2 * (R + 10)) + 'px'; nowEl.style.top = Math.round(map.bottom + 8) + 'px'; }
  }
  addEventListener('resize', fitNow);
  let fitT = 0;
  function hideNow() {
    if (!nowEl || nowEl.hidden) return;
    clearTimeout(dockT); clearTimeout(goneT);
    nowEl.classList.add('gone');
    goneT = setTimeout(() => { if (!on) { nowEl.hidden = true; nowEl.classList.remove('gone', 'intro', 'enter'); } }, 400);
  }
  const label = (s) => `${tt(s.genre)} · ${tt(s.where)}`;

  function tune(i, fromRide = false) {
    if (!direct) return;
    i = ((i % STATIONS.length) + STATIONS.length) % STATIONS.length;
    if (!fromRide) { prefs.st = i; prefs.on = true; keep(); } // a choice you made is kept; a ride just plays the one you had
    const s = STATIONS[i];
    on = true; byRide = fromRide; status = 'tuning'; tuneT = performance.now();
    staticOn();
    play(s);
    showBanner(s.name, label(s), fromRide);
    render(); onState();
  }
  const quietElement = () => { if (direct && direct.getAttribute('src')) { direct.pause(); direct.removeAttribute('src'); direct.load(); } };
  function play(s) {
    if (stream) stream.stop();
    if (useStream && !noStream.has(s.id)) { // read and decode it here: the volume is ours
      via = 'stream'; quietElement();
      const c = ctx();
      stream.play(urlOf(s), {
        ctx: c, out: vol,
        onPlaying: () => { if (on && STATIONS[prefs.st] === s) { retries = 0; status = 'on'; staticOff(); render(); onState(); } },
        onFail: (why, left = 0) => {
          if (!on || STATIONS[prefs.st] !== s) return;
          if (why === 'ended' && retries < 3) { // it hung up: let what came play out, then call again
            retries++;
            setTimeout(() => { if (on && STATIONS[prefs.st] === s) { tuneT = performance.now(); status = 'tuning'; staticOn(); render(); play(s); } }, Math.max(800, left * 1000 - 300));
            return;
          }
          noStream.add(s.id); play(s); // won't be read here: the plain player (at the phone's volume)
        },
      });
      setVolume();
      return;
    }
    via = 'element';
    direct.src = urlOf(s);
    setVolume();
    const p = direct.play();
    if (p && p.catch) p.catch(() => { if (STATIONS[prefs.st] === s && via === 'element') failed(); });
  }
  function failed() {
    status = 'fail'; staticOff();
    if (stream) stream.stop();
    showBanner(STATIONS[prefs.st].name, tt('No signal · try another station'));
    render(); onState();
  }
  function off(fromRide = false) {
    if (!direct || !on) return;
    on = false; byRide = false; status = 'off'; staticOff();
    if (stream) stream.stop();
    quietElement();
    if (!fromRide) { prefs.on = false; keep(); }
    hideNow();
    render(); onState();
  }
  if (direct) {
    direct.addEventListener('playing', () => { if (on && via === 'element') { status = 'on'; staticOff(); render(); onState(); } });
    direct.addEventListener('error', () => { if (on && via === 'element' && direct.getAttribute('src')) failed(); });
    direct.addEventListener('stalled', () => { if (on && via === 'element' && status === 'on') { status = 'tuning'; staticOn(); render(); } });
  }

  /* the wheel (GTA-style): every station round a dial, Off among them, each written as its kind of music along a
     spoke. Drag round the dial and the ring turns with your finger; the one that comes round to the marker on the
     right lifts, and letting go tunes it (the ring clicks into place). A scroll or the arrow keys turn it a notch at
     a time. The words on the left half turn over so none is ever upside down. */
  const SLOTS = STATIONS.length + 1; // 0 is Off
  const STEP = 360 / SLOTS;
  // the ring turns; the spoke that comes round to the marker on the right (0°) is the one picked
  let pick = 0, rot = 0;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function build() {
    const ring = $('rwRing');
    ring.innerHTML = Array.from({ length: SLOTS }, (_, k) => {
      const s = k ? STATIONS[k - 1] : null;
      return `<span class="rw-st${s ? '' : ' off'}" data-slot="${k}" style="--a:${(k * STEP).toFixed(3)}deg"><span>${esc(s ? tt(s.genre) : tt('Off'))}</span></span>`;
    }).join('');
  }
  const slotOfRot = (r) => ((Math.round(-r / STEP) % SLOTS) + SLOTS) % SLOTS;
  function turnTo(r) {
    rot = r;
    $('rwDial').style.setProperty('--rot', rot + 'deg');
    // the words on the left half turn over (read from the rim in), so none is ever upside down
    for (const b of spokes) {
      const a = ((+b.dataset.slot * STEP + rot) % 360 + 360) % 360, flip = a > 90 && a < 270;
      if (flip !== b._flip) { b._flip = flip; b.classList.toggle('flip', flip); }
    }
    const k = slotOfRot(rot);
    if (k === pick && $('rwName').dataset.k === String(k)) return;
    pick = k; $('rwName').dataset.k = String(k);
    for (const b of spokes) b.classList.toggle('pick', +b.dataset.slot === pick);
    const s = pick ? STATIONS[pick - 1] : null;
    $('rwName').textContent = s ? s.name : tt('Radio off');
    $('rwSub').textContent = s ? label(s) : '';
    $('rwDial').setAttribute('aria-label', s ? `${s.name} · ${label(s)}` : tt('Radio is off'));
    if (dragging && navigator.vibrate) navigator.vibrate(4); // a click for each notch
  }
  /** turn the ring the short way round until slot k sits under the marker */
  function point(k) {
    let r = -k * STEP;
    while (r - rot > 180) r -= 360;
    while (r - rot < -180) r += 360;
    turnTo(r);
  }
  function choose(slot) { if (slot === 0) off(); else if (!on || slot - 1 !== prefs.st || status === 'fail') tune(slot - 1); }
  function render() {
    for (const b of spokes) b.classList.toggle('now', on ? +b.dataset.slot === prefs.st + 1 : +b.dataset.slot === 0);
    if (!wheel.hidden && !dragging) point(on ? prefs.st + 1 : 0);
    $('rwState').className = 'rw-state ' + (!on ? 'off' : status);
    if (nowEl) { nowEl.querySelector('.rw-state').className = 'rw-state ' + (!on ? 'off' : status); if (!on) hideNow(); }
    $('rwVol').value = Math.round(prefs.vol * 100);
    setVolume();
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  function open(v) {
    const closing = !v && !wheel.hidden;
    const from = closing && on && nowEl ? $('rwName').getBoundingClientRect() : null;
    wheel.hidden = !v; btn.setAttribute('aria-expanded', String(v));
    if (v) { render(); point(on ? prefs.st + 1 : 0); }
    if (from && from.width) flyName(from);
  }
  /* the dial closes: the station's name in its middle flies up and shrinks into the pill at the top (rather than a
     second, large name coming up there) — a stand-in of it moves across, and the pill's own name takes over */
  let flight = null;
  function flyName(r0) {
    if (flight) { flight.remove(); flight = null; }
    const src = $('rwName'), cs = getComputedStyle(src);
    clearTimeout(dockT); clearTimeout(goneT);
    nowEl.hidden = false; nowEl.classList.remove('intro', 'enter', 'gone', 'snap');
    fitNow();
    const name = nowEl.querySelector('b'), r1 = name.getBoundingClientRect();
    if (!r1.width || typeof Element.prototype.animate !== 'function') return;
    const ghost = document.createElement('div');
    ghost.className = 'rn-fly'; ghost.textContent = src.textContent;
    Object.assign(ghost.style, { left: r0.left + 'px', top: r0.top + 'px', width: r0.width + 'px', font: cs.font, textTransform: cs.textTransform, letterSpacing: cs.letterSpacing });
    document.body.appendChild(ghost);
    flight = ghost;
    nowEl.classList.add('arrive');
    const dx = r1.left + r1.width / 2 - (r0.left + r0.width / 2), dy = r1.top + r1.height / 2 - (r0.top + r0.height / 2);
    const k = Math.max(0.2, Math.min(r1.width / r0.width, r1.height / r0.height) * 1.05);
    const a = ghost.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: 1, offset: 0.82 },
      { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: 0 },
    ], { duration: 720, easing: 'cubic-bezier(.3,.7,.2,1)' });
    const land = setTimeout(() => nowEl.classList.remove('arrive'), 560); // the pill's name fades in as the flying one fades out
    const done = () => { clearTimeout(land); ghost.remove(); if (flight === ghost) flight = null; nowEl.classList.remove('arrive'); };
    a.onfinish = done; a.oncancel = done;
  }
  let dragging = false, wheelT = 0, grab = 0, grabRot = 0, spokes = [];
  if (wheel) {
    build();
    spokes = [...wheel.querySelectorAll('[data-slot]')];
    const dial = $('rwDial');
    const angleAt = (e) => {
      const r = dial.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      return { deg: Math.atan2(dy, dx) * 180 / Math.PI, far: Math.hypot(dx, dy) > r.width * 0.16 };
    };
    let down = null; // where the finger went down: a touch that hardly moves is a tap on a spoke
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const h = angleAt(e); if (!h.far) return; // the middle is just the name
      dragging = true; dial.classList.add('drag'); dial.classList.remove('glide'); dial.setPointerCapture(e.pointerId);
      grab = h.deg; grabRot = rot;
      down = { x: e.clientX, y: e.clientY, deg: h.deg, moved: false };
    });
    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      if (down && !down.moved) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) return; down.moved = true; }
      let d = angleAt(e).deg - grab; // the ring turns with your finger, round and round
      while (d > 180) { d -= 360; grab += 360; }
      while (d < -180) { d += 360; grab -= 360; }
      turnTo(grabRot + d);
    });
    let glideT = 0;
    const release = () => {
      if (!dragging) return;
      dragging = false; dial.classList.remove('drag');
      if (down && !down.moved) { // a tap on a spoke: the ring turns round until that one is at the marker, and it plays
        const k = ((Math.round((down.deg - rot) / STEP) % SLOTS) + SLOTS) % SLOTS;
        down = null;
        dial.classList.add('glide'); clearTimeout(glideT); glideT = setTimeout(() => dial.classList.remove('glide'), 650);
        point(k);
        choose(k);
        return;
      }
      down = null;
      turnTo(-Math.round(-rot / STEP) * STEP); // it clicks into place
      choose(pick);
    };
    dial.addEventListener('pointerup', release);
    dial.addEventListener('pointercancel', release);
    const notch = (n) => {
      turnTo(-(Math.round(-rot / STEP) + n) * STEP);
      clearTimeout(wheelT); wheelT = setTimeout(() => choose(pick), 450);
    };
    dial.addEventListener('wheel', (e) => { e.preventDefault(); notch(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    dial.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowRight' || e.code === 'ArrowDown') { notch(1); e.preventDefault(); }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') { notch(-1); e.preventDefault(); }
    });
    $('rwClose').addEventListener('click', (e) => { e.stopPropagation(); open(false); });
    $('rwVol').addEventListener('input', (e) => { prefs.vol = +e.target.value / 100; keep(); setVolume(); });
    wheel.addEventListener('pointerdown', (e) => { if (e.target === wheel) open(false); });
    btn.addEventListener('click', (e) => { e.stopPropagation(); open(wheel.hidden); });
    if (nowEl) nowEl.addEventListener('click', (e) => { e.stopPropagation(); open(true); }); // the pill at the top: the dial
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyT' && !e.repeat && !document.body.classList.contains('scoped')) open(wheel.hidden);
      if (e.code === 'Period' && on) tune(prefs.st + 1);
      if (e.code === 'Comma' && on) tune(prefs.st - 1);
    });
  }

  return {
    STATIONS,
    /** the settings screen is open: the radio sounds as if from the next room (quieter, the highs gone) */
    muffle(v) {
      if (muffled === !!v) return;
      muffled = !!v;
      setVolume();
      if (filt && ac) { const t = ac.currentTime; filt.frequency.cancelScheduledValues(t); filt.frequency.setTargetAtTime(cut(), t, muffled ? 0.06 : 0.12); }
    },
    /** the ears are d m under the sea (0: over it): duller and softer the deeper (deepSound.js). A station played the plain way only gets softer */
    sea(d) {
      const to = Math.max(0, +d || 0), cross = to > 0 !== eye > 0; if (!cross && Math.abs(to - eye) < 0.15) return; eye = to;
      setVolume(); if (filt && ac) { const t = ac.currentTime, k = cross ? 0.045 : 0.2; filt.frequency.setTargetAtTime(cut(), t, k); filt2.frequency.setTargetAtTime(radioAt(eye).hz, t, k); }
    },
    get on() { return on; },
    get station() { return STATIONS[prefs.st]; },
    get status() { return status; },
    open, tune, off,
    get isOpen() { return wheel && !wheel.hidden; },
    get prefs() { return { ...prefs }; },
    /** you got on a ride: on comes the station you had (GTA-style) */
    rideOn() { if (prefs.ride && !on) tune(prefs.st, true); },
    /** you got down: the radio goes off with the ride */
    rideOff() { off(true); },
    /** how it plays here: 'stream' (decoded here, our volume) or 'element' (the plain player) — testing aid */
    get via() { return via; },
    get decodes() { return useStream; },
    /** the audio context's state ('running', 'suspended', 'interrupted' …) — testing aid */
    get ctxState() { return ac ? ac.state : 'none'; },
    /** testing aid: the system takes the sound away for a moment */
    debugSuspend() { if (ac) ac.suspend(); },
    /** stalled too long: say so (a stream that never answers fires no error) */
    update() {
      if (on && status === 'tuning' && performance.now() - tuneT > 9000) failed();
      if (ac && (on || hiss) && ++wakeT > 60) { wakeT = 0; wake(); }
      watchCtx();
      if (++fitT > 30) { fitT = 0; fitNow(); } // the map folds and unfolds, the level grows: keep clear of them
    },
  };
}
