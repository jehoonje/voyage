// The time attack board (기록판): the best three laps of everyone signed in, kept in Supabase (public.racer_times: supabase/migrations/20270101_racer_times.sql),
// and one's own on this device. Without the table, offline, or as a guest, the board is one's own run among the crew's.
import { supabase } from '../supabase.js';
import { SHIP } from './ships.js';
import { shown } from '../clean.js';

export const COURSE = 1, LEAST = 105e3; // (nobody is that quick: three laps of it at the top speed of the quickest craft, all the way)
/** the crew's own times, so that there is always somebody to beat. Marked as the crew's on the board */
export const CREW_TIMES = [['NOVA', 'echo1', 145230], ['Kestrel', 'tear', 148910], ['Bolt', 'triplex', 151480], ['Mosswood', 'spore', 154060], ['Tick-Tock', 'glass', 157750], ['Ada', 'gemini', 161320], ['Ro-Ro', 'cask', 165900], ['Dot', 'sine', 171440], ['Gramps', 'meander', 179860]].map(([name, ship, ms]) => ({ name, ship, ms, crew: true }));
const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('late')), ms))]);
/** one's best sent up; true if it is there (or a better one was) */
export async function submit({ name, ms, ship }) {
  if (!(ms >= LEAST)) return false; try { const { data } = await supabase.auth.getSession(); if (!data?.session) return false; const { error } = await wait(supabase.from('racer_times').upsert({ user_id: data.session.user.id, course: COURSE, name, ms: Math.round(ms), ship }, { onConflict: 'user_id,course' }), 6000); return !error; } catch { return false; }
}
/** the quickest: { rows: [{ name, ms, ship, me }], online } */
export async function top(n = 50) {
  try { const { data: s } = await supabase.auth.getSession(), uid = s?.session?.user?.id; const { data, error } = await wait(supabase.from('racer_times').select('user_id,name,ms,ship').eq('course', COURSE).order('ms').limit(n), 6000); if (error) return { rows: [], online: false };
    return { rows: (data || []).filter((r) => Number.isFinite(r.ms) && r.ms >= LEAST && Object.hasOwn(SHIP, r.ship)).map((r) => ({ name: shown(String(r.name).slice(0, 16), '···'), ms: r.ms, ship: r.ship, me: !!uid && r.user_id === uid })), online: true }; } catch { return { rows: [], online: false }; }
}
/** the board as it is shown: everyone's, the crew's in among them, and mine ({ name, ms, ship } or null), which is never on it twice */
export function board(rows, mine, n = 10) {
  const l = rows.filter((r) => !r.me).concat(CREW_TIMES); const was = rows.find((r) => r.me), me = mine && (!was || mine.ms <= was.ms) ? mine : was; if (me && me.ms) l.push({ ...me, me: true }); l.sort((a, b) => a.ms - b.ms); l.forEach((r, i) => { r.rank = i + 1; });
  const out = l.slice(0, n), at = l.find((r) => r.me); if (at && at.rank > n) out.push(at); return out;
}
