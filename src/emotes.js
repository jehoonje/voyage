// Emotes (the Emote menu; keys 1–5 for the first five): most are Mixamo clips (tools/emote-clips.mjs → character/emoteClips.js)
// played over the body; sitting and lying down are poses. Plus the trophy pose for a big catch.
// Old apps (1.1.1 and before) know wave, cheer, sit, clap and lie by name and draw their own; a name they don't know
// (net.js: EMOTES[k]) they let pass, so a new emote just isn't seen there.
// Poses use the same channels as actions.js; other players see them through net.js.
import EMOTE_CLIPS from './character/emoteClips.js';
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const SIT_FLOOR = { ...STAND, drop: -0.76, back: -0.3, lean: -0.05, legL: -1.75, legR: -1.6, kneeL: 1.75, kneeR: 1.65, armLX: -0.55, armRX: -0.55, armLZ: 0.2, armRZ: -0.2, elbowL: -0.85, elbowR: -0.85 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** an emote that plays a clip over the body (character/emoteClips.js): once through (or `times` through; 0 = over and
 *  over until you move). The first moment is standing, so the same emote again starts its clip again. `cam`: your own
 *  camera comes round in front for it (main.js). */
const CLIP_IN = 0.05;
function clipEmote(label, clip, key, group, times = 1) {
  const len = EMOTE_CLIPS[clip] ? EMOTE_CLIPS[clip].duration : 2;
  return { label, key, group, clip, cam: true, dur: times ? CLIP_IN + len * times - 0.04 : 0, pose: (t) => ({ ...STAND, clip: t > CLIP_IN ? clip : null }) };
}

/** each emote: how long it lasts (0 = until you move) and its pose at time t */
export const EMOTES = {
  wave: clipEmote('Wave', 'emWave', 'Digit1', 'greet'),
  bow: clipEmote('Bow', 'emBow', null, 'greet'),
  raise: clipEmote('Me!', 'emRaise', null, 'greet'),
  call: clipEmote('Yoo-hoo!', 'emCall', null, 'greet'),
  no: clipEmote('Nah', 'emNo', null, 'greet'),
  fight: clipEmote('You got this!', 'emFight', null, 'greet'),
  cheer: clipEmote('Cheer', 'emCheer', 'Digit2', 'mood'),
  clap: clipEmote('Clap', 'emClap', 'Digit4', 'mood', 2),
  shy: clipEmote('Shy', 'emShy', null, 'mood'),
  surprise: clipEmote('Surprised', 'emSurprise', null, 'mood'),
  shrug: clipEmote('Shrug', 'emShrug', null, 'mood'),
  think: clipEmote('Thinking', 'emThink', null, 'mood'),
  chicken: clipEmote('Chicken dance', 'emChicken', null, 'play', 0),
  dance: clipEmote('Dance', 'emDance', null, 'play', 0),
  flip: clipEmote('Backflip', 'emFlip', null, 'play'),
  flex: clipEmote('Flex', 'emFlex', null, 'play'),
  look: clipEmote('Look far', 'emLook', null, 'rest'),
  stretch: clipEmote('Stretch', 'emStretch', null, 'rest'),
  sit: {
    label: 'Sit', key: 'Digit3', dur: 0, group: 'rest',
    pose: (t) => {
      const k = ease(t / 0.7), breath = Math.sin(t * 1.4) * 0.03;
      const o = {};
      for (const c in SIT_FLOOR) o[c] = STAND[c] + (SIT_FLOOR[c] - STAND[c]) * k;
      o.lean += breath; return o;
    },
  },
  // lie back in the grass and look at the sky (until you move): sit down first, then ease onto your back
  // into a held Mixamo pose (tools/pose-convert.mjs → character/poses.js)
  lie: {
    label: 'Lie down', key: 'Digit5', dur: 0, group: 'rest',
    pose: (t) => {
      const k = ease(t / 0.55), o = {};
      for (const c in SIT_FLOOR) o[c] = STAND[c] + (SIT_FLOOR[c] - STAND[c]) * k;
      if (t > 0.45) o.clip = 'lie';
      return o;
    },
  },
};

/** both hands overhead holding a fish up, bouncing a little */
export function trophyPose(t) {
  const up = ease(t / 0.4), b = Math.abs(Math.sin(t * 5.5));
  return { ...STAND, drop: -0.08 * b, kneeL: 0.04 + 0.2 * b, kneeR: 0.04 + 0.2 * b,
    armLX: -3.05 * up, armRX: -3.05 * up, armLZ: 0.16 * up, armRZ: -0.16 * up, elbowL: -0.05 * up, elbowR: -0.05 * up, lean: -0.06 * up, headX: -0.3 * up };
}

/** sitting by a fire (also used for other players sitting at one) */
export const FIRE_SIT = { ...STAND, drop: -0.76, back: -0.3, lean: -0.1, legL: -2.0, legR: -1.9, kneeL: 1.5, kneeR: 1.45, armLX: -0.9, armRX: -0.9, armLZ: 0.1, armRZ: -0.1, elbowL: -0.55, elbowR: -0.55 };

/** the player's own emote state */
export function createEmotes({ onEmote }) {
  let cur = null, t = 0;
  return {
    get current() { return cur; },
    play(name) {
      if (!EMOTES[name]) return;
      cur = name; t = 0;
      onEmote && onEmote(name);
    },
    stop() { if (cur) { cur = null; onEmote && onEmote(null); } },
    /** pose for this frame, or null */
    update(dt) {
      if (!cur) return null;
      t += dt;
      const e = EMOTES[cur];
      if (e.dur && t >= e.dur) { cur = null; return null; }
      return e.pose(t);
    },
  };
}
