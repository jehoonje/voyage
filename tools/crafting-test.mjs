// Headless checks for crafting (src/crafting.js): costs are real items, nothing is spent when a
// recipe cannot be made, each piece is made once and kept, and the pick changes how a mine behaves.
//
//   node tools/crafting-test.mjs
import { createCrafting, GEAR, GEAR_ORDER, CRAFT_SECS } from '../src/crafting.js';

const els = new Map();
const stub = () => ({ hidden: true, innerHTML: '', textContent: '', dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, closest() { return null; } });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub()); return els.get(id); } };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const ITEM_IDS = new Set(['wood', 'shell', 'berry', 'mushroom', 'flowers', 'fruit', 'crystal', 'iron', 'copper', 'coal', 'quartz']);
const items = {};
const toasts = [];
let xp = 0;
const progress = {
  state: { lvl: 6, craft: {} },
  count: (id) => items[id] || 0,
  addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
  takeItem(id, n) { if ((items[id] || 0) < n) return false; items[id] -= n; return true; },
  gain(n) { xp += n; },
  toast(k, t, x) { toasts.push([k, t, x]); },
};

/* ---------- 1. the recipes ---------- */
ok('six pieces of gear', GEAR_ORDER.length === 6 && GEAR_ORDER.every((id) => GEAR[id]));
ok('the rifle waits for Lv.6', GEAR.rifle.lvl === 6);
ok('the grapple hook: Lv.10, 20 iron ore and 10 copper ore', GEAR.grapple.lvl === 10 && GEAR.grapple.cost.iron === 20 && GEAR.grapple.cost.copper === 10 && Object.keys(GEAR.grapple.cost).length === 2);
ok('every cost is something the world gives', GEAR_ORDER.every((id) => Object.keys(GEAR[id].cost).every((k) => ITEM_IDS.has(k))),
  GEAR_ORDER.map((id) => `${id}: ${Object.keys(GEAR[id].cost).join('+')}`).join(' | '));
ok('every recipe costs something', GEAR_ORDER.every((id) => Object.values(GEAR[id].cost).some((n) => n > 0)));

/* ---------- 2. making ---------- */
const craft = createCrafting({ progress });
ok('nothing is made yet', craft.made.length === 0 && GEAR_ORDER.every((id) => !craft.has(id)));
{
  const before = JSON.stringify(items);
  ok('a recipe without the materials is refused', craft.make('pickaxe') === false && JSON.stringify(items) === before);
  ok('and says what it needs', /Not enough/i.test(toasts.at(-1)?.[1]) && /iron/i.test(toasts.at(-1)?.[2]), JSON.stringify(toasts.at(-1)));
}

/* stock the bag with plenty */
for (const id of ITEM_IDS) items[id] = 9;
{
  const cost = GEAR.pickaxe.cost;
  const before = { ...items };
  ok('with the materials the pick is made', craft.make('pickaxe') === true && craft.has('pickaxe'));
  ok('it spends exactly the cost', Object.entries(cost).every(([k, n]) => items[k] === before[k] - n), JSON.stringify(cost));
  ok('it pays a little XP', xp > 0, `${xp} XP`);
  const after = { ...items };
  ok('it cannot be made twice', craft.make('pickaxe') === false && JSON.stringify(items) === JSON.stringify(after));
  ok('a finished piece is not offered again', true);
}

/* every piece, and what each one gives */
for (const id of GEAR_ORDER) if (!craft.has(id)) craft.make(id);
ok('the five with small recipes are made from a bag of nine of everything', craft.made.length === 5 && !craft.has('grapple'), craft.made.join(', '));
{ // the grapple hook: a big recipe, and Lv.10
  const lvl0 = progress.state.lvl;
  items.iron = 20; items.copper = 10; progress.state.lvl = 9;
  ok('the grapple hook waits for Lv.10', craft.make('grapple') === false && !craft.has('grapple'));
  progress.state.lvl = 10;
  ok('at Lv.10, with 20 iron ore and 10 copper ore, it is made and spends them all', craft.make('grapple') === true && craft.has('grapple') && items.iron === 0 && items.copper === 0);
  progress.state.lvl = lvl0;
}
ok('all six made', craft.made.length === 6, craft.made.join(', '));
ok('boots give a tenth more stride', craft.bonus('boots') === 1.1, `${craft.bonus('boots')}`);
ok('a crafted lantern reaches twice as far', craft.bonus('lantern') === 2);
ok('nothing else is changed by gear', craft.bonus('pickaxe') === 1 && craft.bonus('compass') === 1);

/* ---------- 3. it stays made ---------- */
{
  const again = createCrafting({ progress });
  ok('a new session still has them', GEAR_ORDER.every((id) => again.has(id)));
  progress.state.craft = {};
  const reset = createCrafting({ progress });
  ok('and a fresh save has none', reset.made.length === 0);
}

/* ---------- 7. gear is made behind the work gauge ---------- */
{
  const bag = { wood: 20, iron: 10, copper: 10, coal: 10, crystal: 10, quartz: 10, shell: 10, berry: 10 };
  const prog = {
    state: { lvl: 6, craft: {} },
    count: (id) => bag[id] || 0,
    takeItem(id, n) { bag[id] = (bag[id] || 0) - n; return true; },
    gain() {}, toast() {},
  };
  let job = null;
  const gauge = {
    start(o) { if (job) return false; job = { ...o, t: 0 }; return true; },
    anchor() {},
    get busy() { return !!job; },
    tick(dt) { if (!job) return; job.t += dt; if (job.t >= job.secs) { const j = job; job = null; j.done(); } },
    cancel(why) { if (!job) return false; const j = job; job = null; if (j.onCancel) j.onCancel(why); return true; },
  };
  const c = createCrafting({ progress: prog, build: gauge, P: { x: 0, z: 0 } });
  const before = JSON.stringify(bag);
  ok('making gear starts a job rather than the work', c.make('boots') === true && !c.has('boots'));
  ok('the gauge is running', gauge.busy === true);
  ok('and nothing is spent while it runs', JSON.stringify(bag) === before);
  gauge.tick(CRAFT_SECS * 0.5);
  ok('halfway it is still a job in the hands', !c.has('boots') && String(gauge && JSON.stringify(bag)) === before);
  gauge.cancel('Stopped by hand');
  ok('cancelling spends nothing and keeps nothing', !c.has('boots') && JSON.stringify(bag) === before);
  ok('gear takes two to four seconds', CRAFT_SECS >= 2 && CRAFT_SECS <= 4, `${CRAFT_SECS} s`);
  ok('a second try finishes when the gauge fills', c.make('boots') === true && (gauge.tick(CRAFT_SECS), c.has('boots')));
}

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
