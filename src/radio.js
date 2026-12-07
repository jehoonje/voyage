// The radio: twenty real stations from round the world, one for each kind of music, picked on a wheel the way you
// pick a station in a car in GTA. It comes on by itself when you get on a ride (and goes off when you get down, if
// that is what turned it on); on foot you can turn it on from its button. Tuning hisses with static until the
// station's stream comes in; a station that won't answer says so and you can turn the dial on.
//
// The streams are the stations' own free public streams (https, played by an <audio> element — no API, no key).
// The last station, the volume and whether rides turn it on are kept on this device.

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
  let prefs = { st: 0, vol: 0.7, ride: true, on: false };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* defaults */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* not kept */ } };

  const audio = typeof Audio !== 'undefined' ? new Audio() : null;
  if (audio) { audio.preload = 'none'; audio.volume = prefs.vol; }
  let on = false, byRide = false, status = 'off', tuneT = 0;

  /* static while tuning: filtered noise, a little crackle */
  let ac = null, hiss = null;
  function staticOn() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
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
    if (!audio) return;
    i = ((i % STATIONS.length) + STATIONS.length) % STATIONS.length;
    prefs.st = i; prefs.on = true; keep();
    const s = STATIONS[i];
    on = true; byRide = fromRide; status = 'tuning'; tuneT = performance.now();
    staticOn();
    audio.src = s.url;
    audio.volume = prefs.vol;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { if (STATIONS[prefs.st] === s) failed(); });
    showBanner(s.name, label(s));
    render(); onState();
  }
  function failed() {
    status = 'fail'; staticOff();
    showBanner(STATIONS[prefs.st].name, tt('No signal · try another station'));
    render(); onState();
  }
  function off(fromRide = false) {
    if (!audio) return;
    if (fromRide && !byRide) return; // you turned it on yourself: getting down from a ride leaves it playing
    on = false; byRide = false; status = 'off'; staticOff();
    audio.pause(); audio.removeAttribute('src'); audio.load();
    if (!fromRide) { prefs.on = false; keep(); }
    showBanner(tt('Radio is off'), '');
    render(); onState();
  }
  if (audio) {
    audio.addEventListener('playing', () => { if (on) { status = 'on'; staticOff(); render(); onState(); } });
    audio.addEventListener('error', () => { if (on) failed(); });
    audio.addEventListener('stalled', () => { if (on && status === 'on') { status = 'tuning'; staticOn(); render(); } });
  }

  /* the wheel: the stations round a ring, Off in the middle */
  function build() {
    const ring = $('rwRing'), n = STATIONS.length;
    ring.innerHTML = STATIONS.map((s, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      return `<button type="button" class="rw-st" data-st="${i}" style="--x:${Math.cos(a).toFixed(3)};--y:${Math.sin(a).toFixed(3)};--h:${s.hue}" aria-label="${s.name}">`
        + `<i>${tt(s.genre)}</i></button>`;
    }).join('');
    for (const b of ring.querySelectorAll('[data-st]')) {
      b.addEventListener('pointerenter', () => peek(+b.dataset.st));
      b.addEventListener('click', (e) => { e.stopPropagation(); tune(+b.dataset.st); });
    }
  }
  function peek(i) {
    const s = i < 0 ? null : STATIONS[i];
    $('rwName').textContent = s ? s.name : tt('Radio is off');
    $('rwSub').textContent = s ? label(s) : tt('Pick a station');
  }
  function render() {
    for (const b of wheel.querySelectorAll('[data-st]')) b.classList.toggle('now', on && +b.dataset.st === prefs.st);
    $('rwOff').classList.toggle('now', !on);
    peek(on ? prefs.st : -1);
    $('rwState').textContent = !on ? '' : status === 'tuning' ? tt('Tuning…') : status === 'fail' ? tt('No signal') : tt('On air');
    $('rwVol').value = Math.round(prefs.vol * 100);
    $('rwRide').checked = prefs.ride;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  function open(v) {
    wheel.hidden = !v; btn.setAttribute('aria-expanded', String(v));
    if (v) render();
  }
  if (wheel) {
    build();
    $('rwOff').addEventListener('click', (e) => { e.stopPropagation(); off(); });
    $('rwClose').addEventListener('click', (e) => { e.stopPropagation(); open(false); });
    $('rwPrev').addEventListener('click', (e) => { e.stopPropagation(); tune(prefs.st - 1); });
    $('rwNext').addEventListener('click', (e) => { e.stopPropagation(); tune(prefs.st + 1); });
    $('rwVol').addEventListener('input', (e) => {
      prefs.vol = +e.target.value / 100; keep();
      if (audio) audio.volume = prefs.vol;
      if (hiss) hiss.g.gain.value = 0.12 * prefs.vol;
    });
    $('rwRide').addEventListener('change', (e) => { prefs.ride = e.target.checked; keep(); });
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
    /** you got on a ride: on comes the station you had (GTA-style), unless you turned that off */
    rideOn() { if (prefs.ride && !on) tune(prefs.st, true); },
    /** you got down: the ride's radio goes off with it */
    rideOff() { off(true); },
    /** stalled too long: say so (a stream that never answers fires no error) */
    update() { if (on && status === 'tuning' && performance.now() - tuneT > 9000) failed(); },
  };
}
