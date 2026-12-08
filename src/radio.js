// The radio: twenty real stations from round the world, one for each kind of music, picked on a dial the way you
// pick a station in a car in GTA — each station a badge with a little picture of its music round the wheel, Off at
// the top; drag round it and let go. It comes on by itself when you get on a ride and goes off when you get down;
// on foot you can turn it on from its button. Tuning hisses with static until the station's stream comes in; a
// station that won't answer says so and you can turn the dial on.
//
// The streams are the stations' own free public streams (https, played by an <audio> element — no API, no key).
// Until you choose: the indie station at a fifth of full volume. What you choose is kept on this device.

export const STATIONS = [
  { id: 'groove', name: 'Groove Salad', genre: 'Chill', where: 'USA', url: 'https://ice1.somafm.com/groovesalad-128-mp3', hue: 160 },
  { id: 'slowfocus', name: 'NTS Slow Focus', genre: 'Ambient', where: 'UK', url: 'https://stream-mixtape-geo.ntslive.net/mixtape', hue: 200 },
  { id: 'cafedelmar', name: 'Café del Mar', genre: 'Balearic', where: 'Spain', url: 'https://streams.radio.co/se1a320b47/listen', hue: 30 },
  { id: 'secretagent', name: 'Secret Agent', genre: 'Lounge', where: 'USA', url: 'https://ice6.somafm.com/secretagent-128-mp3', hue: 280 },
  { id: 'fip', name: 'FIP', genre: 'Eclectic', where: 'France', url: 'https://icecast.radiofrance.fr/fip-midfi.mp3?id=radiofrance', hue: 330 },
  { id: 'current', name: 'The Current', genre: 'Indie', where: 'USA', url: 'https://current.stream.publicradio.org/current.mp3', hue: 15 },
  { id: 'paradise', name: 'Radio Paradise', genre: 'Rock & more', where: 'USA', url: 'https://stream.radioparadise.com/mp3-192', hue: 45 },
  { id: 'fiprock', name: 'FIP Rock', genre: 'Rock', where: 'France', url: 'https://icecast.radiofrance.fr/fiprock-midfi.mp3?id=radiofrance', hue: 0 },
  { id: 'metal', name: 'Metal Detector', genre: 'Metal', where: 'USA', url: 'https://ice1.somafm.com/metal-128-aac', hue: 350 },
  { id: 'jazz24', name: 'Jazz24', genre: 'Jazz', where: 'USA', url: 'https://knkx-live-a.edge.audiocdn.com/6285_256k', hue: 220 },
  { id: 'afrojazz', name: 'Jazz Radio Afro', genre: 'Afro jazz', where: 'France', url: 'https://jazz-radio-afro.ice.infomaniak.ch/jazz-radio-afro.mp3', hue: 25 },
  { id: 'fipgroove', name: 'FIP Groove', genre: 'Funk & soul', where: 'France', url: 'https://icecast.radiofrance.fr/fipgroove-midfi.mp3?id=radiofrance', hue: 300 },
  { id: 'hiphop', name: '90s90s Hip-Hop', genre: 'Hip-hop', where: 'Germany', url: 'https://streams.90s90s.de/hiphop/mp3-192', hue: 50 },
  { id: 'fipelectro', name: 'FIP Electro', genre: 'Electronic', where: 'France', url: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3?id=radiofrance', hue: 190 },
  { id: 'fipreggae', name: 'FIP Reggae', genre: 'Reggae', where: 'France', url: 'https://icecast.radiofrance.fr/fipreggae-midfi.mp3?id=radiofrance', hue: 110 },
  { id: 'fipworld', name: 'FIP World', genre: 'World', where: 'France', url: 'https://icecast.radiofrance.fr/fipworld-midfi.mp3?id=radiofrance', hue: 70 },
  { id: 'wfmt', name: 'WFMT', genre: 'Classical', where: 'USA', url: 'https://wfmt.streamguys1.com/main-source', hue: 240 },
  { id: 'folkalley', name: 'Folk Alley', genre: 'Folk', where: 'USA', url: 'https://freshgrass.streamguys1.com/folkalley-128mp3', hue: 90 },
  { id: 'jpop', name: 'LISTEN.moe', genre: 'J-pop', where: 'Japan', url: 'https://listen.moe/stream', hue: 320 },
  { id: 'kpop', name: 'LISTEN.moe K-pop', genre: 'K-pop', where: 'Japan', url: 'https://listen.moe/kpop/stream', hue: 260 },
];
const KEY = 'echo-radio';

export function createRadio({ tt = (s) => s, onState = () => {} } = {}) {
  const $ = (id) => document.getElementById(id);
  const wheel = $('radioWheel'), btn = $('radioBtn'), banner = $('radioBanner');
  // until you choose otherwise: the indie station, quietly (a fifth of full volume)
  let prefs = { st: Math.max(0, STATIONS.findIndex((s) => s.id === 'current')), vol: 0.2, ride: true, on: false };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* defaults */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* not kept */ } };

  /* Two players. On most devices an <audio> element's own volume works, and the radio is just that. On an
     iPhone it is fixed at full: there the stream goes through a WebAudio gain instead (the radio's 100% is the
     phone's own volume, whatever the earphones or speaker are set to). That needs the station to allow it
     (CORS); one that won't is played straight, at the phone's volume. */
  const hasAudio = typeof Audio !== 'undefined';
  const direct = hasAudio ? new Audio() : null, routed = hasAudio ? new Audio() : null;
  const volumeWorks = (() => { if (!direct) return true; const v = direct.volume; direct.volume = 0.5; const ok = Math.abs(direct.volume - 0.5) < 0.01; direct.volume = v; return ok; })();
  const noCors = new Set();
  let audio = direct, gain = null, routedReady = false;
  for (const el of [direct, routed]) if (el) { el.preload = 'none'; el.setAttribute('playsinline', ''); }
  if (routed) routed.crossOrigin = 'anonymous';
  let on = false, byRide = false, status = 'off', tuneT = 0;

  /* static while tuning: filtered noise, a little crackle */
  let ac = null, hiss = null;
  function ctx() {
    if (!ac) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ } // play through the silent switch, like a music app
      ac = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function route() { // the routed player, through the gain (once: an element can only be wired up one time)
    if (routedReady) return true;
    try {
      const c = ctx(); gain = c.createGain(); gain.gain.value = prefs.vol;
      c.createMediaElementSource(routed).connect(gain); gain.connect(c.destination);
      routedReady = true;
    } catch { routedReady = false; }
    return routedReady;
  }
  function setVolume() {
    if (direct) direct.volume = audio === direct && !volumeWorks ? 1 : prefs.vol;
    if (gain) gain.gain.setTargetAtTime(prefs.vol, ac.currentTime, 0.05);
    if (hiss) hiss.g.gain.value = 0.12 * prefs.vol;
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
      src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start();
      hiss = { src, g };
    } catch { hiss = null; }
  }
  function staticOff() {
    if (!hiss) return;
    const h = hiss; hiss = null;
    try { h.g.gain.setTargetAtTime(0, ac.currentTime, 0.08); setTimeout(() => { try { h.src.stop(); } catch { /* gone */ } }, 400); } catch { /* gone */ }
  }

  function showBanner(text, sub) {
    banner.querySelector('b').textContent = text; banner.querySelector('small').textContent = sub || '';
    banner.classList.remove('on'); void banner.offsetWidth; banner.classList.add('on');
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
    showBanner(s.name, label(s));
    render(); onState();
  }
  function play(s) {
    const viaGain = !volumeWorks && !noCors.has(s.id) && route();
    const el = viaGain ? routed : direct, other = viaGain ? direct : routed;
    if (other && other.src) { other.pause(); other.removeAttribute('src'); other.load(); }
    audio = el;
    el.src = s.url;
    setVolume();
    const p = el.play();
    if (p && p.catch) p.catch(() => { if (STATIONS[prefs.st] === s && audio === el) failed(); });
  }
  function failed() {
    // through the gain, a station that doesn't allow it fails: try it once more, straight
    if (audio === routed && on && !noCors.has(STATIONS[prefs.st].id)) { noCors.add(STATIONS[prefs.st].id); play(STATIONS[prefs.st]); return; }
    status = 'fail'; staticOff();
    showBanner(STATIONS[prefs.st].name, tt('No signal · try another station'));
    render(); onState();
  }
  function off(fromRide = false) {
    if (!direct || !on) return;
    on = false; byRide = false; status = 'off'; staticOff();
    for (const el of [direct, routed]) if (el && el.getAttribute('src')) { el.pause(); el.removeAttribute('src'); el.load(); }
    if (!fromRide) { prefs.on = false; keep(); }
    showBanner(tt('Radio is off'), '');
    render(); onState();
  }
  for (const el of [direct, routed]) {
    if (!el) continue;
    el.addEventListener('playing', () => { if (on && el === audio) { status = 'on'; staticOff(); render(); onState(); } });
    el.addEventListener('error', () => { if (on && el === audio && el.getAttribute('src')) failed(); });
    el.addEventListener('stalled', () => { if (on && el === audio && status === 'on') { status = 'tuning'; staticOn(); render(); } });
  }

  /* the wheel (GTA-style): every station as a badge round a dial, Off among them. Drag round the dial and the ring
     of badges turns with your finger; the one that comes under the marker at the top lifts, and letting go tunes it
     (the ring clicks into place). A scroll or the arrow keys turn it a notch at a time. Each badge is a little
     picture of its music, no words. */
  const SLOTS = STATIONS.length + 1; // 0 is Off
  const ICON = {
    Chill: '<path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z"/>',
    Ambient: '<path d="M3 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M3 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0" opacity=".55"/><path d="M3 7c2-3 4-3 6 0s4 3 6 0 4-3 6 0" opacity=".55"/>',
    Balearic: '<circle cx="12" cy="10" r="4"/><path d="M12 2.5v1.5M5.6 5.6l1 1M18.4 5.6l-1 1M3 17c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M5 21c1.6-1 3.4-1 5 0s3.4 1 5 0 3.4-1 4 0"/>',
    Lounge: '<path d="M5 4h14l-7 8z"/><path d="M12 12v8M8 20h8M15 4l3-2"/>',
    Eclectic: '<path d="M12 3l2.3 5.6 6 .5-4.6 3.9 1.4 5.9L12 15.8 6.9 18.9l1.4-5.9L3.7 9.1l6-.5z"/>',
    Indie: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/><path d="M10.5 12h3M7 18l2-3h6l2 3"/>',
    'Rock & more': '<path d="M13 2L5 13h6l-1 9 8-12h-6z"/>',
    Rock: '<path d="M14 3l4 4-6 6"/><path d="M12 13l-1.5-1.5c-2-2-5-1-5.5 1.5-.3 1.5-2 2-2 4 0 2.5 2.5 4.5 5 4 2-.4 2.5-2 4-2.3 2.5-.5 3.5-3.5 1.5-5.5z"/><circle cx="8.5" cy="16" r="1.3"/>',
    Metal: '<path d="M12 21c-4 0-7-2.6-7-6.5 0-3 2-5 3-7 .4 2 1.5 3 2.5 3.4C10 7 11.5 4.5 14 3c-.5 3 1 4.5 2.5 6.5 1.2 1.5 2.5 3 2.5 5 0 3.9-3 6.5-7 6.5z"/>',
    Jazz: '<path d="M3 9.5h3.5l2-1h6l6-4.5v14l-6-4.5h-6l-2-1H3z"/><path d="M10 13.5v3.5M12.5 13.5v3.5M15 13.5v3.5"/>',
    'Afro jazz': '<path d="M5 4h14c0 3-3 5-5 6v1c2 1 3 4 3 9H7c0-5 1-8 3-9v-1C8 9 5 7 5 4z"/><path d="M5 4c3 1.3 11 1.3 14 0M9 15l6 0"/>',
    'Funk & soul': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 6.5a5.5 5.5 0 0 1 5.5 5.5" opacity=".6"/>',
    'Hip-hop': '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/>',
    Electronic: '<path d="M2 12h3l2-6 3 12 3-14 3 12 2-4h4"/>',
    Reggae: '<path d="M12 21V11"/><path d="M12 11c-1-4-4-6-8-6 1 3 4 5 8 6zM12 11c1-4 4-6 8-6-1 3-4 5-8 6zM12 11c-2-3-2-6 0-8 2 2 2 5 0 8z"/>',
    World: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.5 3.8 5.5 3.8 9S14.6 18.5 12 21c-2.6-2.5-3.8-5.5-3.8-9S9.4 5.5 12 3z"/>',
    Classical: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.5"/><circle cx="17" cy="16" r="2.5"/>',
    Folk: '<circle cx="9" cy="16" r="4.5"/><circle cx="9" cy="16" r="1.3"/><path d="M12 12.5L19 5.5M17.5 3.5l3 3"/>',
    'J-pop': '<path d="M12 12c-1.5-2.5-1.5-5 0-7 1.5 2 1.5 4.5 0 7zM12 12c2-2 4.5-2.7 7-2-.8 2.4-3.3 3-7 2zM12 12c2.6.8 4 3 4 5.7-2.6.2-4-2-4-5.7zM12 12c0 3.7-1.4 5.9-4 5.7 0-2.7 1.4-4.9 4-5.7zM12 12c-3.7 1-6.2.4-7-2 2.5-.7 5 0 7 2z"/>',
    'K-pop': '<path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.6 12 20 12 20z"/><path d="M9 4.5l1 1.5M15 4.5l-1 1.5M12 3v2"/>',
  };
  const POWER = '<path d="M12 3v8"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/>';
  const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
  const STEP = 360 / SLOTS;
  const angleOf = (slot) => (slot / SLOTS) * Math.PI * 2 - Math.PI / 2;
  // the ring turns; the badge that comes round under the marker at the top is the one picked
  let pick = 0, rot = 0;
  function build() {
    const ring = $('rwRing');
    ring.innerHTML = Array.from({ length: SLOTS }, (_, k) => {
      const a = angleOf(k), s = k ? STATIONS[k - 1] : null;
      return `<span class="rw-st${s ? '' : ' off'}" data-slot="${k}" style="--x:${Math.cos(a).toFixed(3)};--y:${Math.sin(a).toFixed(3)}">`
        + svg(s ? ICON[s.genre] || ICON.World : POWER) + '</span>';
    }).join('');
  }
  const slotOfRot = (r) => ((Math.round(-r / STEP) % SLOTS) + SLOTS) % SLOTS;
  function turnTo(r) {
    rot = r;
    $('rwDial').style.setProperty('--rot', rot + 'deg');
    const k = slotOfRot(rot);
    if (k === pick && $('rwName').dataset.k === String(k)) return;
    pick = k; $('rwName').dataset.k = String(k);
    for (const b of wheel.querySelectorAll('[data-slot]')) b.classList.toggle('pick', +b.dataset.slot === pick);
    const s = pick ? STATIONS[pick - 1] : null;
    $('rwName').textContent = s ? s.name : '';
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
    for (const b of wheel.querySelectorAll('[data-slot]')) b.classList.toggle('now', on ? +b.dataset.slot === prefs.st + 1 : +b.dataset.slot === 0);
    if (!wheel.hidden && !dragging) point(on ? prefs.st + 1 : 0);
    $('rwState').className = 'rw-state ' + (!on ? 'off' : status);
    $('rwVol').value = Math.round(prefs.vol * 100);
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  function open(v) {
    wheel.hidden = !v; btn.setAttribute('aria-expanded', String(v));
    if (v) { render(); point(on ? prefs.st + 1 : 0); }
  }
  let dragging = false, wheelT = 0, grab = 0, grabRot = 0;
  if (wheel) {
    build();
    const dial = $('rwDial');
    const angleAt = (e) => {
      const r = dial.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      return { deg: Math.atan2(dy, dx) * 180 / Math.PI, far: Math.hypot(dx, dy) > r.width * 0.16 };
    };
    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const h = angleAt(e); if (!h.far) return; // the middle is just the name
      dragging = true; dial.classList.add('drag'); dial.setPointerCapture(e.pointerId);
      grab = h.deg; grabRot = rot;
    });
    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      let d = angleAt(e).deg - grab; // the ring turns with your finger, round and round
      while (d > 180) { d -= 360; grab += 360; }
      while (d < -180) { d += 360; grab -= 360; }
      turnTo(grabRot + d);
    });
    const release = () => {
      if (!dragging) return;
      dragging = false; dial.classList.remove('drag');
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
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyT' && !e.repeat && !document.body.classList.contains('scoped')) open(wheel.hidden);
      if (e.code === 'Period' && on) tune(prefs.st + 1);
      if (e.code === 'Comma' && on) tune(prefs.st - 1);
    });
  }

  return {
    STATIONS,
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
    /** stalled too long: say so (a stream that never answers fires no error) */
    update() { if (on && status === 'tuning' && performance.now() - tuneT > 9000) failed(); },
  };
}
