// Cooking a fish at a lit campfire: eat it for a while of quicker feet and (for better fish) quicker bites.
// Buffs run on the shared clock, so they keep counting down while you're away.
export const COOK = {
  Common: { speed: 0.1, bite: 0, secs: 180, text: '3분 동안 발이 10% 빨라져요' },
  Uncommon: { speed: 0.15, bite: 0.25, secs: 240, text: '4분 동안 발이 빠르고 입질도 잦아요' },
  Rare: { speed: 0.25, bite: 0.4, secs: 360, text: '6분 동안 발이 크게 빨라지고 입질도 잦아요' },
};

/** "2:05" */
export const mmss = (ms) => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/** the HUD chips for active buffs */
export function buffChips(progress) {
  const out = [];
  const sp = progress.buff('speed'), bi = progress.buff('bite');
  if (sp.k) out.push(`빠른 발 +${Math.round(sp.k * 100)}% · ${mmss(sp.left)}`);
  if (bi.k) out.push(`입질 행운 · ${mmss(bi.left)}`);
  return out;
}
