// What ECHO RACER keeps (저장): with the save, under craft.racer — every app before this one hands it on as it finds it — and, on this device
// alone, the best run's ghost and who raced lately. No DOM, no three.js.
import { SHIP, CHIP } from './ships.js';
import { HOME, cupMaps, keptAs } from './maps.js';

export const LAPS = { 8: 2, 4: 2, 2: 3, attack: 3, versus: 3 };
const int = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : a);
/** whatever was kept → what can be used: { chips, best (ms, 0: none), with (the craft of it), ship (the one last flown), wins, races } */
export function cleanRacer(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}, ship = (k) => (typeof k === 'string' && Object.hasOwn(SHIP, k) ? k : 'echo1');
  return { chips: int(o.chips, 0, 999), best: int(o.best, 0, 3600e3), with: ship(o.with), ship: ship(o.ship), wins: int(o.wins, 0, 1e6), races: int(o.races, 0, 1e6) };
}
/** two saves of one account brought together: the better run, the more wins; chips are never added up (spent here, not handed back there) */
export function joinRacer(base, extra) {
  if (!base && !extra) return null; const a = cleanRacer(base || extra), b = cleanRacer(extra || base), one = !base ? b : a; const quick = !a.best ? b : !b.best || a.best <= b.best ? a : b;
  return { ...one, best: quick.best, with: quick.with, wins: Math.max(a.wins, b.wins), races: Math.max(a.races, b.races) };
}

/** one's best on the maps that came after the first, kept beside craft.racer as craft.racerMaps ({ <map>: { best, with } }): an app that does not know of them
 *  would drop them from in there, and hands them on from here. Maps this app does not know are handed on too */
export function cleanMaps(v) {
  const out = {}; if (v && typeof v === 'object' && !Array.isArray(v)) for (const k of Object.keys(v).slice(0, 60)) { if (k === HOME || !/^[a-z]{2,12}$/.test(k) || !v[k] || typeof v[k] !== 'object') continue; const best = int(v[k].best, 0, 3600e3); if (best) out[k] = { best, with: typeof v[k].with === 'string' && /^[a-z0-9]{2,12}$/.test(v[k].with) ? v[k].with : 'echo1' }; } return out;
}
export function joinMaps(a, b) { if (!a && !b) return null; const x = cleanMaps(a), y = cleanMaps(b); for (const k in y) if (!x[k] || y[k].best < x[k].best) x[k] = y[k]; return x; }

/* ---------- who one races (상대 이름) ---------- */
/** n of the crew for a race. pool: names there are; last: who raced last time; recent: names of a good while back.
 *  Four in five are new each time; now and then one comes back, in the craft they had */
export function rivals(n, { pool, last = [], recent = [], rnd = Math.random, ships }) {
  const shuffled = (l) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const again = shuffled(last).slice(0, last.length ? Math.round(n * 0.2) : 0), used = new Set([...recent, ...last.map((q) => q.name)]), fresh = shuffled(pool.filter((p) => !used.has(p))), bag = shuffled(ships), out = again.map((q) => ({ ...q, again: true })); const flown = new Set(out.map((q) => q.ship));
  for (const s of bag) { if (out.length >= n) break; if (flown.has(s)) continue; flown.add(s); out.push({ name: fresh.pop() || 'Racer' + Math.floor(100 + rnd() * 900), ship: s }); }
  return shuffled(out);
}
/** how good each of n is, in a race of that many: spread out, the best of them better the fewer are left */
export const skills = (n, size, rnd = Math.random) => Array.from({ length: n }, (_, i) => Math.min(0.98, { 8: 0.34, 4: 0.56, 2: 0.8 }[size] + (i / Math.max(1, n - 1)) * { 8: 0.5, 4: 0.3, 2: 0 }[size] + (rnd() - 0.5) * 0.08));
/** how fast the crew goes altogether, in each round */
export const PACE = { 8: 0.962, 4: 0.983, 2: 0.983 }, SOFT = { 8: 0.125, 4: 0.09, 2: 0.06 };

/* ---------- on this device ---------- */
const G = 'voyage.racer.ghost', W = 'voyage.racer.crew', T = 'voyage.racer.cup', own = (k, map) => (map === HOME ? k : `${k}.${keptAs(map)}`); // (the first map's are where they have always been)
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* not kept */ } };
/** a run, as it was flown: { ship, ms, p: [x, y, z, yaw, …] ten times a second, in tenths (yaw in hundredths) } */
export const ghost = { get(map = HOME) { const g = read(own(G, map)); return g && Array.isArray(g.p) && g.p.length > 40 && g.p.length < 24000 && g.p.every(Number.isFinite) && Object.hasOwn(SHIP, g.ship) ? g : null; }, set(g, map = HOME) { write(own(G, map), g); } };
/** the maps of a new tournament; which they were is kept, for the next to be others */
export function newCupMaps(rnd = Math.random) { const was = read(T), m = cupMaps(was && typeof was === 'object' ? was : null, rnd); write(T, m); return m; }
export const crew = { get() { const c = read(W); return { last: Array.isArray(c?.last) ? c.last.filter((q) => q && typeof q.name === 'string' && Object.hasOwn(SHIP, q.ship)).slice(0, 7) : [], recent: Array.isArray(c?.recent) ? c.recent.filter((q) => typeof q === 'string').slice(0, 80) : [] }; }, set(list) { const was = crew.get(); write(W, { last: list.map(({ name, ship }) => ({ name, ship })), recent: [...new Set([...list.map((q) => q.name), ...was.recent])].slice(0, 80) }); } };
export const chipsIn = (have, want) => Math.max(0, Math.min(CHIP.most, have, want));
