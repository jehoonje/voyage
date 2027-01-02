// Where the game keeps its saves.
//  · guest: this device (localStorage, one key). Reloading, closing the tab or the app and coming back as a guest
//    picks the trip up again; the start card offers to carry on or start fresh. Signing in moves it into the account.
//  · account: one row in Supabase per player (public.saves), plus a copy in this browser so a save that
//    didn't reach the server (offline, tab closed mid-upload) is pushed up next time instead of lost.
// Keys are the game's old localStorage names; values are plain objects / numbers.
//
// The same account is played on more than one device, so a save must never undo what another device
// just did:
//  · only the fields that changed are written — the clock ticking no longer rewrites `progress`
//  · a `progress` / `look` write lands only if the row is still the one this tab last heard from
//    (`updated_at`), so a tab that sat in the background cannot overwrite newer progress with the
//    save it loaded hours ago
//  · when the row has moved on, the newer row is read back, both runs' maps are joined (revealed
//    ground only ever grows) and the joined save is written; the game reloads from it
import { supabase } from './supabase.js';
import { unpackCells, createCellKeeper } from './cellPack.js';
import { joinFolk } from './folk/rewards.js';
import { buggyMine, FAVOUR } from './folk/first.js';
import { joinTonight } from './tonight.js';
import { joinRacer, joinMaps } from './racer/save.js';

const FIELD = { 'mjdr-save': 'progress', 'mjdr-hero': 'look', 'mjdr-time': 'time_of_day' };
const LEGACY = Object.keys(FIELD); // saves from before accounts lived in localStorage under these keys
const ALL = ['progress', 'look', 'time_of_day'];
const LOCKED = ['progress', 'look']; // fields where a stale copy would lose real playing
const FLUSH_AFTER = 15000; // batch writes; leaving or backgrounding the page flushes at once

let mode = 'guest', uid = null, row = {}, timer = 0, flushing = null, queued = false;
let hasRow = false, seenAt = null; // the server row this tab knows: whether it exists, and its updated_at
const dirty = new Set(); // fields changed here and not yet written
const reloads = []; // told when the save this tab holds was replaced by a newer one (the game reloads)
const mem = new Map(); // a guest's save, as read from / written to this device (GUEST_KEY)
const GUEST_KEY = 'echo-guest'; // { 'mjdr-save', 'mjdr-hero', 'mjdr-time', at }
const backupKey = () => 'voyage-save:' + uid;
const hiddenNow = () => typeof document !== 'undefined' && document.hidden;

function readLocal(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }
function writeLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
function dropLocal(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } }

/** a "trip" that is only the first-visit walk, saved by mistake while it was played (till 27 December 2026): begin()
 *  (main.js) names every real trip as it starts and the creator keeps its look first, and the walk has neither; nor has
 *  it anything only a trip can have. Anything less sure is somebody's trip and is left alone */
export const walkSave = (s, look) => !!s && typeof s === 'object' && s.name === '' && !look && !s.guideDone && !s.house && !s.igloo && !s.tent && !s.scope && (s.lvl || 1) <= 5
  && !cells(s.mines).length && !cells(s.ruins).length && !cells(s.finds).length && !(s.craft && s.craft.folk);
/** the guest save kept on this device, into `mem` */
function loadGuest() {
  mem.clear();
  const g = readLocal(GUEST_KEY);
  if (g && typeof g === 'object') for (const k of Object.keys(FIELD)) if (g[k] != null) mem.set(k, g[k]);
  if (walkSave(mem.get('mjdr-save'), mem.get('mjdr-hero'))) mem.delete('mjdr-save'); // (one starts anew, at a plaza)
}
function saveGuest() {
  const g = { at: Date.now() };
  for (const [k, v] of mem) g[k] = v;
  writeLocal(GUEST_KEY, g);
}

const cells = (v) => (Array.isArray(v) ? v : []);
const un = (a, b) => [...new Set([...cells(a), ...cells(b)])];

/** keep both runs of one account: revealed ground only grows, the higher level stays, and items are
 *  never merged (wood spent on one device must not be handed back by the other) */
function joinProgress(base, extra) {
  if (!base) return extra ?? null;
  if (!extra) return base;
  if (!cells(base.cells).length) return base; // a fresh start on the other device: that is the newer truth
  const a = base.lvl || 1, b = extra.lvl || 1, folkOf = (s) => (s.craft && s.craft.folk) || {};
  const folk = joinFolk(base.craft && base.craft.folk, extra.craft && extra.craft.folk), buggy = [base, extra].some((s) => buggyMine(s.lvl || 1, folkOf(s).done || {})); // (whoever had the trail buggy in either has it)
  const tonight = joinTonight(base.craft && base.craft.tonight, extra.craft && extra.craft.tonight);
  const racer = joinRacer(base.craft && base.craft.racer, extra.craft && extra.craft.racer); // (ECHO RACER's best run and wins: racer/save.js)
  const racerMaps = joinMaps(base.craft && base.craft.racerMaps, extra.craft && extra.craft.racerMaps); // (and its best run on each of the later maps)
  const pet = (base.craft && base.craft.pet) || (extra.craft && extra.craft.pet); // (the little one that goes along: pets/)
  return {
    ...base,
    lvl: Math.max(a, b),
    xp: b > a ? extra.xp : a > b ? base.xp : Math.max(base.xp || 0, extra.xp || 0),
    cells: createCellKeeper()(new Set(un(unpackCells(base.cells), unpackCells(extra.cells)))), // (either may be packed, and so may the two together: cellPack.js)
    regions: un(base.regions, extra.regions),
    biomes: un(base.biomes, extra.biomes),
    ...(base.suit || extra.suit ? { suit: base.suit || extra.suit } : {}), // (found on either: yours)
    ...(base.wing || extra.wing ? { wing: base.wing || extra.wing } : {}),
    ...(folk || tonight || pet || racer || racerMaps ? { craft: { ...base.craft, ...(racer ? { racer } : {}), ...(racerMaps ? { racerMaps } : {}), ...(pet ? { pet } : {}), ...(folk ? { folk: buggy && folk.done ? { ...folk, done: { ...folk.done, [FAVOUR]: 1 } } : folk } : {}), ...(tonight ? { tonight } : {}) } } : {}), // (the people you met and what they gave you)
    x: extra.x ?? base.x, z: extra.z ?? base.z, // this device's last spot
    other: (extra.x == null ? base.other : extra.other) ?? null, // (and whether that was on the other side of a sky lens: it goes with the spot)
  };
}

/** tell the game to re-read the save (only when a newer one arrived from another device) */
function reloaded() { reloads.forEach((f) => { try { f(); } catch { /* a listener's own problem */ } }); }

function schedule() {
  if (timer || hiddenNow()) return; // a background tab holds its changes; it is not the tab being played
  timer = setTimeout(() => { timer = 0; if (!hiddenNow()) flush(); }, FLUSH_AFTER);
}

/** write these fields (already taken off `dirty`): 'ok', 'conflict' (the row moved on) or 'error' */
async function send(fields, body) {
  let data, error;
  if (!hasRow) {
    ({ data, error } = await supabase.from('saves')
      .upsert({ user_id: uid, progress: row.progress ?? null, look: row.look ?? null, time_of_day: row.time_of_day ?? null })
      .select('updated_at'));
  } else {
    const lock = !!seenAt && fields.some((f) => LOCKED.includes(f));
    if (lock) body.updated_at = new Date().toISOString(); // move the row on, so another device can tell
    let q = supabase.from('saves').update(body).eq('user_id', uid);
    if (lock) q = q.eq('updated_at', seenAt); // only if nobody wrote since this tab last heard from it
    ({ data, error } = await q.select('updated_at'));
  }
  if (error) { console.warn('save failed, kept locally', error.message); return 'error'; }
  if (data && data.length) {
    hasRow = true;
    if (data[0] && data[0].updated_at) seenAt = data[0].updated_at;
    writeLocal(backupKey(), { ...row, pending: false, at: Date.now() });
    return 'ok';
  }
  return collide(fields); // nothing matched: another device wrote, or the row is gone
}

/** the row is not the one this tab knew: read it back, keep both runs, and let the next pass write it */
async function collide(fields) {
  const { data, error } = await supabase.from('saves').select('progress, look, time_of_day, updated_at').eq('user_id', uid).maybeSingle();
  if (error) { console.warn('save check failed, kept locally', error.message); return 'error'; }
  const mine = {};
  for (const f of fields) mine[f] = row[f] ?? null;
  if (!data) { hasRow = false; seenAt = null; for (const f of fields) dirty.add(f); return 'conflict'; } // gone: write it back
  hasRow = true; seenAt = data.updated_at || null;
  row = {
    progress: 'progress' in mine ? joinProgress(data.progress, mine.progress) : data.progress ?? null,
    look: 'look' in mine ? mine.look : data.look ?? null, // a character just picked here wins for this save
    time_of_day: 'time_of_day' in mine ? mine.time_of_day : data.time_of_day ?? null,
  };
  for (const f of fields) dirty.add(f);
  reloaded();
  return 'conflict';
}

async function flush() {
  clearTimeout(timer); timer = 0;
  if (mode !== 'account' || !dirty.size) return;
  if (flushing) { queued = true; return flushing; }
  flushing = (async () => {
    for (let pass = 0; pass < 2; pass++) {
      const fields = ALL.filter((f) => dirty.has(f));
      if (!fields.length) return;
      dirty.clear(); // a set() that lands mid-request puts its field back in
      const body = {};
      for (const f of fields) body[f] = row[f] ?? null;
      const res = await send(fields, body);
      if (res === 'ok') return;
      if (res === 'error') { for (const f of fields) if (!dirty.has(f)) dirty.add(f); schedule(); return; }
      // 'conflict': the second pass writes the joined row against the newer updated_at
    }
    if (dirty.size) schedule(); // still colliding after two tries: try again later
  })().finally(() => { flushing = null; if (queued) { queued = false; flush(); } });
  return flushing;
}

/* a guest who signs in keeps their trip: the game puts it here (this tab's session storage, so it survives the
   trip to Kakao / Google and back) and the account picks it up when it loads */
const CARRY = 'echo-guest-carry', CARRY_FOR = 3 * 3600e3;
function takeCarry() {
  try {
    const c = JSON.parse(sessionStorage.getItem(CARRY) || 'null');
    sessionStorage.removeItem(CARRY);
    return c && Date.now() - c.at < CARRY_FOR && c.progress ? c : null;
  } catch { return null; }
}

export const store = {
  get mode() { return mode; },
  /** the signed-in player's id (null for a guest) */
  get uid() { return uid; },
  get(key) {
    if (mode === 'guest') return mem.has(key) ? mem.get(key) : null;
    return row[FIELD[key]] ?? null;
  },
  set(key, value) {
    const f = FIELD[key];
    if (!f) return;
    if (mode === 'guest') { if (mem.get(key) === value) return; mem.set(key, value); saveGuest(); return; }
    if (row[f] === value) return; // nothing changed (a background tab's clock stands still)
    row[f] = value;
    dirty.add(f);
    writeLocal(backupKey(), { ...row, pending: true, at: Date.now() });
    schedule();
  },
  /** push anything waiting now (leaving the page, going to the background) */
  flush,
  /** a newer save from another device replaces the one this tab holds: the game should reload it */
  onReload(f) { reloads.push(f); },
  /** coming back to the foreground: pick up a save another device wrote while this tab slept */
  async resume() {
    if (mode !== 'account' || !hasRow || !seenAt) return;
    if (dirty.has('progress')) return; // ours is still waiting to go out; that write settles it
    const { data, error } = await supabase.from('saves').select('progress, look, time_of_day, updated_at').eq('user_id', uid).maybeSingle();
    if (error || !data || !data.updated_at || data.updated_at === seenAt) return; // nothing new elsewhere
    row = { progress: data.progress ?? null, look: data.look ?? null, time_of_day: row.time_of_day };
    hasRow = true; seenAt = data.updated_at;
    writeLocal(backupKey(), { ...row, pending: false, at: Date.parse(seenAt) || Date.now() });
    reloaded();
  },

  /** a guest is about to sign in: keep this trip for the account (see takeCarry) */
  stashGuest() {
    if (mode !== 'guest' || !mem.get('mjdr-save')) return false;
    try { sessionStorage.setItem(CARRY, JSON.stringify({ at: Date.now(), progress: mem.get('mjdr-save'), look: mem.get('mjdr-hero') ?? null, time_of_day: mem.get('mjdr-time') ?? null })); return true; } catch { return false; }
  },
  /** a guest trip is kept on this device (it has ground on its map) */
  guestSaved() { const g = readLocal(GUEST_KEY); return !!(g && g['mjdr-save'] && cells(g['mjdr-save'].cells).length && !walkSave(g['mjdr-save'], g['mjdr-hero'])); },
  /** a guest's trip is waiting to be kept by signing in */
  carryWaiting() { try { const c = JSON.parse(sessionStorage.getItem(CARRY) || 'null'); return !!(c && Date.now() - c.at < CARRY_FOR); } catch { return false; } },

  useGuest() {
    mode = 'guest'; uid = null; row = {}; hasRow = false; seenAt = null;
    dirty.clear(); clearTimeout(timer); timer = 0;
    loadGuest(); // the trip this device kept, if any: the start card offers Continue / Start over
  },

  /** switch to a signed-in player's save; returns whether an old, pre-account save was brought in */
  async useAccount(user) {
    mode = 'account'; uid = user.id; row = {}; hasRow = false; seenAt = null;
    dirty.clear(); clearTimeout(timer); timer = 0;
    const { data, error } = await supabase.from('saves').select('progress, look, time_of_day, updated_at').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    const carry = takeCarry();
    if (carry) { // a guest's trip, signed in to keep: a new account takes it whole; one with a save joins the maps
      hasRow = !!data; seenAt = data && data.updated_at ? data.updated_at : null;
      const had = data && data.progress && cells(data.progress.cells).length ? data.progress : null;
      row = data ? { progress: had ? joinProgress(had, carry.progress) : carry.progress, look: data.look ?? carry.look, time_of_day: data.time_of_day ?? carry.time_of_day }
        : { progress: carry.progress, look: carry.look, time_of_day: carry.time_of_day };
      ALL.forEach((f) => dirty.add(f));
      // kept here first, so a failed upload is pushed next time; then this device's guest trip has moved into the
      // account and is no longer a guest's to carry on (or to be taken in a second time)
      writeLocal(backupKey(), { ...row, pending: true, at: Date.now() });
      dropLocal(GUEST_KEY); mem.clear();
      await flush();
      return true;
    }
    const local = readLocal(backupKey());
    const serverAt = data && data.updated_at ? Date.parse(data.updated_at) : 0;
    if (local && local.pending && local.at > serverAt) { // this browser has a newer save the server never got
      row = { progress: local.progress, look: local.look, time_of_day: local.time_of_day };
      hasRow = !!data; seenAt = data && data.updated_at ? data.updated_at : null;
      ALL.forEach((f) => dirty.add(f));
      await flush();
      return false;
    }
    if (data) { row = { progress: data.progress, look: data.look, time_of_day: data.time_of_day }; hasRow = true; seenAt = data.updated_at || null; writeLocal(backupKey(), { ...row, pending: false, at: serverAt }); return false; }
    // a brand-new account: carry over progress made on this device before accounts existed
    const old = { progress: readLocal('mjdr-save'), look: readLocal('mjdr-hero'), time_of_day: readLocal('mjdr-time') };
    if (old.progress || old.look) {
      row = old;
      ALL.forEach((f) => dirty.add(f));
      await flush();
      try { for (const k of LEGACY) localStorage.removeItem(k); } catch { /* storage unavailable */ }
      return !!old.progress;
    }
    return false;
  },
};

loadGuest(); // before anyone picks: a guest write (the clock behind the start card) must not drop the kept trip
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
