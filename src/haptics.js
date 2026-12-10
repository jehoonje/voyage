// Little taps in the hand, in the iOS app only (the web stays as it is): Capacitor's Haptics plugin.
//   buzz('selection')                    a tick for picking a part, a colour, an emote, a menu button
//   buzz('light' | 'soft' | 'medium' | 'rigid' | 'heavy')   impacts (soft/rigid are the gentler/firmer of light/medium)
//   buzz('success' | 'warning' | 'error')                  notifications: a level, a find, a dish, a fish on the line
// Most of them come from the sounds the player's own actions make (sfx.js → soundBuzz): an axe in the wood, a pick
// on stone, the float plunging. Each kind keeps a short gap so a quick run of them doesn't blur into a hum.
// Settings › Vibration turns them off (kept on the device).
import { isApp } from './native.js';

const KEY = 'echo-haptics';
let H = null, on = true;
try { on = localStorage.getItem(KEY) !== '0'; } catch { /* on */ }
if (isApp()) import('@capacitor/haptics').then((m) => { H = m; }).catch(() => { /* no taps */ });

const GAP = { selection: 0.045, light: 0.06, soft: 0.08, medium: 0.07, rigid: 0.08, heavy: 0.12, success: 0.6, warning: 0.4, error: 0.4 };
const last = {};
export const hapticsAvailable = () => isApp();
export const hapticsOn = () => on;
export function setHaptics(v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* this time only */ } }

export function buzz(kind) {
  if (!H || !on) return;
  const now = performance.now() / 1000;
  if (now - (last[kind] || 0) < (GAP[kind] || 0.08)) return;
  last[kind] = now;
  const { Haptics, ImpactStyle, NotificationType } = H;
  try {
    if (kind === 'selection') { Haptics.selectionStart().then(() => Haptics.selectionChanged()).then(() => Haptics.selectionEnd()).catch(() => {}); return; }
    if (kind === 'success' || kind === 'warning' || kind === 'error') {
      Haptics.notification({ type: { success: NotificationType.Success, warning: NotificationType.Warning, error: NotificationType.Error }[kind] }).catch(() => {});
      return;
    }
    const style = { light: ImpactStyle.Light, soft: ImpactStyle.Light, medium: ImpactStyle.Medium, rigid: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }[kind] || ImpactStyle.Light;
    Haptics.impact({ style }).catch(() => {});
  } catch { /* the device can't */ }
}

/** the tap that goes with a sound the player's own hands make (sfx.play calls this); far-off sounds stay still */
export function soundBuzz(name, { rate = 1, vol = 1, far = 0 } = {}) {
  if (!H || !on || far > 7) return;
  switch (name) {
    case 'chop': buzz('medium'); break;                          // an axe, a mallet on a log, a snow block set down
    case 'treeFall': buzz('heavy'); setTimeout(() => buzz('soft'), 220); break; // the crash, and its shiver
    case 'mine': buzz(rate >= 1.1 ? 'heavy' : 'medium'); break;  // quartz rings higher, and hits harder
    case 'fishSplash': buzz(rate > 1.2 ? 'warning' : 'light'); break; // the float plunging / landing on the water
    case 'pluck': buzz('light'); break;
    case 'ignite': buzz('rigid'); break;
    case 'row': if (vol > 0.6) buzz('soft'); break;              // a firm stroke of the oar
    case 'levelup': buzz('success'); break;
    default:
  }
}

/** toasts that are a reward: a new terrain or region, something cooked or made, new gear */
const REWARD = new Set(['New terrain', 'Region discovered', 'First discovery!', 'Cooked', 'Crafted', 'New gear']);
export function toastBuzz(kind) { if (REWARD.has(kind)) buzz('success'); }

/** taps on the buttons that open things and the pickers (creator parts and colours, emotes, the side menu) */
const PICK = '#crTabs button, #crBody .chip, #crBody .swc, #crBody .cr-part-rand, #crMotion button, #crRandom, #crHist button, #lookbook button, #emoteMenu button, #campMenu button, .icon-btn, .act-btn, #ctxBtn';
export function watchTaps(root = document) {
  if (!isApp()) return;
  root.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest(PICK); if (b && !b.disabled) buzz('selection'); }, { passive: true, capture: true });
}
