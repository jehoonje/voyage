// Emoji: a picture that pops up over someone's head for a moment (the Emote tray's first tab). It can go up while
// walking, swimming or riding: nothing of the body moves. Others see it by its name (net.js, ev 'emoji'), never by a
// character sent across, so only what is on this list can ever show; apps from before this let the event pass.
export const EMOJI = { // name → [the character, its label]
  smile: ['😀', 'Smile'], lol: ['😂', 'Laughing'], love: ['😍', 'Love it'], wow: ['😮', 'Wow'], sad: ['😢', 'Sad'], angry: ['😡', 'Angry'],
  good: ['👍', 'Good'], hi: ['👋', 'Hi'], heart: ['❤️', 'Heart'], party: ['🎉', 'Hooray'], sleepy: ['💤', 'Zzz'], what: ['❓', 'What?'],
};
export const EMOJI_SECS = 3, EMOJI_GAP = 0.6; // how long one stays up, and the least time between two of yours

/** is it one of ours? (the name comes from another player's app) */
export const isEmoji = (k) => typeof k === 'string' && Object.hasOwn(EMOJI, k);

/** the bubbles, drawn in `host` (#names): one per person (id), put where their head is each frame */
export function createEmojiPops(host) {
  const live = new Map(); // id → { el, t }
  function drop(id) { const p = live.get(id); if (p) { p.el.remove(); live.delete(id); } }
  return {
    show(id, k) {
      if (!isEmoji(k)) return false;
      drop(id); // a new one takes the place of the last
      const el = document.createElement('div');
      el.className = 'emo-pop'; el.hidden = true;
      const i = document.createElement('i'); i.textContent = EMOJI[k][0]; el.append(i);
      host.append(el);
      live.set(id, { el, t: 0 });
      return true;
    },
    has: (id) => live.has(id),
    /** each frame, for someone with one up: x, y = the bubble's foot on the screen, or no place (off screen) */
    place(id, dt, x, y) {
      const p = live.get(id); if (!p) return;
      p.t += dt;
      if (p.t >= EMOJI_SECS) { drop(id); return; }
      const off = x === undefined;
      if (p.el.hidden !== off) p.el.hidden = off;
      if (!off) p.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
      p.el.classList.toggle('out', p.t > EMOJI_SECS - 0.25);
    },
    drop,
  };
}
