// Opened inside another app (스레드·인스타그램·카카오톡 …): a link tapped there opens in that app's own little browser,
// where signing in with Google is refused, a trip saved is not the one in Safari, and memory is short. So, before anything
// else, a card offers the way out to the real browser, by whatever door that app leaves open, and says where the app's own
// menu has it if the door is shut. One can stay as well; then it is not asked again in that visit.
//
// Never in our own app, which is a web view too: it has Capacitor's bridge (native.js isApp) and its own address
// (capacitor://…). Nor in the game kept on the home screen.
import { isApp } from './native.js';
import { t as tt, lang } from './i18n.js';
import { cleanHref } from './restart.js';

const APPS = [ // [what its browser calls itself, the app's name]
  [/Barcelona/i, 'Threads'], [/Instagram/i, 'Instagram'], [/KAKAOTALK|KAKAOSTORY/i, 'KakaoTalk'], [/FBAN|FBAV|FB_IAB|\[FB/i, 'Facebook'], [/\bLine\//i, 'LINE'], [/NAVER\(inapp/i, 'NAVER'],
  [/Twitter for|TwitterAndroid/i, 'X'], [/musical_ly|BytedanceWebview|TikTok|trill_/i, 'TikTok'], [/Snapchat/i, 'Snapchat'], [/LinkedInApp/i, 'LinkedIn'], [/Pinterest\//i, 'Pinterest'],
  [/\bBAND\//, 'BAND'], [/DaumApps/i, 'Daum'], [/everytimeApp/i, '에브리타임'], [/MicroMessenger/i, 'WeChat'],
];
/** whose browser this is: { name ('' if it doesn't say), ios, android }, or null for a real browser, our own app, or the
 *  game on the home screen. e: { ua, own, installed, protocol } */
export function inAppBrowser({ ua = '', own = false, installed = false, protocol = 'https:' } = {}) {
  if (own || installed || !/^https?:$/.test(protocol)) return null;
  const ios = /iP(hone|ad|od)/.test(ua), android = /Android/.test(ua); if (!ios && !android) return null;
  const hit = APPS.find(([re]) => re.test(ua)); if (hit) return { name: hit[1], ios, android };
  if (android && /; wv\)/.test(ua)) return { name: '', ios, android };
  if (ios && /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) return { name: '', ios, android }; // (every real browser there says Safari)
  return null;
}
const TRAILS = ['fbclid', 'igsh', 'igshid', 'xmt', 'slof', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
/** the address to carry over: ours, without what the app hung on it */
export const linkOut = (href) => cleanHref(href, TRAILS);
/** the door out of app a to href */
export function doorOut(a, href) {
  if (a.name === 'KakaoTalk') return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(href);
  if (a.name === 'LINE') return href + (href.includes('?') ? '&' : '?') + 'openExternalBrowser=1';
  const bare = href.replace(/^https?:\/\//, '');
  if (a.ios) return 'x-safari-' + href;
  return `intent://${bare}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

const KEY = 'echo-inapp-stay';
/** show the card, if this is such a browser. True if it is up */
export function offerBrowser() {
  let installed = false, stay = false;
  try { installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; stay = sessionStorage.getItem(KEY) === '1'; } catch { /* asked, then */ }
  const own = isApp() || !!(globalThis.webkit && webkit.messageHandlers && webkit.messageHandlers.bridge) || !!globalThis.androidBridge;
  const a = inAppBrowser({ ua: navigator.userAgent, own, installed, protocol: location.protocol });
  if (!a || stay || /[?&]code=/.test(location.search)) return false; // (nor to someone just back from signing in)
  const href = linkOut(location.href), box = document.createElement('div'), name = tt(a.name);
  box.id = 'inApp'; box.className = 'ask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'iaTitle'); box.lang = lang;
  box.innerHTML = '<div class="ask-box"><span class="ia-mark" aria-hidden="true">ECHO</span><h2 id="iaTitle"></h2><p class="ia-why"></p><a class="go ia-go"></a><button type="button" class="go ghost ia-copy"></button><p class="ia-how" role="status"></p><button type="button" class="link ia-stay"></button></div>';
  const $ = (c) => box.querySelector(c);
  $('h2').textContent = a.ios ? tt('Better in Safari') : tt('Better in your browser');
  $('.ia-why').textContent = a.name ? tt('You are in the small browser inside {app}. Signing in can be blocked here, and your trip may not be kept.', { app: name }) : tt('You are in the small browser inside another app. Signing in can be blocked here, and your trip may not be kept.');
  const go = $('.ia-go'), how = $('.ia-how'); go.textContent = a.ios ? tt('Open in Safari') : tt('Open in the browser'); go.href = doorOut(a, href);
  $('.ia-copy').textContent = tt('Copy the link'); $('.ia-stay').textContent = tt('Stay here anyway');
  const menu = () => (a.ios ? tt('Not opening? Tap ··· in the corner, then “Open in external browser”.') : tt('Not opening? Tap ⋮ in the corner, then “Open in browser”.'));
  how.textContent = menu();
  go.addEventListener('click', () => { setTimeout(() => { if (!document.hidden) how.classList.add('look'); }, 1400); });
  $('.ia-copy').addEventListener('click', async () => {
    let ok = false; try { await navigator.clipboard.writeText(href); ok = true; } catch { /* the old way */ }
    if (!ok) { const f = document.createElement('textarea'); f.value = href; f.readOnly = true; f.style.cssText = 'position:fixed;top:0;opacity:0'; box.appendChild(f); f.select(); f.setSelectionRange(0, href.length); try { ok = document.execCommand('copy'); } catch { /* neither */ } f.remove(); }
    how.classList.add('look'); how.textContent = ok ? tt('Copied. Paste it into the address bar of your browser.') : menu();
  });
  $('.ia-stay').addEventListener('click', () => { try { sessionStorage.setItem(KEY, '1'); } catch { /* asked again next time */ } box.remove(); });
  document.documentElement.appendChild(box); // (beside the page, which stays dark until the game is drawn)
  return true;
}
