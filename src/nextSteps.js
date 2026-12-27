// What comes after the first days (다음 안내): two cards, each shown once, each three short lines and no more.
//   free    from Lv.6 on, once what you were in the middle of is done: the land is yours, and here is what is in it
//   igloo   the first time you stand on snow at Lv.8 or over: from then on you can build one, and this is how
// And the glint: when a notice speaks of a button (만들기를 눌러 볼래요?), that button shimmers till it has been tried.
// What has been shown is kept in the save under craft.next, which an older app leaves as it is.
//   ?tip=free | igloo   shows that card as the game opens (testing aid)
export const FREE_LVL = 6, IGLOO_LVL = 8, KNOWS_LVL = 10, WAIT_MS = 6 * 60e3; // (KNOWS: whoever is past this has seen it all for themselves)

const next = (p) => (p.state.craft && p.state.craft.next) || {};
export const wasTold = (p, id) => !!next(p)[id];
export function told(p, id) { if (!p.state.craft) p.state.craft = {}; p.state.craft.next = { ...next(p), [id]: 1 }; p.touch(); }

/** is it time to say the land is theirs? busy: something is under way (a goal, a story's step); stepped: a step has been
 *  finished since they reached the level; waited: ms since then */
export const freeNow = ({ lvl, told: t, busy, stepped, waited }) => !t && lvl >= FREE_LVL && lvl < KNOWS_LVL && (!busy || stepped || waited > WAIT_MS);
/** may an igloo be begun? (one they have already stays theirs) */
export const iglooOpen = (p, has) => has || wasTold(p, 'igloo');
export const iglooNow = ({ lvl, open, snow }) => !open && lvl >= IGLOO_LVL && snow;

const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const CARDS = {
  free: { k: 'From here on', t: 'Go wherever you like', ok: 'Got it!', rows: [
    [I('<rect x="4" y="3" width="16" height="18" rx="4"/><path d="M12 7v6M12 16.500v.5"/>'), 'People who need a hand', 'Look for the ❗ over their heads'],
    [I('<path d="M3 19l6-10 4 6 2-3 6 7zM16 7.500a1.500 1.500 0 1 0 .01 0"/>'), 'Lands you have not seen', 'Desert, swamp, snow, and under the sea'],
    [I('<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>'), 'A house of your own', 'Under Make › Home'],
  ] },
  igloo: { k: 'New', t: 'You can build an igloo', ok: 'Build one', later: 'Later', rows: [
    ['<i>1</i>', 'Choose a spot', 'Level ground, on snow'],
    ['<i>2</i>', 'Saw blocks of snow', 'Drag along the snow'],
    ['<i>3</i>', 'Stack them up', 'Close the roof, put up the entrance'],
  ], foot: 'Auto-build can do it for you too.' },
};

/** the card itself. Shown over the game, which waits; ok(): its button, done(): either way */
export function createCard({ tt }) {
  const el = document.createElement('div'); el.id = 'nextCard'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  document.body.append(el); let at = null;
  function close(yes) { if (!at) return; const a = at; at = null; el.hidden = true; if (yes && a.ok) a.ok(); if (a.done) a.done(yes); }
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { e.stopPropagation(); close(b.classList.contains('ok')); } });
  addEventListener('keydown', (e) => { if (at && (e.code === 'Escape' || e.code === 'Enter')) { e.stopPropagation(); e.preventDefault(); close(e.code === 'Enter'); } }, true);
  return {
    get open() { return !!at; },
    show(id, on = {}) {
      const C = CARDS[id]; if (!C || at) return false; at = on;
      el.innerHTML = `<div class="nc"><small>${tt(C.k)}</small><h2 id="ncT">${tt(C.t)}</h2><ul>${C.rows.map(([i, a, b]) => `<li>${i}<span><b>${tt(a)}</b><small>${tt(b)}</small></span></li>`).join('')}</ul>${C.foot ? `<p>${tt(C.foot)}</p>` : ''}<div class="nc-go">${C.later ? `<button type="button" class="later">${tt(C.later)}</button>` : ''}<button type="button" class="ok">${tt(C.ok)}</button></div></div>`;
      el.setAttribute('aria-labelledby', 'ncT'); el.hidden = false; el.querySelector('.ok').focus({ preventScroll: true }); return true;
    },
  };
}

export const GLINT_MS = 25e3, GLINT_LONG = 10 * 60e3;
/** which button a level's tip speaks of, and the tile behind it (firstTips.js LEVEL_TIPS) */
export const GLINTS = { 2: { btn: 'rideBtn', menu: 'rideMenu', tile: '[data-ride="scooter"]' }, 5: { btn: 'campBtn', menu: 'campMenu', tile: '[data-k="raft"]', where: 'water' }, home: { btn: 'campBtn', menu: 'campMenu', tile: '[data-k="home"]' } };
/** the glint: for a while from when it is spoken of; one that needs a place (by the water) again whenever you are there; till the
 *  tile has been seen where it can be pressed. there(where): are you at such a place. Asked now and then; at(): of the button's id */
export function createGlint({ now = () => performance.now(), there = () => false, $ = (id) => document.getElementById(id) }) {
  let G = null, from = 0, seen = false, asked = -1e9, near = false;
  return {
    start(id) { if (!GLINTS[id]) return; G = GLINTS[id]; from = now(); seen = false; asked = -1e9; },
    /** the id of the button that shimmers now, or '' */
    at() {
      if (!G) return ''; const t = now(), menu = $(G.menu), open = menu && !menu.hidden;
      if (open) { const b = menu.querySelector(G.tile); if (b) { if (!b.classList.contains('glint')) b.classList.add('glint'); if (!b.disabled) seen = true; else from = Math.min(from, t - GLINT_MS); } return ''; }
      if (seen || t - from > (G.where ? GLINT_LONG : GLINT_MS)) { G = null; return ''; }
      if (t - from < GLINT_MS) return G.btn;
      if (t - asked > 1000) { asked = t; near = !!there(G.where); } return near ? G.btn : '';
    },
  };
}
