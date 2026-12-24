// The voices of the echoes, made here note by note (no files): your call through cupped hands, the ruins' bells, the
// whales of the memory sea, and the ring's own low note.
//
// Each goes out as sound does: it comes later the further off it is (343 m a second), softer, and duller, because air
// swallows the high notes first; from the side it comes from; and with the room it was made in, which here is a whole
// valley (a long reverberation worked out once from fading noise).
import { sfx } from './sfx.js';

export const SOUND_SPEED = 343; // m/s

/** what the air leaves of a sound after d metres: how loud (1 beside you), and the highest note left (Hz) */
export const carried = (d) => ({ gain: 1 / (1 + d / 55), cut: 500 + 9000 * Math.exp(-d / 260) });

let room = null, roomCtx = null;
/** the valley: 3.6 s of thinning noise, darker as it goes */
function valley(ctx) {
  if (room && roomCtx === ctx) return room;
  const n = Math.floor(ctx.sampleRate * 3.6), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate, k = 0.5 * Math.exp(-t * 0.9) + 0.03; // (the smoothing closes as it fades)
      low += ((Math.random() * 2 - 1) - low) * k;
      d[i] = low * Math.exp(-t * 1.55) * Math.min(1, t * 30);
    }
  }
  room = b; roomCtx = ctx;
  return b;
}
/** a way out for one voice: later, duller, softer, from its side, with some of the valley on it */
function way(ctx, out, { delay = 0, gain = 1, cut = 12000, pan = 0, wet = 0.35, long = 5 }) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.3;
  const g = ctx.createGain(); g.gain.value = gain;
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
  f.connect(g); let end = g; if (p) { g.connect(p); end = p; }
  end.connect(out);
  let rv = null, rg = null;
  if (wet > 0) { rv = ctx.createConvolver(); rv.buffer = valley(ctx); rg = ctx.createGain(); rg.gain.value = wet; end.connect(rv).connect(rg).connect(out); }
  setTimeout(() => { for (const n of [f, g, p, rv, rg]) if (n) n.disconnect(); }, (delay + long + 4) * 1000);
  return { in: f, t: ctx.currentTime + delay };
}

/** the call: breath across cupped hands, two notes, the second lower and held (as people call over a valley) */
export function call(opts = {}) {
  return sfx.make((ctx, out) => {
    const w = way(ctx, out, { gain: 1.5, wet: 0.3, long: 2, ...opts }), t = w.t, base = 392 * (opts.pitch || 1);
    const o = ctx.createOscillator(), h = ctx.createOscillator(), g = ctx.createGain(), hg = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    o.type = h.type = 'sine';
    for (const [osc, m] of [[o, 1], [h, 2.003]]) {
      osc.frequency.setValueAtTime(base * 0.94 * m, t); osc.frequency.linearRampToValueAtTime(base * m, t + 0.09);
      osc.frequency.setValueAtTime(base * m, t + 0.34); osc.frequency.exponentialRampToValueAtTime(base * 0.749 * m, t + 0.47);
      osc.frequency.linearRampToValueAtTime(base * 0.735 * m, t + 1.35);
    }
    vib.frequency.value = 5.1; vg.gain.setValueAtTime(0, t + 0.5); vg.gain.linearRampToValueAtTime(3.2, t + 0.95); vib.connect(vg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.85, t + 0.06); g.gain.setValueAtTime(0.8, t + 0.32); g.gain.linearRampToValueAtTime(0.5, t + 0.4);
    g.gain.linearRampToValueAtTime(0.8, t + 0.52); g.gain.setTargetAtTime(0, t + 0.98, 0.13);
    hg.gain.value = 0.11;
    o.connect(g); h.connect(hg).connect(g); g.connect(w.in);
    // the breath
    const n = ctx.createBufferSource(), nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.4), ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const bp = ctx.createBiquadFilter(), ng = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = base * 2.2; bp.Q.value = 1.4;
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.05, t + 0.03); ng.gain.setTargetAtTime(0, t + 1, 0.12);
    n.buffer = nb; n.connect(bp).connect(ng).connect(w.in);
    for (const x of [o, h, vib, n]) { x.start(t); x.stop(t + 1.6); }
  });
}

/** a ruin's answer: a struck stone bell, its three notes the three marks on the altar. step 0..2 (f: a note of one's own, Hz) */
export function bell(opts = {}) {
  return sfx.make((ctx, out) => {
    const w = way(ctx, out, { gain: 0.9, wet: 0.7, long: 5, ...opts }), f0 = opts.f || [293.7, 392, 523.3, 1174.7, 1568][opts.step || 0];
    for (const [m, a, len] of [[1, 0.5, 3.4], [2.02, 0.22, 2.2], [2.76, 0.16, 1.5], [5.4, 0.07, 0.7], [0.5, 0.18, 4]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = w.t;
      o.frequency.value = f0 * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      o.connect(g).connect(w.in); o.start(t); o.stop(t + len + 0.1);
    }
  });
}

/** a whale of the memory sea, one long phrase of its song. young: a calf, higher and shorter */
export function whaleSong(opts = {}) {
  return sfx.make((ctx, out) => {
    const w = way(ctx, out, { gain: 1.2, wet: 1.1, long: 9, ...opts }), up = opts.young ? 1.9 : 1;
    let t = w.t; const parts = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < parts; i++) {
      const len = (1.3 + Math.random() * 1.9) / Math.sqrt(up), a = (95 + Math.random() * 120) * up, b = a * [0.62, 1.5, 0.8, 1.9][Math.floor(Math.random() * 4)];
      const o = ctx.createOscillator(), s = ctx.createOscillator(), g = ctx.createGain(), sg = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sine'; s.type = 'triangle'; sg.gain.value = 0.22;
      for (const [osc, m] of [[o, 1], [s, 1.004]]) { osc.frequency.setValueAtTime(a * m, t); osc.frequency.setValueAtTime(a * m, t + len * 0.25); osc.frequency.exponentialRampToValueAtTime(b * m, t + len * 0.8); osc.frequency.exponentialRampToValueAtTime(b * 0.94 * m, t + len); }
      v.frequency.value = 3.2 + Math.random() * 2; vg.gain.value = a * 0.018; v.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55, t + len * 0.3); g.gain.linearRampToValueAtTime(0.4, t + len * 0.75); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g); s.connect(sg).connect(g); g.connect(w.in);
      for (const x of [o, s, v]) { x.start(t); x.stop(t + len + 0.05); }
      t += len + 0.25 + Math.random() * 0.9;
    }
  });
}

/** the ring's own note while it plays: so low and slow it is felt more than heard. level(k 0..1) every frame or so */
export function createHum() {
  let bus = null, oscs = [], at = 0;
  return {
    level(k) {
      const now = performance.now();
      if (now < at) return;
      at = now + 250;
      if (k < 0.01 && !bus) return;
      sfx.make((ctx, out) => {
        if (!bus) {
          bus = ctx.createGain(); bus.gain.value = 0; bus.connect(out);
          for (const [f, a, r] of [[73.4, 0.5, 0.07], [110, 0.34, 0.11], [146.9, 0.2, 0.05], [220.6, 0.09, 0.13], [293.1, 0.05, 0.17]]) {
            const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
            o.frequency.value = f; g.gain.value = a * 0.6; l.frequency.value = r; lg.gain.value = a * 0.4; l.connect(lg).connect(g.gain);
            o.connect(g).connect(bus); o.start(); l.start(); oscs.push(o, l);
          }
        }
        bus.gain.setTargetAtTime(k * 0.34, ctx.currentTime, 1.8);
        if (k < 0.01 && bus.gain.value < 0.004) { for (const o of oscs) o.stop(); oscs = []; bus.disconnect(); bus = null; }
      });
    },
  };
}
