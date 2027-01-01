// Who runs ECHO RACER (에코 레이서를 여는 사람): Nova, sitting in her craft at the edge of the grove nearest the sky lens, in navy from her
// headphones to her shoes, with long blond curls. Talk to her from Lv.30 and she lets you race; the race itself (game.js and all that goes with it) is
// only brought in then.
//
// d: what the other side has of the game (../other/side.js): { scene, world (stand), P, camera, hero, tt, buzz, sfx, level(), toast, … } and game(): what game.js asks for
import { createCharacter } from '../character/character.js';
import { buildUfo, ridePose } from '../other/ufo.js';
import { speak } from '../folk/voice.js';
import { NOVA, RACER_LVL } from './spot.js';

export const LOOK = { body: 'f', skin: 0xf4cfb2, eyes: 'almond', iris: 0x3f7fa8, freckles: false, hair: 'longperm', hairColor: 0xf7d25e, hat: 'none', hatColor: 0x1f2a63, top: 'windbreaker', topColor: 0x1f2a63, topAccent: 0x8ff7e6, bottom: 'cargo', bottomColor: 0x1a2354, shoes: 'hightop', shoesColor: 0x1f2a63, soleColor: 0xe9ecff, acc: { phones: { c: 0x1f2a63 }, fingerless: { c: 0x1a2354 } } };
const SAYS = { in: 'Up for a race?', low: 'Come back at Lv.{n} and I’ll give you a seat' };
const KEEP = 190, NEAR = 7.5, TAG = 70;

export function createRacerDoor(d) {
  const { P, tt, camera } = d, scene = d.scene, head = { x: 0, y: 0, z: 0 }; let who = null, ship = null, game = null, loading = false, t = 0, talk = null, tag = null, failed = 0;
  const me = { x: NOVA.x, y: 0, z: NOVA.z, vx: 0, vy: 0, vz: 0, face: NOVA.face, grounded: true, swim: false, land: 0, pace: 1, tiltX: 0, tiltZ: 0, tiltPivot: 0.05 };
  function come() { ship = buildUfo(); scene.add(ship.g); who = createCharacter(scene, { cull: true }); who.root.visible = false; who.apply(LOOK).catch(() => {}); tag = document.createElement('div'); tag.id = 'racerTag'; tag.hidden = true; tag.textContent = 'ECHO RACER'; document.body.append(tag); }
  const dist = () => Math.hypot(P.x - NOVA.x, P.z - NOVA.z);
  function shut() { if (!talk) return; talk.el.remove(); document.body.classList.remove('folk-talk'); removeEventListener('keydown', onKey, true); talk = null; }
  const onKey = (e) => { if (!talk || e.repeat) return; if (e.code === 'Enter' || e.code === 'KeyE') { e.stopImmediatePropagation(); e.preventDefault(); const b = talk.el.querySelector('.yes'); if (b) b.click(); } else if (e.code === 'Escape') { e.stopImmediatePropagation(); shut(); } };
  /** what she says, over her head, and what one answers: as with anybody else of the land (style.css .fk-chat), in the colours of her race */
  function say(text, answers) {
    shut(); const el = document.createElement('div'); el.id = 'racerTalk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', tt('Nova')); el.innerHTML = '<div class="fk-chat"><div class="fk-who"></div><div class="fk-pile"><p aria-live="polite"></p></div></div><div class="fk-picks"></div>'; el.querySelector('.fk-who').textContent = tt('Nova'); el.querySelector('p').textContent = text; document.body.append(el); talk = { el, chat: el.querySelector('.fk-chat') }; document.body.classList.add('folk-talk'); addEventListener('keydown', onKey, true); try { speak(text, 'hwaran'); } catch { /* she only moves her lips */ }
    for (const [t_, cls, fn] of answers) { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = t_; b.addEventListener('click', () => { d.buzz('light'); fn(); }); el.querySelector('.fk-picks').append(b); }
    for (const k of ['pointerdown', 'touchstart']) el.addEventListener(k, (e) => e.stopPropagation());
  }
  /** before her, where she can be seen with whoever is racing: everyone else sees them stand there, and what they are at (net.js rc) */
  function stand() { const a = NOVA.face + (Math.random() - 0.5) * 1.5, r = 5.2 + Math.random() * 1.1; P.x = NOVA.x + Math.sin(a) * r; P.z = NOVA.z + Math.cos(a) * r; P.y = d.drawn(P.x, P.z); P.face = a + Math.PI; }
  function open() { shut(); if (game || loading) return; loading = true; const veil = document.getElementById('fade'); if (veil) veil.classList.add('on'); import('./game.js').then(({ createGame }) => { loading = false; d.putAway(); stand(); game = createGame({ ...d.game(), leave }); if (veil) setTimeout(() => veil.classList.remove('on'), 120); }).catch(() => { loading = false; failed++; if (veil) veil.classList.remove('on'); d.toast('ECHO RACER', tt('Couldn’t load the race'), tt('Check your connection and try again')); }); }
  function leave() { game = null; d.back(); }
  return {
    NOVA,
    /** the race has the screen: the other side stands still */
    get on() { return !!game; }, get game() { return game; }, get busy() { return !!game || loading || !!talk; },
    step(dt, now) { game.step(dt, now); if (game && game.gone) game = null; },
    get who() { return who; },
    /** near enough to talk to */
    get near() { return !!who && !talk && !loading && dist() < NEAR; },
    talk() { if (d.level() < RACER_LVL) say(tt(SAYS.low, { n: RACER_LVL }), [[tt('OK'), 'yes', shut]]); else say(tt(SAYS.in), [[tt('Later'), '', shut], [tt('Let’s go'), 'yes', open]]); },
    open,
    /** once a frame, out in the world */
    update(dt, now) {
      const q = dist(); if (!who) { if (q > KEEP) return; come(); } const on = q < KEEP + 40 && !!who.ready; t += dt; ship.g.visible = q < 420; if (who.root.visible !== on) who.root.visible = on; if (!ship.g.visible) { tag.hidden = true; return; }
      const y = d.drawn(NOVA.x, NOVA.z) + 1.35 + Math.sin(t * 1.1) * 0.09, roll = Math.sin(t * 0.8) * 0.03, pitch = Math.sin(t * 0.63 + 1) * 0.025; me.y = y; me.tiltX = pitch; me.tiltZ = roll; ship.g.position.set(NOVA.x, y + 0.05, NOVA.z); ship.g.rotation.set(pitch, NOVA.face, roll);
      if (on) { const a = Math.atan2(P.x - NOVA.x, P.z - NOVA.z) - NOVA.face, look = q < 26 ? Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(a), Math.cos(a)))) : Math.sin(t * 0.3) * 0.25, p = ridePose(0, 0, now); p.headY = look; if (q < 16 && !talk && t % 7 < 1.9) { const k = Math.sin(Math.min(1, (t % 7) / 0.35) * Math.PI / 2) * Math.min(1, (1.9 - (t % 7)) / 0.35); p.armLX = -1 - 1.5 * k; p.armLZ = 0.1 + 0.25 * k + Math.sin(t * 11) * 0.22 * k; p.elbowL = -0.2 - 0.5 * k; } who.animate(dt, me, 0, p); }
      // over her head: what she is there for, and, in a talk, what she says
      if (talk && q > NEAR + 4) shut(); head.x = NOVA.x; head.y = y + 2.15; head.z = NOVA.z; const e = camera.matrixWorldInverse.elements, c = camera.projectionMatrix.elements, vx = e[0] * head.x + e[4] * head.y + e[8] * head.z + e[12], vy = e[1] * head.x + e[5] * head.y + e[9] * head.z + e[13], vz = e[2] * head.x + e[6] * head.y + e[10] * head.z + e[14], ahead = vz < -1, X = ahead ? ((vx * c[0]) / -vz + 1) / 2 : 0.5, Y = ahead ? (1 - (vy * c[5]) / -vz) / 2 : 0.4;
      if (talk) talk.chat.style.transform = `translate(${Math.round(Math.max(0.28, Math.min(0.72, X)) * innerWidth)}px,${Math.round(Math.max(0.3, Math.min(0.62, Y)) * innerHeight)}px) translate(-50%,-100%)`;
      tag.hidden = !!talk || q >= TAG || !ahead || document.body.classList.contains('cinema') || X < -0.1 || X > 1.1 || Y < 0 || Y > 1; if (!tag.hidden) tag.style.transform = `translate(${Math.round(X * innerWidth)}px,${Math.round(Y * innerHeight)}px) translate(-50%,-100%)`;
    },
    /** taken somewhere else (home, a whirl) */
    hide() { shut(); if (tag) tag.hidden = true; }, get failed() { return failed; },
  };
}
