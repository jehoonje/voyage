// May the game use Gemini for you? Asked once, before the first bottle you set afloat or the first journal entry: what
// goes to Google, why, where and for how long, and that you are 18 or older. Only a yes sends anything; with a no your
// bottles go as you wrote them (no translation, no reply from the sea) and no journal is written. Changed any time in
// Settings › My info.
//
// The answer is kept with the account (its user metadata, `echo_ai`), so it holds on every device and the muse
// (supabase/functions/muse) checks it too. A copy on this device: a no counts here at once, even offline, and goes up
// when it can. A yes counts only once it is kept.
export const AI_ASK = 1;  // the question's version: raise it when what is sent, or to whom, changes, and everyone is asked again
const KEY = 'echo-ai';    // this device's copy: { uid, ok, v, at, up }

const valid = (a) => !!a && typeof a === 'object' && typeof a.ok === 'boolean' && a.v === AI_ASK && a.at > 0;

/** auth: supabase.auth · uid(): the signed-in account, or null · links(el): makes links work inside the app */
export function createAiConsent({ auth, uid = () => null, tt = (s) => s, onChange = () => {}, links = () => {}, now = () => Date.now() }) {
  const doc = typeof document !== 'undefined' ? document : null;
  let mine = null, forUid = null, el = null, waiting = null, busy = false;

  const local = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || 'null'); return a && a.uid === uid() && valid(a) ? a : null; } catch { return null; } };
  const keep = (a, up) => { mine = a; forUid = uid(); try { localStorage.setItem(KEY, JSON.stringify({ uid: uid(), ...a, up })); } catch { /* not kept here */ } };
  const plain = ({ ok, v, at }) => ({ ok, v, at });
  async function push(a) {
    try { const { error } = await auth.updateUser({ data: { echo_ai: plain(a) } }); return !error; } catch { return false; }
  }
  const current = () => { if (forUid !== uid()) { forUid = uid(); mine = local(); } return uid() ? mine : null; };

  const api = {
    /** true (yes) · false (no) · null (not asked yet, or a guest) */
    get answer() { const a = current(); return a ? a.ok : null; },
    /** may this account's words go to Gemini? */
    get ok() { return api.answer === true; },
    get open() { return !!el && !el.hidden; },
    /** the account's own answer, read as it signs in: the newest of the two counts, and one still owed goes up */
    async load() {
      const id = uid(); if (!id) return;
      const here = local();
      let there = null;
      try { const { data } = await auth.getUser(); if (data && data.user && data.user.id === id) there = (data.user.user_metadata || {}).echo_ai; } catch { /* offline: this device's copy */ }
      if (uid() !== id) return;
      if (valid(there) && (!here || there.at >= here.at)) keep(plain(there), true);
      else if (here) { if (!here.up && await push(here)) keep(plain(here), true); }
      onChange();
    },
    /** yes or no; false if a yes couldn't be kept (then it doesn't count) */
    async set(yes) {
      if (!uid()) return false;
      const a = { ok: !!yes, v: AI_ASK, at: now() };
      if (!yes) keep(a, false); // (at once: nothing more goes from here)
      const up = await push(a);
      if (up) keep(a, true);
      onChange();
      return up;
    },
    /** the question, if it hasn't been answered; resolves to the answer */
    async ask({ again = false } = {}) {
      if (!uid() || !doc) return false;
      if (!again && api.answer !== null) return api.ok;
      if (waiting) return waiting;
      waiting = new Promise((done) => show((v) => { waiting = null; done(v); }));
      return waiting;
    },
    /** the question as it looks (?aiask): nothing is kept or sent */
    preview() { if (doc && !waiting) show(() => {}, true); },
  };

  function show(done, dry = false) {
    if (!el) {
      el = doc.createElement('div'); el.id = 'aiAsk'; el.className = 'ask'; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'aiAskH');
      el.innerHTML = `<div class="ask-box"><h2 id="aiAskH"></h2><p class="ai-lead"></p><dl></dl><a href="/privacy/#ai" target="_blank" rel="noopener"></a>
        <label class="au-age"><input type="checkbox"><i aria-hidden="true"></i><span></span></label><small class="ai-err" role="alert"></small>
        <div class="ask-row"><button type="button" class="go ghost ai-no"></button><button type="button" class="go ai-yes"></button></div></div>`;
      doc.body.appendChild(el);
      links(el);
      el.addEventListener('keydown', (e) => e.stopPropagation()); // (not walking)
    }
    const q = (s) => el.querySelector(s), age = q('input'), yes = q('.ai-yes'), no = q('.ai-no'), err = q('.ai-err');
    q('h2').textContent = tt('May Echo use Gemini?');
    q('.ai-lead').textContent = tt("Google's AI, Gemini, checks and translates your message bottles, writes the sea's reply, and writes your daily journal.");
    q('dl').replaceChildren(...[
      ['What is sent', "The note in your bottle, and the day's log for the journal (how far you walked, places, fish, rides, weather, level). Not your nickname or email."],
      ['To whom', 'Google LLC (googlekrsupport@google.com), in the US and other countries where Google has facilities'],
      ['When', 'Over an encrypted connection, when you set a bottle afloat and when a journal is written after a rest'],
      ['Kept for', 'Google keeps it for 55 days, to stop misuse and meet the law. It is not used to improve its products.'],
      ['If you say no', 'Bottles go as you wrote them, with no translation or reply, and no journal is written. Everything else is the same.'],
    ].flatMap(([k, v]) => { const a = doc.createElement('dt'), b = doc.createElement('dd'); a.textContent = tt(k); b.textContent = tt(v); return [a, b]; }));
    q('a').textContent = tt('Read the privacy policy');
    q('label span').textContent = tt('I am 18 or older');
    no.textContent = tt("Don't agree"); yes.textContent = tt('Agree');
    age.checked = false; yes.disabled = true; no.disabled = false; busy = false; err.textContent = '';
    age.onchange = () => { yes.disabled = busy || !age.checked; };
    const answer = async (v) => {
      if (busy || (v && !age.checked)) return;
      busy = true; yes.disabled = no.disabled = true; err.textContent = '';
      const kept = dry || await api.set(v);
      busy = false;
      if (v && !kept) { yes.disabled = !age.checked; no.disabled = false; err.textContent = tt("Couldn't save your answer · try again"); return; }
      el.hidden = true; done(v);
    };
    no.onclick = () => answer(false);
    yes.onclick = () => answer(true);
    el.hidden = false; el.querySelector('.ask-box').scrollTop = 0;
  }
  return api;
}
