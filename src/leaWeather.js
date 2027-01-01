// The weather of the great meadows (초원의 날씨). Most of the day is the plain day there: blue sky, heaped white clouds, a fresh wind in the long
// grass. About once a day something else comes over, each day another thing, never snow (jehoon, Jan 1: "여러 눈을 제외한 날씨가 종종있고 …
// 하루한번정도"): a shower, a fog at dawn, a gale, a grey day, a thunderstorm. And after every rain a great rainbow stands over the land
// ("비온뒤엔 거대한 무지개도").
//
// Told from the shared clock alone (clock.js worldDay), so everyone in the meadows has the same rain and looks at the same rainbow.
// A pure function: leaView.js turns the sky, the grass and the mist by it.
import { hash2, sstep } from './noise.js';

export const KINDS = ['shower', 'storm', 'fog', 'cloudy', 'gale'];
/** what the plain day's sky is like (weather.js fair, with somewhat more cloud) */
export const PLAIN = { state: 'fair', cover: 0.6, mist: 0.1, wind: 0.5, bow: 0 };
const BOW = 0.17; // of a day: how long a rainbow stands after the rain (some two and a half minutes)

/** what comes over on a day, and when (from, to: 0..1 through it). Six days make a round: a shower every third, and the other four, each once, between them */
export function leaEvent(day) {
  const d = Math.floor(day), round = Math.floor(d / 6), n = d - round * 6, h = hash2(d * 7 + 3, 41), h2 = hash2(d * 13 - 5, 17);
  let kind = 'shower';
  if (n % 3) {
    const left = ['storm', 'fog', 'cloudy', 'gale'], slot = n < 3 ? n - 1 : n - 2;
    for (let i = 3; i > 0; i--) { const j = Math.floor(hash2(round * 11 + i, 97 - i) * (i + 1)) % (i + 1); [left[i], left[j]] = [left[j], left[i]]; }
    kind = left[slot];
  }
  // (rain in the afternoon, so that the rainbow after it goes over into the sunset; now and then in the morning)
  const from = kind === 'shower' ? (h < 0.3 ? 0.25 + h2 * 0.05 : 0.43 + h2 * 0.07) : kind === 'storm' ? 0.4 + h2 * 0.06 : kind === 'fog' ? 0.19 : 0.37 + h2 * 0.12;
  return { kind, from, to: from + (kind === 'shower' ? 0.14 : kind === 'storm' ? 0.17 : kind === 'fog' ? 0.17 + h2 * 0.04 : 0.2) };
}

/** the sky of the meadows at a moment, day: the shared clock in days, fractional (or a kind by name, for looking at it: 'rainbow' is a shower just gone).
 *  state: one of weather.js's; cover: how much cloud; mist: how much lies in the valleys; wind: 0 still .. 1 a gale; bow: 0..1 how much of the rainbow there is */
export function leaSky(day, force = null) {
  let e = leaEvent(day), t = day - Math.floor(day);
  if (force) { if (force === 'rainbow') return { ...PLAIN, kind: 'shower', mist: 0.35, bow: 1 }; if (!KINDS.includes(force)) return { ...PLAIN, kind: null }; e = { kind: force, from: t - 0.1, to: t + 0.06 }; }
  const { kind, from, to } = e, S = { ...PLAIN, kind: null };
  if (t < 0.19 || t > 0.81) S.cover = 0.3; else if (t > 0.7) S.cover = 0.52; // (starry nights; and the evening's clouds stand apart, for the sun to light)
  if (t < 0.34 && t > 0.2) S.mist = Math.max(S.mist, 0.75 * sstep(0.2, 0.235, t) * (1 - sstep(0.28, 0.34, t))); // (a little of it in the valleys at every dawn)
  const wet = kind === 'shower' || kind === 'storm', before = wet ? 0.035 : 0;
  if (t >= from - before && t < to) {
    S.kind = kind;
    if (t < from) { S.state = 'cloudy'; S.cover = 0.8; S.wind = 0.75; } // (it clouds over first)
    else if (kind === 'storm') { S.state = t < to - 0.045 ? 'storm' : 'rain'; S.cover = null; S.wind = 1; S.mist = 0.3; }
    else if (kind === 'shower') { S.state = 'rain'; S.cover = null; S.wind = 0.7; S.mist = 0.3; }
    else if (kind === 'fog') { S.state = 'fog'; S.cover = 0.3; S.wind = 0.08; S.mist = 1; }
    else if (kind === 'cloudy') { S.state = 'cloudy'; S.cover = 0.74; S.wind = 0.6; S.mist = 0.2; }
    else { S.cover = 0.66; S.wind = 1; S.mist = 0; } // (a gale under a bright, torn sky)
  } else if (wet && t >= to && t < to + BOW) {
    const q = t - to; S.kind = kind; S.cover = 0.5; S.mist = 0.35 * (1 - sstep(0.06, BOW, q)) + PLAIN.mist;
    S.bow = sstep(0.008, 0.035, q) * (1 - sstep(BOW - 0.05, BOW, q));
  }
  return S;
}
