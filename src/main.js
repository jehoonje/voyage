// Entry: renderer, player physics, camera, and the main loop.
import { watch as perfWatch } from './perfWatch.js'; // (?perf: times every timer and event handler, so it goes before everything that sets one up)
import { AIR } from './airlight.js'; // (first: it patches three's fog and shadows before any material is made)
import * as THREE from 'three';
import { clamp, mix } from './noise.js';
import { sample, land, biome, weights, winterAt, WATER_LEVEL } from './world.js';
import { ChunkManager } from './chunks.js';
import { createEnvironment } from './sky.js';
import { freshShadows } from './moverShade.js';
import { groundUp } from './lowShade.js';
import { createCharacter, loadSpec, saveSpec, setLodEye, FIGURES } from './character/character.js';
import { DEFAULT_SPEC } from './character/parts.js';
import { createCreator, randomSpec } from './creator.js';
import { createLookbook } from './lookbook.js';
import { preventPageZoom } from './nozoom.js';
preventPageZoom();
import { createInput } from './input.js';
import { createProgress, regionName, REGION, CELL, paceFor, FISH_LVL, FLASH_LVL, DROP_LVL, SCENE_LVL } from './progress.js';
import { store } from './store.js';
import { runPaceFor, isAdmin } from './admin.js';
import { createAccount } from './account.js';
import { createMap } from './map.js';
import { meetingCamps, campsNear, nearestCamp, spotNear, HUB_NEAR } from './hubs.js';
import { levelAt as plazaLevelAt } from './plazaMusic.js';
import { createFriends } from './friends.js';
import { createGrass } from './grass.js';
import { createSeasons } from './seasons.js';
import { createWonders } from './wondersView.js';
import { SALTS, FALLSES, fallsCurrent, fallsWater } from './wonders.js';
const SALT_SHOW = 20000; // m: the map marks the salt flats and the great falls within this of you
import { gate as hiddenGate } from './roll/gate.js';
import { BLOSSOM } from './blossom.js';
import { createBlossomView } from './blossomView.js';
import { createLeaView } from './leaView.js';
import { HEAVE, TALL, BODIES, heave, heaveAt, setHeave, tellHeave, carry } from './leaHeave.js';
import { createLeaRide } from './leaRide.js';
import { createWonderFlora } from './wonderFlora.js';
import { loadPlants } from './plantModels.js';
import { createOases } from './oasisView.js';
import { createArches } from './archView.js';
import { archRoofsAt } from './arches.js';
import { createBridges } from './bridges.js';
import { bridgeList, bridgePlot } from './bridgeSites.js';
import { createLenses } from './lensView.js';
import { createMeteors } from './meteorsView.js';
import { createDustDevils } from './dustDevilsView.js';
import { devilLift, devilPush } from './dustDevils.js';
import { sandWindAt } from './sandWind.js';
import { createSandWindView } from './sandWindView.js';
import { createTornado } from './tornadoRide.js';
import { dewAmount, frostOf } from './dew.js';
import { isShowerNight, nightOf } from './meteors.js';
import { glowAt } from './glowSea.js';
import { createLightning } from './lightning.js';
import { echoesAt } from './echo.js';
import { ATMOS } from './atmos.js';
import { LENSES } from './lens.js';
import { createSwampWater } from './swampView.js';
import { createVolcanoView } from './volcanoView.js';
import { SWAMP_MUD, SWAMP_WADE } from './swamp.js';
import { createWading } from './wading.js';
import { createCompassView } from './compassView.js';
import { walkOf, walkAt, walksNear, featuredWalks, WALK_KINDS } from './walks.js';
import { windTime, rimLight } from './wind.js';
import { createFx } from './fx.js';
import { createCampfires } from './campfire.js';
import { createForestry } from './forestry.js';
import { createActions } from './actions.js';
import { createInventory, ITEMS } from './inventory.js';
import { createPhysics, SWIM_Y, RUN, JUMP_V, GRAVITY, jumpFor, jumpReach } from './physics.js';
import { createPost } from './post.js';
import { createCloudSea } from './cloudSea.js';
import { createFarland } from './farland.js';
import { createFarWood } from './farWood.js';
import { createLandMap, LAND_MAP, SEA_SHUT } from './landMap.js';
import { createEchoes, placeFor, pitchOf } from './echoes.js';
import { createTreasures, spotOf, placeOf } from './treasures.js';
import { TREASURES } from './treasureList.js';
import { createPets } from './pets/index.js';
import { petSay } from './pets/sounds.js';
import { PET_AT } from './meadowBlades.js'; // (the grass about it lies low)
import { PETS, PET_IDS, chosenPet } from './pets/list.js';
import { PAGES } from './saga.js';
import { compileFor, createModelWarmer, createSceneWarmer } from './warm.js';
import { createPerfHud } from './perfHud.js';
import { createAutoRes, RES_MIN } from './autoRes.js';
import { createBench, isPreview } from './bench.js';
import { createWeather } from './weather.js';
import { createAmbience } from './ambience.js';
import { createFish } from './fish.js';
import { createFishing, SPECIES } from './fishing.js';
import { createRafts, BOATS } from './raft.js';
import { createGlider } from './glider.js';
import { createWingsuit, joinWings } from './wingsuit.js';
import { offCliff } from './fallsCliff.js';
import { createGrapple } from './grapple.js';
import { createFalls, DAZE_SECS } from './falls.js';
import { createVehicles, VEHICLES } from './vehicles.js';
import { models } from './glb.js';
import { createMines, sitesNear as mineSites } from './mines.js';
import { createCrafting, GEAR_ORDER, GEAR, GEAR_ICON } from './crafting.js';
import { createAutomaton } from './automaton.js';
import { createRuins, sitesNear as ruinSites, RUIN_KINDS } from './ruins.js';
import { createLookouts, ladderFoot } from './lookouts.js';
import { createBeacons } from './beacons.js';
import { createMuseum, museumSite, museumArrival, museumClear } from './museum.js';
import { sitesWithin } from './landmarks.js';
import { createCamp, TENT_COST, SCOPE_COST, CONSTELLATIONS } from './camp.js';
import { createWork } from './work.js';
import { syncClock, worldTime, worldDay, pinTime, holdTime, unpinTime, serverNow } from './clock.js';
import { createEmotes, EMOTES } from './emotes.js';
import { createEmojiPops, EMOJI, EMOJI_GAP } from './emoji.js';
import { createWheel } from './wheel.js';
import { createOtherSide } from './other/side.js';
import { FLEET, LEAP, LIGHT_G, either } from './roll/side.js';
import { createRollSide, rollStart } from './roll/autumn.js';
import { createWhorlSide, whorlStart } from './whorl/way.js';
import { basinTree } from './greatMeadows.js';
import { createLeaStill, TOP_EYE } from './leaStill.js';
import { nearestTree } from './leaTree.js';
import { createCurl } from './curl/index.js';
import { LOOP, beside as ringBeside, across, rounds } from './curl/loop.js';
import { createMelt } from './curl/melt.js';
import { createNet, cleanName } from './net.js';
import { isClean, shown } from './clean.js';
import { createSafety } from './safety.js';
import { wait, sleep } from './wait.js';
import { createOpening } from './opening.js';
import { appBooted, appWaiting, isApp, WEB, appLinks } from './native.js';
import { watchForUpdate } from './update.js';
import { supabase } from './supabase.js';
import { createWorldDB } from './worlddb.js';
import { createSigns } from './signs.js';
import { createBots } from './bots.js';
import { createBiomeProps } from './biomeProps.js';
import { COOK, buffChips, mmss } from './cooking.js';
import { GINGER, GIFT, EAT_LEN, eatPose, kstDay, giftReady, rollGift } from './xmasTreats.js';
import { CAMP_COST, RELIGHT_COST, SIGN_COST } from './actions.js';
import { createTour, wantsTour, markTour, tourResult } from './tour.js';
import { createShowcase, preloadShowcase } from './showcase.js';
import { createHudLayout } from './hudLayout.js';
import { initUiSize, uiSize, noteSize, setUiSize, setNoteSize, onFit } from './uiSize.js';
import { createDriverView } from './driverView.js';
import { createLetter, drawFortune } from './fortunes.js';
import { createBottles } from './bottles.js';
import { createDiary } from './diary.js';
import { createAiConsent } from './aiConsent.js';
import { createFeedback } from './feedback.js';
import { createBumps } from './bumps.js';
import { createWatcher } from './watcher.js';
import { createAnimals } from './animals.js';
import { createSwampLife, joinWild } from './swampLife.js';
import { nearestZone, zoneAt, noHunt } from './zones.js';
import { createHunting, HARPOON } from './hunting.js';
import { createOcean } from './ocean.js';
import { createUnderwater, causticize } from './underwater.js';
import { createDive } from './dive.js';
import { createDeepSound } from './deepSound.js';
import { createSeaModels } from './seaModels.js';
import { createSeaFlora } from './seaFlora.js';
import { createSeaLife } from './seaLife.js';
import { createDolphinRide } from './dolphinRide.js';
import { createRadio } from './radio.js';
import { createCoffee } from './coffee.js';
import { createHomes, groundCheck, tiersOf, costText, tierCost, PLOT_R, FREE_BUILD } from './homes.js';
import { KINDS } from './houseKinds.js';
import { kindShape, encodeLayout, extrasOf, firstRoom } from './cabin.js';
import { createRewards, HUES } from './folk/rewards.js';
import { createGifts } from './folk/gifts.js';
import { createBeast, createMask, BEASTS, BEAST_KINDS } from './folk/beasts.js';
import { createFolk } from './folk/folk.js';
import { giftParts, giftHead } from './folk/givers.js';
import { FAVOUR, FAVOUR_ERA, friendAt } from './folk/first.js';
import { createGoals, headFor, ALTAR_M, MINE_M, LOOK_M } from './goals.js';
import { createTonight } from './tonight.js';
import { createInvite, inviteLink, findFriend, beside, PARAM as INVITE_PARAM, LOOK_FOR } from './invite.js';
import { BAG_PARTS } from './seats.js';
import { createDecorUI, cleanSets } from './decorUI.js';
import { createIglooGame } from './igloo.js';
import { createTrade, createPlayerCard } from './trade.js';
import { createAskBar } from './askbar.js';
import '@fontsource/anton/latin-400.css'; // numbers and Latin headings: tall and condensed (bundled, no font server needed)
import '@fontsource/gowun-batang/400.css'; // the story's own type: the line under the walk, and the pages (the same way: only the glyphs shown)
import '@fontsource/black-han-sans/400.css'; // Korean headings and buttons (split by unicode-range: a page loads only the glyphs it shows)
import { t as tt, tn as ttn, applyDom, lang as curLang, setLang, isKo } from './i18n.js';
import { createLangPicker } from './langPick.js';
import { offerBrowser } from './inApp.js';
import { restart, restarting, onRestart, cleanHref } from './restart.js';
import { lostCrossing } from './other/trace.js';
import { sfx } from './sfx.js';
import { buzz, watchTaps, hapticsAvailable, hapticsOn, setHaptics } from './haptics.js';
import { createSoundscape } from './soundscape.js';
import { Q, QUALITY, setQuality } from './quality.js';
import { createTips } from './tips.js';
import { createCard, createGlint, freeNow, iglooNow, iglooOpen, wasTold, told as toldNext, FREE_LVL, IGLOO_LVL, KNOWS_LVL } from './nextSteps.js';
import { START_KIND, START_WORDS, LEVEL_TIPS, LAST_TIP_LVL, mayCome, startTold, markStart } from './firstTips.js';
import DRINK_CLIP from './character/drink.js';
import { createRuneFx, pickRuneFx } from './runeFx.js';
// (an element shown or hidden only when that changes: set again to the same value every frame, it still made the
// browser look at the page anew, a few times a frame; ?perf counts such changes)
const setHidden = (el, v) => { if (el && el.hidden !== v) el.hidden = v; };
applyDom(); // the page's own words, in the chosen language, before anything shows
offerBrowser(); // (come by a link in Threads, Instagram, KakaoTalk …: the way out to a real browser)
createLangPicker(); // the flag in the corner of the start screens

// Keep the authored (non-linear) colours looking as designed.
THREE.ColorManagement.enabled = false;

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2 });
renderer.localClippingEnabled = true; // (an igloo's cutaway while you're inside it)
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pixelRatio)); // (Settings → Graphics)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // soft edges: no crawling texels as the sun turns
freshShadows(renderer); // (the figures' shadows, and whatever moves: moverShade.js)
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 3600);
let post = null;
/* the picture is drawn at the size the canvas really has on screen (its CSS box), not innerWidth/innerHeight:
   on iPhones those can disagree with the screen for a while (the toolbar folding away, a home-screen app
   starting, the keyboard closing) and the frame would be stretched to fit. The size is checked every frame,
   so it catches up even when no resize event comes. */
let viewW = 0, viewH = 0;
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  viewW = w; viewH = h;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (post) post.resize();
}
const sizeChanged = () => (canvas.clientWidth || innerWidth) !== viewW || (canvas.clientHeight || innerHeight) !== viewH;
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 250));
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
resize();
post = createPost(renderer, { plain: QUALITY === 'low' });
// ?bench: the layers' costs measured on the device, one taken away at a time (bench.js)
let benchPlain = false;
const bench = createBench({ renderer, scene, post, setPlain(on) { benchPlain = on; }, setHalf(on) { post.setScale(on ? AUTO_RES.k * 0.5 : AUTO_RES.k); }, setSky(off) { benchNoSky = off; } });
let benchNoSky = false; // (?bench: the sky's turn, its clouds not drawn either)
let benchLast = 0; // ms of our own work in the last frame (for ?bench)
const perfHud = createPerfHud(renderer, post, scene, () => { const q = world.queue.length + (world.job ? 1 : 0); return (q ? q + ' chunks  ' : '') + 'audio ' + sfx.audioState; }); // (?perf: frame time, draws, which layers are on, what is drawn most, where the time goes)
let dazeAt = -1; // when the last hard landing was (performance.now ms), or -1
function dazeTick(now) { // the hard landing's soft view: sharpens over the daze (it used to be a page blur over the game, which a phone redraws every frame)
  if (dazeAt < 0) return;
  const u = (now - dazeAt) / (DAZE_SECS * 1000);
  post.setDaze(u >= 1 ? 0 : u < 0.4 ? 2.5 - 1.5 * (u / 0.4) : 1 - (u - 0.4) / 0.6);
  if (u >= 1) dazeAt = -1;
}
const moved = [];
let drawnAt = 0, drawAll = false;
/** behind the waiting sheet (wait.js) the picture is drawn now and then only, for its shaders: drawn all the time it took the graphics card from the mark, which stuttered */
const unseen = (now) => { if (drawAll || !wait.seen) return false; if (wait.coming) return true; if (!wait.dark) return false; if (now - drawnAt < 140) return true; drawnAt = now; return false; };
const draw = (now) => {
  if (unseen(now)) return;
  if (side.on) { side.draw(now); return; } // (the other side of a sky lens has a scene of its own: other/side.js)
  if (!benchNoSky) clouds.tick(now, weather.last);
  twister.veil = Math.min(1, curl.closed * 4);
  twister.draw(renderer, camera, scene.fog); // (the tornado's own small picture: tornadoView.js)
  // the light in the air (post.js) goes by the sun, or the moon, as it shines now, and the haze's reach: short in mist
  // (the fog drawn in close), the best part of a kilometre in the clear air the far land is seen through (farland.js)
  const fog = scene.fog, mist = fog ? 1 - Math.min(1, Math.max(0, (fog.far - 60) / 80)) : 0;
  post.setSun(env.skyUniforms.uDir.value, env.waterUniforms.uSunCol.value, env.light.dusk, env.light.day, fog ? fog.far * 0.85 * mist + 900 * (1 - mist) : 150, mist);
  dazeTick(now);
  if (map.open && !(bench && bench.active)) return; // the map covers the whole screen: nothing of the world shows, so none of it is drawn (the world goes on)
  leaView.view(camera, env.light); grass.view(camera); // (only the meadow grass in view is drawn, blade by blade near by: meadowBlades.js)
  if (benchPlain) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; } // (?bench: without the picture passes)
  if (LOOP.on) for (const r of FIGURES) { const m = r.visible ? rounds(r.position.x, r.position.z, P.x + LOOP.dx, P.z + LOOP.dz) : 0; if (m) { r.position.x += m * LOOP.Vx; r.position.z += m * LOOP.Vz; moved.push(r, m); } } // (and everyone about one)
  const little = LOOP.lap && pets.body ? pets.body.root.position : null; if (little) { little.x += LOOP.dx; little.z += LOOP.dz; }
  if (LOOP.lap) { hero.root.position.x += LOOP.dx; hero.root.position.z += LOOP.dz; } // (among the ground and the trees round one, for the sun's shadows: curl/loop.js)
  post.render(scene, camera, now / 1000, env.light.dusk, env.light.night, env.aurora, env.skyUniforms);
  if (LOOP.lap) { hero.root.position.x -= LOOP.dx; hero.root.position.z -= LOOP.dz; } if (little) { little.x -= LOOP.dx; little.z -= LOOP.dz; }
  while (moved.length) { const m = moved.pop(), r = moved.pop(); r.position.x -= m * LOOP.Vx; r.position.z -= m * LOOP.Vz; }
};
// shaders built ahead of need: each downloaded model as it arrives, and every kind of tree and rock (see warm.js)
const modelWarmer = createModelWarmer({ renderer, scene, camera, models, target: () => post.target });
// (and whatever is put into the scene out of view, before it comes into view: warm.js createSceneWarmer)
const sceneWarmer = createSceneWarmer({ renderer, scene, camera, target: () => post.target });
// and for one light more, so the lantern coming on in a mine (or a house's lamp) finds its shaders built
// (no light warmer any more, warm.js createLightWarmer: no light comes or goes now — the lantern and the house lamp stay in
// the scene, dark, hero.keepGlow, homes.js — and building every shader a second time for one light more, a batch each
// second as new land came into view, was work for nothing just when the view was changing: jehoon, Dec 28)
// frames a second at most: ?fps=N (a test), or Settings › Graphics › "Cooler phone (30 fps)" (kept on this device).
// 0 = as many as the screen shows. At 30 every other frame of a 60 Hz screen is drawn, so they stay evenly spaced.
const FPS_ASKED = Math.max(0, Math.min(60, parseInt(new URLSearchParams(location.search).get('fps'), 10) || 0));
const FPS_FREE = /[?&]fps=0\b/.test(location.search); // (&fps=0: no cap at all, the cool-phone switch too, e.g. for ?bench)
let coolOn = false; try { coolOn = localStorage.getItem('echo-cool') === '1'; } catch { /* not kept */ }
let fpsCap = FPS_ASKED || (coolOn && !FPS_FREE ? 30 : 0);
// automatic resolution (autoRes.js): smaller when frames run slow, back to full when there is room, and a phone's own
// 30 fps hold recognised as on time. (Between two worlds both are in memory: no moment to make the picture's buffers anew;
// nor while a tornado has you: the far ground is being made on the way.)
// how sharp the picture climbs to: on a phone 90% of full (the player's pick, Dec 29: it runs cooler, and side by side
// they couldn't tell), on a computer full. ?sharp=100 (or 90, 80…) sets it outright, to compare
const SHARP_MAX = (() => { const m = /[?&]sharp=(\d+)/.exec(location.search); return m ? Math.min(1, Math.max(RES_MIN, +m[1] / 100)) : matchMedia('(pointer: coarse)').matches ? 0.9 : 1; })();
const RES = createAutoRes({ setScale: (k) => { const t = performance.now(); post.setScale(k); if (perfHud) perfHud.note('scale→' + k.toFixed(2), performance.now() - t); }, cap: () => fpsCap, max: SHARP_MAX });
if (SHARP_MAX < 1) post.setScale(SHARP_MAX);
const AUTO_RES = RES.st;
const autoRes = (now) => RES.tick(now, document.hidden || side.held || twister.on || !!(bench && bench.active));

const env = createEnvironment(scene);
// the sea: its waves and spray (ocean.js), and how it all looks from under it (underwater.js)
const clouds = createCloudSea(renderer, env); // the clouds, worked out into a map of the sky (cloudSea.js)
const ocean = createOcean(env, scene);
const underwater = createUnderwater(scene, env, post, ocean);
const world = new ChunkManager(scene); loadPlants((types) => world.refit(types)); // (the cacti in their own shapes)
const DEBUG = new URLSearchParams(location.search); const curl = createCurl({ renderer, scene, camera, params: DEBUG, tt, time: worldTime, target: () => post.target }); // (of an afternoon the blossom hills' land curls up overhead; ?curl: anywhere, a trial: curl/)
// testing aid: ?at=x,z  &t=0..1 (clock)  &w=weather  &net=local (tabs see each other)  &as=<id> (stand in for an account)
// a preview build (voyage-git-…, or ?errors): what goes wrong is written on the screen, so a phone can show us
const SHOW_ERRORS = /^voyage-git-/.test(location.hostname) || DEBUG.has('errors');
let errShown = 0;
function showError(msg) {
  console.error(msg);
  if (!SHOW_ERRORS || errShown >= 4) return;
  errShown++;
  let el = document.getElementById('errBox');
  if (!el) {
    el = document.createElement('pre'); el.id = 'errBox';
    el.style.cssText = 'position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top) + 8px);z-index:99999;margin:0;padding:8px;background:rgba(120,0,0,.9);color:#fff;font:11px/1.35 monospace;white-space:pre-wrap;word-break:break-all;max-height:50vh;overflow:auto;border-radius:6px';
    el.addEventListener('click', () => el.remove()); // (a tap clears it)
    document.body.appendChild(el);
  }
  el.textContent += String(msg).slice(0, 1500) + '\n\n';
}
addEventListener('error', (e) => showError('error: ' + ((e.error && e.error.stack) || e.message)));
addEventListener('unhandledrejection', (e) => showError('promise: ' + ((e.reason && e.reason.stack) || e.reason)));
canvas.addEventListener('webglcontextlost', () => { if (!restarting()) showError('WebGL context lost: the graphics chip gave up (a draw too heavy for it?)'); });
onRestart(() => { renderer.forceContextLoss(); canvas.width = canvas.height = 1; }); // (its memory back at once, for the page that comes)
{ const lost = lostCrossing(); if (lost) showError('the page was lost while crossing: ' + lost); } // (a phone out of memory says nothing itself)
renderer.debug.onShaderError = (gl, prog, vs, fs) => showError('shader: ' + [gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' | '));
const NET_LOCAL = DEBUG.get('net') === 'local';
let SEE = DEBUG.get('see'); // testing aid: ?see=deer,wolf,bear,boar,rabbit sets those animals before you (animals.js parade); &do=run|bite|fall
let SEE_SEA = SEE, seaT = 0; // …and in the sea ?see=shark,turtle,sardine: under with you, and those before you (seaLife.js parade)
const DEBUG_RUN = Math.max(1, Math.min(20, parseFloat(DEBUG.get('run')) || 1)); // testing aid: ?run=N runs N× as fast (1..20)
syncClock();
const weather = createWeather(scene, { force: DEBUG.get('w') });
const ambience = createAmbience(scene);
const fish = createFish(scene);

/* what surrounds the player, averaged over a small ring and eased over time */
const bio = { desert: 0, jungle: 0, forest: 0, meadow: 0, sea: 0, snow: 0, cold: 0, salt: 0, fire: 0, floor: 0 }; // (floor: how high the low ground round about lies, m: the mist gathers there)
const bioT = { ...bio };
let bioTimer = 0, floorT = 0;
const RING = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [24, 24], [-24, -24], [24, -24], [-24, 24]];
function updateBio(dt, x, z, snap = false) {
  if ((bioTimer -= dt) <= 0 || snap) {
    bioTimer = 0.4;
    for (const k in bioT) bioT[k] = 0;
    { const hs = [];
      for (let i = 0; i < 15; i++) { const r = [80, 190, 420][i % 3]; hs.push(Math.max(0, sample(x + Math.cos(i * 0.4189) * r, z + Math.sin(i * 0.4189) * r).h)); }
      hs.sort((a, b) => a - b); floorT = (hs[1] + hs[2] + hs[3] + hs[4]) / 4; }
    for (const [ox, oz] of RING) {
      const s = sample(x + ox, z + oz), b = biome(s), [d, w, f] = weights(s), land = s.h > 0 ? 1 : 0;
      bioT.fire += s.fire || 0;
      bioT.desert += (b === 'desert' ? 1 : b === 'salt' || b === 'volcano' ? 0 : d * land * 0.5); // (the salt flat: its rain falls as rain)
      bioT.salt += b === 'salt' ? 1 : 0;
      bioT.jungle += b === 'jungle' ? 1 : 0;
      bioT.forest += b === 'forest' ? 1 : 0;
      bioT.meadow += b === 'meadow' ? 1 : 0;
      bioT.sea += b === 'sea' ? 1 : 0;
      const wa = winterAt(x + ox, z + oz) * (1 - d) * land; // December round the plazas: cold, its rain falls as snow
      bioT.snow += Math.max(b === 'snow' ? 1 : 0, wa * 0.6);
      bioT.cold += Math.max(b === 'snow' ? 1 : 0, Math.min(1, Math.max(0, (s.h - 42) / 12)) * (1 - d) * (1 - s.lea), wa);
    }
    for (const k in bioT) bioT[k] /= RING.length;
  }
  const k = snap ? 1 : Math.min(1, dt * 0.6);
  bioT.floor = floorT;
  for (const kk in bio) bio[kk] += (bioT[kk] - bio[kk]) * k;
}
weather.onChange((st) => {
  if (!started) return;
  const what = bio.cold > 0.5 ? { rain: ['Snow', 'Snow begins to fall'], storm: ['Blizzard', 'A blizzard sweeps in'] }
    : bio.desert > 0.5 ? { rain: ['Sandstorm', 'The sand starts to blow'], storm: ['Dust storm', "Sand so thick you can't see ahead"] }
    : { rain: ['Rain', 'Rain begins to fall'], storm: ['Storm', 'Thunder rolls in'] };
  const msg = what[st] || (st === 'fog' ? ['Fog', 'A thick fog settles in'] : st === 'clear' ? ['Clear skies', 'The weather clears up'] : null);
  if (msg) progress.toast('Weather', tt(msg[0]), ''); // the word says it: no sentence under it
});
const hero = createCharacter(scene); hero.keepGlow(scene); // (its lantern's light always in the scene, dark when out: lighting it rebuilds no shader)
const upAt = [Infinity, 0]; // (where the ground's slope was last looked at)
setLodEye(camera); // (other figures far off draw their coarser parts: character.js)
const FIRST_VISIT = wantsTour(); // the very first visit starts with a short walk, before any sign-in
// the saved look arrives after sign-in; a first visit walks in a random outfit of its own (restyled before setting off for real)
hero.apply(FIRST_VISIT ? randomSpec() : DEFAULT_SPEC).catch(() => { /* retried when the creator opens */ });
const progress = createProgress();
const grass = createGrass(scene);
// ?autumn / ?winter: the season previews (an autumn and a winter region near the start; you begin in the one named)
const seasons = createSeasons(scene, world, DEBUG.has('winter') ? 'winter' : DEBUG.has('autumn') ? 'autumn' : null); // the autumn walks, always
const wonders = createWonders(scene, env, weather, { renderer, camera, hero: hero.root }); // the salt flat and the great falls
const lenses = createLenses(scene, env); // the sky lenses: a lake hanging in the air as one great drop (lens.js)
let lensBurnTold = false;
const meteors = createMeteors(scene, env); // falling stars, and some nights a shower of them (meteors.js)
let showerTold = -1, glowTold = -1, upTold = -1;
const sandWind = createSandWindView(scene), sandAir = { k: 0, dx: 1, dz: 0 }; // the wind over the sand on an ordinary day (sandWind.js)
const devils = createDustDevils(scene); // the desert's dust devils, and the glass whirls a lens's hot spot throws up (dustDevils.js)
let devilTold = false, lensDevilTold = false, devilBuzz = 0, dewTold = -1;
const devilWind = { x: 0, z: 0 };
const echo = { t: 0, x: Infinity, z: Infinity }; // where the echoes were last worked out (echo.js)
const lightning = createLightning(scene, sfx); // the bolts in a storm, and their thunder (lightning.js, thunder.js)
const blossomView = createBlossomView(scene, weather); // the blossom hills: falling petals, their fair sky (blossom.js)
const flora = createWonderFlora(scene, world, camera); // their plants: the falls' riverside wood, the salt flat's scrub, the swamps'
const oases = createOases(scene); // the desert's oases: their water (oasisView.js; the pools themselves: oasis.js)
const arches = createArches(scene); // the desert's rock arches (archView.js; where they stand: arches.js)
const bridges = createBridges(scene, { warm: (g) => compileFor(renderer, g, camera, scene, post.target) }); // the rope bridges over the gorges (bridges.js; where they hang: bridgeSites.js)
const melt = createMelt(canvas); const farland = createFarland(scene, env, world); const landMap = createLandMap(renderer); { const q = farland.shared; Object.assign(env.waterUniforms, LAND_MAP, { tReady: q.tReady, uHemiS: q.uHemiS, uSunL: q.uSunL, uLDir: q.uLDir, uCloudA: q.uCloudA, uCloudB: q.uCloudB }); } const farwood = createFarWood({ renderer, scene, camera, farland, target: () => post.target }); curl.meet(farland, env, flora, { world, melt: () => melt.taken(), foot: () => { const h = Math.max(world.groundAt(P.x, P.z) ?? sample(P.x, P.z).h, SWIM_Y); if (P.grounded && !P.swim && !P.deck && !vehicles.riding && !raft.aboard && Math.abs(P.y - h) < 14 || P.y < h) P.y = h; }, post, buzz: (k) => buzz(k), aloft: () => glider.active, land: () => comeDown(), move: (dx, dz) => putOver(dx, dz), settled: () => !world.queue.length && !world.job && farland.state.waiting < 4 }); // the land beyond, out to the horizon (farland.js)
const LEA_SIGHT = [[1, 2.5], [0.7, 1.9], [0.45, 1.5]]; let leaLift = 0; // how far toward the eye, and how high over the ground there its line to you has to pass (m)
const leaStill = createLeaStill((x, z) => sample(x, z).h); // (standing still there: the eye draws far back)
const leaView = createLeaView(scene, env, weather, { farland, renderer, ground: () => world.leaGround(), target: () => post.target }); // the great meadows past the mesas: their long shadows, flowers, far firs and weather (greatMeadows.js)
if (DEBUG.has('lea')) leaView.sky.force(DEBUG.get('lea')); // (testing aid: ?lea=shower, storm, fog, cloudy, gale, rainbow, fair; wave: the land heaving all the time)
// the meadows' land heaves by day, two hours on and two off (leaHeave.js), and takes you along (leaRide.js)
let heaveCalm = 1, heaveTold = false;
/** calm: you are at something that wants a land lying still (an eye at a scope, a plot being chosen): for you alone it does */
function heaveStep(dt, calm) {
  heaveCalm += Math.sign((calm ? 0 : 1) - heaveCalm) * Math.min(Math.abs((calm ? 0 : 1) - heaveCalm), dt / 1.2);
  const k = leaView.near > 0.5 ? (leaView.sky.waves ? 1 : heaveAt(worldTime())) * heaveCalm : 0; setHeave(serverNow() / 1000, k, P.x, P.z);
  if (k > 0.05 && !heaveTold && started && !tour.active) { heaveTold = true; progress.toast('The meadow', tt('The land is heaving'), tt('Jump as the ground comes up, and you fly far')); }
}
/** Where the eye goes while the land heaves. It stands still above the waves and lets them, and you, go up and down before it: only a little of that, and
 *  slowly, does it go along with (jehoon: "카메라도 흔들리지않게"). In the air P.y goes by the land's own waves (leaRide.js), and is taken out again here */
const heaveSee = { k: 0, a: 0, b: 0, lift: 0, wing: 0, g: null, gs: 0, x: 0, z: 0, xs: 0, zs: 0, fx: 0, fz: 0 }, heaveWho = [];
/** from v (going at s) to `to`, in some `t` seconds, without a jolt */
function soft(v, s, to, t, dt) { const w = 2 / t, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = v - to, m = (s + w * c) * dt; return [to + (c + m) * e, (s - w * m) * e]; }
/** 0 … 1: how far it goes along with one whole: drawn in close one would be out of the picture with every wave, further off it stands still */
const heaveBy = () => 1 - THREE.MathUtils.smoothstep(cam.cur, 4.5, 11.5);
/** and along the ground it comes after one softly: thrown, or off on a leap, one is faster all at once, the eye is not. Sets fx, fz: how far behind */
function heaveTrail(dt) {
  const S = heaveSee; if (!(HEAVE.amp > 0) || Math.hypot(P.x - S.x, P.z - S.z) > 12) { S.x = P.x; S.z = P.z; S.xs = P.vx; S.zs = P.vz; S.fx = S.fz = 0; return; }
  if (glider.active) { S.x = P.x; S.z = P.z; S.xs = P.vx; S.zs = P.vz; } const a = soft(S.x, S.xs, P.x, 0.3, dt), b = soft(S.z, S.zs, P.z, 0.3, dt), k = (HEAVE.amp / TALL) * (1 - heaveBy()) * (glider.active ? 0 : 1); S.x = a[0]; S.xs = a[1]; S.z = b[0]; S.zs = b[1]; S.fx = (S.x - P.x) * k; S.fz = (S.z - P.z) * k;
}
function heaveEye(dt) {
  const S = heaveSee, c = camera.position; tellHeave(c.x, c.z);
  if (!(HEAVE.amp > 0)) { HEAVE.eye = S.k = S.a = S.b = S.lift = 0; S.g = null; return; }
  S.k = HEAVE.amp / TALL; const h0 = heave(P.x, P.z).h, g = Math.max(sample(P.x, P.z).h, SWIM_Y), over = P.y + h0 - g, go = Math.min(1, dt * (3.2 + 2.4 * Math.min(1, Math.max(0, (over - 2.5) / 5))));
  if (S.g === null || Math.abs(S.g - g) > 8) { S.g = g; S.gs = 0; } { const q = soft(S.g, S.gs, g, 0.16, dt); S.g = q[0]; S.gs = q[1]; } // (and the lie of the land: thrown forward over a slope one's height changes all at once)
  S.a += (0.16 * Math.max(-5, Math.min(2.5, over)) + 0.9 * Math.max(0, over - 2.5) - S.a) * go; S.b += (S.a - S.b) * go; // (smoothed twice: no step in how fast it goes either)
  const clear = heave(c.x, c.z).h + 2.8 - (c.y - P.y + S.g + S.b - Math.max(0, sample(c.x, c.z).h)); S.lift += (Math.max(0, clear) - S.lift) * Math.min(1, dt * 3.5); // (a crest under it)
  S.wing += ((glider.active ? 1 : 0) - S.wing) * Math.min(1, dt * 3);
  const foot = S.k * (S.g + S.b + S.lift + 1.2 - P.y); HEAVE.eye = Math.max(foot + (h0 - foot) * Math.max(S.wing, heaveBy()), heave(c.x, c.z).h + Math.max(0, sample(c.x, c.z).h) + 0.8 - c.y); // (and never in a crest)
  heaveWho.length = 0; heaveWho.push([P.x, P.z, vehicles.riding ? 2.4 : 1.5]); if (pets.body && pets.body.root.visible) heaveWho.push([pets.body.root.position.x, pets.body.root.position.z, 0.8]);
  for (const p of net.peers.values()) if (p.char && p.char.root.visible) heaveWho.push([p.char.root.position.x, p.char.root.position.z, 1.4]);
  for (const a of animals.list) if (a.x !== undefined && Math.hypot(a.x - c.x, a.z - c.z) < 60) heaveWho.push([a.x, a.z, 1.6]);
  if (heaveWho.length > BODIES) { const near = (w) => Math.hypot(w[0] - c.x, w[1] - c.z), rest = heaveWho.splice(1).sort((u, v) => near(u) - near(v)); heaveWho.push(...rest); }
  carry(heaveWho);
}
const volcanoes = createVolcanoView(scene, env, farland, { warm: (g) => compileFor(renderer, g, camera, scene, post.target) }); // the burning ring's smoke, fountains and embers (volcanoView.js), thirty kilometres out
const swampWater = createSwampWater(scene); // the swamps' murky pools (swamp.js), far out
let mire = 1; // how much a swamp slows you on foot (1: not at all), eased in and out
const wading = createWading(scene); // splashing through shallow water
const fx = createFx(scene);
const fires = createCampfires(scene, fx);
const forestry = createForestry(world);
const physics = createPhysics(world, fires);

const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, sliding: false, land: 0 };
const cam = { yaw: 0.6, pitch: 0.38, dist: 9, cur: 9 };
/* the camera swings round behind you as you go; not while your thumb is turning the view, and again soon after
   you let go. While the stick is held, "forward" stays what it was when you pressed it: turning the camera
   (yourself, or as it follows) never changes the way you are walking; let go and press again for the
   screen's forward. */
const FOLLOW = { rate: 1.5, wait: 0.6, backAway: 2.4 }; // rad/s at full pace, s after your thumb leaves the view, |angle| past which you are walking at the camera
let moveRef = null, lookedAt = -1e9;
/* settings (the gear): follow = the camera comes round behind you as you go; steer = turning the camera
   turns the way you walk too (the stick always screen-relative), instead of keeping the forward it had */
const camPrefs = { follow: false, steer: true }; // defaults: the camera stays put as you walk; turning it turns your walk (a choice made in Settings is kept)
try { const c = JSON.parse(localStorage.getItem('echo-cam') || '{}'); if (typeof c.follow === 'boolean') camPrefs.follow = c.follow; if (typeof c.steer === 'boolean') camPrefs.steer = c.steer; } catch { /* defaults */ }
const PITCH_MIN = -0.95, PITCH_MAX = 1.35, DIST_MIN = 2.2, DIST_MAX = 24;

/* the shared world: other players nearby, lasting camps and signs, region first-finders */
/* keeping it kind: report what others wrote, block a person (safety.js); what they wrote goes through the word list */
const safety = createSafety({ tt, toast: (k, t, x) => progress.toast(k, t, x), accountOf: (peer) => friends.accountOf(peer) });
const signs = createSigns(scene, {
  hide: (sg) => safety.isBlocked(sg.owner) || safety.peerBlocked(sg.from) || safety.isHidden('sign', sg.id),
  words: (t) => shown(t),
});
const wdb = createWorldDB({ offline: NET_LOCAL });
const net = createNet({
  scene, camera, local: NET_LOCAL, onEvent: netEvent,
  beastOf: (p, n, dt) => beastOf(p, side.on && !lensSide.on ? 0 : n, dt), // someone in an animal mask (folk/beasts.js)
  hidePeer: (id) => safety.peerBlocked(id), // someone you blocked isn't drawn
  ring: { across, beside: (q) => ringBeside(q, P.x, P.z, sample, land) }, // (in the blossom hills curled up into a ring: who is over its seam is near)
  onDeck: (id, q, v, dt) => { if (!side.on) bridges.peer(id, q, v, dt); }, // someone on a rope bridge: on its planks as they hang here
  // a house's room is one place: whoever is in it with you is in there with you (cabin.js)
  roomPos: (x, z, lx, lz) => homes.cabin.roomPos(x, z, lx, lz),
  seatedPose: (n, fit, t) => homes.cabin.seatedPose(n, fit, t), // …sitting or lying on what they sit or lie on
  // a player's body has its shaders built before it is shown, so someone walking up doesn't stall the frame
  warm: (root) => compileFor(renderer, root, camera, side.on ? side.world.scene : scene, post.target),
  // what another player rides or flies, drawn under them
  ghost: (md, id, char) => {
    const [k, kind, seat, along, driver] = md.split(':');
    return k === 'r' ? vehicles.ghost(kind) : k === 'b' ? raft.ghost(kind, Number(seat) || 0, along === 'p' ? driver : null, id) : k === 'g' ? (side.on ? null : glider.ghost()) : k === 'w' ? (side.on ? side.wingGhost(char) : glider.ghostSuit(char)) : k === 'd' ? (side.on ? null : dolphins.ghost(char)) : k === 'u' ? (side.on ? side.ufoGhost() : null) : k === 'h' ? (lensSide.on ? lensSide.hookGhost(md, char) : side.on ? null : grapple.ghost(md, char)) : null;
  },
  // what you have put up close by, for the players around you (and anyone who turns up later)
  share: () => {
    if (side.on) return null; // (nothing of yours stands on the other side)
    const c = camp.shareable, near = (x, z) => Math.hypot(x - P.x, z - P.z) < 400, now = serverNow();
    return {
      t: c.tent && near(c.tent[0], c.tent[1]) ? c.tent : null,
      s: c.scope && near(c.scope[0], c.scope[1]) ? c.scope : null,
      f: fires.list.filter((f) => f.mine && fires.isLit(f) && near(f.x, f.z)).slice(0, 4).map((f) => [f.id, +f.x.toFixed(2), +f.z.toFixed(2), Math.round((f.litUntil - now) / 1000)]),
      g: signs.list.filter((q) => q.mine && near(q.x, q.z)).slice(0, 4).map((q) => [q.id, +q.x.toFixed(2), +q.z.toFixed(2), +(q.face || 0).toFixed(3), q.text]),
      h: homes.shareable, // your house and igloo close by
    };
  },
});
const friends = createFriends({
  local: NET_LOCAL,
  getMe: () => ({ uid: NET_LOCAL ? (/^local-[a-z0-9]+$/.test(DEBUG.get('as') || '') ? DEBUG.get('as') : null) : (store.mode === 'account' ? store.uid : null), name: myName(), lvl: progress.state.lvl }),
  getOnline: () => net.onlinePeers,
  isAdmin: () => store.mode === 'account' && isAdmin(store.uid), // (the admin always sees how many are on)
  onChange: () => { renderSocial(); frCheckOpen(); },
  // a friend request while you play: asked right there, with its answer (it also waits in Settings › Friends)
  onRequest: (r) => friendAsk(r),
  onCall: (c) => friendCall(c),
});
/** a friend calls you over ('이리 와'): asked at the top of the screen, with its answer, for as long as a call waits; or the answer to yours */
function friendCall(c) {
  if (!started || safety.isBlocked(c.id)) return;
  if (c.k === 'come' && progress.state.shut) { friends.answer(c.id, false); return; } // (an app from before this could be said may still call)
  if (c.k !== 'come') { progress.toast('Friends', tt(c.k === 'coming' ? '{name} is on the way' : '{name} can’t come right now', { name: c.name }), ''); buzz('light'); return; }
  buzz('medium'); sfx.play('pluck', { vol: 0.45, ui: true });
  askBar.show({ key: 'come:' + c.id, text: tt('{name} is calling you', { name: c.name }), sub: tt(apart(c.at) ? 'Come over here! · {d}' : 'Come over here! · {d} away', { d: awayTo(c.at) }), yesLabel: tt('Go to them'), noLabel: tt('Later'), secs: 25,
    yes: () => friends.answer(c.id, goToFriend(c.id) === true), no: (timedOut) => { if (!timedOut) friends.answer(c.id, false); } });
}
/** a friend at `at` (net.onlinePeers): on the other side of a sky lens from me? how far off, or which world */
const apart = (at) => !!at.o !== lensSide.on;
const awayTo = (at) => { if (apart(at)) return tt(at.o ? 'The Other Side' : 'Home world'); const q = at.o || at; return kmOrM(Math.hypot(q.x - P.x, q.z - P.z)); };
/** call one over; says how that went */
function callFriend(id) {
  const f = friends.friends.find((q) => q.id === id), name = f ? f.name : ''; if (side.busy && !lensSide.on) { progress.toast('Friends', tt('Friends can’t follow you here'), ''); return; }
  const r = friends.call(id); if (r === 'called') { buzz('light'); emotes.play?.('wave'); }
  progress.toast('Friends', tt({ called: 'You called {name} over', away: '{name} is not online now', shut: '{name} isn’t taking visits now', wait: 'You called {name} a moment ago', error: 'Could not reach the server · try again' }[r], { name }), r === 'called' ? tt('They arrive beside you if they say yes') : '');
}
/* a friend request: a window in the middle of the screen that stays until it is answered — ✕ declines, Accept makes
   you friends. One at a time (the next waits its turn), and not on top of another question or window. A request
   still unanswered comes back the next time you play; one answered elsewhere (Settings › Friends, or withdrawn by
   the sender) takes its window away. */
const frWaiting = [];
let frModal = null, frShowing = null;
function friendAsk(r) {
  if (!r || (frShowing && frShowing.id === r.id) || frWaiting.some((q) => q.id === r.id)) return;
  frWaiting.push(r);
  frShowNext();
}
/** is this request still waiting for an answer from you? */
const frStillAsking = (id) => friends.incoming.some((q) => q.id === id);
function frShowNext() {
  if (frModal && !frModal.hidden) return;
  const busy = twister.on || askBar.busy || !document.getElementById('resetAsk').hidden || (letter && letter.open) || museum.reading || !started;
  if (busy) { setTimeout(frShowNext, 1500); return; }
  const r = frWaiting.shift();
  if (!r) return;
  if (safety.isBlocked(r.id) || !frStillAsking(r.id)) { frShowNext(); return; } // someone you blocked, or already answered
  if (!frModal) {
    frModal = document.createElement('div');
    frModal.className = 'ask fr-ask'; frModal.hidden = true; frModal.setAttribute('role', 'alertdialog'); frModal.setAttribute('aria-modal', 'true');
    frModal.innerHTML = '<div class="ask-box"><button type="button" class="fr-x"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2></h2><p></p><div class="ask-row"><button type="button" class="go fr-yes"></button></div></div>';
    document.body.appendChild(frModal);
  }
  frShowing = r;
  frModal.querySelector('h2').textContent = tt('{name} wants to be friends', { name: r.name });
  frModal.querySelector('p').textContent = tt('Become friends and you can see where each other is on the map, and travel to each other.');
  const x = frModal.querySelector('.fr-x'), yes = frModal.querySelector('.fr-yes');
  x.setAttribute('aria-label', tt('Decline')); yes.textContent = tt('Accept');
  x.disabled = yes.disabled = false;
  const close = () => { frModal.hidden = true; frShowing = null; setTimeout(frShowNext, 400); };
  x.onclick = async () => {
    x.disabled = yes.disabled = true;
    const ok = await friends.remove(r.id);
    close();
    progress.toast('Friends', tt(ok === 'error' ? 'Could not reach the server · try again' : 'Request declined'), '');
    renderSocial();
  };
  yes.onclick = async () => {
    x.disabled = yes.disabled = true;
    const ok = await friends.accept(r.id);
    close();
    progress.toast('Friends', tt(ok === true ? 'You are friends now' : 'Could not reach the server · try again'), '');
    renderSocial();
  };
  frModal.hidden = false;
}
/** the list moved on (answered in Settings, or the sender took it back): its window goes */
function frCheckOpen() {
  if (frShowing && frModal && !frModal.hidden && friends.loaded && !frStillAsking(frShowing.id)) { frModal.hidden = true; frShowing = null; setTimeout(frShowNext, 400); }
}
// questions from other players (a trade, a friend request) at the top of the screen, with their answers
const askBar = createAskBar({ tt });
if (NET_LOCAL) window.__net = net; // testing aid
// bot explorers wandering about (?bots=N to change how many, 0 for none) — made below, once the world props they like are in
let myCamps = []; // { id, x, y, z, litUntil } — your camps, for travelling between them

const myName = () => progress.state.name || 'Explorer';
// beacons on the high ground: light one and it burns a day for everyone, linked to the lit ones in sight (beacons.js)
const beacons = createBeacons({ scene, P, progress, sfx, tt, now: serverNow, name: myName, db: NET_LOCAL ? null : { load: () => wdb.loadBeacons(), light: (s, n) => wdb.lightBeacon(s, n) } });
/** a new explorer's name, ready in the creator: 탐험가1234 / Explorer1234 (no space, four digits) */
const defaultName = () => tt('Explorer') + (1000 + Math.floor(Math.random() * 9000));

initUiSize(); // Settings › Interface size / Notice size, as kept on this device
const hudLayout = createHudLayout(); // the top of the screen: nothing in the middle runs into the card or the buttons
onFit(() => hudLayout.request()); // pieces drawn smaller or larger: the top of the screen is laid out again
const map = createMap(progress, () => P, {
  getCamps: () => myCamps.map((c) => ({ ...c, lit: c.litUntil > serverNow() })),
  getSigns: () => signs.list,
  getHomes: () => homes.list(), // your house and igloo (and everyone else's about)
  getSpotted: () => lookouts.spottedFires,
  getOnline: () => net.onlinePeers,
  getGame: () => (hunting.zone ? wild.list.filter((a) => !a.sp.safe) : []), // in a hunting ground the radar picks out the game round you (at sea: not what the harpoon leaves alone)
  radarZoom: () => (hunting.zone ? 2.5 : 1),
  getHubs: () => meetingCamps(), // the full map marks the first four plazas only (the ones every 10 km are left off it)
  getMuseum: () => { const m = museumSite(); return m && { x: m.x, z: m.z, name: tt('Museum') }; }, // (museum.js)
  getSalts: () => SALTS.filter((sf) => Math.hypot(sf.x - P.x, sf.z - P.z) <= SALT_SHOW), // salt flats within 20 km of you (wonders.js)
  getFalls: () => FALLSES.filter((g) => Math.hypot(g.x - P.x, g.z - P.z) <= SALT_SHOW), // the great falls within 20 km of you (wonders.js)
  getLenses: () => LENSES.filter((L) => Math.hypot(L.x - P.x, L.z - P.z) <= SALT_SHOW), // the sky lenses within 20 km of you (lens.js)
  getBuoy: () => { try { return side.on ? null : rewards.buoy; } catch { return null; } }, // (a glass buoy left on the water: folk/gifts.js)
  // the one ❗ to go to (goals.js headFor). In the first days it is what the line on the screen says and nothing else (jehoon, Dec 27); from Lv.6 on the people who have something to ask as well
  quiet: () => (progress.state.lvl || 1) < FREE_LVL && !!goals.goal, // (the first days: no ? on the great map either, only where to go now)
  getHead: () => { try { const g = goals.goal; if (g && g.here) return null; const free = folkLvl() >= FREE_LVL, pin = goals.pin; return headFor(pin ? [pin] : free ? folk.pins() : [], free ? folk.callers() : [], P); } catch { return null; } },
  onGiveUp: (id, quest) => { const d = document.getElementById('quitDlg'); d.dataset.id = id; document.getElementById('quitQ').textContent = quest; d.hidden = false; document.getElementById('quitCancel').focus({ preventScroll: true }); }, // (asked first: the quest under way given up, folk.giveUp)
  getFolk: () => { try { const g = goals.pin; return g ? [...folk.pins(), g] : folk.pins(); } catch { return []; } }, // (and the next thing to go and see: goals.js) // whoever comes next in a story you have begun (folk/)
  getStorms: () => twister.marks(worldDay()), // the great sandstorms standing within 6 km of you, for as long as they stand (tornado.js)
  getBridges: () => bridgeList(), // the rope bridges, once the ground by one is charted (bridgeSites.js)
  getRolled: () => (progress.knows('ow:roll') ? hiddenGate() : null), // the hidden way into the rolled land, once one has been in by it (roll/gate.js)
  getWhorled: () => (progress.knows('ow:whorl') ? basinTree(nearestTree(P.x, P.z)) : null), // and the tree in the nearest basin, once it has taken one over (whorl/way.js)
  getBlossom: () => BLOSSOM, // the blossom hills, always marked: the one place it is always spring (blossom.js)
  getBeacons: () => beacons.mapList, // (lit beacons, their links, the land round them: beacons.js)
  getVisits: () => visitsToday,
  isFriend: (peerId) => { const a = friends.accountOf(peerId); return !!a && friends.relation(a) === 'friend'; },
  onTravel: travelTo,
});
const inventory = createInventory(progress, {
  onLetter: (l) => { if (l) letter.show({ from: l.from, note: l.note, fortune: l.fortune, at: l.at }); }, // a kept note, read again
  pages: () => ({ count: echoes.saga.count, total: PAGES.length, list: echoes.saga.list() }), // the Book of the Listeners (saga.js)
  onPage: (i) => echoes.show(i),
  canCook: () => actions.sitting && actions.fire && fires.isLit(actions.fire),
  onCook: cook,
  onEat: (id) => eatFruit(id),
  bitingNow: () => fishing.bitingNow(),
  // the gear you have made lives in the bag too; the compass comes out with a double tap
  gear: () => { try { return gearOwned(); } catch { return []; } }, // (crafting is set up a little further down)
  onGear: (id) => {
    if (id.startsWith('pet:')) { choosePet(id.slice(4)); inventory.refresh(); return; }
    if (id.startsWith('folk:')) { rewards.tap(id); inventory.refresh(); saveAll(); return; }
    if (id === 'compass') { inventory.close(); compassAim.kind = 'mine'; compassAim.t = 0; compassView.show(); document.body.classList.add('compass-out'); }
    if (id === 'lantern') { inventory.close(); turnLamp(!lamp.until); }
    if (id === 'grapple') { wearGrapple(!wornNow()); inventory.refresh(); }
    if (id === 'suit') { wearSuit(!suited()); inventory.refresh(); }
    if (id === 'wing') { wearWing(!winged()); inventory.refresh(); }
  },
});
const compassAim = { t: 0, x: 0, z: 0, site: null, kind: 'mine' }; // (kind: a mine, or with the Ruin Compass a ruin)
/* the lantern out of the bag: two minutes of a wide pool of light, the dark night fog standing back (double-tap again
   to put it away) */
const LAMP_TIME = 120, JUMP_M = JUMP_V * JUMP_V / (2 * GRAVITY); // (m: how high a plain jump goes, which P.jumpH is a multiple of)
/* what the people of the land have given you (folk/rewards.js): worn, carried or used from the bag */
const rewards = createRewards(progress, { onUse: (id) => {
  if (id === 'blueember') { const h = HUES[(HUES.indexOf(rewards.hue) + 1) % HUES.length]; rewards.set('hue', h); progress.toast('Blue Ember', tt({ '': 'Your campfires burn as ever', blue: 'Your campfires burn blue', green: 'Your campfires burn green', violet: 'Your campfires burn violet' }[h]), ''); return; }
  inventory.close();
  if (id === 'fireworks') { if (indoorsNow() || side.on || !gifts.sendUp()) progress.toast('Small Fireworks', tt('Not here'), tt('Wait for the others to burn out, or go outside')); else buzz('medium'); return; }
  if (id === 'buoy') { gifts.leaveBuoy(); map.request(); saveAll(); return; }
  if (id === 'ruincompass') { compassAim.kind = 'ruin'; compassAim.t = 0; compassView.show(); document.body.classList.add('compass-out'); return; }
  folk.openSeat(id); refreshContext();
} });
progress.setSight(() => rewards.sight()); progress.setSlots(() => (rewards.own('pocket') ? 2 : 0)); fires.setHue(() => rewards.hue);
const lamp = { until: 0, k: 0 }, lampLight = { x: 0, y: 0, z: 0, strength: 0 }, carLight = { x: 0, y: 0, z: 0, strength: 0 };
function turnLamp(on) {
  lamp.until = on ? performance.now() / 1000 + LAMP_TIME * rewards.lamp() : 0;
  progress.toast('Bright Lantern', on ? tt(rewards.lamp() > 1 ? 'Turned up bright · you can see further for 6 minutes' : 'Turned up bright · you can see further for 2 minutes') : tt('The lantern is put away'), '');
}
function updateLamp(dt) {
  hero.suit(suited()); // (and the diving suit, on or off as the save has it)
  if (lamp.until && performance.now() / 1000 > lamp.until) { lamp.until = 0; progress.toast('Bright Lantern', tt('The lantern has burned low'), ''); }
  lamp.k += ((lamp.until ? 1 : 0) - lamp.k) * Math.min(1, dt * 1.5);
  if (lamp.k < 0.003) lamp.k = 0;
  hero.lanternHold(lamp.k);
  env.setLamp(lamp.k);
}
/* the diving suit, out of the chest in the other side's sea (other/cave.js): worn or not from the bag, kept with the
   save; in any water it takes the clothes' place, tank and regulator and all, and the breath does not run out */
const SUIT_ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 10l5-4h8l5 4 3 12-4 1-2-7v18H14V16l-2 7-4-1z" fill="#20252b"/><path d="M11 10l5-4h8l5 4 1 4-10 2-10-2z" fill="#1fae9f"/><rect x="17" y="17" width="6" height="14" rx="3" fill="#b9c4cc"/><path d="M17 21h6M17 26h6" stroke="#f2b53c" stroke-width="1.6"/><path d="M20 17c0-5 9-6 9-1" stroke="#6b757d" stroke-width="1.6" fill="none"/></svg>';
const suited = () => !!(progress.suit && progress.suit.on);
function wearSuit(on) { progress.setSuit(on); hero.suit(on); progress.toast('Diving suit', tt(on ? 'You put it on' : 'Taken off'), on ? tt('In the water you breathe from the tank, as long as you like') : ''); saveAll(); }
/* the wingsuit, out of the chest in the violet vale: worn, it opens where the paraglider would; off, the paraglider is back */
const WING_ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 9c-1 5-8 8-17 9 5 4 9 7 11 11l2 6 4-4 4 4 2-6c2-4 6-7 11-11-9-1-16-4-17-9z" fill="#4b3aa8"/><path d="M3 18c5 4 9 7 11 11l2 6 4-4 4 4 2-6c2-4 6-7 11-11" fill="none" stroke="#7dffdc" stroke-width="1.7" stroke-linejoin="round"/><path d="M17.5 13h5l-.6 13h-3.8z" fill="#1c1d4c"/><circle cx="20" cy="8" r="3.4" fill="#262a63"/></svg>';
function wearWing(on) { if (glider.suit) return; progress.setWing(on); progress.toast('Wingsuit', tt(on ? 'You put on the wingsuit' : 'Taken off'), on ? tt('Leap from somewhere high, then press Jump once more') : tt('From high up you paraglide again')); saveAll(); }
/* the little one that goes along (src/pets/): one of the treasures found, picked in the bag; the save keeps which (craft.pet, which an app
   not updated yet passes on as it is). ?pet=fennec (any treasure's id): that one tried, and the others in the bag to change to, and nothing of it saved */
const PET_TRY = { on: Object.hasOwn(PETS, DEBUG.get('pet') || ''), id: DEBUG.get('pet') };
const petNow = () => (PET_TRY.on ? PET_TRY.id : chosenPet(progress.state.craft && progress.state.craft.pet, progress.finds));
const petRows = () => PET_IDS.filter((k) => PET_TRY.on || progress.finds.has(k)).map((k) => ({ id: 'pet:' + k, name: TREASURES[k].name, desc: PETS[k].desc, icon: PETS[k].icon, use: petNow() === k ? 'Along with you · double-tap to let it rest' : 'Double-tap to take it along' }));
function choosePet(k) {
  if (!Object.hasOwn(PETS, k)) return; const on = petNow() !== k; if (PET_TRY.on) { PET_TRY.id = on ? k : null; } else { if (on && !progress.finds.has(k)) return; progress.setPet(on ? k : null); saveAll(); }
  progress.toast('Treasure', tt(TREASURES[k].name), tt(!on ? 'It has a rest for now' : PETS[k].how === 'swim' ? 'Go to the water\'s edge and wait a moment' : 'It comes along with you')); buzz('light');
}
function gearOwned() {
  const hook = grappleOwned() ? [{ id: 'grapple', name: GEAR.grapple.name, desc: GEAR.grapple.text, icon: GEAR_ICON.grapple,
    use: wornNow() ? 'Worn · double-tap to take it off' : 'Double-tap to put it on' }] : [];
  const suit = progress.suit ? [{ id: 'suit', name: 'Diving suit', desc: 'A tank and a regulator come with it: your breath never runs out under water', icon: SUIT_ICON,
    use: suited() ? 'Worn · double-tap to take it off' : 'Double-tap to put it on' }] : [];
  const wing = progress.wing ? [{ id: 'wing', name: 'Wingsuit', desc: 'Webs of cloth to fly on: five times as fast as the paraglider, and it turns on the spot', icon: WING_ICON,
    use: winged() ? 'Worn · double-tap to take it off' : 'Double-tap to put it on' }] : [];
  return hook.concat(suit, wing, petRows(), rewards.list(), GEAR_ORDER.filter((id) => id !== 'grapple' && crafting.has(id)).map((id) => ({ id, name: GEAR[id].name, desc: GEAR[id].text, icon: GEAR_ICON[id], use: id === 'compass' ? 'Double-tap to take it out' : id === 'lantern' ? (rewards.lamp() > 1 ? 'Double-tap to light it for 6 minutes' : 'Double-tap to light it for 2 minutes') : '' })));
}
const compassView = createCompassView({
  getView: () => {
    // the nearest mine within a few kilometres (looked up again once a second, or after a long step)
    const now = performance.now();
    if (now > compassAim.t || Math.hypot(P.x - compassAim.x, P.z - compassAim.z) > 40) {
      const site = side.on ? { x: 0, z: 0 } : sitesWithin(compassAim.kind, P.x, P.z, compassAim.kind === 'ruin' ? 6000 : 3000)[0]; // (on the other side it knows only the lens)
      Object.assign(compassAim, { t: now + 1000, x: P.x, z: P.z, site: site ? { x: site.x, z: site.z } : null });
    }
    return { bearing: cam.yaw + Math.PI, x: P.x, z: P.z, target: compassAim.site }; // the camera looks back along its offset
  },
  onClose: () => document.body.classList.remove('compass-out'),
});
// making and building takes a few seconds: one gauge for gear, a tent, a telescope and a raft
const work = createWork({ progress, rate: DEBUG.has('fast') ? 12 : 1 }); // ?fast: for screenshots and testing
const actions = createActions({ P, fires, fx, progress, onPickup: (txt) => inventory.flash(txt), onCamp: campChanged, onSign: signPlaced,
  burnMins: (n) => rewards.burn(n), bigFire: () => rewards.bigFire(),
  chopSwings: () => rewards.value('chop', crafting.has('pickaxe') ? 2 : 3), // the sturdy pick fells a tree in two
  onFelled: (tree) => homes.onFelled(tree) }); // a tree felled on your plot stays down while your home stands
// what grows on each terrain and can be picked where it stands (see biomeProps.js)
// a lucky letter: what a message bottle holds (fortunes.js)
const letter = createLetter({ tt });
/** a note out of a bottle: shown, with a fortune folded in, and kept in the bag's Notes to read again */
function readLetter({ from = '', note = '', orig = '', sea = false, id = null, owner = null } = {}) {
  const fortune = drawFortune();
  from = shown(from, tt('Someone')); const said = shown(note, tt('(hidden for its words)'));
  progress.keepLetter({ from, note: said, fortune });
  // a note someone wrote: it can be reported, and its writer blocked
  const about = note && (id || owner) ? () => safety.about({ kind: 'bottle', id, owner, name: from, body: note }) : null;
  letter.show({ from, note: said, orig: orig ? shown(orig, '') : '', sea, fortune, about, aboutLabel: tt('Report or block') });
  saveAll();
}
const GATHERED = new Set(['berry', 'fruit', 'mushroom']); // (what the Picking Gloves gather twice as much of)
const gathering = Object.create(progress, { addItem: { value: (id, n) => progress.addItem(id, GATHERED.has(id) ? n * rewards.value('pick', 1) : n) } });
const props = createBiomeProps({ scene, world, P, progress: gathering, fx, onPickup: (txt) => inventory.flash(rewards.value('pick', 1) > 1 && /^(Berries|Glow cap|Cactus fruit) /.test(txt) ? txt.replace(/\d+$/, (n) => n * 2) : txt), onLetter: (o) => readLetter(o) });
// bot explorers (?bots=N to change how many, 0 for none): they walk to what grows nearby, the water, a fire
const bots = createBots({ scene, camera, world, fx, props, count: DEBUG.has('bots') ? Math.max(0, Math.min(12, parseInt(DEBUG.get('bots'), 10) || 0)) : 5,
  plain: tt('Explorer'), plainLang: isKo ? 'ko' : 'en', keepOut: (x, z) => !!homes.occupied(x, z, 0.5) }); // (nobody strolls through a house)
if (NET_LOCAL) setTimeout(() => { window.__bots = bots.list; window.__botsApi = bots; window.__props = props; window.__THREE = THREE; window.__renderer = renderer; window.__vehicles = vehicles; window.__mines = mines; window.__farwood = farwood; window.__landmap = landMap; window.__ruins = ruins; window.__lookouts = lookouts; window.__sfx = sfx; window.__soundscape = soundscape; window.__hero = hero; window.__crafting = crafting; window.__automaton = automaton; window.__models = models; window.__g = { side, bridges, physics, blossomView, lenses, meteors, lightning, devils, farland, clouds, AIR, echoes, treasures, spotOf, placeOf, placeFor, beacons, museum, ocean, underwater, dive, seaLife, dolphins, seaFlora, seaModels, seasons, wonders, flora, swampWater, swampLife, wading, grapple, work, fishing, fires, progress, actions, P, raft, props, vehicles, mines, ruins, lookouts, crafting, automaton, camp, cam, scene, camera, hero, bots, emotes, weather, env, world, placeAt, holdTime, serverNow, mineSites, ruinSites, sample, biome, tour, glider, turnLamp, crafting, animals, hunting, radio, nearestZone, zoneAt, vehicles, autoRes: AUTO_RES, autoResTick: autoRes, post, coffee, openCoffee, trade, playerCard, askBar, cook, eatFruit, inventory, friends, net, driverView, camPrefs, bottles, diary, feedback, letter, signs, input, lookbook, creator, homes, iglooGame, openIgloo, claimPlot, wdb, safety, readLetter, renderMe }; window.__map = map; window.__tipsNow = () => gameTips.showNow(); }); // testing aid (and tools/showcase-shots.py)
const fishing = createFishing({
  scene, P, hero, progress, fx, getWeather: () => weather.state, onPickup: (txt) => inventory.flash(txt),
  gifts: { bite: () => rewards.value('bite', 1), strain: () => rewards.value('strain', 1), glow: () => (rewards.on('glowfloat') ? env.light.night : 0) },
  onCatch: ({ species, cm, big }) => { net.event('catch', { sp: species, cm, big }); tour.event('caught'); diary.note('fish', tt(species)); },
});
// the ring, and what it plays back (echoes.js)
const echoCtx = { indoors: false, under: false, afoot: false };
const echoes = createEchoes({
  scene, camera, P, progress, tt, secs: () => serverNow() / 1000, time: worldTime, myId: () => net.myId || '',
  treasures, place: (id) => { const q = spotOf(id); if (!q) return ''; return regionName(Math.floor(q.x / REGION), Math.floor(q.z / REGION), biome(sample(q.x, q.z))); },
  busy: () => !started || tour.active || coffee.active || iglooGame.active || map.open || fishing.active || hunting.scoped || hunting.down || driverView.on || decor.on || !!document.querySelector('.screen:not([hidden])') || !document.getElementById('bag').hidden || document.getElementById('toast').classList.contains('on'),
});
const emotes = createEmotes({ onEmote: (k) => net.event('emote', { k }) });
const raft = createRafts({ scene, P, hero, progress, fx, onPickup: (txt) => inventory.flash(txt), work, models, sail: () => rewards.value('sail', 0) });
raft.setMe(() => net.myId); // (who you are on the shared world: a rider along on your boat sits in it)
bots.setRafts(raft); // a bot may hop on your raft now and then
fishing.setBoat(raft); // and you can fish from one lying still
models.onWaiting((n) => { let on = false; try { on = started; } catch { /* not yet */ } appWaiting(on ? n : 0); }); // a model the game waits on: a small note in the app
// the grapple (Lv.20): a wire into a tree ahead, hauled to it, from tree to tree in the air (grapple.js)
/* the grapple hook is a piece of gear: made at the workbench from Lv.10 (crafting.js: 30 iron ore, 10 wood), and the
   team always has one (admin.js); worn or not from the bag with a double tap; worn, its button sits over Run */
const GRAPPLE_WORN = 'echo-grapple-worn';
const madeGrapple = () => { try { return crafting.has('grapple'); } catch { return false; } }; // (crafting is set up a little further down)
const grappleOwned = () => madeGrapple() || (!NET_LOCAL ? store.mode === 'account' && isAdmin(store.uid) : DEBUG.has('grapple'));
// on or off: kept with the save (progress.js), so it stays on when you come back; this browser's own note is the
// fallback for a save from before that
let grappleWornLocal = (() => { try { return localStorage.getItem(GRAPPLE_WORN) === '1'; } catch { return false; } })();
const wornNow = () => (progress.state.grappleWorn != null ? progress.state.grappleWorn : grappleWornLocal);
function wearGrapple(on) {
  grappleWornLocal = !!on;
  progress.setGrappleWorn(!!on);
  try { localStorage.setItem(GRAPPLE_WORN, on ? '1' : ''); } catch { /* not kept */ }
  const grappleWorn = !!on;
  if (!grappleWorn) { grapple.reset(); if (lensSide.hook) lensSide.hook.reset(); if (whorlSide.hook) whorlSide.hook.reset(); }
  progress.toast('Grapple Hook', tt(grappleWorn ? 'On · its button is over Run' : 'Taken off'), '');
}
const FIST = [0, -0.06, 0];
const hookHands = (top, low) => { if (!hero.root.visible) return false; hero.point('handR', FIST, top); hero.point('handL', FIST, low); return true; }, hookModel = () => models.make('grappleHook', { raw: true });
const grapple = createGrapple({ scene, P, world, fx, sfx, buzz,
  canUse: () => wornNow() && grappleOwned() && !museum.inside && !mines.inside() && !indoorsNow(), // (not in the museum's hall, a mine, a house's room or an igloo)
  // no tree hooked through a wall or a roof, and the wire draws you in only as far as the walls let it (physics.js)
  lineBlocked: (ax, ay, az, bx, by, bz) => physics.lineBlocked(ax, ay, az, bx, by, bz) || bridges.crosses(ax, ay, az, bx, by, bz),
  moveTo: (x, y, z) => physics.moveTo(P, x, y, z),
  // the line leaves the right fist (the one it is thrown with, and the upper one on the rope); on the wire it runs on
  // through the left fist below it. The fist: 6 cm down the hand from the wrist (as tools/grapple.blend.py has it)
  hands: hookHands, hookModel,
  level: () => progress.state.lvl }); // (from Lv.11 it reaches a little further each level: grappleReach)
const winged = () => !!(progress.wing && progress.wing.on);
/* the wingsuit (wingsuit.js): from the other side's vale; while it is worn it opens where the paraglider would */
const wingsuit = (() => {
  const near = [], floor = (x, z, y = -1e9) => Math.max(world.groundAt(x, z) ?? -1e9, sample(x, z).h, bridges.floorAt(x, z, y, 0.1) ?? -1e9), at = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  return createWingsuit({ scene, P, hero, cam, fx, sfx, buzz, tt, smoke: 0x9a9690, eye: () => camera.position, may: () => !indoorsNow(), reach: () => (P.jumpReach || 0) + 0.8,
    hint: () => progress.toast('Wingsuit', tt('You fly'), tt('Stick to turn · look down to dive, up to climb on your speed')), onDown() { falls.reset(); refreshContext(); },
    world: {
      ground: floor, sea: () => WATER_LEVEL, ceiling: (x, z, y) => (curl.within ? y + 1.5 : Infinity),
      // a slope one flies at pushes the air up it; a dust devil's is warm
      lift(o) { if (curl.within) return -Math.min(9, 3 + 0.06 * Math.max(0, o.y - Math.max(0, sample(o.x, o.z).h))); /* (the hills curl up: let down) */ const s = Math.sin(o.hdg), c = Math.cos(o.hdg), h = sample(o.x, o.z).h, up = (sample(o.x + s * 45, o.z + c * 45).h - h) / 45, k = Math.max(0, 1 - (o.y - Math.max(0, h)) / 90); return (up > 0.12 ? Math.min(9, up * 13) * k : 0) + 2.5 * devilLift(devils.list, o.x, o.y, o.z); },
      // trees, rocks and pillars; the great falls' cliffs; and a rope bridge: down onto its planks (floor), along its side
      clear(o) {
        let n = null; world.obstaclesNear(o.x, o.z, near);
        for (const q of near) { if (o.y + 1.35 < q.y0 || o.y + 0.65 > q.y1) continue; const dx = o.x - q.x, dz = o.z - q.z, rr = q.r + 0.4, l = Math.hypot(dx, dz) || 1e-4; if (l >= rr) continue; o.x = q.x + (dx / l) * rr; o.z = q.z + (dz / l) * rr; n = [dx / l, dz / l]; }
        at.x = o.x; at.y = o.y; at.z = o.z; at.vx = at.vz = 0; const f = offCliff(at, (x, z) => world.groundAt(x, z) ?? sample(x, z).h, 1.2); if (f) { o.x = at.x; o.z = at.z; n = [f[0], f[1]]; }
        const b = bridges.bump(o.x, o.z, o.y, 1.35); if (b) { o.x = b[2]; o.z = b[3]; n = [b[0], b[1]]; } return n; // (a rope bridge's side)
      },
    } });
})();
const glider = joinWings(createGlider({ scene, P, progress, models, fx, obstacles: (x, z, out) => world.obstaclesNear(x, z, out), thermal: (x, y, z) => devilLift(devils.list, x, y, z), deck: bridges, open: () => tour.wingOpen, down: () => curl.within }), wingsuit, winged); // (trees, rocks and pillars: glanced off) // paragliding from Lv.8
/** inside a home: a house's room or an igloo (no rides, no wing in there) */
const indoorsNow = () => homes.cabin.placed || homes.inIgloo;
const canGlide = () => !curl.within && !indoorsNow() && !(P.deck && P.grounded) && glider.canDeploy(); // (never off a floor up in the house's room, nor through a rope bridge's side ropes: over them first)
// level-gated rides (V or the Ride panel): a scooter, a buggy, a hovercraft (see vehicles.js)
const vehicles = createVehicles({ scene, P, progress, world, fires, fx, build: work, mountOnSummon: true, ownSpeed: () => RUN * (P.pace || 1) * (progress.perks.run || 1), gifts: { call: () => rewards.value('call', 0), beam: () => rewards.value('beam', 1) } }); // called behind the gauge, ridden at once, stowed on stepping off
physics.setHulls(() => [...raft.colliders(), ...vehicles.colliders()]); // a raft and a parked ride are things you walk into
// the buggy's driver's seat: a first-person view, with the camera settings it needs laid over the player's own
const driverView = createDriverView({
  camera, cam, hero, vehicles, tt, renderer, daylight: () => env.light.day,
  onChange: (on) => {
    if (on) { setMenu(false); setEmoteMenu(false); setTravelMenu(false); vehicles.closeMenu(); inventory.close(); crafting.close?.(); } // the seat has no menus
    refreshContext(); paintCamPrefs(); hudLayout.request();
  },
});
/** what the camera does right now: the player's choices, except in the driver's seat (joystick and camera turn
 *  together, and turning the camera keeps your way) */
const camNow = () => (driverView.on ? { follow: true, steer: false } : camPrefs);
function paintCamPrefs() {
  for (const [id, key] of [['setCamFollow', 'follow'], ['setCamSteer', 'steer']]) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.checked = camNow()[key]; el.disabled = driverView.on;
    el.closest('label')?.classList.toggle('forced', driverView.on);
  }
  const note = document.getElementById('setCamNote');
  if (note) note.hidden = !driverView.on;
}
// gear made from what you bring back (see crafting.js), and the mines that ask whether you carry it
const folkLvl = () => Math.min(99, parseInt(DEBUG.get('qlvl'), 10) || 0) || progress.state.lvl || 1; // (testing aid: ?qlvl=12, the people as they are to somebody of that level; your own stays as it is)
const crafting = createCrafting({ progress, P, build: work, gifts: () => { const q = { own: rewards.own, done: rewards.done, at: side.on ? null : P, ko: isKo, lvl: folkLvl(), now: rewards.now }; return { parts: giftParts(q), ...giftHead(q) }; }, onMade: (id) => { if (id === 'lantern') hero.lanternBoost(crafting.bonus('lantern')); if (id === 'grapple' && !wornNow()) wearGrapple(true); inventory.refresh(); } }); // (a new grapple goes straight on)
if (crafting.has('lantern')) hero.lanternBoost(crafting.bonus('lantern'));
// mines in the mountains: a timbered mouth, a stone tunnel and seams of ore to work (see mines.js)
const mines = createMines({ scene, world, P, progress, fx, hero, hasGear: (id) => crafting.has(id), onDug: (key) => {
  if (dugMines.has(key)) return; dugMines.add(key);
  const was = goals.goal; if (progress.findMine(key)) progress.gain(15); // (a seam by the mouth counts as well as one inside)
  if (was && was.id === 'mine:' + key) { progress.toast('Quest complete', tt('Something out of the old mine'), '+30 XP'); progress.gain(30); buzz('medium'); }
} });
const dugMines = new Set(); // (mines something was taken out of since the game opened: goals.js)
// old ruins: a broken ring of columns with an altar and three runes (see ruins.js)
// the great light over the altar when a rune lights: one of three at random (?runefx=1|2|3 holds one; ?runedemo shows them)
const runeVeil = document.createElement('div'); // its flash over the screen (over the world, under the controls)
runeVeil.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;';
canvas.insertAdjacentElement('afterend', runeVeil);
const runeFx = createRuneFx({ scene, camera, variant: pickRuneFx(location.search), ground: (x, z) => Math.max(sample(x, z).h, 0), pxHeight: () => (post.target ? post.target.height : renderer.domElement.height), veil: runeVeil,
  woods: (x, z, r) => world.obstaclesNear(x, z, [], r), clear: (x, z, r) => { if (world.hideTreesNear) world.hideTreesNear(x, z, r); } });
const ruins = createRuins({ scene, world, P, progress, fx, onRelic: () => saveAll(), onFirst: () => echoes.altar(), onLit: (r, step, n) => { runeDemoLeft = 0; runeFx.play(r.x, r.altarY, r.z, step / n, { from: P }); } }); // (a real rune ends the demo)
// treehouse lookouts in the forest and the jungle: a ladder, a spyglass, a hammock (see lookouts.js)
const lookouts = createLookouts({ scene, world, P, progress, sitesWithin,
  otherFires: () => fires.list.filter((f) => !f.mine && fires.isLit(f)) });
// your camp: a tent to rest in and a telescope for the night sky (see camp.js)
const tonight = createTonight({ progress, tt, now: serverNow, night: () => env.light.night > 0.6 }); // the aurora promised to somebody new (tonight.js)
const camp = createCamp({ scene, world, P, progress, fx, time: serverNow, build: work, freeTent: () => rewards.on('lighttent'), freeScope: () => tonight.free, onScope: () => { if (tonight.free) tonight.spent(); }, warm: () => rewards.value('warm', 1), onFind: (c, first) => buzz(first ? 'medium' : 'light') }); // a constellation lit up in the glass
// a CC0 automaton (GLTFLoader) stands by the nearest mine and waves you in
const automaton = createAutomaton({ scene, P, mines });
/* homes: a log house raised step by step from wood and ore, and an igloo stacked from snow blocks in a little game of
   its own (homes.js, igloo.js). Everyone's are kept on the server, so a home stands for all to see when its owner is
   away, and no one can build over it. */
/** the world's own places a plot must keep clear of (and what stands there), or null */
function plotBlocked(x, z, R) {
  if (campsNear(x, z, R + 26).length) return 'Too close to a meeting camp';
  if (sitesWithin('mine', x, z, R + 22).length) return 'Too close to a mine';
  if (sitesWithin('ruin', x, z, R + 18).length) return 'Too close to the ruins';
  if (sitesWithin('lookout', x, z, R + 9).length) return 'Too close to a treehouse';
  { const b = bridgePlot(x, z, R); if (b) return b === 'timber' ? 'Too close to a bridge' : 'Too close to a rope bridge'; }
  if (folk.blocks(x, z, R)) return "Too close to someone's home";
  for (const f of fires.list) if (Math.hypot(f.x - x, f.z - z) < R + 1.5) return 'A campfire is in the way';
  for (const s of signs.list) if (Math.hypot(s.x - x, s.z - z) < R + 0.5) return 'A sign is in the way';
  return null;
}
const homes = createHomes({
  scene, world, P, progress, fx, sfx, build: work, blocked: plotBlocked, onSave: homeSaved,
  night: () => env.light.night, tentAt: () => camp.tent, me: myName,
  moveTo: (x, z, face) => placeAt(x, z, face), // out of a house whose walls went up round you
  worldTime, // (the wall clock in the house's room)
  fit: () => hero.fit, // (your own body, for the seats in it)
  warm: () => rewards.value('warm', 1), // (a warm blanket)
});
homes.onRested = (r) => { hunting.heal(r.hp); saveAll(); };
homes.onWarm = (hp) => hunting.heal(hp); // hands to the stove in the house's room
/* the people of the land (folk/): in lone houses and out in the open, a story to every four of them */
const FOLK_LOG = [['chair', -2.4, -1.2, Math.PI / 2], ['rockingChair', 4.7, -1.2, -Math.PI / 2], ['bed', 3.4, 2.7, Math.PI]].map(([key, x, z, r]) => ({ key, x, z, r })); // (what stands in a log house of theirs)
const folk = createFolk({
  scene, camera, P, world, homes, fires, progress, rewards, bots, tt, ko: isKo, sfx, hero, serverNow, buzz: (k) => buzz(k), lvl: folkLvl,
  deck: (x, z) => bridges.standY(x, z), layout: (style) => encodeLayout(style === 'log' ? FOLK_LOG : firstRoom(style), extrasOf(kindShape(style))),
  // free to be spoken to: on your own two feet, with nothing else going on
  can: () => started && folkAfoot() && !side.busy && !tour.active && !actions.busy && !work.busy && !hunting.down && !hunting.scoped && !coffee.active && !iglooGame.active && !map.open && !fishing.active
    && !feedback.active && !bottles.busy && !bottles.writing && !treasures.busy && !echoes.reading && !homes.placing && !homes.busy && !camp.busy && !camp.observing && !driverView.on && !decor.on && !ruins.busy && !mines.busy && !props.busy
    && document.getElementById('bag').hidden && !document.querySelector('.screen:not([hidden])'),
  afoot: () => folkAfoot(), stay: () => !side.busy && !hunting.down,
  covered: () => map.open || tour.active || coffee.active || iglooGame.active || decor.on || camp.observing || lookouts.scoping || hunting.scoped || indoorsNow(),
  ownSpeed: () => RUN * (P.pace || 1) * (P.runPace || 1),
  moveTo: (x, z, face) => { placeAt(x, z, face); cam.dist = cam.cur = 6; },
  onTalk: (on) => { if (on) { setMenu(false); setEmoteMenu(false); inventory.close(); emotes.stop(); P.vx = P.vz = 0; } refreshContext(); },
  look: (a) => { cam.yaw = a + Math.PI; P.face = a; }, // (while the eye is elsewhere: on coming back the flag is ahead)
  onSit: () => refreshContext(), onStep: () => { if ((progress.state.lvl || 1) >= FREE_LVL) stepped = true; },
  hasRide: (k) => vehicles.has(k) && !(DEBUG.has('first') && !rewards.done[FAVOUR]), // (testing aid: ?first, the plaza as somebody new finds it)
  showRide: (k) => (vehicles.loaded(k) ? vehicles.ghost(k) : null),
  onRide: () => { setTimeout(() => { if (started && tonight.promise()) saveAll(); }, 9000); }, // (the first friend's buggy; and with it the word about tonight)
  emote: () => emotes.current, doEmote: (k) => { setEmoteMenu(false); emotes.play(k); },
  firework: (x, y, z) => gifts.firework(x, y, z, { star: true }),
  onChange: () => { inventory.refresh(); map.request(); saveAll(); },
});
/* the first days: the next thing worth a look (goals.js), the aurora of the evening they were told of (tonight.js), a friend's link (invite.js) */
const HUD_MENU = () => side.busy || tour.active || map.open || indoorsNow() || folk.talking || document.body.classList.contains('fight');
const goals = createGoals({
  land: { h: (x, z) => sample(x, z).h, slick: (x, z) => !progress.crampons && !rewards.on('snowgrips') && biome(sample(x, z)) === 'snow' && winterAt(x, z) < 0.5, bridges: bridgeList(), deck: (x, z) => bridges.floorAt(x, z, 1e9, 0.1) },
  aloft: () => glider.active || P.swim && P.dive,
  scene, camera, ground: (x, z) => Math.max(world.groundAt(x, z) ?? -1e9, sample(x, z).h), altar: () => { const r = sitesWithin('ruin', P.x, P.z, ALTAR_M)[0]; return r && progress.visited('ruin', r.key) && !progress.state.ruins.has(r.key) ? r.key : null; },
  mapUp: () => map.open && started && !tour.active, // (the line goes behind the open map; its place on it stays)
  look: () => { const s = sitesWithin('lookout', P.x, P.z, LOOK_M)[0], L = s && lookouts.list.find((q) => q.key === s.key); return L && !(progress.state.lookouts || []).includes(s.key) ? { key: s.key, in: P.y > L.deckY - 0.4 } : null; },
  mine: () => { const m = mines.inside(), s = m || sitesWithin('mine', P.x, P.z, MINE_M)[0]; return s && !dugMines.has(s.key) ? { key: s.key, in: !!m } : null; },
  host: document.getElementById('leftStack'), P, tt, lvl: () => (DEBUG.has('first') ? 1 : progress.state.lvl || 1), friend: () => folk.friend,
  list: () => {
    const out = [];
    for (const kind of ['mine', 'lookout', 'ruin']) for (const s of sitesWithin(kind, P.x, P.z, 3600)) if (!(kind === 'mine' ? progress.state.mines.has(s.key) : kind === 'lookout' ? (progress.state.lookouts || []).includes(s.key) : progress.visited('ruin', s.key))) out.push({ kind, key: s.key, x: s.x, z: s.z, ...(kind === 'mine' ? { sign: { x: s.x + Math.sin(s.face) * 6.5, z: s.z + Math.cos(s.face) * 6.5 } } : kind === 'lookout' ? { sign: ladderFoot(s) } : {}) }); // (a mine's light: before its mouth; a treehouse's: at the foot of its ladder)
    return [...out, ...folk.strangers()];
  },
  seen: () => ({ mine: progress.minesFound(), lookout: (progress.state.lookouts || []).length, ruin: progress.state.visited.size, person: folk.met }),
  can: () => started && performance.now() - beganAt > 7000 && performance.now() > hushTill && !P.swim && !glider.active, hidden: () => !started || HUD_MENU() || folk.racing,
  onOpen: () => { if (!side.held && !side.trial && !map.open) map.toggle(); }, onChange: () => map.request(),
});
let hushTill = 0; // (somebody new is being told the first words till then: the next goal and the little tips come after)
let beganAt = 0, tonightK = 0, tonightT = 0, tonightHeld = false, tonightSaid = false;
/* after the first days: the land is yours, an igloo on the snow (nextSteps.js) */
const nextCard = createCard({ tt }), glint = createGlint({ there: (w) => w === 'water' && folkAfoot() && !!raft.launchSpot() });
function twinkle(b, on) { if (b.classList.contains('twinkle') === on && (!on || b.lastElementChild)) return; b.classList.toggle('twinkle', on); if (on) b.append(document.createElement('i'), document.createElement('i')); else b.querySelectorAll(':scope>i').forEach((q) => q.remove()); }
let stepped = false, heldGoal = false, freeFrom = 0, cardAid = ['free', 'igloo'].includes(DEBUG.get('tip')) ? DEBUG.get('tip') : '';
/** is nothing else going on that a card would come down on? */
const calm = () => folkAfoot() && !HUD_MENU() && !folk.racing && !nextCard.open && performance.now() > hushTill && !actions.busy && !work.busy && !fishing.active && !hunting.scoped && !hunting.down && !coffee.active && !iglooGame.active && !decor.on && !homes.placing && !homes.busy
  && !camp.busy && !camp.observing && !driverView.on && !feedback.active && !bottles.busy && !bottles.writing && !treasures.busy && !echoes.reading && !ruins.busy && !mines.busy && runeFx.cine.w <= 0 && !document.getElementById('toast').classList.contains('on')
  && document.getElementById('bag').hidden && document.getElementById('setMenu').hidden && document.getElementById('tray').hidden && homeMenu.hidden && !document.querySelector('.screen:not([hidden]),.dlg:not([hidden])');
function showNext(id) {
  toldNext(progress, id); saveAll(); P.vx = P.vz = 0; input.reset(); emotes.stop(); buzz('medium'); sfx.play('levelup', { vol: 0.35, jitter: 0 });
  nextCard.show(id, { ok: () => { if (id !== 'igloo') return; if (!homesWrite()) progress.toast('Home', tt('Sign in to build a home'), tt('Homes stay in the world for everyone to see')); else homes.startPlacing('igloo'); },
    done: () => { input.reset(); if (id === 'free') glint.start('home'); refreshContext(); } });
}
function nextSteps() {
  const lvl = progress.state.lvl || 1, has = !!homes.igloo;
  if (cardAid) { if (calm()) { const id = cardAid; cardAid = ''; showNext(id); } return true; }
  if (lvl >= FREE_LVL && !wasTold(progress, 'free')) {
    if (!freeFrom) freeFrom = performance.now();
    if (goals.goal) heldGoal = true; else if (heldGoal) { heldGoal = false; stepped = true; } // (what they were on their way to is done)
    if (lvl >= KNOWS_LVL) toldNext(progress, 'free');
    else if (freeNow({ lvl, told: false, busy: !!goals.goal || folk.pins().length > 0, stepped, waited: performance.now() - freeFrom }) && calm()) { showNext('free'); return true; }
  }
  if (has && !wasTold(progress, 'igloo')) toldNext(progress, 'igloo');
  if (iglooNow({ lvl, open: iglooOpen(progress, has), snow: onSnow() }) && calm()) { showNext('igloo'); return true; }
  return false;
}
/** once a second: the word about tonight for whoever has played a while; the evening it was given for */
function firstDays(dt) {
  goals.update(dt);
  const dark = env.light.night > 0.55 && !side.on, on = started && !tour.active && (tonight.on || DEBUG.has('aurora')); // (testing aid: ?aurora&t=0.93)
  tonightK += ((on && !side.on ? 1 : 0) - tonightK) * Math.min(1, dt * 0.4);
  if ((tonightT -= dt) > 0) return; tonightT = 1;
  if (!started || tour.active || side.busy || folk.talking) return;
  const played = performance.now() - beganAt;
  if (played > 6000 && nextSteps()) return;
  if (played > 24000 && tonight.keep()) { saveAll(); tonightSaid = env.light.night > 0.6; }
  else if (played > 240000 && !folk.friend.asked && tonight.promise()) saveAll();
  if (on && dark && !tonightSaid) { tonightSaid = true; progress.toast('Aurora', tt('The aurora is out, as promised'), tt('Look up at the sky')); }
  if ((on && dark) !== tonightHeld) { tonightHeld = on && dark; weather.steer(tonightHeld ? 'fair' : null); } // (clear skies for it)
}
const invite = createInvite();
/** the world's list says where a player is only roughly: once they are seen for themselves, the last few steps to their side */
function stepUp(id, q) {
  const t0 = performance.now(), look = setInterval(() => {
    const p = net.peers.get(id), b = p && p.heard && p.buf.length ? p.buf[p.buf.length - 1] : null; if (!b && performance.now() - t0 < 14000) return;
    clearInterval(look); if (!b || Math.hypot(P.x - q.x, P.z - q.z) > 6 || Math.hypot(b.x - P.x, b.z - P.z) < 9) return;
    const s = beside(b.x, b.z, (x, z) => sample(x, z).h, 12); if (s) placeAt(s.x, s.z, s.face);
  }, 400);
}
/** come in on a friend's link: beside them as soon as they are seen among the players online */
function meetFriend(fresh) {
  const inv = invite.now; if (!inv) return; const t0 = performance.now();
  try { if (new URLSearchParams(location.search).has(INVITE_PARAM)) history.replaceState(null, '', cleanHref(location.href, [INVITE_PARAM])); } catch { /* as it is, then */ }
  const look = setInterval(() => {
    if (!started) return;
    const f = findFriend(inv, net.onlinePeers, (id) => id.replace(/-[^-]*$/, ''));
    if (!f && performance.now() - t0 < LOOK_FOR * 1000) return;
    clearInterval(look); invite.done();
    if (!f) { progress.toast('Friend', tt('Your friend is not here right now'), fresh ? tt('This is where they were') : ''); return; }
    const near = Math.hypot(f.x - P.x, f.z - P.z) < 45, title = tt('You arrive next to {name}', { name: f.name });
    if (near) { progress.toast('Friend', tt('{name} is right here', { name: f.name }), tt('Wave from the emotes to say hello')); return; }
    const q = beside(f.x, f.z, (x, z) => sample(x, z).h) || { x: f.x, z: f.z, face: 0 };
    const go = () => { if (teleport(q.x, q.z, q.face, title, tt('Wave from the emotes to say hello'))) stepUp(f.id, q); };
    if (fresh) go(); else askInvite(f, go);
  }, 500);
}
/* what some of the things they give do in the world: flowers, smoke, fireworks, what stands before your house (folk/gifts.js) */
const WINDY = { storm: 1, rain: 0.6, cloudy: 0.35, fog: 0.08 };
let onBench = false; // (on a plaza's bench: set each frame)
const gifts = createGifts({
  scene, P, camera, progress, rewards, sfx, tt, hero, radio: { get on() { return radio.on; }, rideOn: () => radio.rideOn(), rideOff: () => radio.rideOff() }, plotR: PLOT_R.house, name: myName,
  ground: (x, z) => sample(x, z).h, sea: (x, z) => (sample(x, z).h < -0.3 ? ocean.heightAt(x, z) : null),
  night: () => env.light.night, wind: () => { const t = performance.now() / 1000; return Math.min(1, (WINDY[weather.state] ?? 0.16) * (0.7 + 0.3 * Math.sin(t * 0.21) + 0.25 * Math.sin(t * 0.53 + 1)) + sandWind.here * 0.7); },
  sitting: () => folk.sitting || !!actions.sitting || onBench || /^(sit|floorSit)$/.test(homes.cabin.acting), inAir: () => glider.active, riding: () => !!(vehicles.riding || raft.aboard || dolphins.riding),
  hidden: () => side.on || indoorsNow() || mines.inside() || museum.inside, house: () => homes.myHouse, stories: () => folk.ended, free: (x, z) => !homes.occupied(x, z, 0.4) && !folk.blocks(x, z, 1),
  clear: (x, z) => { if (world.hideTreesNear) world.hideTreesNear(x, z, 1.6); }, tell: (d) => net.event('bloom', d),
});
if (NET_LOCAL) { window.__folk = folk; window.__gifts = gifts; window.__rewards = rewards; window.__goals = goals; } // (for looking at them while testing)
const ENDING = { id: +DEBUG.get('ending') || 0, t: 0 }; // ?ending=1 … 24: look at the end of a story, and nothing given for it
const folkAfoot = () => P.grounded && !P.swim && !raft.aboard && !raft.busy && !vehicles.riding && !glider.active && !dolphins.riding && !lookouts.holding && !homes.holding && !actions.sitting && !indoorsNow() && !mines.inside() && !museum.inside && !grapple.busy;
// stacking the igloo: its own full-screen game
const iglooGame = createIglooGame({
  tt, sfx,
  onChange: (shape) => homes.noteIglooShape(shape),
  onSave: (shape, done, noDoor) => { homes.setIglooShape(shape, done); if (noDoor && homes.igloo && !homes.igloo.done) progress.toast('Igloo', tt('Almost there'), tt('Put up the entrance to finish')); },
  onClose: () => { input.reset(); refreshContext(); saveAll(); }, // (no finger left held down on the world)
});
function openIgloo() {
  const ig = homes.igloo;
  if (!ig || homes.busy) return;
  setMenu(false); setHomeMenu(false); inventory.close(); emotes.stop();
  P.vx = P.vz = 0;
  input.reset();
  iglooGame.open(ig.shape);
}
const decor = homes.cabin.decor; // furnishing your own room from above (the Interior mode: setDecor below)
let decorFade = null; // { on, t, cut }: the dip to dark on the way in or out
const homesWrite = () => NET_LOCAL || wdb.canWrite; // a home is for everyone to see: it needs an account
/* a home changed (or came down): to the server (a moment later, so a run of changes is one write) and to the players
   about you now */
const homeSaveT = {}, homeTries = {};
function homeSaved(kind, rec, old = null) {
  clearTimeout(homeSaveT[kind]);
  if (!rec) {
    const at = old || {};
    net.event('homeGone', { k: kind, x: at.x, z: at.z });
    if (!NET_LOCAL) wdb.removeHome(kind);
    return;
  }
  net.event('home', { k: kind, x: rec.x, z: rec.z, f: +rec.face.toFixed(3), ti: rec.tier, st: rec.stage, sh: rec.shape || '0' });
  if (NET_LOCAL) return;
  homeTries[kind] = 0;
  homeSaveT[kind] = setTimeout(() => pushHome(kind), 900);
}
async function pushHome(kind) {
  const rec = kind === 'house' ? homes.house : homes.igloo;
  if (!rec || !wdb.canWrite) return;
  const r = await wdb.saveHome(kind, rec, myName());
  const now = kind === 'house' ? homes.house : homes.igloo;
  if (now !== rec) return; // taken down (or moved) meanwhile
  if (r.ok) return;
  if (/too close/i.test(r.why || '')) { // someone else's home was there first: ours is let go (and the players about hear so)
    homes.lose(kind); wdb.removeHome(kind); net.event('homeGone', { k: kind, x: rec.x, z: rec.z });
    refreshContext(); saveAll(); return;
  }
  if ((homeTries[kind] = (homeTries[kind] || 0) + 1) <= 4) homeSaveT[kind] = setTimeout(() => pushHome(kind), 15000 * homeTries[kind]); // (no connection: try again in a while)
}
/** on the way in: the server's copy of your homes is made to match your save (a write that was lost, a home taken
 *  down on a save that was then reset) */
async function syncMyHomes() {
  if (NET_LOCAL || !wdb.canWrite) return;
  const rows = await wdb.myHomes();
  if (!rows) return;
  for (const kind of ['house', 'igloo']) {
    const rec = kind === 'house' ? homes.house : homes.igloo, row = rows.find((r) => r.kind === kind);
    if (rec && (!row || Math.abs(row.x - rec.x) > 0.01 || Math.abs(row.z - rec.z) > 0.01 || row.tier !== rec.tier || row.stage !== rec.stage || row.shape !== rec.shape || row.done !== rec.done)) pushHome(kind);
    else if (!rec && row && Date.now() - row.at > 10 * 60e3) wdb.removeHome(kind); // (a fresh one may be another device's, its save not in yet)
  }
}
physics.setStatics(() => [...bridges.colliders(P.x, P.z), ...mines.colliders(), ...ruins.colliders(), ...lookouts.colliders(), ...automaton.colliders(), ...camp.colliders(), ...homes.colliders(), ...folk.colliders(), ...gifts.colliders(P.x, P.z, 6, []), ...museum.colliders(), ...(seasons.party ? seasons.party.colliders(P.x, P.z) : []), ...(P.swim || P.y < 0.5 ? seaFlora.colliders(P.x, P.z) : [])]); // walls, columns, automaton, tent and telescope, homes
physics.setIndoors(() => homes.indoorSolids()); // (in the house's room nothing of the world outside is in the way)
physics.setCeilings((x, z, y) => Math.min(homes.ceilingAt(x, z, y), mines.ceilingAt(x, z), museum.ceilingAt(x, z), bridges.ceilingAt(x, z))); // (roofs: a jump bumps its head under the eaves, not through)
physics.setRoofs((x, z) => { const m = museum.roofsAt(x, z), a = archRoofsAt(x, z), h = homes.roofsAt(x, z), d = bridges.roofsAt(x, z); return m.length || a.length || d.length ? h.concat(m, a, d) : h; }); // (and the desert's rock arches: under the window you walk through, from the side the rock is a wall, its top somewhere to stand) // (the museum's roof too) // (and from the side they are walls, from above a place to stand)
physics.setDecks(bridges); // (the rope bridges: their planks carry you, their ropes hold you in)
// the first visit: a short walk through the basics before any sign-in, then a reel of what else is out there
const tour = createTour({
  scene, camera, P, cam, world, progress, actions, fires, fishing, inventory, map, campCost: CAMP_COST, glider, whales: echoes.whales, serverNow,
  base: null, // set when the walk begins
  teleport: placeAt,
  setTime: (t) => { holdTime(t); env.time = t; },
  holdSky: (on) => (on ? weather.hold('fair') : weather.release()),
  touching: () => input.touching, // (input is made just below; asked only once the walk is under way)
  onDone: tourDone,
});
// wild animals, the hunting grounds and the rifle (animals.js, zones.js, hunting.js)
const animals = createAnimals(scene);
/* the animal masks (folk/beasts.js): on your own feet, with nothing in hand, you go about as the animal. ?mask=wolf tries one on */
const MASK_TRY = BEASTS[DEBUG.get('mask')] ? DEBUG.get('mask') : '';
/* (on the other side of a sky lens too: in that scene, on that land) */
const maskScene = () => (lensSide.on ? lensSide.world.scene : scene), maskGround = (x, z) => (lensSide.on ? lensSide.ground(x, z) : sample(x, z).h), maskPuff = (x, y, z, n) => (lensSide.on ? lensSide : fx).smoke(x, y, z, n, 0xe8e2d4);
const mask = createMask({ scene: maskScene, ground: maskGround, animals, P, camera, hero, worn: () => rewards.value('beast', MASK_TRY), puff: (x, y, z) => { maskPuff(x, y, z, 10); sfx.play('pluck', { vol: 0.3, rate: 0.7, ui: true }); },
  free: () => started && (!side.busy || (lensSide.on && lensSide.free)) && !tour.active && !P.swim && !P.dive && !raft.aboard && !raft.busy && !vehicles.riding && !glider.active && !dolphins.riding && !lookouts.holding && !homes.holding && !homes.placing && !actions.sitting && !actions.busy && !work.busy
    && !indoorsNow() && !mines.inside() && !museum.inside && !grapple.busy && !folk.sitting && !folk.talking && !hunting.scoped && !hunting.down && !fishing.active && !coffee.active && !iglooGame.active && !decor.on && !camp.busy && !camp.observing && !driverView.on && !(lamp.k > 0.05) });
if (NET_LOCAL) window.__mask = mask; // (for looking at it from outside, as with the folk above)
/** another player in a mask: their animal under their name. Returns how high the name stands, or 0 */
const theirs = new Map();
function beastOf(p, n, dt) {
  const k = BEAST_KINDS[n - 1] || ''; let b = theirs.get(p.id);
  if (b && b.strayed) { b.off(); theirs.delete(p.id); b = null; } // (of the land one has come from)
  if (!k) { if (b) { b.off(); theirs.delete(p.id); maskPuff(p.P.x, p.P.y + 0.6, p.P.z, 8); } return 0; }
  if (!b) theirs.set(p.id, (b = createBeast(maskScene, animals, maskGround)));
  if (b.kind !== k) { if (!b.be(k)) return 0; maskPuff(p.P.x, p.P.y + 0.6, p.P.z, 8); }
  b.update(dt, performance.now(), p.P, p.v || 0, camera); return BEASTS[k].tag;
}
const swampLife = createSwampLife(scene); // the swamps' crocodiles, herons and cranes
// the sea's floor and what lives in it (seaFlora.js, seaLife.js; the scans are fetched only once the sea is near)
const seaModels = createSeaModels();
const seaFlora = createSeaFlora(scene, seaModels);
const seaLife = createSeaLife(scene, seaModels, ocean);
// a dolphin to ride: off to a far shore, or as far as you like (dolphinRide.js)
const dolphins = createDolphinRide({
  scene, P, hero, seaLife, ocean, camera, sfx, buzz: (k) => buzz(k), fx,
  taken: (x, z) => museumClear(x, z) || campsNear(x, z, 40).length > 0, solids: (x, z) => world.solidsNear(x, z, []), floor: (x, z) => world.groundAt(x, z) ?? sample(x, z).h,
  can: () => !tour.active && !side.busy && !hunting.down && !hunting.scoped && !dive.fainting && !raft.busy && !raft.aboard && !vehicles.riding && !glider.active && !grapple.busy && !actions.busy && !fishing.active && !feedback.active && !treasures.busy,
  told: {
    offer: () => progress.toast('Dolphin', tt('A dolphin offers its back'), tt('It carries you to a far shore · get off whenever you like')),
    start: (m) => { emotes.stop(); refreshContext(); progress.toast('Dolphin', tt('Off to a far shore · {km} km', { km: (m / 1000).toFixed(1) }), tt('Get off whenever you like')); },
    arrive: (m) => { input.reset(); hubTick(true); wdb.nearby(P.x, P.z, true).then(loadNearby); refreshContext(); saveAll(); setTimeout(() => progress.toast('Dolphin', tt('The dolphins set you down {km} km away', { km: (m / 1000).toFixed(1) }), tt('They wait at sea for the next time')), 700); },
    off: () => { refreshContext(); saveAll(); },
  },
});
// the museum by the first meeting camp: everyone's biggest fish and sea creatures, the ruins' relics, bottle letters (museum.js)
const treasures = createTreasures({ scene, P, progress, onFound: (id) => { // (the book's hidden treasures: treasures.js)
  progress.toast('Treasure', tt(TREASURES[id].name), tt(TREASURES[id].blurb) + ' · ' + tt(PETS[id] ? 'Double-tap it in your bag and it goes along with you' : 'The museum has a case for it')); progress.gain(80); saveAll(); refreshContext();
} });
const petFlow = [0, 0];
const pets = createPets({ scene, P, camera, wear: (m, k) => { if (PETS[k].how === 'swim') causticize(m, null, { rim: 0.3, min: 0.2 }); return m; }, ready: (g) => compileFor(renderer, g, camera, scene, post.target).catch(() => {}),
  land: { look: () => physics.footing.look(), floor: (x, z, y) => homes.cabin.roomY ?? physics.footing.floor(x, z, y), nudge: (q) => physics.footing.nudge(q), dry: (x, z, y) => y > -0.25 && fallsWater(x, z) - y < 0.3 },
  sea: { depth: (x, z) => (fallsCurrent(x, z, petFlow) ? 0 : -sample(x, z).h), surf: (x, z) => ocean.heightAt(x, z), blow: (x, y, z) => ocean.spray(x, y, z, 9, 2.6, 0.05),
    splash: (x, z, n, up) => { ocean.spray(x, ocean.heightAt(x, z) + 0.05, z, n, up, 0.35); const d = Math.hypot(x - P.x, z - P.z); if (n > 9 && d < 40) sfx.play('splash' + (1 + Math.floor(Math.random() * 4)), { vol: (0.8 * (n / 22)) / (1 + d * 0.12), jitter: 0.12 }); } },
  afloat: { level: 0, is: (x, z) => sample(x, z).h < 0 && !fallsCurrent(x, z, petFlow), surf: (x, z) => ocean.heightAt(x, z) }, say: (what, d) => { if (!folk.talking) petSay(what, d); },
  wonder: (x, z) => { const r = sitesWithin('ruin', x, z, 60)[0]; if (r && !progress.state.ruins.has(r.key)) return r; const h = treasures.hear(x, z)[0]; return h && h.d < 120 ? h : null; } });
if (NET_LOCAL) window.__pets = pets; // (for looking at it from outside, as with the folk above)
/** may the one that walks be out (you are on your feet, where it can stand by you)? The whale: is there open sky over you */
const petCan = (swim = false) => (swim ? P.swim && !P.dive : !P.swim) && !raft.aboard && !raft.busy && !vehicles.riding && !glider.active && !dolphins.riding && !grapple.busy && !lookouts.holding && !hunting.down && !iglooGame.active && !coffee.active
  && (swim || !(P.y < -0.35 && sample(P.x, P.z).h < -0.35)) && !lookouts.list.some((L) => P.y > lookouts.deckY(L) - 0.6 && Math.hypot(L.x - P.x, L.z - P.z) < 9);
function petStep(dt, rain, over = false) { // (over: in the rolled land, roll/side.js)
  pets.be(petNow()); PET_AT.value.z = 0; if (!pets.kind) return; const h = sample(P.x, P.z).h, out = !indoorsNow() && !mines.inside() && !museum.inside;
  pets.update(dt, { can: over ? !P.swim && P.y > -0.35 : petCan(), swim: !over && petCan(true), rain: out && rain > 0.12 ? 1 : 0, night: env.light.night, view: cam.yaw + Math.PI, close: folk.talking ? 1.6 : 0, dive: !!P.dive,
    water: out && !glider.active && !(curl.closed > 0) && !(bio.fire > 0.3) && P.y < 9 && !hunting.down, boat: raft.aboard || !!vehicles.riding, afloat: P.swim || raft.aboard || dolphins.riding || (!!vehicles.riding && h < -0.6) });
  if (pets.body && pets.body.root.visible && PETS[pets.kind].how !== 'swim') { const q = pets.body.root; PET_AT.value.set(q.position.x + LOOP.dx, q.position.z + LOOP.dz, Math.min(1, q.scale.x), 0); }
}
const museum = createMuseum({ scene, P, seaModels, treasureModels: treasures.models, progress, tt, name: myName, canGive: () => NET_LOCAL || store.mode === 'account',
  db: NET_LOCAL ? null : { loadMuseum: () => wdb.loadMuseum(), giveToMuseum: (k, n, w) => wdb.giveToMuseum(k, n, w), giveLetter: (l, w) => wdb.giveLetter(l, w) },
  onChange: () => refreshContext() });
{ // its podium, steps and floor are ground to stand on (over the land under it)
  const g0 = world.groundAt ? world.groundAt.bind(world) : () => null;
  world.groundAt = (x, z) => museum.floorAt(x, z) ?? g0(x, z);
}
const wild = joinWild(joinWild(animals, swampLife), seaLife); // (the rifle, the harpoon and the health see them all as one)
const animalView = { x: 0, z: 1 }, lookV = new THREE.Vector3(); // where the camera looks, level (game comes in out of shot)
const hunting = createHunting({
  P, progress, animals: wild, hero, fx, work, crafting, tour, scene, ease: () => rewards.hurt() * mask.power.hurt, bearCoat: () => rewards.value('bear', 1), knife: () => rewards.value('dress', 1), // (a quilted vest, a bearhide coat, a hunter's knife)
  onRespawn: (spot) => {
    if (vehicles.riding) vehicles.dismount();
    if (raft.aboard) raft.stepOff();
    if (actions.sitting) actions.endCamp();
    placeAt(spot.x, spot.z, spot.face);
  },
  onChange: { itemName: (id) => (ITEMS[id] ? ITEMS[id].name : id), refresh: () => { inventory.refresh(); refreshContext(); } },
});
vehicles.setGate((x, z, y) => hunting.gate(x, z) || bridges.gate(x, z, y));
vehicles.setDecks((x, z, y) => bridges.rideAt(x, z, y)); // (over the timber bridges by the plazas)
// diving under the sea, the breath it takes, and coming to on the shore when it runs out (dive.js)
const dive = createDive({
  P, progress, tt, sfx, buzz: (k) => buzz(k), heightAt: (x, z) => ocean.heightAt(x, z), plunge: () => deepSound.plunge(),
  splash: (x, z) => (side.on ? side.splash(x, z) : ocean.spray(x, 0.1, z, 16, 3, 0.5)),
  onFaint: (spot) => { if (side.on) { side.place(spot.x, spot.z, spot.face); return; } if (hunting.scoped) hunting.leaveScope(); placeAt(spot.x, spot.z, spot.face); refreshContext(); },
  more: () => rewards.breath(), // (a small tank at the belt)
  tank: () => suited(), quick: () => (side.on ? 2 : 1),
  elsewhere: () => side.sea(), // (on the other side of a sky lens: its own sea)
});
vehicles.setAway(() => (side.on ? side.rides : null)); // (over there it is the other side's own ride: other/ufo.js)
vehicles.setCarried(() => dolphins.riding); vehicles.setIndoors(() => indoorsNow()); // (no ride called up inside a home)
// may Gemini read your bottles and write your journal? Asked before the first of either (aiConsent.js)
const aiConsent = createAiConsent({ auth: supabase.auth, uid: () => (!NET_LOCAL && store.mode === 'account' ? store.uid : null), tt, links: appLinks,
  onChange: () => { if (socialTab === 'me' && !document.getElementById('setMenu').hidden) renderMe(); } });
// message bottles by the sea (bottles.js), and the feedback box's paper plane (feedback.js)
const bottles = createBottles({ scene, camera, P, progress, fx, models, db: wdb, hero, read: (o) => { if (!o.sea) diary.note('bottle'); readLetter(o); }, tt, name: myName, consent: aiConsent,
  isGuest: () => NET_LOCAL || store.mode !== 'account', onChange: () => refreshContext(),
  skip: (r) => safety.isBlocked(r.owner) || safety.isHidden('bottle', r.id) });
// a block or a report: what it covers stops showing at once
safety.onChange(() => { signs.recheck(); bottles.reload(); if (socialTab === 'me' && !document.getElementById('setMenu').hidden) renderMe(); });
const bumps = createBumps({ vehicles, raft, net, fx, sfx });
// today's journal: written by the muse after a rest, once a day (diary.js)
const diary = createDiary({ P, progress, db: wdb, tt, consent: aiConsent, canAsk: () => !NET_LOCAL && store.mode === 'account',
  weather: () => String(weather.state || ''), placeName: () => document.getElementById('placeName')?.textContent || '' });
const feedback = createFeedback({ scene, P, cam, hero, fx, progress, db: wdb, tt, name: myName,
  canThrow: () => !raft.aboard && !vehicles.riding && !glider.active && !dolphins.riding && !P.swim && !actions.busy && !hunting.scoped && !hunting.down && !driverView.on && P.grounded });
let wasScoped = false, wasRiding = false;
// the radio: twenty stations on a wheel, on by itself when you get on a ride (radio.js)
const radio = createRadio({ tt });
// hand-drip coffee by the fire: a little game; the cup is drunk for health, quicker feet and steadier aim (coffee.js)
/** a cup drunk: its good */
function coffeeDrunk(r) {
  const e = r.effect;
  hunting.heal(e.hp);
  progress.addBuff('speed', e.speed, e.secs);
  progress.addBuff('steady', e.steady, e.secs);
  progress.toast('Coffee', `${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)} · ${tt(r.notes[0])}`,
    tt('Health +{hp} · {s}% quicker · steadier aim for {m} min', { hp: e.hp, s: Math.round(e.speed * 100), m: Math.round(e.secs / 60) }));
  saveAll();
}
const coffee = createCoffee({
  tt,
  onDrink: (r) => startDrink(r), // the cup goes into your hands (and the camera comes in): its good is done once it is drunk
  onDone: coffeeDrunk,
  onClose: () => refreshContext(),
});
// trading with a player near you, and the card a tap on their name opens: befriend them, or trade (trade.js)
const trade = createTrade({
  net, progress, items: ITEMS, me: () => P, tt, ask: (q) => askBar.show(q),
  toast: (k, t, x) => progress.toast(k, t, x),
  onTraded: () => { inventory.refresh(); saveAll(); },
});
const playerCard = createPlayerCard({ net, friends, trade, me: () => P, tt, toast: (k, t, x) => progress.toast(k, t, x),
  about: (peer, name) => safety.about({ kind: 'player', peer, owner: friends.accountOf(peer), name }) });
document.getElementById('names').addEventListener('click', (e) => {
  const el = e.target.closest('[data-peer]');
  if (el) { e.stopPropagation(); playerCard.open(el.dataset.peer); }
});
/* The cup, drunk: every screen fades away, the hiker has the mug in both hands as the brewing board fades, the camera
   comes in close; a breath of its smell, a sip, eyes shut to taste it, a look at the fire, and down by their side it
   goes (the clip: tools/drink-clip.mjs). The screens come back as the hands come away, and the coffee does its good. */
const DRINK_LEN = DRINK_CLIP.drink.duration, DRINK_FOV = 42;
const drinking = { on: false, t: 0, r: null, w: 0, fov0: 60, fovSet: false };
const drinkLook = new THREE.Vector3(), drinkEye = new THREE.Vector3(), drinkV = new THREE.Vector3();
const smoothstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
function startDrink(r) {
  Object.assign(drinking, { on: true, t: 0, r, w: 0, fov0: camera.fov });
  document.body.classList.add('cinema', 'cinema-fade');
  setMenu(false); setEmoteMenu(false); inventory.close(); emotes.stop();
  hero.play('drink');
  net.event('clip', { k: 'drink' });
}
function drinkStep(dt) {
  if (!drinking.on) return;
  drinking.t += dt;
  if (drinking.t > DRINK_LEN - 0.75) document.body.classList.remove('cinema'); // the screens fade back in as the arms come away
  if (drinking.t >= DRINK_LEN || !actions.sitting) {
    drinking.on = false;
    hero.play(null); net.event('clip', { k: null });
    document.body.classList.remove('cinema');
    setTimeout(() => document.body.classList.remove('cinema-fade'), 700);
    coffeeDrunk(drinking.r);
  }
}
/** the camera for it: once the board has faded, round from where it was (an orbit about the hiker, never through
 *  them) to the face and the mug, seen from the front on the fire's side; it drifts slowly round and in while they
 *  drink, follows the mug down to the ground, and goes back round as the screens return. Framed to keep the head, the
 *  hands and the mug in on a tall phone as on a wide screen. (eye and look come in as the usual camera's.) */
const DRINK_IN = [0.6, 2.9], DRINK_OUT = 1.25;
function drinkCam(eye, look) {
  const t = drinking.t, L = DRINK_LEN;
  const w = drinking.on ? smoothstep(DRINK_IN[0], DRINK_IN[1], t) * (1 - smoothstep(L - DRINK_OUT, L, t)) : 0;
  drinking.w = w;
  if (drinking.on || drinking.fovSet) { // a longer lens for the close-up, and back
    camera.fov = drinking.fov0 + (DRINK_FOV - drinking.fov0) * w; camera.updateProjectionMatrix(); drinking.fovSet = drinking.on;
  }
  if (w <= 0) return;
  // the shot, in the body's own units: what to keep in frame (hat to lap, elbow to elbow) sets how far back
  const tv = Math.tan(THREE.MathUtils.degToRad(DRINK_FOV) / 2), asp = camera.aspect || 1;
  const down = smoothstep(L - 2.25, L - 1.45, t);                  // setting the mug down by the right hip
  const d = Math.max(0.8 / (2 * tv), 0.64 / (2 * tv * asp)) * (1 - 0.08 * smoothstep(2.5, 8, t));
  const a = 0.95 - 0.24 * smoothstep(1, L - 2, t) + 0.12 * down; // round toward the front, then a little back for the ground
  const ly = 0.49 - 0.13 * down, lx = 0.07 * down;
  hero.root.updateMatrixWorld();
  hero.root.localToWorld(drinkLook.set(lx, ly, 0.03));
  hero.root.localToWorld(drinkEye.set(lx + Math.sin(a) * d, ly + 0.17 + 0.1 * down, 0.03 + Math.cos(a) * d));
  drinkEye.y = Math.max(drinkEye.y, sample(drinkEye.x, drinkEye.z).h + 0.3);
  // blend as an orbit: about the look point, turning the short way round, the distance easing in proportion
  const ox = eye.x - look.x, oy = eye.y - look.y, oz = eye.z - look.z, ol = Math.hypot(ox, oy, oz) || 1;
  const cx = drinkEye.x - drinkLook.x, cy = drinkEye.y - drinkLook.y, cz = drinkEye.z - drinkLook.z, cl = Math.hypot(cx, cy, cz) || 1;
  const y0 = Math.atan2(ox, oz), y1 = Math.atan2(cx, cz), p0 = Math.asin(clamp(oy / ol, -1, 1)), p1 = Math.asin(clamp(cy / cl, -1, 1));
  const yaw = y0 + Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0)) * w, pitch = p0 + (p1 - p0) * w, len = Math.exp(Math.log(ol) + (Math.log(cl) - Math.log(ol)) * w);
  look.lerp(drinkLook, w);
  eye.set(look.x + Math.sin(yaw) * Math.cos(pitch) * len, look.y + Math.sin(pitch) * len, look.z + Math.cos(yaw) * Math.cos(pitch) * len);
  eye.y = Math.max(eye.y, sample(eye.x, eye.z).h + 0.3);
}
function openCoffee() {
  if (!actions.sitting || !fires.isLit(actions.fire)) { progress.toast('Coffee', tt('You need a lit campfire'), tt('Sit down by one first')); return; }
  if (roasting) return;
  setMenu(false); inventory.close(); emotes.stop();
  coffee.open();
}
const input = createInput({
  onJump() {
    if (side.busy) { side.jump(progress.state.lvl >= FLASH_LVL); return; }
    if (driverView.locked || feedback.active || bottles.busy || decor.on || decorFade) return;
    if (tour.blocking || !tour.allows('jump') || hunting.scoped || hunting.down) return;
    if (P.dive || dive.fainting) return; // under the sea the button is Up, held (dive.js)
    if (folk.talking) { folk.tap(0, 0); return; } // (Space: on with what they say)
    if (folk.frozen) { folk.getUp(); return; }
    if (work.busy) return work.cancel('Stopped by hand');
    if (grapple.busy) { grapple.release(4); return; } // on the wire: Jump lets go, with a little spring
    if (!P.grounded && canGlide()) { glider.deploy(); refreshContext(); return; } // in the air, high enough: open the wing
    if (glider.active || dolphins.riding) return;
    if (vehicles.riding) { if (vehicles.hop()) { sfx.play('jump', { jitter: 0.08 }); buzz('light'); } return; } // only the kick scooter hops
    if (!actions.busy && !raft.aboard && !camp.busy && !camp.observing && !lookouts.holding && !homes.holding) {
      // Lv.10: a second press in the air is a flash jump (once per time off the ground)
      if (!P.grounded && progress.state.lvl >= FLASH_LVL && physics.flash(P)) {
        sfx.play('flashJump', { jitter: 0.04 }); buzz('medium'); fx.flash(P.x, P.y + 0.05, P.z, Math.sin(P.face), Math.cos(P.face)); return; // pat!
      }
      const was = P.grounded; if (physics.jump(P)) leaRide.jumped(); if (P.vy > 0 || !P.grounded) { tour.event('jump'); if (was) sfx.play('jump', { jitter: 0.08 }); }
    }
  },
  onMap: () => { if (!side.held && (!side.trial || side.mapped) && !tour.active) map.toggle(); },
  // drag the world with your thumb: push left and the scenery follows your thumb, bringing the right side round
  // look the way you push: right turns the view right, up looks up (and the camera stops following for a moment)
  onLook(dx, dy) { if (driverView.locked || feedback.active || side.held) return; if (hunting.scoped) { hunting.look(dx, dy); return; } if (camp.observing && !watcher.active) { camp.pan(dx, dy); return; } if (!tour.allows('look')) return; cam.yaw -= dx * 0.006; cam.pitch = driverView.on ? driverView.clampPitch(cam.pitch + dy * 0.004) : clamp(cam.pitch + dy * 0.004, PITCH_MIN, PITCH_MAX); lookedAt = performance.now() / 1000; tour.look(dx, dy); },
  // d > 0 zooms out; multiplicative so it feels the same near and far
  onZoom(d) { if (side.held || !tour.allows('look') || hunting.scoped || driverView.on || driverView.locked) return; cam.dist = clamp(cam.dist * Math.exp(d * 0.0015), DIST_MIN, DIST_MAX + 26 * wonders.vista); leaStill.keep(); }, // (at the great falls: further back, to take it all in)
  allow: (k) => tour.allows(k),
  // a tap on someone passing by: a small bubble over them to befriend them (trade.js)
  onTap(x, y) {
    if (tour.active || hunting.scoped || driverView.on || feedback.active || map.open) return;
    if (side.held) return;
    if (folk.tap(x, y)) return; // one of the people of the land, or on with what they say
    if (giftTap(x, y)) return; // a plaza's presents, double-tapped
    const hit = net.pick(x, y);
    if (hit) playerCard.chip(hit.id, hit.sx, hit.sy);
  },
});

/** a random walkable start somewhere in the first few kilometres: forest, meadow, jungle or desert, not too steep */
const SPAWN_BIOMES = new Set(['forest', 'meadow', 'jungle', 'desert']);
/** a first start somewhere with something to do: gentle ground in a forest, meadow or jungle with water close by */
function findNiceSpawn() {
  const R = 8000, NICE = new Set(['forest', 'meadow', 'jungle']);
  for (let i = 0; i < 2500; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z);
    if (!NICE.has(biome(s)) || s.h < 0.8 || s.h > 8) continue;
    const e = 2, gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
    if (Math.hypot(gx, gz) / (2 * e) > 0.3) continue;
    let water = false;
    for (let k = 0; k < 12 && !water; k++) for (const d of [20, 40, 60]) if (sample(x + Math.sin(k * 0.52) * d, z + Math.cos(k * 0.52) * d).h < -0.9) { water = true; break; }
    if (water) return [x, z];
  }
  return null;
}
/** a campfire a few steps away with a couple of bot explorers already sitting at it */
function botCamp() {
  // at a meeting camp: they are sitting at its fire
  hubTick(true);
  const hubFire = fires.list.find((f) => f.hub && Math.hypot(f.x - P.x, f.z - P.z) < HUB_NEAR);
  if (hubFire) { bots.sitAt(hubFire, 2, (q) => fires.isLit(q)); return; }
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * Math.PI * 2, d = 9 + Math.random() * 6, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, h = sample(x, z).h;
    if (h < 0.4 || world.nearestTree(x, z, 2.5) || homes.occupied(x, z, 1.5)) continue;
    const f = fires.spawn(x, h, z, { id: 'botfire-' + Math.random().toString(36).slice(2), mine: false, ownerName: '', litUntil: serverNow() + 8 * 60000 }, true);
    const names = bots.sitAt(f, 2, (q) => fires.isLit(q));
    f.ownerName = names[0] || 'Someone';
    return;
  }
}
function findSpawn() {
  const R = 8000;
  for (let i = 0; i < 600; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z);
    if (!SPAWN_BIOMES.has(biome(s)) || s.h < 3 || s.h > 34) continue;
    const e = 2, gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
    if (Math.hypot(gx, gz) / (2 * e) > 0.45) continue; // no cliffsides
    return [x, z];
  }
  for (let r = 0; r < 4000; r += 20) for (let a = 0; a < 6.28; a += 0.4) { // fallback: nearest pleasant ground
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z), b = biome(s);
    if ((b === 'forest' || b === 'meadow') && s.h > 3 && s.h < 20) return [x, z];
  }
  return [0, 0];
}

let started = false, last = performance.now();
let onTrip = false; // in the world on a trip of one's own: from begin() on, never in the first walk
let ruinVisitT = 0; const altarTold = new Set(), ALTARS_KNOWN = 3;
/* testing aid: ?runedemo plays the altar's great light three times soon after you start, at the ruin you stand in
   (or a little ahead of you anywhere else), so it can be looked at without solving one; then it stops, and it
   stops at once when you light a real rune. ?runedemo=steps plays the first rune's, the second's and the third's */
const RUNE_DEMO = DEBUG.has('runedemo');
let runeDemoT = 2.5, runeDemoN = 0, runeDemoLeft = RUNE_DEMO ? 3 : 0;
function runeDemo() {
  const near = ruins.list.filter((r) => Math.hypot(r.x - P.x, r.z - P.z) < 40).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
  const x = near ? near.x : P.x + Math.sin(P.face) * 14, z = near ? near.z : P.z + Math.cos(P.face) * 14;
  const y = near ? near.altarY : Math.max(sample(x, z).h, 0) + 0.72;
  const s = DEBUG.get('runedemo') === 'steps' ? [1 / 3, 2 / 3, 1][runeDemoN++ % 3] : 1;
  runeDemoLeft--;
  runeFx.play(x, y, z, s, { from: P });
}
/* how many came today (the map shows it beside who is online): each start of the game counts once */
let visitsToday = null, visitCounted = false;
function noteVisit() {
  if (visitCounted) return;
  visitCounted = true;
  wdb.countVisit().then((n) => { if (n != null) visitsToday = n; });
  setInterval(() => { if (map.open) wdb.visitsToday().then((n) => { if (n != null) visitsToday = n; }); }, 60e3);
}

/** put the player down at (x, z) facing `face`, the camera behind them, the land around already built */
function placeAt(x, z, face) {
  dolphins.abort();
  grapple.reset(); falls.reset(); if (glider.active) glider.reset();
  P.x = x; P.z = z; P.y = Math.max(sample(x, z).h, SWIM_Y, bridges.standY(x, z) ?? -Infinity); P.vx = P.vz = P.vy = 0; P.face = face;
  P.swim = false; P.grounded = true; P.riding = false;
  cam.yaw = face + Math.PI; cam.pitch = 0.3; cam.dist = cam.cur = 8.5;
  world.update(x, z, true); updateBio(0, x, z, true);
}

/* context button (chop / douse) and camp menu */
const ctxBtn = document.getElementById('ctxBtn'), ctxAlt = document.getElementById('ctxAlt'), campBtn = document.getElementById('campBtn'), campMenu = document.getElementById('campMenu');
/* when more than one thing can be done right here — by the sea (fishing, a message bottle), or chopping at the top
   of a slope you could paraglide off, or in a hunting ground — the one button names them all and opens this, one
   button each. ctxOpts: [mode, label] of each, worked out by refreshContext ('sea' is the sea's own two). */
const seaMenu = document.createElement('div');
seaMenu.id = 'seaMenu'; seaMenu.className = 'hud menu'; seaMenu.hidden = true;
document.body.appendChild(seaMenu);
let ctxOpts = [];
function setSeaMenu(open) {
  if (open) {
    const lvlOk = progress.state.lvl >= FISH_LVL || tour.fishingOpen, wait = bottles.waitLeft;
    seaMenu.innerHTML = ctxOpts.map(([m, label]) => (m === 'sea'
      ? `<button type="button" class="mi" data-sea="fish"${lvlOk ? '' : ' disabled'}><b>${tt('Go fishing')}</b><small>${lvlOk ? tt('Cast a line into the sea') : tt('Unlocks at Lv.{n}', { n: FISH_LVL })}</small></button>`
        + `<button type="button" class="mi" data-sea="bottle"${wait ? ' disabled' : ''}><b>${tt('Set a message bottle afloat')}</b><small>${wait ? tt('Wait {s} s for the next one', { s: wait }) : tt('Write a note and let the sea carry it')}</small></button>`
      : `<button type="button" class="mi" data-sea="do" data-mode="${m}"><b>${esc(label)}</b></button>`)).join('');
    setMenu(false); setEmoteMenu(false); setTravelMenu(false);
    // above the button, kept clear of the column of buttons on the right
    const r = ctxBtn.getBoundingClientRect();
    const strip = ['wheelBtn', 'hookBtn'].map((id) => document.getElementById(id)).filter((e) => e && e.offsetWidth)
      .map((e) => e.getBoundingClientRect()).filter((q) => q.top < r.top); // (standing higher than it: only on a phone on its side)
    let right = Math.min(innerWidth - 12, ...strip.map((q) => q.left - 10)), foot = r.top;
    if (right < 212) { right = innerWidth - 12; foot = Math.min(foot, ...strip.map((q) => q.top)); } // (the strip lying across a short phone: above it instead)
    const w = Math.min(280, right - 12), mid = r.left + r.width / 2;
    seaMenu.style.width = `${Math.round(w)}px`;
    seaMenu.style.left = `${Math.round(Math.max(12, Math.min(right - w, mid - w / 2)))}px`;
    seaMenu.style.bottom = `${Math.round(innerHeight - foot + 8)}px`;
  }
  seaMenu.hidden = !open;
}
seaMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sea]');
  if (!b || b.disabled) return;
  e.stopPropagation();
  setSeaMenu(false);
  if (b.dataset.sea === 'do') { doContext(e, b); return; } // one of the others: as if its own button were tapped
  emotes.stop();
  if (b.dataset.sea === 'fish') { // face the water first, then cast
    const a = bottles.seaAngle(); if (a !== null) P.face = a;
    if (fishing.canFish()) fishing.start();
    else if (fishing.shallowAhead()) progress.toast('Fishing', tt('The water is too shallow here'), tt('Walk to where it gets deeper, then cast'));
    else progress.toast('Fishing', tt('Turn to face the open water'), tt('Then try again'));
  } else bottles.write();
  refreshContext();
});
addEventListener('pointerdown', (e) => { if (!seaMenu.hidden && !seaMenu.contains(e.target) && e.target !== ctxBtn) setSeaMenu(false); });

let nearCarcass = null;
// what can share the button with paragliding or aiming (on foot, by something to do)
const MULTI_OK = new Set(['chop', 'sitFire', 'sitBench', 'use', 'mine', 'rune', 'altar', 'douseNear', 'unsign', 'fish', 'fishLocked', 'fishShallow', 'fishSwamp', 'sea', 'look', 'stargaze', 'rest', 'bottleOpen', 'butcher', 'ride', 'board']);
let tentOwner = null, ctxMode = '', nearSeat = null, nearGinger = null, nearLook = null, nearTree = null, nearSign = null, nearFire = null, nearProp = null, nearOre = null, nearAltar = null, nearRune = null, ctxTimer = 0, menuKey = '';
const OreLabel = { iron: 'Mine iron', copper: 'Mine copper', coal: 'Mine coal', quartz: 'Mine crystal' };
/** over on the other side the button has two things to say: the sea's, and the lens' once it has answered */
function sideContext() {
  let mode = '', label = '';
  if (side.on && !side.held) {
    if (side.opening) { /* hands full */ }
    else if (side.riding) { if (side.flying) { mode = 'ufoOff'; label = tt('Get off'); } }
    else if (side.chestNear) { mode = 'chest'; label = tt('Open the chest'); }
    else if (lensSide.racerNear) { mode = 'racer'; label = tt('Talk'); } // (who runs ECHO RACER: racer/door.js)
    else if (side.wing.active) { mode = 'wingOff'; label = tt('Fold the wingsuit'); }
    else if (side.canWing || side.canLeap) { mode = 'wingOn'; label = tt('Wingsuit'); }
    else if (P.swim && !side.trial) { if (P.dive) { mode = 'surface'; label = tt('Surface'); } else if (dive.canDive()) { mode = 'dive'; label = tt('Dive'); } }
    else if (side.passage.heard && P.grounded) { mode = 'lensCall'; label = tt('Call out'); }
  }
  if (mode + label !== ctxMode) { ctxMode = mode + label; ctxBtn.textContent = label; ctxBtn.dataset.mode = mode; }
  ctxBtn.hidden = !mode; ctxAlt.hidden = true; ctxBtn.classList.remove('off', 'bite');
}
function refreshContext() {
  if (side.busy) { sideContext(); return; }
  let mode = '', label = '', alt = '', altLabel = '';
  nearProp = null; nearOre = null; nearRune = null; nearAltar = null; nearCarcass = null;
  if (hunting.scoped || hunting.down) { /* the scope has its own buttons; down, nothing */ }
  else if (glider.active) { /* flying: the stick steers, Run is the speed bar, the ground lands you */ }
  else if (!P.grounded && canGlide()) { mode = 'glide'; label = tt(winged() ? 'Wingsuit' : 'Paraglide'); }
  else if (bridges.over) { /* up on a rope bridge: the boats, trees and fires far below are not at hand */ }
  else if (raft.busy) { /* lashing logs together: no other action while the hands are full */ }
  else if (lookouts.scoping) { mode = 'scopeOff'; label = tt('Step back'); }
  else if (lookouts.lying) { mode = 'getUp'; label = tt('Get up'); }
  else if (lookouts.holding) { /* on the ladder */ }
  else if (camp.observing) { mode = 'closelook'; label = tt('Step back'); } // E closes it; the panel's own button is the one on screen
  else if (dolphins.riding) { if (dolphins.canGetOff) { mode = 'dolphinOff'; label = tt('Get off'); } }
  else if (raft.aboard && fishing.active) {
    mode = 'reel';
    label = tt({ bite: 'Strike!', fight: 'Hold to reel in', trophy: 'Nice catch!', show: 'Nice catch!' }[fishing.state] || 'Reel in');
  }
  // lying still on the water: cast a line over the side (the panel's Step off button still takes you ashore)
  else if (raft.aboard && progress.state.lvl >= FISH_LVL && fishing.canFish()) { mode = 'fish'; label = tt('Cast'); alt = 'stepOff'; altLabel = tt('Step off'); }
  else if (raft.aboard) { mode = 'stepOff'; label = tt('Step off'); }
  else if (vehicles.riding) { mode = 'park'; label = tt('Get off'); }
  else if (vehicles.nearVehicle()) { mode = 'ride'; label = tt('Get on the {ride}', { ride: tt(VEHICLES[vehicles.vehicle.kind].name) }); }
  else if (fishing.active) {
    mode = 'reel';
    label = tt({ bite: 'Strike!', fight: 'Hold to reel in', trophy: 'Nice catch!', show: 'Nice catch!' }[fishing.state] || 'Reel in');
  } else if (raft.nearRaft()) {
    const k = raft.nearRaft().kind || 'raft';
    mode = 'board'; label = k === 'raft' ? tt('Board the raft') : tt('Board the {boat}', { boat: tt(BOATS[k].name).toLowerCase() });
  }
  else if (seasons.party && seasons.party.seated) { mode = 'benchUp'; label = tt('Stand up'); } // on a plaza's bench
  else if (P.swim && !actions.busy) { // in the water: dive under (in the sea), come back up, dress what the harpoon took
    nearCarcass = wild.nearestCarcass(P.x, P.z, 2.8);
    if (nearCarcass) { mode = 'butcher'; label = tt('Dress the {animal}', { animal: tt(nearCarcass.sp.name).toLowerCase() }); }
    else if (P.dive) { mode = 'surface'; label = tt('Surface'); }
    else if (dive.canDive()) { mode = 'dive'; label = tt('Dive'); }
    if (hunting.canAim() && mode !== 'butcher') { if (mode) { alt = 'aim'; altLabel = tt('Aim the harpoon'); } else { mode = 'aim'; label = tt('Aim the harpoon'); } } // (by a catch: Dress, and Aim in its menu)
    if (dolphins.ready && mode !== 'butcher') { if (mode === 'dive' || mode === 'surface') { alt = mode; altLabel = label; } mode = 'dolphinOn'; label = tt('Ride the dolphin'); } // (one of the pod beside you: up on its back)
    if (P.dive && mode === 'surface' && alt === 'aim') { mode = 'aim'; label = tt('Aim the harpoon'); alt = 'surface'; altLabel = tt('Surface'); } // under water the hunt goes on: Aim first (Up rises too)
  }
  else if (actions.sitting) { /* by the fire: what you can do is all in Make (it pulses while you sit); the stick stands you up */ }
  else if (homes.busy) { /* raising a step of the house (the gauge has its own Stop), or resting at home */ }
  else if (!actions.busy && !props.busy && !mines.busy && !ruins.busy && !P.swim) {
    nearTree = world.nearestTree(P.x, P.z, 2.8) || (seasons.party && seasons.party.nearestTree(P.x, P.z, 2.8)); // (or a plaza's Christmas tree)
    nearSign = signs.nearest(P.x, P.z, 2);
    nearProp = props.nearest(P.x, P.z, 2.7, P.face);
    nearOre = mines.nearest(P.x, P.z, 2.9, P.face);
    nearRune = ruins.nearest(P.x, P.z, 2.7, P.face);
    const theScope = camp.nearScope(2.1), theTent = camp.nearTent(2.4);
    nearLook = lookouts.nearest();
    nearCarcass = wild.nearestCarcass(P.x, P.z, 2.8);
    const bottleHere = bottles.near();
    if (nearCarcass) { mode = 'butcher'; label = tt('Dress the {animal}', { animal: tt(nearCarcass.sp.name).toLowerCase() }); }
    else if (bottleHere) { mode = 'bottleOpen'; label = tt('Open the bottle'); }
    else if (nearLook) {
      mode = 'look'; label = tt({ up: 'Climb the ladder', down: 'Climb down', scope: 'Look through the spyglass', hammock: 'Lie in the hammock' }[nearLook.kind]);
    } else if (beacons.nearUnlit) { mode = 'beacon'; label = tt('Light the beacon'); }
    else if (museum.nearLetter) { mode = 'museumLetter'; label = tt('Read the letter'); } // (a letter on the museum's wall: its window)
    else if (museum.here) { const k = museum.giveCount; mode = 'museum'; label = k ? tt('Give to the museum ({n})', { n: k }) : tt('Give to the museum'); }
    else if (theScope) { mode = 'stargaze'; label = tt('Use the telescope'); }
    else if (theTent) { mode = 'rest'; label = tt('Rest in the tent'); }
    else if (nearRune) { mode = 'rune'; label = tt('Touch the {rune}', { rune: tt(nearRune.name) }); }
    else if (nearOre) { mode = 'mine'; label = tt(OreLabel[nearOre.kind]); }
    else if (nearProp) { mode = 'use'; label = tt(nearProp.K.label); }
    else if ((nearAltar = ruins.altar(P.x, P.z))) { mode = 'altar'; label = tt('Look at the altar'); }
    else if (fishing.canFish()) { // facing open water from the bank (turn away to chop)
      if (progress.state.lvl >= FISH_LVL || tour.fishingOpen) { mode = 'fish'; label = tt('Cast'); }
      else { mode = 'fishLocked'; label = tt('Fishing · Lv.{n}', { n: FISH_LVL }); }
    }
    else if ((progress.state.lvl >= FISH_LVL || tour.fishingOpen) && fishing.shallowAhead()) { mode = 'fishShallow'; label = tt('Fishing · too shallow'); }
    else if (progress.state.lvl >= FISH_LVL && fishing.bogAhead()) { mode = 'fishSwamp'; label = tt('Fishing · not in a swamp'); }
    else if ((nearFire = fires.nearest(P.x, P.z, 2.6, true)) && nearFire.mine) { mode = 'douseNear'; label = tt('Put out the fire'); }
    // (a plaza's red benches are to look at, not to sit on: no button by them)
    else if (seasons.party && !eating.on && (nearGinger = seasons.party.nearestGinger(P.x, P.z, GINGER.reach))) { mode = 'eatGinger'; label = tt('Eat the gingerbread man'); } // a plaza's gingerbread man
    else if ((nearFire = fires.nearest(P.x, P.z, 2.9, true)) && nearFire.hub) { mode = 'sitFire'; label = tt('Sit by the fire'); } // a plaza's: never goes out, for everyone
    else if (folk.nearSeat()) { mode = 'folkSit'; label = tt('Sit on the empty chair'); }
    else if (nearTree) { mode = 'chop'; label = tt('Chop'); }
    else if (nearSign && nearSign.mine) { mode = 'unsign'; label = tt('Take down your sign'); }
    else if (nearSign && (nearSign.owner || nearSign.from)) { mode = 'aboutSign'; label = tt('About this sign'); } // someone else's: report or block
  }
  // your homes: choosing a plot (the stakes go ahead of you) takes the button, with Cancel above it; by your house or
  // igloo, what there is to do there (shared with chopping and the like when both are at hand)
  let homeOpt = null, plotOff = false;
  if (homes.placing && (raft.aboard || vehicles.riding || glider.active || dolphins.riding || P.swim || tour.active)) homes.cancelPlacing();
  if (!tour.active && !actions.busy && !actions.sitting && !raft.aboard && !vehicles.riding && !glider.active && !dolphins.riding && !P.swim && !homes.busy && !iglooGame.active && !fishing.active) {
    const hn = homes.holding ? { mode: 'cabinUp', label: tt('Stand up') } : homes.near();
    if (hn && hn.mode === 'plotClaim') { mode = hn.mode; label = hn.label; alt = hn.alt; altLabel = hn.altLabel; plotOff = !!hn.off; }
    else if (hn && hn.mode.startsWith('cabin')) { mode = hn.mode; label = hn.label; alt = hn.alt || ''; altLabel = hn.altLabel || ''; plotOff = !!hn.off; } // by a house's door, or in its room: these first
    else if (hn && !mode) { mode = hn.mode; label = hn.label; }
    else if (hn && MULTI_OK.has(mode) && hn.mode !== 'homeTrees') homeOpt = [hn.mode, hn.label]; // (by a tree on your plot: Chop says it)
  }
  ctxBtn.classList.toggle('off', plotOff);
  // by the sea on foot: one button for what the sea offers — fishing and message bottles (a menu: seaMenu)
  // (not on the first-visit walk: its fishing step wants the plain Cast button)
  if (!tour.active && !raft.aboard && !vehicles.riding && !glider.active && !dolphins.riding && !actions.busy && !actions.sitting && !fishing.active && !bottles.busy && !feedback.active && P.grounded && mode !== 'plotClaim') {
    if ((!mode || mode === 'fish' || mode === 'fishLocked' || mode === 'fishShallow') && !bridges.over && bottles.canFloat()) { mode = 'sea'; label = tt('Fishing · Message bottle'); }
  }
  // more than one thing to do on foot right here: one button naming them all, and a menu of them (setSeaMenu)
  const others = [];
  if (mode && MULTI_OK.has(mode) && !tour.active && P.grounded && !actions.busy && !actions.sitting) {
    if (homeOpt) others.push(homeOpt);
    if (canGlide()) others.push(['glide', tt(winged() ? 'Wingsuit' : 'Paraglide')]);
    if (hunting.canAim()) others.push(['aim', tt('Aim')]);
  }
  ctxOpts = others.length || mode === 'sea' ? [[mode, label], ...others] : [];
  if (others.length) { label = ctxOpts.map((o) => o[1]).join(' · '); mode = 'multi'; }
  if (mode !== 'sea' && mode !== 'multi' && !seaMenu.hidden) setSeaMenu(false); // walked away
  if (!mode && canGlide()) { mode = 'glide'; label = tt(winged() ? 'Wingsuit' : 'Paraglide'); } // at the top of a slope, facing down it
  if (!mode && !actions.busy && hunting.canAim()) { mode = 'aim'; label = tt('Aim'); } // in a hunting ground with the rifle
  // a hidden treasure within reach comes before anything else there (under the sea too: Surface stays above it)
  if (!tour.active && !raft.aboard && !vehicles.riding && !glider.active && !dolphins.riding && !actions.busy && !fishing.active && treasures.near) { if (P.dive) { alt = 'surface'; altLabel = tt('Surface'); } mode = 'treasure'; label = tt('Take it out gently'); }
  else if (treasures.busy) mode = '';
  if (side.passage.heard && !side.busy && P.grounded && !P.swim && !actions.busy && !dolphins.riding) { mode = 'lensCall'; label = tt('Call out'); alt = ''; altLabel = ''; } // a sky lens has answered: call again
  if (folk.sitting) { mode = 'folkUp'; label = tt('Stand up'); alt = altLabel = ''; ctxOpts = []; }
  const lbl = mode + label;
  if (lbl !== ctxMode) { ctxMode = lbl; ctxBtn.hidden = !mode; ctxBtn.textContent = label; ctxBtn.dataset.mode = mode; }
  // at the telescope the panel carries its own Step back button: the gold pill below it would be a
  // second one saying the same thing, so it waits until the eye comes away from the barrel
  // (worked out afresh every time, so nothing stays hidden once its reason has passed)
  setHidden(ctxBtn, !ctxBtn.dataset.mode || camp.observing || !tour.allowsCtx(ctxBtn.dataset.mode)); // the first-visit walk: only the step's own action
  // a second, smaller choice above it (on a boat at rest: Step off)
  if (ctxAlt.dataset.mode !== alt || ctxAlt.textContent !== altLabel) { ctxAlt.dataset.mode = alt; ctxAlt.textContent = altLabel; }
  setHidden(ctxAlt, !alt || ctxBtn.hidden || tour.active);
  document.body.classList.toggle('observing', camp.observing);
  ctxBtn.classList.toggle('bite', fishing.state === 'bite');
  document.body.classList.toggle('fight', fishing.state === 'fight');
  const busy = (actions.busy && !actions.sitting) || raft.busy || props.busy || mines.busy || ruins.busy || lookouts.holding || camp.busy || camp.building || camp.observing; // sitting by a fire you can still open the camp menu
  document.body.classList.toggle('busy', busy); // aboard a raft the stick still rows, so it stays live
  { const g = tour.active ? '' : glint.at(), ping = (actions.sitting && !roasting && !coffee.active) || g === 'campBtn'; campBtn.classList.toggle('ping', ping); document.getElementById('rideBtn').classList.toggle('ping', g === 'rideBtn'); document.getElementById('wheelBtn').classList.toggle('ping', ping || !!g); for (const id of ['campBtn', 'rideBtn', 'wheelBtn']) twinkle(document.getElementById(id), !!g && (id === g || id === 'wheelBtn')); } // sitting by a fire: there is something to make
  { // in your own room the Make button is Interior (furnish it from above); in someone else's there is nothing to make
    const own = decor.can || decor.on, lab = tt(own ? 'Interior' : 'Make');
    if (campBtn.textContent !== lab) campBtn.textContent = lab;
    campBtn.classList.toggle('interior', own);
    campBtn.hidden = homes.cabin.placed && !own;
    if (own) setMenu(false);
    // indoors there is nothing to ride: the Ride button (and its menu) step aside while you are in a house's room
    const wasIn = document.body.classList.contains('in-room');
    const inNow = indoorsNow();
    document.body.classList.toggle('in-room', inNow);
    if (inNow && !wasIn && !document.getElementById('rideMenu').hidden) vehicles.toggleMenu();
    if (inNow && vehicles.riding) vehicles.dismount(); // (no riding indoors: off the ride)
  }
  document.body.classList.toggle('aboard', raft.aboard || vehicles.riding || glider.active || dolphins.riding); // emotes need both feet on the ground
  document.body.classList.toggle('ride-lamp', vehicles.hasLamps); // buggy / hovercraft: a lights button, no jump
  document.body.classList.toggle('can-travel', !tour.active); // the Travel tile, over Ride
  if (camp.tent && tentOwner !== myName()) { tentOwner = myName(); camp.setOwner(tentOwner); } // your name over it, kept current
  // fishing: its notices go small to the right; only the tug-of-war keeps them in the middle
  // (a notice that began at the side stays there until it is gone, even if the line is reeled in meanwhile)
  const sideNow = document.body.classList.contains('toast-side') && document.getElementById('toast').classList.contains('on');
  document.body.classList.toggle('toast-side', (fishing.active && fishing.state !== 'fight') || (sideNow && fishing.state !== 'fight'));
  { const lb = document.getElementById('lightBtn'), on = String(!!vehicles.lampsOn); lb.classList.toggle('on', vehicles.lampsOn); if (lb.getAttribute('aria-pressed') !== on) lb.setAttribute('aria-pressed', on); } // (written only when it changes)
  // A menu opened on purpose stays open until the player closes it or picks an item: only an action
  // that takes the hands (or a raft being built) shuts it. While rowing, Make stays put — its
  // land actions show as disabled with the reason, so nothing is silently taken away.
  if (busy) setMenu(false);
  if (busy) { setEmoteMenu(false); wheel.close(); }
  document.getElementById('emMove').classList.toggle('off', raft.aboard || vehicles.riding || glider.active || dolphins.riding); // moves need both feet on the ground; an emoji goes up anywhere
  if (!campMenu.hidden && menuKey !== menuKeyNow()) renderMenu();
}
function doContext(e, which = ctxBtn) {
  if (driverView.locked || feedback.active) return;
  const mode = which.dataset.mode;
  if (mode === 'lensCall') { emote('call'); return; }
  if (mode === 'chest') { side.openChest(); refreshContext(); return; }
  if (mode === 'racer') { lensSide.racerTalk(); refreshContext(); return; }
  if (mode === 'ufoOff') { side.ufoOff(); refreshContext(); return; }
  if (mode === 'wingOn') { side.openWing(); refreshContext(); return; }
  if (mode === 'wingOff') { side.foldWing(); refreshContext(); return; }
  if (mode === 'roast') { const id = roastPick(); if (id) cook(id); return; }
  if (mode === 'folkSit') { emotes.stop(); folk.takeSeat(); refreshContext(); return; }
  if (mode === 'folkUp') { folk.getUp(); refreshContext(); return; }
  if (mode === 'treasure') { emotes.stop(); treasures.take(); refreshContext(); return; }
  if (mode === 'bottleOpen') { emotes.stop(); bottles.open().then(() => refreshContext()); refreshContext(); return; }
  if (mode === 'sea' || mode === 'multi') { setSeaMenu(seaMenu.hidden); return; }
  if (mode === 'roastMeat') { cook('meat'); return; }
  if (mode === 'coffee') { openCoffee(); return; }
  if (mode === 'plotClaim') { claimPlot(); return; }
  if (mode === 'plotCancel') { homes.cancelPlacing(); progress.toast('Home', tt('Stopped choosing a plot'), ''); refreshContext(); return; }
  if (mode === 'homeBuild') { emotes.stop(); homes.buildStep(); refreshContext(); return; }
  if (mode === 'homeTrees') { progress.toast('Home', tt('Fell the trees on your plot first'), tt('The amber rings mark them · they stay down while your home stands')); return; }
  if (mode === 'homeRest' || mode === 'iglooRest') { emotes.stop(); homes.rest(mode === 'homeRest' ? 'house' : 'igloo'); refreshContext(); return; }
  if (mode === 'iglooBuild') { openIgloo(); return; }
  if (mode === 'cabinUp') { homes.cabin.standUp(); refreshContext(); return; }
  if (mode === 'cabinIn') { emotes.stop(); homes.goIn(); refreshContext(); return; }
  if (mode === 'cabinOut') { emotes.stop(); homes.cabin.leave(); refreshContext(); return; }
  if (mode === 'cabinUse') { emotes.stop(); homes.cabin.use(homes.cabin.inside); refreshContext(); return; }
  if (mode === 'glide') { glider.deploy(); refreshContext(); return; }
  if (mode === 'aim') { emotes.stop(); hunting.enterScope(cam.yaw); refreshContext(); return; }
  if (mode === 'dolphinOn') { emotes.stop(); dolphins.mount(); refreshContext(); return; }
  if (mode === 'dolphinOff') { dolphins.getOff(); refreshContext(); return; }
  if (mode === 'dive') { dive.start(); refreshContext(); return; }
  if (mode === 'surface') { dive.surface(); refreshContext(); return; }
  if (mode === 'butcher' && nearCarcass) { hunting.butcher(nearCarcass); refreshContext(); return; }
  if (mode === 'stepOff') raft.stepOff();
  else if (mode === 'closelook') camp.stopLooking();
  else if (mode === 'scopeOff' || mode === 'getUp') lookouts.stop();
  else if (mode === 'look' && nearLook) lookouts.use(nearLook);
  else if (mode === 'beacon') beacons.light();
  else if (mode === 'museum') museum.openDesk();
  else if (mode === 'museumLetter') museum.readLetter();
  else if (mode === 'stargaze') camp.look();
  else if (mode === 'rest') camp.rest();
  else if (mode === 'park' && driverView.on) { driverView.leave(() => { vehicles.dismount(); radio.rideOff(); refreshContext(); }); return; } // out of the seat in the dark, then off
  else if (mode === 'park') { vehicles.dismount(); radio.rideOff(); }
  else if (mode === 'ride') { vehicles.board(); if (vehicles.riding) radio.rideOn(); } // in the tap itself: a phone lets the radio start only from a touch
  else if (mode === 'board') { raft.board(); if (raft.aboard) radio.rideOn(); }
  else if (mode === 'stand') { stopRoast(); actions.endCamp(); }
  else if (mode === 'douseNear' && nearFire) actions.douseNear(nearFire);
  else if (mode === 'chop' && nearTree) actions.startChop(nearTree);
  else if (mode === 'sitFire') { emotes.stop(); actions.startCamp(); }
  else if (mode === 'benchUp') seasons.party.stand();
  else if (mode === 'eatGinger' && nearGinger) eatGinger(nearGinger);
  else if (mode === 'use' && nearProp) props.use(nearProp);
  else if (mode === 'mine' && nearOre) mines.use(nearOre);
  else if (mode === 'rune' && nearRune) ruins.use(nearRune);
  else if (mode === 'altar' && nearAltar) ruins.look(nearAltar);
  else if (mode === 'unsign' && nearSign) takeDownSign(nearSign);
  else if (mode === 'aboutSign' && nearSign) safety.about({ kind: 'sign', id: nearSign.id, owner: nearSign.owner || null, peer: nearSign.from || null, name: nearSign.ownerName, body: nearSign.text });
  else if (mode === 'fish') fishing.start();
  else if (mode === 'fishSwamp') progress.toast('Fishing', tt('No fishing or bottles in a swamp'), tt('The water is too murky · find a river or the sea'));
  else if (mode === 'fishShallow') progress.toast('Fishing', tt('The water is too shallow here'), tt('Walk to where it gets deeper, then cast'));
  else if (mode === 'fishLocked') progress.toast('Fishing', tt('Unlocks at Lv.{n}', { n: FISH_LVL }), tt('You are Lv.{n} · explore to level up', { n: progress.state.lvl }));
  else if (mode === 'reel') fishing.reel();
  refreshContext();
}
/* the Camp menu: what you can make or do here (it changes when you sit by a fire) */
function menuItems() {
  const wood = progress.count('wood'), items = [];
  if (actions.sitting) {
    const f = actions.fire, fish = Object.keys(SPECIES).some((id) => progress.count('fish_' + id) > 0);
    items.push(['cook', tt('Cook a fish'), fish ? tt('Eat it for a speed boost') : tt('No fish in your bag'), !fish || !fires.isLit(f)]);
    { const nm = progress.count('meat') + progress.count('crocMeat') + progress.count('seafood');
      items.push(['meat', tt('Roast meat'), nm ? tt('Heals you · {n} in your bag', { n: nm }) : tt('Hunt in a hunting ground for meat'), !nm || !fires.isLit(f)]); }
    items.push(['coffee', tt('Hand-drip coffee'), fires.isLit(f) ? tt('Brew a cup · quicker feet, steadier aim') : tt('The fire is out'), !fires.isLit(f)]);
    const away = myCamps.filter((c) => Math.hypot(c.x - f.x, c.z - f.z) > 20);
    items.push(['travel', tt('Travel to a camp'), away.length ? ttn(away.length, '{n} of your camps elsewhere', '{n} of your camps elsewhere') : tt('Make camps in other places to travel between them'), !away.length]);
    if (f && f.mine && fires.isLit(f)) items.push(['douse', tt('Put out the fire'), tt('It stays on as your camp')]);
    items.push(['stand', tt('Stand up'), tt('Leave it burning')]);
  } else {
    const ab = raft.aboard || vehicles.riding || dolphins.riding; // a raft or a ride keeps your feet off the land: no camp or sign from the saddle
    const opt = actions.campOption();
    const rope = !!P.deck, plot = !ab && (rope || homes.occupied(P.x, P.z, 1.2)), onPlot = rope ? tt(P.deck === 'timber' ? 'Not on the bridge' : 'Not on the rope bridge') : tt('Not on a home’s plot'); // a home's ground is kept clear (and nothing is put up on a rope bridge)
    items.push(['craft', tt('Craft gear'), tt('{a}/{b} made · from what you mine', { a: crafting.made.length, b: GEAR_ORDER.length }), false]);
    // your camp: a tent and a telescope, to pitch and to move as you go
    items.push(['tent', camp.pitch ? tt('Move the tent here') : tt('Pitch a tent'),
      plot ? onPlot : camp.pitch ? tt('Rest inside for a few minutes of quicker travel') : tt('{n} wood · a place to rest out in the wild', { n: TENT_COST.wood }), ab || !!plot || wood < TENT_COST.wood]);
    items.push(['scope', camp.scope ? tt('Move the telescope here') : tt('Set up a telescope'),
      plot ? onPlot : camp.scope ? tt('Read the night sky wherever you camp') : tonight.free ? tt('No materials needed this time') : tt('{w} wood · {i} iron · {q} crystal', { w: SCOPE_COST.wood, i: SCOPE_COST.iron, q: SCOPE_COST.quartz }),
      ab || !!plot || !tonight.free && Object.entries(SCOPE_COST).some(([id, n]) => progress.count(id) < n)]);
    items.push(['home', tt('Home'), homeLine(), false]);
    if (ab) items.push(['camp', tt('Make camp'), raft.aboard ? tt('Step off the raft first') : tt('Get off your ride first'), true]);
    else if (opt.kind === 'sit') items.push(['camp', tt('Sit by the fire'), opt.fire.mine ? tt('Your campfire') : tt("{name}'s campfire", { name: opt.fire.ownerName || tt('Someone') })]);
    else if (opt.kind === 'relight') items.push(['camp', tt('Relight your camp'), tt('{n} wood · you have {have}', { n: RELIGHT_COST, have: wood }), wood < RELIGHT_COST]);
    else if (opt.kind === 'theirs') items.push(['camp', tt("{name}'s old camp", { name: opt.fire.ownerName || tt('Someone') }), tt('Make your own a few steps away'), true]);
    else if (plot) items.push(['camp', tt('Make camp'), onPlot, true]);
    else items.push(['camp', tt('Make camp'), tt('{n} wood · you have {have}', { n: CAMP_COST, have: wood }), wood < CAMP_COST]);
    if (!ab) {
      const spot = rope ? null : raft.launchSpot();
      const bk = BOATS[raft.kind];
      items.push(['raft', tt('Launch a {boat}', { boat: tt(bk.name).toLowerCase() }), spot ? tt('{n} wood · you have {have}', { n: bk.cost, have: wood }) : tt('Stand by the water to launch one'), !spot || wood < bk.cost]);
    }
    const signed = wdb.canWrite || NET_LOCAL;
    items.push(['sign', tt('Put up a sign'), ab ? tt('Step off the raft first') : plot ? onPlot : signed ? tt('{n} wood · anyone can read it', { n: SIGN_COST }) : tt('Sign in to leave signs for others'), ab || !!plot || !signed || wood < SIGN_COST]);
  }
  return items;
}
function setMenu(open) {
  if (open) {
    renderMenu();
    setEmoteMenu(false);
    if (!document.getElementById('rideMenu').hidden) vehicles.toggleMenu(); // one menu at a time
  }
  campMenu.hidden = !open; campBtn.setAttribute('aria-expanded', open);
}
/* the open menu follows the game: boarding, stepping off, sitting or spending wood redraws it in place,
   so a label like "Step off the raft first" never outlives the raft you left */
const menuKeyNow = () => [raft.aboard, vehicles.riding, dolphins.riding, actions.sitting, progress.count('wood'), !!camp.pitch, !!camp.scope, !!P.deck, actions.sitting ? '' : actions.campOption().kind].join('|');
/* The Make menu, in the tray (wheel.js): each thing with what it costs; what you have is in the tray's head. */
const WHEEL_ICON = {
  camp: '<path d="M12 3c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z"/><path d="M4 21l16-3M20 21L4 18"/>',
  tent: '<path d="M12 4 2 20h20z"/><path d="M12 4v16M9 20l3-6 3 6"/>',
  scope: '<path d="M5 14l11-6 2 4-11 6zM9 16l-2 5M13 14l2 7"/>',
  raft: '<path d="M3 16c3 2 15 2 18 0l-2 4H5z"/><path d="M6 16 9 5h6l3 11"/>',
  sign: '<path d="M4 5h16v8H4zM12 13v8"/><path d="M7 9h7"/>',
  craft: '<path d="M14.5 6.5l3 3M4 20l9.5-9.5M13 4l7 7-2.5 2.5-7-7z"/>',
  cook: '<path d="M3 12c3-4 7-5 11-3 2 1 3 2 4 3-1 1-2 2-4 3-4 2-8 1-11-3z"/><path d="M18 12l3-3v6z"/>',
  meat: '<path d="M5 14c-1-5 3-9 8-9 4 0 7 3 6 7-1 5-5 7-9 7-3 0-5-2-5-5z"/><path d="M8 13c0-3 2-5 5-5"/><path d="M17 16l4 4"/>',
  coffee: '<path d="M6 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M9 3c-1 1.5 1 2.5 0 4M13 3c-1 1.5 1 2.5 0 4"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/><path d="M16 6V4h2v3.5"/>',
  travel: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  douse: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  stand: '<path d="M12 4v12M6 10l6-6 6 6"/><path d="M5 20h14"/>',
};
/** the tray's name for a thing to make, where the menu's own is too long for a tile */
const MAKE_SHORT = { craft: 'Gear', tent: 'Tent', scope: 'Telescope', raft: '', sign: 'Sign', camp: '', travel: 'To a camp', douse: 'Put out', cook: 'Grill fish', coffee: 'Coffee' };
/** one tile of a tray: its picture, a short name, one short line; the whole of it is said on a press when it can't be chosen */
const tile = (attr, icon, name, line, full, off) => `<button class="mi" ${attr} data-sm="${esc(full)}" aria-label="${esc(name)} · ${esc(full)}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span><b>${esc(name)}</b><small>${esc(line)}</small></span></button>`;
function renderMenu() {
  campMenu.innerHTML = menuItems().map(([k, b, sm, off]) => {
    const name = k === 'raft' ? tt(BOATS[raft.kind].name) : MAKE_SHORT[k] ? tt(MAKE_SHORT[k]) : b;
    const line = k === 'scope' && !camp.scope ? tt(off ? 'Not enough materials' : 'Ready to set up') : sm.split(' · ')[0];
    return tile(`data-k="${k}"`, WHEEL_ICON[k] || '', name, line, sm, off);
  }).join('');
  document.getElementById('trayRes').innerHTML = [['wood', 'Wood'], ['iron', 'Iron ore'], ['quartz', 'Crystal']]
    .map(([id, n]) => `<button type="button" data-res="${id}">${tt(n)} <i>${progress.count(id)}</i></button>`).join('');
  menuKey = menuKeyNow();
}
/* tap a material at the top of the Make menu: where to get it rises from it and fades */
const RES_HOW = {
  wood: 'Walk up to a tree and tap Chop',
  iron: 'Swing at the grey seams inside a mine',
  quartz: 'Pale seams in mines · the altar of a ruin',
};
function resTip(el) {
  const how = RES_HOW[el.dataset.res];
  if (!how) return;
  const r = el.getBoundingClientRect(), tip = document.createElement('div');
  tip.className = 'res-tip'; tip.textContent = tt(how);
  tip.style.left = `${Math.round(r.left + r.width / 2)}px`; tip.style.top = `${Math.round(r.top)}px`;
  document.body.appendChild(tip);
  tip.addEventListener('animationend', () => tip.remove());
}
document.getElementById('trayRes').addEventListener('click', (e) => { const res = e.target.closest('[data-res]'); if (res) resTip(res); });
// a tile that can't be chosen yet, pressed: why (pointerdown reaches a disabled button where click does not)
document.getElementById('tray').addEventListener('pointerdown', (e) => { const b = e.target.closest('.mi:disabled'); if (b && b.dataset.sm) inventory.flash(b.dataset.sm); });
campMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]');
  if (!b || b.disabled) return;
  setMenu(false);
  const k = b.dataset.k;
  if (k === 'camp') { emotes.stop(); actions.startCamp(); }
  else if (k === 'raft') { if (dolphins.riding) return; emotes.stop(); raft.build(); }
  else if (k === 'sign') openSignDialog();
  else if (k === 'cook') { const id = roastPick(); if (id) cook(id); }
  else if (k === 'meat') cook('meat');
  else if (k === 'coffee') openCoffee();
  else if (k === 'craft') crafting.open();
  else if (k === 'tent') camp.pitchTent();
  else if (k === 'scope') camp.setTelescope();
  else if (k === 'travel') map.openTravel();
  else if (k === 'home') setHomeMenu(true);
  else if (k === 'douse') actions.douseCamp();
  else if (k === 'stand') { stopRoast(); actions.endCamp(); }
  refreshContext();
});
ctxBtn.addEventListener('click', doContext);
ctxAlt.addEventListener('click', (e) => doContext(e, ctxAlt));

/* The house's room, furnished from above: Interior (on the Make button's place while you are in your own room) fades
   to the room seen from over its walls, the walker out of sight; Done fades back (cabin.js decor, decorUI.js). */
const decorUI = createDecorUI({
  decor, camera, canvas, tt,
  sets: () => cleanSets(progress.state.cabinSets),
  keep: (list) => { progress.state.cabinSets = cleanSets(list); progress.touch(); },
  onDone: () => setDecor(false),
});
function setDecor(on) {
  if (decorFade || on === decor.on || (on && !decor.can)) return false;
  emotes.stop(); setMenu(false); setEmoteMenu(false);
  decorFade = { on, t: 0, cut: false };
  return true;
}
function decorTick(dt) {
  if (decorFade) {
    const f = decorFade, CUT = 0.22, OUT = 0.4;
    f.t += dt;
    if (!f.cut && f.t >= CUT) { // behind the dark: in (or out of) the view from above
      f.cut = true;
      if (f.on) { if (decor.begin()) { decor.fit(camera.aspect, camera.fov, 76 / innerHeight, (innerHeight > 560 ? 180 : 150) / innerHeight); decorUI.show(); hero.root.visible = false; document.body.classList.add('decor'); } }
      else { decor.end(); decorUI.hide(); hero.root.visible = true; document.body.classList.remove('decor'); iglooSnap = true; }
      refreshContext();
    }
    roomVeil.style.opacity = String(f.t < CUT ? f.t / CUT : Math.max(0, 1 - (f.t - CUT) / OUT));
    if (f.t >= CUT + OUT) { decorFade = null; roomVeil.style.opacity = '0'; }
  }
  if (decor.on && !decor.can && !decorFade) { decor.end(); decorUI.hide(); hero.root.visible = true; document.body.classList.remove('decor'); } // (sent out of the room)
  decorUI.tick(dt);
}

/* Home, from the Make wheel: a sheet of what you can do with a house and an igloo — build one (choose a plot first),
   go on with it, raise the next tier, or take it down (asked first) */
const homeMenu = document.createElement('div');
homeMenu.id = 'homeMenu'; homeMenu.className = 'hud menu'; homeMenu.hidden = true;
document.body.appendChild(homeMenu);
const onSnow = () => biome(sample(P.x, P.z)) === 'snow' || winterAt(P.x, P.z) > 0.5;
const nearHome = (rec, r) => !!rec && Math.hypot(rec.x - P.x, rec.z - P.z) < r;
/** the wheel's line under Home */
function homeLine() {
  const h = homes.house, ig = homes.igloo;
  if (!homesWrite() && !h && !ig) return tt('Sign in to build a home');
  if (!h && !ig) return tt('A house of your own, or an igloo on snow');
  const parts = [];
  if (h) parts.push(h.stage >= 5 ? tt(tiersOf(h)[h.tier].name) : tt('{tier} {n}/5', { tier: tt(tiersOf(h)[h.tier].name), n: h.stage }));
  if (ig) parts.push(ig.done ? tt('Igloo') : tt('Igloo · {n} blocks', { n: homes.iglooBlocks }));
  return parts.join(' · ');
}
/** the kinds of house to choose from: [kind (houseKinds.js), what it is, where it goes] */
const HOUSES = [
  ['log', 'Build a log house', 'Logs, a porch and a chimney · on any flat ground'],
  ['hanok', 'Build a hanok', 'A Korean tiled-roof house · on any flat ground'],
  ['stilt', 'Build a house on the water', 'On piles, with a walkway · from a beach, facing the sea'],
  ['adobe', 'Build a desert house', 'Earth walls and a roof to climb · on any flat ground'],
];
function homeRows() {
  const rows = [], h = homes.house, ig = homes.igloo, signed = homesWrite(), ab = raft.aboard || vehicles.riding || glider.active || dolphins.riding;
  const why = !signed ? tt('Sign in to build a home') : ab ? tt('Get off your ride first') : '';
  if (homes.placing) rows.push(['placeCancel', tt('Stop choosing a plot'), tt('The stakes come up again'), false]);
  // the house
  if (!h) for (const [style, name, where] of HOUSES) rows.push(['houseNew:' + style, tt(name), why || tt(where), !!why || !!homes.placing]);
  else {
    const st = homes.nextStep(), near = homes.atHouse(h);
    if (st) rows.push(['houseStep', tt('{tier} · step {n} of 5', { tier: tt(tiersOf(h)[h.tier].name), n: st.n }), near ? (FREE_BUILD ? tt(st.label) : tt('{step} · {cost}', { step: tt(st.label), cost: costText(st.cost) })) : tt('Next: {step} · go to your house to build it', { step: tt(st.label) }), false]);
    else if (h.tier < 3) rows.push(['houseUp', tt('Raise it to a {name}', { name: tt(tiersOf(h)[h.tier + 1].name).toLowerCase() }), (FREE_BUILD ? tt('Tier {t} · step by step, no materials needed', { t: h.tier + 1 }) : tt('Tier {t} · {cost} in all, step by step', { t: h.tier + 1, cost: costText(tierCost(h.tier + 1, h)) })), false]);
    else rows.push(['', tt(KINDS[h.style] ? 'Your house is complete' : 'Your homestead is complete'), tt('Rest at its door any time'), true]);
    rows.push(['houseDown', tt('Take down the house'), FREE_BUILD ? tt('The trees on the plot grow again') : tt('Half of what went into it comes back · the trees grow again'), false, true]);
  }
  // the igloo
  if (!ig && !iglooOpen(progress, false)) rows.push(['', tt('Build an igloo'), (progress.state.lvl || 1) < IGLOO_LVL ? tt('Opens on snow, from Lv.{n}', { n: IGLOO_LVL }) : tt('Opens when you come to snow'), true]);
  else if (!ig) rows.push(['iglooNew', tt('Build an igloo'), why || (onSnow() ? tt('Here on the snow · cut blocks and stack them') : tt('Only on snow: high peaks, or the meeting camps in winter')), !!why || !!homes.placing]);
  else {
    const near = nearHome(ig, PLOT_R.igloo + 2.5);
    rows.push(['iglooGo', ig.done ? tt('Add to your igloo') : tt('Keep building your igloo'), near ? (ig.done ? tt('Closed: {n} blocks', { n: homes.iglooBlocks }) : tt('{n} blocks laid · close the walls and the roof', { n: homes.iglooBlocks })) : tt('Go to your igloo to build it'), false]);
    rows.push(['iglooDown', tt('Take down the igloo'), tt('The snow goes back · the trees grow again'), false, true]);
  }
  return rows;
}
function renderHomeMenu() {
  homeMenu.innerHTML = `<div class="hm-head"><b>${esc(tt('Home'))}</b><small>${esc(tt('Wood {w} · Iron ore {i} · Crystal {q}', { w: progress.count('wood'), i: progress.count('iron'), q: progress.count('quartz') }))}</small></div>`
    + homeRows().map(([k, b, sm, off, danger]) => `<button type="button" class="mi${danger ? ' danger' : ''}" data-hk="${k}"${off ? ' disabled' : ''}><b>${esc(b)}</b><small>${esc(sm)}</small></button>`).join('');
}
function setHomeMenu(open) {
  if (open) { renderHomeMenu(); setMenu(false); setEmoteMenu(false); setTravelMenu(false); }
  homeMenu.hidden = !open;
}
homeMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-hk]');
  if (!b || b.disabled || !b.dataset.hk) return;
  e.stopPropagation();
  const [k, style] = b.dataset.hk.split(':'), h = homes.house, ig = homes.igloo;
  setHomeMenu(false);
  emotes.stop();
  if (k === 'placeCancel') homes.cancelPlacing();
  else if (k === 'houseNew' || k === 'iglooNew') { if (!homesWrite()) progress.toast('Home', tt('Sign in to build a home'), tt('Homes stay in the world for everyone to see')); else homes.startPlacing(k === 'houseNew' ? 'house' : 'igloo', style); }
  else if (k === 'houseStep') { if (homes.atHouse(h)) homes.buildStep(); else askTravel('house'); }
  else if (k === 'houseUp') homes.upgrade();
  else if (k === 'iglooGo') { if (nearHome(ig, PLOT_R.igloo + 2.5)) openIgloo(); else askTravel('igloo'); }
  else if (k === 'houseDown' || k === 'iglooDown') askDemolish(k === 'houseDown' ? 'house' : 'igloo');
  refreshContext();
});
// taking a home down: asked first
const homeDlg = document.createElement('form');
homeDlg.id = 'homeDlg'; homeDlg.className = 'hud dlg'; homeDlg.hidden = true;
homeDlg.innerHTML = '<label><b></b><small></small></label><div class="dlg-row"><button type="button" class="no"></button><button type="submit" class="ok"></button></div>';
document.body.appendChild(homeDlg);
let demolishKind = '';
function askDemolish(kind) {
  demolishKind = kind;
  homeDlg.querySelector('b').textContent = tt(kind === 'house' ? 'Take down your house?' : 'Take down your igloo?');
  homeDlg.querySelector('small').textContent = kind === 'house' && !FREE_BUILD ? tt('It comes down for good. Half of what went into it comes back, and the trees on the plot grow again.') : tt('It comes down for good, and the trees on the plot grow again.');
  homeDlg.querySelector('.no').textContent = tt('Cancel');
  homeDlg.querySelector('.ok').textContent = tt('Take it down');
  homeDlg.hidden = false; homeDlg.querySelector('.no').focus();
}
homeDlg.querySelector('.no').addEventListener('click', () => { homeDlg.hidden = true; demolishKind = ''; });
homeDlg.addEventListener('submit', (e) => {
  e.preventDefault(); homeDlg.hidden = true;
  const kind = demolishKind; demolishKind = '';
  if (kind && homes.demolish(kind)) { inventory.refresh(); saveAll(); }
  refreshContext();
});
/** claim the plot under the stakes: a last word with the server first (someone may have built there just now) */
let claiming = false;
async function claimPlot() {
  const sp = homes.placingSpot;
  if (!sp || claiming) return;
  if (!sp.ok) { homes.claim(); refreshContext(); return; } // (it says why not)
  if (!homesWrite()) { progress.toast('Home', tt('Sign in to build a home'), tt('Homes stay in the world for everyone to see')); return; }
  if (!NET_LOCAL) {
    claiming = true;
    const rows = await wdb.homesNear(sp.x, sp.z, 16);
    claiming = false;
    if (rows) for (const r of rows) if (!r.mine) homes.showOther(r);
    if (!homes.recheckPlot()) { homes.claim(); refreshContext(); return; } // someone's home turned up there: it says so
  }
  if (homes.claim()) saveAll();
  refreshContext();
}
document.getElementById('stClose').addEventListener('click', () => { camp.stopLooking(); refreshContext(); });
// the telescope turned down onto the land: watch someone wander about (watcher.js)
const watcher = createWatcher({
  camera, tt, hero,
  targets: () => {
    const out = [];
    for (const p of net.peers.values()) if (p.char && p.char.root.visible) out.push({ key: 'p:' + p.id, name: p.name, pos: p.char.root.position, real: true });
    for (const b of bots.list) if (b.char && b.char.root.visible && !b.away) out.push({ key: 'b:' + b.name, name: b.name, pos: b.char.root.position });
    return out;
  },
  onStop: () => { if (watchFrom === 'camp') camp.stopLooking(); watchFrom = ''; refreshContext(); },
  treeAt: (x, z) => !!world.nearestTree(x, z, 0.9),
});
let watchFrom = ''; // 'camp' (the camp telescope) or 'tree' (a treehouse's spyglass)
document.getElementById('stWatch').addEventListener('click', () => {
  const s = camp.scope;
  if (!s) return;
  watchFrom = 'camp';
  watchSomeone({ x: s.x, y: s.y + 1.55, z: s.z });
});
/** the glass on somebody: whoever is about, and if there is nobody just now, the explorers who roam the land come by (it used
 *  to say no one was in sight, and that was that) */
let watchWait = null;
function watchSomeone(...at) {
  if (watcher.start(...at)) return;
  bots.gather(P); watchWait = { at, from: watchFrom, till: performance.now() + 5000 };
}
function watchTick() {
  const W = watchWait; if (!W) return;
  if (!(W.from === 'tree' ? lookouts.scoping : camp.observing)) { watchWait = null; watchFrom = ''; return; } // (stepped back meanwhile)
  watchFrom = W.from; if (watcher.start(...W.at)) { watchWait = null; return; }
  if (performance.now() > W.till) { watchWait = null; watchFrom = ''; progress.toast('Telescope', tt('No one in sight just now'), tt('Explorers within a few hundred metres show up in the glass')); }
}
// up in a treehouse, at the spyglass: the same glass turned on other players
const scopeWatch = document.getElementById('scopeWatch');
scopeWatch.addEventListener('click', (e) => {
  e.stopPropagation();
  const eye = lookouts.eye;
  if (!eye) return;
  watchFrom = 'tree';
  // (the glass looks from a little way short of them, under the leaves: watcher.js)
  watchSomeone(eye, 0.7, 6.5);
});
document.getElementById('workStop').addEventListener('click', () => { work.cancel('Stopped by hand'); refreshContext(); });
campBtn.addEventListener('click', () => { if (decor.can) { wheel.close(); setDecor(true); } else setMenu(campMenu.hidden); });
const rideBtn = document.getElementById('rideBtn');
/* the sign-in card's tip: a different one every few seconds, fading between them */
const TIPS = [
  'New ground fills in your map and gives XP. Reach a region before anyone else and your name stays on it.',
  'Sit by any lit campfire and cook your catch for a burst of speed.',
  'Make camps in different places, then travel between them from the fire.',
  'Some fish only bite at night, at dawn or in the rain.',
  'A "?" on the radar is a mine or ruin you haven’t found yet.',
  'The higher your level, the faster the rides you can call.',
  'Pitch a tent and set up a telescope to find the constellations at night.',
  'Every new kind of terrain you reach gives you a perk.',
];
// in play: a tip now and then at the very top (tips.js)
const gameTips = createTips({ tt, may: (s) => mayCome(s, progress.state.lvl || 1), canShow: () => started && performance.now() > hushTill + 45e3 && !tour.active && !side.busy && !twister.on && !document.hidden
  && !document.body.classList.contains('map-open') && !document.body.classList.contains('fight') && !document.body.classList.contains('watching')
  && !document.getElementById('toast').classList.contains('on') && document.getElementById('setMenu').hidden });
setInterval(() => gameTips.update(), 1000);
// a level's tip: not under the map, a talk or a scene, and if the next level took its place at once, said at the top later
progress.setTips({
  covered: () => ['map-open', 'folk-talk', 'cinema', 'watching'].some((c) => document.body.classList.contains(c)),
  shown: (lvl) => glint.start(lvl), // (the button it speaks of shimmers: nextSteps.js)
  unread: (lvl) => { if (LEVEL_TIPS[lvl]) gameTips.tell(LEVEL_TIPS[lvl].top); },
});
{
  const tipEl = document.getElementById('tipText');
  let ti = Math.floor(Math.random() * TIPS.length);
  const showTip = () => { tipEl.textContent = tt(TIPS[ti]); };
  showTip();
  setInterval(() => {
    if (document.getElementById('start').hidden) return;
    tipEl.classList.add('out');
    setTimeout(() => { ti = (ti + 1) % TIPS.length; showTip(); tipEl.classList.remove('out'); }, 350);
  }, 6000);
}
// the bag's Map tab: the pause screen's map is the explorer's map itself
document.getElementById('tabMap').addEventListener('click', () => { inventory.close(); if (!tour.active && !map.open) map.toggle(); });
rideBtn.addEventListener('click', () => { if (indoorsNow()) return; setMenu(false); setEmoteMenu(false); setTravelMenu(false); vehicles.toggleMenu(); });

/* Travel: a tile over Ride opens the places you can go: the busiest meeting camp, your tent (once you have
   pitched one) and any friend who is online. Choosing one asks first (you are about to leave where you are). */
const travelBtn = document.getElementById('travelBtn'), travelMenu = document.getElementById('travelMenu'), travelDlg = document.getElementById('travelDlg');
let travelPick = null; // { kind: 'camp' | 'tent' | 'friend', id?, name? }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kmOrM = (d) => (d >= 1000 ? tt('{n} km', { n: (d / 1000).toFixed(1) }) : tt('{n} m', { n: Math.round(d) }));
const GO_ICON = {
  camp: WHEEL_ICON.camp, tent: WHEEL_ICON.tent, house: WHEEL_ICON.home,
  igloo: '<path d="M3 19a9 9 0 0 1 18 0z"/><path d="M9.5 19v-3a2.5 2.5 0 0 1 5 0v3M12 10v3M5 14.500h3M16 14.500h3"/>',
  museum: '<path d="M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18"/>',
  lens: '<circle cx="12" cy="10" r="6.5"/><path d="M8.500 8.500a4 4 0 0 1 2.500-2.200M5 20.500h14"/>',
  friend: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500M16 5.500a3 3 0 0 1 0 5M17.500 14c2.300.7 3.500 3 3.500 6"/>',
};
let travelShown = '';
function renderTravel() {
  const rows = [];
  if (lensSide.on) rows.push(['lens', '', tt('Sky lens'), lensSide.atLens ? tt('You are there now') : tt('Before the silver lens'), lensSide.atLens]); else {
  // the nearest meeting camp (one every 10 km: hubs.js), and how many are at it
  const near0 = nearestCamp(P.x, P.z), camp0 = near0 && { ...near0, n: net.onlinePeers.filter((q) => Math.hypot(q.x - near0.x, q.z - near0.z) < HUB_NEAR * 2).length };
  if (camp0) {
    const at = camp0.d < HUB_NEAR;
    rows.push(['camp', '', tt('Meeting camp'), at ? tt('You are at one now') : (camp0.n ? ttn(camp0.n, '{n} player there · {d}', '{n} players there · {d}', { d: kmOrM(camp0.d) }) : (camp0.grid ? tt('The nearest one · {d}', { d: kmOrM(camp0.d) }) : tt('Where everyone starts out · {d}', { d: kmOrM(camp0.d) }))), at]);
  }
  { // the museum (museum.js): at the foot of its steps
    const m = museumSite();
    if (m) { const d = Math.hypot(m.x - P.x, m.z - P.z), here = d < 30; rows.push(['museum', '', tt('Museum'), here ? tt('You are there now') : tt('Fish, sea creatures, relics and letters · {d}', { d: kmOrM(d) }), here]); }
  }
  if (camp.tent) rows.push(['tent', '', tt('Tent'), tt('Back to where you pitched it'), false]);
  // your house and igloo: go home from anywhere (your tent too, if you'd rather)
  for (const [kind, rec] of [['house', homes.house], ['igloo', homes.igloo]]) {
    if (!rec) continue;
    const d = Math.hypot(rec.x - P.x, rec.z - P.z), here = d < PLOT_R[kind] + 4;
    const what = kind === 'house' ? (rec.tier === 1 && rec.stage === 0 ? tt('Your plot') : tt(tiersOf(rec)[rec.tier].name)) : tt('Igloo');
    rows.push([kind, '', kind === 'house' ? tt('House') : tt('Igloo'), here ? tt('You are there now') : tt('{what} · {d}', { what, d: kmOrM(d) }), here]);
  }
  }
  if (friends.signedIn) {
    const on = friends.friends.filter((f) => f.at);
    for (const f of on.slice(0, 6)) rows.push(['friend', f.id, f.name, tt('Friend · Lv.{n} · {d}', { n: f.lvl, d: f.at.nv ? tt('No visits') : awayTo(f.at) }), !!f.at.nv]);
    if (!on.length) rows.push(['', '', tt('Friends'), friends.friends.length ? tt('No friends online right now') : tt('Add friends in Settings › Friends'), true]);
  }
  const html = rows.map(([go, id, b, sm, off]) => { // the line on a tile: how far (or, for a camp, who is there), the last thing said
    const parts = sm.split(' · ');
    return tile(`data-go="${go}" data-id="${esc(id)}"`, GO_ICON[go || 'friend'], b, go === 'friend' ? parts.slice(1).join(' · ') : go === 'camp' && camp0.n ? sm : parts[parts.length - 1], sm, off);
  }).join('');
  if (html !== travelShown || !travelMenu.firstChild) { travelShown = html; travelMenu.innerHTML = html; } // (looked over again while it is open: only what has changed)
}
function setTravelMenu(open) {
  if (open) renderTravel();
  travelMenu.hidden = !open; travelBtn.setAttribute('aria-expanded', open);
  if (open) { campMenu.hidden = true; setEmoteMenu(false); if (!document.getElementById('rideMenu').hidden) vehicles.toggleMenu(); }
}
travelBtn.addEventListener('click', () => { if (side.on && !lensSide.on) { wheel.close(); askLens(); } else setTravelMenu(travelMenu.hidden); }); // (in the rolled lands: one place to go, so it asks at once)
travelMenu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (!b || b.disabled || !b.dataset.go) return;
  setTravelMenu(false);
  askTravel(b.dataset.go, b.dataset.id);
});
/** the one way to get about on the other side: back to its lens */
function askLens() {
  if (side.held) return;
  travelPick = { kind: 'lens' }; document.getElementById('travelCall').hidden = true;
  travelDlg.querySelector('b').textContent = tt(side.back ? side.back[0] : 'Travel to the sky lens?'); travelDlg.querySelector('small').textContent = tt(side.back ? side.back[1] : 'You will leave this place and arrive before the silver lens.');
  travelDlg.hidden = false; travelDlg.querySelector('.ok').focus();
}
/** ask before going (kind: camp | tent | friend) */
function askInvite(f, go) {
  travelPick = { kind: 'invite', go }; document.getElementById('travelCall').hidden = true;
  travelDlg.querySelector('b').textContent = tt('{name} is calling you', { name: f.name }); travelDlg.querySelector('small').textContent = tt('You will leave this place and arrive next to {name}.', { name: f.name });
  travelDlg.hidden = false; travelDlg.querySelector('.ok').focus();
}
function askTravel(kind, id) {
  if (kind === 'lens') { askLens(); return; }
  const f = kind === 'friend' ? friends.friends.find((q) => q.id === id) : null;
  if (kind === 'friend' && !f) return;
  travelPick = { kind, id, name: f ? f.name : '' }; document.getElementById('travelCall').hidden = kind !== 'friend';
  const [title, line] = kind === 'tent' ? [tt('Travel to your tent?'), tt('You will leave this place and arrive at your tent.')]
    : kind === 'house' ? [tt('Travel to your house?'), tt('You will leave this place and arrive at its door.')]
    : kind === 'igloo' ? [tt('Travel to your igloo?'), tt('You will leave this place and arrive at its door.')]
    : kind === 'museum' ? [tt('Travel to the museum?'), tt('You will leave this place and arrive at the foot of its steps.')]
    : kind === 'camp' ? [tt('Travel to a meeting camp?'), tt('You will leave this place and arrive at the nearest meeting camp.')]
      : [tt('Travel to {name}?', { name: f.name }), tt('You will leave this place and arrive next to {name}.', { name: f.name })];
  travelDlg.querySelector('b').textContent = title;
  travelDlg.querySelector('small').textContent = line;
  travelDlg.hidden = false; travelDlg.querySelector('.ok').focus();
}
document.getElementById('travelCall').addEventListener('click', () => { const t = travelPick; travelDlg.hidden = true; travelPick = null; if (t && t.kind === 'friend') callFriend(t.id); });
document.getElementById('quitCancel').addEventListener('click', () => { document.getElementById('quitDlg').hidden = true; });
document.getElementById('quitDlg').addEventListener('submit', (e) => { e.preventDefault(); const d = e.currentTarget; d.hidden = true; if (folk.giveUp(+d.dataset.id)) map.request(); });
document.getElementById('travelCancel').addEventListener('click', () => { travelDlg.hidden = true; });
travelDlg.addEventListener('submit', (e) => {
  e.preventDefault(); travelDlg.hidden = true;
  const t = travelPick; travelPick = null;
  if (!t) return;
  if (t.kind === 'lens') { side.toLens(); return; }
  if (t.kind === 'invite') { t.go(); return; }
  if (t.kind === 'tent') goToTent();
  else if (t.kind === 'house' || t.kind === 'igloo') goHome(t.kind);
  else if (t.kind === 'camp') goToCamp();
  else if (t.kind === 'museum') { const a = museumArrival(); if (a) teleport(a.x, a.z, a.face, tt('You arrive at the museum'), tt('Walk up the steps and in')); }
  else goToFriend(t.id);
});
/** leave whatever you are doing and go to (x, z), facing `face`; false if you can't right now */
function teleport(x, z, face, title, text = '') {
  if (side.busy) { progress.toast('Travel', tt('Only the sky lens leads out of here'), ''); return false; }
  if (raft.aboard) { progress.toast('Travel', tt('Step off the boat first'), ''); return false; }
  if (glider.active) { progress.toast('Travel', tt('Land first'), ''); return false; }
  if (vehicles.riding) vehicles.dismount();
  if (fishing.active) fishing.cancel();
  if (actions.sitting) actions.leave();
  emotes.stop();
  const fade = document.getElementById('fade');
  fade.classList.add('on');
  setTimeout(() => {
    placeAt(x, z, face);
    hubTick(true);
    wdb.nearby(x, z, true).then(loadNearby);
    setTimeout(() => fade.classList.remove('on'), 300);
    progress.toast('Travel', title, text);
  }, 480);
  return true;
}
/** from one world into the other without a lens, behind the waiting sheet: go() sets it off, and the sheet lifts once that world stands */
async function acrossTo(go, title) {
  wait.raise('across', 30000);
  let gone = false;
  try { await wait.covered(); gone = go(); if (gone) { await wait.painted(); await standReady(() => !lensSide.passage.on && (lensSide.on || landReady()), 25000); } } finally { wait.drop('across'); }
  await wait.gone(); if (gone) progress.toast('Travel', title, '');
}
/** over to somebody on the other side of a sky lens, without going in by one */
function crossTo(q, title) {
  if (raft.aboard) { progress.toast('Travel', tt('Step off the boat first'), ''); return false; }
  if (glider.active) { progress.toast('Travel', tt('Land first'), ''); return false; }
  if (folk.talking || indoorsNow() || mines.inside() || museum.inside || underwater.under || P.dive || tour.active || decor.on || raft.busy || dolphins.riding || twister.on) { progress.toast('Travel', tt('Not from here'), ''); return false; }
  if (vehicles.riding) vehicles.dismount(); if (fishing.active) fishing.cancel(); if (actions.sitting) actions.leave(); emotes.stop();
  acrossTo(() => lensSide.visit(q), title);
  return true;
}
function goToTent() {
  const t = camp.tent;
  if (!t) return;
  // at the tent's door (it looks out along its face), turned toward the tent
  teleport(t.x + Math.sin(t.face) * 3, t.z + Math.cos(t.face) * 3, t.face + Math.PI, tt('You arrive at your tent'));
}
function goHome(kind) {
  const a = homes.arrival(kind);
  if (!a) return;
  if (homes.placing) homes.cancelPlacing();
  teleport(a.x, a.z, a.face, tt(kind === 'house' ? 'You arrive at your house' : 'You arrive at your igloo'));
}
function goToCamp() {
  const near0 = nearestCamp(P.x, P.z), h = near0 && { ...near0, n: net.onlinePeers.filter((q) => Math.hypot(q.x - near0.x, q.z - near0.z) < HUB_NEAR * 2).length }, sp = h && spotNear(h);
  if (!sp) return;
  teleport(sp.x, sp.z, sp.face, tt('Meeting camp'), h.n ? ttn(h.n, '{n} player is here', '{n} players are here') : tt('Sit by the fire and wait for company'));
}
function goToFriend(id) {
  const f = friends.friends.find((q) => q.id === id);
  if (!f || !f.at) { progress.toast('Travel', tt('{name} is not online now', { name: f ? f.name : '' }), ''); return false; }
  if (f.at.nv) { progress.toast('Travel', tt('{name} isn’t taking visits now', { name: f.name }), ''); return false; }
  const o = f.at.o, here = tt('You arrive next to {name}', { name: f.name });
  if (o && lensSide.on) return lensSide.beside(o, here);
  if (o && !side.busy) return crossTo(o, here);
  // a step or two from where they last said they were (dry ground if there is any close by)
  let best = null;
  for (let k = 0; k < 24 && !best; k++) {
    const a = k * 0.9, d = 2.5 + k * 0.6, x = f.at.x + Math.sin(a) * d, z = f.at.z + Math.cos(a) * d;
    if (sample(x, z).h > 0.3) best = { x, z };
  }
  const p = best || { x: f.at.x, z: f.at.z };
  const face = Math.atan2(f.at.x - p.x, f.at.z - p.z); if (!lensSide.on) return teleport(p.x, p.z, face, here); if (!lensSide.free) return false; acrossTo(() => lensSide.goHome(p.x, p.z, face), here); return true;
}

/* meeting camps: a fire that never goes out, a signpost, a little clearing (built as you come near) */
let hubAt = 0, sharedSig = '';
/* The plazas' music (plazaMusic.js): only round the meeting plazas, 3 % at the plaza, fading as you walk away;
   none during the first-visit walk (it has its own tune) or while your radio plays. */
let plazaMusicAt = 0;
function plazaMusicTick() {
  const t = performance.now();
  if (t < plazaMusicAt) return;
  plazaMusicAt = t + 250;
  let d = Infinity;
  if (started && !tour.active && !radio.on) for (const h of campsNear(P.x, P.z, 800)) d = Math.min(d, Math.hypot(h.x - P.x, h.z - P.z));
  sfx.plaza(plazaLevelAt(d));
}
function hubTick(now = false) {
  const t = performance.now();
  if (!now && t < hubAt) return;
  hubAt = t + 1500;
  // a tent or a telescope put up (or moved): tell the players around now, not at the next hello
  const sig = JSON.stringify(camp.shareable);
  if (sig !== sharedSig) { if (sharedSig) net.announce(); sharedSig = sig; }
  for (const h of campsNear(P.x, P.z, 450)) { // (the four and the ones every 10 km: hubs.js)
    if (world.hideTreesNear) world.hideTreesNear(h.x, h.z, 11);
    if (!fires.list.some((f) => f.id === h.id)) fires.spawn(h.x, sample(h.x, h.z).h, h.z, { id: h.id, hub: true, mine: false, ownerName: tt('Everyone'), litUntil: serverNow() + 1e12 }, true);
    const sid = h.id + '-sign';
    if (!signs.has(sid)) {
      const sx = h.x + Math.sin(h.face) * 3.4, sz = h.z + Math.cos(h.face) * 3.4;
      signs.add({ id: sid, x: sx, y: sample(sx, sz).h, z: sz, face: h.face + Math.PI, text: tt('Meeting camp'), ownerName: tt('Everyone'), mine: false });
    }
  }
}

/* emotes */
const emoteBtn = document.getElementById('emoteBtn'), emoteMenu = document.getElementById('emoteMenu');
function setEmoteMenu(open) {
  emoteMenu.hidden = !open; emoteBtn.setAttribute('aria-expanded', open);
  if (open) { campMenu.hidden = true; if (!document.getElementById('rideMenu').hidden) vehicles.toggleMenu(); }
}
emoteBtn.addEventListener('click', () => setEmoteMenu(emoteMenu.hidden));
function emote(name) {
  setEmoteMenu(false);
  if (actions.busy || fishing.active || P.swim || !P.grounded || raft.aboard || vehicles.riding || dolphins.riding) return;
  if (side.held || side.riding) return;
  if (name === 'call') {
    if (!(side.on ? side.call(pitchOf(net.myId || '')) : echoes.call(indoorsNow() || !!mines.inside() || museum.inside))) { inventory.flash(tt('Wait for the echo to die away')); return; }
    side.passage.called(); whorlSide.called(); // (a sky lens hears it: other/passage.js; so does the lone tree in a basin of the great meadows: whorl/way.js)
  }
  P.vx = P.vz = 0;
  emotes.play(name);
  if (!side.on) bots.react(name, P);
}
/* the Emote tray: emoji on one tab, moves on the other (the tab you used last stays) */
const EMOTE_ICON = {
  wave: '<circle cx="11" cy="6" r="2.4"/><path d="M11 9v6M11 15l-3 6M11 15l3 6M11 10.500l-4 3M11 10.500l5-4M18.500 3.500l1.500 2M20.500 8l-2 .5"/>',
  cheer: '<circle cx="12" cy="7" r="2.4"/><path d="M12 10v5M12 15l-3 6M12 15l3 6M12 11l-5-6M12 11l5-6"/>',
  sit: '<circle cx="9" cy="6" r="2.4"/><path d="M9 9v7h6l1 5M9 11.500l5 1.500M5 16.500V21"/>',
  clap: '<circle cx="8" cy="6" r="2.4"/><path d="M8 9v6l-2 6M8 15l3 6M8 11l5 1M8 13l5-1M16 9l2-2M17 12h3M16 15l2 2"/>',
  lie: '<circle cx="5" cy="14" r="2.4"/><path d="M8 15h6l6 1M9 15l3-4M3 20h18"/>',
  call: '<circle cx="8" cy="7" r="2.4"/><path d="M8 10v5l-2 6M8 15l3 6M8 11l4-3M15 5c1.200 1.400 1.200 3.600 0 5M18 3c2 2.600 2 6.400 0 9"/>',
  dance: '<circle cx="13" cy="5" r="2.4"/><path d="M13 8l-2 6 4 3-2 4M11 14l-4 5M12.500 10l5-3M12.500 10h-5l-2-3"/>',
  bow: '<circle cx="17" cy="11" r="2.4"/><path d="M14.500 9.500L8 9v12M8 15l2 6M12 10l1 5"/>',
  shrug: '<circle cx="12" cy="6" r="2.4"/><path d="M12 9v6l-3 6M12 15l3 6M12 10l-4 2.500L5 9M12 10l4 2.500L19 9"/>',
  shy: '<circle cx="12" cy="7" r="3.2"/><path d="M12 12v4l-3 5M12 16l3 5M12 13l-4.500-1L9 8M12 13l4.500-1L15 8"/>',
  stretch: '<circle cx="12" cy="8" r="2.4"/><path d="M12 11v5l-3 5M12 16l3 5M12 12L8 7l3-4M12 12l4-5-3-4"/>',
};
const emEmoji = document.getElementById('emEmoji'), emMove = document.getElementById('emMove');
emEmoji.innerHTML = Object.entries(EMOJI).map(([k, [ch, label]]) => `<button class="mi" data-emoji="${k}" aria-label="${esc(tt(label))}"><i>${ch}</i></button>`).join('');
emMove.innerHTML = Object.entries(EMOTES).map(([k, e]) => `<button class="mi" data-emote="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${EMOTE_ICON[k]}</svg><b>${esc(tt(e.label === 'Call out' ? 'Echo' : e.label))}</b></button>`).join('');
for (const b of document.querySelectorAll('[data-emtab]')) b.addEventListener('click', () => {
  for (const o of document.querySelectorAll('[data-emtab]')) o.setAttribute('aria-selected', String(o === b));
  emEmoji.hidden = b.dataset.emtab !== 'emoji'; emMove.hidden = b.dataset.emtab !== 'move';
});
const myPops = createEmojiPops(document.getElementById('names')), popV = new THREE.Vector3();
let emojiAt = -1e9;
/** an emoji over your own head, and everyone near sees it: on foot, in the water or on a ride */
function emoji(k) {
  setEmoteMenu(false);
  const now = performance.now();
  if (now - emojiAt < EMOJI_GAP * 1000 || !myPops.show('me', k)) return;
  emojiAt = now; net.event('emoji', { k });
  if (!side.on) bots.react(k, P);
}
/** each frame, once the camera is set: over your head */
function placeMyEmoji(dt) {
  if (!myPops.has('me')) return;
  popV.set(P.x, P.y + 1.8, P.z).project(camera);
  if (popV.z > 1 || driverView.on || hunting.scoped) myPops.place('me', dt);
  else myPops.place('me', dt, ((popV.x + 1) / 2) * innerWidth, ((1 - popV.y) / 2) * innerHeight);
}
emoteMenu.addEventListener('click', (e) => {
  const j = e.target.closest('[data-emoji]'); if (j) { emoji(j.dataset.emoji); return; }
  const b = e.target.closest('[data-emote]'); if (b) emote(b.dataset.emote);
});
const wheel = createWheel({ tt, touring: () => tour.active, closeMenus: () => { setMenu(false); setEmoteMenu(false); setTravelMenu(false); vehicles.closeMenu(); } });

/* the fight: hold the action button (or E) to reel */
const holdOn = () => { if (fishing.state === 'fight') fishing.setHold(true); };
const holdOff = () => fishing.setHold(false);
ctxBtn.addEventListener('pointerdown', holdOn);
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ctxBtn.addEventListener(ev, holdOff);

/* signs */
const signDlg = document.getElementById('signDlg'), signText = document.getElementById('signText');
function openSignDialog() { signDlg.hidden = false; signText.value = ''; setTimeout(() => signText.focus(), 50); }
document.getElementById('signCancel').addEventListener('click', () => { signDlg.hidden = true; });
signDlg.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = signText.value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
  if (!text) return;
  if (!isClean(text)) { progress.toast('Sign', tt('That word can’t go on a sign'), tt('Others read it · try other words')); return; }
  signDlg.hidden = true;
  actions.startSign(text);
});
async function signPlaced(s) {
  const id = NET_LOCAL ? 'local-' + Math.random().toString(36).slice(2) : await wdb.putSign({ ...s, name: myName() });
  if (!id) { progress.addItem('wood', SIGN_COST); progress.toast('Sign', tt("Couldn't put up the sign"), tt('Your wood is back in your bag')); return; }
  signs.add({ id, ...s, ownerName: myName(), mine: true });
  net.event('sign', { id, x: s.x, z: s.z, f: s.face, tx: s.text });
  progress.toast('Sign', tt('Sign put up'), '');
}
function takeDownSign(sg) {
  wdb.removeSign(sg.id);
  signs.remove(sg.id);
  net.event('signGone', { id: sg.id });
  progress.toast('Sign', tt('Sign taken down'), '');
}

/* camps: tell the world when one is made, relit or put out */
async function campChanged(f, what) {
  if (what === 'made') {
    f.id = NET_LOCAL || !wdb.canWrite ? 'local-' + Math.random().toString(36).slice(2) : await wdb.makeFire({ x: f.x, y: f.y, z: f.z, name: myName(), litUntil: f.litUntil });
    if (!f.id) f.id = 'local-' + Math.random().toString(36).slice(2);
    myCamps.unshift({ id: f.id, x: f.x, y: f.y, z: f.z, litUntil: f.litUntil });
    if (myCamps.length > 5) myCamps.length = 5; // the oldest camp is let go
  } else {
    wdb.setLit(f.id, f.litUntil);
    const c = myCamps.find((m) => m.id === f.id); if (c) c.litUntil = f.litUntil;
  }
  if (what === 'made' || what === 'relit') { bots.onFire(f, P, (q) => fires.isLit(q)); }
  if (what === 'doused') net.event('fireOut', { id: f.id });
  else net.event('fire', { id: f.id, x: f.x, z: f.z, lu: f.litUntil });
}
/* roasting a fish over the fire you're sitting at: the hiker holds it out on a stick, turns it, brings it in
   and eats it (a clip keyframed in Blender: tools/roast.blend.py), then the boost starts */
let roasting = null; // { species } while the fish is on the stick
const RARITY_ORDER = { Common: 0, Uncommon: 1, Rare: 2 };
/** the fish the button roasts: the commonest you have (the bag's own Cook buttons pick any) */
function roastPick() {
  return Object.keys(SPECIES).filter((id) => progress.count('fish_' + id) > 0)
    .sort((a, b) => RARITY_ORDER[SPECIES[a].rarity] - RARITY_ORDER[SPECIES[b].rarity] || progress.count('fish_' + b) - progress.count('fish_' + a))[0] || null;
}
function cook(species) {
  const meat = species === 'meat', sp = SPECIES[species], meatId = progress.count('meat') ? 'meat' : progress.count('crocMeat') ? 'crocMeat' : 'seafood'; // (a crocodile's roasts the same, and the sea's)
  if ((!sp && !meat) || !actions.sitting || !fires.isLit(actions.fire)) { progress.toast('Cooking', tt('You need a lit campfire'), tt('Sit down by one first')); return; }
  if (roasting || progress.count(meat ? meatId : 'fish_' + species) < 1) return;
  inventory.close();
  setMenu(false);
  roasting = { species };
  emotes.stop();
  if (hero.stickFood) hero.stickFood(meat ? 'meat' : 'fish');
  hero.play('roast');
  net.event('clip', { k: 'roast' }); // the others see the fish go on the stick and get eaten
  refreshContext();
}
/** with a Big Pot, those near your fire eat too */
function shareMeal(k, s) { if (rewards.on('bigpot')) net.event('feast', { x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10, k, s }); }
/** every frame: the fish is eaten when the clip ends (stand up or the fire going out puts it away uneaten) */
function roastStep() {
  if (!roasting) return;
  if (!actions.sitting || !fires.isLit(actions.fire)) { stopRoast(); return; }
  const f = actions.fire;
  if (hero.clipTime > 1.2 && hero.clipTime < 4.4 && Math.random() < 0.04) fx.smoke(f.x, f.y + 0.7, f.z, 1); // a wisp off the fish
  if (!hero.clipDone) return;
  const id = roasting.species, sp = SPECIES[id];
  stopRoast();
  if (id === 'meat') { // meat off the fire: it heals
    if (!progress.takeItem('meat', 1) && !progress.takeItem('crocMeat', 1) && !progress.takeItem('seafood', 1)) return;
    hunting.heal(60 + (rewards.on('bigpot') ? 20 : 0)); shareMeal(0.08, 120);
    progress.addBuff('speed', 0.08, 120);
    progress.toast('Cooked', tt('Roast meat'), tt('Health +60 · a little quicker on your feet for 2 min'));
    inventory.flash(`${tt('Raw meat')} −1`); inventory.refresh();
    return;
  }
  if (!progress.takeItem('fish_' + id, 1)) return;
  hunting.heal(25 + (rewards.on('bigpot') ? 20 : 0));
  const c = COOK[sp.rarity], secs = c.secs * rewards.value('season', 1); // (a secret spice: twice as long)
  progress.addBuff('speed', c.speed, secs); shareMeal(c.speed, secs);
  if (c.bite) progress.addBuff('bite', c.bite, secs);
  const eff = tt(c.text) + (secs > c.secs ? ' · ' + tt('twice as long, with the spice') : '');
  progress.toast('Cooked', tt('Grilled {fish}', { fish: tt(sp.label) }), eff[0].toUpperCase() + eff.slice(1));
  inventory.flash(`${sp.label} −1`);
  inventory.refresh();
}
/* A plaza's gingerbread man (xmasTreats.js): picked up and eaten, held in the right hand for three bites; twice as
   quick on your feet for 10 minutes, one at a time. It is gone from the plaza for a minute, then grows back. */
const eating = { on: false, t: 0, snack: null };
function eatGinger(gi) {
  const b = progress.buff('ginger');
  if (b.k) { progress.toast('Gingerbread', tt('Already full of gingerbread'), tt('Its quickness wears off in {t}', { t: mmss(b.left) })); return; }
  if (!seasons.party.eatGinger(gi)) return;
  emotes.stop();
  eating.on = true; eating.t = 0;
  if (!eating.snack) { eating.snack = seasons.party.gingerSnack(); if (eating.snack) scene.add(eating.snack); }
  if (eating.snack) eating.snack.visible = true;
  refreshContext();
}
/** every frame while eating: the pose, the gingerbread man in the fist (less of it at each bite); done (or walked off
 *  mid-bite), its quickness */
function eatStep(dt, moving) {
  if (!eating.on) return null;
  eating.t += dt;
  const e = eatPose(eating.t);
  if (eating.snack) {
    hero.point('handR', [0, -0.07, 0.03], eating.snack.position);
    eating.snack.rotation.set(0, P.face + Math.PI, 0);
    eating.snack.scale.setScalar(Math.max(0.001, e.left));
    eating.snack.visible = e.left > 0.02;
  }
  if (eating.t >= EAT_LEN || moving) {
    eating.on = false;
    if (eating.snack) eating.snack.visible = false;
    progress.addBuff('ginger', GINGER.mult - 1, GINGER.secs);
    progress.toast('Eaten', tt('Gingerbread man'), tt('Twice as quick on your feet for 10 minutes'));
    refreshContext();
    return null;
  }
  return e.pose;
}
/* The presents round a plaza's tree, double-tapped: once a (Korean) day, five things to make with */
function openGift() {
  const now = serverNow();
  if (!giftReady(progress.state.giftDay, now)) { progress.toast('Presents', tt('You have opened today\'s presents'), tt('Come back tomorrow for more')); return; }
  const got = rollGift(), lines = [];
  let kept = 0;
  for (const [id, n] of Object.entries(got)) if (progress.addItem(id, n)) { kept += n; lines.push(`${tt(ITEMS[id].name)} ×${n}`); }
  if (!kept) { progress.toast('Presents', tt('Your bag is full'), tt('Make room and open them again')); return; }
  progress.openedGift(kstDay(now));
  progress.toast('Presents', tt('A present for you'), lines.join(' · '));
  inventory.flash(lines.join(' · ')); inventory.refresh();
  sfx.play('levelup', { vol: 0.5 });
}
const giftRay = new THREE.Raycaster(), giftNdc = new THREE.Vector2(), giftAt = new THREE.Vector3();
let lastTap = { t: -1e9, x: 0, y: 0 };
/** a tap on the view: is it the second of a double tap on a plaza's presents (near enough to reach)? */
function giftTap(x, y) {
  if (side.on) return false;
  const t = performance.now(), dbl = t - lastTap.t < 420 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40;
  lastTap = dbl ? { t: -1e9, x: 0, y: 0 } : { t, x, y };
  if (!dbl || !seasons.party) return false;
  const gifts = seasons.party.giftsNear(P.x, P.z);
  if (!gifts.length) return false;
  const r = canvas.getBoundingClientRect();
  giftNdc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  giftRay.setFromCamera(giftNdc, camera);
  // (each present's box: they stand still, so it is worked out once; a box is surer to catch a tap than its faces)
  let hit = null, bd = Infinity;
  for (const m of gifts) {
    const box = m.userData.tapBox || (m.userData.tapBox = new THREE.Box3().setFromObject(m).expandByScalar(0.08));
    const at = giftRay.ray.intersectBox(box, giftAt);
    if (at) { const d = at.distanceTo(giftRay.ray.origin); if (d < bd) { bd = d; hit = at.clone(); } }
  }
  if (!hit || Math.hypot(hit.x - P.x, hit.z - P.z) > GIFT.reach) return false;
  openGift();
  return true;
}
/* fruit from the bag, eaten anywhere: a little health back (a cactus fruit a little more, and a moment's spring) */
const FRUIT = { berry: { hp: 8 }, fruit: { hp: 15, speed: 0.04, secs: 60 } };
function eatFruit(id) {
  const f = FRUIT[id];
  if (!f || !progress.takeItem(id, 1)) return;
  hunting.heal(f.hp);
  if (f.speed) progress.addBuff('speed', f.speed, f.secs);
  progress.toast('Eaten', tt(ITEMS[id].name), f.speed ? tt('Health +{n} · a little quicker for a minute', { n: f.hp }) : tt('Health +{n}', { n: f.hp }));
  inventory.flash(`${ITEMS[id].name} −1`);
  inventory.refresh();
}
function stopRoast() {
  if (!roasting) return;
  roasting = null;
  hero.play(null);
  net.event('clip', { k: null });
  refreshContext();
}
/* travel between your camps (from one you're sitting at) */
function travelTo(c) {
  if (!actions.sitting) return;
  const fade = document.getElementById('fade');
  fade.classList.add('on');
  setTimeout(() => {
    actions.leave();
    let f = fires.nearest(c.x, c.z, 3);
    if (!f) f = fires.spawn(c.x, sample(c.x, c.z).h, c.z, { id: c.id, mine: true, ownerName: myName(), litUntil: c.litUntil }, true);
    grapple.reset();
    P.x = c.x + 1.6; P.z = c.z + 0.4; P.y = Math.max(sample(P.x, P.z).h, SWIM_Y); P.vx = P.vz = P.vy = 0;
    P.face = Math.atan2(c.x - P.x, c.z - P.z);
    world.update(P.x, P.z, true); updateBio(0, P.x, P.z, true);
    wdb.nearby(P.x, P.z, true).then(loadNearby);
    setTimeout(() => fade.classList.remove('on'), 250);
    progress.toast('Travel', tt('You arrive at your camp'), fires.isLit(f) ? tt('The fire is still burning') : tt('Relight it from the Make menu'));
  }, 480);
}
/* what other players do: fires, signs, catches */
function netEvent(m) {
  if (m.type === 'dm') { if (!safety.peerBlocked(m.from)) trade.hear(m); return; } // a word for you alone: trading (trade.js) — not from someone you blocked
  if (side.on) { if (m.type === 'call' && !safety.peerBlocked(m.from)) side.hear(m.x, m.y, m.z, pitchOf(m.from)); return; } // (over there nothing else is put up by anyone)
  const near = (x, z) => Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x - P.x, z - P.z) < 900;
  if (typeof m.id === 'string' && m.id.length > 64) return;
  // only whoever put a fire or a sign there may put it out or take it down (or relight it)
  const byOwner = (o) => !!o && !o.mine && typeof m.from === 'string' && (o.owner === m.from || o.from === m.from);
  if (m.type === 'bloom') { // someone near you sends up a firework
    if (near(m.x, m.z) && !safety.peerBlocked(m.from) && !indoorsNow() && Math.abs(m.y - sample(m.x, m.z).h) < 60) gifts.firework(m.x, m.y, m.z);
  } else if (m.type === 'feast') { // someone with a Big Pot has cooked, and you are close by
    if (near(m.x, m.z) && Math.hypot(m.x - P.x, m.z - P.z) < 12 && !safety.peerBlocked(m.from) && !indoorsNow()) { progress.addBuff('speed', Math.min(0.25, Math.max(0, Number(m.k) || 0)), Math.min(600, Math.max(0, Number(m.s) || 0))); hunting.heal(25); progress.toast('Big Pot', tt('{name} shares a meal with you', { name: shown(m.by || '', tt('Someone')) }), tt('A little quicker on your feet for a while')); }
  } else if (m.type === 'fire' && typeof m.id === 'string' && near(m.x, m.z)) {
    const f = fires.list.find((q) => q.id === m.id), lu = Math.min(Number(m.lu) || 0, serverNow() + 3600e3);
    if (!f) fires.spawn(m.x, sample(m.x, m.z).h, m.z, { id: m.id, from: m.from, ownerName: m.by, mine: false, litUntil: lu }, true);
    else if (byOwner(f) && lu > serverNow() && !fires.isLit(f)) fires.relight(f, lu);
  } else if (m.type === 'call') { // someone calls out over the land, and you hear it from where they stand
    if (!safety.peerBlocked(m.from) && !indoorsNow() && !underwater.under) { echoes.hear(m.from, m.x, m.y, m.z); whorlSide.heard(m.x, m.z); }
  } else if (m.type === 'fireOut') {
    const f = fires.list.find((q) => q.id === m.id); if (byOwner(f)) fires.douse(f);
  } else if (m.type === 'sign' && typeof m.id === 'string' && near(m.x, m.z) && typeof m.tx === 'string') {
    const text = m.tx.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40);
    if (text) signs.add({ id: m.id, from: m.from, peer: m.from, x: m.x, y: sample(m.x, m.z).h, z: m.z, face: Number(m.f) || 0, text, ownerName: m.by, mine: false });
  } else if (m.type === 'signGone') {
    const sg = signs.list.find((q) => q.id === m.id); if (byOwner(sg)) signs.remove(m.id);
  }
  else if (m.type === 'share') {
    // someone close by told us what they have put up: their tent and telescope, and fires and signs that may
    // never reach the database (a guest's) or went up before we arrived
    camp.showOther(m.from, m.by, m.tent && near(m.tent.x, m.tent.z) ? m.tent : null, m.scope && near(m.scope.x, m.scope.z) ? m.scope : null);
    for (const f of m.fires) if (f.lu > 0) netEvent({ type: 'fire', id: f.id, x: f.x, z: f.z, lu: serverNow() + Math.min(f.lu, 3600) * 1000, from: m.from, by: m.by });
    for (const g of m.signs) netEvent({ type: 'sign', id: g.id, x: g.x, z: g.z, f: g.f, tx: g.tx, from: m.from, by: m.by });
    for (const h of m.homes || []) if (near(h.x, h.z)) homes.showOther({ ...h, name: m.by, owner: m.from });
  } else if (m.type === 'home' && (m.k === 'house' || m.k === 'igloo') && near(m.x, m.z)) {
    // someone's home going up (or changed) close by: the same as the server will soon have it
    homes.showOther({ kind: m.k, x: m.x, z: m.z, face: m.f, tier: m.ti, stage: m.st, shape: m.sh, name: m.by, owner: m.from });
  } else if (m.type === 'homeGone' && (m.k === 'house' || m.k === 'igloo') && Number.isFinite(m.x) && Number.isFinite(m.z)) {
    homes.hideOther(m.k, m.x, m.z, m.from); // (only its owner can say so)
  } else if (m.type === 'gone') camp.hideOther(m.from);
  else if (m.type === 'catch' && m.big) progress.toast('Nearby', tt('{name} landed a {fish}!', { name: m.name, fish: tt(SPECIES[m.species].label) }), `${m.cm} cm`);
}
function loadNearby(r) {
  if (!r) return;
  for (const c of r.fires) {
    if (fires.list.some((f) => f.id === c.id)) continue;
    fires.spawn(c.x, c.y, c.z, c, true);
  }
  for (const sg of r.signs) signs.add(sg);
  for (const f of [...fires.list]) if (f !== actions.fire && Math.hypot(f.x - P.x, f.z - P.z) > 900) fires.remove(f);
  signs.prune(P.x, P.z, 900);
  if (r.homes) homes.sync(r.homes, r.box, r.full); // everyone's homes round here, whether they are about or not
  homes.prune(P.x, P.z, 900);
}
/* region first-finders: the name shows under the place as it comes in at the side, then steps aside */
let firstT = 0, firstFor = '';
const PLACE_IN = 4600; // ms: #place.enter's animation in style.css
function rollFirst() {
  const el = document.getElementById('placeFirst');
  el.hidden = false;
  // it unrolls from the right and rolls back in at the very moment the place name settles to its small size,
  // however late the answer came: both share the name's 4.6 s entrance
  const pa = document.getElementById('placeName').getAnimations()[0];
  const left = Math.max(900, PLACE_IN - (pa ? Number(pa.currentTime) || 0 : 0));
  const roll = Math.min(0.35, 420 / left); // out at the same speed it came in
  el.animate([{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)', offset: roll },
    { clipPath: 'inset(0 0 0 0)', offset: 1 - roll }, { clipPath: 'inset(0 0 0 100%)' }],
  { duration: left, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' });
  firstT = setTimeout(() => { el.hidden = true; }, left + 40);
}
// one question to the world per region visit, shared by the notice (progress.js) and the tag at the side
const claims = new Map();
function claimRegion(rk) {
  if (!claims.has(rk)) { if (claims.size > 40) claims.clear(); claims.set(rk, wdb.claimFirst(rk, myName())); if (perfHud) perfHud.note('first find'); }
  return claims.get(rk);
}
progress.setRegionClaim(claimRegion);
progress.onRegion((rk, nm, isNew, home) => {
  firstFor = '';
  const el = document.getElementById('placeFirst'); el.hidden = true; for (const a of el.getAnimations()) a.cancel(); clearTimeout(firstT);
  claimRegion(rk).then((r) => {
    if (!r) return;
    // (being first here is said in the region's own notice: progress.js)
    el.textContent = r.first ? tt('You found this place first') : tt('First found by {name}', { name: r.name });
    // the place name may still be waiting for the notices to clear: the line rolls out with it
    if (progress.placeIn) rollFirst(); else firstFor = rk;
  });
});
progress.onPlaceShown((rk) => { if (firstFor === rk) { firstFor = ''; rollFirst(); } });

/* fold the radar out of the way; it remembers how you left it */
{ // the radar folds from its badge and opens from the pill it folds into
  const fold = document.getElementById('radarFold'), mini = document.getElementById('radarMini');
  const set = (min) => {
    document.body.classList.toggle('radar-min', min);
    fold.setAttribute('aria-expanded', String(!min)); mini.setAttribute('aria-expanded', String(!min));
    try { localStorage.setItem('echo-radar-min', min ? '1' : ''); } catch { /* private mode: not remembered */ }
  };
  let min = false;
  try { min = localStorage.getItem('echo-radar-min') === '1'; } catch { /* as above */ }
  set(min);
  fold.addEventListener('click', (e) => { e.stopPropagation(); set(true); });
  mini.addEventListener('click', (e) => { e.stopPropagation(); set(false); });
}
/* headlights on the buggy and the hovercraft: the button where Run sits, or L */
const lightBtn = document.getElementById('lightBtn');
function toggleLamps() { if (driverView.locked) return; if (vehicles.toggleLamps()) { lightBtn.classList.toggle('on', vehicles.lampsOn); lightBtn.setAttribute('aria-pressed', vehicles.lampsOn); } }
lightBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleLamps(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyL' && !e.repeat && vehicles.hasLamps && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) toggleLamps(); });
// F: the driver's seat and back (on the buggy)
addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && started && !hunting.scoped && !map.open && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) driverView.toggle(); });

/* the sound beds: what goes on around the player, each frame (one-shots are played where they happen) */
const soundscape = createSoundscape(), deepSound = createDeepSound({ P, hero, sfx, radio });
function sounds(sky, dt) {
  vehicles.lampGlow(Math.max(env.light.night, env.light.dusk * 0.6)); // headlights read strongest in the dark
  sfx.listen(P.x, P.z);
  // the place you are in: forest, beach, a river … by day, night or rain; a cave inside a mine (soundscape.js)
  soundscape.update(dt, P.x, P.z, { night: env.light.night, sky, inside: !!mines.inside(), whirl: Math.max(twister.loud * 1.8, devils.list[0] ? devils.list[0].k * (1 - Math.min(1, devils.list[0].d / (devils.list[0].R * 14))) : 0) });
  { const k = twister.loud; if (k > 0.004) { sfx.loop('amb:falls-far', k); sfx.loop('wind', k * 0.8, 0.55); } else if (sandWind.here > 0.03) sfx.loop('wind', sandWind.here * 0.3, 0.7); } // (heard long before it is near: a far-off fall of water, a low howl)
  const v = vehicles.vehicle;
  if (vehicles.riding && v) { // a small engine, revving with speed (the scooter's runs higher, the hover's hums)
    const k = Math.min(1, Math.abs(v.spd) / 11);
    sfx.loop('car', 0.4 + 0.6 * k, (v.kind === 'scooter' ? 1.15 : v.kind === 'hover' ? 0.8 : 0.9) + 0.45 * k);
  }
  const fly = glider.readout;
  if (fly) sfx.loop('wind', 0.45 + 0.55 * Math.min(1, fly.speed / 60), 0.9 + 0.25 * Math.min(1, fly.speed / 60));
  const hs = Math.hypot(P.vx, P.vz), below = deepSound.update(dt, { eye: underwater.depth, surf: P.swim ? ocean.heightAt(P.x, P.z) : 0, hs }); // (under the sea: what one hears there)
  if (P.swim && !below) sfx.loop('swim', 0.25 + 0.75 * Math.min(1, hs / 2.5)); // (the splashing of it, up on the face of the water)
  for (const f of fires.list) { // a fire crackles for whoever is near it
    if (f.level < 0.05) continue;
    const k = sfx.near(f.x, f.z) * Math.min(1, f.level * 1.2);
    if (k > 0.01) sfx.loop('fire', k);
  }
  sfx.update();
}

/* the little menus and panels: a tap anywhere outside the open one (an empty bit of screen, or another button)
   puts it away; the other button then opens its own */
{
  const $id = (id) => document.getElementById(id);
  const panels = [
    ['campMenu', 'campBtn', () => setMenu(false)],
    ['emoteMenu', 'emoteBtn', () => setEmoteMenu(false)],
    ['travelMenu', 'travelBtn', () => setTravelMenu(false)],
    ['rideMenu', 'rideBtn', () => vehicles.toggleMenu()],
    ['bag', 'bagBtn', () => inventory.close()],
    ['craft', null, () => crafting.close()],
    ['homeMenu', null, () => setHomeMenu(false)],
  ];
  addEventListener('pointerdown', (e) => {
    if (document.body.classList.contains('tour-lock')) return;
    if (tour.active && (tour.step === 'camp' || tour.step === 'warm')) return; // the walk leads you through the Make menu itself
    for (const [pid, bid, close] of panels) {
      const p = $id(pid);
      if (!p || p.hidden || p.contains(e.target)) continue;
      const b = bid && $id(bid);
      if (b && b.contains(e.target)) continue; // its own button toggles it
      if (bid !== 'bagBtn' && e.target.closest && e.target.closest('#tray, #wheelBtn')) continue; // the tray's head and its ✕ close it themselves (wheel.js)
      if ($id('travelDlg') && !$id('travelDlg').hidden && $id('travelDlg').contains(e.target)) continue; // a dialog it opened
      if ($id('homeDlg') && !$id('homeDlg').hidden && $id('homeDlg').contains(e.target)) continue;
      close();
    }
  }, true);
}

/* a menu item that can't be chosen yet (locked, waiting, full), pressed: a short "no" sound. The menus are all built
   of .mi buttons (camp wheel, sea, rides, travel, home, cabin) plus the crafting list's Make buttons. pointerdown
   reaches a disabled button where click does not; click is the backstop, and one press only ever sounds once. */
{
  const DENIED = '.mi, #craft .use, .use[data-make]';
  let deniedAt = -1e9;
  const denied = (e) => {
    const b = e.target && e.target.closest && e.target.closest(DENIED);
    if (!b || !b.disabled) return;
    const now = performance.now();
    if (now - deniedAt < 250) return;
    deniedAt = now; sfx.play('menuDenied', { jitter: 0.03 }); buzz('light');
  };
  addEventListener('pointerdown', denied, { capture: true, passive: true });
  addEventListener('click', denied, { capture: true, passive: true });
}

/* which settings tab is showing: General · Sound · Graphics (settings) or Friends · My info (drawn from live data).
   Declared before the settings block below, which picks the remembered tab as the page loads. */
let socialTab = 'set';
const SOCIAL = new Set(['friends', 'me']);

/* settings, from the gear beside the clock */
{
  const btn = document.getElementById('setBtn'), menu = document.getElementById('setMenu'), terms = document.getElementById('terms');
  const open = (on) => {
    if (on && menu.hidden) sfx.play('openSettings', { jitter: 0 }); // (only when it opens, not when it was open already)
    menu.hidden = !on; btn.setAttribute('aria-expanded', String(on));
    sfx.muffle(on); radio.muffle(on); // the world outside goes far off and muffled while you are in the settings
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.hidden); });
  // the dimmed screen round the panel, and its ✕, put it away
  menu.addEventListener('pointerdown', (e) => { if (e.target === menu && !document.body.classList.contains('tour-lock')) open(false); });
  document.getElementById('setClose').addEventListener('click', (e) => { e.stopPropagation(); open(false); });
  addEventListener('pointerdown', (e) => { if (document.body.classList.contains('tour-lock')) return; if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) open(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); terms.hidden = true; } });
  for (const b of menu.querySelectorAll('[data-setlang]')) {
    b.setAttribute('aria-pressed', String(b.dataset.setlang === curLang));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (b.dataset.setlang === curLang) return;
      langAsk(b.dataset.setlang);
    });
  }
  /* a new language: asked first (it means going back to the start screen), then the trip is saved — never waiting
     on the server for long — and the game starts again in it */
  let langModal = null;
  function langAsk(id) {
    open(false);
    if (!langModal) {
      langModal = document.createElement('div');
      langModal.className = 'ask fr-ask'; langModal.hidden = true; langModal.setAttribute('role', 'alertdialog'); langModal.setAttribute('aria-modal', 'true');
      langModal.innerHTML = '<div class="ask-box"><h2></h2><p></p><div class="ask-row"><button type="button" class="go ghost la-no"></button><button type="button" class="go fr-yes la-yes"></button></div></div>';
      document.body.appendChild(langModal);
    }
    const ko = id === 'ko';
    langModal.querySelector('h2').textContent = ko ? '한국어로 바꿀까요?' : 'Switch to English?';
    langModal.querySelector('p').textContent = ko ? '처음 화면으로 돌아갔다가 한국어로 다시 시작해요. 지금까지의 여행은 저장돼요.' : 'You go back to the start screen and carry on in English. Your trip so far is saved.';
    langModal.querySelector('.la-no').textContent = ko ? '취소' : 'Cancel';
    langModal.querySelector('.la-yes').textContent = ko ? '바꾸기' : 'Switch';
    langModal.querySelector('.la-no').onclick = () => { langModal.hidden = true; };
    langModal.querySelector('.la-yes').onclick = async () => {
      langModal.querySelector('.la-yes').disabled = true;
      if (started) { try { saveAll(); await Promise.race([store.flush(), new Promise((r) => setTimeout(r, 2500))]); } catch { /* saved locally anyway */ } }
      setLang(id);
    };
    langModal.querySelector('.la-yes').disabled = false;
    langModal.hidden = false;
  }
  // graphics: Low · Auto · High (quality.js) — read when the game loads, so a change restarts it, the trip saved first
  for (const b of menu.querySelectorAll('[data-setq]')) {
    b.setAttribute('aria-pressed', String(b.dataset.setq === QUALITY));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (b.dataset.setq === QUALITY) return;
      ask2(tt('Change the graphics?'), tt('The game starts again with the new setting. Your trip so far is saved.'), tt('Change'), async () => {
        if (started) { try { saveAll(); await Promise.race([store.flush(), new Promise((r) => setTimeout(r, 2500))]); } catch { /* saved locally anyway */ } }
        setQuality(b.dataset.setq);
        restart();
      });
    });
  }
  /** the same yes/no box as the language one, for another question */
  function ask2(title, text, yes, then) {
    open(false);
    langAsk(null);
    langModal.querySelector('h2').textContent = title;
    langModal.querySelector('p').textContent = text;
    langModal.querySelector('.la-no').textContent = tt('Cancel');
    langModal.querySelector('.la-yes').textContent = yes;
    langModal.querySelector('.la-yes').onclick = async () => { langModal.querySelector('.la-yes').disabled = true; await then(); };
  }
  // interface size and notice size (uiSize.js): take effect at once, kept on this device
  for (const [attr, get, set] of [['setui', uiSize, setUiSize], ['setnt', noteSize, setNoteSize]]) {
    const bs = [...menu.querySelectorAll(`[data-${attr}]`)];
    const paint = () => { for (const b of bs) b.setAttribute('aria-pressed', String(parseFloat(b.dataset[attr]) === get())); };
    paint();
    for (const b of bs) b.addEventListener('click', (e) => { e.stopPropagation(); set(parseFloat(b.dataset[attr])); paint(); hudLayout.request(); });
  }
  const top = document.getElementById('setTopOff');
  const setTop = (off) => { document.body.classList.toggle('top-off', off); top.checked = off; try { localStorage.setItem('echo-top-off', off ? '1' : ''); } catch { /* not remembered */ } };
  try { setTop(localStorage.getItem('echo-top-off') === '1'); } catch { setTop(false); }
  top.addEventListener('change', () => setTop(top.checked));
  const quiet = document.getElementById('setToastOff');
  const setQuiet = (off) => { document.body.classList.toggle('toast-off', off); quiet.checked = off; try { localStorage.setItem('echo-toast-off', off ? '1' : ''); } catch { /* not remembered */ } };
  try { setQuiet(localStorage.getItem('echo-toast-off') === '1'); } catch { setQuiet(false); }
  quiet.addEventListener('change', () => setQuiet(quiet.checked));
  { // a cooler phone: half the frames a second (?fps=N on the address still wins)
    const cool = document.getElementById('setCool');
    cool.checked = coolOn;
    cool.addEventListener('change', () => {
      coolOn = cool.checked; fpsCap = FPS_ASKED || (coolOn && !FPS_FREE ? 30 : 0);
      RES.repace(); // (the new pace is not slowness)
      try { localStorage.setItem('echo-cool', coolOn ? '1' : ''); } catch { /* not kept */ }
    });
  }
  for (const [id, key] of [['setCamFollow', 'follow'], ['setCamSteer', 'steer']]) {
    const el = document.getElementById(id);
    el.checked = camPrefs[key];
    el.addEventListener('change', () => { if (driverView.on) { paintCamPrefs(); return; } camPrefs[key] = el.checked; try { localStorage.setItem('echo-cam', JSON.stringify(camPrefs)); } catch { /* not kept */ } });
  }
  // Sound: effects and background, each on/off and its level (sfx.js keeps them)
  const snd = document.getElementById('setSfx');
  snd.checked = sfx.enabled;
  snd.addEventListener('change', () => { sfx.enabled = snd.checked; });
  const bg = document.getElementById('setBg');
  bg.checked = sfx.bgEnabled;
  bg.addEventListener('change', () => { sfx.bgEnabled = bg.checked; });
  for (const [id, key, sample] of [['setSfxVol', 'sfxVolume', 'pluck'], ['setBgVol', 'bgVolume', null]]) {
    const el = document.getElementById(id), num = document.getElementById(id + 'N');
    const paint = () => { const v = Math.round(sfx[key] * 100); el.value = v; num.textContent = v + '%'; el.style.setProperty('--v', v + '%'); };
    paint();
    el.addEventListener('input', () => { sfx[key] = el.value / 100; paint(); });
    if (sample) el.addEventListener('change', () => sfx.play(sample, { jitter: 0, ui: true })); // let go: a sound at the new level (clear, not muffled)
  }
  // vibration: only in the iOS app
  const hap = document.getElementById('setHap');
  document.getElementById('setHapRow').hidden = !hapticsAvailable();
  hap.checked = hapticsOn();
  hap.addEventListener('change', () => { setHaptics(hap.checked); if (hap.checked) buzz('medium'); });
  document.getElementById('setTerms').addEventListener('click', () => { open(false); terms.hidden = false; document.getElementById('termsClose').focus(); });
  // the feedback box: a letter to the team, thrown as a paper plane
  document.getElementById('setFeedback').addEventListener('click', () => { open(false); feedback.openDesk(); });
  { // a preview build only: the measurement run (bench.js), one tap from the graphics tab
    const b = document.getElementById('setBench');
    if (bench && isPreview()) { b.hidden = false; b.addEventListener('click', () => { open(false); bench.begin(); }); }
  }
  document.getElementById('termsClose').addEventListener('click', () => { terms.hidden = true; });
  terms.addEventListener('click', (e) => { if (e.target === terms) terms.hidden = true; });
  // the panel's tabs: Settings · Friends · My info (the last one picked comes back next time)
  const tabs = [...menu.querySelectorAll('[data-smtab]')];
  const pick = (name) => {
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.smtab === name));
    for (const p of menu.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== name;
    socialTab = name;
    try { localStorage.setItem('echo-set-tab', name); } catch { /* not kept */ }
    if (SOCIAL.has(name)) { renderSocial(); if (name === 'friends') friends.refresh(); }
  };
  for (const t of tabs) t.addEventListener('click', () => pick(t.dataset.smtab));
  try { const last = localStorage.getItem('echo-set-tab'); if (last && tabs.some((t) => t.dataset.smtab === last)) pick(last); } catch { /* the first tab */ }
  btn.addEventListener('click', () => { if (!menu.hidden) renderSocial(); });
  document.getElementById('frSignIn').addEventListener('click', () => { open(false); signInKeeping(); });
  document.getElementById('setSignIn').addEventListener('click', () => { open(false); signInKeeping(); });
  document.getElementById('setExit').addEventListener('click', async () => {
    open(false);
    if (started) { saveAll(); await store.flush(); }
    restart(); // the title screen, with this trip saved
  });
}
/* Settings › Friends and Settings › My info */
let frMsgT = 0;
const $s = (id) => document.getElementById(id);
const initial = (n) => esc((Array.from(String(n || '?').trim())[0] || '?').toUpperCase());
function frSay(text, ok = true) {
  const m = $s('frMsg'); m.textContent = text; m.className = 'sm-note ' + (ok ? 'ok' : 'bad');
  clearTimeout(frMsgT); frMsgT = setTimeout(() => { m.textContent = ''; }, 6000);
}
const FR_SAY = {
  sent: ['Request sent', true], accepted: ['You are friends now', true], pending: ['Already asked · waiting for them', true],
  already: ['Already friends', true], self: ['That is your own code', false], not_found: ['No player has that code', false],
  full: ['Your friends list is full', false], bad_code: ['A friend code is 6 letters and numbers', false],
  no_profile: ['Try again in a moment', false], guest: ['Sign in to add friends', false], error: ['Could not reach the server · try again', false],
};
function frResult(r) { const [t, ok] = FR_SAY[r] || FR_SAY.error; frSay(tt(t), ok); }
function renderSocial() {
  // the badge: requests waiting for an answer
  const nIn = friends.signedIn ? friends.incoming.length : 0;
  const badge = $s('smBadge'); badge.hidden = !nIn; badge.textContent = nIn > 9 ? '9+' : String(nIn);
  $s('setBtn').classList.toggle('has-req', nIn > 0); // a dot on the gear too: someone is waiting for an answer
  try { playerCard.refresh(); } catch { /* not made yet */ }
  if ($s('setMenu').hidden || !SOCIAL.has(socialTab)) return;
  if (socialTab === 'friends') renderFriends(); else renderMe();
}
function friendRow(f, acts) {
  const on = !!f.at;
  const line = f.lvl ? tt('Lv.{n}', { n: f.lvl }) + ' · ' : '';
  const where = f.status === 'accepted' ? (on ? `<small class="on">${esc(line + tt('Online · {d}', { d: awayTo(f.at) }) + (f.at.nv ? ' · ' + tt('No visits') : ''))}</small>` : `<small>${esc(line + tt('Offline'))}</small>`)
    : `<small>${esc(line + (f.incoming ? tt('Wants to be friends') : tt('Waiting for an answer')))}</small>`;
  return `<li data-id="${esc(f.id)}"><i class="av${on ? ' on' : ''}">${initial(f.name)}</i><div class="who"><b>${esc(f.name)}</b>${where}</div><div class="acts">${acts}</div></li>`;
}
function renderFriends() {
  const signed = friends.signedIn;
  $s('frGuest').hidden = signed; $s('frBody').hidden = !signed; $s('frInvite').hidden = !started;
  if (!signed) return;
  $s('frCode').textContent = friends.code || '······'; $s('frShut').checked = !!progress.state.shut;
  const list = friends.friends.sort((a, b) => (!!b.at - !!a.at) || a.name.localeCompare(b.name));
  const inc = friends.incoming.filter((f) => !safety.isBlocked(f.id)), out = friends.outgoing;
  $s('frInSec').hidden = !inc.length; $s('frInN').textContent = inc.length || '';
  $s('frIn').innerHTML = inc.map((f) => friendRow(f, `<button type="button" class="sm-btn" data-fr="accept">${esc(tt('Accept'))}</button><button type="button" class="sm-btn sm-ghost" data-fr="remove">${esc(tt('Decline'))}</button>`)).join('');
  $s('frN').textContent = list.length || '';
  $s('frList').innerHTML = list.length ? list.map((f) => friendRow(f, (f.at && !f.at.nv ? `<button type="button" class="sm-btn" data-fr="call">${esc(tt('Call over'))}</button><button type="button" class="sm-btn" data-fr="go">${esc(tt('Go'))}</button>` : '')
    + `<button type="button" class="sm-btn sm-ghost" data-fr="remove" data-ask="1" aria-label="${esc(tt('Remove friend'))}">${esc(tt('Remove'))}</button>`)).join('')
    : `<li class="none">${esc(friends.loaded ? tt('No friends yet · share your code, or add someone nearby') : tt('Loading…'))}</li>`;
  $s('frOutSec').hidden = !out.length; $s('frOutN').textContent = out.length || '';
  $s('frOut').innerHTML = out.map((f) => friendRow(f, `<button type="button" class="sm-btn sm-ghost" data-fr="remove">${esc(tt('Cancel'))}</button>`)).join('');
  // signed-in players online close by who are not your friends yet: one tap to ask
  const seen = new Set(), near = [];
  for (const o of net.onlinePeers) {
    const a = friends.accountOf(o.id);
    if (!a || a === friends.uid || seen.has(a) || friends.relation(a)) continue;
    if (apart(o)) continue; const q = o.o || o, d = Math.hypot(q.x - P.x, q.z - P.z);
    if (d > 1500) continue;
    seen.add(a); near.push({ id: a, name: o.name, d });
  }
  near.sort((a, b) => a.d - b.d);
  $s('frNearSec').hidden = !near.length;
  $s('frNear').innerHTML = near.slice(0, 6).map((o) => `<li data-id="${esc(o.id)}"><i class="av on">${initial(o.name)}</i><div class="who"><b>${esc(o.name)}</b><small>${esc(kmOrM(o.d))}</small></div><div class="acts"><button type="button" class="sm-btn" data-fr="ask">${esc(tt('Add friend'))}</button></div></li>`).join('');
}
/** My info's jump and speed are shown at this share of the game's own figures (Lv.1: 0.9 m, 8.6 km/h) */
const ME_SCALE = 0.5;
function renderMe() {
  const st = progress.state, name = myName();
  $s('meAvatar').innerHTML = initial(name);
  if ($s('meNameForm').hidden) $s('meName').textContent = name;
  const via = store.mode !== 'account' && !friends.signedIn ? tt('Guest · saved on this device only') : (document.getElementById('whoName').textContent || tt('Signed in'));
  $s('meVia').textContent = via;
  $s('meLvl').textContent = 'LV.' + st.lvl;
  const need = progress.xpNeed;
  $s('meBar').style.width = Math.min(100, (st.xp / need) * 100).toFixed(1) + '%';
  $s('meXp').textContent = `${st.xp} / ${need} XP`;
  // your jump and your running speed as they are right now (level, perks, gear and any buff counted), shown at half
  // (ME_SCALE): the game's own figures read too big for a first-level explorer
  $s('meJump').innerHTML = (jumpReach(jumpFor(st.lvl)) * ME_SCALE).toFixed(1) + '<small>m</small>';
  $s('meSpeed').innerHTML = (RUN * (P.pace || 1) * (P.runPace || 1) * 3.6 * ME_SCALE).toFixed(1) + '<small>km/h</small>';
  $s('meArea').textContent = progress.areaKm2().toFixed(2) + ' km²';
  $s('meRegions').textContent = st.regions.size;
  $s('meBiomes').textContent = st.biomes.size + ' / 9';
  $s('meFish').textContent = Object.keys(st.codex || {}).length + ' / ' + Object.keys(SPECIES).length;
  $s('meMines').textContent = st.mines.size;
  $s('meFriends').textContent = friends.signedIn ? friends.friends.length : '–';
  $s('meCodeRow').hidden = !friends.signedIn;
  $s('meCode').textContent = friends.code || '······';
  $s('meNote').textContent = friends.signedIn ? tt('Friends add you with this code') : tt('Sign in to keep your progress and add friends');
  // the people you blocked (undo here), and leaving for good
  const bl = safety.blocked;
  $s('meBlockSec').hidden = !bl.length; $s('meBlockN').textContent = bl.length || '';
  $s('meBlocked').innerHTML = bl.map((b) => `<li data-id="${esc(b.id)}"><i class="av">${initial(b.name || '?')}</i><div class="who"><b>${esc(shown(b.name, tt('Someone')) || tt('Someone'))}</b><small>${esc(tt('You blocked them'))}</small></div><div class="acts"><button type="button" class="sm-btn sm-ghost" data-unblock="1">${esc(tt('Unblock'))}</button></div></li>`).join('');
  $s('meDelete').hidden = NET_LOCAL || store.mode !== 'account';
  $s('meAiSec').hidden = $s('meDelete').hidden; $s('meAi').checked = aiConsent.ok;
}
// Gemini for bottles and the journal: off at once; on goes through the question again (what is sent, and the age)
$s('meAi').addEventListener('change', async (e) => {
  const on = e.target.checked;
  e.target.checked = aiConsent.ok; // (the answer moves the switch, not the finger)
  if (on) { if (await aiConsent.ask({ again: true })) progress.toast('Account', tt('Gemini is on'), tt('For your bottles and your journal')); }
  else if (await aiConsent.set(false)) progress.toast('Account', tt('Gemini is off'), tt('Nothing more is sent from now on'));
  else progress.toast('Account', tt('Off on this device'), tt("The server couldn't be reached · it goes up next time"));
});
$s('meBlocked').addEventListener('click', (e) => {
  const b = e.target.closest('[data-unblock]'); if (!b) return;
  const id = b.closest('li').dataset.id; safety.unblock(id);
  progress.toast('Block', tt('Unblocked'), tt('Their signs and notes can show again'));
});
/* leaving for good (App Store 5.1.1(v)): the account and all it kept, gone from the server; then the title screen */
let delModal = null;
$s('meDelete').addEventListener('click', () => {
  if (!delModal) {
    delModal = document.createElement('div');
    delModal.className = 'ask del-ask'; delModal.hidden = true; delModal.setAttribute('role', 'alertdialog'); delModal.setAttribute('aria-modal', 'true');
    delModal.innerHTML = '<div class="ask-box"><h2></h2><p></p><label class="del-type"><span></span><input autocomplete="off" spellcheck="false"></label><div class="ask-row"><button type="button" class="go ghost del-no"></button><button type="button" class="go danger del-yes" disabled></button></div></div>';
    document.body.appendChild(delModal);
    delModal.addEventListener('pointerdown', (e) => { if (e.target === delModal) delModal.hidden = true; });
  }
  const word = tt('delete'), input = delModal.querySelector('input'), yes = delModal.querySelector('.del-yes'), no = delModal.querySelector('.del-no');
  delModal.querySelector('h2').textContent = tt('Delete your account?');
  delModal.querySelector('p').textContent = tt('Your level, map, items, friends, homes, signs and notes in bottles are deleted for good. This can’t be undone.');
  delModal.querySelector('.del-type span').textContent = tt('Type “{word}” to confirm', { word });
  input.value = ''; input.placeholder = word;
  no.textContent = tt('Cancel'); yes.textContent = tt('Delete for good'); yes.disabled = true;
  input.oninput = () => { yes.disabled = input.value.trim().toLowerCase() !== word.toLowerCase(); };
  no.onclick = () => { delModal.hidden = true; };
  yes.onclick = async () => {
    yes.disabled = true; no.disabled = true; yes.textContent = tt('Deleting…');
    const { error } = await supabase.rpc('delete_my_account');
    no.disabled = false;
    if (error) { delModal.hidden = true; progress.toast('Account', tt("Couldn't delete it · try again"), tt('Or write to {mail}', { mail: 'limjhoon8@gmail.com' })); return; }
    started = false; // nothing more is saved
    try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* the account is gone either way */ }
    store.useGuest();
    for (const k of ['voyage-lookbook', 'echo-hidden', 'echo-last-login']) { try { localStorage.removeItem(k); } catch { /* nothing kept */ } }
    try { sessionStorage.setItem('echo-deleted', '1'); } catch { /* no note on the title screen */ }
    restart();
  };
  delModal.hidden = false; setTimeout(() => input.focus(), 60);
});
$s('frAdd').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = $s('frInput').value;
  const r = await friends.add(v);
  frResult(r);
  if (r === 'sent' || r === 'accepted' || r === 'already' || r === 'pending') $s('frInput').value = '';
});
$s('frInput').addEventListener('input', (e) => { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); if (v !== e.target.value) e.target.value = v; });
$s('frInviteGo').addEventListener('click', async () => {
  if (!started) return; const at = side.on ? side.base : P, url = inviteLink(isApp() || !/^https?:$/.test(location.protocol) ? WEB : location.origin, String(net.myId || '').replace(/-[^-]*$/, ''), at.x, at.z), text = tt('Come and walk with me in Echo'), say = $s('frInviteMsg');
  say.textContent = '';
  if (navigator.share) try { await navigator.share({ title: 'ECHO', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; /* the old way, then */ }
  try { await navigator.clipboard.writeText(text + ' ' + url); say.textContent = tt('Copied · send it to a friend'); } catch { say.textContent = url; }
});
$s('frCopy').addEventListener('click', async () => {
  const c = friends.code;
  if (!c) return;
  try { await navigator.clipboard.writeText(c); frSay(tt('Copied · send it to a friend')); } catch { frSay(tt('Your code: {c}', { c })); }
});
for (const id of ['frIn', 'frList', 'frOut', 'frNear']) {
  $s(id).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fr]'), li = e.target.closest('li[data-id]');
    if (!b || !li) return;
    const who = li.dataset.id, kind = b.dataset.fr;
    if (kind === 'remove' && b.dataset.ask === '1') { b.dataset.ask = '2'; b.classList.add('warn'); b.classList.remove('sm-ghost'); b.textContent = tt('Sure?'); setTimeout(() => { if (b.isConnected) renderSocial(); }, 3000); return; }
    if (kind === 'call') { document.getElementById('setBtn').click(); callFriend(who); return; }
    if (kind === 'go') { document.getElementById('setBtn').click(); askTravel('friend', who); return; }
    b.disabled = true;
    if (kind === 'accept') frResult((await friends.accept(who)) === true ? 'accepted' : 'error');
    else if (kind === 'remove') { const r = await friends.remove(who); if (r === 'error') frResult(r); }
    else if (kind === 'ask') frResult(await friends.addId(who));
    renderSocial();
  });
}
$s('frShut').addEventListener('change', (e) => { progress.setShut(e.target.checked); net.shut = e.target.checked; saveAll(); frSay(tt(e.target.checked ? 'Friends can’t call you over or travel to you' : 'Friends can call you over and travel to you')); });
$s('meEdit').addEventListener('click', () => {
  const f = $s('meNameForm'), open = f.hidden;
  f.hidden = !open; $s('meName').hidden = open; $s('meEdit').hidden = open;
  if (open) { $s('meNameInput').value = myName(); $s('meNameInput').focus(); $s('meNameInput').select(); }
});
$s('meNameForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = $s('meNameInput').value.trim();
  if (raw) {
    const n = cleanName(raw);
    if (!isClean(n)) { progress.toast('Name', tt('That name can’t be used'), tt('Others see it · try another')); return; }
    progress.setName(n); net.setMe({ name: n }); friends.saveProfile(); saveAll();
    homes.rename(); for (const kind of ['house', 'igloo']) if (!NET_LOCAL && (kind === 'house' ? homes.house : homes.igloo)) pushHome(kind); // the name over your homes
    progress.toast('Name', tt('You are now {name}', { name: n }), '');
  }
  $s('meNameForm').hidden = true; $s('meName').hidden = false; $s('meEdit').hidden = false;
  renderSocial();
});
// while the panel is up, the friends' places and the numbers keep current
let socialN = 0;
setInterval(() => {
  if (!started) return; if (!travelMenu.hidden) renderTravel(); // (and the friends one could go to)
  if (!$s('setMenu').hidden && SOCIAL.has(socialTab)) { renderSocial(); if (socialTab === 'friends' && ++socialN % 5 === 0) friends.refresh(); }
}, 3000);
{ let put = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) put = Date.now(); else if (started && put && Date.now() - put > 10e3) friends.wake(); }); }

addEventListener('keydown', (e) => {
  if (!started || e.target.tagName === 'INPUT' || driverView.locked || decor.on || decorFade) return; // (the Interior mode has keys of its own: decorUI.js)
  if (side.busy) { // on the other side: the moves, and T for the way to its lens
    if (side.held || e.repeat) return;
    if (e.code === 'KeyT') travelBtn.click(); else if (e.code === 'KeyV') { side.rides.pick(); } else if (e.code === 'KeyE') { if (ctxBtn.dataset.mode) doContext(); else emote('call'); }
    for (const [k, em] of Object.entries(EMOTES)) if (e.code === em.key) emote(k);
    return;
  }
  if (tour.active) { // the walk asks for one thing at a time: E for the action, C once a campfire is the job
    if (tour.blocking) return;
    if (e.code === 'KeyE' && !e.repeat) { if (fishing.state === 'fight') holdOn(); else doContext(); }
    if (e.code === 'KeyC' && (tour.step === 'camp' || tour.step === 'warm') && (!actions.busy || actions.sitting)) setMenu(campMenu.hidden);
    return;
  }
  if (camp.observing && e.code !== 'KeyE') return; // the eye is at the telescope: E is the only way back
  if (e.code === 'KeyE' && !e.repeat) { if (work.busy) work.cancel('Stopped by hand'); else if (fishing.state === 'fight') holdOn(); else doContext(); }
  if (e.code === 'KeyC' && decor.can) setDecor(true);
  else if (e.code === 'KeyC' && !fishing.active && !raft.busy && (!actions.busy || actions.sitting)) setMenu(campMenu.hidden);
  if (e.code === 'KeyR' && !e.repeat && !actions.busy && !raft.busy && !fishing.active && !map.open && !dolphins.riding && !P.deck) { raft.build(); refreshContext(); }
  if (e.code === 'KeyB' && !e.repeat && !actions.busy && !raft.busy && !fishing.active && !map.open) { crafting.toggle(); }
  if (e.code === 'KeyV' && !e.repeat && !actions.busy && !raft.busy && !fishing.active && !map.open && !indoorsNow()) { vehicles.summon(); refreshContext(); }
  for (const [k, em] of Object.entries(EMOTES)) if (e.code === em.key) emote(k);
});
addEventListener('keyup', (e) => { if (e.code === 'KeyE') holdOff(); });

const startScreen = document.getElementById('start'), introScreen = document.getElementById('tourIntro');
/* the grapple's button: a round one over Jump, as Run is beside it (style.css #hookBtn), while one is worn, on foot (Q on a keyboard) */
const hookBtn = document.getElementById('hookBtn');
let grappleAim = [0, 1], folkHid = false;
const grappleOk = (onFoot) => onFoot && started && !P.swim && !actions.busy && !work.busy && !hunting.scoped && !driverView.on
  && !tour.active && !homes.cabin.placed && !fishing.active && !feedback.active;
function fireGrapple() {
  if (lensSide.on) { if (!lensSide.fireHook()) { sfx.play('menuDenied', { jitter: 0 }); buzz('light'); } return; } // (over there it takes the great mushrooms: other/hook.js)
  if (whorlSide.on) { if (!whorlSide.fireHook()) { sfx.play('menuDenied', { jitter: 0 }); buzz('light'); } return; } // (and in the whorled meadow its one tree)
  if (side.busy) return;
  if (glider.active) { // on the wing (Lv.20): let go of it, and fall
    if ((glider.suit || progress.state.lvl >= DROP_LVL) && glider.drop()) { falls.startAt(P.y); wingFall = P.y - sample(P.x, P.z).h > WING_FALL; refreshContext(); }
    return;
  }
  if (!grapple.unlocked) return;
  if (!grappleOk(!(raft.aboard || vehicles.riding || glider.active || dolphins.riding || lookouts.holding || homes.holding))) return;
  if (!grapple.fire(grappleAim[0], grappleAim[1])) { sfx.play('menuDenied', { jitter: 0 }); buzz('light'); } // no tree in reach
}
hookBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fireGrapple(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyQ' && !e.repeat && !hunting.scoped && !map.open && document.getElementById('setMenu').hidden) fireGrapple(); });
/** what is underfoot, for the shoes made for it (folk/rewards.js): by a river or a lake, on sand; looked at twice a second */
const under = { t: 0, river: false, sand: false };
function underFoot(dt) {
  if ((under.t -= dt) > 0) return under; under.t = 0.5; under.river = under.sand = false;
  if (rewards.on('sandshoes')) { const s = sample(P.x, P.z), b = biome(s); under.sand = (b === 'desert' || b === 'beach') && s.h > -0.4; }
  if (rewards.on('rivershoes') && !P.swim) for (let i = 0; i < 13 && !under.river; i++) { const a = i * 1.047, r = i ? (i < 7 ? 7 : 14) : 0, s = sample(P.x + Math.sin(a) * r, P.z + Math.cos(a) * r); under.river = !!s.riv || s.pond > 0.4 || s.oasis > 0.5 || (s.bloom > 0.5 && s.h < -0.05); } // (a pond, an oasis, the blossom hills' still lakes)
  return under;
}
/* a hard landing (falls.js): a thud, a burst of dust, the edges of the screen dark, and slow for a while */
const dazeEl = document.getElementById('daze');
const falls = createFalls(P, hardLanding, () => rewards.on('feathershoes'));
const leaRide = createLeaRide(P, { onThrown: (hard) => { buzz(hard > 7 ? 'medium' : 'light'); sfx.play('jump', { jitter: 0.1 }); }, onLeap: () => { buzz('heavy'); sfx.play('flashJump', { jitter: 0.06 }); fx.flash(P.x, P.y + 0.05, P.z, Math.sin(P.face), Math.cos(P.face)); } });
/* the grapple's moves on the body (character/grappleClips.js): the throw (arms only), hanging from the wire, falling
   after letting go or from high, and a hard landing; only these, so they never cut into fishing, a drink, a roast */
const GR_CLIPS = new Set(['grThrow', 'grHang', 'grLetGo', 'grFall', 'grLand']);
const WING_FALL = 20; // m: let go of the wing higher than this over the ground, and you fall in the falling pose
let wingFall = false;
let grClip = null;
function grPlay(name, o) { if (grClip === name) return; grClip = name; hero.play(name, o); }
function grMoves(onFoot, grapple_ = grapple) {
  if (grClip && !GR_CLIPS.has(grClip)) grClip = null;
  if (!onFoot || P.swim) { if (grClip) { grClip = null; hero.play(null); } return; }
  if (grapple_.winding) return grPlay('grThrow', { upper: true, snap: true }); // (at once: the whole throw is 0.4 s)
  if (grapple_.hooked) { wingFall = false; return grPlay('grHang', { loop: true }); }
  if (grClip === 'grThrow' && grapple_.busy) return; // (the hook still on its way)
  if (grapple_.takeLetGo()) { grClip = 'grLetGo'; return hero.play('grLetGo', { snap: true }); } // let go of the rope: hands open, arms out
  if (grClip === 'grLetGo') { if (!hero.clipDone && !P.grounded) return; grClip = null; hero.play(null); } // (cut short on landing)
  if (grClip === 'grLand') { if (hero.clipDone) { grClip = null; hero.play(null); } return; } // the landing plays out
  if (P.grounded || P.swim) wingFall = false;
  if (wingFall && !P.grounded) return grPlay('grFall', { loop: true }); // falling from the wing, let go of up high
  if (grClip && P.grounded) { grClip = null; hero.play(null); }
}
function hardLanding(h) {
  grClip = 'grLand'; hero.play('grLand');
  P.vx *= 0.15; P.vz *= 0.15; P.land = 1;
  fx.dust(P.x, P.y, P.z);
  sfx.thud(Math.min(1, (h - 8) / 20 + 0.5));
  buzz('heavy');
  dazeEl.style.setProperty('--daze', DAZE_SECS + 's');
  dazeEl.classList.remove('on'); void dazeEl.offsetWidth; dazeEl.classList.add('on');
  dazeAt = performance.now();
}

/** taken (by a sky lens, by a tornado): every menu, window and held thing put away */
let curlFelt = false;
/** in over the edge of the curled hills (curl/stay.js): whoever comes by air is set down on the ground; who rides, rows or walks goes on doing so */
function comeDown() {
  const y = Math.max(world.groundAt(P.x, P.z) ?? sample(P.x, P.z).h, SWIM_Y); if (!glider.active && !grapple.busy && (P.grounded || P.swim || vehicles.riding || raft.aboard || P.y - y < 0.3)) return;
  if (glider.active) glider.reset(); grapple.reset(); falls.reset(); grClip = null; wingFall = false; P.y = y; P.vx = P.vy = P.vz = 0; P.grounded = true; P.jumping = P.flung = P.hooked = false; refreshContext();
}
/** round the ring once: one's true place is moved so far, and whatever one holds on to or rides with it (curl/loop.js) */
function putOver(dx, dz) { P.x += dx; P.z += dz; grapple.shift(dx, dz); vehicles.shift(dx, dz); raft.shift(dx, dz); pets.shift(dx, dz); }
function putAllAway(walking = false) {
  setMenu(false); setEmoteMenu(false); setTravelMenu(false); setHomeMenu(false); vehicles.closeMenu(); wheel.close(); inventory.close(); crafting.close?.(); travelDlg.hidden = document.getElementById('quitDlg').hidden = true;
  if (glider.suit) glider.reset(); if (map.open) map.toggle(); if (fishing.active) fishing.cancel(); if (homes.placing) homes.cancelPlacing(); if (compassView.open) compassView.close?.();
  emotes.stop(); grapple.reset(); falls.reset(); grClip = null; wingFall = false; if (!walking) input.reset(); hero.lantern(false);
}

/* ---------- the other side of a sky lens (다른 세계: src/other/) ----------
   Call out three times before a lens and it takes you in; what is over there is a scene of its own, stepped by
   side.step while everything here stands still. This is what it needs of the game. */
const SIDE_NEEDS = {
  renderer, scene, camera, post, hero, P, cam, tt, buzz, models, net, progress, map, dive, env, clouds, world, weather, bio, emotes, radarCv: document.getElementById('radarCv'),
  input: () => input, camPrefs: () => camPrefs, save: () => saveAll(), toast: (k, t, x) => progress.toast(k, t, x),
  leaTree: () => leaView.tree, // (the tree in the nearest basin of the great meadows: leaTree.js)
  suited: () => suited(), pets, petStep: (dt) => petStep(dt, 0, true),
  winged: () => winged(), saw: () => camera.position,
  gotWing() { progress.setWing(true); saveAll(); progress.toast('Treasure', tt('Wingsuit'), tt('Leap from somewhere high, then press Jump once more')); progress.gain(80); buzz('heavy'); inventory.refresh(); },
  gotSuit() { progress.setSuit(true); hero.suit(true); saveAll(); progress.toast('Treasure', tt('Diving suit'), tt('No more running out of breath · take it off or put it on in your bag')); progress.gain(80); buzz('heavy'); inventory.refresh(); },
  fx, floor: (x, z) => world.groundAt(x, z) ?? sample(x, z).h,
  away: () => indoorsNow() || !!mines.inside() || museum.inside || underwater.under || tour.active,
  placeHome: (x, z, face) => placeAt(x, z, face), homeReady: () => landReady(),
  putAway: (walking) => putAllAway(walking), // (taken)
  // the wire hook and the animal masks go over with you
  hookWorn: () => wornNow() && grappleOwned(), hookHands, hookModel, hookMoves: (afoot, g) => grMoves(afoot, g),
  hookUi(show, lift, ready, busy) { if (hookBtn.hidden === show) hookBtn.hidden = !show; for (const [k, v] of [['ready', ready], ['on', busy], ['drop', false]]) hookBtn.classList.toggle(k, v); if (document.body.classList.contains('hook-on') !== lift) document.body.classList.toggle('hook-on', lift); },
  mask: { update(dt, now, posed) { animals.load(); mask.update(dt, now, posed); }, get eye() { return mask.eye; }, get id() { return mask.id; } },
  deepSound: (dt, o) => deepSound.update(dt, o),
  onEnter() { ctxBtn.hidden = true; ctxAlt.hidden = true; ctxMode = ''; ctxBtn.dataset.mode = ''; hookBtn.hidden = true; for (const c of ['aboard', 'busy', 'fight', 'observing', 'hook-on', 'in-room']) document.body.classList.remove(c); },
  onHome() { hubTick(true); wdb.nearby(P.x, P.z, true).then(loadNearby); refreshContext(); saveAll(); },
  /** your own pace and jump: the level's, and what you have eaten */
  stride() {
    P.pace = paceFor(progress.state.lvl) * (1 + progress.buff('speed').k) * (1 + progress.buff('ginger').k) * rewards.pace(crafting.bonus('boots')) * (lensSide.on ? mask.power.pace : 1) * falls.pace;
    P.runPace = runPaceFor(store.mode === 'account' ? store.uid : null, progress.perks.run, P.swim) * DEBUG_RUN; P.swimPace = progress.perks.swim;
    P.jumpH = jumpFor(progress.state.lvl) + (rewards.jump() + (lensSide.on ? mask.power.jump : 0)) / JUMP_M; P.jumpReach = jumpReach(P.jumpH, progress.state.lvl >= FLASH_LVL);
  },
  leftGround: () => falls.reset(), // (come down from somewhere that was no fall)
  falls: (dt) => falls.update(dt, true, true), // (legs that jump so high land from anywhere)
  context: () => refreshContext(), radio: () => radio.update(), radioOn: () => radio.on, name: () => myName(), local: NET_LOCAL,
  landing(ph) { if (grClip === 'grLand' && hero.clipDone) { grClip = null; hero.play(null); } if (ph.impact > 5) buzz(ph.impact > 11 ? 'medium' : 'light'); },
  lookIdle: () => !input.touching.look && performance.now() / 1000 - lookedAt > FOLLOW.wait,
  lamp: (dt) => { rimLight.value = 0.26; updateLamp(dt); }, emoji: (dt) => placeMyEmoji(dt), daze: (now) => dazeTick(now), autoRes: (now) => autoRes(now),
  state: (s) => (netState = s),
  clock: (dt) => { env.follow(worldTime()); updateDayNight(dt); },
  arrow: () => { rmArrow.style.transform = `rotate(${Math.atan2(Math.cos(P.face), Math.sin(P.face)) + Math.PI / 2}rad)`; },
  chips() { const bh = buffChips(progress).map((t) => `<span>${t}</span>`).join(''); if (bh !== buffsEl.dataset.was) { buffsEl.dataset.was = bh; buffsEl.innerHTML = bh; } },
  canCross: () => canBeTaken() && !vehicles.riding && !glider.active && !grapple.busy && !fishing.active && !work.busy && !indoorsNow(),
};
const lensSide = createOtherSide(SIDE_NEEDS);
/* the rolled land (말려 올라간 단풍 세계: src/roll/), over the end of an autumn walk: another scene of its own, stepped the same way */
const rollSide = createRollSide(SIDE_NEEDS), whorlSide = createWhorlSide(SIDE_NEEDS), side = either(lensSide, rollSide, whorlSide); // (and the whorled meadow, by a call beside the tree in a basin: src/whorl/)
if (NET_LOCAL) Object.assign(window, { __lea: leaView, __heave: heave, __hv: HEAVE, __still: leaStill, __wear: wearGrapple, __hook: grapple, __wing: glider, __put: placeAt, __roll: rollSide, __whorl: whorlSide, __me: P, __cam: cam, __curl: curl, __gl: renderer }); // (for looking at it from outside)
document.getElementById('callBtn').addEventListener('click', () => { wheel.close(); emote('call'); });

/* ---------- the tornado (토네이도: tornado.js, tornadoView.js, tornadoRide.js) ----------
   A great one stands over a big desert now and then. It takes whoever comes too near: a loop of its own runs then
   (tornadoStep), everything else here stands still, and one comes down five kilometres and more away. */
const twister = createTornado({ early: () => (progress.state.lvl || 1) < SCENE_LVL,
  scene, P, camera, cam, hero, fx, sfx, buzz, tt, toast: (k, t, x) => progress.toast(k, t, x), taken: (x, z) => museumClear(x, z) || campsNear(x, z, 40).length > 0,
  floor: (x, z) => world.groundAt(x, z) ?? sample(x, z).h, solids: (x, z) => world.solidsNear(x, z, []), warm: (v) => v.warm(renderer, camera, post.target),
  force: DEBUG.has('tornado') ? Math.max(130, parseFloat(DEBUG.get('tornado')) || (DEBUG.has('ending') ? 620 : 900)) : null, ending: DEBUG.has('ending'), // (testing aid: ?tornado or ?tornado=<m>: one of your own, that far before you, coming to you; with &ending: standing there and dying away, over and over)
  begin() {
    if (vehicles.riding) vehicles.dismount(); if (glider.active) glider.reset(); if (hunting.scoped) hunting.leaveScope(); if (work.busy) work.cancel('Stopped by hand');
    if (actions.sitting) { stopRoast(); actions.leave(); } if (lookouts.holding) lookouts.stop(); if (seasons.party && seasons.party.seated) seasons.party.stand();
    putAllAway(); driverView.check(); grass.part(0); P.riding = false; P.dive = false; P.surf = 0; P.grip = null; P.hooked = false;
    for (const el of [ctxBtn, ctxAlt, hookBtn]) el.hidden = true;
    for (const c of ['aboard', 'busy', 'fight', 'observing', 'hook-on']) document.body.classList.remove(c);
  },
  end({ from, to }) {
    input.reset(); falls.reset(); grClip = null; wingFall = false; world.update(P.x, P.z); updateBio(0, P.x, P.z, true); hubTick(true); wdb.nearby(P.x, P.z, true).then(loadNearby); refreshContext(); saveAll();
    const km = (Math.hypot(to.x - from.x, to.z - from.z) / 1000).toFixed(1);
    setTimeout(() => progress.toast('Sandstorm', tt('The sandstorm carried you {km} km', { km }), tt('Look round: this is where it let go')), 900);
  },
});
/** may it take you now? Not out of a room, a mine, the sea, a boat, a conversation, or in the middle of something with a screen of its own */
const canBeTaken = () => !folk.talking && !side.busy && !indoorsNow() && !mines.inside() && !museum.inside && !underwater.under && !P.dive && !P.swim && !tour.active && !decor.on && !decorFade && !raft.aboard && !raft.busy && !dolphins.riding
  && !camp.observing && !camp.building && !camp.busy && !homes.busy && !homes.holding && !iglooGame.active && !coffee.active && !drinking.on && !hunting.down && !echoes.reading && !treasures.busy && !feedback.active
  && !bottles.busy && !bottles.writing && !hero.edging && !dive.fainting && !driverView.locked && !(actions.busy && !actions.sitting) && !props.busy && !mines.busy && !ruins.busy && !map.open;
/** nothing answers a finger or a key while it has you (the letting go of one still gets through) */
for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'wheel', 'keydown', 'click', 'dblclick']) {
  addEventListener(ev, (e) => { if (!twister.on || (e.target && e.target.closest && e.target.closest('.ask, #errBox'))) return; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, { capture: true, passive: false });
}
/** a frame of being carried off: you, the eye, and what is seen on the way (nothing else of the world moves on meanwhile) */
function tornadoStep(dt, now) {
  twister.step(dt); if (!twister.on) return; // (down again: the usual loop goes on from the next frame)
  twister.aim(dt, (x, z) => Math.max(0, sample(x, z).h));
  hero.animate(dt, P, 0, twister.pose);
  const land = twister.mode === 'land', F = twister.focus, high = P.y - Math.max(0, sample(P.x, P.z).h);
  if (land) forestry.occlude(dt, P.x, P.y + 1.3, P.z, camera.position.x, camera.position.y, camera.position.z);
  world.update(F.x, F.z); world.pump(2); world.cull(camera, F.x, F.z, env.shadowBox);
  windTime.value = now / 1000; rimLight.value = 0.06 + 0.3 * env.light.day; updateLamp(dt);
  grass.update(F.x, F.z);
  updateBio(dt, P.x, P.z);
  wonders.update(dt, now, F.x, F.z, worldTime(), weather.last, env.light);
  seasons.update(dt, F.x, sample(F.x, F.z).h, F.z); flora.update(dt, F.x, F.z, now * 0.001); oases.update(dt, F.x, F.z); arches.update(dt, F.x, F.z); blossomView.update(dt, F.x, F.z, now * 0.001); swampWater.update(dt, F.x, F.z, now * 0.001);
  windOverSand(dt, high > 60);
  const sky = weather.last = weather.update(dt, camera, bio, env.light, Math.min(P.y, 45), high > 90); // (up there no sand and no rain blows past)
  env.follow(worldTime()); twister.update(dt, worldDay(), env.light); dusty(sky);
  env.update(dt, now, P.x, P.z, P.y, camera, bio, sky);
  env.water.visible = high < 240; // (the near sea is a sheet a few hundred metres wide: from high up its edge would show; the far land has its own)
  lenses.update(dt, now, camera, P.x, P.y, P.z); post.setGlare(0); post.setHeat(0); devils.update(dt, 0, P.x, P.z, camera, 0);
  lightning.update(sky, now / 1000, false);
  ocean.update(dt, now, camera, sky); ocean.tick(dt, env.light);
  AIR.uAirHalo.value.w = 1; farland.setOn(true); farland.update(P.x, P.z, env.light, twister.moved && !land ? 5 : 2);
  grass.setLight(env.light.amb, env.light.sun, null);
  updateDayNight(dt); fires.update(dt, now); fx.update(dt, camera.position); sounds(sky, dt); placeMyEmoji(dt);
  modelWarmer.tick(dt); lastFrameAt = performance.now();
  net.update(dt, netState = { ...twister.seen(), face: P.face, speed: 0, swim: false, grounded: P.grounded, sitting: false, fishing: false, md: '' });
  draw(now);
}
/** the wind over the sand (sandWind.js), here and now: its dust, about the dunes and the cliffs (sandPlace.js),
 *  the grains in the air (weather.js) and the sound of it. A great
 *  storm that dies blows its last sand over you too. (?sandwind: blowing all the while) */
function windOverSand(dt, away) {
  if (bio.desert < 0.05 && !sandWind.k) { weather.blow(0, 1, 0); return; }
  const w = sandWindAt(P.x, P.z, worldDay() * 960, sandAir), last = twister.last, wet = weather.last ? weather.last.dust : 0;
  if (DEBUG.has('sandwind') && w.k < 0.8) { w.k = 0.86 + 0.14 * Math.sin(performance.now() * 0.0007); w.dx = 0.8; w.dz = 0.6; }
  let everywhere = 0;
  if (last > w.k && twister.near) { w.k = last; w.dx = twister.near.lean.x; w.dz = twister.near.lean.z; everywhere = 1; }
  if (wet > 0.25 && wet > w.k) { w.k = Math.min(1, wet); w.dx = 0.943; w.dz = 0.333; } // (and the desert's own bad weather runs over the ground as well)
  sandWind.update(dt, away ? 0 : w.k * Math.min(1, bio.desert * 1.6), w.dx, w.dz, P.x, P.z, env.light, camera, everywhere);
  weather.blow(sandWind.here, sandWind.dir.x, sandWind.dir.y);
}
/** the air about it: hazy with sand, the sky gone pale and warm */
function dusty(sky) { const g = twister.gloom; if (g > 0.01) sky.dust = Math.max(sky.dust, 0.16 * g); }

let stepFails = 0;
// ?fps=30: draw at most this many frames a second (a test: does a phone that slows down after a few minutes hold
// steady when it works half as hard?). Off unless asked for.
let capLast = 0;
perfWatch.own = step; // (?perf: the frame loop's own time is shown apart from the page's other work)
function step(now) {
  requestAnimationFrame(step);
  if (fpsCap && now - capLast < 1000 / fpsCap - 4) return;
  capLast = now;
  const frameStart = performance.now();
  if (perfHud) perfHud.frame(now);
  // one frame's trouble never freezes the game: it is shown (a preview build) and the world is still drawn
  try { stepInner(now); } catch (e) {
    if (stepFails++ < 3) showError('frame: ' + ((e && e.stack) || e));
    try { draw(now); } catch { /* nothing more to do this frame */ }
  }
  if (perfHud) perfHud.done();
  if (bench) { bench.frame(now, benchLast, started); if (bench.active) bench.sync(); benchLast = performance.now() - frameStart; } // (a run: the frame's work up to the graphics card's end of it)
}
function stepInner(now) {
  HEAVE.amp = 0; P.swell = null; // (the meadows' waves are set anew below; nowhere else are there any)
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (sizeChanged()) resize(); // the screen changed under us without saying so (see resize)
  if (creator.active) { creator.frame(dt); return; }
  if (!started) { if (!startScreen.hidden || !introScreen.hidden) driftBg(dt); curl.early(P); world.warm(renderer, camera, post.target); modelWarmer.tick(dt); draw(now); if (!wait.on) autoRes(now); return; } // (and as sharp as the phone keeps up with, as in the game: left out here, the sign-in card's land was drawn at full size however slow it ran)

  folk.setAwake(!side.busy && !twister.on);
  lensSide.tick(dt); // a sky lens called to: it answers, and takes you (other/)
  rollSide.tick(dt, tour.active || lensSide.busy || whorlSide.busy || twister.on); // (and the hidden way at the end of the autumn walk: roll/)
  whorlSide.tick(dt, tour.active || lensSide.busy || rollSide.busy || twister.on); // (and the tree in a basin of the great meadows, called to: whorl/)
  if (side.on || side.covered || twister.on) bots.rest(); // (they are not moved on meanwhile: no name stays on the page where it last stood)
  if (side.on) { side.step(dt, now); lastFrameAt = performance.now(); return; }
  if (side.covered) { farland.update(P.x, P.z, env.light, 12); lastFrameAt = performance.now(); return; } // (nothing of home shows through the light: its time goes to getting the other side ready)
  if (twister.on) { curl.lay(); pets.away(); try { tornadoStep(dt, now); } catch (e) { twister.abort(); env.water.visible = true; throw e; } if (!twister.on) env.water.visible = true; return; } // (carried off: on the ground again whatever happens)
  const taken = side.passage.on;

  // movement relative to camera
  const inp = input.read();
  if (taken || curl.held) { inp.x = inp.y = inp.mag = 0; inp.run = false; }
  if (!tour.allows('move')) { inp.x = inp.y = inp.mag = 0; } // the first-visit walk: only what the step teaches
  if (decor.on || decorFade) { inp.x = inp.y = inp.mag = 0; } // furnishing from above: the walker waits where they stood
  if (!tour.allows('run')) inp.run = false;
  const actPose = actions.update(dt, now);
  const propPose = props.update(dt, now);
  const minePose = mines.update(dt, now);
  const ruinPose = ruins.update(dt, now);
  runeFx.update(dt);
  if (runeFx.cine.w > 0 && inp.mag > 0.35) runeFx.release(); // walking off: the camera comes back to you
  if (runeDemoLeft > 0) { if (runeFx.active) runeDemoT = 2.5; else if ((runeDemoT -= dt) <= 0) runeDemo(); }
  if (camp.observing && !watcher.active) camp.steer(inp.x, inp.y, dt); // the stick (or W A S D) swings the telescope's glass
  const campPose = camp.update(dt, now);
  const homePose = homes.update(dt, now); // raising the house (an axe at work), resting at home
  beacons.update(dt, camera);
  museum.update(dt);
  const lookPose = lookouts.update(dt, now);
  if (ENDING.id && started && !tour.active && folkAfoot() && (ENDING.t += dt) > 1.5) { folk.tryEnd(ENDING.id); ENDING.id = 0; }
  folk.update(dt, inp); gifts.update(dt);
  const benchPose = seasons.party ? seasons.party.seatPose(dt, P, { hip: hero.hipHeight, unit: hero.poseUnit }) : null; // sitting on a plaza's bench (the hips on its seat, for this body)
  onBench = !!benchPose;
  if ((lookouts.scoping || lookouts.lying) && inp.mag > 0.35) { lookouts.stop(); refreshContext(); } // walking off: up and away
  if (seasons.party && seasons.party.seated && inp.mag > 0.35) { seasons.party.stand(); refreshContext(); } // walking off: up from the bench
  firstDays(dt);
  if (homes.holding && !homes.busy && inp.mag > 0.35) { homes.cabin.standUp(); refreshContext(); } // (off the chair, the bed, away from the stove)
  decorTick(dt);
  { // sat down or lying down at home, or on a plaza's bench, the bag comes off (it would stand through a chair's or the bench's back, or the bed), and on again after
    const off = /^(sit|floorSit|lie)$/.test(homes.cabin.acting) || !!benchPose || folk.sitting;
    if (off !== bagOff) { bagOff = off; hero.hideParts(BAG_PARTS, off); }
  }
  work.update(dt, P); // the build gauge: fills, and throws the work down if the walker wanders off
  if (!tour.active) hubTick();
  plazaMusicTick(); // the plazas' music, softer the further off
  // walked up to a ruin: it is ticked on the map as visited, so you know not to go again
  if ((ruinVisitT -= dt) <= 0) {
    ruinVisitT = 0.6;
    const r = sitesWithin('ruin', P.x, P.z, 7)[0]; // (in among its columns: from further off, woods could still hide it)
    if (r && progress.visit('ruin', r.key)) { inventory.flash(tt('Ruin ticked on your map')); map.request(); }
    // and what to do there, once each time you play, till you have opened a few (unless the line under the small map is saying it)
    const shut = progress.ruinsFound() < ALTARS_KNOWN && folkAfoot() && ruins.altar(P.x, P.z, 7);
    if (shut && !altarTold.has(shut.key) && !progress.state.ruins.has(shut.key) && !(goals.goal && goals.goal.here)) { altarTold.add(shut.key); ruins.look(shut); }
  }
  if (inp.mag > 0.15 && emotes.current) emotes.stop(); // walking off ends an emote
  const emotePose = emotes.update(dt);
  if (fishing.active && inp.mag > 0.35 && fishing.state !== 'show') fishing.cancel(); // walking off reels the line in
  if (actions.sitting && inp.mag > 0.35 && !coffee.active && !drinking.on && !feedback.active) { stopRoast(); actions.endCamp(); setMenu(false); refreshContext(); } // walking off: up from the fire
  const benchSeated = !!(seasons.party && seasons.party.seated);
  const frozen = taken || folk.frozen || benchSeated || echoes.reading || treasures.busy || tour.blocking || nextCard.open || feedback.active || bottles.busy || bottles.writing || hunting.scoped || hunting.down || lookouts.holding || homes.holding || actions.busy || props.busy || mines.busy || ruins.busy || camp.busy || camp.building || camp.observing || homes.busy || iglooGame.active || hero.edging || fishing.active || raft.aboard || raft.busy || vehicles.riding || dolphins.riding || dive.fainting;
  let mag = frozen ? 0 : inp.mag;
  // the stick's frame: the camera's when you press it, then held for as long as you keep it down
  driverView.check();
  const camP = camNow();
  if (input.touching.look) lookedAt = performance.now() / 1000; // the view is in your thumb's hands
  // The keyboard, with the camera coming round behind you (and always in the driver's seat): keys are on or off where a
  // thumb glides, so they steer as you would drive — W goes on the way you face, A/D turn you for as long as they are
  // held, and letting go leaves you going straight on (not swinging back to wherever forward was when the keys went
  // down, nor to where the camera has got to). A/D alone turn you on the spot (a ride creeps round). S still turns
  // you back toward the camera, as the stick pulled down does. Turning the view with the mouse while "turning the
  // camera turns your walk" is on walks you where it looks, as before. The stick (a phone) keeps its own feel.
  const lookingNow = input.touching.look || performance.now() / 1000 - lookedAt < 0.35;
  const tank = inp.key && inp.mag > 0 && inp.kf >= 0 && camP.follow && !(camP.steer && lookingNow);
  if (inp.mag > 0.12 && !camP.steer && !tank && !glider.suit) { if (moveRef === null) moveRef = cam.yaw; } else moveRef = null;
  const refYaw = moveRef === null ? cam.yaw : moveRef;
  const fwdX = -Math.sin(refYaw), fwdZ = -Math.cos(refYaw), rgtX = Math.cos(refYaw), rgtZ = -Math.sin(refYaw);
  let mx = fwdX * -inp.y + rgtX * inp.x, mz = fwdZ * -inp.y + rgtZ * inp.x;
  const riding = raft.aboard || vehicles.riding || glider.active || dolphins.riding;
  let wishMag = Math.min(1, inp.mag);
  if (tank) {
    // a little off the way you face, every frame: a steady turn (a walk ~2 rad/s; a ride or a wing at its own best rate)
    const a = P.face - inp.kt * (glider.suit ? 0.5 : glider.active ? 0.9 : riding ? 0.6 : 0.17); // (a heading grows to the left: D turns it down)
    mx = Math.sin(a); mz = Math.cos(a);
    if (inp.kf === 0) { // A or D alone
      if (riding) wishMag = 0.45;
      else { if (!frozen) P.face = Math.atan2(Math.sin(P.face - inp.kt * 2.2 * dt), Math.cos(P.face - inp.kt * 2.2 * dt)); mag = 0; }
    }
  }
  const ml = Math.hypot(mx, mz);
  let wx = 0, wz = 0;
  if (!frozen && ml > 0.01 && mag > 0.08) {
    mx /= ml; mz /= ml;
    wx = mx * mag; wz = mz * mag;
    let d = Math.atan2(mx, mz) - P.face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    P.face += d * Math.min(1, dt * 12);
  }
  if (actions.busy) { P.vx *= 0.8; P.vz *= 0.8; }
  P.surf = ocean.heightAt(P.x, P.z); // a swimmer rides the waves (physics.js)
  heaveStep(dt, hunting.scoped || lookouts.scoping || camp.observing || !!homes.placing || tour.active || homes.inIgloo || homes.cabin.placed);
  dive.update(dt, inp, cam.pitch, frozen); // under the sea: up and down, and the breath (dive.js)
  const wasSwim = P.swim;
  const perks = progress.perks;
  // a swamp underfoot: slow going through the mud and the reeds, slower still wading its pools (a boat goes as ever)
  { const ss = sample(P.x, P.z), sw = biome(ss) === 'swamp' && !rewards.on('bogboots') ? (ss.h < -0.15 ? SWAMP_WADE : SWAMP_MUD) : 1;
    mire += (sw - mire) * Math.min(1, dt * 3); }
  P.pace = paceFor(progress.state.lvl) * (1 + progress.buff('speed').k) * (1 + progress.buff('ginger').k) * rewards.pace(crafting.bonus('boots'), underFoot(dt)) * mask.power.pace * mire * falls.pace; // (a gingerbread man: twice as quick) (dazed after a hard landing: slow, coming back)
  // snow underfoot: slippery on a slope until you've earned crampons (several snowfields found)
  P.grip = biome(sample(P.x, P.z)) === 'snow' && winterAt(P.x, P.z) < 0.5 ? (progress.crampons || rewards.on('snowgrips') ? 'spikes' : 'slick') : rewards.on('goatshoes') ? 'spikes' : null; // a snowy meadow isn't an icy peak
  P.runPace = runPaceFor(store.mode === 'account' ? store.uid : null, perks.run, P.swim) * DEBUG_RUN; P.swimPace = perks.swim * rewards.value('swim', 1); // the admin runs twice as fast
  P.jumpH = jumpFor(progress.state.lvl) + (rewards.jump() + mask.power.jump) / JUMP_M; P.jumpReach = jumpReach(P.jumpH, progress.state.lvl >= FLASH_LVL); // Lv.10: higher (2.5 m), then higher each level; and the flash jump
  { const k = curl.closed; if (k > 0 || curlFelt) { P.pace *= 1 + (FLEET - 1) * k; P.jumpH *= 1 + (LEAP - 1) * k; P.light = 1 + (LIGHT_G - 1) * k; P.leap = 1 + (LEAP - 1) * k; curlFelt = k > 0; } } // (in the hills curled up one runs and leaps as in the rolled autumn: roll/side.js)
  /* aboard a raft the stick rows instead of walking (see raft.js) */
  let wish = null;
  if ((raft.aboard || vehicles.riding || glider.active || dolphins.riding) && !actions.busy && !hero.edging) {
    const rl = Math.hypot(mx, mz);
    wish = rl > 0.01 ? { x: mx / rl, z: mz / rl, mag: wishMag } : { x: 0, z: 0, mag: 0 };
    wish = driverView.hold(wish); // changing seat: the ride goes on as the stick last asked
  }
  const flying = glider.active;
  const glidePose = flying ? glider.update(dt, now, wish, inp.run) : null;
  raft.handsBusy = fishing.active; // a rod in your hands: no rowing, the paddle laid down
  bumps.update(dt); // rides knocking into each other, bumper-car style
  const raftPose = raft.update(dt, now, flying || fishing.active ? null : wish);
  dolphins.update(dt, now, P.swim && biome(sample(P.x, P.z)) === 'sea');
  const vehPose = vehicles.update(dt, now, raft.aboard || flying ? null : wish);
  // the grapple: aimed where you push the stick, else where the camera looks; only on foot and free
  const onFoot = !(taken || folk.sitting || raft.aboard || vehicles.riding || dolphins.riding || flying || lookouts.holding || homes.holding);
  grappleAim = Math.hypot(wx, wz) > 0.2 ? [wx, wz] : [-Math.sin(cam.yaw), -Math.cos(cam.yaw)];
  grapple.pre(dt, grappleAim[0], grappleAim[1], wx, wz, grappleOk(onFoot));
  // the rope bridges swing by the shared clock (harder in bad weather), and carry you with them (bridges.js)
  bridges.update(dt, serverNow() / 1000, P.x, P.z, 1 + 0.5 * ((weather.last && weather.last.rain) || 0) + 0.7 * ((weather.last && weather.last.storm) || 0));
  if (onFoot) bridges.carry(P);
  leaRide.before(dt, onFoot && !actions.sitting && !actions.busy, glider.active);
  const ph = !onFoot ? { impact: 0, splash: 0 } : physics.step(P, dt, wx, wz, inp.run && !actions.busy);
  homes.cabin.keep(); // (in a house's room: its walls hold you, whatever pushed you)
  grapple.post();
  bridges.feel(P, dt, onFoot && !indoorsNow(), ph.impact);
  // on the wing (Lv.20) the same button lets go of it
  const dropMode = glider.active && (glider.suit || progress.state.lvl >= DROP_LVL) && !tour.active;
  { const hide = !(dropMode || (grapple.unlocked && grappleOk(onFoot))); if (hookBtn.hidden !== hide) hookBtn.hidden = hide;
    // the strip's handle keeps its place over the button as long as a grapple is worn, even while the button is away (a swim, a ride)
    const lift = dropMode || (grapple.unlocked && !homes.cabin.placed);
    if (document.body.classList.contains('hook-on') !== lift) document.body.classList.toggle('hook-on', lift); }
  if (hookBtn.classList.contains('drop') !== dropMode) { hookBtn.classList.toggle('drop', dropMode); hookBtn.setAttribute('aria-label', tt(dropMode ? 'Let go of the wing' : 'Grapple')); }
  hookBtn.classList.toggle('ready', !dropMode && grapple.ready); hookBtn.classList.toggle('on', !dropMode && grapple.busy);
  falls.update(dt, onFoot && !glider.active && !grapple.busy, tour.active || curl.closed > 0.3); // (legs that jump so high land from anywhere)
  if (!taken) grMoves(onFoot && !glider.active);
  if (flying && !glider.active) refreshContext(); // just landed
  if (wasSwim && !P.swim && P.grounded && P.y - SWIM_Y > 0.35) { // reached a bank: haul out
    hero.edge(P.y - SWIM_Y); P.vx *= 0.2; P.vz *= 0.2;
  }
  if (ph.impact > 5) buzz(ph.impact > 11 ? 'medium' : 'light'); // feet back on the ground
  if (ph.impact > 11) {
    P.land = Math.min(1, (ph.impact - 9) / 10);
    fx.smoke(P.x, P.y + 0.1, P.z, 3);
  }
  if (ph.splash > 4) { fx.splash(P.x, SWIM_Y + 1.1, P.z, Math.min(14, 4 + ph.splash)); sfx.play('bigSplash', { jitter: 0.08 }); } // in from a height: a dive, a fall
  P.land = Math.max(0, P.land - dt * 3);

  // animate from actual ground speed so inertia and slopes show in the stride
  const hs = Math.hypot(P.vx, P.vz);
  wading.update(dt, now, P, hs, onFoot && !glider.active && !vehicles.riding && !raft.aboard && !actions.sitting, worldTime(), env.light, ph.impact || 0);
  const eatP = eatStep(dt, inp.mag > 0.35 || !onFoot || P.swim); // a gingerbread man in hand (walking off finishes it at once)
  const posed = taken ? side.passage.pose : feedback.pose || bottles.pose || glidePose || benchPose || folk.pose || eatP || lookPose || campPose || homePose || raftPose || vehPose || dolphins.pose || actPose || propPose || minePose || ruinPose || fishing.pose || emotePose;
  if (P.grounded && !P.swim && Math.abs(P.x - upAt[0]) + Math.abs(P.z - upAt[1]) > 0.1) { upAt[0] = P.x; upAt[1] = P.z; groundUp((x, z, y) => homes.cabin.roomY ?? physics.footing.floor(x, z, y), P.x, P.y, P.z, hero.shadeUp, 0.5); } // (for your shadow, on a slope)
  hero.animate(dt, P, hs, tour.pose(posed));
  mask.update(dt, now, !!posed || !!taken);
  glider.after(dt, now, camera.position); // (a wingsuit's webs, between the limbs as they now are)
  grapple.render(); // the wire from the fist as the body now stands (after the pose, not a frame behind it)
  raft.postUpdate(now, dt);
  roastStep();
  drinkStep(dt);
  if (coffee.active && coffee.state.step !== 'done' && (!actions.sitting || !fires.isLit(actions.fire))) coffee.close(); // stood up, or the fire went out (a cup already made can still be drunk)
  fishing.update(dt);
  bottles.update(dt, now);
  diary.update(dt);
  feedback.update(dt);
  document.body.classList.toggle('throwing', feedback.active);

  // the camera comes round behind you while you travel (walking, riding, rowing, flying), unless you just
  // looked round yourself, or you are walking back toward it (to see your face), or something else holds the view
  // (in the driver's seat: the eyes come back to the road ahead, a little quicker, from wherever you looked)
  const seat = driverView.on, idle = performance.now() / 1000 - lookedAt > FOLLOW.wait;
  let goingNow = false;
  if ((camP.follow || dolphins.riding) && started && !camp.observing && !lookouts.holding && !fishing.active && !tour.blocking && idle) {
    const going = glider.active || dolphins.riding || ((raft.aboard || vehicles.riding) ? inp.mag > 0.1 || (seat && Math.abs(P.vx) + Math.abs(P.vz) > 1.5) : (inp.mag > 0.12 && Math.hypot(P.vx, P.vz) > 0.6));
    goingNow = going;
    if (going) {
      const d = Math.atan2(Math.sin(P.face + Math.PI - cam.yaw), Math.cos(P.face + Math.PI - cam.yaw));
      if (Math.abs(d) < FOLLOW.backAway || seat || dolphins.riding) {
        const pace = glider.active || raft.aboard || vehicles.riding || dolphins.riding ? 1 : Math.min(1, Math.hypot(P.vx, P.vz) / 3);
        const ease = Math.min(1, Math.abs(d) / 0.6); // gentle near behind, no overshoot
        cam.yaw += Math.sign(d) * Math.min(Math.abs(d), FOLLOW.rate * (seat ? 1.4 : glider.suit ? 2.4 : 1) * pace * ease * dt);
      }
    }
  }
  // third-person camera, kept above terrain
  // trees between hero and camera dissolve (see forestry.occlude)
  leaRide.after(glider.active); // (on the wing the waves go by beneath, and one flies as if there were none)
  const headY = P.y + 1.3 - mask.eye - dolphins.lift * 0.6 - bridges.bob * 0.6; // (on a dolphin's leap the eye goes up only a part of the way: you are seen to fly)
  // choosing a plot for a home: the camera stands back and looks down a little, so the whole plot is in view
  placeView += ((homes.placing ? 1 : 0) - placeView) * Math.min(1, dt * 2.5);
  if (placeView < 0.002) placeView = 0;
  // through an igloo's door: a dip to dark, and on the far side of it you're in a room of its own, the camera in
  // close by you (and out again the same way)
  if (homes.inIgloo !== iglooWant) { iglooWant = homes.inIgloo; iglooFade = 0; }
  if (iglooFade >= 0) {
    const was = iglooFade; iglooFade += dt;
    const CUT = 0.2, OUT = 0.45;
    if (was < CUT && iglooFade >= CUT) { iglooView = iglooWant ? 1 : 0; iglooSnap = true; roomWide = homes.inCabin; }
    roomVeil.style.opacity = String(iglooFade < CUT ? iglooFade / CUT : Math.max(0, 1 - (iglooFade - CUT) / OUT));
    if (iglooFade >= CUT + OUT) { iglooFade = -1; roomVeil.style.opacity = '0'; }
  }
  let pitchNow = cam.pitch + (Math.max(cam.pitch, 0.66) - cam.pitch) * placeView;
  let distNow = cam.dist + (Math.max(cam.dist, homes.placing === 'igloo' ? 11 : 17) - cam.dist) * placeView;
  { const e = Math.min(1, dt * 2.6); wingK += ((glider.suit ? 1 : 0) - wingK) * e; wingRush += (glider.rush - wingRush) * e; if (wingK < 0.004 && !glider.suit) wingK = wingRush = 0; // on the wingsuit the eye stands back, and sees wider the faster it goes
    if (wingK > 0) distNow += (Math.max(cam.dist, 5.6) + 2.6 * wingRush - distNow) * wingK; const z = 1 / (1 + 0.3 * wingRush); if (Math.abs(camera.zoom - z) > 5e-4) { camera.zoom = z; camera.updateProjectionMatrix(); } }
  leaStill.update(dt, P.x, P.z, leaView.near, P.grounded && !(inp.mag > 0.06) && Math.abs(P.vx) + Math.abs(P.vz) < 0.15 && !P.swim && !map.open && !homes.placing && !homes.inIgloo && !tour.active && !folk.talking && !side.busy && !side.held && !hunting.scoped && !hunting.down && !driverView.on && !vehicles.riding && !raft.aboard && !grapple.busy && !actions.busy && !camp.busy && !camp.observing && !curl.held);
  if (leaStill.k > 0) { const e = leaStill.k, w = leaStill.eye || TOP_EYE; pitchNow += (w.pitch - pitchNow) * e; distNow += (Math.max(cam.dist, w.dist) - distNow) * e; } // (still in the great meadows: leaStill.js)
  if (homes.roomSnap) { iglooSnap = true; const y = homes.cabin.snapYaw; if (y !== null) cam.yaw = y; } // (stood in the house's room behind the dark, or back out of it)
  pitchNow += (Math.min(Math.max(pitchNow, -0.05), roomWide ? 0.7 : 0.38) - pitchNow) * iglooView; // (the house's room is bigger: a little further back, a little higher)
  distNow += (Math.min(Math.max(distNow, roomWide ? 2.2 : 1.5), roomWide ? 5.0 : 2.3) - distNow) * iglooView;
  // below the horizon the camera stays low behind the hiker and tilts up toward the sky instead of digging into the ground
  const up = Math.max(0, -pitchNow) / -PITCH_MIN; // 0..1 how far we're looking up
  const orbit = pitchNow > 0 ? pitchNow : pitchNow * 0.25;
  const ox = Math.sin(cam.yaw) * Math.cos(orbit), oy = Math.sin(orbit), oz = Math.cos(cam.yaw) * Math.cos(orbit);
  if (decor.on && decor.view(camera.position, decorAt)) { // furnishing: the room from above, where decorUI's fingers put the view
    camera.lookAt(decorAt); camera.updateMatrixWorld();
  } else if (driverView.aim(dt, goingNow)) { // the driver's seat: the eye is where the head was, nothing between to fade
    const e = driverView.eye;
    forestry.occlude(dt, e.x, e.y, e.z, e.x, e.y, e.z);
  } else {
    const camWant = Math.min(distNow, mines.cameraMax(), lookouts.cameraMax(), homes.cameraMax(P.x, P.z, ox, oz), museum.cameraMax(P.x, P.z, ox, oz)) * (1 - 0.45 * up);
    cam.cur += (camWant - cam.cur) * (iglooSnap ? 1 : Math.min(1, dt * 10)); iglooSnap = false; // (behind the dark: there at once)
    if (homes.inIgloo && !homes.inCabin && camWant < cam.cur) cam.cur = camWant; // (in an igloo's snow walls: never a frame inside them)
    heaveTrail(dt); const sx = leaStill.dx * leaStill.k + heaveSee.fx, sz = leaStill.dz * leaStill.k + heaveSee.fz, cx = P.x + sx + ox * cam.cur, cz = P.z + sz + oz * cam.cur;
    let cy = Math.max(Math.min(headY + oy * cam.cur, homes.roomCeil(cx, cz), museum.roomCeil(cx, cz)), (P.dive ? sample(cx, cz).h + 0.5 : Math.max(sample(cx, cz).h, 0) + 0.6));
    if (P.dive && headY < -0.9) cy = Math.min(cy, ocean.heightAt(cx, cz) - 0.3); // under the sea: the eye stays under with the diver
    if (leaView.near > 0.01 && !homes.inIgloo && !P.dive) { // the great meadows are steep, and their grass stands high: the eye keeps clear of it, and of the hill between it and you
      const close = Math.min(1, 0.3 + 0.7 * Math.max(0, cam.cur - DIST_MIN) / 7), sunk = HEAVE.amp > 0 && !glider.active ? Math.max(sample(P.x, P.z).h, SWIM_Y) - P.y : 0, hy = headY + sunk, cy0 = cy + sunk; /* (in the air over the waves P.y goes up and down by them: heaveEye) */ let up = cy0; const tall = (0.4 + 0.85 * Math.min(1, sample(P.x, P.z).wind || 0)) * close; /* (drawn in close it stays down by one) */ for (const [t, over] of LEA_SIGHT) { const g = Math.max(0, sample(P.x + sx + ox * cam.cur * t, P.z + sz + oz * cam.cur * t).h) + over * tall; up = Math.max(up, hy + (g - hy) / t); }
      leaLift += (Math.min(up - cy0, 26) - leaLift) * Math.min(1, dt * 7); cy += leaLift * leaView.near;
    } else leaLift = 0;
    cy = bridges.eye(cx, cz, cy); // (on a rope bridge: over its planks)
    camera.position.set(cx, cy, cz);
    drinkV.set(P.x + sx, headY + Math.tan(up * 1.15) * cam.cur + (leaStill.k > 0 && leaStill.eye ? leaStill.eye.lift * leaStill.k : 0), P.z + sz);
    drinkCam(camera.position, drinkV); // drinking a cup by the fire: in close
    { const ex = camera.position.x - P.x, ey = camera.position.y - headY, ez = camera.position.z - P.z, ek = (Math.hypot(ex, ey, ez) + 1) / (Math.hypot(ex, ey, ez) || 1);
      forestry.occlude(dt, P.x, headY, P.z, P.x + ex * ek, headY + ey * ek, P.z + ez * ek); }
    camera.lookAt(drinkV);
    camera.updateMatrixWorld();
    if (runeFx.cine.w > 0) { // the altar's great light: stand back and look up at it
      const w = runeFx.cine.w * runeFx.cine.w * (3 - 2 * runeFx.cine.w);
      camera.position.lerp(runeFx.cine.pos, w);
      drinkV.lerp(runeFx.cine.look, w);
      camera.lookAt(drinkV);
      camera.updateMatrixWorld();
    }
    const close = folk.shot(dt, camera.position, drinkV); // one of the people of the land speaking: in close on them
    if (close) { camera.lookAt(drinkV); camera.updateMatrixWorld(); }
    if (tour.shot(dt, camera.position, drinkV)) { camera.lookAt(drinkV); camera.updateMatrixWorld(); } // (the first-visit walk: the view, the whale)
    { const out = close && camera.position.distanceToSquared(focusV.set(P.x, P.y + 1.45, P.z)) < 0.75; if (out !== folkHid) { folkHid = out; hero.root.visible = !out; } } // (never through the walker's own head)
  }
  if (taken) side.passage.aim((x, z) => Math.max(0, sample(x, z).h), dt); // (drawn up into a lens: seen from before you)
  if (camp.observing) camp.aim(camera, now, watcher.active); // at the eyepiece (the sky is put away while the glass is on someone)
  watchTick();
  if (watcher.active && !(watchFrom === 'tree' ? lookouts.scoping : camp.observing)) watcher.stop(); else watcher.aim(dt); // the glass on someone wandering about
  setHidden(scopeWatch, !lookouts.scoping || watcher.active);
  if (hunting.scoped) hunting.aim(camera); // the eye at the rifle's scope
  if (wasScoped && !hunting.scoped) { cam.yaw = hunting.camYaw; cam.pitch = 0.22; refreshContext(); } // the scope comes down: look the way the rifle pointed
  wasScoped = hunting.scoped;
  feedback.aim(camera); // the paper plane: in over your shoulder, and up after it
  if (lookouts.scoping && !watcher.active) lookouts.aim(camera, now); // the eye at the spyglass, out over the treetops // the eye at the telescope, slowly crossing the sky

  // (before anything asks what is in view. Nothing lays it flat but its hour and going out over the edge: only a room of its own, where nothing of the land is seen, is drawn as it is)
  heaveEye(dt);
  curl.update(dt, P, cam.yaw, farland, !homes.inIgloo && !homes.cabin.placed && !mines.inside() && !museum.inside, () => sample(P.x, P.z).h, !tour.active);
  const PS = curl.seen(P); // (where one is as it is drawn, however often one has been round: curl/loop.js. The ground, the grass, the trees and the light go by it, all else by one's true place)
  world.update(PS.x, PS.z);
  // in the driver's seat the eye looks out level to the horizon: new ground comes in more slowly, and the land
  // wholly past the fog (only fog there anyway) isn't drawn — the frame time goes to what is near
  { const q = world.queue.length, t = performance.now(); world.pump(driverView.on ? 1 : 2); if (curl.held) while (world.queue.length && performance.now() - t < 12) world.pump(2); if (perfHud && world.queue.length < q) perfHud.note('chunk×' + (q - world.queue.length), performance.now() - t); }
  world.cull(camera, PS.x, PS.z, env.shadowBox, driverView.on && scene.fog ? scene.fog.far + 8 : Infinity);
  windTime.value = now / 1000 + leaView.gust;
  updateLamp(dt);
  rimLight.value = 0.06 + 0.3 * env.light.day;
  grass.part(driverView.on ? 1.5 : 0); // from the driver's seat the grass under and round the buggy lies flat
  if (leaStill.k > 0.02) grass.update(PS.x + (camera.position.x - PS.x) * leaStill.k * 0.8, PS.z + (camera.position.z - PS.z) * leaStill.k * 0.8); else grass.update(PS.x, PS.z); // (it stands thick where the eye is)
  animals.warm(renderer, camera, post.target);
  world.warm(renderer, camera, post.target);
  modelWarmer.tick(dt); sceneWarmer.tick(dt);
  camera.getWorldDirection(lookV);
  { const l = Math.hypot(lookV.x, lookV.z) || 1; animalView.x = lookV.x / l; animalView.z = lookV.z / l; }
  { const wctx = {
    running: inp.run && inp.mag > 0.5, riding: vehicles.riding || raft.aboard || glider.active || dolphins.riding, swimming: P.swim, down: hunting.down || tour.active,
    onBite: hunting.bite, onNotice: hunting.notice, kin: mask.kind, lure: rewards.on('treats') && !hunting.scoped && !(inp.run && inp.mag > 0.5) && !vehicles.riding, view: animalView, fogFar: scene.fog ? scene.fog.far : 0, lamp: lamp.k > 0.2, camera,
  };
    if (SEE && animals.ready && !tour.active) { animals.parade(SEE.split(','), P.x, P.z, Math.atan2(animalView.x, animalView.z), DEBUG.get('do') || 'calm'); SEE = null; }
    animals.update(dt, now, P.x, P.z, wctx); swampLife.update(dt, now, P.x, P.z, wctx); }
  hunting.update(dt);
  radio.update();
  trade.update(dt);
  { const riding = vehicles.riding || raft.aboard; if (riding !== wasRiding) { wasRiding = riding; if (riding) radio.rideOn(); else radio.rideOff(); } }
  const indoors = homes.cabin.placed, standY = indoors ? homes.cabin.groundY : P.y; // (the house's room is a room of its own up above: the weather and the world go by the house itself)
  if (seasons) seasons.update(dt, P.x, standY, P.z, camera, env.shadowBox); // (camera: the season trees well behind the view are left out; the sun's box: only trees that can shadow it go into the shadow map)
  updateBio(dt, P.x, P.z);
  blossomView.update(dt, P.x, P.z, now * 0.001); // (the blossom hills keep a fair sky)
  leaView.update(dt, P.x, P.z, now * 0.001, camera, wait.on, worldDay()); // (the great meadows have a weather of their own, by the shared clock: leaWeather.js)
  wonders.update(dt, now, P.x, P.z, worldTime(), weather.last, env.light); // (its weather first: the salt flat keeps its own)
  flora.treesTo = curl.treesTo; flora.update(dt, PS.x, PS.z, now * 0.001);
  oases.update(dt, P.x, P.z);
  arches.update(dt, P.x, P.z);
  swampWater.update(dt, P.x, P.z, now * 0.001);
  { const far = 3600; if (Math.abs(camera.far - far) > 4) { camera.far = far; camera.updateProjectionMatrix(); } } // (a great view: seen far off)
  if (!wonders.vista && cam.dist > DIST_MAX) cam.dist = Math.max(DIST_MAX, cam.dist - dt * 12); // (leaving it: back in)
  windOverSand(dt, indoors || underwater.under || !!mines.inside());
  const sky = weather.last = weather.update(dt, camera, bio, env.light, standY * (1 - leaView.near), indoors); // (no snow on the great meadows' hills, however high)
  env.follow(worldTime()); // one shared clock for every player
  dusty(sky); sky.aurora = tonightK;
  const lensLit = side.answer();
  if (lensLit.k > 0.01) sky.flash = Math.max(sky.flash || 0, lensLit.k * 0.3); // (its flash falls on the land as lightning does)
  env.update(dt, now, PS.x, PS.z, P.y, camera, bio, sky); farwood.air(scene.fog);
  volcanoes.update(dt, now, camera, P.x, P.y, P.z, bio, renderer.domElement.height, indoors);
  lenses.update(dt, now, camera, P.x, P.y, P.z);
  for (const L of LENSES) lenses.flash(L, L === lensLit.L ? lensLit.k : 0);
  post.setGlare(lenses.glare * 0.8);
  lightning.update(sky, now / 1000, indoorsNow());
  { const n = nightOf(worldDay()); // the great falls running upward at first light (wonders.js): said once a day, when you are by them
    if (wonders.upward > 0.5 && wonders.vista > 0.3 && upTold !== n) { upTold = n; progress.toast('Great falls', tt('The falls are running upward'), tt('At first light the water remembers the lake that fell into the sky')); } }
  if (indoorsNow()) { if (echo.x !== Infinity) { echo.x = Infinity; sfx.setEcho([]); } } // (a room has none of the land's echoes)
  else if ((echo.t -= dt) <= 0 && Math.hypot(P.x - echo.x, P.z - echo.z) > 10) { // the cliffs round you give your sounds back (echo.js)
    echo.t = 0.7; echo.x = P.x; echo.z = P.z;
    sfx.setEcho(echoesAt(P.x, P.z, P.y, (x, z) => sample(x, z).h));
  }
  { // hot ground (post.js: the mirage): the desert and the salt flats, through the middle of a clear day
    const t = worldTime(), mid = Math.max(0, 1 - Math.abs(t - 0.53) / 0.17), clear = 1 - Math.min(1, Math.max(0, (env.skyUniforms.uCover.value - 0.35) / 0.4));
    post.setHeat(Math.max(bio.fire * 0.55, Math.min(1, bio.desert * 1.2 + bio.salt) * mid * clear * (1 - (sky.rain || 0)) * env.light.day)); // (and over the lava at any hour)
    // dust devils (dustDevils.js): rain and cloud lay the dust; on foot their swirl shoves you about
    devils.update(dt, worldDay(), P.x, P.z, camera, indoorsNow() ? 0 : clear * (1 - Math.min(1, (sky.rain || 0) * 2)));
    const onGround = P.grounded && !P.swim && !raft.aboard && !vehicles.riding && !glider.active && !dolphins.riding && !indoorsNow();
    devilPush(onGround ? devils.list : [], P.x, P.z, devilWind);
    devilWind.x *= 0.35; devilWind.z *= 0.35; // (a person leans into it: only a part of the wind moves you)
    // and the great tornado, if one stands here: its wind draws you in, and nearer than that it has you
    twister.update(dt, worldDay(), env.light, { can: canBeTaken(), afoot: onGround, hidden: indoorsNow() || !!mines.inside() || museum.inside || underwater.under });
    devilWind.x += twister.wind.x; devilWind.z += twister.wind.z;
    P.wind = devilWind.x || devilWind.z ? devilWind : null;
    const near = devils.list[0];
    if (near && near.k > 0.5 && !indoorsNow()) {
      if (!near.glint && !devilTold && near.d < 450) { devilTold = true; progress.toast('Dust devil', tt('A whirl of sand walks across the hot ground'), tt('Open your wing over it and the hot air carries you up')); }
      if (near.glint && !lensDevilTold && near.d < 220) { lensDevilTold = true; progress.toast('Dust devil', tt("The lens's hot spot spun up a whirlwind"), tt('Glass grit from the bed glitters in it')); }
      if (near.d < near.R * 2.5 && (devilBuzz -= dt) <= 0) { devilBuzz = 0.9; buzz('light'); }
    } }
  { const day = worldDay(); meteors.update(day, worldTime());
    const n = nightOf(day); // a shower night: said once, when it is dark enough to see it
    if (n !== showerTold && isShowerNight(n) && env.light.night > 0.8 && !indoorsNow()) { showerTold = n; progress.toast('Night sky', tt('Falling stars tonight'), tt('They all stream out of one point, high in the east')); }
    // the glowing sea (glowSea.js): how much the stirred water shines here tonight, eased as you go
    const g = glowAt(P.x, P.z, n), want = Math.max(0, (env.light.night - 0.5) / 0.5) * g;
    ATMOS.glow.value += (want - ATMOS.glow.value) * Math.min(1, dt * 0.5);
    if (n !== glowTold && g > 0.6 && env.light.night > 0.85 && ocean.seaNear > 0.3 && !indoorsNow()) { glowTold = n; progress.toast('Night sky', tt('The sea is glowing'), tt('Tiny creatures light up wherever the water is stirred')); } }
  { // the night's dew on the grass, frozen to rime where it is cold (dew.js); gone as the lenses draw it up
    const t = worldTime(), want = indoorsNow() ? 0 : dewAmount(t, env.skyUniforms.uCover.value, sky.rain || 0), fr = frostOf(bio.cold, bio.snow);
    ATMOS.dew.value += (want - ATMOS.dew.value) * Math.min(1, dt * 0.4);
    ATMOS.frost.value += (fr - ATMOS.frost.value) * Math.min(1, dt * 0.3);
    const d = Math.floor(worldDay());
    if (d !== dewTold && t > 0.25 && t < 0.3 && ATMOS.dew.value > 0.6 && env.light.day > 0.3 && !indoorsNow() && !P.swim) {
      dewTold = d;
      if (ATMOS.frost.value > 0.5) progress.toast('Morning', tt('Frost on the grass'), tt('The night was clear and cold, and the dew froze where it lay'));
      else progress.toast('Morning', tt('Dew on every blade'), tt('Look at the shadow of your head: the beads throw the sun straight back'));
    } }
  if (lenses.glare > 0.6 && !lensBurnTold) { lensBurnTold = true; progress.toast('Sky lens', tt('The light gathers here'), tt('The lens brings the sun to a point: this is where the glass came from')); buzz('light'); }
  // the sea: the swell and its spray, then the look under it (after the sky has set its own fog), the floor's plants
  // and what lives there
  ocean.calm(raft.aboard || vehicles.riding || dolphins.riding ? P.x : null, P.z); // (a boat under you: the waves keep out of its deck)
  ocean.update(dt, now, camera, sky);
  ocean.tick(dt, env.light);
  underwater.update(dt, now, camera, env.light, hunting.scoped ? Math.max(4, hunting.range || 15) : Math.max(2, camera.position.distanceTo(focusV.set(PS.x, P.y + 1, PS.z)))); // (the soft focus: on the diver, or through the scope on what it rests on)
  // (plain fog down there, and in the little scenes with their own light: coffee, the igloo; else the air of the land)
  AIR.uAirHalo.value.w = underwater.under || coffee.active || iglooGame.active ? 0 : 1;
  landMap.update(PS.x, PS.z, !underwater.under && !indoors, wait.on); // (how the coast runs and how deep the sea is, for the far land and the water)
  farwood.update(dt, PS.x, PS.z, !underwater.under && !indoors && !side.on, wait.on); // (the woods out to the horizon, tree by tree: a trial in one place, farWoodAt.js)
  farland.setOn(!underwater.under && !indoors); farland.update(PS.x, PS.z, env.light, wait.on ? 14 : curl.held ? 10 : dolphins.speed > 15 || glider.suit ? 4 : bio.fire > 0.3 ? 2 : undefined, camera.position.y); // (up in the air: the nearest far land finer)
  // what the ring plays back: the whales, the walkers, a call and its echo (echoes.js)
  echoCtx.indoors = indoors || homes.inIgloo || !!mines.inside() || museum.inside; echoCtx.under = underwater.under;
  echoCtx.afoot = P.grounded && !P.swim && !raft.aboard && !vehicles.riding && !glider.active && !dolphins.riding && !tour.active;
  echoes.update(dt, now, echoCtx);
  treasures.update(dt); petStep(dt, sky.rain || 0);
  { const seaOn = ocean.seaNear > 0.02;
    const here = sample(P.x, P.z), seaZn = zoneAt(P.x, P.z), racing = dolphins.speed > 15;
    seaFlora.sharp = curl.trial || curl.closed > 0; seaFlora.update(P.x, P.z, seaOn && !(racing && here.h < -9) && camera.position.y < SEA_SHUT[1], env.light.night, underwater.under, camera); // (racing over the deep on a dolphin: its floor is not made out from up there)
    seaLife.update(dt, now, P.x, P.z, {
      py: P.y, swimming: P.swim && !P.dive, diving: !!P.dive, atSea: (P.swim || raft.aboard || dolphins.riding) && biome(here) === 'sea', camera, under: underwater.under, see: scene.fog ? scene.fog.far : 60, face: P.face, speed: hs, fast: racing,
      inSeaZone: seaZn && seaZn.kind === 'sea' && progress.state.lvl >= 6 ? seaZn : null, harpoon: hunting.has() && progress.state.lvl >= 6 && !noHunt(P.x, P.z),
      down: hunting.down || tour.active, onBite: hunting.bite, onNotice: hunting.notice, night: env.light.night, markK: hunting.seaGun ? 1 / HARPOON.zoom : 1,
      onSting: () => { progress.toast('Diving', tt('A jellyfish stung you'), tt('Keep clear of their trailing threads')); buzz('light'); if (seaZn && seaZn.kind === 'sea') hunting.bite(4, null); },
    }, seaOn);
    seaLife.warm((g) => compileFor(renderer, g, camera, scene, post.target).catch(() => {}));
    if (SEE_SEA && seaOn && P.swim && !tour.active) { // (testing aid)
      seaT += dt; if (seaT > 1 && !P.dive && dive.canDive()) dive.start(); camera.getWorldDirection(focusV);
      if (seaT > (P.dive ? 2.6 : 5) && seaLife.parade(SEE_SEA.split(','), P.x, P.y, P.z, Math.atan2(focusV.x, focusV.z))) SEE_SEA = null;
    } }
  ambience.update(dt, now, camera, P.x, standY, P.z, bio, env.light, sky, env.sun);
  fish.update(dt, P, camera);
  fires.setNight(env.light.night);
  const lampGlow = lamp.k > 0 ? Object.assign(lampLight, { x: P.x, y: P.y + 0.9, z: P.z, strength: 4.5 * lamp.k * env.light.night + 1.5 * lamp.k }) : null;
  const spot = vehicles.lampSpot; // headlamps at night: the grass ahead lights up too
  const carGlow = spot && !lampGlow ? Object.assign(carLight, { x: spot.x, y: spot.y + 0.4, z: spot.z, strength: 2.2 * env.light.night + 0.3 }) : null;
  const fireNear = fires.glow.strength > 0 && (!(lampGlow || carGlow) || Math.hypot(fires.glow.x - P.x, fires.glow.z - P.z) < 12);
  const glow = fireNear ? fires.glow : lampGlow || carGlow || (fires.glow.strength > 0 ? fires.glow : null);
  grass.setLight(env.light.amb, env.light.sun, glow && LOOP.lap ? { x: glow.x + LOOP.dx, y: glow.y, z: glow.z + LOOP.dz, strength: glow.strength } : glow); // the grass shows a fire's glow, or the lantern's
  updateDayNight(dt);
  fires.update(dt, now);
  fx.update(dt, camera.position);
  sounds(sky, dt);
  forestry.update(now);
  if ((ctxTimer -= dt) <= 0) { ctxTimer = 0.15; refreshContext(); }
  if (!dolphins.riding) progress.explore(P.x, P.z, glider.suit ? DOLPHIN_XP : 1);
  else { const c = Math.floor(P.x / CELL) + ',' + Math.floor(P.z / CELL); if (c !== dolphinCell) { dolphinCell = c; progress.revealAround(P.x, P.z, progress.perks.reveal, DOLPHIN_XP); } } // (so quick: the map opens as ever, the XP as slowly as from a motorboat, and no place is announced until you get off)
  if (map.open && mag > 0) map.request();
  lastFrameAt = performance.now();
  const seen = homes.cabin.netPos(); // (in the house's room: the others see you in the cabin itself)
  placeMyEmoji(dt);
  net.update(dt, netState = {
    bt: mask.id,
    x: seen ? seen.x : P.x, ...diveY(seen ? seen.y : P.y), z: seen ? seen.z : P.z, rm: seen ? seen.rm : null, seat: seen ? homes.cabin.seatOn : 0, face: P.face, speed: hs, swim: P.swim || dolphins.riding, grounded: P.grounded, sitting: actions.sitting, fishing: fishing.active && fishing.state !== 'trophy',
    md: dolphins.riding ? 'd' : vehicles.rideKind ? 'r:' + vehicles.rideKind : raft.aboard && raft.raft ? `b:${raft.raft.kind}:${raft.seat}${raft.raft.remote ? ':p:' + raft.raft.remote.id : ''}` : glider.active ? (glider.suit ? 'w' : 'g') : grapple.md || (P.swim && suited() ? 's' : ''), // (on the grapple: the throw, the hang and the line, drawn for the others too)
  });
  automaton.update(dt);
  bots.update(dt, P);
  folk.draw(); goals.draw(dt);
  tour.update(dt, hs, inp.run);
  socialTick(dt);
  autoRes(now);
  if (!coffee.active && !iglooGame.active) { draw(now); melt.after(renderer.domElement); diary.afterDraw(renderer.domElement); } // brewing, stacking an igloo: they draw their own scene; the world's last frame waits behind
}

const decorAt = new THREE.Vector3(), focusV = new THREE.Vector3();
/** a diver's height for the others: the 1.1.1 apps and before have the shallower old sea floor, so y never goes below
 *  that (they draw a diver on it, not inside the rock); the true depth goes as dy, which the newer apps read */
function diveY(y) {
  if (!P.dive) return { y };
  const s = sample(P.x, P.z), old = s.h + (s.deepen || 0) + 0.3;
  return y < old ? { y: old, dy: y } : { y };
}
let bagOff = false;
let wingK = 0, wingRush = 0; // (how far the camera is with the wingsuit: 0 … 1, and with its speed)
let dolphinCell = ''; const DOLPHIN_XP = 0.375;
let socialT = 0, hudT = 0, radarT = 0, placeView = 0, iglooView = 0, iglooWant = false, iglooFade = -1, iglooSnap = false, roomWide = false;
/** the dark you pass through at an igloo's door (over the world, under the controls) */
const roomVeil = document.createElement('div');
roomVeil.style.cssText = 'position:fixed;inset:0;background:#05070a;opacity:0;pointer-events:none;';
canvas.insertAdjacentElement('afterend', roomVeil);
const walksGreeted = new Set();
const WALK_BLURB = { sequoia: 'A park of tall copper trees, two rows to a side', reeds: 'A path winding through a sea of silver grass', maple: 'Maples crowd in on every side' };
const rmArrow = document.getElementById('rmArrow');
const radarCv = document.getElementById('radarCv');
const buffsEl = document.getElementById('buffs');
const compassEl = document.getElementById('compass');
function socialTick(dt) {
  if ((socialT -= dt) <= 0) { socialT = 3; wdb.nearby(P.x, P.z).then(loadNearby); }
  if ((radarT -= dt) <= 0) {
    radarT = 0.2;
    if (document.body.classList.contains('radar-min')) rmArrow.style.transform = `rotate(${Math.atan2(Math.cos(P.face), Math.sin(P.face)) + Math.PI / 2}rad)`; // same heading the radar draws
    else map.radar(radarCv);
  }
  if ((hudT -= dt) <= 0) {
    hudT = 0.5;
    const bh = buffChips(progress).map((t) => `<span>${t}</span>`).join('');
    if (bh !== buffsEl.dataset.was) { buffsEl.dataset.was = bh; buffsEl.innerHTML = bh; } // (unchanged: the page isn't laid out again for nothing)
    // stepping onto an autumn walk: its name, once a visit
    const wk = walkAt(P.x, P.z);
    if (wk && wk.d < wk.w.K.half * 0.8 && !walksGreeted.has(wk.w.id)) {
      walksGreeted.add(wk.w.id);
      progress.toast('Place', tt(wk.w.K.name), tt(WALK_BLURB[wk.w.kind]));
    }
    compassEl.hidden = true; // the compass is an item now: taken out of the bag (compassView.js)
    if (!compassEl.hidden) {
      const site = mines.nearestSite(P.x, P.z);
      if (!site) compassEl.textContent = tt('Compass · no mine nearby');
      else {
        const d = Math.hypot(site.x - P.x, site.z - P.z);
        const rel = Math.atan2(site.x - P.x, site.z - P.z) - cam.yaw;
        const dir = ['ahead', 'ahead right', 'right', 'behind right', 'behind', 'behind left', 'left', 'ahead left'][((Math.round((Math.atan2(Math.sin(rel), Math.cos(rel)) / (Math.PI / 4)) % 8) + 8) % 8)];
        compassEl.textContent = tt('Compass · mine {d} m {dir}', { d: Math.round(d), dir: tt(dir) });
      }
    }
  }
}

/* ---------- nothing is shown before it is ready (wait.js: a dark sheet with the game's mark, no words) ---------- */
let onShown = null; // (what was to come once the world is seen)
/** the clothes that were saved, on: tried again should making them fail. hero.apply can be slow, or be lost with a phone's workers
 *  (character.js giveUp); nobody is to set off in the plain first clothes for that */
async function wearSaved() {
  for (let k = 0; k < 5; k++) {
    const want = loadSpec(); if (!want || JSON.stringify(hero.spec) === JSON.stringify(want)) return true;
    try { await hero.apply(want); } catch { await sleep(400 * (k + 1)); }
  }
  return false;
}
/** the land round you is laid out to the horizon, the models it asked for are in, and you are dressed */
let landAt = 0; const MODELS_FOR = 6000; // ms: and for the models no longer than this once the rest stands (over a slow line they can be a long while)
const landReady = () => { if (world.queue.length || farland.state.waiting >= 4 || !hero.ready) { landAt = 0; return false; } landAt = landAt || performance.now(); return models.wanted === 0 || performance.now() - landAt > MODELS_FOR; };
/** how much of that there is by now, 0 … 1: what there is left of each, beside the most there was of it */
function landDrawn() {
  const most = [1, 1, 1], left = (i, k) => { most[i] = Math.max(most[i], k); return 1 - k / most[i]; };
  return () => 0.5 * left(0, world.queue.length) + 0.25 * left(1, Math.max(0, farland.state.waiting - 3)) + 0.125 * left(2, models.wanted) + 0.125 * (hero.ready ? 1 : 0);
}
/** and whichever world one is going into stands */
const placeReady = () => (rollSide.busy ? rollSide.on && !rollSide.flash.busy : whorlSide.busy ? whorlSide.on && !whorlSide.flash.busy : lensSide.busy ? lensSide.on && !lensSide.passage.on : landReady());
/** all that there is to see made ready behind the sheet (it is drawn there all the while, so its shaders are built too), and the frames even again */
async function standReady(test, most) { landAt = 0; await wait.until(test, most); drawAll = true; try { await wait.calm(8); } finally { drawAll = false; } } // (the last of it with every frame drawn, as it will be)
/** into the world: the sheet up, then all the work of it, and the sheet down once it can be looked at */
async function goIn(how, cont = false) {
  if (wait.has('world')) return;
  wait.raise('world');
  try {
    await wait.covered(); await wait.painted(); await Promise.race([wearSaved(), sleep(12000)]);
    how(); await wait.painted(); await standReady(placeReady, 25000);
  } catch (e) { showError('start: ' + ((e && e.stack) || e)); } finally { wait.drop('world'); await wait.gone(); const f = onShown; onShown = null; if (f) f(); }
  if (JSON.stringify(hero.spec) !== JSON.stringify(loadSpec())) wearSaved(); // (still not dressed: go on trying)
}
/** where one new here starts at a plaza: this side of its fire, its first friend past it, in sight */
function startAt(hub) {
  const f = friendAt(hub), a0 = Math.atan2(f.x - hub.x, f.z - hub.z) + Math.PI;
  for (let k = 0; k < 24; k++) {
    const a = a0 + (Math.random() - 0.5) * (0.7 + k * 0.12), d = 7 + Math.random() * 1.6, x = hub.x + Math.sin(a) * d, z = hub.z + Math.cos(a) * d;
    if (sample(x, z).h > 0.4 && Math.abs(sample(x + 1, z).h - sample(x - 1, z).h) < 0.7 && Math.abs(sample(x, z + 1).h - sample(x, z - 1).h) < 0.7) return { x, z, face: Math.atan2(f.x - x, f.z - z) };
  }
  return spotNear(hub);
}
function begin(cont) {
  let firstWords = null; // (once the world stands; on a slow phone, whose frames never come smoothly, soon all the same)
  const speak = () => { const say = firstWords; firstWords = null; if (say) say(); };
  onShown = () => setTimeout(speak, 1200);
  const pos = cont ? progress.load() : null;
  if (pos) { P.x = pos.x; P.z = pos.z; }
  else {
    // new here: a few steps from one of the meeting camps (where everyone new starts out), facing its fire
    // (somebody stands past the fire who could use a hand: folk/first.js); or beside the friend whose link it was
    const hubs = meetingCamps(), hub = hubs[Math.floor(Math.random() * hubs.length)], inv = invite.now;
    const sp = (inv && beside(inv.x, inv.z, (x, z) => sample(x, z).h)) || (hub && startAt(hub));
    if (sp) { P.x = sp.x; P.z = sp.z; P.face = sp.face; cam.yaw = sp.face + Math.PI; } else [P.x, P.z] = findNiceSpawn() || findSpawn();
    progress.reset(); progress.addItem('wood', 5); // a little wood to start with
    rewards.mark(FAVOUR_ERA);
  }
  // your public name: from the creator, else what you had, else a fresh 탐험가1234
  const typed = cleanName(document.getElementById('crName').value);
  if (document.getElementById('crName').value.trim() && isClean(typed)) progress.setName(typed);
  else if (!progress.state.name) progress.setName(defaultName());
  net.setMe({ id: DEBUG.get('as') || store.uid || 'g-' + Math.random().toString(36).slice(2, 12), name: myName(), look: loadSpec() || hero.spec }); // (the look you chose, should it still be on its way onto you)
  net.shut = progress.state.shut; net.start();
  friends.start(); aiConsent.load();
  if (DEBUG.has('aiask')) setTimeout(() => aiConsent.preview(), 1500); // (a look at the Gemini question)
  bots.start(P);
  if (!pos) setTimeout(botCamp, 400); // new here: someone's already got a fire going close by (once the trees are in)
  let welcome = null;
  if (!pos && tourResult() === 'done' && !progress.state.guideDone) {
    // the first-visit walk taught chopping, a campfire and fishing: a welcome bonus for it (paid once)
    progress.setGuideDone(); markTour('done-paid');
    welcome = () => { progress.gain(50); progress.toast('Welcome', tt('Your first walk counts'), '+50 XP'); };
  }
  // the very first thing said to somebody new, once: look out there (firstTips.js); then the welcome for their walk
  const aid = DEBUG.get('tip'), first = !pos && !startTold(), lookOut = () => progress.toast(START_KIND, tt(START_WORDS[0]), tt(START_WORDS[1]), 'start');
  if (aid) { // testing aid: ?tip=start, 2 … 5, all
    const list = ['free', 'igloo'].includes(aid) ? [] : aid === 'all' ? ['start', 2, 3, 4, 5] : [aid === 'start' ? aid : Math.max(2, Math.min(LAST_TIP_LVL, parseInt(aid, 10) || 2))];
    hushTill = Infinity;
    firstWords = () => { hushTill = performance.now() + list.length * 6800; list.forEach((q, i) => setTimeout(() => (q === 'start' ? lookOut() : progress.levelToast(q)), i * 6800)); };
  } else if (first || welcome) {
    hushTill = Infinity;
    firstWords = () => { hushTill = performance.now() + (first ? 5600 : 0) + (welcome ? 4600 : 0); if (first) { lookOut(); markStart(); } if (welcome) welcome(); };
  }
  // a quiet start: the first seconds are for looking around, so only a welcome (or a level) speaks; weather,
  // night and day and the like stay silent until then
  progress.setToastFilter((k) => k === START_KIND || k === 'Welcome' || k === 'Welcome back' || k === 'Level up' || k === 'New move' || k === 'Friend' || k === 'Travel' || RUIN_KINDS.has(k));
  beganAt = performance.now(); meetFriend(!pos);
  setTimeout(() => { if (!tour.active) progress.setToastFilter(null); }, 20000);
  setTimeout(() => progress.tellFlash(), 3500); // already past Lv.10 when the flash jump came to Lv.10: told once, now
  myCamps = [];
  vehicles.syncLevel();
  wdb.myCamps().then((list) => { if (list.length) myCamps = list; });
  wdb.nearby(P.x, P.z, true).then(loadNearby);
  // testing aid: ?at=x,z puts you there, a new character or one carried on
  if (DEBUG.has('at')) { const [x, z] = DEBUG.get('at').split(',').map(Number); if (isFinite(x) && isFinite(z)) { P.x = x; P.z = z; } }
  if (DEBUG.has('walk')) { // testing aid: ?walk=sequoia|reeds|maple starts you at the nearest such walk, looking down it
    const kind = DEBUG.get('walk'), list = [];
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const w = walkOf(i, j); if (w && (!WALK_KINDS[kind] || w.kind === kind)) list.push(w); }
    list.sort((a, b) => Math.hypot(a.mid.x - P.x, a.mid.z - P.z) - Math.hypot(b.mid.x - P.x, b.mid.z - P.z));
    const w = list[0];
    if (w) { P.x = w.pts[4]; P.z = w.pts[5]; P.face = Math.atan2(w.pts[8] - w.pts[4], w.pts[9] - w.pts[5]); cam.yaw = P.face + Math.PI; }
  }
  if (DEBUG.has('autumn') || DEBUG.has('winter')) { const a = seasons.place(P.x, P.z); P.x = a.x; P.z = a.z; P.face = a.face; cam.yaw = a.face + Math.PI; }
  if (DEBUG.has('find')) { const q = placeOf(DEBUG.get('find')); if (q) { const h = spotOf(DEBUG.get('find')); P.x = q[0] + Math.sin(h.face) * 9; P.z = q[2] + Math.cos(h.face) * 9; P.face = h.face + Math.PI; cam.yaw = h.face; } } // (testing aid: ?find=<treasure>, near where it hides)
  if (DEBUG.has('echo')) { const a = placeFor(DEBUG.get('echo'), P.x, P.z, serverNow() / 1000); if (a) { P.x = a.x; P.z = a.z; P.face = a.face; cam.yaw = a.face + Math.PI; } } // (testing aid: under a whale, in a valley that answers, by a ruin)
  if (DEBUG.has('house')) previewHouses(DEBUG.get('house').split(','), parseInt(DEBUG.get('tier'), 10) || 3, DEBUG.has('stage') ? parseInt(DEBUG.get('stage'), 10) || 0 : 5); // (a finished house of a kind in front of you, for you alone: see below)
  if (DEBUG.has('t')) pinTime(parseFloat(DEBUG.get('t')) || 0);
  if (DEBUG.has('lvl')) progress.state.lvl = Math.max(1, parseInt(DEBUG.get('lvl'), 10) || 1); // testing aid
  if (+aid >= 2) progress.state.lvl = Math.max(progress.state.lvl, Math.min(LAST_TIP_LVL, +aid)); // (?tip=N: at that level, so what it tells of can be tried)
  if (DEBUG.has('wood')) progress.addItem('wood', parseInt(DEBUG.get('wood'), 10) || 0);
  const tod = worldTime();
  if (DEBUG.has('cam')) { const [pt, ds, yw] = DEBUG.get('cam').split(',').map(Number); if (isFinite(pt)) cam.pitch = pt; if (isFinite(ds)) cam.dist = ds; if (isFinite(yw)) cam.yaw = yw; }
  env.time = tod;
  P.y = Math.max(sample(P.x, P.z).h, SWIM_Y, bridges.standY(P.x, P.z) ?? -Infinity);
  P.vx = P.vz = P.vy = 0;
  P.riding = false;
  world.update(P.x, P.z, true);
  updateBio(0, P.x, P.z, true); // know the land at once (no rain falling on a desert for the first seconds)
  document.getElementById('start').hidden = true;
  hero.root.visible = true;
  started = onTrip = true;
  noteVisit();
  sfx.music(null, 0, 2.5); // into the world: the menu music fades away (the game itself has none)
  camp.setOwner(myName());
  camp.restore(); // a tent and a telescope left standing from last time
  models.whenReady(() => camp.restore());
  homes.restore(); // your house and igloo (drawn once the house model is in)
  syncMyHomes();
  // you left the game on the other side of a sky lens: back there (testing aid: ?other or ?other=x,z)
  if (DEBUG.has('other')) { const [x, z] = (DEBUG.get('other') || '').split(',').map(Number); side.resume(isFinite(x) && isFinite(z) ? { x, z, id: '' } : { x: 0, z: 114, id: '' }); }
  else if (rollSide.resumeIn(P.x, P.z, DEBUG.has('at') || DEBUG.has('roll'))) { /* the game was shut in the rolled land: back in it, just as it was (roll/kept.js) */ }
  else if (whorlSide.resumeIn(P.x, P.z, DEBUG.has('at') || DEBUG.has('whorl'))) { /* and so in the whorled meadow */ }
  else if (DEBUG.has('whorl')) whorlSide.startAt(whorlStart(DEBUG.get('whorl'), P.x, P.z)); // (testing aid: ?whorl, ?whorl=u,z: straight into the whorled meadow, before its tree)
  else if (DEBUG.has('roll')) rollSide.startAt(rollStart(DEBUG.get('roll'))); // (testing aid: ?roll, ?roll=u,z, ?roll=in: straight into the rolled land; one's place at home stays as it was)
  else if (pos && progress.state.other && !DEBUG.has('at')) side.resume(progress.state.other);
}

// (the log house's own room starts empty: here it is shown with one of each chair in it, to sit on, and a bed to lie on)
const CHAIRS = [['woodSofa', 0, -2.75, 0], ['sofa', 2.15, -2.7, 0], ['armchair', 3.75, -2.65, 0], ['bench', -1.95, -2.8, 0], ['chair', -2.4, -1.2, Math.PI / 2], ['chair2', -2.4, -0.1, Math.PI / 2], ['stool', -2.4, 0.9, Math.PI / 2],
  ['rockingChair', 4.7, -1.2, -Math.PI / 2], ['ottoman', 4.8, 0, -Math.PI / 2], ['crate', 4.9, 1.2, -Math.PI / 2], ['pillows', 1.25, -0.9, 0], ['bed', 3.4, 2.7, Math.PI]].map(([key, x, z, r]) => ({ key, x, z, r }));
/** a look at the kinds of house without building one: ?house=hanok|stilt|adobe|log (&tier=1..3, &stage=0..5) stands one in
 *  front of ?at, on the nearest ground it can stand on, seen by you alone (nothing is saved or sent) */
function previewHouses(list, tier, stage) {
  const x0 = P.x, z0 = P.z;
  let first = null;
  for (const style of list) {
    let at = null;
    for (let d = 13; d <= 45 && !at; d += 1.5) for (let k = 0; k < 24 && !at; k++) {
      const a = (first ? first.a : Math.PI) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d, face = a + Math.PI;
      if (homes.occupied(x, z, 8)) continue;
      if (groundCheck('house', x, z, style, face).ok) at = { a, d, x, z, face };
    }
    if (!at) continue;
    homes.showOther({ kind: 'house', x: at.x, z: at.z, face: at.face, tier, stage, shape: encodeLayout(style === 'log' ? CHAIRS : firstRoom(style), extrasOf(kindShape(style))), name: tt('Preview'), owner: 'preview:' + style }, true);
    if (!first) first = at;
  }
  if (!first) return;
  // stand back from it as far as shows it whole
  const back = first.d - 14;
  if (back > 0 && sample(x0 + Math.sin(first.a) * back, z0 + Math.cos(first.a) * back).h > 0.4) { P.x = x0 + Math.sin(first.a) * back; P.z = z0 + Math.cos(first.a) * back; }
  P.face = Math.atan2(first.x - P.x, first.z - P.z); cam.yaw = P.face + Math.PI;
  if (DEBUG.has('in')) homes.stepIn(first.x, first.z); // (&in: straight into its room)
}

/* the clock (night and day turn without a word: the sky says it well enough) */
const clockEl = document.getElementById('clock');
let clockT = 0;
function updateDayNight(dt) {
  if ((clockT -= dt) <= 0) { clockT = 0.5; clockEl.textContent = env.clock(); }
}

const contBtn = document.getElementById('goCont'), editBtn = document.getElementById('goEdit'), startEl = document.getElementById('start');

/* ---------- the first visit: intro card → the walk (tour.js) → the reel (showcase.js) → sign-in ---------- */
/** the very first screen (sign-in or first-visit intro) fades in two seconds after the moving land comes on
 *  screen; after that (skipping the walk, the reel handing over to sign-in …) cards show at once, as before */
function revealStart() { setTimeout(() => document.body.classList.add('start-in'), 2000); }
const showcase = createShowcase({ onDone: () => { startEl.hidden = false; } }); // the reel fades out onto the sign-in card
const introEl = document.getElementById('tourIntro'), introGo = document.getElementById('tiGo');
function beginTour() {
  introEl.hidden = true;
  sfx.music('vibes', 0.2, 1.5); // the walk: the creator's tune, quietly underneath, until it ends
  const base = findNiceSpawn() || findSpawn();
  tour.setBase(base);
  P.riding = false;
  started = true;
  noteVisit();
  hero.root.visible = true;
  // the walk speaks for itself: only its own notes, a catch and a word about wood or the fire get through
  progress.setToastFilter(() => false); // the walk's own box says everything (a fishing toast would talk over it); each step ends on a big Done!
  setTimeout(() => { if (tour.active) preloadShowcase(); }, 60e3); // (its pictures while you walk; not for one who skips at once)
  tour.start(parseInt(DEBUG.get('tourat'), 10) || 0); // ?tourat=N: open on a later scene (testing aid)
}
function tourDone(completed) {
  markTour(completed ? 'done' : 'skipped');
  if (fishing.active) fishing.cancel();
  if (glider.active) glider.reset();
  actions.leave();
  setMenu(false);
  started = false; // the world holds still behind the reel and the sign-in card
  progress.setToastFilter(null);
  unpinTime();
  // behind the sign-in card: the land from high above, like any other start (the hiker waits for the creator)
  hero.root.visible = false;
  setBg(P.x, P.z);
  sfx.music('lounge', 1, 2); // back to the sign-in music under the reel and the card
  if (completed) showcase.start(); else startEl.hidden = false; // (one Skip skips all of it: the reel too)
}
// the sign-in card (and the first visit's intro card) play the lounge tune, from the first tap on
sfx.music('lounge', 1, 1.5);
if (FIRST_VISIT) {
  startEl.hidden = true; introEl.hidden = false; introEl.querySelector('.ti-friend').hidden = !invite.now;
  const ready = setInterval(() => {
    if (!hero.ready) return;
    clearInterval(ready);
    introGo.disabled = false; introGo.classList.remove('loading'); introGo.textContent = tt('Start the walk');
  }, 120);
  introGo.addEventListener('click', () => goIn(beginTour));
  document.getElementById('tiSkip').addEventListener('click', () => {
    markTour('skipped');
    introEl.hidden = true; startEl.hidden = false;
  });
}
wait.raise('page'); let cardUp = () => {}; const cardIn = new Promise((r) => { cardUp = r; });
// sign in (or play as a guest) first; then the buttons reflect that player's save
createAccount({
  onReady({ imported }) {
    // a save to go back to: [Continue ▶][look], and Start over down by Sign out; none: just Start
    const has = progress.hasSave();
    contBtn.hidden = editBtn.hidden = !has;
    document.getElementById('goNew').hidden = has;
    document.getElementById('goOver').hidden = !has;
    const spec = loadSpec();
    if (imported) progress.toast('Welcome back', tt('Your progress now lives in your account'), '');
    if (spec) return Promise.race([wearSaved(), sleep(8000)]);
  },
  onShown: () => cardUp(),
});
let pendingCont = false;
const creator = createCreator({ renderer, hero, onDone: () => goIn(() => { resize(); begin(pendingCont); }, pendingCont), onWardrobe: (m) => lookbook.open(m) });
/* the wardrobe as a lookbook: five outfits kept to change into at once (lookbook.js). From the start screen's
   "change your look", it comes first: slide to an outfit and set off in it, or go and style one. */
const lookbook = createLookbook({
  hero, creator, tt,
  async onWear(spec, mode) {
    if (mode === 'continue') { saveSpec(spec); goIn(() => { resize(); begin(true); }, true); }
    else if (mode === 'wear') creator.setSpec(spec);
  },
  onStyle: (spec) => openCreator(true, spec),
  onClose: (mode) => { if (mode === 'continue') startEl.hidden = false; },
});
function openCreator(cont, spec = null) {
  pendingCont = cont;
  const nameEl = document.getElementById('crName');
  // a new explorer already has a name to keep or change (탐험가1234, no space); carrying on keeps the old one
  nameEl.value = cont ? ((store.get('mjdr-save') || {}).name || progress.state.name || '') : defaultName();
  nameEl.disabled = cont; // carrying on keeps the name others already know you by; only a new start picks one
  nameEl.closest('.cr-name').classList.toggle('locked', cont);
  startEl.hidden = true;
  hero.root.visible = true;
  sfx.music('vibes', 1, 1.5); // dressing up has its own tune
  creator.open(spec || loadSpec() || hero.spec || DEFAULT_SPEC); // (the saved look before the one on the body: that may still be the plain first clothes, and would be saved over it)
}
const resetAsk = document.getElementById('resetAsk');
function askReset(open) {
  resetAsk.hidden = !open;
  if (open) document.getElementById('raNo').focus();
}
const startNew = () => {
  if (progress.hasSave()) askReset(true); // a save exists: starting fresh wipes it, so ask first
  else openCreator(false);
};
document.getElementById('goNew').addEventListener('click', startNew);
document.getElementById('goOver').addEventListener('click', startNew);
document.getElementById('raNo').addEventListener('click', () => askReset(false));
document.getElementById('raYes').addEventListener('click', () => { askReset(false); openCreator(false); });
resetAsk.addEventListener('click', (e) => { if (e.target === resetAsk) askReset(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !resetAsk.hidden) askReset(false); });
editBtn.addEventListener('click', () => { startEl.hidden = true; lookbook.open('continue'); });
contBtn.addEventListener('click', () => {
  if (!loadSpec()) { openCreator(true); return; } // saved before characters existed
  goIn(() => begin(true), true);
});

function saveAll() {
  if (!started || !onTrip) return; // (the first walk is no trip of yours: kept, it stood there afterwards as a trip to go on with, far from any plaza and some levels up)
  if (side.on) { progress.setOther(side.where()); rollSide.keep(); whorlSide.keep(); progress.save(side.base.x, side.base.z); return; } // (at home you are at the lens you went in by)
  if (twister.on && twister.to) { progress.save(twister.to.x, twister.to.z); return; } // (carried off by a tornado: if the game stops on the way, you go on from where you would have come down)
  if (dolphins.landing) { progress.save(dolphins.landing.x, dolphins.landing.z); return; } // (on a dolphin's back: you go on from the shore it is bound for)
  progress.save(P.x, P.z);
}
setInterval(() => { const t = performance.now(); saveAll(); if (perfHud) perfHud.note('save', performance.now() - t); }, 5000); // (?perf: a long frame names it)

/* a guest who'd like to keep their trip in an account (it is already kept on this device): it is set aside for this tab (store.stashGuest), and the start screen
   opens on the sign-in buttons; whichever account they come back with takes it in (store.useAccount) */
async function signInKeeping() {
  if (started) saveAll();
  store.stashGuest();
  restart();
}
// once a guest has played a while, ask once whether to keep it
const keepCard = document.createElement('div');
keepCard.id = 'keepCard'; keepCard.className = 'hud'; keepCard.hidden = true;
document.body.appendChild(keepCard);
function showKeep(text, sub, auto = true) {
  keepCard.innerHTML = `<b>${esc(text)}</b><small>${esc(sub)}</small><div class="kc-acts"><button type="button" class="kc-later">${esc(tt('Later'))}</button><button type="button" class="kc-go">${esc(tt('Sign in and keep it'))}</button></div>`;
  keepCard.querySelector('.kc-go').onclick = (e) => { e.stopPropagation(); keepCard.hidden = true; signInKeeping(); };
  keepCard.querySelector('.kc-later').onclick = (e) => { e.stopPropagation(); keepCard.hidden = true; };
  keepCard.hidden = false;
  if (auto) setTimeout(() => { keepCard.hidden = true; }, 20000);
}
let guestSince = 0, keepAsked = false;
setInterval(() => {
  const guest = store.mode === 'guest' && started;
  document.getElementById('setSignIn').hidden = !guest;
  if (!guest) { guestSince = 0; return; }
  if (!guestSince) guestSince = Date.now();
  if (!keepAsked && Date.now() - guestSince > 10 * 60e3 && !tour.active && !document.body.classList.contains('map-open')) {
    keepAsked = true;
    showKeep(tt('Keep this trip?'), tt('A guest trip is kept on this device only. Sign in and pick it up any time, on any device.'));
  }
}, 4000);

/* nobody there for a long while: say so at 25 minutes, and at 30 step out to the start screen (the trip saved, the
   account still signed in; a guest's kept on this device), so a left-open tab doesn't stand in the world for hours */
const IDLE_WARN = 25 * 60e3, IDLE_OUT = 30 * 60e3;
let lastInput = Date.now(), idleLeaving = false;
const idleCard = document.createElement('div');
idleCard.id = 'idleCard'; idleCard.className = 'hud'; idleCard.hidden = true; idleCard.setAttribute('role', 'alertdialog');
document.body.appendChild(idleCard);
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) {
  addEventListener(ev, () => { lastInput = Date.now(); if (!idleCard.hidden) idleCard.hidden = true; }, { capture: true, passive: true });
}
async function idleOut() {
  if (idleLeaving) return;
  idleLeaving = true;
  const guest = store.mode === 'guest';
  saveAll();
  try { await Promise.race([store.flush(), new Promise((r) => setTimeout(r, 2500))]); } catch { /* kept locally */ }
  try { sessionStorage.setItem('echo-idle-out', guest ? 'guest' : 'account'); } catch { /* no note */ }
  restart();
}
function idleCheck() {
  if (!started || idleLeaving) return;
  const away = Date.now() - lastInput;
  if (away >= IDLE_OUT) { idleOut(); return; }
  if (away >= IDLE_WARN) {
    const s = Math.max(0, Math.ceil((IDLE_OUT - away) / 1000));
    // a guest's trip is kept on this device too, so both hear the same
    idleCard.innerHTML = `<b>${esc(tt('Still there?'))}</b><small>${esc(tt('Back to the start screen in {t} · your trip is saved.', { t: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }))}</small><button type="button" class="kc-go">${esc(tt("I'm here"))}</button>`;
    idleCard.hidden = false;
  }
}
setInterval(idleCheck, 1000);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') idleCheck(); }); // back after hours in the background

store.onReload(() => { if (started) { progress.load(); net.shut = progress.state.shut; homes.reload(); wearSaved().then(() => net.setMe({ look: loadSpec() || hero.spec })); } }); // another device's save arrived: play from it
addEventListener('pagehide', () => { saveAll(); store.flush(); });
/* a tab in the background (or a window covered by another) stops drawing frames, and with them would stop telling
   the others it is still here: a worker's tick (not slowed down like the page's own timers) keeps it saying so
   (for a minute: out of sight longer than that, the net counts you away — see AWAY_AFTER in net.js) */
let netState = null, lastFrameAt = 0;
try {
  const tick = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000);'], { type: 'text/javascript' })));
  tick.onmessage = () => {
    if (!started || !netState || performance.now() - lastFrameAt < 900) return;
    try { net.update(1, { ...netState, speed: 0 }); } catch { /* next tick */ }
  };
} catch { /* no workers: only while it draws */ }

addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'hidden') { saveAll(); store.flush(); return; }
  await store.resume(); // this tab may have slept through another device's save
  store.flush();
});

// scenery behind the start card
// a slow crane shot: the camera circles the spot a few degrees a minute, rising and settling like a breath
const bg = { x: 0, z: 0, h: 0, a: 0.64, t: 0 };
function bgPose() {
  const r = 50 + Math.sin(bg.t * 0.05) * 4, y = bg.h + 28 + Math.sin(bg.t * 0.07) * 3;
  camera.position.set(bg.x + Math.sin(bg.a) * r, y, bg.z + Math.cos(bg.a) * r);
  camera.lookAt(bg.x, bg.h + 4 + Math.sin(bg.t * 0.04) * 1.5, bg.z);
  camera.updateMatrixWorld();
}
function setBg(x, z) { bg.x = x; bg.z = z; bg.h = sample(x, z).h; bgPose(); }
function driftBg(dt) { bg.t += dt; bg.a += dt * 0.035; bgPose(); farland.update(camera.position.x, camera.position.z, env.light, wait.on ? 14 : 4); camera.updateMatrixWorld(); echoes.drift(dt, performance.now());
  // once the sheet is off it (until then all of it is drawn, for its shaders and to be up on the graphics card): the
  // land in view only, its far trees the lighter ones, and not the explorer, who stands out of sight somewhere
  if (!wait.on) { world.cull(camera, bg.x, bg.z, env.shadowBox); hero.root.visible = false; }
}
{
  const [x, z] = findSpawn();
  world.update(x, z, true);
  setBg(x, z);
  env.update(0, 0, x, z, bg.h, camera);
}
requestAnimationFrame(step);
// the sheet over it all goes once everything one sees first is ready: the words in the chosen language with their fonts in (or 1.5 s), the first
// card known (one is signed in or not), the land behind it laid out and drawn
// (Korean text's web font: asked for here and not in the page's head, where it held back even the first paint)
const webFont = new Promise((r) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = () => r(); l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;700;900&display=swap'; document.head.appendChild(l); });
const fontsIn = Promise.race([webFont.then(() => (document.fonts ? document.fonts.ready : null)), sleep(1500)]);
wait.painted().then(appBooted); // (the app: its launch picture gives way to the sheet, whose mark is drawn on)
// (the mark on it is drawn on as they come in: opening.js)
const opening = createOpening();
if (opening) { const got = { font: 0, card: 0 }, set = landDrawn(); fontsIn.then(() => { got.font = 1; }); cardIn.then(() => { got.card = 1; }); wait.bear(opening, () => 0.8 * set() + 0.1 * got.font + 0.1 * got.card); }
Promise.all([fontsIn, Promise.race([cardIn, sleep(8000)]), standReady(landReady, 14000)]).then(async () => { wait.drop('page'); await wait.gone(); revealStart(); watchForUpdate(); });
