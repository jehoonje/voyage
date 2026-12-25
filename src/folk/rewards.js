// What the people of the land give (stories.js: give): eight things that change what you can do. They are kept in the
// save beside the gear (progress.state.craft.folk, which an app from before them passes on untouched), take no slot in
// the bag, and are worn, carried or used from it. One thing to a place: feet, body, charm.
import { t as tt } from '../i18n.js';

const I = (d) => `<svg viewBox="0 0 40 40" aria-hidden="true">${d}</svg>`;
/** at: where it is worn (one to a place) | 'use' (used from the bag) | 'on' (works by itself, may be put away) */
export const REWARDS = {
  wind: { name: 'Wind Shoes', at: 'feet', pace: 1.2, desc: 'Run and walk 20% faster · in place of the Trail Boots’ 10%',
    icon: I('<path d="M8 22c5 0 8-3 10-8l5 2c0 5 4 8 11 9v5H8z" fill="#f4f1e8"/><path d="M8 30h26v3H8z" fill="#c8f040"/><path d="M3 15h9M2 20h6M5 10h9" stroke="#9fd8d0" stroke-width="2" stroke-linecap="round"/>') },
  bouncy: { name: 'Bouncy Shoes', at: 'feet', jump: 0.4, desc: 'Jump 40 cm higher',
    icon: I('<path d="M9 17c5 0 8-3 10-8l5 2c0 5 4 8 10 9v4H9z" fill="#c84a4a"/><path d="M12 24c0 3 4 3 4 5s-4 2-4 5M21 24c0 3 4 3 4 5s-4 2-4 5M30 24c0 3 4 3 4 5s-4 2-4 5" stroke="#e8c04a" stroke-width="2" fill="none" stroke-linecap="round"/>') },
  quilt: { name: 'Quilted Vest', at: 'body', hurt: 0.8, desc: 'In a hunting ground you are hurt 20% less',
    icon: I('<path d="M12 6l5 3h6l5-3 4 7-4 4v17H12V17l-4-4z" fill="#6c5a82"/><path d="M12 14l16 14M12 22l12 11M17 9l11 10M28 14L12 28M28 22L16 33M23 9L12 19" stroke="#a493bd" stroke-width="1.1"/><path d="M20 9v25" stroke="#e8dcc0" stroke-width="1.6"/>') },
  tank: { name: 'Small Air Tank', at: 'charm', breath: 30, desc: 'Your breath lasts 30 seconds longer under water',
    icon: I('<rect x="14" y="12" width="12" height="22" rx="6" fill="#2aa8c8"/><path d="M17 12V8h6v4M23 9h7" stroke="#d9dee2" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M14 20h12M14 26h12" stroke="#f2f6f7" stroke-width="1.6"/>') },
  glasses: { name: 'Far Glasses', at: 'charm', sight: 1, desc: 'Walking opens the map 16 m further out',
    icon: I('<circle cx="12" cy="21" r="7" fill="#cfe6ea" stroke="#2a2622" stroke-width="2.4"/><circle cx="28" cy="21" r="7" fill="#cfe6ea" stroke="#2a2622" stroke-width="2.4"/><path d="M19 20h2M5 19l-2-3M35 19l2-3" stroke="#2a2622" stroke-width="2.4" stroke-linecap="round"/><path d="M9 20l4-3" stroke="#fff" stroke-width="1.8"/>') },
  oil: { name: 'Lasting Oil', at: 'on', lamp: 3, desc: 'The Bright Lantern burns for 6 minutes, not 2',
    icon: I('<path d="M15 6h10v5l4 6v15a3 3 0 01-3 3H14a3 3 0 01-3-3V17l4-6z" fill="#c98f35"/><path d="M13 20h14v12H13z" fill="#e8c26a"/><path d="M20 22c3 3 3 7 0 7s-3-4 0-7z" fill="#fff1c2"/><path d="M15 6h10v3H15z" fill="#6a4a2c"/>') },
  log: { name: 'Great Log', at: 'on', fire: 15, desc: 'Your campfires burn twice as big, for 15 minutes, not 5',
    icon: I('<rect x="4" y="13" width="26" height="15" rx="4" fill="#6a4426"/><path d="M8 17h16M7 22h19" stroke="#4e3019" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="30" cy="20.5" rx="7" ry="7.5" fill="#e0b57c"/><circle cx="30" cy="20.5" r="4" fill="none" stroke="#b0824a" stroke-width="1.3"/><path d="M14 13c-2-4 2-5 1-9 4 2 6 5 4 9z" fill="#f08a2c"/>') },
  chair: { name: 'Folding Chair', at: 'use', desc: 'Open it anywhere and sit · after a minute you run 10% faster for 2 minutes',
    icon: I('<path d="M11 6l3 18M26 6l-2 18" stroke="#8a5a32" stroke-width="2.6" stroke-linecap="round"/><path d="M12 8h14l-1 7H13z" fill="#c4622c"/><path d="M11 22h18v3H11z" fill="#c4622c"/><path d="M13 25l13 11M27 25L14 36" stroke="#8a5a32" stroke-width="2.6" stroke-linecap="round"/>') },
};
export const WORN = new Set(['feet', 'body', 'charm']);

/** what is in the save, cleaned: { done: { beat: 1 }, own: { id: 1 }, on: { id: 1 | 0 }, seen: { beat: 1 } } */
export function cleanFolk(v) {
  const o = { done: {}, own: {}, on: {}, seen: {} };
  if (!v || typeof v !== 'object') return o;
  for (const k of ['done', 'seen']) if (v[k] && typeof v[k] === 'object') for (const id of Object.keys(v[k]).slice(0, 900)) if (/^[a-z0-9]{2,12}$/.test(id) && v[k][id]) o[k][id] = 1;
  for (const id of Object.keys(REWARDS)) { if (v.own && v.own[id]) { o.own[id] = 1; o.on[id] = v.on && v.on[id] === 0 ? 0 : 1; } }
  return o;
}
/** two devices' of one account: what was heard and won on either; what is worn as the later one (b) has it */
export function joinFolk(a, b) {
  if (!a || !b) return a || b || undefined;
  const A = cleanFolk(a), B = cleanFolk(b);
  return { done: { ...A.done, ...B.done }, own: { ...A.own, ...B.own }, on: { ...A.on, ...B.on }, seen: { ...A.seen, ...B.seen } };
}

export function createRewards(progress, { onChange = () => {}, onUse = () => {} } = {}) {
  /** the folk's page of the save (made when it is first written to) */
  const read = () => (progress.state.craft && progress.state.craft.folk) || null;
  const write = () => { if (!progress.state.craft) progress.state.craft = {}; const c = progress.state.craft; if (!c.folk || !c.folk.done || !c.folk.own || !c.folk.on || !c.folk.seen) c.folk = cleanFolk(c.folk); return c.folk; };
  const own = (id) => !!(read() && read().own && read().own[id]);
  const on = (id) => own(id) && read().on[id] !== 0;
  const best = (k, none) => { let v = none; for (const id in REWARDS) if (REWARDS[id][k] !== undefined && on(id)) v = REWARDS[id][k]; return v; };
  function wear(id, yes) {
    const f = write(), R = REWARDS[id]; if (!R || !f.own[id]) return;
    if (yes && WORN.has(R.at)) for (const o in REWARDS) if (o !== id && REWARDS[o].at === R.at && f.own[o]) f.on[o] = 0; // (one to a place)
    f.on[id] = yes ? 1 : 0; progress.touch(); onChange(id);
  }
  return {
    own, on, wear,
    get done() { const f = read(); return (f && f.done) || {}; }, get seen() { const f = read(); return (f && f.seen) || {}; },
    mark(id) { write().done[id] = 1; progress.touch(); }, see(id) { if (!(read() && read().seen && read().seen[id])) { write().seen[id] = 1; progress.touch(); } },
    /** yours now, and on at once */
    give(id) { const f = write(); if (!REWARDS[id] || f.own[id]) return false; f.own[id] = 1; wear(id, true); return true; },
    /** the numbers the game asks for (each what it is with nothing owned) */
    pace: (boots) => Math.max(boots, best('pace', 1)), jump: () => best('jump', 0), hurt: () => best('hurt', 1), breath: () => best('breath', 0), sight: () => best('sight', 0), lamp: () => best('lamp', 1),
    burn: (mins) => best('fire', mins), bigFire: () => on('log'),
    /** its rows for the bag (inventory.js gear) */
    list() {
      return Object.keys(REWARDS).filter(own).map((id) => { const R = REWARDS[id];
        return { id: 'folk:' + id, name: R.name, desc: R.desc, icon: R.icon, use: R.at === 'use' ? 'Double-tap to sit down on it' : on(id) ? (WORN.has(R.at) ? 'Worn · double-tap to take it off' : 'In use · double-tap to put it away') : WORN.has(R.at) ? 'Double-tap to put it on' : 'Double-tap to use it' }; });
    },
    /** a double tap on its row */
    tap(id) {
      id = id.slice(5); const R = REWARDS[id]; if (!R || !own(id)) return;
      if (R.at === 'use') { onUse(id); return; }
      const yes = !on(id); wear(id, yes);
      progress.toast('Gear', tt(R.name), tt(yes ? R.desc : WORN.has(R.at) ? 'Taken off' : 'Stowed in your bag'));
    },
  };
}
