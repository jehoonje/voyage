// A reason to come back tonight (밤에 오로라가 떠요): somebody new is told once that the aurora comes tonight, and that a
// telescope can be put up then without anything to pay for it. Both are kept: from six in the evening of that day, for a
// day and a night from when they come back, the aurora stands over them on every clear night of the game wherever they
// are (the game's night comes round every sixteen minutes; the sky is held clear for it: main.js), and the telescope is
// free till it is put up. In the save under craft.tonight: { due, until, used } (ms), which an older app leaves as it is.
export const DUE_HOUR = 18, LAST_HOUR = 17, SHOWS_FOR = 24 * 3600e3, NEW_LVL = 10;

/** six in the evening, today or (from five on) tomorrow, by the player's own clock */
export function dueFrom(now) {
  const d = new Date(now), late = d.getHours() >= LAST_HOUR; d.setHours(DUE_HOUR, 0, 0, 0); if (late) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** 'today' | 'tomorrow' | 'later': how the day of `due` is called at `now` */
export function dayOf(due, now) { const a = new Date(due), b = new Date(now); a.setHours(12, 0, 0, 0); b.setHours(12, 0, 0, 0); const n = Math.round((a - b) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'later'; }
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
export function cleanTonight(v) { return v && typeof v === 'object' && num(v.due) ? { due: num(v.due), ...(num(v.until) ? { until: num(v.until) } : {}), ...(v.used ? { used: 1 } : {}) } : null; }
/** two devices': the earlier word given, the later end, used on either */
export function joinTonight(a, b) { const A = cleanTonight(a), B = cleanTonight(b); if (!A || !B) return A || B || undefined; const until = Math.max(A.until || 0, B.until || 0); return { due: Math.min(A.due, B.due), ...(until ? { until } : {}), ...(A.used || B.used ? { used: 1 } : {}) }; }

export function createTonight({ progress, tt, now = () => Date.now(), night = () => false }) {
  const get = () => cleanTonight(progress.state.craft && progress.state.craft.tonight);
  const put = (v) => { if (!progress.state.craft) progress.state.craft = {}; progress.state.craft.tonight = v; progress.touch(); };
  return {
    get state() { return get(); },
    /** the word given, once; false if there is no need of it (they have a telescope, or know the land already) */
    promise() {
      if (get() || progress.state.scope || (progress.state.lvl || 1) > NEW_LVL) return false;
      const t = now(), due = dueFrom(t), today = dayOf(due, t) === 'today'; put({ due });
      progress.toast('Aurora', tt(today ? 'The aurora comes out tonight' : 'The aurora comes out tomorrow night'), tt(today ? 'Come back this evening and you can set up a telescope too' : 'Come back tomorrow evening and you can set up a telescope too'));
      return true;
    },
    /** kept, once they are here after it is due; true at that moment */
    keep() {
      const s = get(), t = now(); if (!s || s.until || t < s.due) return false;
      put({ ...s, until: t + SHOWS_FOR });
      progress.toast('Aurora', tt(night() ? 'The aurora is out, as promised' : 'The aurora comes out as soon as it gets dark'), tt(progress.state.scope ? 'Look up at the sky' : 'You can set up a telescope now, no materials needed · under Make'));
      return true;
    },
    /** a telescope for nothing */
    get free() { const s = get(); return !!(s && s.until && !s.used && !progress.state.scope); },
    spent() { const s = get(); if (s && !s.used) put({ ...s, used: 1 }); },
    /** is it their aurora now (a clear night is all it takes) */
    get on() { const s = get(); return !!(s && s.until && now() < s.until); },
  };
}
