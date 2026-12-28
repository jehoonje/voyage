// Headless checks for the Gemini question (src/aiConsent.js): nothing is sent without a yes, and the answer lasts.
//
//   node tools/ai-consent-test.mjs
import { readFileSync } from 'node:fs';
import { createAiConsent, AI_ASK } from '../src/aiConsent.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

// a stand-in for the accounts on the server
const users = { a: {}, b: {} }; let me = 'a', down = false, t = 1000;
const auth = {
  async getUser() { if (down) throw new Error('offline'); return { data: { user: { id: me, user_metadata: { ...users[me] } } } }; },
  async updateUser({ data }) { if (down) return { error: new Error('offline') }; Object.assign(users[me], data); return { error: null }; },
};
const mk = () => createAiConsent({ auth, uid: () => me, now: () => ++t });

let c = mk();
await c.load();
ok('not asked yet: no answer, and not allowed', c.answer === null && c.ok === false);
down = true;
ok('a yes that could not be kept does not count', (await c.set(true)) === false && c.ok === false && c.answer === null);
down = false;
ok('a yes is kept with the account', (await c.set(true)) === true && c.ok && users.a.echo_ai.ok === true && users.a.echo_ai.v === AI_ASK);
ok('only the answer, the version and the time are kept', Object.keys(users.a.echo_ai).sort().join() === 'at,ok,v');
c = mk(); ok('after a reload it still stands', c.ok);
mem.clear(); c = mk(); ok('a new device does not know yet', c.answer === null); await c.load(); ok('and learns it from the account', c.ok);
down = true; await c.set(false);
ok('off counts at once, even offline', c.ok === false && c.answer === false && users.a.echo_ai.ok === true);
down = false; c = mk(); await c.load();
ok('and goes up the next time', c.answer === false && users.a.echo_ai.ok === false);
await c.set(true); users.a.echo_ai = { ok: false, v: AI_ASK, at: ++t + 50 };
c = mk(); await c.load(); ok('turned off on another device: off here too', c.answer === false);
me = 'b'; ok('another account on this device is asked for itself', c.answer === null); await c.load(); ok('(still)', c.answer === null);
users.b.echo_ai = { ok: true, v: AI_ASK - 1, at: 5 }; await c.load(); ok('a yes to an older question is asked again', c.answer === null);
me = null; ok('a guest: never', c.answer === null && !c.ok && (await c.set(true)) === false && (await c.ask()) === false);

// the journal, for real: asked first, and written only after a yes
{
  const { createDiary } = await import('../src/diary.js');
  for (const [name, says, want] of [['after a yes the journal is written', true, 1], ['after a no it is not', false, 0], ['nor if there is nobody to ask', null, 0]]) {
    let sent = 0, asked = 0;
    const d = createDiary({ P: { x: 0, z: 0 }, progress: { areaKm2: () => 1, state: { lvl: 3 } }, tt: (x) => x, canAsk: () => true,
      consent: says === null ? null : { ask: async () => { asked++; return says; } }, db: { diary: async () => { sent++; return null; } } });
    await d.writeNow();
    ok(name, sent === want && asked === (says === null ? 0 : 1), `sent ${sent}`);
  }
}

// where it is asked for
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const muse = src('supabase/functions/muse/index.ts');
ok('the server asks the same question', new RegExp(`const AI_ASK = ${AI_ASK};`).test(muse));
ok('the server writes no journal without a yes', /act === 'diary'\) \{\s*if \(!consent\) return/.test(muse));
ok('the server reads no note without a yes', /may \} = consent \? await admin\.rpc\('ai_take', \{ uid, what: 'bottle'/.test(muse) && /if \(may\) vet = await gemini\(BOTTLE/.test(muse));
ok('a bottle goes through the muse only with a yes', /if \(ai\) try \{\s*const \{ data, error \} = await supabase\.functions\.invoke\('muse', \{ body: \{ act: 'bottle'/.test(src('src/worlddb.js')) && /ai: !!consent && consent\.ok/.test(src('src/bottles.js')));
ok('a journal is asked for only with a yes', /if \(!consent \|\| !\(await consent\.ask\(\)\)\) return;[\s\S]*await db\.diary\(/.test(src('src/diary.js')));
const ko = src('src/i18n/ko.js');
const said = [...src('src/aiConsent.js').matchAll(/\btt\((['"])(.*?)\1\)|\['([^']+)', (['"])(.*?)\4\]/g)].flatMap((m) => [m[2], m[3], m[5]]).filter(Boolean);
ok('every line of it is in Korean too', said.length >= 15 && said.every((s) => ko.includes(`'${s.replace(/'/g, "\\'")}':`) || ko.includes(`"${s}":`)), `${said.length}`);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
