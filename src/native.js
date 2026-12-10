// The iOS app (Capacitor) wraps this same game. Signing in can't happen inside the game's own web view there:
// Google refuses sign-in in an app's web view, and Apple wants its own sheet. So in the app:
//  · Sign in with Apple opens the system sheet; its identity token goes to Supabase (signInWithIdToken)
//  · Google and Kakao open in the system's secure browser (ASWebAuthenticationSession), which comes back to the
//    app at com.limjhoon.echo://auth with a code that Supabase swaps for a session (PKCE)
// On the web none of this runs: every button goes through Supabase's own redirect, as before.
import { supabase } from './supabase.js';
import { t as tt } from './i18n.js';

export const APP_SCHEME = 'com.limjhoon.echo';
export const WEB = 'https://voyage-beta-one.vercel.app'; // the game on the web: its terms and privacy pages
export const APP_RETURN = APP_SCHEME + '://auth';
/** running inside the iOS app (not a browser) */
export const isApp = () => {
  try { const C = globalThis.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform()); } catch { return false; }
};

let ready = null;
async function plugin() {
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  if (!ready) ready = SocialLogin.initialize({ apple: { clientId: APP_SCHEME, redirectUrl: '' } });
  await ready;
  return SocialLogin;
}
const isCancel = (e) => /cancel/i.test(String((e && (e.code || e.message)) || e));
async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const randomNonce = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** sign in from the app → the Supabase user (throws { cancelled: true } when the person backed out) */
export async function appSignIn(provider) {
  const SL = await plugin();
  try {
    if (provider === 'apple') {
      // Apple gets the hashed nonce, Supabase the raw one: the token can't be replayed
      const nonce = randomNonce();
      const r = await SL.login({ provider: 'apple', options: { scopes: ['email', 'name'], nonce: await sha256(nonce) } });
      const token = r.result && r.result.idToken;
      if (!token) throw new Error('Apple sent no token');
      const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce });
      if (error) throw error;
      // Apple says the name only the first time: keep it on the account
      const p = r.result.profile || {}, full = [p.givenName, p.familyName].filter(Boolean).join(' ');
      if (full && !(data.user.user_metadata || {}).full_name) supabase.auth.updateUser({ data: { full_name: full } }).catch(() => {});
      return data.user;
    }
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: APP_RETURN, skipBrowserRedirect: true } });
    if (error) throw error;
    const { callbackURL } = await SL.openAuthSession({ url: data.url, callbackURLScheme: APP_SCHEME, prefersEphemeralSession: false });
    const u = new URL(callbackURL.replace(APP_SCHEME + '://', 'https://app.invalid/'));
    const why = u.searchParams.get('error_description') || new URLSearchParams(u.hash.slice(1)).get('error_description');
    if (why) throw new Error(why);
    const code = u.searchParams.get('code');
    if (!code) throw new Error('Sign-in did not come back');
    const ex = await supabase.auth.exchangeCodeForSession(code);
    if (ex.error) throw ex.error;
    return ex.data.user;
  } catch (e) {
    if (isCancel(e)) { const c = new Error('cancelled'); c.cancelled = true; throw c; }
    throw e;
  }
}

/** in the app, links to the site's own pages (terms, privacy) open in Safari: the app holds only the game */
export function appLinks(root = document) {
  if (!isApp()) return;
  for (const a of root.querySelectorAll('a[href^="/"]')) { a.href = WEB + a.getAttribute('href'); a.removeAttribute('target'); }
}

/* ---------- loading, the app's way ----------
   The launch screen (Capacitor's splash: the ECHO mark on black) stays up until the game has drawn its first frame,
   then fades; entering the world and signing in show a small translucent HUD with a spinner; a model or sound
   the game is waiting on shows a little pill at the bottom. All of it only in the app: the web is as it was. */
let Splash = null;
if (isApp()) import('@capacitor/splash-screen').then((m) => { Splash = m.SplashScreen; }).catch(() => {});
/** the game's first frame is up: let the launch screen go */
export function appBooted() {
  if (!isApp()) return;
  const go = () => { if (Splash) Splash.hide({ fadeOutDuration: 450 }).catch(() => {}); else setTimeout(go, 100); };
  go();
}
let hud = null, hudT = 0, hudSince = 0;
/** the busy HUD: appBusy('Drawing the world…') / appBusy(false) */
export function appBusy(label) {
  if (!isApp() || typeof document === 'undefined') return;
  clearTimeout(hudT);
  if (!hud) {
    hud = document.createElement('div'); hud.id = 'appHud'; hud.setAttribute('role', 'status'); hud.setAttribute('aria-live', 'polite');
    hud.innerHTML = '<i class="ah-spin" aria-hidden="true"></i><span></span>';
    document.body.appendChild(hud);
  }
  if (label) {
    hud.querySelector('span').textContent = tt(label);
    hud.classList.add('on'); hudSince = performance.now();
    hudT = setTimeout(() => appBusy(false), 12000); // never stuck on screen
  } else {
    const wait = Math.max(0, 350 - (performance.now() - hudSince)); // no flash for a quick one
    hudT = setTimeout(() => hud.classList.remove('on'), wait);
  }
}
let pill = null, pillT = 0, pillOff = 0;
/** n models (or sounds) the game is waiting on: a pill at the bottom while it takes more than a moment */
export function appWaiting(n) {
  if (!isApp() || typeof document === 'undefined') return;
  if (!pill) {
    pill = document.createElement('div'); pill.id = 'appPill'; pill.setAttribute('role', 'status');
    pill.innerHTML = '<i class="ah-spin" aria-hidden="true"></i><span></span>';
    document.body.appendChild(pill);
  }
  clearTimeout(pillT);
  if (n > 0) {
    pill.querySelector('span').textContent = tt('Loading…');
    pillT = setTimeout(() => { pill.classList.add('on'); clearTimeout(pillOff); pillOff = setTimeout(() => pill.classList.remove('on'), 8000); }, 900);
  } else pill.classList.remove('on');
}
