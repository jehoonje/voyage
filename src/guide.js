// The first minute, one goal at a time, each with a light pillar in the world and an arrow on screen.
//   1. walk to the light   2. chop a tree   3. make a campfire   4. catch a fish at the water's edge
// Two ways to run it:
//  · tutorial (a first visit, before signing in): the scene changes between goals (forest → a
//    clearing for the fire → a riverbank), then it hands over to the sign-in card
//  · in-game guide (a new game for someone who skipped it): same goals where you are
import * as THREE from 'three';
import { sample, biome } from './world.js';

const STEPS = [
  { id: 'walk', text: 'Walk to the light', tut: 'Walk to the light (drag on the left)', xp: 20 },
  { id: 'chop', text: 'Chop a tree for wood', tut: 'Stand by the tree and tap Chop tree', xp: 20 },
  { id: 'camp', text: 'Make a campfire (Make → Make camp)', tut: 'Tap Make, then Make camp', xp: 30, scene: 'clearing', title: 'Campfire' },
  { id: 'fish', text: 'Fish at the water’s edge', tut: 'Tap Fish, then Strike! when the float dips', xp: 40, scene: 'bank', title: 'Fishing' },
];

/** open, gentle ground a little way off for the campfire scene */
function findClearing(x, z) {
  let best = null, bestScore = -1;
  for (let k = 0; k < 120; k++) {
    const a = Math.random() * Math.PI * 2, d = 35 + Math.random() * 60, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, s = sample(px, pz);
    if (s.h < 0.6 || s.h > 12) continue;
    const g = Math.hypot(sample(px + 2, pz).h - sample(px - 2, pz).h, sample(px, pz + 2).h - sample(px, pz - 2).h) / 4;
    if (g > 0.25) continue;
    const score = (biome(s) === 'meadow' ? 2 : 1) - g;
    if (score > bestScore) { bestScore = score; best = { x: px, z: pz, face: a }; }
  }
  return best;
}

/** a spot on the bank you can fish from, near (x, z): dry ground with open water a few steps ahead */
export function findBank(x, z, maxR = 160) {
  for (let r = 4; r < maxR; r += 4) {
    for (let a = 0; a < Math.PI * 2; a += 4 / r) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = sample(px, pz);
      if (s.h < 0.15 || s.h > 4) continue;
      for (let b = 0; b < Math.PI * 2; b += Math.PI / 8) {
        for (const d of [3, 4.5, 6]) {
          if (sample(px + Math.sin(b) * d, pz + Math.cos(b) * d).h < -0.9) return { x: px, z: pz, face: b };
        }
      }
    }
  }
  return null;
}

/**
 * jump(spot, title) → Promise: fade to another place (tutorial scene changes)
 * onTutorialDone(completed): the tutorial ended (finished or skipped)
 */
export function createGuide({ scene, camera, P, world, progress, onFinish, jump, onTutorialDone }) {
  const $ = (id) => document.getElementById(id);
  const box = $('guide'), textEl = $('guideText'), stepEl = $('guideStep'), distEl = $('guideDist'), arrow = $('guideArrow');

  // a soft light pillar with a ring at its foot
  const beacon = new THREE.Group();
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 14, 20, 1, true).translate(0, 7, 0), pillarMat);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.08;
  beacon.add(pillar, ring); beacon.visible = false; beacon.renderOrder = 950;
  scene.add(beacon);

  let step = -1, target = null, woodAt = 0, pulse = 0, tutorial = false, moving = false, arrived = null;
  const v = new THREE.Vector3(), fwd = new THREE.Vector3();

  function setTarget(t) {
    target = t;
    beacon.visible = !!t;
    if (t) beacon.position.set(t.x, sample(t.x, t.z).h, t.z);
  }

  function show() {
    const s = STEPS[step];
    stepEl.textContent = `${step + 1}/${STEPS.length}`;
    textEl.textContent = tutorial ? s.tut : s.text;
    box.hidden = false;
    woodAt = progress.count('wood');
    if (s.id === 'walk') {
      // somewhere a little way off, on open ground, toward trees if we can
      let best = null;
      for (let k = 0; k < 24 && !best; k++) {
        const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 10, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
        if (sample(x, z).h > 0.4 && !world.nearestTree(x, z, 1.5)) best = { x, z };
      }
      setTarget(best || { x: P.x + 20, z: P.z });
    } else if (s.id === 'chop') {
      const t = world.nearestTree(P.x, P.z, 80);
      setTarget(t ? { x: t.x, z: t.z, tree: true } : null);
      if (!t) textEl.textContent = 'Chop a tree for wood (find one nearby)';
    } else if (s.id === 'camp') setTarget(null);
    else if (s.id === 'fish') setTarget(arrived || findBank(P.x, P.z)); // in the tutorial: right where it set you down
  }

  async function advance() {
    const s = STEPS[step];
    progress.gain(s.xp);
    step++;
    if (step >= STEPS.length) { finish(true); return; }
    const nx = STEPS[step], plain = (t) => t.replace(/ \(.*\)$/, '');
    progress.toast('Nice!', plain(s.text), `+${s.xp} XP · next: ${plain(nx.text)}`);
    if (tutorial && nx.scene && jump) { // a new scene for the next goal
      const spot = nx.scene === 'bank' ? findBank(P.x, P.z, 400) : findClearing(P.x, P.z);
      if (!spot && nx.scene === 'bank') { finish(true); return; } // nowhere to fish nearby: call it done
      if (spot) {
        moving = true; box.hidden = true; setTarget(null);
        await new Promise((r) => setTimeout(r, 900)); // let the toast land first
        await jump(spot, `${step + 1} / ${STEPS.length} · ${nx.title}`);
        arrived = nx.scene === 'bank' ? spot : null;
        moving = false;
      }
    }
    show();
  }

  function finish(completed) {
    step = -1; box.hidden = true; setTarget(null);
    progress.setGuideDone();
    if (tutorial) { tutorial = false; onTutorialDone && onTutorialDone(completed); return; }
    if (completed) progress.toast('You’re all set', 'Now wander anywhere', 'Every new place you reach fills in the map and gives XP');
    onFinish && onFinish();
  }

  $('guideSkip').addEventListener('click', () => { if (step >= 0 && !moving) finish(false); });

  return {
    get active() { return step >= 0; },
    get target() { return target; },
    /** the guide lets you fish before Lv.3 once it gets to that step */
    get fishingOpen() { return step >= 3; },
    start() { if (progress.state.guideDone) return; tutorial = false; step = 0; show(); },
    /** the first-visit tutorial (scene changes, then sign-in) */
    startTutorial() { tutorial = true; step = 0; show(); },
    get tutorial() { return tutorial; },
    /** things that happen in the game: 'chopped' | 'camp' | 'caught' */
    event(e) {
      if (step < 0 || moving) return;
      const id = STEPS[step].id;
      if ((id === 'chop' && e === 'chopped') || (id === 'camp' && e === 'camp') || (id === 'fish' && e === 'caught')) advance();
    },
    update(dt) {
      if (step < 0 || moving) return;
      const id = STEPS[step].id;
      pulse += dt;
      pillarMat.opacity = 0.25 + Math.sin(pulse * 3) * 0.1;
      ring.scale.setScalar(1 + Math.sin(pulse * 3) * 0.08);
      if (id === 'walk' && target && Math.hypot(target.x - P.x, target.z - P.z) < 3) { advance(); return; }
      if (id === 'chop' && progress.count('wood') > woodAt) { advance(); return; }
      if (id === 'chop' && !target) { const t = world.nearestTree(P.x, P.z, 80); if (t) { setTarget({ x: t.x, z: t.z }); textEl.textContent = STEPS[step].text; } }
      // the arrow: where the target is, relative to where the camera looks
      if (target) {
        const dx = target.x - P.x, dz = target.z - P.z, d = Math.hypot(dx, dz);
        camera.getWorldDirection(fwd);
        const ang = Math.atan2(dx, dz) - Math.atan2(fwd.x, fwd.z);
        arrow.style.transform = `rotate(${-ang}rad)`;
        arrow.hidden = d < 3;
        distEl.textContent = d < 3 ? 'here' : `${Math.round(d)} m`;
      } else { arrow.hidden = true; distEl.textContent = ''; }
    },
  };
}
