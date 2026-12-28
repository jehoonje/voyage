// Crafting: what you bring back from the mines and the woods, turned into the four things that make
// exploring easier — a sturdy pick, a brighter lantern, boots with a longer stride, and a compass
// that points at the nearest mine. Each one is made once and kept in the save.
//
// The effects are handed out through `bonus(id)` so the systems that own them stay in charge:
// the pick decides how many swings a seam takes, the lantern how far its light reaches, the boots
// your pace, the compass a line on the HUD.
//
// Under what you make stands what the people of the land give for a favour (folk/givers.js): greyed, with who gives it and
// what to do now, until it is yours.
import { ORES } from './mines.js';
import { REWARDS } from './folk/rewards.js';
import { t as tt } from './i18n.js';

export const GEAR = {
  pickaxe: {
    name: 'Sturdy Pickaxe', at: 'Iron head, ash handle',
    cost: { iron: 2, wood: 3 }, text: 'Mines in two swings, with one extra ore · fells a tree in two',
  },
  lantern: {
    name: 'Bright Lantern', at: 'Copper fittings, a cut crystal',
    cost: { copper: 1, quartz: 1, wood: 2 }, text: 'Lights twice as far into the dark',
  },
  boots: {
    name: 'Trail Boots', at: 'Soft copper-tanned leather',
    cost: { copper: 1, quartz: 2 }, text: 'Walk 10% faster',
  },
  compass: {
    name: 'Explorer’s Compass', at: 'A crystal set in iron',
    cost: { iron: 1, quartz: 2 }, text: 'Points the way to the nearest mine',
  },
  rifle: {
    name: 'Hunting Rifle', at: 'A walnut stock, a crystal-glassed scope',
    cost: { iron: 3, copper: 1, quartz: 1, wood: 4 }, text: 'Raise the scope and hunt in the hunting grounds', lvl: 6,
  },
  // worn from the bag (a double tap); its button sits over Run (grapple.js, main.js)
  grapple: {
    name: 'Grapple Hook', at: 'Forged iron prongs, a coil of line',
    cost: { iron: 20, copper: 10 }, text: 'Shoot a line into a tree and be hauled to it · from tree to tree in the air', lvl: 10,
  },
};
export const GEAR_ORDER = ['pickaxe', 'lantern', 'boots', 'compass', 'rifle', 'grapple'];

const STUFF = { wood: 'Wood', iron: 'Iron ore', copper: 'Copper ore', coal: 'Coal', quartz: 'Crystal' };
const ORE_NAME = (id) => tt(STUFF[id] || (ORES[id] ? ORES[id].label : id));
export const GEAR_ICON = {
  pickaxe: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 33l16-16" stroke="#8a5a32" stroke-width="3" stroke-linecap="round"/><path d="M18 12c6-5 12-4 16 1-5 1-8 3-10 6z" fill="#b9c0c6"/><path d="M20 16c-3-4-8-5-12-3 4 1 6 3 7 6z" fill="#98a1a8"/></svg>`,
  lantern: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M17 10h6M16 14h8l2 16H14z" fill="#c9a06a"/><path d="M16 16h8l1.4 12H14.6z" fill="#ffd98a" opacity=".85"/><path d="M20 6a4 4 0 014 4h-8a4 4 0 014-4z" fill="none" stroke="#9aa3a8" stroke-width="2"/></svg>`,
  boots: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 8h8v14l8 5v5H10V8z" fill="#7a5532"/><path d="M10 28h18v4H10z" fill="#4b3a26"/><path d="M14 12h4M14 17h4" stroke="#c9a06a" stroke-width="1.4"/></svg>`,
  compass: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="#8d9aa8"/><circle cx="20" cy="20" r="10" fill="#f0e6cf"/><path d="M20 12l3 9h-6z" fill="#c2452f"/><path d="M20 28l-3-9h6z" fill="#4b5a66"/></svg>`,
  rifle: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 26l10-3 20-6 2 3-19 6-3 6-5 1z" fill="#7a4e2c"/><path d="M14 22l22-7 1 2-22 7z" fill="#3a3d42"/><rect x="17" y="14" width="11" height="4" rx="2" fill="#2b2d30" transform="rotate(-17 22 16)"/><circle cx="28.5" cy="12.8" r="2.2" fill="#9fd8ff" opacity=".7"/></svg>`,
  grapple: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 8v20" stroke="#3a3f45" stroke-width="3" stroke-linecap="round"/><path d="M20 28c-6 0-9-3-9-7M20 28c6 0 9-3 9-7M20 30v3" stroke="#b8bec4" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="20" cy="7" r="3" fill="none" stroke="#3a3f45" stroke-width="2"/><path d="M23 9c6 1 9 5 8 9" stroke="#d9d2bf" stroke-width="1.8" fill="none"/></svg>',
};

/** how long a piece of gear takes to make at the bench */
export const CRAFT_SECS = 2.4;

export function createCrafting({ progress, onMade, build = null, P = null, gifts = null }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('craft'), list = $('craftList'), note = $('craftNote');
  const has = (id) => !!(progress.state.craft && progress.state.craft[id]);
  const count = (id) => (progress.count ? progress.count(id) : 0);

  if ($('craftClose')) $('craftClose').addEventListener('click', () => setOpen(false));

  function costLine(cost) {
    return Object.entries(cost).map(([id, n]) => `${ORE_NAME(id)} ${count(id)}/${n}`).join(' · ');
  }
  function canMake(cost, g) {
    if (g && g.lvl && progress.state.lvl < g.lvl) return false;
    return Object.entries(cost).every(([id, n]) => count(id) >= n);
  }
  const lvlLock = (g) => (g.lvl && progress.state.lvl < g.lvl ? tt('Lv.{n}', { n: g.lvl }) + ' · ' : '');

  /** what the people give: gifts() → { parts (givers.js giftParts), from, quest, more (giftHead) } */
  function giftRows() {
    const G = gifts && gifts(); if (!G) return '';
    const all = G.parts.reduce((n, p) => n + p.rows.length, 0), have = G.parts.reduce((n, p) => n + p.have, 0);
    return `<li class="part big"><b>${tt('From the people you meet')}</b><span>${have}/${all}</span><small>${G.from ? tt('Do them a favour and it is yours · they begin to ask at Lv.{n}', { n: G.from }) + ' · <span>' + tt('You are Lv.{n}', { n: progress.state.lvl }) + '</span>' : (G.quest ? tt('Finish the quest you are on, and you can take another · {quest}', { quest: G.quest }) : tt('Do them a favour and it is yours · look for the ❗ over their heads') + (G.more ? ' · ' + tt('more of them ask at Lv.{n}', { n: G.more }) : ''))}</small></li>`
      + G.parts.map((p) => `<li class="part"><b>${tt(p.title)}</b><span>${p.have}/${p.rows.length}</span></li>` + p.rows.map(({ id, own, how }) => {
        const R = REWARDS[id];
        return `<li class="gift${own ? '' : ' off'}" data-gift="${id}"><span class="ico">${R.icon}</span><span class="txt"><b>${tt(R.name)}</b><small>${tt(R.desc)}</small>`
          + (own ? '' : `<small class="getby"><b>${how.from}</b>${how.next ? ' · ' + how.next : ''}</small>`) + `</span>${own ? `<span class="num">${tt('Yours')}</span>` : ''}</li>`;
      }).join('')).join('');
  }

  function render() {
    if (!list) return;
    const made = GEAR_ORDER.filter(has).length;
    if (note) note.textContent = made === GEAR_ORDER.length ? tt(gifts ? 'You have made all there is to make.' : 'Your kit is complete.') : tt('{n} of {all} made · from what you mine', { n: made, all: GEAR_ORDER.length });
    list.innerHTML = GEAR_ORDER.map((id) => {
      const g = GEAR[id], own = has(id), ok = canMake(g.cost, g);
      const right = own ? `<span class="num">${tt('Made')}</span>` : `<button class="use" data-make="${id}"${ok ? '' : ' disabled'}>${tt('Make')}</button>`;
      return `<li class="${own ? '' : ok ? '' : 'locked'}"><span class="ico">${GEAR_ICON[id]}</span>`
        + `<span class="txt"><b>${tt(g.name)}</b><small>${tt(g.text)} · ${own ? tt(g.at) : lvlLock(g) + costLine(g.cost)}</small></span>${right}</li>`;
    }).join('') + giftRows();
  }

  function setOpen(open, which) {
    if (!panel) return;
    panel.hidden = !open;
    const btn = $('craftBtn');
    if (btn) btn.setAttribute('aria-expanded', open);
    if (open) { render(); if (list) list.scrollTop = 0; }
    void which;
  }

  /** the gear comes together in the hands: a few seconds at the bench, then it is yours */
  function finish(id) {
    const g = GEAR[id];
    if (!g || has(id)) return false;
    if (!canMake(g.cost, g)) {
      if (g.lvl && progress.state.lvl < g.lvl) { progress.toast('Craft', tt('The {gear} opens at Lv.{n}', { gear: tt(g.name), n: g.lvl }), tt('You are Lv.{n}', { n: progress.state.lvl })); return false; }
      progress.toast('Craft', tt('Not enough for the {gear}', { gear: tt(g.name) }), costLine(g.cost));
      return false;
    }
    for (const [k, n] of Object.entries(g.cost)) progress.takeItem(k, n);
    if (!progress.state.craft) progress.state.craft = {};
    progress.state.craft[id] = true;
    progress.gain(20);
    progress.toast('Crafted', tt(g.name), tt(g.text));
    render();
    if (onMade) onMade(id);
    return true;
  }

  function make(id) {
    const g = GEAR[id];
    if (!g || has(id)) return false;
    if (!canMake(g.cost, g)) {
      if (g.lvl && progress.state.lvl < g.lvl) { progress.toast('Craft', tt('The {gear} opens at Lv.{n}', { gear: tt(g.name), n: g.lvl }), tt('You are Lv.{n}', { n: progress.state.lvl })); return false; }
      progress.toast('Craft', tt('Not enough for the {gear}', { gear: tt(g.name) }), costLine(g.cost));
      return false;
    }
    if (build && build.start) {
      const ok = build.start({ label: tt('Making the {gear}', { gear: tt(g.name) }), secs: CRAFT_SECS, done: () => finish(id) });
      if (ok && P) build.anchor(P.x, P.z);
      return ok;
    }
    return finish(id);
  }

  if (list) list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-make]');
    if (b && !b.disabled) make(b.dataset.make);
  });
  if (panel) panel.addEventListener('pointerdown', (e) => e.stopPropagation()); // keep taps off the joystick

  return {
    GEAR,
    has,
    make,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(panel ? panel.hidden : false),
    render,
    /** 1 when nothing is made: the multipliers the game asks for */
    bonus(id) {
      if (!has(id)) return 1;
      return id === 'boots' ? 1.1 : id === 'lantern' ? 2 : 1;
    },
    get made() { return GEAR_ORDER.filter(has); },
  };
}
