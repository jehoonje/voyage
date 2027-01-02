// The time attack board (기록판): the best three laps of everyone signed in, kept in Supabase (public.racer_times: supabase/migrations/20270101_racer_times.sql),
// and one's own on this device. Without the table, offline, or as a guest, the board says it could not be had, and shows one's own run among the crew's.
import { supabase } from '../supabase.js';
import { SHIP } from './ships.js';
import { shown } from '../clean.js';
import { mapOf } from './maps.js';

export const LEAST = 105e3; // (nobody is that quick: three laps of it at the top speed of the quickest craft, all the way)
/** three of the crew's times on a map, so that there is always somebody to beat: a hard one, a fair one, a gentle one. Marked as theirs (AI) on the board */
const CREW = { other: [145230, 155480, 169320], meadow: [138980, 149260, 162700], tide: [137620, 148090, 161350], red: [135710, 145380, 158940], swell: [138440, 148730, 162080], canopy: [137560, 147210, 160490], cinder: [142170, 152640, 166310] }, crewOn = (map) => [['NOVA', 'echo1'], ['Bolt', 'triplex'], ['Ada', 'gemini']].map(([name, ship], i) => ({ name, ship, ms: (CREW[map] || CREW.other)[i], crew: true }));
export const CREW_TIMES = crewOn('other');
const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('late')), ms))]);
/** one's best on a map sent up; true if it is there (or a better one was) */
export async function submit({ name, ms, ship }, map) {
  if (!(ms >= LEAST)) return false; try { const { data } = await supabase.auth.getSession(); if (!data?.session) return false; const { error } = await wait(supabase.from('racer_times').upsert({ user_id: data.session.user.id, course: mapOf(map).no, name, ms: Math.round(ms), ship }, { onConflict: 'user_id,course' }), 6000); return !error; } catch { return false; }
}
/** the quickest on a map: { rows: [{ name, ms, ship, me }], online, signed (in: one's own time goes up) } */
export async function top(n = 50, map) {
  try { const { data: s } = await supabase.auth.getSession(), uid = s?.session?.user?.id; const { data, error } = await wait(supabase.from('racer_times').select('user_id,name,ms,ship').eq('course', mapOf(map).no).order('ms').limit(n), 6000); if (error) return { rows: [], online: false, signed: !!uid };
    return { rows: (data || []).filter((r) => Number.isFinite(r.ms) && r.ms >= LEAST && Object.hasOwn(SHIP, r.ship)).map((r) => ({ name: shown(String(r.name).slice(0, 16), '···'), ms: r.ms, ship: r.ship, me: !!uid && r.user_id === uid })), online: true, signed: !!uid }; } catch { return { rows: [], online: false }; }
}
/** the board as it is shown: everyone's, the crew's in among them, and mine ({ name, ms, ship } or null), which is never on it twice */
export function board(rows, mine, n = 10, map = 'other') {
  const l = rows.filter((r) => !r.me).concat(crewOn(map)); const was = rows.find((r) => r.me), me = mine && (!was || mine.ms <= was.ms) ? mine : was; if (me && me.ms) l.push({ ...me, me: true }); l.sort((a, b) => a.ms - b.ms); l.forEach((r, i) => { r.rank = i + 1; });
  const out = l.slice(0, n), at = l.find((r) => r.me); if (at && at.rank > n) out.push(at); return out;
}
