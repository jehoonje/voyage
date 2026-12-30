// Start-card sign-in: Apple, Google, Kakao, or email + password, or a guest run kept on this device. (In the iOS app the
// Apple / Google / Kakao buttons go through native.js: Apple's own sheet and the system browser.)
// Calls onReady({ mode, name }) once the player is signed in (or chose guest) and their save is loaded.
import { supabase, SUPABASE_URL } from './supabase.js';
import { store } from './store.js';
import { t as tt, lang } from './i18n.js';
import { isApp, appSignIn, appLinks, appBusy } from './native.js';
import { wait } from './wait.js';

const $ = (id) => document.getElementById(id);
const here = () => location.origin + location.pathname; // OAuth and email links come back to this page

/** plain-English versions of the errors people actually hit */
function explain(err) {
  const m = (err && err.message) || String(err);
  if (/invalid login credentials/i.test(m)) return tt('Wrong email or password.');
  if (/email not confirmed/i.test(m)) return tt('Confirm your email first. Check your inbox for the link.');
  if (/already registered|already been registered/i.test(m)) return tt('That email already has an account. Sign in instead.');
  if (/password should be at least/i.test(m)) return tt('Use a password of at least 8 characters.');
  if (/rate limit|too many/i.test(m)) return tt('Too many tries. Wait a minute and try again.');
  if (/failed to fetch|network/i.test(m)) return tt("Can't reach the server. Check your connection.");
  return m;
}

function displayName(user) {
  const md = user.user_metadata || {};
  const name = md.full_name || md.name || md.nickname || md.preferred_username || user.email || tt('Explorer');
  const via = tt({ apple: 'Apple', google: 'Google', kakao: 'Kakao', email: 'email' }[user.app_metadata?.provider] || '');
  return via ? `${name} · ${tt('{via} account', { via })}` : name;
}

/** onReady({ mode, imported }): may return a promise; the waiting sheet stays up till it is kept. onShown(): the first card stands (sign-in, or the save's own) */
export function createAccount({ onReady, onShown = () => {} }) {
  const loading = $('auLoading'), authBox = $('authBox'), playBox = $('playBox'), resetForm = $('auReset');
  const msg = (text) => { $('auMsg').textContent = text || ''; };
  // the first screen is just two choices; the sign-in methods open on demand
  const methods = (open) => { $('authChoice').hidden = open; $('authMethods').hidden = !open; $('start').classList.toggle('au-email', open); msg(''); };
  $('auOpen').addEventListener('click', () => methods(true));
  $('auBack').addEventListener('click', () => methods(false));
  const show = (which) => {
    loading.hidden = which !== 'loading';
    authBox.hidden = which !== 'auth';
    playBox.hidden = which !== 'play';
    resetForm.hidden = which !== 'reset';
    if (which !== 'loading') onShown();
  };
  let readyFor = null; // the user id whose save is loaded (null = guest)
  let going = null; // and the one whose save is on its way: a sign-in is told of twice (by its own answer and by the session), and the second would lift the sheet off the first

  async function enter(user) {
    if (user && (readyFor === user.id || going === user.id)) return;
    going = user ? user.id : null;
    show('loading'); if (user) { appBusy(false); wait.raise('sign', false, 30000); } // (a save that is longer on its way than that: its own line on the card says so)
    if (!user) {
      store.useGuest(); readyFor = null;
      $('whoName').textContent = tt('Guest · saved on this device only');
      $('auOut').textContent = tt('Sign in instead');
      show('play'); onReady({ mode: 'guest' });
      return;
    }
    try {
      const imported = await store.useAccount(user);
      readyFor = user.id;
      $('whoName').textContent = displayName(user);
      $('auOut').textContent = tt('Sign out');
      $('auCarry').hidden = true;
      await onReady({ mode: 'account', imported }); // (dressed as they left off, before anything is shown)
      show('play');
    } catch (e) {
      show('auth'); msg(tt("Couldn't load your save: {why}", { why: explain(e) }));
    } finally { going = null; wait.drop('sign'); }
  }

  // sent here by the game: a guest who wants their trip kept, or the game stepped out after a long idle
  try {
    if (store.carryWaiting()) $('auCarry').hidden = false;
    const idle = sessionStorage.getItem('echo-idle-out');
    if (idle) {
      sessionStorage.removeItem('echo-idle-out');
      $('idleMsg').hidden = false;
      $('idleMsg').textContent = tt('You were away for a while, so the trip was paused. Your place is kept.'); // a guest's too (kept on this device)
    }
  } catch { /* nothing */ }

  // which sign-in methods are switched on in the Supabase dashboard
  fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: supabase.supabaseKey } })
    .then((r) => r.json()).then((s) => {
      for (const [id, p, label] of [['auApple', 'apple', 'Apple'], ['auGoogle', 'google', 'Google'], ['auKakao', 'kakao', 'Kakao']]) {
        if (!$(id)) continue; // (Apple: not on the web)
        if (!s.external?.[p]) { $(id).disabled = true; $(id).textContent = tt('{name} sign-in · coming soon', { name: tt(label) }); }
      }
    }).catch(() => { /* offline: the buttons will explain on tap */ });

  // under 14s may not make an account without a parent's consent (privacy policy §7). Asked once, when an account is
  // made: a box by "Create account" for email; for Kakao / Google (where the first sign-in makes the account) the line
  // under the buttons says continuing confirms it, as most games here do. Signing in again asks nothing.
  const AGE_KEY = 'echo-age-ok';
  try { if (localStorage.getItem(AGE_KEY)) $('auAge').checked = true; } catch { /* asked each time */ }
  $('auAge').addEventListener('change', () => { try { if ($('auAge').checked) localStorage.setItem(AGE_KEY, '1'); else localStorage.removeItem(AGE_KEY); } catch { /* not kept */ } if ($('auAge').checked) msg(''); });
  const ageOk = () => {
    if ($('auAge').checked) return true;
    msg(tt('Tick the box first: you need to be 14 or older (or have a parent’s consent).'));
    $('auAgeRow').classList.remove('nudge'); void $('auAgeRow').offsetWidth; $('auAgeRow').classList.add('nudge');
    return false;
  };
  // the way you came in last time, marked; Kakao first in Korean, Google first otherwise
  const LAST_KEY = 'echo-last-login';
  const remember = (how) => { try { localStorage.setItem(LAST_KEY, how); } catch { /* not kept */ } };
  try {
    const last = localStorage.getItem(LAST_KEY);
    const btn = { apple: 'auApple', kakao: 'auKakao', google: 'auGoogle', email: 'auOpen' }[last];
    if (btn && $(btn)) $(btn).querySelector('.au-last').hidden = false;
  } catch { /* nothing marked */ }
  if (lang !== 'ko') $('auSso').insertBefore($('auGoogle'), $('auKakao'));
  // Apple first in the iPhone app; on the web after the others
  // Apple: only in the iPhone app (first there); the web has no Apple sign-in set up, so no button
  if (isApp()) $('auSso').prepend($('auApple')); else $('auApple').remove();
  appLinks();
  for (const [id, provider] of [['auApple', 'apple'], ['auGoogle', 'google'], ['auKakao', 'kakao']]) {
    if (!$(id)) continue;
    $(id).addEventListener('click', async () => {
      remember(provider);
      msg('');
      if (isApp()) {
        // the app: Apple's sheet, or the system browser; the session that comes back goes in through onAuthStateChange
        $(id).disabled = true; msg(tt('Signing in…'));
        try { await appSignIn(provider); msg(''); } catch (e) { appBusy(false); msg(e && e.cancelled ? tt('Sign-in was cancelled.') : explain(e)); } finally { $(id).disabled = false; }
        return;
      }
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: here() } });
      if (error) msg(explain(error));
    });
  }

  const creds = () => ({ email: $('auEmail').value.trim(), password: $('auPass').value });
  // email: sign in or make an account, one at a time — the tab says which, the button says what happens
  let auMode = 'in';
  function setAuMode(m) {
    auMode = m;
    for (const t of document.querySelectorAll('[data-au]')) t.setAttribute('aria-selected', String(t.dataset.au === m));
    const up = m === 'up';
    $('auSubmit').textContent = up ? tt('Create account and start') : tt('Sign in');
    $('auPass').autocomplete = up ? 'new-password' : 'current-password';
    $('auPassHint').hidden = !up; $('auAgeRow').hidden = !up; $('auForgot').hidden = up;
    msg('');
  }
  for (const t of document.querySelectorAll('[data-au]')) t.addEventListener('click', () => setAuMode(t.dataset.au));
  $('auEye').addEventListener('click', () => {
    const show = $('auPass').type === 'password';
    $('auPass').type = show ? 'text' : 'password';
    $('auEye').textContent = show ? tt('Hide') : tt('Show');
    $('auEye').setAttribute('aria-pressed', String(show));
  });
  const busy = (on) => { $('auSubmit').disabled = on; };
  $('auForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = creds();
    if (auMode === 'up') { signUp(c); return; }
    if (!c.email || !c.password) { msg(tt('Enter your email and password.')); return; }
    busy(true); msg(tt('Signing in…'));
    const { data, error } = await supabase.auth.signInWithPassword(c);
    busy(false);
    if (error) msg(explain(error)); else { msg(''); remember('email'); enter(data.user); }
  });
  async function signUp(c) {
    if (!/^\S+@\S+\.\S+$/.test(c.email)) { msg(tt('Enter a valid email address.')); return; }
    if (c.password.length < 8) { msg(tt('Use a password of at least 8 characters.')); return; }
    if (!ageOk()) return;
    busy(true); msg(tt('Creating your account…')); remember('email');
    const { data, error } = await supabase.auth.signUp({ ...c, options: { emailRedirectTo: here() } });
    busy(false);
    if (error) msg(explain(error));
    else if (data.session) { msg(''); enter(data.user); }
    else if (data.user && !data.user.identities?.length) { setAuMode('in'); msg(tt('That email already has an account. Sign in instead.')); }
    else msg(tt('Almost there. We sent a link to {email}. Open it on this device to start.', { email: c.email }));
  }
  $('auForgot').addEventListener('click', async () => {
    const email = $('auEmail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { msg(tt('Enter your email above first, then tap this again.')); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: here() + '?reset=1' });
    msg(error ? explain(error) : tt('If {email} has an account, a reset link is on its way.', { email }));
  });
  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = $('auNewPass').value;
    if (password.length < 8) { $('auResetMsg').textContent = tt('Use a password of at least 8 characters.'); return; }
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) { $('auResetMsg').textContent = explain(error); return; }
    enter(data.user);
  });

  $('goGuest').addEventListener('click', () => { try { sessionStorage.removeItem('echo-guest-carry'); } catch { /* none */ } $('auCarry').hidden = true; enter(null); });
  $('auOut').addEventListener('click', async () => {
    const fromGuest = store.mode === 'guest'; // "Sign in instead": straight to the sign-in methods
    if (!fromGuest) { await store.flush(); await supabase.auth.signOut(); }
    readyFor = null; store.useGuest();
    methods(false); show('auth'); // (the first screen: Kakao, Google, email — whichever they like)
  });

  // back from a password-reset email: ask for the new password before going in
  // back from Google / Kakao with an error (declined, missing email…): say so instead of a silent start card
  const q = new URLSearchParams(location.search), hq = new URLSearchParams(location.hash.slice(1));
  const oauthErr = q.get('error_description') || hq.get('error_description');
  if (oauthErr) history.replaceState(null, '', here());
  const recovering = q.has('reset');
  // just deleted your account (Settings › My info): a word to say it's done
  let gone = false; try { gone = sessionStorage.getItem('echo-deleted') === '1'; sessionStorage.removeItem('echo-deleted'); } catch { /* no note */ }
  if (recovering) history.replaceState(null, '', here() + location.hash);
  supabase.auth.onAuthStateChange((event, session) => {
    // run outside the callback: supabase-js warns against awaiting its own calls in here
    setTimeout(() => {
      if (event === 'PASSWORD_RECOVERY') show('reset');
      else if (event === 'SIGNED_IN' && session && !recovering && !authBox.hidden) enter(session.user);
    }, 0);
  });

  // a returning player (or one coming back from Google / Kakao / an email link) goes straight in
  supabase.auth.getSession().then(({ data }) => {
    if (data.session && recovering) show('reset');
    else if (data.session) enter(data.session.user);
    else {
      show('auth');
      if (gone) msg(tt('Your account and its data are deleted. Thank you for walking with us.'));
      if (oauthErr) {
        methods(true);
        msg(/email/i.test(oauthErr) ? tt("Sign-in didn't finish: we couldn't get your email. Try again and allow email access.")
          : /cancel|denied|access_denied/i.test(oauthErr) ? tt('Sign-in was cancelled.') : tt("Sign-in didn't finish: {why}", { why: oauthErr }));
      }
    }
  }).catch(() => { show('auth'); msg(tt("Can't reach the server. You can still play as a guest.")); });

  return {};
}
