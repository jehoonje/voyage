// Bag panel with three tabs: what you carry (slots), the field guide (every fish, how many, your
// best size), and terrain (the nine terrains and the perk each one gave). Plus the "+1" pickup flash.
import { CAMP_COST, SIGN_COST } from './actions.js';
import { RAFT_COST } from './raft.js';
import { SPECIES } from './fishing.js';
import { PERKS } from './perks.js';
import { BIOME_NAME } from './world.js';
import { COOK } from './cooking.js';

const ICON_WOOD = `<svg viewBox="0 0 40 40" aria-hidden="true">
  <rect x="4" y="13" width="24" height="14" rx="2" fill="#7a5532"/>
  <path d="M8 16h14M7 20h17M9 24h12" stroke="#5c3f24" stroke-width="1.4" stroke-linecap="round"/>
  <ellipse cx="29" cy="20" rx="7" ry="7" fill="#e3c08a"/>
  <circle cx="29" cy="20" r="4.4" fill="none" stroke="#b98d55" stroke-width="1.2"/>
  <circle cx="29" cy="20" r="1.8" fill="#b98d55"/>
</svg>`;

/** a little fish icon in a species' colours */
const fishIcon = (body, fin, long = false) => `<svg viewBox="0 0 40 40" aria-hidden="true">
  ${long ? `<path d="M3 20c4-4 20-5 28-1l6-3v8l-6-3c-8 4-24 3-28-1z" fill="${body}"/>`
    : `<path d="M6 20c5-8 15-10 22-4l6-5v18l-6-5c-7 6-17 4-22-4z" fill="${body}"/><path d="M15 12c3-3 8-3 10 0zM15 28c3 3 8 3 10 0z" fill="${fin}"/>`}
  <circle cx="${long ? 8 : 12}" cy="18.5" r="1.8" fill="#111"/>
</svg>`;
const BASE_COL = { minnow: ['#c98fb0', '#b0789a'], clown: ['#e8741c', '#f4f2ea'], tang: ['#2f5fb0', '#f2c21a'], snapper: ['#d0503a', '#e89a3a'] };
const hex = (c) => '#' + c.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('');

export const ITEMS = {
  wood: { name: 'Wood', desc: `From chopping trees. A camp takes ${CAMP_COST}, a raft ${RAFT_COST}, a sign ${SIGN_COST}. Doesn't take a bag slot.`, icon: ICON_WOOD },
  shell: {
    name: 'Shell',
    desc: 'From a beach. Pale, smooth, still cold. Doesn\'t take a bag slot.',
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 34C11 34 5 27 5 19c0-1 1-2 2-1 3 3 5 5 13 5s10-2 13-5c1-1 2 0 2 1 0 8-6 15-15 15z" fill="#f4e7cd"/><path d="M20 23V11M12 24l3-12M28 24l-3-12M20 11c-4 0-6 5-6 12M20 11c4 0 6 5 6 12" stroke="#cdb387" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>`,
  },
  berry: {
    name: 'Berries',
    desc: 'From a bush in the woods. Sweet, a little tart. Doesn\'t take a bag slot.',
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="15" cy="22" r="6.5" fill="#9c2b3d"/><circle cx="25" cy="25" r="6" fill="#b03346"/><circle cx="21" cy="15" r="5.5" fill="#a82f42"/><path d="M21 9c1-3 4-4 6-3" stroke="#4c7038" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  },
  mushroom: {
    name: 'Glow cap',
    desc: 'From the shade of a wood. It keeps a little light in it. Doesn\'t take a bag slot.',
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="26" rx="5" ry="9" fill="#d6e3d0"/><path d="M5 19c0-7 7-12 15-12s15 5 15 12c0 2-2 3-4 3H9c-2 0-4-1-4-3z" fill="#2f9e94"/><circle cx="20" cy="9" r="12" fill="#7bffe0" opacity=".18"/></svg>`,
  },
  flowers: {
    name: 'Wildflowers',
    desc: 'From a meadow. They do not last long, but they are pretty. Doesn\'t take a bag slot.',
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 36V18M14 36l1-12M26 36l-1-13" stroke="#4a6b32" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="13" r="5" fill="#f3e6ef"/><circle cx="14" cy="22" r="4" fill="#d9a4c9"/><circle cx="26" cy="20" r="4" fill="#f2cf5e"/></svg>`,
  },
  fruit: {
    name: 'Cactus fruit',
    desc: 'From a desert cactus. Warm from the sun, worth the spines. Doesn\'t take a bag slot.',
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="23" rx="9" ry="10" fill="#d2455a"/><path d="M20 13c0-3 1-5 3-6" stroke="#e9a24a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 17l-3-3M24 30l3 3M27 19l3-2M12 26l-3 2" stroke="#f0e2d0" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  },
  crystal: {
    name: 'Ice crystal',
    desc: 'From a snowfield. Cold enough to sting through a glove. Doesn\'t take a bag slot.',
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l9 12-9 20-9-20z" fill="#c7e0ef"/><path d="M20 4v32M11 16h18" stroke="#9fd8f0" stroke-width="1.3" fill="none"/></svg>`,
  },
};
const ORE_ICON = (rock, vein) => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 28l6-16 14-3 8 12-6 12-14 2z" fill="${rock}"/><path d="M9 26l5-13 11-2 6 9-4 9-11 2z" fill="${rock}" opacity=".55"/><path d="M14 24l4-6 4 3 3-4 4 6-5 6-7 1z" fill="${vein}"/></svg>`;
for (const [id, ore] of Object.entries({
  iron: ['Iron ore', 'From a seam in a mine or a mountain outcrop. Heavy, grey, rings under the pick. Doesn\'t take a bag slot.', '#6f7a86', '#a9b6c4'],
  copper: ['Copper ore', 'From a seam in a mine. Green streaks through the stone. Doesn\'t take a bag slot.', '#6b6a5a', '#8fae72'],
  coal: ['Coal', 'From a seam in a mine. Light, black, marks your hands. Doesn\'t take a bag slot.', '#3b3835', '#1c1a18'],
  quartz: ['Crystal', 'From a seam in a mine. Pale and clear, cold to hold. Doesn\'t take a bag slot.', '#6f7378', '#bfe2e8'],
})) ITEMS[id] = { name: ore[0], desc: ore[1], icon: ORE_ICON(ore[2], ore[3]) };

for (const [id, sp] of Object.entries(SPECIES)) {
  const [b, f] = sp.tint ? [hex(sp.tint), hex(sp.tint.map((v) => v * 0.75))] : BASE_COL[sp.model];
  const cook = COOK[sp.rarity];
  ITEMS['fish_' + id] = { name: sp.label, desc: `${sp.hint}. Cooked: ${cook.text}.`, icon: fishIcon(b, f, !!sp.stretch), species: id };
}

const TERRAINS = ['meadow', 'forest', 'jungle', 'beach', 'desert', 'river', 'sea', 'mountain', 'snow'];

export function createInventory(progress, { canCook, onCook, bitingNow } = {}) {
  const $ = (id) => document.getElementById(id);
  const btn = $('bagBtn'), panel = $('bag'), list = $('bagList'), empty = $('bagEmpty'), badge = $('bagCount'), pickup = $('pickup');
  let tab = 'bag';

  function renderBag() {
    const rows = Object.keys(ITEMS).filter((id) => progress.count(id) > 0);
    const total = rows.reduce((s, id) => s + progress.count(id), 0);
    badge.hidden = total === 0;
    badge.textContent = total > 99 ? '99+' : total;
    if (panel.hidden) return;
    const sl = progress.slots(), cook = canCook && canCook();
    const mines = progress.minesFound ? progress.minesFound() : 0;
    $('bagSlots').textContent = `${sl.used} / ${sl.max} slots used` + (cook ? ' · by a fire: cook a fish for a boost' : '')
      + (mines ? ` · ${mines} mine${mines > 1 ? 's' : ''} found` : '');
    empty.hidden = rows.length > 0;
    list.innerHTML = rows.map((id) => {
      const it = ITEMS[id];
      const use = cook && it.species ? `<button class="use" data-cook="${it.species}">Cook</button>` : '';
      return `<li><span class="ico">${it.icon}</span><span class="txt"><b>${it.name}</b><small>${it.desc}</small></span><span class="num">×${progress.count(id)}${use}</span></li>`;
    }).join('');
  }

  function renderFish() {
    const codex = progress.state.codex, now = new Set(bitingNow ? bitingNow() : []);
    const ids = Object.keys(SPECIES), got = ids.filter((id) => codex[id] && codex[id].n > 0).length;
    $('fishCount').textContent = `${got} / ${ids.length} species caught` + (now.size ? ' · blue tags: biting where you stand' : '');
    $('fishList').innerHTML = ids.map((id) => {
      const sp = SPECIES[id], c = codex[id], it = ITEMS['fish_' + id];
      const tags = `<span class="tag${sp.rarity === 'Rare' ? ' rare' : ''}">${sp.rarity}</span>${now.has(id) ? '<span class="tag now">Biting now</span>' : ''}`;
      if (!c || !c.n) return `<li class="locked"><span class="ico">${it.icon}</span><span class="txt"><b>${sp.label}${tags}</b><small>${sp.hint} · ${sp.cm[0]}–${sp.cm[1]} cm</small></span><span class="num">–</span></li>`;
      return `<li><span class="ico">${it.icon}</span><span class="txt"><b>${sp.label}${tags}</b><small>${sp.hint} · first caught in ${BIOME_NAME[c.where] || 'the wild'}</small></span><span class="num">${c.best} cm<small>best · ×${c.n}</small></span></li>`;
    }).join('');
  }

  function renderLand() {
    const found = progress.state.biomes;
    $('landCount').textContent = `${TERRAINS.filter((b) => found.has(b)).length} / 9 terrains found · each one gives a perk`;
    $('landList').innerHTML = TERRAINS.map((b) => {
      const has = found.has(b);
      return `<li class="${has ? '' : 'locked'}"><span class="ico"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="${has ? '#e8b15a' : '#6b6b6b'}"/><path d="M12 24l5-7 4 5 3-3 4 5z" fill="#2a1a06"/></svg></span>
        <span class="txt"><b>${BIOME_NAME[b]}</b><small>${has ? PERKS[b].text : 'Find this terrain to unlock: ' + PERKS[b].text}</small></span><span class="num">${has ? '✓' : ''}</span></li>`;
    }).join('');
  }

  function renderLog() {
    const p = progress;
    const lines = [
      ['Mines found', p.minesFound ? p.minesFound() : 0, 'A timbered mouth in the mountains, with ore in the walls'],
      ['Altars opened', p.ruinsFound ? p.ruinsFound() : 0, 'Runes touched in the order the marks asked'],
      ['Rides unlocked', [2, 4, 6].filter((l) => (p.state.lvl || 1) >= l).length, 'Scooter, buggy, hovercraft'],
      ['Gear made', p.state.craft ? Object.keys(p.state.craft).length : 0, 'Pickaxe, lantern, boots, compass'],
      ['Fish recorded', Object.values(p.state.codex || {}).filter((c) => c && c.n).length, 'In the field guide'],
      ['Terrains walked', (p.state.biomes || new Set()).size, 'Of the nine'],
      ['Stars named', (p.state.stars || []).length, 'Of the eight constellations'],
    ];
    $('logCount').textContent = 'An explorer\u2019s journal · what you have found so far';
    $('logList').innerHTML = lines.map(([n, v, d]) => `<li><span class="ico"><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="5" width="24" height="30" rx="3" fill="#3d4a52"/><path d="M13 14h14M13 20h14M13 26h9" stroke="#e8dcbe" stroke-width="1.6"/></svg></span>`
      + `<span class="txt"><b>${n}</b><small>${d}</small></span><span class="num">${v}</span></li>`).join('');
  }

  function render() {
    renderBag();
    if (panel.hidden) return;
    if (tab === 'fish') renderFish();
    if (tab === 'land') renderLand();
    if (tab === 'log') renderLog();
  }
  function show(which) {
    tab = which;
    for (const [t, pane] of [['bag', 'paneBag'], ['fish', 'paneFish'], ['land', 'paneLand'], ['log', 'paneLog']]) {
      $(pane).hidden = t !== which;
      panel.querySelector(`[data-tab="${t}"]`).setAttribute('aria-selected', t === which);
    }
    render();
  }
  const setOpen = (open, which) => { panel.hidden = !open; btn.setAttribute('aria-expanded', open); if (open) show(which || tab); };

  btn.addEventListener('click', () => setOpen(panel.hidden));
  $('bagClose').addEventListener('click', () => setOpen(false));
  panel.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  list.addEventListener('click', (e) => { const b = e.target.closest('[data-cook]'); if (b && onCook) onCook(b.dataset.cook); });
  progress.onItems(render);
  addEventListener('keydown', (e) => { if (document.body.classList.contains('touring') || e.target.tagName === 'INPUT') return; if (e.code === 'KeyI') setOpen(panel.hidden); if (e.code === 'KeyG') setOpen(panel.hidden || tab !== 'fish', 'fish'); });
  render();

  let timer = 0;
  return {
    close: () => setOpen(false),
    open: (which) => setOpen(true, which),
    refresh: render,
    flash(text) {
      pickup.textContent = text;
      pickup.classList.remove('on');
      void pickup.offsetWidth; // restart the animation
      pickup.classList.add('on');
      clearTimeout(timer);
      timer = setTimeout(() => pickup.classList.remove('on'), 1400);
    },
  };
}
