// The plaza's treats in December (xmasParty.js has the things themselves; main.js wires them in):
//
//   · A gingerbread man, picked up and eaten (the button by one): held in the right hand, brought up to the mouth for
//     three bites, and gone. Twice as quick on your feet for 10 minutes; one at a time (no second while the first
//     still works). The one you ate is gone from the plaza for a minute, then grows back up out of the snow.
//   · The presents round the tree, double-tapped: once a day each (by the Korean date), five things to make with,
//     picked at random from the crafting materials (wood, iron, copper, crystal).

export const GINGER = { mult: 2, secs: 600, reach: 1.7 };
export const GIFT = { n: 5, from: ['wood', 'iron', 'copper', 'quartz'], reach: 10 };
export const EAT_LEN = 2.8; // s: up to the mouth, three bites, down again

/** the Korean calendar day of a moment (ms): 'YYYY-MM-DD' (the presents open again after midnight there) */
export function kstDay(ms) {
  return new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
}
/** may the presents be opened now (once a Korean day) */
export function giftReady(lastDay, ms) {
  return lastDay !== kstDay(ms);
}
/** what is in them: GIFT.n draws from the materials, as { id: count } (rnd: () → 0..1) */
export function rollGift(rnd = Math.random) {
  const out = {};
  for (let i = 0; i < GIFT.n; i++) {
    const id = GIFT.from[Math.min(GIFT.from.length - 1, Math.floor(rnd() * GIFT.from.length))];
    out[id] = (out[id] || 0) + 1;
  }
  return out;
}

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/**
 * eating, t seconds in (0..EAT_LEN): the pose (the right arm up, the hand at the mouth, the head dipping to each
 * bite) and how much of the gingerbread man is left in the hand (1 → 0, a third gone at each bite)
 */
export function eatPose(t) {
  const up = ease(t / 0.55) * (1 - ease((t - (EAT_LEN - 0.5)) / 0.5)); // arm up, then down at the end
  const bites = [0.8, 1.35, 1.9];
  let nod = 0, left = 1;
  for (const b of bites) {
    nod += Math.max(0, 1 - Math.abs(t - b) / 0.18) ** 2; // the head goes to the hand for a bite
    if (t > b) left -= 1 / 3;
  }
  return {
    pose: {
      drop: 0, back: 0, lean: 0.05 * up, twist: -0.12 * up, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04,
      armRX: -1.45 * up, armRZ: -0.45 * up, elbowR: -2.05 * up, // the right hand up at the mouth
      armLX: -0.15 * up, armLZ: -0.1, elbowL: -0.35, // the left loose
      headX: 0.18 * nod - 0.05 * up,
    },
    left: Math.max(0, Math.round(left * 1000) / 1000),
  };
}
