// Start-card sign-in: Google, Kakao, or email + password, or a one-time guest run.
// Calls onReady({ mode, name }) once the player is signed in (or chose guest) and their save is loaded.
import { supabase, SUPABASE_URL } from './supabase.js';
import { store } from './store.js';

const $ = (id) => document.getElementById(id);
const here = () => location.origin + location.pathname; // OAuth and email links come back to this page

/** plain-Korean versions of the errors people actually hit */
function explain(err) {
  const m = (err && err.message) || String(err);
  if (/invalid login credentials/i.test(m)) return '이메일이나 비밀번호가 맞지 않아요.';
  if (/email not confirmed/i.test(m)) return '이메일 확인이 먼저예요. 받은편지함에 있는 링크를 열어 주세요.';
  if (/already registered|already been registered/i.test(m)) return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (/password should be at least/i.test(m)) return '비밀번호는 6자 이상으로 해 주세요.';
  if (/rate limit|too many/i.test(m)) return '시도가 너무 잦았어요. 잠시 뒤에 다시 해 주세요.';
  if (/failed to fetch|network/i.test(m)) return '서버에 연결하지 못했어요. 연결 상태를 확인해 주세요.';
  return m;
}

function displayName(user) {
  const md = user.user_metadata || {};
  const name = md.full_name || md.name || md.nickname || md.preferred_username || user.email || '탐험가';
  const via = { google: 'Google', kakao: 'Kakao', email: '이메일' }[user.app_metadata?.provider] || '';
  return via ? `${name} (${via})` : name;
}

export function createAccount({ onReady }) {
  const loading = $('auLoading'), authBox = $('authBox'), playBox = $('playBox'), resetForm = $('auReset');
  const msg = (t) => { $('auMsg').textContent = t || ''; };
  // the first screen is just two choices; the sign-in methods open on demand
  const methods = (open) => { $('authChoice').hidden = open; $('authMethods').hidden = !open; msg(''); };
  $('auOpen').addEventListener('click', () => methods(true));
  $('auBack').addEventListener('click', () => methods(false));
  const show = (which) => {
    loading.hidden = which !== 'loading';
    authBox.hidden = which !== 'auth';
    playBox.hidden = which !== 'play';
    resetForm.hidden = which !== 'reset';
  };
  let readyFor = null; // the user id whose save is loaded (null = guest)

  async function enter(user) {
    if (user && readyFor === user.id) return;
    show('loading');
    if (!user) {
      store.useGuest(); readyFor = null;
      $('whoName').textContent = '둘러보는 중 · 저장되지 않아요';
      $('auOut').textContent = '로그인하기';
      show('play'); onReady({ mode: 'guest' });
      return;
    }
    try {
      const imported = await store.useAccount(user);
      readyFor = user.id;
      $('whoName').textContent = displayName(user);
      $('auOut').textContent = '로그아웃';
      show('play');
      onReady({ mode: 'account', imported });
    } catch (e) {
      show('auth'); msg('진행을 불러오지 못했어요. ' + explain(e));
    }
  }

  // which sign-in methods are switched on in the Supabase dashboard
  fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: supabase.supabaseKey } })
    .then((r) => r.json()).then((s) => {
      for (const [id, p, label] of [['auGoogle', 'google', 'Google'], ['auKakao', 'kakao', 'Kakao']]) {
        if (!s.external?.[p]) { $(id).disabled = true; $(id).textContent = `${label} 로그인 · 준비 중`; }
      }
    }).catch(() => { /* offline: the buttons will explain on tap */ });

  for (const [id, provider] of [['auGoogle', 'google'], ['auKakao', 'kakao']]) {
    $(id).addEventListener('click', async () => {
      msg('');
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: here() } });
      if (error) msg(explain(error));
    });
  }

  const creds = () => ({ email: $('auEmail').value.trim(), password: $('auPass').value });
  const busy = (on) => { for (const id of ['auIn', 'auUp']) $(id).disabled = on; };
  $('auForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = creds();
    if (!c.email || !c.password) { msg('이메일과 비밀번호를 입력해 주세요.'); return; }
    busy(true); msg('로그인하는 중…');
    const { data, error } = await supabase.auth.signInWithPassword(c);
    busy(false);
    if (error) msg(explain(error)); else { msg(''); enter(data.user); }
  });
  $('auUp').addEventListener('click', async () => {
    const c = creds();
    if (!/^\S+@\S+\.\S+$/.test(c.email)) { msg('이메일 주소를 확인해 주세요.'); return; }
    if (c.password.length < 6) { msg('비밀번호는 6자 이상으로 해 주세요.'); return; }
    busy(true); msg('계정을 만드는 중…');
    const { data, error } = await supabase.auth.signUp({ ...c, options: { emailRedirectTo: here() } });
    busy(false);
    if (error) msg(explain(error));
    else if (data.session) { msg(''); enter(data.user); }
    else if (data.user && !data.user.identities?.length) msg('이미 가입된 이메일이에요. 로그인해 주세요.');
    else msg(`${c.email}로 확인 링크를 보냈어요. 이 기기에서 링크를 열면 시작돼요.`);
  });
  $('auForgot').addEventListener('click', async () => {
    const email = $('auEmail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { msg('위에 이메일을 적고 다시 눌러 주세요.'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: here() + '?reset=1' });
    msg(error ? explain(error) : `${email} 계정이 있다면 재설정 링크를 보내 드려요.`);
  });
  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = $('auNewPass').value;
    if (password.length < 6) { $('auResetMsg').textContent = '6자 이상으로 해 주세요.'; return; }
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) { $('auResetMsg').textContent = explain(error); return; }
    enter(data.user);
  });

  $('goGuest').addEventListener('click', () => enter(null));
  $('auOut').addEventListener('click', async () => {
    const fromGuest = store.mode === 'guest'; // "Sign in instead": straight to the sign-in methods
    if (!fromGuest) { await store.flush(); await supabase.auth.signOut(); }
    readyFor = null; store.useGuest();
    methods(fromGuest); show('auth');
  });

  // back from a password-reset email: ask for the new password before going in
  // back from Google / Kakao with an error (declined, missing email…): say so instead of a silent start card
  const q = new URLSearchParams(location.search), hq = new URLSearchParams(location.hash.slice(1));
  const oauthErr = q.get('error_description') || hq.get('error_description');
  if (oauthErr) history.replaceState(null, '', here());
  const recovering = q.has('reset');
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
      if (oauthErr) {
        methods(true);
        msg(/email/i.test(oauthErr) ? '로그인을 마치지 못했어요. 이메일 제공에 동의하고 다시 시도해 주세요.'
          : /cancel|denied|access_denied/i.test(oauthErr) ? '로그인을 취소했어요.' : '로그인을 마치지 못했어요. ' + oauthErr);
      }
    }
  }).catch(() => { show('auth'); msg('서버에 연결하지 못했어요. 둘러보기로는 플레이할 수 있어요.'); });

  return {};
}
