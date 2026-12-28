// The shared, lasting parts of the world in Supabase: campfires (camps), signposts, and who found
// each region first. Anyone can read them; only signed-in players can add their own (row-level
// security enforces that). Guests and the offline test mode simply keep things to themselves.
import { supabase } from './supabase.js';
import { store } from './store.js';
import { serverNow } from './clock.js';

const NEAR = 700; // metres around the player to load

export function createWorldDB({ offline = false } = {}) {
  const canWrite = () => !offline && store.mode === 'account' && !!store.uid;
  const firstCache = new Map(); // region → name | null
  let loadedAt = null;

  const fireRow = (r) => ({ id: r.id, x: r.x, y: r.y, z: r.z, owner: r.owner, ownerName: r.owner_name, mine: r.owner === store.uid, litUntil: Date.parse(r.lit_until) });
  const signRow = (r) => ({ id: r.id, owner: r.owner, x: r.x, y: r.y, z: r.z, face: r.face, text: r.text, ownerName: r.owner_name, mine: r.owner === store.uid });
  const homeRow = (r) => ({ kind: r.kind, x: r.x, z: r.z, face: r.face, tier: r.tier, stage: r.stage, shape: r.shape, done: r.done, name: r.owner_name, owner: r.owner, mine: !!store.uid && r.owner === store.uid });
  const HOMES_MAX = 200;

  return {
    get canWrite() { return canWrite(); },
    /** fires, signs and homes around a point; skipped if we loaded nearby recently.
     *  { fires, signs, homes, box: [x, z, half], full } (full: every home in the box came back) */
    async nearby(x, z, force = false) {
      if (offline) return null;
      if (!force && loadedAt && Math.hypot(loadedAt[0] - x, loadedAt[1] - z) < NEAR / 3) return null;
      loadedAt = [x, z];
      const box = (q) => q.gte('x', x - NEAR).lte('x', x + NEAR).gte('z', z - NEAR).lte('z', z + NEAR);
      try {
        const [f, s, h] = await Promise.all([
          box(supabase.from('campfires').select('id,x,y,z,owner,owner_name,lit_until')).limit(200),
          box(supabase.from('signposts').select('id,x,y,z,face,text,owner,owner_name')).limit(200),
          box(supabase.from('homes').select('kind,x,z,face,tier,stage,shape,done,owner,owner_name')).limit(HOMES_MAX),
        ]);
        const homes = h.error ? null : (h.data || []).map(homeRow);
        return { fires: (f.data || []).map(fireRow), signs: (s.data || []).map(signRow), homes, box: [x, z, NEAR], full: !!homes && homes.length < HOMES_MAX };
      } catch { return null; }
    },
    /* ---- homes: your house and igloo (one of each), for everyone to see ---- */
    /** put it there, or bring it up to date; { ok } or { ok: false, why } ('another home is too close', …) */
    async saveHome(kind, rec, name) {
      if (!canWrite()) return { ok: false, why: 'offline' };
      try {
        const { error } = await supabase.from('homes').upsert({
          kind, x: rec.x, z: rec.z, face: rec.face, tier: rec.tier || 1, stage: rec.stage || 0, shape: rec.shape || '0', done: !!rec.done, owner_name: String(name || '').slice(0, 24) || 'Explorer',
        }, { onConflict: 'owner,kind' });
        return error ? { ok: false, why: error.message || '' } : { ok: true };
      } catch { return { ok: false, why: 'network' }; }
    },
    async removeHome(kind) {
      if (!canWrite()) return false;
      try { const { error } = await supabase.from('homes').delete().eq('owner', store.uid).eq('kind', kind); return !error; } catch { return false; }
    },
    /** your own, as the server has them: [{ kind, x, z, …, at (ms, last changed) }] (null if it couldn't be asked) */
    async myHomes() {
      if (!canWrite()) return null;
      try {
        const { data, error } = await supabase.from('homes').select('kind,x,z,face,tier,stage,shape,done,owner,owner_name,updated_at').eq('owner', store.uid);
        return error ? null : (data || []).map((r) => ({ ...homeRow(r), at: Date.parse(r.updated_at) }));
      } catch { return null; }
    },
    /** is there anyone's home overlapping a plot here? (a last check before claiming one: the cached rows may be old) */
    async homesNear(x, z, r = 15) {
      if (offline) return [];
      try {
        const { data, error } = await supabase.from('homes').select('kind,x,z,face,tier,stage,shape,done,owner,owner_name')
          .gte('x', x - r).lte('x', x + r).gte('z', z - r).lte('z', z + r).limit(20);
        return error ? null : (data || []).map(homeRow);
      } catch { return null; }
    },
    /** your own camps anywhere in the world (travel targets) */
    async myCamps() {
      if (!canWrite()) return [];
      const { data } = await supabase.from('campfires').select('id,x,y,z,owner,owner_name,lit_until').eq('owner', store.uid).order('created_at', { ascending: false });
      return (data || []).map(fireRow);
    },
    async makeFire({ x, y, z, name, litUntil }) {
      if (!canWrite()) return null;
      const { data, error } = await supabase.from('campfires').insert({ x, y, z, owner_name: name, lit_until: new Date(litUntil).toISOString() }).select('id').single();
      return error ? null : data.id;
    },
    async setLit(id, litUntil) {
      if (!canWrite() || !id) return;
      await supabase.from('campfires').update({ lit_until: new Date(litUntil).toISOString() }).eq('id', id);
    },
    async putSign({ x, y, z, face, text, name }) {
      if (!canWrite()) return null;
      const { data, error } = await supabase.from('signposts').insert({ x, y, z, face, text, owner_name: name }).select('id').single();
      return error ? null : data.id;
    },
    async removeSign(id) { if (canWrite()) await supabase.from('signposts').delete().eq('id', id); },
    /* ---- message bottles: waiting on a shore near (x, z) (not your own), set one afloat, open one ---- */
    async bottlesNear(x, z) {
      if (offline) return [];
      try {
        const { data } = await supabase.from('bottles').select('id,x,z,owner,owner_name').is('opened_at', null)
          .gte('x', x - NEAR).lte('x', x + NEAR).gte('z', z - NEAR).lte('z', z + NEAR).limit(60);
        return (data || []).filter((r) => !store.uid || r.owner !== store.uid).map((r) => ({ id: r.id, x: r.x, z: r.z, from: r.owner_name || '', owner: r.owner || null }));
      } catch { return []; }
    },
    /** { ok } — through the muse if they said yes to Gemini (ai; aiConsent.js): the sea reads it, kind notes go in both
     *  languages, and it writes back. Without a yes, or if the muse can't be reached, straight in as written. { ok: false, why: 'words' } when the sea won't take its words */
    async floatBottle({ x, z, name, message, lang = 'en', ai = false }) {
      if (!canWrite()) return { ok: false };
      if (ai) try {
        const { data, error } = await supabase.functions.invoke('muse', { body: { act: 'bottle', x, z, name, message, lang } });
        if (!error && data && (data.ok === true || data.why === 'words')) return data; // (any other trouble: straight in, as before)
      } catch { /* the muse isn't there: as before */ }
      try { const { error } = await supabase.from('bottles').insert({ x, z, owner_name: name, message: message || null }); return { ok: !error }; } catch { return { ok: false }; }
    },
    /** the sea's replies to your bottles that have washed up by now: [{ id }] (their words come when opened) */
    async seaReplies() {
      if (!canWrite()) return [];
      try {
        const { data } = await supabase.from('sea_replies').select('id').is('read_at', null).lte('ready_at', new Date(serverNow()).toISOString()).limit(3);
        return data || [];
      } catch { return []; }
    },
    async readSeaReply(id) {
      try { const { data, error } = await supabase.rpc('read_sea_reply', { rid: id }); return error ? null : data; } catch { return null; }
    },
    /** a few lines of today's journal from the muse (Gemini), or null (asked only with their yes: diary.js) */
    async diary(stats, lang = 'en') {
      if (!canWrite()) return null;
      try { const { data, error } = await supabase.functions.invoke('muse', { body: { act: 'diary', stats, lang } }); return !error && data && data.text ? data.text : null; } catch { return null; }
    },
    /** { ok: true, from, message } if you are the one who opens it; { ok: false } if someone got there first; null offline */
    async claimBottle(id) {
      if (offline) return null;
      try {
        // (with the note in both languages where the sea translated it; the older call if this one isn't there yet)
        let { data, error } = await supabase.rpc('claim_bottle2', { bid: id });
        if (error && /claim_bottle2/.test(error.message || '')) ({ data, error } = await supabase.rpc('claim_bottle', { bid: id }));
        if (error) return null;
        return data && data.length ? { ok: true, from: data[0].owner_name || '', message: data[0].message || '', ko: data[0].message_ko || '', en: data[0].message_en || '' } : { ok: false };
      } catch { return null; }
    },
    /* ---- visits: every start of the game counts once; how many today (Korean time) ---- */
    async countVisit() {
      if (offline) return null;
      try { const { data, error } = await supabase.rpc('count_visit'); return error ? null : data; } catch { return null; }
    },
    async visitsToday() {
      if (offline) return null;
      try {
        const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
        const { data } = await supabase.from('daily_visits').select('count').eq('day', day).maybeSingle();
        return data ? data.count : 0;
      } catch { return null; }
    },
    /* ---- the feedback box: anyone sends (read from the dashboard for now) ---- */
    async sendFeedback({ kind, body, name, lvl }) {
      if (offline) return true;
      try { const { error } = await supabase.from('feedback').insert({ kind, body, name: name || null, lvl: lvl ?? null }); return !error; } catch { return false; }
    },
    /**
     * try to be the first to a region; returns { first: true } if you were,
     * { first: false, name } if someone else got there first, or null if unknown
     */
    async claimFirst(region, name) {
      if (offline) return null;
      if (firstCache.has(region)) { const n = firstCache.get(region); return n ? { first: false, name: n } : null; }
      try {
        if (canWrite()) {
          const { error } = await supabase.from('region_firsts').insert({ region, name });
          if (!error) { firstCache.set(region, name); return { first: true }; }
        }
        const { data } = await supabase.from('region_firsts').select('name,user_id').eq('region', region).maybeSingle();
        const n = data ? data.name : null;
        firstCache.set(region, n);
        if (data && data.user_id === store.uid) return { first: true, again: true };
        return n ? { first: false, name: n } : null;
      } catch { return null; }
    },
    /* ---- beacons (beacons.js): lit for a day, for everyone ---- */
    /** every beacon lit in the last day: [{ key, x, z, name, at, mine }] (null if it couldn't be asked) */
    async loadBeacons(hours = 24) {
      if (offline) return null;
      try {
        const since = new Date(serverNow() - hours * 3600e3).toISOString();
        const { data, error } = await supabase.from('beacons').select('key,x,z,lit_name,lit_at,lit_by').gt('lit_at', since).limit(800);
        if (error) return null;
        return (data || []).map((r) => ({ key: r.key, x: r.x, z: r.z, name: r.lit_name, at: Date.parse(r.lit_at), mine: !!store.uid && r.lit_by === store.uid }));
      } catch { return null; }
    },
    /** light one: { ok: true }, or { ok: false, name, at } if it is burning (someone was first), or { ok: false } */
    async lightBeacon(site, name) {
      if (!canWrite()) return { ok: false };
      try {
        const { error } = await supabase.from('beacons').upsert({ key: site.key, x: site.x, z: site.z, lit_name: String(name || '').slice(0, 24) || 'Explorer' }, { onConflict: 'key' });
        if (!error) return { ok: true };
        const { data } = await supabase.from('beacons').select('lit_name,lit_at').eq('key', site.key).maybeSingle();
        return data ? { ok: false, name: data.lit_name, at: Date.parse(data.lit_at) } : { ok: false };
      } catch { return { ok: false }; }
    },
    /** the museum (museum.js): its records ({ key, kind, size, name, at, mine }) and its newest letters */
    async loadMuseum() {
      if (offline) return null;
      try {
        const [a, b] = await Promise.all([
          supabase.from('museum_records').select('key,kind,size,given_name,given_at,given_by').limit(80),
          supabase.from('museum_letters').select('id,from_name,note,given_name,given_at,given_by').order('given_at', { ascending: false }).limit(8),
        ]);
        if (a.error || b.error) return null;
        return {
          records: (a.data || []).map((r) => ({ key: r.key, kind: r.kind, size: r.size, name: r.given_name, at: Date.parse(r.given_at), mine: !!store.uid && r.given_by === store.uid })),
          letters: (b.data || []).map((r) => ({ id: r.id, from: r.from_name, note: r.note, name: r.given_name, at: Date.parse(r.given_at), mine: !!store.uid && r.given_by === store.uid })),
        };
      } catch { return null; }
    },
    /** give a record or a relic: { ok: true }, or { ok: false, name, size } (someone's is bigger, or was first) */
    async giveToMuseum(key, size, name) {
      if (!canWrite()) return { ok: false };
      try {
        const { error } = await supabase.from('museum_records').upsert({ key, kind: key.split(':')[0], size, given_name: String(name || '').slice(0, 24) || 'Explorer' }, { onConflict: 'key' });
        if (!error) return { ok: true };
        const { data } = await supabase.from('museum_records').select('size,given_name').eq('key', key).maybeSingle();
        return data ? { ok: false, name: data.given_name, size: data.size } : { ok: false };
      } catch { return { ok: false }; }
    },
    /** hang a letter on the museum's wall */
    async giveLetter(letter, name) {
      if (!canWrite()) return { ok: false };
      try {
        const { error } = await supabase.from('museum_letters').insert({ from_name: String(letter.from || '').slice(0, 24) || '?', note: String(letter.note || '').slice(0, 400), given_name: String(name || '').slice(0, 24) || 'Explorer' });
        return { ok: !error };
      } catch { return { ok: false }; }
    },
    /** who found a region first (cached), for the map and the place label */
    firstOf(region) { return firstCache.get(region) || null; },
    now: serverNow,
  };
}
