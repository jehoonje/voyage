// The people of the land speaking: not words, but the sound of them. One short sung syllable for each that is written,
// with its own vowel (어 is not 이) and a touch of its consonant, small and round as a toy's, each person at their own
// height and pace; up at the end of a question, a chuckle for ㅋㅋ, a long fall for a yawn, nothing at all for "...".
// All of it made on the spot, one oscillator to a line: no files.
import { sfx } from '../sfx.js';

/** a vowel's two resonances, Hz (a grown person's; a voice's own size moves them up: voiceOf) */
export const VOWELS = { a: [820, 1300], v: [620, 980], o: [470, 820], u: [350, 760], w: [390, 1420], i: [310, 2350], e: [520, 1950] };
const JUNG = ['a', 'e', 'a', 'e', 'v', 'e', 'v', 'e', 'o', 'a', 'e', 'e', 'o', 'u', 'v', 'e', 'i', 'u', 'w', 'i', 'i']; // ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ
const CHO = ['k', 'k', 'n', 't', 't', 'n', 'm', 'k', 'k', 's', 's', '', 't', 't', 's', 'k', 't', 'k', 'h'];             // ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ
const LATIN = { a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', y: 'i' }, CONS = (c) => (/[sczfxj]/.test(c) ? 's' : /[mnlrwv]/.test(c) ? 'n' : /[h]/.test(c) ? 'h' : /[a-z]/.test(c) ? 'k' : '');
export const MOST = 30; // syllables in one line, at most

/** what is written, as it is spoken: [{ v, c, long, gap (rests before it), up, loud, laugh, yawn }] */
export function syllables(text) {
  const out = []; let gap = 0;
  const add = (o) => { out.push({ v: 'a', c: '', long: 1, gap, ...o }); gap = 0; };
  let s = text.replace(/\((?:하품|yawns)\)/g, '\u0001').replace(/[.…]{2,}/g, '\u0002').replace(/lmao+|LMAO+|lol/g, 'ㅋㅋㅋ');
  for (let i = 0; i < s.length && out.length < MOST; i++) {
    const ch = s[i], k = ch.charCodeAt(0);
    if (ch === '\u0001') { add({ v: 'a', long: 7, yawn: 1 }); continue; }
    if (ch === '\u0002') { gap += out.length ? 2 : 0; continue; }
    if (k >= 0xac00 && k <= 0xd7a3) { const n = k - 0xac00; add({ v: JUNG[((n / 28) | 0) % 21], c: CHO[(n / 588) | 0], long: n % 28 ? 1.08 : 1 }); continue; }
    if ('ㅋㅎ'.includes(ch)) { add({ v: 'w', c: 'h', long: 0.72, laugh: 1 }); continue; }
    if (/[ㄱ-ㅎㅏ-ㅣ]/.test(ch)) { add({ v: 'w', c: 'k', long: 0.9 }); continue; }
    if (/[0-9]/.test(ch)) { add({ v: 'i', c: 'k' }); continue; }
    if (/[a-zA-Z]/.test(ch)) {
      let w = ch; while (/[a-zA-Z']/.test(s[i + 1] || '')) w += s[++i];
      const loud = w.length > 1 && w === w.toUpperCase() && !/^I'/.test(w), low = w.toLowerCase().replace(/'/g, ''), parts = [...low.replace(/([^aeiouy])e$/, '$1').matchAll(/([^aeiouy]*)([aeiouy]+)/g)];
      if (!parts.length) add({ v: 'w', c: CONS(low[0]), loud }); else for (const m of parts) { if (out.length >= MOST) break; add({ v: LATIN[m[2][0]], c: m[1] ? CONS(m[1].slice(-1)) : '', long: m[2].length > 1 ? 1.15 : 1, loud }); }
      gap = 0.25; continue;
    }
    const last = out[out.length - 1];
    if (ch === '~' && last) last.long = Math.min(5, last.long + 0.6);
    else if (/[,.;:]/.test(ch)) gap += 1.4;
    else if (ch === '?') { if (last) { last.up = 1; last.long += 0.35; } gap += 1.4; } else if (ch === '!') { if (last) last.loud = true; gap += 1.2; } else if (ch === ' ') gap += 0.45;
  }
  return out;
}

/** a person's own voice: pitch (Hz), s per syllable, the size of the mouth (1 grown, more: smaller), how much it dances */
export const VOICES = {
  mandeok: { f: 196, s: 0.152, z: 1.06, d: 0.05 }, boksun: { f: 292, s: 0.122, z: 1.2, d: 0.09 }, eden: { f: 470, s: 0.092, z: 1.48, d: 0.13 }, yeonhwa: { f: 306, s: 0.148, z: 1.24, d: 0.06 },
  taeo: { f: 268, s: 0.098, z: 1.2, d: 0.1 }, miru: { f: 338, s: 0.142, z: 1.28, d: 0.05 }, bonggu: { f: 252, s: 0.1, z: 1.12, d: 0.16 }, sundeok: { f: 330, s: 0.1, z: 1.24, d: 0.14 },
  garam: { f: 236, s: 0.124, z: 1.16, d: 0.07 }, seori: { f: 342, s: 0.118, z: 1.28, d: 0.04 }, maru: { f: 448, s: 0.096, z: 1.46, d: 0.12 }, dodam: { f: 318, s: 0.146, z: 1.26, d: 0.05 },
  noah: { f: 262, s: 0.158, z: 1.2, d: 0.04 }, jangsu: { f: 172, s: 0.146, z: 1, d: 0.04 }, haeyul: { f: 230, s: 0.132, z: 1.14, d: 0.07 }, geumja: { f: 286, s: 0.116, z: 1.2, d: 0.1 },
};
const PLAIN = { f: 290, s: 0.12, z: 1.2, d: 0.08 };
export const voiceOf = (id) => VOICES[id] || PLAIN;

/** when each syllable sounds and how high: [{ t, d, f, v, c, ... }], and how long it all takes */
export function phrase(text, id) {
  const V = voiceOf(id), S = syllables(text), n = S.length, out = []; let t = 0;
  S.forEach((q, i) => {
    t += q.gap * V.s; const d = V.s * q.long, along = n > 1 ? i / (n - 1) : 0;
    const dance = Math.sin(i * 2.399 + text.length) * V.d + Math.sin(i * 1.1 + text.charCodeAt(0)) * V.d * 0.6; // (its own little tune, the same each time)
    out.push({ ...q, t, d, f: V.f * (1.07 - 0.13 * along) * (1 + dance) * (q.loud ? 1.14 : 1) * (q.laugh ? 1.22 - 0.05 * (i % 4) : 1) }); t += d;
  });
  return { notes: out, dur: t };
}

/** wire a phrase to `out` at time t0 (any audio context: tools/folk-test.mjs renders it to look at) */
export function sing(ctx, out, { notes, dur }, id, t0) {
  const V = voiceOf(id), bus = ctx.createGain(), body = ctx.createGain(), osc = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g1 = ctx.createGain(), g2 = ctx.createGain(), warm = ctx.createBiquadFilter(), gw = ctx.createGain(), round = ctx.createBiquadFilter();
  osc.type = 'sawtooth'; f1.type = f2.type = 'bandpass'; f1.Q.value = 3.2; f2.Q.value = 5; g1.gain.value = 1.5; g2.gain.value = 0.85; warm.type = 'lowpass'; warm.frequency.value = V.f * 1.6; gw.gain.value = 0.42;
  bus.gain.value = V.z > 1.4 ? 1.3 : 1.7; body.gain.value = 0;
  osc.connect(f1).connect(g1).connect(body); osc.connect(f2).connect(g2).connect(body); osc.connect(warm).connect(gw).connect(body); body.connect(round).connect(bus); bus.connect(out);
  round.type = 'lowpass'; round.frequency.value = 3000 + 900 * (V.z - 1); round.Q.value = 0.4; // (the buzz off the top: a round little voice)
  // the breath of the consonants: one bit of noise, let through for a moment
  const len = Math.floor(ctx.sampleRate * 0.5), nb = ctx.createBuffer(1, len, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
  const air = ctx.createBufferSource(), af = ctx.createBiquadFilter(), ag = ctx.createGain(); air.buffer = nb; air.loop = true; af.type = 'bandpass'; af.Q.value = 0.8; ag.gain.value = 0; air.connect(af).connect(ag).connect(bus);
  const F = osc.frequency, G = body.gain, A = ag.gain;
  for (const q of notes) {
    const t = t0 + q.t, e = t + q.d, [a, b] = VOWELS[q.v], top = (q.loud ? 0.62 : 0.5) * (q.c === 'n' || q.c === 'm' ? 0.92 : 1), on = q.c === 's' ? 0.034 : q.c === 'h' ? 0.024 : 0.01;
    if (q.yawn) { F.setValueAtTime(q.f * 0.95, t); F.linearRampToValueAtTime(q.f * 1.3, t + q.d * 0.35); F.linearRampToValueAtTime(q.f * 0.62, e); } else { F.setValueAtTime(q.f * 1.05, t); F.linearRampToValueAtTime(q.f, t + q.d * 0.35); F.linearRampToValueAtTime(q.f * (q.up ? 1.42 : 0.95), e); }
    f1.frequency.setTargetAtTime(a * V.z, t, 0.011); f2.frequency.setTargetAtTime(b * V.z, t, 0.013);
    G.setValueAtTime(q.c === 'n' || q.c === 'm' ? 0.12 : 0.0001, t); G.linearRampToValueAtTime(top, t + on + 0.014); G.setValueAtTime(top, t + Math.max(on + 0.015, q.d * 0.5)); G.linearRampToValueAtTime(0.0001, e - 0.004);
    if (q.c === 's' || q.c === 'h' || q.c === 'k' || q.c === 't') {
      const soft = q.c === 'h' ? 0.1 : q.c === 's' ? 0.13 : 0.16, d = q.c === 's' ? 0.045 : q.c === 'h' ? 0.035 : 0.014;
      af.frequency.setValueAtTime(q.c === 's' ? 5600 : q.c === 'h' ? 1500 * V.z : q.c === 't' ? 3600 : 2100, t); A.setValueAtTime(soft, t); A.linearRampToValueAtTime(0, t + d);
    }
  }
  osc.start(t0); osc.stop(t0 + dur + 0.05); air.start(t0); air.stop(t0 + dur + 0.05);
  osc.onended = () => { for (const n of [osc, f1, f2, g1, g2, warm, gw, body, round, bus, air, af, ag]) n.disconnect(); };
  return () => { const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0, t, 0.018); }; // (cut short: gone in a moment, without a click)
}
/** say a line, in someone's voice: { dur (s), stop } (silent where there is nothing to say, or no sound now) */
export function speak(text, id) {
  const P = phrase(text, id); let stop = () => {};
  if (P.notes.length) sfx.make((ctx, out) => { stop = sing(ctx, out, P, id, ctx.currentTime + 0.03); });
  return { dur: P.dur, stop: () => stop() };
}
