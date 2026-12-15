// Cooking a fish at a lit campfire: eat it for a while of quicker feet and (for better fish) quicker bites.
// Buffs run on the shared clock, so they keep counting down while you're away.
export const COOK = {
  Common: { speed: 0.1, bite: 0, secs: 180, text: '10% faster for 3 min' },
  Uncommon: { speed: 0.15, bite: 0.25, secs: 240, text: 'faster and quicker bites for 4 min' },
  Rare: { speed: 0.25, bite: 0.4, secs: 360, text: 'much faster and quicker bites for 6 min' },
};

import { t as tt } from './i18n.js';

/** "2:05" */
export const mmss = (ms) => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/** the HUD chips for active buffs */
export function buffChips(progress) {
  const out = [];
  const sp = progress.buff('speed'), bi = progress.buff('bite'), si = progress.buff('sight');
  if (sp.k) out.push(`${tt('Swift')} +${Math.round(sp.k * 100)}% · ${mmss(sp.left)}`);
  if (bi.k) out.push(`${tt('Lucky line')} · ${mmss(bi.left)}`);
  if (si.k) out.push(`${tt('Wide eyes')} +${Math.round(si.k)} · ${mmss(si.left)}`);
  const gb = progress.buff('ginger');
  if (gb.k) out.push(`${tt('Gingerbread')} ×${1 + gb.k} · ${mmss(gb.left)}`); // (a plaza's gingerbread man: twice as quick)
  const sd = progress.buff('steady');
  if (sd.k) out.push(`${tt('Steady hands')} · ${mmss(sd.left)}`);
  return out;
}
