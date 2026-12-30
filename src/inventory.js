// Bag panel with three tabs: what you carry (slots), the field guide (every fish, how many, your
// best size), and terrain (the nine terrains and the perk each one gave). Plus the "+1" pickup flash.
import { CAMP_COST, SIGN_COST } from './actions.js';
import { RAFT_COST } from './raft.js';
import { SPECIES } from './fishing.js';
import { PERKS } from './perks.js';
import { BIOME_NAME } from './world.js';
import { COOK } from './cooking.js';
import { t as tt, tn as ttn } from './i18n.js';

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
const BASE_COL = { minnow: ['#c98fb0', '#b0789a'], clown: ['#e8741c', '#f4f2ea'], tang: ['#2f5fb0', '#f2c21a'], snapper: ['#d0503a', '#e89a3a'],
  sunny: ['#e0a838', '#c88a24'], piranha: ['#8a8a86', '#c8371e'], char: ['#d99a94', '#6f7f8c'], carp: ['#f0ac24', '#cf7414'], moonfin: ['#86a8ec', '#dfeeff'], eel: ['#39504c', '#6fc0d8'] };

export const ITEMS = {
  wood: { name: 'Wood', desc: tt('From chopping trees. Campfire {c} · raft {r} · sign {s}.', { c: CAMP_COST, r: RAFT_COST, s: SIGN_COST }), free: true, icon: ICON_WOOD },
  shell: {
    name: 'Shell',
    desc: 'Found on beaches. Pale, smooth and cool.', free: true,
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 34C11 34 5 27 5 19c0-1 1-2 2-1 3 3 5 5 13 5s10-2 13-5c1-1 2 0 2 1 0 8-6 15-15 15z" fill="#f4e7cd"/><path d="M20 23V11M12 24l3-12M28 24l-3-12M20 11c-4 0-6 5-6 12M20 11c4 0 6 5 6 12" stroke="#cdb387" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>`,
  },
  berry: {
    name: 'Berries',
    desc: 'From bushes in the woods. Sweet, a little tart.', free: true,
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="15" cy="22" r="6.5" fill="#9c2b3d"/><circle cx="25" cy="25" r="6" fill="#b03346"/><circle cx="21" cy="15" r="5.5" fill="#a82f42"/><path d="M21 9c1-3 4-4 6-3" stroke="#4c7038" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  },
  mushroom: {
    name: 'Glow cap',
    desc: 'Grows in shady woods. It holds a little light.', free: true,
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="26" rx="5" ry="9" fill="#d6e3d0"/><path d="M5 19c0-7 7-12 15-12s15 5 15 12c0 2-2 3-4 3H9c-2 0-4-1-4-3z" fill="#2f9e94"/><circle cx="20" cy="9" r="12" fill="#7bffe0" opacity=".18"/></svg>`,
  },
  flowers: {
    name: 'Wildflowers',
    desc: "From meadows. They don't last, but they're lovely.", free: true,
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 36V18M14 36l1-12M26 36l-1-13" stroke="#4a6b32" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="13" r="5" fill="#f3e6ef"/><circle cx="14" cy="22" r="4" fill="#d9a4c9"/><circle cx="26" cy="20" r="4" fill="#f2cf5e"/></svg>`,
  },
  fruit: {
    name: 'Cactus fruit',
    desc: 'From desert cacti. Sun-warm and worth the spines.', free: true,
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="23" rx="9" ry="10" fill="#d2455a"/><path d="M20 13c0-3 1-5 3-6" stroke="#e9a24a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 17l-3-3M24 30l3 3M27 19l3-2M12 26l-3 2" stroke="#f0e2d0" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  },
  crystal: {
    name: 'Ice crystal',
    desc: 'From snowfields. Cold enough to sting through gloves.', free: true,
    icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4l9 12-9 20-9-20z" fill="#c7e0ef"/><path d="M20 4v32M11 16h18" stroke="#9fd8f0" stroke-width="1.3" fill="none"/></svg>`,
  },
};
// what a hunt gives (hunting.js): meat to roast by a fire (it heals), a hide, a stag's antlers
ITEMS.meat = { name: 'Raw meat', desc: 'From the hunt. Roast it by a fire: it heals you.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 23c-2-7 4-14 12-14 7 0 12 5 11 11-1 7-8 11-14 10-4 0-8-3-9-7z" fill="#b8453f"/><path d="M13 22c0-5 4-9 9-9" stroke="#f0d6cc" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M27 27l6 6" stroke="#efe6d6" stroke-width="3.4" stroke-linecap="round"/><circle cx="34" cy="34" r="2.4" fill="#efe6d6"/></svg>` };
ITEMS.hide = { name: 'Leather hide', desc: 'From the hunt. Thick and warm; keep it dry.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 10l6 3 6-4 6 4 6-3-2 8 3 7-6 1-2 6-5-3-5 3-2-6-6-1 3-7z" fill="#8a6142"/><path d="M14 16l6 2 6-2M15 24l5-2 5 2" stroke="#6a4630" stroke-width="1.3" fill="none"/></svg>` };
ITEMS.antler = { name: 'Antler', desc: 'From a red deer stag. Light, hard and branched.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 35c1-8 3-15 8-22M16 24l-7-6M18 18l-5-9M20 13l3-8M19 15l8-4" stroke="#d9c8a6" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>` };
// what the swamps give (swampLife.js): a crocodile's hide or its meat, a bird's feathers
ITEMS.crocHide = { name: 'Crocodile hide', desc: 'From a crocodile in the swamps. Tough, scaled and heavy.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 14l7 2 7-3 7 3 7-2-2 9 2 8-7-1-7 3-7-3-7 1 2-8z" fill="#5b6338"/><path d="M11 18h18M10 22h20M11 26h18M16 15v14M20 14v16M24 15v14" stroke="#3c4224" stroke-width="1.2" fill="none"/></svg>` };
ITEMS.crocMeat = { name: 'Crocodile meat', desc: 'From a crocodile in the swamps. Roast it by a fire: it heals you.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 24c-1-7 5-13 13-13 7 0 12 4 11 10-1 7-8 11-14 10-5 0-9-3-10-7z" fill="#e7b2a3"/><path d="M12 22c1-4 5-7 10-7" stroke="#fbeee6" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M14 27c4 1 9 0 12-3" stroke="#c98c7c" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>` };
ITEMS.feather = { name: 'Feather', desc: 'From a wading bird in the swamps. Long, light and clean.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M30 6C18 9 10 18 9 31c8-2 18-9 21-25z" fill="#e9edf2"/><path d="M8 35L28 9" stroke="#9aa6b4" stroke-width="1.6" stroke-linecap="round"/><path d="M14 26l-3-3M18 21l-4-3M22 16l-3-3" stroke="#c4ccd6" stroke-width="1.2" stroke-linecap="round"/></svg>` };
// what the harpoon takes at sea (seaLife.js): seafood to roast by a fire (it heals, as meat does), a shark's tooth
ITEMS.seafood = { name: 'Seafood', desc: 'From the sea, by harpoon. Roast it by a fire: it heals you.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 20c5-7 13-9 21-5l7-5-2 10 2 10-7-5c-8 4-16 2-21-5z" fill="#e8907a"/><path d="M11 20c4-4 9-5 14-3" stroke="#fbe2d8" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="11" cy="18.5" r="1.3" fill="#3a2a24"/></svg>` };
ITEMS.sharkTooth = { name: 'Shark tooth', desc: 'From a hammerhead in the dangerous waters. Sharp, white and serrated.',
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 9h20c-1 9-5 17-10 23C15 26 11 18 10 9z" fill="#f2eee4"/><path d="M12 12l2 2 2-2 2 2 2-2 2 2 2-2 2 2 2-2" stroke="#c9c2b0" stroke-width="1.2" fill="none"/></svg>` };
const ORE_ICON = (rock, vein) => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 28l6-16 14-3 8 12-6 12-14 2z" fill="${rock}"/><path d="M9 26l5-13 11-2 6 9-4 9-11 2z" fill="${rock}" opacity=".55"/><path d="M14 24l4-6 4 3 3-4 4 6-5 6-7 1z" fill="${vein}"/></svg>`;
for (const [id, ore] of Object.entries({
  iron: ['Iron ore', 'Mined from seams. Heavy and grey; it rings under the pick.', '#6f7a86', '#a9b6c4'],
  copper: ['Copper ore', 'Mined from seams. Green streaks run through the stone.', '#6b6a5a', '#8fae72'],
  coal: ['Coal', 'Mined from seams. Light and black; it smudges your hands.', '#3b3835', '#1c1a18'],
  quartz: ['Crystal', 'Mined from seams. Clear and cold to hold.', '#6f7378', '#bfe2e8'],
})) ITEMS[id] = { name: ore[0], desc: ore[1], free: true, icon: ORE_ICON(ore[2], ore[3]) };

for (const [id, sp] of Object.entries(SPECIES)) {
  const [b, f] = BASE_COL[sp.model];
  const cook = COOK[sp.rarity];
  ITEMS['fish_' + id] = { name: sp.label, desc: tt('{where} · cooked: {effect}', { where: tt(sp.hint), effect: tt(cook.text) }), icon: fishIcon(b, f, !!sp.stretch), species: id };
}

const TERRAINS = ['meadow', 'forest', 'jungle', 'beach', 'desert', 'river', 'sea', 'mountain', 'snow', 'salt', 'swamp', 'volcano'];

const EDIBLE = new Set(['berry', 'fruit']); // fruit you can eat from the bag, anywhere

export function createInventory(progress, opts = {}) {
  const { canCook, onCook, onEat, bitingNow, gear = () => [], onGear = () => {} } = opts;
  const $ = (id) => document.getElementById(id);
  const btn = $('bagBtn'), panel = $('bag'), list = $('bagList'), empty = $('bagEmpty'), badge = $('bagCount'), pickup = $('pickup');
  let tab = 'bag', unfolded = false; const FOLD = 6;

  function renderBag() {
    const rows = Object.keys(ITEMS).filter((id) => progress.count(id) > 0);
    const owned = gear();
    const total = rows.reduce((s, id) => s + progress.count(id), 0);
    badge.hidden = total === 0;
    badge.textContent = total > 99 ? '99+' : total;
    if (panel.hidden) return;
    const sl = progress.slots(), cook = canCook && canCook();
    const mines = progress.minesFound ? progress.minesFound() : 0;
    $('bagSlots').textContent = tt('{used} / {max} slots', { used: sl.used, max: sl.max }) + (cook ? ' · ' + tt('Cook a fish here for a boost') : '')
      + (mines ? ' · ' + ttn(mines, '{n} mine found', '{n} mines found') : '');
    empty.hidden = rows.length + owned.length > 0;
    // the gear you have made first (it takes no slot); the compass can be taken out
    // (what the people of the land gave you, once there is a good deal of it, folds up under one line)
    const line = (g) => `<li class="gear" data-gear="${g.id}"><span class="ico">${g.icon}</span><span class="txt"><b>${tt(g.name)}</b><small>${tt(g.desc)} <em>${tt('Takes no slot')}</em></small></span>`
      + `<span class="num">×1${g.use ? `<em>${tt(g.use)}</em>` : ''}</span></li>`;
    const theirs = owned.filter((g) => g.id.startsWith('folk:')), fold = theirs.length > FOLD, inUse = theirs.filter((g) => g.on).length;
    list.innerHTML = owned.filter((g) => !theirs.includes(g)).map(line).join('')
      + (fold ? `<li class="gear fold" data-fold aria-expanded="${unfolded}"><span class="ico">${theirs[0].icon}</span><span class="txt"><b>${tt('Gifts from people you met')}</b><small>${tt('{n} in use', { n: inUse })}</small></span><span class="num">×${theirs.length}<em>${tt(unfolded ? 'Tap to fold up' : 'Tap to look through')}</em></span></li>` : '')
      + (!fold || unfolded ? theirs.map(line).join('') : '') + rows.map((id) => {
      const it = ITEMS[id];
      const use = cook && it.species ? `<button class="use" data-cook="${it.species}">${tt('Cook')}</button>`
        : EDIBLE.has(id) && onEat ? `<button class="use" data-eat="${id}">${tt('Eat')}</button>` : '';
      const desc = it.free ? `${tt(it.desc)} <em>${tt('Takes no slot')}</em>` : tt(it.desc);
      return `<li><span class="ico">${it.icon}</span><span class="txt"><b>${tt(it.name)}</b><small>${desc}</small></span><span class="num">×${progress.count(id)}${use}</span></li>`;
    }).join('');
  }

  function renderFish() {
    const codex = progress.state.codex, now = new Set(bitingNow ? bitingNow() : []);
    const ids = Object.keys(SPECIES), got = ids.filter((id) => codex[id] && codex[id].n > 0).length;
    $('fishCount').textContent = tt('{got} / {all} species caught', { got, all: ids.length }) + (now.size ? ' · ' + tt('Blue tags are biting here') : '');
    $('fishList').innerHTML = ids.map((id) => {
      const sp = SPECIES[id], c = codex[id], it = ITEMS['fish_' + id];
      const tags = `<span class="tag${sp.rarity === 'Rare' ? ' rare' : ''}">${tt(sp.rarity)}</span>${now.has(id) ? `<span class="tag now">${tt('Biting now')}</span>` : ''}`;
      if (!c || !c.n) return `<li class="locked"><span class="ico">${it.icon}</span><span class="txt"><b>${tt(sp.label)}${tags}</b><small>${tt(sp.hint)} · ${sp.cm[0]}–${sp.cm[1]} cm</small></span><span class="num">–</span></li>`;
      return `<li><span class="ico">${it.icon}</span><span class="txt"><b>${tt(sp.label)}${tags}</b><small>${tt(sp.hint)} · ${tt('First caught: {where}', { where: tt(BIOME_NAME[c.where] || 'the wild') })}</small></span><span class="num">${c.best} cm<small>${tt('best')} · ×${c.n}</small></span></li>`;
    }).join('');
  }

  function renderLand() {
    const found = progress.state.biomes;
    $('landCount').textContent = tt('{n} / {all} terrains found · each gives a perk', { n: TERRAINS.filter((b) => found.has(b)).length, all: TERRAINS.length });
    $('landList').innerHTML = TERRAINS.map((b) => {
      const has = found.has(b);
      return `<li class="${has ? '' : 'locked'}"><span class="ico"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="${has ? '#e8b15a' : '#6b6b6b'}"/><path d="M12 24l5-7 4 5 3-3 4 5z" fill="#2a1a06"/></svg></span>
        <span class="txt"><b>${tt(BIOME_NAME[b])}</b><small>${has ? tt(PERKS[b].text) : tt('Find it to unlock · {perk}', { perk: tt(PERKS[b].text) })}</small></span><span class="num">${has ? '✓' : ''}</span></li>`;
    }).join('');
  }

  function renderLog() {
    const p = progress;
    const lines = [
      ['Mines found', p.minesFound ? p.minesFound() : 0, 'Timbered tunnels in the mountains, with ore in the walls'],
      ['Altars opened', p.ruinsFound ? p.ruinsFound() : 0, 'Runes touched in the order the marks show'],
      ['Relics found', Object.values(p.relics || {}).reduce((a, n) => a + n, 0), 'Out of an altar · give them to the museum'],
      ['Rides unlocked', [2, 4, 6].filter((l) => (p.state.lvl || 1) >= l).length, 'Scooter, buggy, hovercraft'],
      ['Gear made', p.state.craft ? Object.keys(p.state.craft).filter((k) => k !== 'folk' && k !== 'tonight' && k !== 'pet').length : 0, 'Pickaxe, lantern, boots, compass, rifle'],
      ['Fish recorded', Object.values(p.state.codex || {}).filter((c) => c && c.n).length, 'In your field guide'],
      ['Terrains walked', (p.state.biomes || new Set()).size, 'Out of nine'],
      ['Stars named', (p.state.stars || []).length, 'Out of eight constellations'],
    ];
    $('logCount').textContent = tt('Everything you have found so far');
    $('logList').innerHTML = lines.map(([n, v, d]) => `<li><span class="ico"><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="5" width="24" height="30" rx="3" fill="#3d4a52"/><path d="M13 14h14M13 20h14M13 26h9" stroke="#e8dcbe" stroke-width="1.6"/></svg></span>`
      + `<span class="txt"><b>${tt(n)}</b><small>${tt(d)}</small></span><span class="num">${v}</span></li>`).join('');
  }

  /** the notes you have found in bottles, newest first: tap one to read it again */
  function renderNotes() {
    const pages = opts.pages ? opts.pages() : null; // the Book of the Listeners, as much of it as you have (saga.js)
    $('pagesCount').textContent = pages ? `${tt('The Book of the Listeners')} · ${tt("{n} of {t} pages · open a ruin's altar for the next", { n: pages.count, t: pages.total })}` : '';
    $('pagesList').innerHTML = pages ? pages.list.map((p, i) => `<li class="note-row${p.done ? ' done' : ''}" data-page="${i}" role="button" tabindex="0"><span class="ico"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 33V12a11 6 0 0 1 22 0v21z" fill="#5a5f68"/><path d="M13 14a9 6 0 0 1 14 0M14 21h12M14 25h12M14 29h7" stroke="#cfd6dd" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg></span>`
      + `<span class="txt"><b>${p.title}</b><small>${p.done ? tt('Found: {what}', { what: p.done }) : p.text.split('\n')[0].replace(/&/g, '&amp;').replace(/</g, '&lt;')}</small></span><span class="num note-date">${p.n || ''}</span></li>`).join('') : '';
    const all = progress.letters || [];
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    $('notesCount').textContent = all.length ? tt('{n} notes kept · tap one to read it again', { n: all.length }) : tt('Notes you find in bottles by the sea are kept here');
    $('notesList').innerHTML = all.map((l, i) => {
      const line = l.note ? l.note.split('\n')[0] : tt(l.fortune ? l.fortune.text : '');
      const who = l.note ? (l.from ? tt("{name}'s note", { name: l.from }) : tt("Someone's note")) : tt('A lucky letter');
      return `<li class="note-row" data-note="${i}" role="button" tabindex="0"><span class="ico"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 9h24v22H8z" fill="#efe2c2"/><path d="M12 15h16M12 20h16M12 25h10" stroke="#a5875a" stroke-width="1.5"/></svg></span>`
        + `<span class="txt"><b>${esc(who)}</b><small>${esc(line)}</small></span><span class="num note-date">${esc(new Date(l.at).toLocaleDateString())}</span></li>`;
    }).join('');
  }

  function render() {
    renderBag();
    if (panel.hidden) return;
    if (tab === 'fish') renderFish();
    if (tab === 'land') renderLand();
    if (tab === 'log') renderLog();
    if (tab === 'notes') renderNotes();
  }
  function show(which) {
    tab = which;
    for (const [tb, pane] of [['bag', 'paneBag'], ['fish', 'paneFish'], ['land', 'paneLand'], ['log', 'paneLog'], ['notes', 'paneNotes']]) {
      $(pane).hidden = tb !== which;
      panel.querySelector(`[data-tab="${tb}"]`).setAttribute('aria-selected', tb === which);
    }
    render();
  }
  const setOpen = (open, which) => { panel.hidden = !open; btn.setAttribute('aria-expanded', open); if (open) show(which || tab); };

  btn.addEventListener('click', () => setOpen(panel.hidden));
  $('bagClose').addEventListener('click', () => setOpen(false));
  panel.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  $('pagesList').addEventListener('click', (e) => { const r = e.target.closest('[data-page]'); if (r && opts.onPage) opts.onPage(+r.dataset.page); });
  $('notesList').addEventListener('click', (e) => { const r = e.target.closest('[data-note]'); if (r && opts.onLetter) opts.onLetter((progress.letters || [])[+r.dataset.note]); });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cook]'); if (b && onCook) onCook(b.dataset.cook);
    const f = e.target.closest('[data-eat]'); if (f && onEat) onEat(f.dataset.eat);
  });
  // a double tap (or double click) on a piece of gear uses it: two taps on the same row in quick succession
  let lastTap = { id: null, t: 0, x: 0, y: 0 };
  let from = [0, 0]; const moved = (e) => Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10; // (a scroll, not a tap)
  list.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  list.addEventListener('pointerup', (e) => {
    if (e.target.closest('[data-fold]') && !moved(e)) { unfolded = !unfolded; const y = list.scrollTop; renderBag(); list.scrollTop = y; return; }
    const row = e.target.closest('[data-gear]');
    if (!row) return;
    const now = performance.now(), id = row.dataset.gear;
    if (id === lastTap.id && now - lastTap.t < 420 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap.id = null; onGear(id); return; }
    lastTap = { id, t: now, x: e.clientX, y: e.clientY };
  });
  list.addEventListener('dblclick', (e) => e.preventDefault()); // no zoom or text selection on the double tap
  progress.onItems(render);
  addEventListener('keydown', (e) => { if (document.body.classList.contains('touring') || e.target.tagName === 'INPUT') return; if (e.code === 'KeyI') setOpen(panel.hidden); if (e.code === 'KeyG') setOpen(panel.hidden || tab !== 'fish', 'fish'); });
  render();

  let timer = 0;
  return {
    close: () => setOpen(false),
    open: (which) => setOpen(true, which),
    refresh: render,
    /** 'Wood +2', 'Minnow +1', 'Wood −6': the name is translated, the count kept */
    flash(text) {
      const m = /^(.+?) ([+−-]\d+)$/.exec(text);
      pickup.textContent = m ? `${tt(m[1])} ${m[2]}` : tt(text);
      // float it just above whatever sits in the middle of the bottom edge (the action button, the fishing
      // meter, a progress bar), so "Bream +1" never lands on top of the button you're about to press
      let top = innerHeight;
      for (const id of ['ctxBtn', 'ctxAlt', 'fishMeter', 'work']) {
        const el = document.getElementById(id);
        if (!el || el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).opacity === '0') continue;
        const r = el.getBoundingClientRect();
        if (r.height && r.bottom > innerHeight * 0.5) top = Math.min(top, r.top);
      }
      pickup.style.bottom = top < innerHeight ? `${Math.round(innerHeight - top + 14)}px` : '';
      pickup.classList.remove('on');
      void pickup.offsetWidth; // restart the animation
      pickup.classList.add('on');
      clearTimeout(timer);
      timer = setTimeout(() => pickup.classList.remove('on'), 2400);
    },
  };
}
