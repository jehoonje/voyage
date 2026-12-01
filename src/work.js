// Making something takes a moment: the work gauge. Gear at the bench, a tent pitched in the grass, a
// raft lashed together at the water — each runs a bar for a few seconds and only then finishes, so a
// build feels done by hand rather than conjured. Walking away (or being moved) throws the work down
// and nothing is paid for half a thing.
//
//   const work = createWork({ progress });
//   work.start({ label: 'Pitching the tent', secs: 2.6, done: place });  // → false if already busy
//   work.anchor(P.x, P.z);            // where the feet were: a step away from it cancels
//   work.update(dt, P);               // per frame, from the game loop
//   work.cancel('Moved away');        // the player's own cancel button, a jump, a dive
//
// The gauge is #work in index.html: a label and a bar that fills.
import { t as tt } from './i18n.js';

export const CANCEL_MOVE = 0.9; // metres from where the hands started

export function createWork({ progress, rate = 1 } = {}) {
  const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  let job = null; // { label, dur, t, done, onCancel, x, z }

  function show(on) { const el = $('work'); if (el) el.hidden = !on; }
  function paint(frac) {
    const bar = $('workBar');
    if (bar) { bar.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`; }
    const el = $('work');
    if (el) el.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
  }
  function label(text) { const el = $('workLabel'); if (el) el.textContent = text; }

  function finish(silent) {
    const j = job;
    job = null;
    show(false); paint(0);
    if (!silent && j.done) j.done();
  }

  return {
    get busy() { return !!job; },
    get label() { return job ? job.label : ''; },
    get fraction() { return job ? Math.min(1, job.t / job.dur) : 0; },

    /** begin a piece of work; false when the hands are already full */
    start({ label: text = tt('Working…'), secs = 2.5, done = null, onCancel = null, compact = false } = {}) {
      if (job) return false;
      job = { label: text, dur: Math.max(0.5, secs), t: 0, done, onCancel, x: null, z: null };
      const el = $('work'); if (el) el.classList.toggle('mini', !!compact); // a small chip beside the buttons, not a box mid-screen
      label(text); show(true); paint(0);
      return true;
    },

    /** remember where the feet were when it began */
    anchor(x, z) { if (job) { job.x = x; job.z = z; } },

    /** stop the work: nothing is completed and the cancel handler hears why */
    cancel(why = 'Stopped') {
      if (!job) return false;
      const j = job;
      job = null;
      show(false); paint(0);
      if (j.onCancel) j.onCancel(why);
      if (progress && progress.toast && why) progress.toast('Stopped', j.label, tt(why));
      return true;
    },

    /** per frame: fill the bar, and throw the work down if the walker has wandered off */
    update(dt, P) {
      if (!job) return;
      if (P && job.x !== null && Math.hypot(P.x - job.x, P.z - job.z) > CANCEL_MOVE) {
        return this.cancel('You walked away from it');
      }
      job.t += dt * rate;
      paint(job.t / job.dur);
      if (job.t >= job.dur) finish();
    },
  };
}
