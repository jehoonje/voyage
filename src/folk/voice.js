// The people of the land speaking: no words to be made out, only a tiny mumble (웅얼웅얼), as somebody very small would
// talk behind closed lips. It keeps the time and the tune of what is written (a hum for each syllable, a rest for each
// comma, up at the end of a question, a chuckle for ㅋㅋ, a long fall for a yawn, nothing at all for "..."), but the lips
// hardly open: the hums run into one another, every vowel is blurred toward 우 and 어, and there is no hiss or click.
// All of it made on the spot, one oscillator to a line: no files.
import { sfx } from '../sfx.js';

/** how far the lips open on a vowel: its two resonances, Hz, all of them half swallowed (a voice's own size moves them up) */
export const VOWELS = { a: [560, 980], v: [500, 860], o: [420, 740], u: [340, 660], w: [370, 900], i: [310, 1240], e: [430, 1120] };
const SHUT = [250, 620]; // (and closed, humming: where each begins and ends)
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

/** a person's own mumble: pitch (Hz; all of them tiny), s per syllable, the size of the mouth (1 grown, more: smaller), how much it dances */
export const VOICES = {
  mandeok: { f: 278, s: 0.137, z: 1.25, d: 0.08 }, boksun: { f: 415, s: 0.110, z: 1.41, d: 0.14 }, eden: { f: 610, s: 0.083, z: 1.73, d: 0.20 }, yeonhwa: { f: 435, s: 0.133, z: 1.46, d: 0.09 },
  taeo: { f: 381, s: 0.088, z: 1.41, d: 0.15 }, miru: { f: 480, s: 0.128, z: 1.50, d: 0.08 }, bonggu: { f: 358, s: 0.090, z: 1.32, d: 0.24 }, sundeok: { f: 469, s: 0.090, z: 1.46, d: 0.21 },
  garam: { f: 335, s: 0.112, z: 1.36, d: 0.11 }, seori: { f: 486, s: 0.106, z: 1.50, d: 0.06 }, maru: { f: 585, s: 0.086, z: 1.71, d: 0.18 }, dodam: { f: 452, s: 0.131, z: 1.48, d: 0.08 },
  noah: { f: 372, s: 0.142, z: 1.41, d: 0.06 }, jangsu: { f: 244, s: 0.131, z: 1.18, d: 0.06 }, haeyul: { f: 327, s: 0.119, z: 1.34, d: 0.11 }, geumja: { f: 406, s: 0.104, z: 1.41, d: 0.15 },
};
const PLAIN = { f: 410, s: 0.108, z: 1.4, d: 0.12 };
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

/** wire a phrase to `out` at time t0 (any audio context: it can be rendered to look at) */
export function sing(ctx, out, { notes, dur }, id, t0) {
  const V = voiceOf(id), G = () => ctx.createGain(), B = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const osc = ctx.createOscillator(), wob = ctx.createOscillator(), wg = G(), f1 = B('bandpass', SHUT[0] * V.z, 2.4), f2 = B('bandpass', SHUT[1] * V.z, 3.4), nose = B('lowpass', V.f * 1.15, 0.7), g1 = G(), g2 = G(), g0 = G(), body = G(), lips = B('lowpass', 700, 0.5), wool = B('lowpass', 2100, 0.5), bus = G();
  osc.type = 'sawtooth'; g1.gain.value = 1.25; g2.gain.value = 0.55; g0.gain.value = 0.8; body.gain.value = 0; bus.gain.value = 1.3 * (300 / V.f) ** 0.45; // (nose: the hum that is always there)
  osc.connect(f1).connect(g1).connect(body); osc.connect(f2).connect(g2).connect(body); osc.connect(nose).connect(g0).connect(body); body.connect(lips).connect(wool).connect(bus); bus.connect(out);
  wob.frequency.value = 6.3; wg.gain.value = V.f * 0.014; wob.connect(wg).connect(osc.frequency); // (a little tremble)
  const F = osc.frequency, A = body.gain, L = lips.frequency; let last = 0;
  F.setValueAtTime(notes[0].f * 0.92, t0); A.setValueAtTime(0.0001, t0);
  notes.forEach((q, i) => {
    const t = t0 + q.t, nx = notes[i + 1], run = i > 0 && q.t - last < 0.01, on = nx && nx.t - (q.t + q.d) < 0.01, [a, b] = VOWELS[q.v], top = q.loud ? 0.62 : 0.5, open = (q.loud ? 2300 : 1500) * (0.8 + 0.2 * V.z);
    // the tune slides from one to the next, and never steps
    if (q.yawn) { F.setTargetAtTime(q.f * 1.25, t, q.d * 0.14); F.setTargetAtTime(q.f * 0.6, t + q.d * 0.42, q.d * 0.22); } else { F.setTargetAtTime(q.f * 1.04, t, 0.02); F.setTargetAtTime(q.f * (q.up ? 1.45 : 0.94), t + q.d * (q.up ? 0.28 : 0.5), q.up ? 0.05 : 0.03); }
    // the lips: 웅 (opens a little, and shuts again), quieter while they are shut
    f1.frequency.setTargetAtTime(a * V.z, t + q.d * 0.06, 0.022); f2.frequency.setTargetAtTime(b * V.z, t + q.d * 0.1, 0.028); L.setTargetAtTime(open, t + q.d * 0.06, 0.02);
    f1.frequency.setTargetAtTime(SHUT[0] * V.z, t + q.d * 0.66, 0.024); f2.frequency.setTargetAtTime(SHUT[1] * V.z, t + q.d * 0.62, 0.028); L.setTargetAtTime(620, t + q.d * 0.66, 0.02);
    if (!run) A.setTargetAtTime(top * 0.35, t - 0.012 > t0 ? t - 0.012 : t0, 0.01);
    A.setTargetAtTime(top, t + q.d * 0.08, 0.018); A.setTargetAtTime(on ? top * (q.laugh ? 0.08 : 0.3) : 0.0001, t + q.d * (on ? 0.68 : q.up ? 0.95 : 0.72), on ? 0.018 : 0.026);
    last = q.t + q.d;
  });
  const end = t0 + dur + 0.18; osc.start(t0); wob.start(t0); osc.stop(end); wob.stop(end);
  osc.onended = () => { for (const n of [osc, wob, wg, f1, f2, nose, g1, g2, g0, body, lips, wool, bus]) n.disconnect(); };
  return () => { const t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0, t, 0.018); }; // (cut short: gone in a moment, without a click)
}
/** say a line, in someone's voice: { dur (s), stop } (silent where there is nothing to say, or no sound now) */
export function speak(text, id) {
  const P = phrase(text, id); let stop = () => {};
  if (P.notes.length) sfx.make((ctx, out) => { stop = sing(ctx, out, P, id, ctx.currentTime + 0.03); });
  return { dur: P.dur, stop: () => stop() };
}
