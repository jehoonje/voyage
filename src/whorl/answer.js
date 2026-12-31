// How a lone tree answers a call (나무의 대답). One who calls out beside it is answered: their voice gets there, the light comes up in its leaves, slowly
// and not very bright, and with it at its fullest it takes them over. A call from farther off, or someone else's, only gets a glimmer: enough to
// see that it was heard. The same tree here and in there, the same answer. No three.js, no page: the tests step it.
export const REACH = 16; // m: this near its trunk one is beside it
export const HEARD = 400, OTHERS = 200; // m: how far off it still hears one's own voice, and someone else's
export const STAY = 30; // m: gone farther than this before it is done, and it lets one be
export const FULL = 0.6, FAINT = 0.24, IDLE = 0; // how much of its light (leaTree.js glow)
export const VOICE = 0.45, RISE = 1.5, TAKE = 2.3, FADE = 3; // s: till it stirs, coming up, till it takes one over, going down again
const SOUND = 343, ease = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** cross(): take them over (false: not just now). sound(k): it answers, 1 in full, less for a glimmer */
export function createAnswer({ cross, sound = () => {} }) {
  let kind = null, t = 0, wait = 0, from = 0, level = 0, rung = false, asked = false;
  const begin = (k, w) => { kind = k; wait = w; t = 0; from = level; rung = asked = false; };
  return {
    /** its light just now, 0 … FULL */
    get level() { return level; },
    /** it is about to take one over */
    get taking() { return kind === 'take'; }, get kind() { return kind; },
    /** one has called out, d m from it */
    called(d) { if (kind === 'take' || (kind === 'over' && t === 0)) return; if (d <= REACH) begin('take', VOICE); else if (d <= HEARD) begin('faint', d / SOUND + 0.2); },
    /** someone else has, d m from it, `mine` m from oneself: seen as light, a moment after they are heard; it takes only them */
    heard(d, mine = 0) { if (kind === 'take' || kind === 'over' || d > OTHERS) return; begin(d <= REACH ? 'other' : 'faint', d / SOUND + mine / SOUND + 0.2); },
    /** the lands have changed places: the tree one now stands by is the one alight. It goes down when one can see it (tick's hold) */
    over() { kind = 'over'; t = 0; level = FULL; from = FULL; }, quiet() { kind = null; level = 0; },
    /** dt s on, d m from it. may: it could take one; hold: all is white, it waits */
    tick(dt, d, may, hold) {
      if (!kind) { if (level > 0) level = Math.max(0, level - dt * FULL / FADE); return level; }
      if (kind === 'over') { if (!hold) t += dt; level = FULL * (1 - ease(t / FADE)); if (t >= FADE) { kind = null; level = 0; } return level; }
      if (hold) return level;
      t += dt; if (kind === 'take' && !asked && (d > STAY || !may)) { kind = null; return level; }
      const s = t - wait, top = kind === 'faint' ? FAINT : FULL; if (s <= 0) return level; if (!rung) { rung = true; sound(kind === 'faint' ? 0.35 : 1); }
      if (kind === 'take') { level = from + (top - from) * ease(s / RISE); if (t >= TAKE && !asked) { asked = true; if (cross() === false) kind = null; } else if (asked && t > TAKE + 1) kind = null; }
      else { const up = kind === 'faint' ? 0.7 : RISE, k = Math.min(1, s / up); level = k < 1 ? from + (top - from) * ease(k) : top * (1 - ease((s - up - (kind === 'faint' ? 0.2 : 0.8)) / (kind === 'faint' ? 1.8 : FADE))); if (k >= 1 && level <= 0.001) { kind = null; level = 0; } }
      return level;
    },
  };
}
