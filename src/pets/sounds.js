// What is heard of them: hardly anything, and only close by. The bell's hiccup rings it, small and high; the star murmurs in its sleep.
import { sfx } from '../sfx.js';
import { bell } from '../echoVoice.js';
import { phrase, sing } from '../folk/voice.js';

const TALK = ['으음… 냐…', '음냐… 별이…', '우웅… 조금만…', '냠… 응…']; let n = 0;
/** what: 'hic' or 'talk'; d: m from you */
export function petSay(what, d) {
  const near = 1 / (1 + d * 0.35); if (near < 0.2) return;
  if (what === 'hic') bell({ f: 1318 + (n++ % 3) * 74, gain: 0.05 * near, wet: 0.15, long: 1.5 });
  if (what === 'talk') sfx.make((ctx, out) => { const g = ctx.createGain(), P = phrase(TALK[n++ % TALK.length], 'somi'); g.gain.value = 0.2 * near; g.connect(out); sing(ctx, g, P, 'somi', ctx.currentTime + 0.03); setTimeout(() => g.disconnect(), (P.dur + 1) * 1000); });
}
