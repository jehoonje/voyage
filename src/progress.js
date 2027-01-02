// Exploration progress: revealed cells, XP / level, regions, biomes, HUD, toasts, save.
import { wait } from './wait.js';
import { sanitizeRelics } from './relics.js';
import { sanitizeFinds } from './treasureList.js';
import { regionNameOf } from './regionNames.js';
import { cleanOther } from './other/land.js';
import { land as sample, biome, BIOME_NAME, seasonPlace } from './world.js';
import { store } from './store.js';
import { perksFor, PERKS } from './perks.js';
import { serverNow } from './clock.js';
import { t as tt, isKo } from './i18n.js';
import { sfx } from './sfx.js';
import { toastBuzz } from './haptics.js';
import { unpackCells, createCellKeeper } from './cellPack.js';
import { LEVEL_TIPS, inLines } from './firstTips.js';

export const CELL = 16;
export const REGION = 350;
/** the other side of a sky lens (other/): its charted ground is kept among home's own cells, this many off to the east
 *  (600 km, where no one walks), so an app from before keeps it too, and it counts in how much you have explored */
export const OVER_CELLS = 37500, OVER_XP = 10; // (and all XP is ten times itself there)
const SAVE_KEY = 'mjdr-save';
/** materials don't take a bag slot; everything else (each kind of fish…) takes one.
 *  forage (what you pick off the ground) doesn't either, so a walk never fills the bag */
const NO_SLOT = new Set(['wood', 'shell', 'berry', 'mushroom', 'flowers', 'fruit', 'crystal', 'iron', 'copper', 'coal', 'quartz']);
/* The curve: a first level in a few minutes of walking, then each one a little longer.
   XP to the next level: Lv.1 100 · Lv.2 175 · Lv.3 280 · Lv.4 415 · Lv.5 580 · Lv.6 775
   (in all: Lv.2 at 100, Lv.3 at 275, Lv.4 at 555, Lv.6 at 1550). */
const need = (l) => 100 + 60 * (l - 1) + 15 * (l - 1) ** 2;
/** new ground pays half an XP a cell (16 m): a straight walk earns about 100 XP every 450 m */
const CELL_XP = 0.5;
export const TERRAIN_XP = 60, REGION_XP = 15;
/** each level up to 6 makes you a little quicker on your feet: ×1.00 at Lv.1 … ×1.30 at Lv.6 */
export const PACE_MAX_LVL = 6, FISH_LVL = 2, GLIDE_LVL = 8, FLASH_LVL = 10, DROP_LVL = 20; // DROP: letting go of the wing in the air // fishing opens with the first level: the walk has just taught it
/** how to flash jump, in the words of the hands you play with: a Jump button, or Space */
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const FLASH_HOW = () => tt(TOUCH ? 'Tap Jump again in the air to double jump' : 'Press Space again in the air to double jump');
// every level is a little quicker: 6% a level to Lv.6, then 3% a level (a ceiling only far beyond play, ×2)
export const paceFor = (lvl) => Math.min(2, 1 + 0.06 * (Math.min(lvl, PACE_MAX_LVL) - 1) + 0.03 * Math.max(0, lvl - PACE_MAX_LVL));
export const CRAMPON_SNOWFIELDS = 3; // snowfield regions found before you earn crampons

/** a region's name: two words, what colours the place and its kind of ground (regionNames.js) — on the blossom
 *  hills (s.bloom, at the square's middle), the spring's own words */
export function regionName(rx, rz, b) {
  let kind = b;
  if (b === 'meadow') { const c = sample((rx + 0.5) * REGION, (rz + 0.5) * REGION); if ((c.bloom || 0) > 0.5) kind = 'bloom'; }
  return regionNameOf(rx, rz, kind, isKo, REGION);
}

/** the sea's creatures from a save, cleaned: { kind: { n, best (m) } } */
function cleanSea(v) {
  const out = {};
  if (v && typeof v === 'object') for (const k of Object.keys(v).slice(0, 40)) {
    const c = v[k]; if (!/^[a-z]{2,16}$/.test(k) || !c || typeof c !== 'object') continue;
    const n = Math.floor(Number(c.n) || 0), best = Number(c.best) || 0;
    if (n > 0 && best > 0 && best < 40) out[k] = { n: Math.min(n, 1e6), best };
  }
  return out;
}

/** what the land does by itself (dew on the grass, falling stars, the weather turning …): from Lv.4 on. Before that the first
 *  things to do are quite enough to read (jehoon, Dec 27). Nothing of the scenery itself is held back, only the word about it */
export const SCENE_LVL = 4, SCENE = new Set(['Morning', 'Night sky', 'Weather', 'Great falls', 'Dust devil', 'Nearby']);
export function createProgress() {
  const $ = (id) => document.getElementById(id);
  // codex: per fish { n, best (cm), where (terrain of the first one) }; buffs: { speed|bite: { until (server ms), k } }
  const st = { xp: 0, lvl: 1, items: {}, cells: new Set(), regions: new Set(), biomes: new Set(), codex: {}, buffs: {}, name: '', guideDone: false, mines: new Set(), craft: {}, ruins: new Set(), finds: new Set(), suit: null, wing: null, tent: null, scope: null, stars: [], restAt: 0, spotted: new Set(), lookouts: [], visited: new Set(), letters: [], house: null, igloo: null, homeRestAt: 0, flashTold: false, cabinSets: [], giftDay: '', grappleWorn: null, relics: {}, sea: {}, given: [] };
  let dirty = false, lastCell = '', lastPlace = '', perks = perksFor(st.biomes), cellXp = 0, rate = 1;
  const itemListeners = [], regionListeners = [], cellsToKeep = createCellKeeper(); // (a very big map is kept packed: cellPack.js)
  let moreSlots = () => 0; // (a pocket sewn on: folk/rewards.js)
  let moreSight = () => 0; // (glasses that see further: folk/rewards.js)
  /** +1 to how far you can see (map reveal) while a sight buff is running */
  const sightBonus = () => { const b = st.buffs.sight; return (b && b.until > serverNow() ? Math.round(b.k) : 0) + moreSight(); };
  const snowfields = () => { let n = 0; for (const k of st.regions) if (k.endsWith(',snow')) n++; return n; };
  const refreshPerks = () => { perks = perksFor(st.biomes); itemListeners.forEach((f) => f()); };
  const slotsUsed = () => Object.keys(st.items).filter((k) => st.items[k] > 0 && !NO_SLOT.has(k)).length;

  // toasts: one at a time in the middle. So that a burst of them never piles up into a long string of notices:
  //  - a notice of the kind already showing replaces it (its words updated, its time started again);
  //  - one of a kind already waiting replaces the waiting one (the newest news wins);
  //  - at most three wait; the oldest goes (a level-up is never the one dropped);
  //  - a notice that waited more than 6 s is let go unread (it's old news by then);
  //  - with others waiting, each stays up only briefly; a tap puts the one showing away;
  //  - a tip (q.tip: the first line, a level's up to Lv.5) is there to be read: others waiting don't cut it short, it never
  //    goes stale, and it waits while the screen is given to something else; replaced before it was read, it is told later.
  const queue = [];
  const MAX_WAITING = 3, STALE_MS = 6000;
  const TIP_MS = 4800, READ_MS = 2600;
  let busy = false, cur = null, holdT = 0, gapT = 0, covered = () => false, unread = () => {}, shownTip = () => {};
  function paint(q) { $('toastK').textContent = tt(q[0]); $('toastT').textContent = q[1]; $('toastX').textContent = q[2]; $('toast').classList.toggle('tip', !!q.tip); $('toast').classList.toggle('sm', !!q[2]); } // the kind is an English key (filters use it)
  function holdFor(q) {
    // long enough to read: 3.4 s, plus a little for every letter (up to 6 s); quicker while more are waiting
    const letters = (q[1] || '').length + (q[2] || '').length;
    const hold = Math.min(6000, 3400 + letters * 45);
    if (q.tip) return queue.length ? Math.min(TIP_MS, hold) : hold;
    return queue.length ? Math.max(1800, Math.min(2600, hold * 0.55)) : hold;
  }
  function hide() {
    clearTimeout(holdT); clearTimeout(gapT);
    $('toast').classList.remove('on');
    if (cur && cur.tip) for (const q of queue) q.at += Date.now() - Math.max(q.at, cur.shownAt); // (what waited behind a tip hasn't aged for it)
    cur = null;
    gapT = setTimeout(next, queue.length ? 260 : 500);
  }
  function next() {
    const now = Date.now();
    while (queue.length && now - queue[0].at > STALE_MS && queue[0][0] !== 'Level up' && !queue[0].tip) queue.shift(); // old news
    let i = 0;
    if (queue.length && queue[0].tip && covered()) { // nobody would see it now: whatever else there is goes first
      i = queue.findIndex((q) => !q.tip);
      if (i < 0) { busy = true; cur = null; clearTimeout(gapT); gapT = setTimeout(next, 500); return; }
    }
    const q = queue.splice(i, 1)[0];
    if (!q) { busy = false; cur = null; return; }
    busy = true; cur = q; q.shownAt = Date.now();
    paint(q); if (q.tip) shownTip(q.tip);
    $('toast').classList.add('on');
    clearTimeout(holdT); holdT = setTimeout(hide, holdFor(q));
  }
  /** a notice came in while another shows: if it is waiting too long, cut the one showing short */
  function hurry() {
    if (!cur || !queue.length) return;
    clearTimeout(holdT);
    const shown = Date.now() - cur.shownAt;
    holdT = setTimeout(hide, Math.max(0, (cur.tip ? holdFor(cur) : Math.min(2200, holdFor(cur))) - shown));
  }
  if (typeof document !== 'undefined') { const el = document.getElementById('toast'); if (el) { el.addEventListener('click', () => { if (cur) hide(); }); } }
  function enqueue(item) {
    item.at = Date.now();
    if (cur && cur[0] === item[0]) { // the same kind showing now: say the new thing in its place
      if (cur.tip && Date.now() - cur.shownAt < READ_MS) unread(cur.tip);
      cur[1] = item[1]; cur[2] = item[2]; cur.tip = item.tip; paint(cur);
      clearTimeout(holdT); holdT = setTimeout(hide, holdFor(cur)); cur.shownAt = Date.now();
      return;
    }
    const same = queue.findIndex((q) => q[0] === item[0]);
    if (same >= 0) { const [was] = queue.splice(same, 1); if (was.tip) unread(was.tip); }
    queue.push(item);
    while (queue.length > MAX_WAITING) {
      const drop = queue.findIndex((q) => q[0] !== 'Level up');
      queue.splice(drop >= 0 ? drop : 0, 1);
    }
    if (!busy) next(); else hurry();
  }
  // the place name at the side: held back while notices are up in the middle, then 2 s more
  const PLACE_AFTER = 2000;
  const placeShown = [];
  let placeKey = '', placeTimer = 0;
  const toastsQuiet = () => ((!busy && !queue.length) || document.body.classList.contains('toast-off')) && !wait.seen; // (nor behind the waiting sheet: wait.js)
  function showPlace(rk) {
    placeKey = rk; clearTimeout(placeTimer);
    const pl = $('place');
    pl.classList.remove('enter'); pl.classList.add('wait');
    let quietFor = 0, hadToast = false;
    const tick = () => {
      if (placeKey !== rk) return;
      if (!toastsQuiet()) { hadToast = true; quietFor = 0; }
      else quietFor += 200;
      // nothing was said: in it comes at once; after a notice: two seconds after it went
      if (quietFor >= (hadToast ? PLACE_AFTER + 300 : 250)) {
        pl.classList.remove('wait'); void pl.offsetWidth; pl.classList.add('enter');
        placeShown.forEach((f) => f(rk));
        return;
      }
      placeTimer = setTimeout(tick, 200);
    };
    placeTimer = setTimeout(tick, 60); // the region's own notice is queued in the same step: let it start first
  }
  let toastFilter = null; // the first-visit walk keeps its own few words on screen and lets the rest go
  const toast = (k, t, x, tip = null) => { if ((st.lvl || 1) < SCENE_LVL && SCENE.has(k)) return; if (toastFilter && !toastFilter(k)) return; toastBuzz(k); const q = [k, t, x]; q.tip = tip; enqueue(q); };
  // regions passed one after another while earlier notices are still up: one notice for them all, the newest
  // name, how many, and the XP together (instead of a string of notices blinking on and off)
  const REGIONISH = new Set(['Region discovered', 'First discovery!']);
  function regionToast(kind, name, xp, firstCount) {
    if (toastFilter && !toastFilter(kind)) return;
    const waiting = queue.find((q) => REGIONISH.has(q[0]) && q.region);
    if (waiting) {
      const r = waiting.region;
      r.n++; r.xp += xp; r.first += firstCount;
      waiting[0] = r.first ? 'First discovery!' : 'Region discovered';
      waiting[1] = name;
      waiting[2] = tt('{n} regions', { n: r.n }) + (r.first ? ' · ' + tt('{n} found first', { n: r.first }) : '') + ` · +${r.xp} XP`;
      return;
    }
    const q = [kind, name, kind === 'First discovery!' ? tt('No one has been here before you') + ` · +${xp} XP` : `+${xp} XP`];
    q.region = { n: 1, xp, first: firstCount };
    enqueue(q);
  }
  // asks the world whether this region was anyone's before (set by main.js; resolves { first } or null)
  let claimRegion = null;
  const FIRST_XP = 30, CLAIM_WAIT = 1500;
  /** the answer to "first here?", or null if it does not come in time (offline, slow): then no fanfare */
  const askFirst = (rk) => (claimRegion
    ? Promise.race([claimRegion(rk).catch(() => null), new Promise((r) => setTimeout(() => r(null), CLAIM_WAIT))])
    : Promise.resolve(null));

  let shownKm = -1, upTimer = 0;
  function hud() {
    const nd = need(st.lvl);
    $('lvl').textContent = tt('Lv.{n}', { n: st.lvl });
    $('xpbar').style.width = (st.xp / nd) * 100 + '%';
    $('xptxt').textContent = st.xp + ' / ' + nd + ' XP';
    const km = areaKm2();
    $('area').textContent = km.toFixed(2) + ' km²';
    // walking new ground ticks the counter up, like money coming in: a small "+0.01" rises off it
    const up = shownKm >= 0 ? km - shownKm : 0;
    if (up >= 0.005) {
      const el = $('areaUp');
      el.textContent = '+' + up.toFixed(2);
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
      clearTimeout(upTimer); upTimer = setTimeout(() => el.classList.remove('on'), 1500);
    }
    if (up >= 0.005 || shownKm < 0 || up < 0) shownKm = km;
  }
  const areaKm2 = () => (st.cells.size * CELL * CELL) / 1e6;

  /** your stats just went up (a new terrain's perk, a buff): its sound, once for a burst (coffee gives two buffs at once) */
  let statAt = -1e9;
  function statUp() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - statAt < 800) return;
    statAt = now; sfx.play('statUp', { jitter: 0 });
  }

  /** the notice of a level: up to Lv.5 with something to go and do (firstTips.js), then what it opens, or your quicker step */
  function levelToast(lvl) {
    const tip = LEVEL_TIPS[lvl];
    const note = tip ? inLines(tt(tip.say))
      : lvl === 7 ? tt('Now you can build a motorboat by the water')
        : lvl === GLIDE_LVL ? tt('Now you can paraglide · jump from somewhere high')
          : lvl === 10 ? tt('You jump higher now') // (and the flash jump opens: its own notice follows, tellFlash)
            : lvl > 10 && lvl <= 20 ? tt('You walk a little faster · and jump a little higher') // (physics.jumpFor tops out at Lv.20)
              : tt('You walk a little faster');
    toast('Level up', tt('Lv.{n}', { n: lvl }), note, tip ? lvl : null);
  }

  function gain(n) {
    st.xp += Math.round(n * rate); dirty = true;
    while (st.xp >= need(st.lvl)) {
      st.xp -= need(st.lvl); st.lvl++;
      levelToast(st.lvl);
      sfx.play('levelup', { jitter: 0 });
    }
    tellFlash();
    hud();
  }

  /** the flash jump (Lv.10): its own notice, once per explorer, right after the level-up that opens it — or on the
   *  next visit for one who was already past Lv.10 when it came in at 10 (it used to open at Lv.15: those at 15 and
   *  up have had it all along and are not told again; load). A notice the quiet start keeps back is told later. */
  function tellFlash() {
    if (st.flashTold || st.lvl < FLASH_LVL) return false;
    if (toastFilter && !toastFilter('New move')) return false;
    st.flashTold = true; dirty = true;
    toast('New move', tt('Flash jump'), FLASH_HOW());
    return true;
  }

  function readSave() {
    return store.get(SAVE_KEY);
  }

  return {
    /** crampons: earned by finding enough snowfields; no slipping on snowy slopes */
    get crampons() { return snowfields() >= CRAMPON_SNOWFIELDS; },
    state: st,
    areaKm2,
    toast,
    levelToast,
    /** tips wait while covered() (nobody sees the notices); unread(tip) is told of one replaced before it was read */
    setTips(o) { covered = o.covered; unread = o.unread; if (o.shown) shownTip = o.shown; }, // (shown(tip): it is up now)
    /** the place name has come in at the side (after any notices): f(regionKey) */
    onPlaceShown(f) { placeShown.push(f); },
    /** is the current place's name on screen yet */
    get placeIn() { return !$('place').classList.contains('wait'); },
    gain,
    count: (id) => st.items[id] || 0,
    /** add n of an item; false if it's a new kind and every bag slot is taken */
    /** false: no room for it. over: it goes in all the same (what is given only once) */
    addItem(id, n, over = false) {
      if (!over && !st.items[id] && !NO_SLOT.has(id) && slotsUsed() >= perks.slots + moreSlots()) return false;
      st.items[id] = (st.items[id] || 0) + n; dirty = true; itemListeners.forEach((f) => f());
      return true;
    },
    get perks() { return perks; },
    slots: () => ({ used: slotsUsed(), max: perks.slots + moreSlots() }),
    /** a relic out of a ruin's altar (relics.js): kept apart from the bag, no slot */
    addRelic(id) { st.relics[id] = Math.min(99, (st.relics[id] || 0) + 1); dirty = true; },
    /** one given away (to the museum): false if there was none */
    takeRelic(id) { if (!st.relics[id]) return false; if (--st.relics[id] <= 0) delete st.relics[id]; dirty = true; return true; },
    get relics() { return st.relics; },
    /** the hidden treasures you have found (treasures.js), whether or not you still carry them */
    get finds() { return st.finds; },
    addFind(id) { if (st.finds.has(id)) return false; st.finds.add(id); this.addRelic(id); return true; },
    /** a sea creature dressed after the harpoon: its kind and length (m); returns { first, record } */
    logSea(kind, len) {
      const c = st.sea[kind] || (st.sea[kind] = { n: 0, best: 0 });
      const first = c.n === 0, record = !first && len > c.best;
      c.n++; c.best = Math.max(c.best, Math.round(len * 100) / 100); dirty = true;
      return { first, record };
    },
    get sea() { return st.sea; },
    /** what you have given the museum, by its key (museum.js): noted so the same thing isn't offered again */
    noteGiven(key) { if (!st.given.includes(key)) { st.given.push(key); if (st.given.length > 200) st.given.shift(); dirty = true; } },
    get given() { return st.given; },
    /** note a catch in the field guide; returns { first, record } */
    logCatch(species, cm, where) {
      const c = st.codex[species] || (st.codex[species] = { n: 0, best: 0, where });
      const first = c.n === 0, record = !first && cm > c.best, prev = c.best;
      c.n++; c.best = Math.max(c.best, cm); dirty = true;
      return { first, record, prev };
    },
    /** the plaza's presents were opened on this day (Korean date, 'YYYY-MM-DD'): once a day each */
    openedGift(day) { st.giftDay = String(day).slice(0, 10); dirty = true; },
    /** the diving suit out of the cave's chest (other/cave.js): yours, and on or off */
    get suit() { return st.suit; },
    setSuit(on) { st.suit = { on: !!on }; dirty = true; itemListeners.forEach((f) => f()); },
    /** the wingsuit out of the violet vale's (wingsuit.js): yours, and on (it opens where the paraglider would) or off */
    get wing() { return st.wing; },
    setWing(on) { st.wing = { on: !!on }; dirty = true; itemListeners.forEach((f) => f()); },
    /** the grapple hook on or off: kept with the save (so it is still on when you come back, on any device) */
    setShut(on) { st.shut = !!on; dirty = true; }, // (no calls, no visits: friends.js)
    setGrappleWorn(on) { st.grappleWorn = !!on; dirty = true; },
    /** a food buff: kind 'speed' | 'bite', k = strength, for secs */
    addBuff(kind, k, secs) {
      const now = serverNow(), cur = st.buffs[kind];
      const left = cur && cur.until > now ? cur.until - now : 0;
      st.buffs[kind] = { k: Math.max(k, cur && left ? cur.k : 0), until: now + Math.max(left, secs * 1000) };
      dirty = true;
      statUp();
    },
    /** current strength of a buff (0 if none), and ms left */
    buff(kind) { const b = st.buffs[kind]; const left = b ? b.until - serverNow() : 0; return left > 0 ? { k: b.k, left } : { k: 0, left: 0 }; },
    setName(n) { st.name = n; dirty = true; },
    /** something in state changed in place (a house, an igloo): save it next time */
    touch() { dirty = true; },
    /** XP the current level needs */
    get xpNeed() { return need(st.lvl); },
    /** note a mine you have been inside; false if it was already known */
    findMine(key) { if (st.mines.has(key)) return false; st.mines.add(key); dirty = true; itemListeners.forEach((f) => f()); return true; },
    minesFound() { return st.mines.size; },
    /** note a ruin whose altar you have opened; false if it was already known */
    findRuin(key) { if (st.ruins.has(key)) return false; st.ruins.add(key); dirty = true; return true; },
    hasRuin(key) { return st.ruins.has(key); },
    ruinsFound() { return st.ruins.size; },
    /** f(kind) → whether a toast of that kind shows; null shows everything */
    /** how to ask whether a region was anyone's before: fn(regionKey) → Promise<{ first, again } | null> */
    setRegionClaim(fn) { claimRegion = fn; },
    setToastFilter(f) { toastFilter = f; if (f) for (let i = queue.length - 1; i >= 0; i--) if (!f(queue[i][0])) queue.splice(i, 1); },
    setGuideDone() { st.guideDone = true; dirty = true; },
    /** tell the flash jump if it's open and not yet told (a loaded save past Lv.10); true if told now */
    tellFlash,
    /** f(regionKey, name, isNewForMe) when the player walks into a region */
    onRegion(f) { regionListeners.push(f); },
    /** remove n of an item; false (and nothing removed) if there aren't enough */
    takeItem(id, n) {
      if ((st.items[id] || 0) < n) return false;
      st.items[id] -= n; dirty = true; itemListeners.forEach((f) => f());
      return true;
    },
    onItems(f) { itemListeners.push(f); },
    /** f() → how many cells further you see, always (on top of a sight buff) */
    setSight(f) { moreSight = f; },
    setSlots(f) { moreSlots = f; },
    hasSave() { const s = readSave(); return !!(s && s.cells && s.cells.length); },
    /** restore saved progress; returns saved position or null */
    load() {
      const s = readSave();
      if (!s) return null;
      st.xp = s.xp; st.lvl = s.lvl;
      st.items = s.items || (s.wood ? { wood: s.wood } : {});
      itemListeners.forEach((f) => f());
      st.cells = new Set(unpackCells(s.cells)); st.regions = new Set(s.regions); st.biomes = new Set(s.biomes);
      st.codex = s.codex || {}; st.buffs = s.buffs || {}; if (s.name) st.name = s.name;
      st.mines = new Set(s.mines || []); st.craft = s.craft || {}; st.ruins = new Set(s.ruins || []);
      st.tent = s.tent || null; st.scope = s.scope || null; st.stars = s.stars || []; st.restAt = s.restAt || 0;
      st.spotted = new Set(s.spotted || []); st.lookouts = s.lookouts || []; st.visited = new Set(s.visited || []); st.letters = Array.isArray(s.letters) ? s.letters.slice(0, 60) : [];
      st.house = s.house || null; st.igloo = s.igloo || null; st.homeRestAt = s.homeRestAt || 0;
      st.cabinSets = Array.isArray(s.cabinSets) ? s.cabinSets.slice(0, 6) : []; // (the room's kept layouts: decorUI.js cleans them)
      st.giftDay = typeof s.giftDay === 'string' ? s.giftDay.slice(0, 10) : ''; // (the day a plaza's presents were last opened: xmasTreats.js)
      st.shut = s.shut === true; // (friends may not call one over, nor come: Settings › Friends)
      st.grappleWorn = typeof s.grappleWorn === 'boolean' ? s.grappleWorn : null; // (the grapple hook on or off, kept with the save: main.js)
      st.relics = sanitizeRelics(s.relics); st.sea = cleanSea(s.sea); // (the ruins' relics, the sea's creatures you dressed: museum.js)
      st.given = Array.isArray(s.given) ? s.given.filter((k) => typeof k === 'string').slice(0, 200) : []; // (what you gave the museum)
      st.finds = sanitizeFinds(s.finds, Object.keys(st.relics), st.given); // (an app from before the treasures would drop the list: what you carry or gave still counts)
      st.guideDone = s.guideDone ?? (s.lvl >= 2); // saves from before the guide: only new-ish players get it
      st.flashTold = s.flashTold ?? (s.lvl >= 15); // saves from before: at Lv.15 and up the flash jump was already theirs
      st.suit = s.suit && typeof s.suit === 'object' ? { on: s.suit.on !== false } : null; // (a save from before it has none)
      st.wing = s.wing && typeof s.wing === 'object' ? { on: s.wing.on !== false } : null;
      st.other = cleanOther(s.other); // (over on the other side of a sky lens, and where: other/. An app from before drops it: you are back at the lens)
      refreshPerks();
      lastCell = ''; // reveal the ground around the player again (a reloaded save may not know it yet)
      hud();
      return { x: s.x, z: s.z };
    },
    reset() {
      st.xp = 0; st.lvl = 1; st.items = {}; st.cells.clear(); st.regions.clear(); st.biomes.clear(); st.codex = {}; st.buffs = {}; st.guideDone = false; st.mines.clear(); st.craft = {}; st.ruins.clear();
      st.name = ''; // a new explorer gets a new name (탐험가1234) rather than the last one
      st.tent = null; st.scope = null; st.stars = []; st.restAt = 0; st.spotted.clear(); st.lookouts = []; st.visited.clear(); st.letters = [];
      st.house = null; st.igloo = null; st.homeRestAt = 0; st.flashTold = false; st.cabinSets = []; st.giftDay = ''; st.grappleWorn = null; st.shut = false; st.relics = {}; st.sea = {}; st.given = []; st.finds = new Set(); st.wing = null; st.suit = null; st.other = null;
      refreshPerks();
      dirty = true; hud();
    },
    save(px, pz) {
      if (!dirty) return;
      dirty = false;
      store.set(SAVE_KEY, {
        xp: st.xp, lvl: st.lvl, items: st.items, cells: cellsToKeep(st.cells), regions: [...st.regions], biomes: [...st.biomes], x: px, z: pz,
        codex: st.codex, buffs: st.buffs, name: st.name, guideDone: st.guideDone, mines: [...st.mines], craft: st.craft, ruins: [...st.ruins],
        tent: st.tent, scope: st.scope, stars: st.stars, restAt: st.restAt, spotted: [...st.spotted], lookouts: st.lookouts, visited: [...st.visited], letters: st.letters,
        house: st.house, igloo: st.igloo, homeRestAt: st.homeRestAt, flashTold: st.flashTold, cabinSets: st.cabinSets, giftDay: st.giftDay,
        ...(st.grappleWorn == null ? {} : { grappleWorn: st.grappleWorn }),
        relics: st.relics, sea: st.sea, given: st.given, finds: [...st.finds],
        ...(st.suit ? { suit: st.suit } : {}), ...(st.wing ? { wing: st.wing } : {}),
        ...(st.other ? { other: st.other } : {}), ...(st.shut ? { shut: true } : {}),
      });
    },
    /** the little one that goes along (pets/): one of the treasures found, or null. Kept with the gear, which every older app passes on as it finds it */
    setPet(id) { st.craft ||= {}; if (id) st.craft.pet = id; else delete st.craft.pet; dirty = true; },
    /** what ECHO RACER keeps (racer/save.js cleans it): with the gear, as the little one is */
    setRacer(v) { st.craft ||= {}; st.craft.racer = v; dirty = true; },
    /** and one's best on each of its later maps (racer/save.js cleanMaps) */
    setRacerMaps(v) { st.craft ||= {}; st.craft.racerMaps = v; dirty = true; },
    /** where you are on the other side of a sky lens ({ x, z, id: the lens you went in by }), or null: home */
    setOther(o) { const v = cleanOther(o); if (JSON.stringify(v) === JSON.stringify(st.other || null)) return; st.other = v; dirty = true; },
    /** over on the other side of a sky lens (on), or home again: how much what you do there is worth */
    setOver(on) { rate = on ? OVER_XP : 1; cellXp = 0; lastCell = ''; lastPlace = ''; hud(); },
    /** charts the ground round you there, as explore does at home */
    exploreOver(px, pz, R = perks.reveal + sightBonus()) {
      const ci = Math.floor(px / CELL), cj = Math.floor(pz / CELL), key = 'o' + ci + ',' + cj;
      if (key === lastCell) return;
      lastCell = key; let n = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (i * i + j * j > R * R + 1) continue; const k = ci + i + OVER_CELLS + ',' + (cj + j); if (!st.cells.has(k)) { st.cells.add(k); n++; } }
      if (n) { dirty = true; cellXp += n * CELL_XP; const whole = Math.floor(cellXp); if (whole) { cellXp -= whole; gain(whole); } else hud(); }
    },
    /** somewhere hidden come to for the first time: kept (with the regions: any version of the game keeps those), and nothing said here */
    know(key) { if (st.regions.has(key)) return false; st.regions.add(key); dirty = true; return true; },
    knows: (key) => st.regions.has(key),
    /** a place there come to for the first time (key: which one): its notice and its XP. False if you know it */
    discoverOver(key, name) { const k = 'ow:' + key; if (st.regions.has(k)) return false; st.regions.add(k); dirty = true; regionToast('Region discovered', name, REGION_XP * rate, 0); gain(REGION_XP); return true; },
    /** the place card, for somewhere that is no region of home's (the other side) */
    showPlaceAs(key, name, kind) { if (key === placeKey) return; $('placeName').textContent = name; $('placeBiome').textContent = kind; lastPlace = ''; lastCell = ''; showPlace(key); },
    /** chart every cell within R cells of (x, z) at once (a spyglass); new ground pays as if walked (× xpRate). Returns how many were new */
    revealAround(x, z, R, xpRate = 1) {
      const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      let n = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        if (i * i + j * j > R * R + 1) continue;
        const k = ci + i + ',' + (cj + j);
        if (!st.cells.has(k)) { st.cells.add(k); n++; }
      }
      if (n) { dirty = true; cellXp += n * CELL_XP * xpRate; const whole = Math.floor(cellXp); if (whole) { cellXp -= whole; gain(whole); } else hud(); }
      return n;
    },
    /** a landmark seen from afar (through a spyglass): the map names it from now on. false if already known */
    /** you have been there yourself (a ruin you walked up to): marked on the map so you needn't go twice */
    /** a letter you read (a bottle's note and its fortune): kept, newest first, to read again from the bag */
    keepLetter(l) { st.letters.unshift({ ...l, at: l.at || Date.now() }); if (st.letters.length > 60) st.letters.length = 60; dirty = true; },
    get letters() { return st.letters; },
    visit(kind, key) { const k = kind + ':' + key; if (st.visited.has(k)) return false; st.visited.add(k); st.spotted.add(k); dirty = true; return true; },
    visited(kind, key) { return st.visited.has(kind + ':' + key) || (kind === 'ruin' && st.ruins.has(key)); },
    spot(kind, key) { const k = kind + ':' + key; if (st.spotted.has(k)) return false; st.spotted.add(k); dirty = true; return true; },
    /** reveal cells around the player, award XP, announce regions */
    explore(px, pz, xpRate = 1) { // (xpRate: less for ground gone over at a rush)
      const ci = Math.floor(px / CELL), cj = Math.floor(pz / CELL), key = ci + ',' + cj;
      if (key !== lastCell) {
        lastCell = key;
        let n = 0;
        const R = perks.reveal + sightBonus();
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
          if (i * i + j * j > R * R + 1) continue;
          const k = ci + i + ',' + (cj + j);
          if (!st.cells.has(k)) { st.cells.add(k); n++; }
        }
        if (n) { cellXp += n * CELL_XP * xpRate; const whole = Math.floor(cellXp); if (whole) { cellXp -= whole; gain(whole); } }
      }
      const b = biome(sample(px, pz)), rx = Math.floor(px / REGION), rz = Math.floor(pz / REGION);
      const sp = seasonPlace(px, pz); // a maple forest, a metasequoia avenue…: named as such
      const rk = rx + ',' + rz + ',' + b + (sp ? ',' + sp : '');
      if (rk !== lastPlace) {
        lastPlace = rk;
        const nm = regionName(rx, rz, b);
        $('placeName').textContent = nm;
        $('placeBiome').textContent = tt(sp || BIOME_NAME[b]);
        // a new place: its name comes in big at the side, then settles (style.css #place.enter) — but not over
        // a notice in the middle: it waits for the notices to finish, then two more seconds
        showPlace(rk);
        const isNew = !st.regions.has(rk);
        // where a new game begins is home ground: its terrain and region are yours without a fanfare
        const home = st.regions.size === 0;
        // one notice for it, not two: it waits (briefly) to hear whether you are the first here, and says so in
        // the same notice, with the first-find XP added
        if (!st.biomes.has(b)) {
          st.biomes.add(b); refreshPerks();
          if (!home) askFirst(rk).then((r) => {
            const first = !!(r && r.first && !r.again);
            statUp();
            toast('New terrain', tt(BIOME_NAME[b]), tt(PERKS[b].text) + (first ? ' · ' + tt('found first') : '') + ` · +${TERRAIN_XP + (first ? FIRST_XP : 0)} XP`);
            gain(TERRAIN_XP + (first ? FIRST_XP : 0));
          });
        } else if (isNew && !home) {
          askFirst(rk).then((r) => {
            const first = !!(r && r.first && !r.again);
            regionToast(first ? 'First discovery!' : 'Region discovered', nm, REGION_XP + (first ? FIRST_XP : 0), first ? 1 : 0);
            gain(REGION_XP + (first ? FIRST_XP : 0));
          });
        }
        st.regions.add(rk); dirty = true;
        if (isNew && b === 'snow' && snowfields() === CRAMPON_SNOWFIELDS) toast('New gear', tt('Crampons'), tt('No more slipping on snowy slopes'));
        regionListeners.forEach((f) => f(rk, nm, isNew, home));
      }
    },
  };
}
