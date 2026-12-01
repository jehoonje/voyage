// Headless checks for the work gauge (src/work.js): a build fills for its seconds and only then
// finishes, one job at a time, and walking away throws it down without finishing anything.
//
//   node tools/work-test.mjs
import { createWork, CANCEL_MOVE } from '../src/work.js';

/* ---------- a DOM with the gauge's four elements ---------- */
const els = new Map();
function makeEl(id) {
  return {
    id, hidden: true, textContent: '', style: {},
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {}, classList: { toggle() {}, add() {}, remove() {} },
  };
}
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); } };
const $ = (id) => document.getElementById(id);

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const toasts = [];
const progress = { toast(k, t, x) { toasts.push([k, t, x]); } };

/* ---------- 1. a job runs its seconds and finishes once ---------- */
{
  const work = createWork({ progress });
  let done = 0, cancelled = 0;
  ok('nothing is being made yet', work.busy === false && $('work').hidden === true);
  ok('a job starts', work.start({ label: 'Pitching the tent', secs: 2.6, done: () => done++, onCancel: () => cancelled++ }) === true);
  ok('the gauge is shown with its label', $('work').hidden === false && $('workLabel').textContent === 'Pitching the tent');
  ok('and starts empty', $('workBar').style.width === '0%', $('workBar').style.width);

  work.update(1.3, null);
  ok('halfway, the bar is half full', work.fraction > 0.49 && work.fraction < 0.51, $('workBar').style.width);
  ok('and nothing is finished yet', done === 0);

  ok('a second job cannot start while the hands are full', work.start({ label: 'Another' }) === false);
  ok('and the first is untouched', work.label === 'Pitching the tent');

  work.update(1.4, null);
  ok('when the time is up it finishes', done === 1 && work.busy === false);
  ok('the gauge goes away', $('work').hidden === true);
  ok('and no cancel is reported', cancelled === 0);
  work.update(1, null);
  ok('and it does not finish twice', done === 1);
}

/* ---------- 2. a cancel finishes nothing ---------- */
{
  const work = createWork({ progress });
  let done = 0, why = '';
  work.start({ label: 'Lashing the raft together', secs: 3.2, done: () => done++, onCancel: (w) => { why = w; } });
  work.update(1, null);
  ok('cancelling while the hands are full works', work.cancel('Stopped by hand') === true);
  ok('the job never completes', done === 0 && work.busy === false);
  ok('the cancel handler hears why', why === 'Stopped by hand');
  ok('the gauge is gone', $('work').hidden === true && $('workBar').style.width === '0%');
  ok('and a cancel with nothing in hand does nothing', work.cancel() === false);
}

/* ---------- 3. walking away throws the work down ---------- */
{
  const work = createWork({ progress });
  let done = 0, why = '';
  toasts.length = 0;
  work.start({ label: 'Pitching the tent', secs: 2.6, done: () => done++ });
  const P = { x: 10, z: 10 };
  work.anchor(P.x, P.z);
  P.x += CANCEL_MOVE * 0.5;
  work.update(0.5, P);
  ok('a step or two is fine', work.busy === true && done === 0, P.x.toFixed(2));
  P.x += CANCEL_MOVE; // now well away from where the hands started
  work.update(0.1, P);
  ok('walking off ends the job', work.busy === false && done === 0);
  ok('and the player is told', toasts.some(([k, , x]) => k === 'Stopped' && /walked away/.test(x || '')), JSON.stringify(toasts[toasts.length - 1]));
}

/* ---------- 4. the gauge never runs a token instant ---------- */
{
  const work = createWork({ progress });
  work.start({ label: 'Quick', secs: 0.01 });
  ok('a too-short job still takes a moment', work.fraction < 0.2, `dur ${(0.5).toFixed(2)} s at best`);
  work.update(0.6, null);
  ok('and finishes', work.busy === false);
}

console.log(failed === 0 ? '\nwork gauge checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
