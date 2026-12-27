// Headless checks for where a guest's trip is kept (src/store.js): on this device, so it survives a reload or the
// app being closed; a clock tick before anyone picks does not drop it; signing in to keep it moves it into the
// account once and takes it off the device; signing out leaves a device's guest trip where it was.
//
//   node tools/guest-save-test.mjs

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- a stand-in browser: storage that outlives a "reload" (a fresh copy of the module) ---------- */
class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } key(i) { return [...this.m.keys()][i] ?? null; } get length() { return this.m.size; } }
globalThis.localStorage = new Mem();
globalThis.sessionStorage = new Mem();
globalThis.document = { hidden: false, visibilityState: 'visible' };
globalThis.addEventListener = () => {};

let n = 0;
const fresh = async () => (await import(`../src/store.js?reload=${n++}`)).store; // a reload: the module starts over
const { supabase } = await import('../src/supabase.js');

/* the saves table, faked: upsert / update / select on one row per user */
const table = new Map();
let failWrites = false;
supabase.from = () => {
  let op = null, body = null, uid = null;
  const q = {
    upsert(b) { op = 'upsert'; body = b; uid = b.user_id; return q; },
    update(b) { op = 'update'; body = b; return q; },
    select() { if (!op) op = 'select'; return q; },
    eq(k, v) { if (k === 'user_id') uid = v; return q; },
    maybeSingle() { return Promise.resolve({ data: table.get(uid) ?? null, error: null }); },
    then(res, rej) {
      if (failWrites && op !== 'select') return Promise.resolve({ data: null, error: { message: 'offline' } }).then(res, rej);
      const at = new Date(Date.now() + table.size).toISOString();
      if (op === 'upsert') table.set(uid, { ...body, updated_at: at });
      else if (op === 'update') table.set(uid, { ...(table.get(uid) || {}), ...body, updated_at: at });
      return Promise.resolve({ data: [{ updated_at: at }], error: null }).then(res, rej);
    },
  };
  return q;
};

const trip = (k) => ({ lvl: 3, xp: 40, cells: Array.from({ length: k }, (_, i) => `${i},0`), regions: ['r1'], biomes: ['forest'], x: 10, z: 20, name: 'guest' });

/* ---------- a guest plays, reloads, comes back ---------- */
let store = await fresh();
store.useGuest();
ok('a new device has no guest trip', !store.guestSaved() && store.get('mjdr-save') === null);
store.set('mjdr-save', trip(5));
store.set('mjdr-hero', { body: 'b', wardrobe: [] });
store.set('mjdr-time', 0.4);
ok('playing as a guest keeps the trip on this device', store.guestSaved());

store = await fresh(); // reload / the app closed and opened again
store.set('mjdr-time', 0.7); // the clock behind the start card, before anyone picks
store.useGuest();
ok('after a reload the guest trip is still there', (store.get('mjdr-save') || {}).cells?.length === 5);
ok('… with its look', (store.get('mjdr-hero') || {}).body === 'b');
ok('… and a clock tick before picking did not drop it', store.guestSaved() && store.get('mjdr-time') === 0.7);

/* ---------- starting fresh replaces it ---------- */
store.set('mjdr-save', { lvl: 1, xp: 0, cells: [], regions: [], biomes: [] });
store = await fresh(); store.useGuest();
ok('starting over as a guest replaces the kept trip', !store.guestSaved() && (store.get('mjdr-save') || {}).lvl === 1);
store.set('mjdr-save', trip(7));

/* ---------- signing in to keep it ---------- */
ok('the trip can be set aside for signing in', store.stashGuest() && store.carryWaiting());
store = await fresh(); // back from Kakao / Google
const imported = await store.useAccount({ id: 'u1' });
ok('the account takes the guest trip in', imported && table.get('u1')?.progress?.cells?.length === 7);
ok('… and it is no longer on the device as a guest trip', !store.guestSaved() && localStorage.getItem('echo-guest') === null);
store = await fresh(); await store.useAccount({ id: 'u1' });
ok('signing in again does not take it in twice', !store.carryWaiting() && table.get('u1').progress.cells.length === 7);

/* ---------- a failed upload is not lost ---------- */
store = await fresh(); store.useGuest(); store.set('mjdr-save', trip(9)); store.stashGuest();
failWrites = true;
store = await fresh(); await store.useAccount({ id: 'u2' });
ok('an upload that fails keeps the trip in the account copy on this device', JSON.parse(localStorage.getItem('voyage-save:u2') || 'null')?.pending === true);
failWrites = false;
store = await fresh(); await store.useAccount({ id: 'u2' });
ok('… and pushes it up next time', table.get('u2')?.progress?.cells?.length === 9);

/* ---------- signing out leaves another guest trip alone ---------- */
store = await fresh(); store.useGuest(); store.set('mjdr-save', trip(3));
await store.useAccount({ id: 'u1' }); // signed in without keeping it (no stash)
ok('signing in without keeping it leaves the guest trip on the device', store.guestSaved());
ok('… and the account is untouched by it', table.get('u1').progress.cells.length === 7);
store.useGuest(); // signed out
ok('after signing out the guest trip is there to continue', (store.get('mjdr-save') || {}).cells?.length === 3);

/* ---------- the first walk, saved by mistake as a guest's trip (store.js walkSave) ---------- */
{ const walk = { ...trip(300), lvl: 3, name: '', items: { wood: 4 }, craft: {}, mines: [], ruins: [], finds: [], guideDone: false, house: null, igloo: null, tent: null, scope: null, x: 1677, z: 2508 }, put = (g) => localStorage.setItem('echo-guest', JSON.stringify({ at: 1, ...g }));
  const seen = async (g) => { put(g); const q = await fresh(); q.useGuest(); return q.get('mjdr-save'); };
  ok('a walk left in the save is no trip to go on with', (await seen({ 'mjdr-save': walk })) === null && !(await fresh()).guestSaved());
  put({ 'mjdr-save': walk }); { const q = await fresh(); q.useGuest(); ok('… nor carried into an account', !q.stashGuest()); q.set('mjdr-save', trip(2)); ok('… and the new trip is kept in its place', JSON.parse(localStorage.getItem('echo-guest'))['mjdr-save'].cells.length === 2); }
  const kept = [['a named one', { 'mjdr-save': { ...walk, name: '탐험가1234' } }], ['one with a character', { 'mjdr-save': walk, 'mjdr-hero': { body: 'f' } }], ['one from before names were kept', { 'mjdr-save': (({ name, ...o }) => o)(walk) }], ['one with a house', { 'mjdr-save': { ...walk, house: { x: 1 } } }], ['one with a mine found', { 'mjdr-save': { ...walk, mines: ['a'] } }], ['one further on', { 'mjdr-save': { ...walk, lvl: 9 } }]];
  for (const [n, g] of kept) ok(`a real trip is left alone: ${n}`, (await seen(g)) !== null); }

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
