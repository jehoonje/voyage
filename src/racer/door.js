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
const SAYS = {
  in: ['Hey! Hear that hum? The grid is warming up.', 'I am Nova. I run ECHO RACER: twenty craft, one ring round this desert, and hardly any brakes. Are you in?'],
  again: ['Back for more? Good. Your seat is still warm.'],
  low: ['Whoa, easy. These things do eight hundred an hour.', 'Come back at Lv.30 and I will find you a seat.'],
};
const KEEP = 190, NEAR = 7.5, TAG = 70;

export function createRacerDoor(d) {
  const { P, tt, camera } = d, scene = d.scene, head = { x: 0, y: 0, z: 0 }; let who = null, ship = null, game = null, loading = false, t = 0, talk = null, tag = null, raced = false, failed = 0;
  const me = { x: NOVA.x, y: 0, z: NOVA.z, vx: 0, vy: 0, vz: 0, face: NOVA.face, grounded: true, swim: false, land: 0, pace: 1, tiltX: 0, tiltZ: 0, tiltPivot: 0.05 };
  function come() { ship = buildUfo(); scene.add(ship.g); who = createCharacter(scene, { cull: true }); who.root.visible = false; who.apply(LOOK).catch(() => {}); tag = document.createElement('div'); tag.id = 'racerTag'; tag.hidden = true; tag.innerHTML = 'Nova<small>ECHO RACER</small>'; document.body.append(tag); }
  const dist = () => Math.hypot(P.x - NOVA.x, P.z - NOVA.z);
  function shut() { if (!talk) return; talk.el.remove(); removeEventListener('keydown', onKey, true); talk = null; }
  const onKey = (e) => { if (!talk || e.repeat) return; if (e.code === 'Enter' || e.code === 'KeyE') { e.stopImmediatePropagation(); e.preventDefault(); const b = talk.el.querySelector('.gg') || talk.el.querySelector('button'); if (b) b.click(); } else if (e.code === 'Escape') { e.stopImmediatePropagation(); shut(); } };
  /** what she says, line by line, and what one answers */
  function say(lines, answers) {
    shut(); const el = document.createElement('div'); el.id = 'racerTalk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Nova'); el.lang = 'en'; el.innerHTML = '<b>NOVA</b><p aria-live="polite"></p><div></div>'; document.body.append(el); talk = { el, lines, i: -1, answers, n: 0 }; addEventListener('keydown', onKey, true); next();
    for (const k of ['pointerdown', 'touchstart']) el.addEventListener(k, (e) => e.stopPropagation());
  }
  function next() { const q = talk; q.i++; q.n = 0; q.text = q.lines[q.i]; const last = q.i === q.lines.length - 1, row = q.el.querySelector('div'); row.innerHTML = ''; try { speak(q.text, 'hwaran'); } catch { /* she only moves her lips */ } for (const [t_, cls, fn] of last ? q.answers : [['Next', 'gg', next]]) { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = t_; b.addEventListener('click', () => { d.buzz('light'); fn(); }); row.append(b); } }
  function open() { shut(); if (game || loading) return; loading = true; raced = true; const veil = document.getElementById('fade'); if (veil) veil.classList.add('on'); import('./game.js').then(({ createGame }) => { loading = false; d.putAway(); game = createGame({ ...d.game(), leave }); if (veil) setTimeout(() => veil.classList.remove('on'), 120); }).catch(() => { loading = false; failed++; if (veil) veil.classList.remove('on'); d.toast('Echo Racer', 'The course cannot be reached', 'Check your connection and try again'); }); }
  function leave() { game = null; d.back(); }
  return {
    NOVA,
    /** the race has the screen: the other side stands still */
    get on() { return !!game; }, get game() { return game; }, get busy() { return !!game || loading || !!talk; },
    step(dt, now) { game.step(dt, now); if (game && game.gone) game = null; },
    get who() { return who; },
    /** near enough to talk to */
    get near() { return !!who && !talk && !loading && dist() < NEAR; },
    talk() { if (d.level() < RACER_LVL) { say(SAYS.low, [['Okay', 'gg', shut]]); return; } say(raced ? SAYS.again : SAYS.in, [['Not now', '', shut], ["Let's race", 'gg', open]]); },
    open,
    /** once a frame, out in the world */
    update(dt, now) {
      const q = dist(); if (!who) { if (q > KEEP) return; come(); } const on = q < KEEP + 40 && !!who.ready; t += dt; ship.g.visible = q < 420; if (who.root.visible !== on) who.root.visible = on; if (!ship.g.visible) { tag.hidden = true; return; }
      const y = d.drawn(NOVA.x, NOVA.z) + 1.35 + Math.sin(t * 1.1) * 0.09, roll = Math.sin(t * 0.8) * 0.03, pitch = Math.sin(t * 0.63 + 1) * 0.025; me.y = y; me.tiltX = pitch; me.tiltZ = roll; ship.g.position.set(NOVA.x, y + 0.05, NOVA.z); ship.g.rotation.set(pitch, NOVA.face, roll);
      if (on) { const a = Math.atan2(P.x - NOVA.x, P.z - NOVA.z) - NOVA.face, look = q < 26 ? Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(a), Math.cos(a)))) : Math.sin(t * 0.3) * 0.25, p = ridePose(0, 0, now); p.headY = look; if (q < 16 && !talk && t % 7 < 1.9) { const k = Math.sin(Math.min(1, (t % 7) / 0.35) * Math.PI / 2) * Math.min(1, (1.9 - (t % 7)) / 0.35); p.armLX = -1 - 1.5 * k; p.armLZ = 0.1 + 0.25 * k + Math.sin(t * 11) * 0.22 * k; p.elbowL = -0.2 - 0.5 * k; } who.animate(dt, me, 0, p); }
      // her name over her head
      const show = q < TAG && !document.body.classList.contains('cinema'); if (show) { head.x = NOVA.x; head.y = y + 2.15; head.z = NOVA.z; const e = camera.matrixWorldInverse.elements, c = camera.projectionMatrix.elements, vx = e[0] * head.x + e[4] * head.y + e[8] * head.z + e[12], vy = e[1] * head.x + e[5] * head.y + e[9] * head.z + e[13], vz = e[2] * head.x + e[6] * head.y + e[10] * head.z + e[14]; if (vz < -1) { const X = ((vx * c[0]) / -vz + 1) / 2, Y = (1 - (vy * c[5]) / -vz) / 2; tag.style.transform = `translate(${Math.round(X * innerWidth)}px,${Math.round(Y * innerHeight)}px) translate(-50%,-100%)`; tag.hidden = X < -0.1 || X > 1.1 || Y < 0 || Y > 1; } else tag.hidden = true; } else tag.hidden = true;
      if (talk) { if (talk.n < talk.text.length) { talk.n = Math.min(talk.text.length, talk.n + dt * 46); talk.el.querySelector('p').textContent = talk.text.slice(0, Math.ceil(talk.n)); } if (q > NEAR + 4) shut(); }
    },
    /** taken somewhere else (home, a whirl) */
    hide() { shut(); if (tag) tag.hidden = true; }, get failed() { return failed; },
  };
}
