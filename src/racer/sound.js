// How ECHO RACER sounds (소리): all of it made on the spot, note by note, through the effects' bus (sfx.make) — the engine under you,
// those that go by, what you hit and what you pick up, the lamps of the start; and two pieces of music, one for the menus
// and one for the race, played by a small band of oscillators a bar ahead of time.
import { noiseSource } from '../noiseLoop.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
export function createSound(sfx) {
  let bus = null, tries = 0, eng = null, band = null, want = null, level = 1;
  /** the bus of its own, made when sound can first be heard; null till then */
  function open() {
    if (bus && bus.ctx.state !== 'closed') return bus; if (tries-- > 0) return null; tries = 20; let b = null;
    sfx.make((ctx, out) => {
      const g = ctx.createGain(), fxg = ctx.createGain(), mu = ctx.createGain(), lim = ctx.createDynamicsCompressor(); g.gain.value = 1; mu.gain.value = 0.5 * level; lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.16; fxg.connect(g); mu.connect(lim).connect(g); g.connect(out);
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const echo = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter(); echo.delayTime.value = 0.28; fb.gain.value = 0.38; wet.gain.value = 0.5; lp.type = 'lowpass'; lp.frequency.value = 3200; echo.connect(lp).connect(fb).connect(echo); lp.connect(wet).connect(mu);
      b = { ctx, g, fx: fxg, mu, echo, noise };
    }); return (bus = b);
  }
  const env = (B, to, t, peak, a, d) => { const g = B.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g; };
  const tone = (B, to, t, type, f, peak, a, d, f2 = 0, sweep = d) => { const o = B.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + sweep); o.connect(env(B, to, t, peak, a, d)); o.start(t); o.stop(t + a + d + 0.05); return o; };
  const hiss = (B, to, t, type, f, q, peak, a, d, f2 = 0) => { const s = B.ctx.createBufferSource(), k = B.ctx.createBiquadFilter(); s.buffer = B.noise; s.loop = true; k.type = type; k.frequency.setValueAtTime(f, t); if (f2) k.frequency.exponentialRampToValueAtTime(f2, t + a + d); k.Q.value = q; s.connect(k).connect(env(B, to, t, peak, a, d)); s.start(t, Math.random() * 0.8); s.stop(t + a + d + 0.05); };
  const now = () => bus.ctx.currentTime + 0.005;

  /* ---------- one thing at a time ---------- */
  const ONE = {
    move(B, t) { tone(B, B.fx, t, 'square', 740, 0.05, 0.002, 0.05); tone(B, B.fx, t + 0.03, 'square', 988, 0.04, 0.002, 0.06); },
    pick(B, t) { [72, 79, 84, 91].forEach((n, i) => tone(B, B.fx, t + i * 0.045, 'square', hz(n), 0.07, 0.002, 0.12)); hiss(B, B.fx, t, 'highpass', 5000, 0.5, 0.05, 0.01, 0.18); },
    back(B, t) { tone(B, B.fx, t, 'square', 520, 0.06, 0.002, 0.08); tone(B, B.fx, t + 0.06, 'square', 349, 0.06, 0.002, 0.12); },
    deny(B, t) { tone(B, B.fx, t, 'sawtooth', 160, 0.1, 0.002, 0.12); tone(B, B.fx, t + 0.1, 'sawtooth', 120, 0.1, 0.002, 0.16); },
    swap(B, t) { hiss(B, B.fx, t, 'bandpass', 700, 1.2, 0.18, 0.05, 0.22, 3200); tone(B, B.fx, t + 0.12, 'sine', 420, 0.1, 0.004, 0.16, 840); },
    lamp(B, t) { tone(B, B.fx, t, 'square', 440, 0.16, 0.003, 0.3); tone(B, B.fx, t, 'sine', 880, 0.14, 0.003, 0.34); tone(B, B.fx, t, 'sine', 110, 0.3, 0.003, 0.25); },
    go(B, t) { for (const f of [880, 1108, 1318, 1760]) tone(B, B.fx, t, 'square', f, 0.09, 0.003, 0.7); hiss(B, B.fx, t, 'bandpass', 400, 0.7, 0.4, 0.02, 0.9, 5000); tone(B, B.fx, t, 'sine', 90, 0.5, 0.004, 0.5, 40); },
    boost(B, t) { hiss(B, B.fx, t, 'bandpass', 300, 0.8, 0.5, 0.04, 0.7, 3800); tone(B, B.fx, t, 'sawtooth', 70, 0.22, 0.03, 0.5, 190); },
    pad(B, t) { [76, 83, 88].forEach((n, i) => tone(B, B.fx, t + i * 0.04, 'triangle', hz(n), 0.16, 0.003, 0.2)); hiss(B, B.fx, t, 'bandpass', 900, 0.8, 0.34, 0.02, 0.45, 5200); },
    turbo(B, t, k) { tone(B, B.fx, t, 'sawtooth', 130 * k, 0.16, 0.01, 0.35, 420 * k); hiss(B, B.fx, t, 'bandpass', 1200, 0.9, 0.3, 0.01, 0.34, 6000); tone(B, B.fx, t, 'triangle', hz(76 + 3 * k), 0.13, 0.004, 0.25); },
    pulse(B, t) { tone(B, B.fx, t, 'sine', 300, 0.18, 0.02, 0.5, 900); },
    cell(B, t, k) { const n = [84, 86, 88, 91, 93][Math.round(k) % 5]; tone(B, B.fx, t, 'sine', hz(n), 0.14, 0.002, 0.22); tone(B, B.fx, t, 'sine', hz(n + 12), 0.05, 0.002, 0.3); },
    wall(B, t, k) { const v = Math.min(1, 0.25 + k / 70); hiss(B, B.fx, t, 'bandpass', 2400, 1.5, 0.4 * v, 0.003, 0.22, 700); tone(B, B.fx, t, 'sawtooth', 190, 0.16 * v, 0.003, 0.18, 70); },
    rock(B, t, k) { const v = Math.min(1, 0.4 + k / 120); hiss(B, B.fx, t, 'lowpass', 1400, 0.7, 0.8 * v, 0.003, 0.4, 160); tone(B, B.fx, t, 'sine', 120, 0.6 * v, 0.003, 0.35, 38); },
    stem(B, t, k) { const v = Math.min(1, 0.4 + k / 120); tone(B, B.fx, t, 'sine', 180, 0.6 * v, 0.004, 0.4, 62); tone(B, B.fx, t, 'triangle', 420, 0.2 * v, 0.004, 0.3, 120); hiss(B, B.fx, t, 'lowpass', 900, 0.6, 0.3 * v, 0.004, 0.3); },
    spring(B, t) { tone(B, B.fx, t, 'sine', 140, 0.5, 0.004, 0.5, 620, 0.35); },
    knock(B, t, k) { ONE.rock(B, t, k * 0.5); tone(B, B.fx, t, 'square', 320, 0.08, 0.002, 0.08, 200); },
    wreck(B, t) { hiss(B, B.fx, t, 'lowpass', 3200, 0.5, 1, 0.004, 1.5, 90); tone(B, B.fx, t, 'sine', 150, 0.8, 0.004, 1, 28); hiss(B, B.fx, t + 0.1, 'bandpass', 2600, 2, 0.2, 0.01, 0.8, 500); },
    overheat(B, t) { for (let i = 0; i < 3; i++) tone(B, B.fx, t + i * 0.16, 'square', 620, 0.1, 0.003, 0.1, 520); hiss(B, B.fx, t, 'highpass', 2500, 0.5, 0.3, 0.02, 1.4); },
    cooled(B, t) { tone(B, B.fx, t, 'sine', 523, 0.1, 0.004, 0.2); tone(B, B.fx, t + 0.09, 'sine', 784, 0.1, 0.004, 0.3); },
    land(B, t) { tone(B, B.fx, t, 'sine', 95, 0.5, 0.004, 0.25, 45); hiss(B, B.fx, t, 'lowpass', 700, 0.6, 0.25, 0.004, 0.25); },
    lap(B, t) { [79, 84, 88].forEach((n, i) => tone(B, B.fx, t + i * 0.09, 'square', hz(n), 0.09, 0.003, 0.24)); },
    final(B, t) { [76, 76, 76, 83].forEach((n, i) => tone(B, B.fx, t + i * 0.11, 'square', hz(n), 0.1, 0.003, i === 3 ? 0.5 : 0.1)); },
    up(B, t) { tone(B, B.fx, t, 'triangle', 660, 0.12, 0.003, 0.14, 990, 0.08); }, down(B, t) { tone(B, B.fx, t, 'triangle', 520, 0.1, 0.003, 0.16, 330, 0.1); },
    stack(B, t, k) { tone(B, B.fx, t, 'square', hz(60 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, k | 0)]), 0.1, 0.002, 0.12); tone(B, B.fx, t, 'sine', 130, 0.35, 0.002, 0.12, 60); hiss(B, B.fx, t, 'lowpass', 2000, 0.6, 0.16, 0.002, 0.07); },
    win(B, t) { [[0, 72], [0.12, 72], [0.24, 72], [0.36, 77], [0.62, 76], [0.78, 77], [0.94, 81]].forEach(([d, n], i) => { const l = i === 6 ? 1.1 : 0.16; tone(B, B.fx, t + d, 'square', hz(n), 0.1, 0.004, l); tone(B, B.fx, t + d, 'square', hz(n - 5), 0.06, 0.004, l); tone(B, B.fx, t + d, 'triangle', hz(n - 24), 0.2, 0.004, l); }); },
    lose(B, t) { [[0, 67], [0.2, 65], [0.4, 62], [0.62, 60]].forEach(([d, n], i) => { tone(B, B.fx, t + d, 'triangle', hz(n), 0.16, 0.006, i === 3 ? 0.9 : 0.2); }); },
    chip(B, t) { for (let i = 0; i < 10; i++) tone(B, B.fx, t + i * 0.035, 'square', hz(60 + ((i * 7) % 24)), 0.06, 0.002, 0.05); tone(B, B.fx, t + 0.36, 'sawtooth', 110, 0.2, 0.01, 0.6, 880); },
    pass(B, t, k) { hiss(B, B.fx, t, 'bandpass', 1900, 1, 0.32 * k, 0.1, 0.34, 420); tone(B, B.fx, t, 'sawtooth', 210, 0.09 * k, 0.08, 0.3, 90); },
  };

  /* ---------- the engine ---------- */
  function engine() {
    const B = open(); if (!B) return null; const { ctx } = B, T = ctx.currentTime, all = [], g = ctx.createGain(); g.gain.value = 0; g.connect(B.fx); const gain = (v, to) => { const a = ctx.createGain(); a.gain.value = v; a.connect(to); return a; }, flt = (type, f, q, to) => { const a = ctx.createBiquadFilter(); a.type = type; a.frequency.value = f; a.Q.value = q; a.connect(to); return a; };
    const low = flt('lowpass', 400, 1.1, g), os = [['sawtooth', 52, 0.16], ['sawtooth', 52.6, 0.16], ['square', 26, 0.1], ['triangle', 104, 0.22], ['sine', 156.5, 0.1]].map(([type, f, a]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(gain(a, low)); o.start(T); all.push(o); return [o, f]; });
    const wh = ctx.createOscillator(), wg = gain(0, g); wh.type = 'sine'; wh.frequency.value = 700; wh.connect(wg); wh.start(T); all.push(wh); // (the whine of it, high up)
    const wind = gain(0, g), wf = flt('bandpass', 500, 0.6, wind), n1 = noiseSource(ctx, 3.7, 0); n1.connect(wf); n1.start(T); all.push(n1); const slide = gain(0, g), sf = flt('bandpass', 1900, 2.2, slide), n2 = noiseSource(ctx, 2.9, 0); n2.connect(sf); n2.start(T); all.push(n2);
    const to = (p, v, s = 0.06) => p.setTargetAtTime(v, ctx.currentTime, s); let was = 0;
    return { ctx, set(v, boost, drift, hot, air, on) { const q = performance.now(); if (q - was < 40) return; was = q; const k = Math.min(1.35, v / 200), r = (0.75 + 1.5 * k + 0.35 * boost + (air ? 0.12 : 0)) * (hot ? 0.7 : 1); to(g.gain, on ? 0.2 + 0.1 * k : 0, 0.1); for (const [o, f] of os) to(o.frequency, f * r); to(low.frequency, 300 + 900 * k + 1500 * boost); to(wh.frequency, 480 + 900 * k + 420 * boost); to(wg.gain, 0.012 + 0.03 * k + 0.02 * boost); to(wind.gain, 0.5 * k * k + 0.24 * boost); to(wf.frequency, 380 + 1300 * k + 900 * boost); to(slide.gain, 0.42 * drift * Math.min(1, k * 1.5)); to(sf.frequency, 1500 + 900 * drift); }, stop() { const u = ctx.currentTime; g.gain.setTargetAtTime(0, u, 0.12); setTimeout(() => { for (const o of all) try { o.stop(); } catch { /* already */ } g.disconnect(); }, 900); } };
  }

  /* ---------- the band ---------- */
  const CH = { menu: [[57, 64, 67, 71, 72], [53, 60, 64, 67, 69], [48, 55, 64, 67, 71], [52, 59, 62, 67, 71]], race: [[45, 57, 60, 64, 67], [41, 53, 57, 60, 64], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [45, 57, 60, 64, 69], [50, 57, 62, 65, 69], [41, 53, 57, 60, 65], [40, 52, 56, 59, 64]] };
  const LEAD = [[0, 76], [3, 79], [6, 81], [8, 84], [11, 83], [14, 79], [16, 76], [19, 77], [22, 79], [24, 81], [27, 79], [30, 76], [32, 74], [35, 76], [38, 79], [40, 83], [43, 81], [46, 79], [48, 76], [54, 74], [56, 72], [60, 71]];
  function play(kind) {
    const B = open(); if (!B) return null; const race = kind === 'race', bpm = race ? 166 : 112, six = 60 / bpm / 4, out = B.ctx.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(race ? 0.62 : 0.72, B.ctx.currentTime, race ? 0.15 : 0.6); out.connect(B.mu); const send = B.ctx.createGain(); send.gain.value = 0.32; out.connect(send); send.connect(B.echo); B.echo.delayTime.setTargetAtTime(six * 3, B.ctx.currentTime, 0.05);
    let next = B.ctx.currentTime + 0.06, step = 0, gone = false;
    const kick = (t, v = 1) => tone(B, out, t, 'sine', 150, 0.85 * v, 0.002, 0.2, 44, 0.09), snare = (t, v = 1) => { hiss(B, out, t, 'bandpass', 1900, 0.7, 0.5 * v, 0.002, 0.13); tone(B, out, t, 'triangle', 210, 0.3 * v, 0.002, 0.09, 140); }, hat = (t, v, d = 0.03) => hiss(B, out, t, 'highpass', 8200, 0.7, 0.16 * v, 0.001, d);
    const bass = (t, n, d, v = 0.34) => { const f = B.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(race ? 1100 : 480, t); f.frequency.exponentialRampToValueAtTime(140, t + d); const g = env(B, out, t, v, 0.006, d); f.connect(g); for (const k of [0, 0.12]) { const o = B.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n + k); o.connect(f); o.start(t); o.stop(t + d + 0.08); } };
    const pad = (t, ns, d, v) => { const f = B.ctx.createBiquadFilter(), g = B.ctx.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(race ? 1500 : 1900, t + d * 0.6); f.frequency.linearRampToValueAtTime(600, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.25); g.gain.linearRampToValueAtTime(0.0001, t + d * 1.08); f.connect(g).connect(out); for (const n of ns) for (const k of [-0.07, 0.07]) { const o = B.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n + k); o.connect(f); o.start(t); o.stop(t + d * 1.1); } };
    function beat(t, s) {
      const C = CH[race ? 'race' : 'menu'], bar = Math.floor(s / 16), c = C[bar % C.length], k = s % 16, part = Math.floor(bar / 8) % 4;
      if (race) {
        if (k === 0 || k === 10 || (k === 7 && bar % 2)) kick(t); if (k === 4 || k === 12) snare(t); if (bar % 4 === 3 && (k === 14 || k === 15)) snare(t, 0.5); if (part !== 2 || bar % 8 > 3) { if (k % 2 === 0) hat(t, k % 4 === 2 ? 1 : 0.5); if (k === 14) hat(t, 0.8, 0.12); }
        if ([0, 3, 6, 8, 11, 14].includes(k)) bass(t, c[0] - (k === 11 ? -12 : 0) - 0, six * (k === 0 ? 2.6 : 1.7)); const a = c[1 + ((k * 3 + (k >> 2)) % 4)] + 12 * (1 + ((k >> 1) % 2)); if (part !== 0 || bar % 8 > 3) tone(B, out, t, 'square', hz(a), 0.045, 0.002, 0.09); if (k === 0) pad(t, c.slice(1, 4), six * 16, 0.05);
        if (part === 1 || part === 3) { const q = s % 64; for (const [at, n] of LEAD) if (at === q) { tone(B, out, t, 'sawtooth', hz(n), 0.07, 0.01, six * 2.6); tone(B, out, t, 'square', hz(n + 0.08), 0.045, 0.01, six * 2.6); } }
      } else {
        if (k === 0) pad(t, c.slice(1), six * 16, 0.075); if (k === 0 || k === 8) kick(t, 0.6); if (bar > 1 && (k === 4 || k === 12)) hiss(B, out, t, 'bandpass', 1500, 0.9, 0.2, 0.002, 0.16); if (bar > 1 && k % 2 === 0) hat(t, k % 4 === 2 ? 0.55 : 0.25); if (k === 0 || k === 6 || k === 10) bass(t, c[0] - 12, six * 2.6, 0.26);
        const a = c[1 + [0, 2, 1, 3, 2, 3, 1, 2][(k >> 0) % 8]] + 12; if (k % 2 === 0 || bar % 4 === 3) tone(B, out, t, 'triangle', hz(a), 0.12, 0.004, 0.24); if (bar % 8 > 3 && (k === 0 || k === 6 || k === 12)) tone(B, out, t, 'sine', hz(c[3] + 24 - (k === 6 ? 0 : 0)), 0.07, 0.01, 0.6);
      }
    }
    return { kind, tick() { if (gone) return; const T = B.ctx.currentTime; if (next < T - 0.3) next = T + 0.04; while (next < T + 0.32) { beat(next, step++); next += six; } }, stop() { gone = true; out.gain.setTargetAtTime(0, B.ctx.currentTime, 0.25); setTimeout(() => { out.disconnect(); send.disconnect(); }, 2200); } };
  }
  let timer = 0; const tick = () => { if (want && (!band || band.kind !== want)) { if (band) band.stop(); band = play(want); } if (!want && band) { band.stop(); band = null; } if (band) band.tick(); };
  return {
    /** once, now: what, how hard */
    play(what, k = 1) { const B = open(); if (!B || !ONE[what]) return; try { ONE[what](B, now(), k); } catch { /* nothing to hear it with */ } },
    /** 'menu', 'race' or null */
    music(kind) { want = kind; if (!timer) timer = setInterval(tick, 90); tick(); },
    engine(v, boost, drift, hot, air, on) { if (!eng) { if (!on) return; eng = engine(); if (!eng) return; } eng.set(v, boost, drift, hot, air, on); },
    hush() { if (eng) { eng.stop(); eng = null; } },
    /** how loud the band plays, 0 … 1 (Settings › Sound › background) */
    set loud(v) { level = v; if (bus) bus.mu.gain.setTargetAtTime(0.5 * v, bus.ctx.currentTime, 0.1); },
    stop() { want = null; clearInterval(timer); timer = 0; if (band) { band.stop(); band = null; } if (eng) { eng.stop(); eng = null; } const b = bus; bus = null; if (b) { b.g.gain.setTargetAtTime(0, b.ctx.currentTime, 0.3); setTimeout(() => b.g.disconnect(), 2600); } },
  };
}
