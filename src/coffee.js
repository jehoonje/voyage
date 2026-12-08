// Hand-drip coffee at the campfire: a little game in three steps, played while you sit by a lit fire.
//
//   1. Heat    the kettle sits on the fire and the water warms; take it off between 90 and 96 °C
//   2. Bloom   hold to pour just enough to wet the grounds (about 40 g), then let it rest while it swells
//   3. Pour    hold to pour and move in small circles over the bed, keeping the water in the dripper inside the
//              green band, until the scale reads 250 g — not too fast (sour), not too slow (bitter)
//
// The cup is judged on all of it (one to three stars) and drunk: a little health, quicker feet, and steadier
// hands at the scope for a while. Drawn on a canvas in the HUD's own look; touch, mouse and keys all work.

const W = 400, H = 300;                         // the drawing's own units (scaled to fit the card)
const CONE = { x: 196, top: 96, bot: 168, mouth: 62, tip: 10 }; // the dripper: centre, rim, tip, half-widths
const SERVER = { x: 196, top: 172, bot: 246, w: 54 };
const KETTLE = { x: 318, y: 58 };
const T0 = 68, T_RISE = 7.5;                    // °C at the start; seconds to reach the boil
const BLOOM_G = [30, 50], BLOOM_WAIT = 5;       // grams to wet the bed; seconds (a compressed 30 s) to let it swell
const TARGET_G = 250, CAP_G = 120;              // the cup; what the dripper holds brim-full
const POUR_GPS = 7.5, DRAIN_GPS = 9;            // g/s poured while you hold; g/s through the bed when it is full
const BAND = [0.3, 0.82];                       // the water level to keep (fraction of the dripper)
const CLOCK = 4.2;                              // brew clock: game seconds per real second (3:00 ≈ 43 s)
const IDEAL = [150, 210];                       // brew time, game seconds

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// older Safari draws no rounded rectangles: a plain one will do there
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** onDone({ stars, notes: [..], effect }) when a cup is drunk; onClose() when the game is put away */
export function createCoffee({ tt = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s), onDone = () => {}, onClose = () => {} } = {}) {
  if (typeof document === 'undefined') return { open() {}, close() {}, get active() { return false; } };
  const root = document.createElement('div');
  root.id = 'coffee'; root.hidden = true;
  root.innerHTML = `<div class="cf-card" role="dialog" aria-label="${tt('Hand-drip coffee')}">
      <div class="cf-head"><b class="cf-title"></b><span class="cf-hint"></span></div>
      <canvas class="cf-cv" aria-hidden="true"></canvas>
      <div class="cf-foot"><span class="cf-steps"><i></i><i></i><i></i></span><button type="button" class="cf-act"></button></div>
      <div class="cf-done" hidden><div class="cf-stars"></div><b class="cf-taste"></b><small class="cf-eff"></small><button type="button" class="cf-drink"></button></div>
      <button type="button" class="cf-x close-x" aria-label="${tt('Close')}">✕</button>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const cv = $('.cf-cv'), g = cv.getContext('2d');

  let st = null, raf = 0, last = 0, pressing = false, aimX = 0.5, aimY = 0.5, prevAng = null, audio = null;

  function fresh() {
    return {
      step: 'heat', t: 0, temp: T0, tempOff: 0, boiled: 0, grams: 0, level: 0, bed: 0, bloomG: 0, waitT: 0,
      waitPoured: false, pourT: 0, brewT: 0, inBand: 0, circling: 0, pouringT: 0, overflow: 0, overflowNow: false,
      spin: 0, trail: [], drips: [], result: null,
    };
  }

  /* ---------- sound: water from a gooseneck, made here (filtered noise) ---------- */
  function water(on) {
    try {
      if (!audio) {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
        const gn = ac.createGain(); gn.gain.value = 0;
        src.connect(bp); bp.connect(gn); gn.connect(ac.destination); src.start();
        audio = { ac, gn, bp };
      }
      if (audio.ac.state === 'suspended') audio.ac.resume();
      audio.gn.gain.setTargetAtTime(on ? 0.07 : 0, audio.ac.currentTime, 0.06);
    } catch { audio = null; }
  }

  /* ---------- the steps ---------- */
  function say(title, hint, act = '') {
    $('.cf-title').textContent = tt(title); $('.cf-hint').textContent = tt(hint);
    const b = $('.cf-act'); b.hidden = !act; b.textContent = act ? tt(act) : '';
    const n = { heat: 0, bloom: 1, wait: 1, pour: 2, drain: 2, done: 3 }[st.step];
    root.querySelectorAll('.cf-steps i').forEach((el, i) => { el.classList.toggle('on', i === n); el.classList.toggle('past', i < n); });
  }
  function go(step) {
    st.step = step; st.t = 0;
    if (step === 'heat') say('Heat the water', 'Take the kettle off between 90 and 96 °C', 'Off the fire');
    else if (step === 'bloom') say('Bloom', 'Hold to pour · wet the grounds to about 40 g, then let go');
    else if (step === 'wait') say('Let it bloom', 'The grounds swell and breathe · wait');
    else if (step === 'pour') say('Pour', 'Hold and pour in small circles · keep the water in the green band · up to 250 g');
  }
  function takeOff() {
    if (st.step !== 'heat') return;
    st.tempOff = st.temp;
    go('bloom');
  }

  function judge() {
    const T = st.tempOff, notes = [];
    const tempS = T >= 90 && T <= 96 ? 1 : clamp(1 - (T < 90 ? 90 - T : T - 96) / 8, 0.3, 1);
    const bloomS = (st.bloomG >= BLOOM_G[0] && st.bloomG <= BLOOM_G[1] ? 1 : 0.6) * (st.waitPoured ? 0.7 : 1);
    const pt = Math.max(1, st.pourT - 1.5);
    const bandS = 0.35 + 0.65 * clamp(st.inBand / pt, 0, 1);
    const circS = 0.45 + 0.55 * clamp(st.circling / Math.max(1, st.pouringT), 0, 1);
    const wS = Math.abs(st.grams - TARGET_G) <= 12 ? 1 : 0.7;
    const time = st.brewT, timeS = time >= IDEAL[0] && time <= IDEAL[1] ? 1 : 0.72;
    let score = 0.18 * tempS + 0.14 * bloomS + 0.22 * bandS + 0.16 * circS + 0.14 * wS + 0.16 * timeS - 0.06 * Math.min(4, st.overflow);
    score = clamp(score, 0, 1);
    const stars = score >= 0.84 ? 3 : score >= 0.62 ? 2 : 1;
    const sour = time < IDEAL[0] || T < 88, bitter = time > IDEAL[1] || T > 97;
    if (sour && !bitter) notes.push('Bright and sour, a little thin');
    else if (bitter && !sour) notes.push('Bitter and heavy');
    else if (stars === 3) notes.push('Sweet, clean and balanced');
    else notes.push('A decent cup');
    if (circS < 0.7) notes.push('uneven — pour in circles');
    if (st.overflow) notes.push('it ran over the rim');
    const effect = [null, { hp: 10, speed: 0.05, steady: 0.2, secs: 180 }, { hp: 15, speed: 0.08, steady: 0.35, secs: 300 }, { hp: 20, speed: 0.1, steady: 0.5, secs: 480 }][stars];
    return { stars, score, notes, effect, temp: Math.round(T), time };
  }
  function finish() {
    pressing = false; water(false);
    st.step = 'done'; st.result = judge();
    const r = st.result;
    say('Your cup', `${r.temp} °C · ${mmss(r.time)} · ${Math.round(st.grams)} g`);
    $('.cf-stars').innerHTML = [1, 2, 3].map((k) => `<i class="${k <= r.stars ? 'on' : ''}">★</i>`).join('');
    $('.cf-taste').textContent = r.notes.map((n) => tt(n)).join(' · ');
    $('.cf-eff').textContent = tt('Health +{hp} · {s}% quicker · steadier aim for {m} min', { hp: r.effect.hp, s: Math.round(r.effect.speed * 100), m: Math.round(r.effect.secs / 60) });
    $('.cf-drink').textContent = tt('Drink it');
    $('.cf-done').hidden = false;
  }

  /* ---------- every frame ---------- */
  function step(dt) {
    st.t += dt;
    const pouring = pressing && (st.step === 'bloom' || st.step === 'pour' || st.step === 'wait');
    if (st.step === 'heat') {
      // it warms quickly at first, then creeps toward the boil
      st.temp = T0 + (100 - T0) * (1 - Math.exp(-st.t / (T_RISE * 0.42)));
      if (st.temp > 99.4) { st.boiled += dt; if (st.boiled > 1.6) { st.temp = 100; takeOff(); } }
    }
    if (st.step !== 'heat' && st.step !== 'done') {
      st.brewT += dt * CLOCK;
      st.temp = Math.max(80, st.temp - dt * 0.12);
    }
    // the water: in at the pour, out through the bed (faster the fuller it is)
    if (pouring && st.grams < TARGET_G + 30) {
      const g = POUR_GPS * dt;
      st.grams += g; st.level += g / CAP_G; st.pouringT += dt;
      if (st.step === 'wait') st.waitPoured = true;
    }
    if (st.step !== 'heat') {
      const out = Math.min(st.level, (DRAIN_GPS * st.level * (st.step === 'bloom' || st.step === 'wait' ? 0.15 : 1)) * dt / CAP_G);
      st.level -= out; st.bed = Math.min(1, st.bed + out * 3 + (pouring ? dt * 0.3 : 0));
      if (out > 0.0004 && Math.random() < 0.5) st.drips.push({ y: CONE.bot + 2, v: 40 + Math.random() * 30 });
    }
    if (st.level > 1) { st.level = 1; if (!st.overflowNow) { st.overflowNow = true; st.overflow++; } } else if (st.level < 0.9) st.overflowNow = false;
    // circles: how the pour point turns about the middle of the bed
    if (pouring) {
      const ang = Math.atan2(aimY - 0.5, aimX - 0.5), r = Math.hypot(aimX - 0.5, aimY - 0.5);
      if (prevAng !== null && r > 0.12) {
        let d = ang - prevAng; d = Math.atan2(Math.sin(d), Math.cos(d));
        st.spin = st.spin * 0.85 + Math.abs(d / Math.max(dt, 1e-3)) * 0.15;
      } else st.spin *= 0.9;
      prevAng = ang;
      if (st.step === 'pour' && st.spin > 1.6) st.circling += dt;
      st.trail.push([aimX, aimY]); if (st.trail.length > 26) st.trail.shift();
    } else { prevAng = null; st.spin *= 0.9; if (st.trail.length) st.trail.shift(); }

    if (st.step === 'bloom') {
      st.bloomG = st.grams;
      if (!pressing && st.grams >= 22) go('wait');
      else if (st.grams >= BLOOM_G[1] + 12) { pressing = false; water(false); go('wait'); }
    } else if (st.step === 'wait') {
      st.waitT += dt;
      if (st.waitT >= BLOOM_WAIT) go('pour');
    } else if (st.step === 'pour') {
      st.pourT += dt;
      if (st.pourT > 1.5 && st.level >= BAND[0] && st.level <= BAND[1]) st.inBand += dt;
      if (st.grams >= TARGET_G) { pressing = false; water(false); st.grams = Math.min(st.grams, TARGET_G + 4); st.step = 'drain'; st.t = 0; }
    } else if (st.step === 'drain') {
      if (st.level < 0.04 || st.t > 3) finish();
    }
    for (const d of st.drips) { d.v += 260 * dt; d.y += d.v * dt; }
    st.drips = st.drips.filter((d) => d.y < SERVER.bot - 8 - (SERVER.bot - SERVER.top - 14) * clamp((st.grams - st.level * CAP_G) / TARGET_G, 0, 1));
  }

  /* ---------- drawing ---------- */
  const INK = '#f2b53c', GREEN = '#7fd18a';
  function coneX(frac, side) { // the inner wall of the dripper at a height (0 = tip, 1 = rim)
    return CONE.x + side * (CONE.tip + (CONE.mouth - CONE.tip) * frac);
  }
  function draw() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const k = Math.min(cv.width / W, cv.height / H), ox = (cv.width - W * k) / 2, oy = (cv.height - H * k) / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(k, 0, 0, k, ox, oy);
    g.lineJoin = 'round'; g.lineCap = 'round';

    // the scale and its readout
    g.fillStyle = '#1b1b1b'; g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(SERVER.x - 92, SERVER.bot, 184, 16, 4); g.fill(); g.stroke();
    g.fillStyle = '#0c0c0c'; g.beginPath(); g.roundRect(SERVER.x + 34, SERVER.bot + 3, 52, 10, 2); g.fill();
    g.fillStyle = '#9ff0a4'; g.font = '700 9px ui-monospace, monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText(`${Math.round(st.grams)} g`, SERVER.x + 83, SERVER.bot + 8.5);

    // the glass server with the coffee in it
    const brewed = clamp((st.grams - st.level * CAP_G) / TARGET_G, 0, 1);
    const sh = SERVER.bot - SERVER.top - 14, fill = sh * brewed;
    g.save();
    g.beginPath(); g.roundRect(SERVER.x - SERVER.w, SERVER.top + 8, SERVER.w * 2, SERVER.bot - SERVER.top - 8, [6, 6, 14, 14]); g.clip();
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(SERVER.x - SERVER.w, SERVER.top, SERVER.w * 2, 200);
    const cg = g.createLinearGradient(0, SERVER.bot - fill, 0, SERVER.bot);
    cg.addColorStop(0, '#6b3a1c'); cg.addColorStop(1, '#2a140a');
    g.fillStyle = cg; g.fillRect(SERVER.x - SERVER.w, SERVER.bot - fill - 2, SERVER.w * 2, fill + 4);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(SERVER.x - SERVER.w, SERVER.top + 8, SERVER.w * 2, SERVER.bot - SERVER.top - 8, [6, 6, 14, 14]); g.stroke();
    // the target line on the glass
    const ty = SERVER.bot - sh;
    g.strokeStyle = INK; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(SERVER.x - SERVER.w + 4, ty); g.lineTo(SERVER.x + SERVER.w - 4, ty); g.stroke(); g.setLineDash([]);
    g.fillStyle = INK; g.font = '700 8px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(`${TARGET_G} g`, SERVER.x + SERVER.w + 5, ty);
    // drips
    g.fillStyle = '#5a2e14';
    for (const d of st.drips) { g.beginPath(); g.ellipse(CONE.x, d.y, 1.6, 2.6, 0, 0, Math.PI * 2); g.fill(); }

    // the dripper: the green band, the water, the swelling bed of grounds, the paper
    const lv = (f) => CONE.bot - (CONE.bot - CONE.top) * f;
    const band = (f0, f1, style) => {
      g.fillStyle = style; g.beginPath();
      g.moveTo(coneX(f0, -1), lv(f0)); g.lineTo(coneX(f1, -1), lv(f1)); g.lineTo(coneX(f1, 1), lv(f1)); g.lineTo(coneX(f0, 1), lv(f0)); g.closePath(); g.fill();
    };
    band(0, 1, 'rgba(255,255,255,.05)');
    if (st.step === 'pour' || st.step === 'drain') band(BAND[0], BAND[1], 'rgba(127,209,138,.16)');
    const bedTop = 0.18 + 0.1 * st.bed + (st.step === 'wait' ? Math.sin(st.t * 3) * 0.015 : 0);
    band(0, bedTop, '#4a2a16');
    if (st.bed > 0.05) { g.fillStyle = 'rgba(214,170,110,.55)'; for (let i = 0; i < 7; i++) { const fx = (i / 6 - 0.5) * 0.9; g.beginPath(); g.arc(CONE.x + fx * (coneX(bedTop, 1) - CONE.x), lv(bedTop) + 1, 1.3, 0, Math.PI * 2); g.fill(); } }
    const lvl = Math.max(bedTop, bedTop + (1 - bedTop) * st.level);
    if (st.level > 0.01) band(bedTop, lvl, st.overflowNow ? 'rgba(214,120,90,.65)' : 'rgba(150,95,55,.6)');
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(coneX(1, -1) - 4, CONE.top); g.lineTo(coneX(0, -1), CONE.bot); g.lineTo(coneX(0, 1), CONE.bot); g.lineTo(coneX(1, 1) + 4, CONE.top); g.stroke();
    g.beginPath(); g.moveTo(CONE.x - 18, CONE.bot); g.lineTo(CONE.x - 26, CONE.bot + 6); g.lineTo(CONE.x + 26, CONE.bot + 6); g.lineTo(CONE.x + 18, CONE.bot); g.stroke();
    if (st.step === 'pour' || st.step === 'drain') { // the band's edges
      g.strokeStyle = GREEN; g.lineWidth = 1.4;
      for (const f of BAND) { g.beginPath(); g.moveTo(coneX(f, -1) + 2, lv(f)); g.lineTo(coneX(f, 1) - 2, lv(f)); g.stroke(); }
    }

    // where you pour, and the trail of your circles
    const px = CONE.x + (aimX - 0.5) * 2 * (CONE.mouth - 12), pz = (aimY - 0.5) * 14;
    const surf = lv(lvl) + pz * 0.3;
    if (st.trail.length > 1) {
      g.strokeStyle = 'rgba(242,181,60,.35)'; g.lineWidth = 1.5; g.beginPath();
      st.trail.forEach(([x, y], i) => { const sx = CONE.x + (x - 0.5) * 2 * (CONE.mouth - 12), sy = CONE.top - 8 + (y - 0.5) * 14; if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
      g.stroke();
    }

    // the kettle: on the fire while it heats, then held over the dripper, tipping as it pours
    const pouring = pressing && st.step !== 'heat' && st.step !== 'done' && st.step !== 'drain';
    const kx = st.step === 'heat' ? 92 : px + 64, ky = st.step === 'heat' ? 214 : CONE.top - 46;
    const tilt = st.step === 'heat' ? 0 : pouring ? -0.5 : -0.12;
    g.save(); g.translate(kx, ky); g.rotate(tilt);
    g.fillStyle = '#d9dcdf'; g.strokeStyle = '#0a0a0a'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(-22, -18, 44, 34, [8, 8, 6, 6]); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-20, -4); g.quadraticCurveTo(-46, 0, -58, -26); g.lineWidth = 5; g.strokeStyle = '#0a0a0a'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#d9dcdf'; g.stroke(); // the gooseneck
    g.lineWidth = 2; g.strokeStyle = '#0a0a0a'; g.beginPath(); g.moveTo(18, -12); g.quadraticCurveTo(36, -6, 26, 12); g.stroke(); // handle
    g.fillStyle = '#0a0a0a'; g.fillRect(-6, -24, 12, 6);
    g.restore();
    const spout = { x: kx + Math.cos(tilt) * -58 - Math.sin(tilt) * -26, y: ky + Math.sin(tilt) * -58 + Math.cos(tilt) * -26 };
    if (pouring) { // the stream, thin and bending down onto the bed
      g.strokeStyle = 'rgba(200,225,240,.85)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(spout.x, spout.y); g.quadraticCurveTo(spout.x - 6, (spout.y + surf) / 2, px, surf); g.stroke();
      g.fillStyle = 'rgba(200,225,240,.5)'; g.beginPath(); g.ellipse(px, surf, 5, 1.8, 0, 0, Math.PI * 2); g.fill();
    }
    if (st.step === 'heat') { // the fire under the kettle, and steam once it is hot
      const fl = 0.8 + Math.sin(st.t * 18) * 0.2;
      g.fillStyle = '#e8731c'; g.beginPath(); g.moveTo(kx - 20, ky + 26); g.quadraticCurveTo(kx - 6, ky + 26 - 20 * fl, kx, ky + 18); g.quadraticCurveTo(kx + 8, ky + 26 - 24 * fl, kx + 20, ky + 26); g.fill();
      g.fillStyle = '#f7c64a'; g.beginPath(); g.moveTo(kx - 10, ky + 26); g.quadraticCurveTo(kx, ky + 26 - 14 * fl, kx + 10, ky + 26); g.fill();
      g.fillStyle = '#3a2614'; g.fillRect(kx - 26, ky + 26, 52, 5);
      if (st.temp > 85) { g.strokeStyle = `rgba(255,255,255,${(st.temp - 85) / 30})`; g.lineWidth = 2; for (let i = 0; i < 3; i++) { const sx = spout.x - 4 + i * 4, ph = st.t * 3 + i; g.beginPath(); g.moveTo(sx, spout.y - 4); g.quadraticCurveTo(sx + Math.sin(ph) * 6, spout.y - 16, sx, spout.y - 28); g.stroke(); } }
    }
    if (st.step === 'wait') { // a ring: how long it has rested
      const f = clamp(st.waitT / BLOOM_WAIT, 0, 1);
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 4; g.beginPath(); g.arc(CONE.x, CONE.top - 30, 14, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = INK; g.beginPath(); g.arc(CONE.x, CONE.top - 30, 14, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); g.stroke();
      g.fillStyle = '#fff'; g.font = '700 9px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(`${Math.ceil((BLOOM_WAIT - st.waitT) * 30 / BLOOM_WAIT)}s`, CONE.x, CONE.top - 29);
    }

    // the thermometer
    const tx = 40, t0y = 228, t1y = 70, ty0 = (T) => t0y - (t0y - t1y) * clamp((T - 60) / 42, 0, 1);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(tx - 7, t1y - 6, 14, t0y - t1y + 12, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(127,209,138,.35)'; g.fillRect(tx - 5, ty0(96), 10, ty0(90) - ty0(96));
    const tNow = st.step === 'heat' ? st.temp : st.tempOff || st.temp;
    g.fillStyle = tNow > 97 ? '#ff6a4a' : tNow >= 90 ? GREEN : INK; g.fillRect(tx - 3, ty0(tNow), 6, t0y - ty0(tNow) + 4);
    g.beginPath(); g.arc(tx, t0y + 10, 9, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(`${Math.round(tNow)}°`, tx, t1y - 16);

    // the brew clock
    if (st.step !== 'heat') {
      const inT = st.brewT >= IDEAL[0] && st.brewT <= IDEAL[1];
      g.fillStyle = st.brewT > IDEAL[1] ? '#ff8a6a' : inT ? GREEN : '#fff'; g.font = '700 16px ui-monospace, monospace'; g.textAlign = 'right';
      g.fillText(mmss(st.brewT), 384, 22);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '600 8px system-ui, sans-serif'; g.fillText(`${tt('aim')} ${mmss(IDEAL[0])}–${mmss(IDEAL[1])}`, 384, 36);
    }
  }

  function loop(now) {
    if (!st) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (st.step !== 'done') step(dt);
    draw();
    raf = requestAnimationFrame(loop);
  }

  /* ---------- input ---------- */
  const aimAt = (e) => {
    const r = cv.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H);
    const vx = (e.clientX - r.left - (r.width - W * k) / 2) / k, vy = (e.clientY - r.top - (r.height - H * k) / 2) / k;
    aimX = clamp(0.5 + (vx - CONE.x) / (2 * (CONE.mouth - 12)), 0, 1);
    aimY = clamp(0.5 + (vy - (CONE.top + 30)) / 120, 0, 1);
  };
  cv.addEventListener('pointerdown', (e) => {
    if (!st || st.step === 'heat' || st.step === 'done' || st.step === 'drain') return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId); aimAt(e); pressing = true; water(true);
  });
  cv.addEventListener('pointermove', (e) => { if (pressing) aimAt(e); });
  const up = () => { if (pressing) { pressing = false; water(false); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('.cf-act').addEventListener('click', takeOff);
  $('.cf-drink').addEventListener('click', () => { const r = st && st.result; close(); if (r) onDone(r); });
  $('.cf-x').addEventListener('click', () => close());
  addEventListener('keydown', (e) => {
    if (!st) return;
    e.stopPropagation(); // the game's own keys wait while you brew
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (st.step === 'heat') takeOff();
      else if (st.step === 'done') $('.cf-drink').click();
      else if (!e.repeat && st.step !== 'drain') { pressing = true; water(true); }
    }
    if (e.code === 'Escape') close();
    // keys stir the circles: arrows or WASD move the pour point round
    const mv = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
    if (mv) { e.preventDefault(); aimX = clamp(aimX + mv[0] * 0.12, 0, 1); aimY = clamp(aimY + mv[1] * 0.12, 0, 1); }
  }, true);
  addEventListener('keyup', (e) => { if (st && (e.code === 'Space' || e.code === 'Enter')) { up(); e.stopPropagation(); } }, true);

  function open() {
    st = fresh(); pressing = false; last = 0; aimX = 0.5; aimY = 0.5; prevAng = null;
    $('.cf-done').hidden = true;
    root.hidden = false; document.body.classList.add('brewing');
    go('heat');
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function close() {
    if (!st) return;
    st = null; pressing = false; water(false); cancelAnimationFrame(raf);
    root.hidden = true; document.body.classList.remove('brewing');
    onClose();
  }
  return {
    open, close,
    get active() { return !!st; },
    /** testing aid: the state, and a way to run it forward */
    get state() { return st; },
    tick(dt) { if (st && st.step !== 'done') step(dt); },
    press(on, x = 0.5, y = 0.5) { pressing = !!on; aimX = x; aimY = y; },
    takeOff,
  };
}
