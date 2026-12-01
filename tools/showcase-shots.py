"""Shots for the feature reel after the first-visit walk (src/showcase.js), taken from the game itself.

    npm run build && python3 -m http.server -d dist 4173 &      # any static server for dist/
    python3 tools/showcase-shots.py [--only id,id] [--chrome /path/to/chrome]

It starts a guest game with the test hooks on (?net=local), stages each scene through window.__g
(bots by a fire, a mine mouth, a telescope under the night sky, ...), hides the HUD (name tags stay),
and saves public/assets/showcase/<id>-p.webp (portrait, 720 wide) and <id>-l.webp (landscape, 1600 wide).
"""
import argparse, asyncio, io, os, sys
from PIL import Image
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'showcase')
URL = 'http://127.0.0.1:4173/?notour&net=local&bots=6&lvl=6&wood=80&fast&w=fair'
SHAPES = {'p': ((430, 932), 720), 'l': ((960, 540), 1600)}  # viewport (at 2x) → saved width

# In the page: put the world into the shape each slide shows. Returns nothing; the frame is taken a little later.
STAGE = r"""
(() => {
  const G = window.__g, B = window.__bots, S = G.sample;
  const land = (x, z) => { const s = S(x, z); return s.h > 0.8 && !s.riv; };
  const flat = (x, z, e = 1.6) => Math.hypot(S(x + e, z).h - S(x - e, z).h, S(x, z + e).h - S(x, z - e).h) / (2 * e);
  /** open, level grass (not a beach) with trees around it */
  function openAround(x0, z0, clearR = 9, lo = 3, hi = 16, kinds = null) {
    for (let r = 0; r < 1500; r += 8) for (let a = 0; a < 6.283; a += 8 / Math.max(r, 8)) {
      const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, h = S(x, z).h;
      if (!land(x, z) || h < lo || h > hi || flat(x, z) > 0.12) continue;
      if (kinds && !kinds.includes(G.biome(S(x, z)))) continue;
      G.world.update(x, z, true);
      if (G.world.nearestTree(x, z, clearR) || !G.world.nearestTree(x, z, 45)) continue;
      return [x, z];
    }
    return [x0, z0];
  }
  function sky(t) { G.holdTime(t); G.env.time = t; G.weather.hold('fair'); }
  function view(yaw, pitch, dist) { Object.assign(G.cam, { yaw, pitch, dist, cur: dist }); }
  function reset() {
    G.actions.leave(); if (G.fishing.active) G.fishing.cancel(); G.emotes.stop();
    if (G.vehicles.riding) G.vehicles.dismount();
    for (const f of [...G.fires.list]) G.fires.remove(f);
    if (G.camp.observing) G.camp.stopLooking();
    // everyone is parked far off (a 'fire' that never goes out keeps them from wandering back in) until a scene calls them
    for (const b of B) { b.fire = { x: 1e6, z: 1e6 }; b.isLit = () => true; b.state = 'idle'; b.t = 999; b.emote = null; b.say = ''; b.sayT = 0; b.label.classList.remove('say'); b.label.textContent = b.name; b.P.x = 1e6; b.P.z = 1e6; }
  }
  /** a bot standing at (x, z) facing (fx, fz), doing an emote (or nothing), maybe saying something */
  function bot(i, x, z, fx, fz, emote, line) {
    const b = B[i]; if (!b) return;
    Object.assign(b.P, { x, z, y: S(x, z).h, vx: 0, vz: 0, face: Math.atan2(fx - x, fz - z) });
    b.fire = null; b.rod.visible = false;
    if (emote) { b.state = 'emote'; b.emote = emote; b.emoteT = Math.random() * 0.6; b.t = 999; } else { b.state = 'look'; b.t = 999; b.lookT = 0; }
    if (line) { b.say = line; b.sayT = 999; b.label.classList.add('say'); }
  }
  const at = (x, z, f, side, ahead) => [x + Math.sin(f) * ahead + Math.cos(f) * side, z + Math.cos(f) * ahead - Math.sin(f) * side];

  window.__stage = {
    together(shape) {
      reset(); sky(0.42);
      const [x, z] = openAround(G.P.x, G.P.z, 10, 3, 16, ['meadow', 'forest']), cy = 0.9; // the camera looks back at the group from cy
      G.placeAt(x, z, cy); // the hiker turns to the viewer too
      const k = shape === 'p' ? 0.55 : 1;
      // [lateral, depth away from the camera, emote, line]
      const pts = [[-1.9 * k, 1.4, 'wave', 'hi there!'], [1.7 * k, 1.1, 'cheer', ''], [-0.7 * k, 3.1, 'clap', ''], [0.9 * k, 3.4, null, 'nice hat']];
      pts.forEach(([sd, dp, em, line], i) => {
        const bx = x + Math.cos(cy) * sd - Math.sin(cy) * dp, bz = z - Math.sin(cy) * sd - Math.cos(cy) * dp;
        bot(i, bx, bz, bx + Math.sin(cy) * 10, bz + Math.cos(cy) * 10, em, line);
      });
      setTimeout(() => G.emotes.play('wave'), 200);
      view(cy, 0.3, shape === 'p' ? 6.2 : 6.4);
    },
    fire(shape) {
      reset(); sky(0.8);
      const [x, z] = openAround(G.P.x + 300, G.P.z - 200, 7, 1, 2.6), h = S(x, z).h; // a sandy shore: no tall grass round the fire
      const fire = G.fires.spawn(x, h, z, { id: 'shot-fire', mine: false, ownerName: B[0].name, litUntil: G.serverNow() + 30 * 60e3 }, true);
      G.bots.sitAt(fire, 3, (q) => G.fires.isLit(q));
      B[1].say = 'caught a moonfin last night'; B[1].sayT = 999; B[1].label.classList.add('say');
      const a = 5.84; G.placeAt(x + Math.sin(a) * 1.35, z + Math.cos(a) * 1.35, a + Math.PI);
      G.actions.startCamp(); // sits at the lit fire beside them
      view(shape === 'p' ? a + 0.3 : a + 0.75, shape === 'p' ? 0.32 : 0.24, shape === 'p' ? 5.2 : 5.6);
    },
    mine(shape) {
      reset(); sky(0.7);
      if (!window.__mineSite) { // chosen once, so both shapes frame the same mouth
        const sites = [];
        for (let r = 0; r < 16000; r += 1500) for (let a = 0; a < 6.283; a += 0.5) sites.push(...G.mineSites(Math.cos(a) * r, Math.sin(a) * r, 2));
        window.__mineSite = sites.sort((p, q) => q.y - p.y)[0]; // the highest: bare rock, not jungle
      }
      const site = window.__mineSite;
      if (!site) return 'no mine';
      const d = 3.2, x = site.x + Math.sin(site.face) * d, z = site.z + Math.cos(site.face) * d; // on the boards at the mouth
      G.placeAt(x, z, site.face + Math.PI);
      view(site.face + (shape === 'p' ? 0.42 : 0.55), shape === 'p' ? 0.22 : 0.16, shape === 'p' ? 8.5 : 8);
      return 'mine at ' + Math.round(site.y) + ' m';
    },
    stars() {
      reset(); sky(0.93);
      const [x, z] = openAround(G.P.x - 260, G.P.z + 340, 12, 1, 2.8); // by the sea, low ground: the whole sky over it
      G.placeAt(x, z, 0.4);
      for (const [id, n] of [['wood', 40], ['iron', 4], ['quartz', 4]]) G.progress.addItem(id, n);
      return 'pitch';
    },
    starsTent() { G.camp.pitchTent(); },
    starsScope() { const P = G.P; G.placeAt(P.x + Math.sin(P.face + 1.9) * 4.2, P.z + Math.cos(P.face + 1.9) * 4.2, P.face); G.camp.setTelescope(); },
    starsFrame(shape) {
      const s = G.camp.scope; if (!s) return 'no scope';
      const P = G.P, a = Math.atan2(P.x - s.x, P.z - s.z);
      G.placeAt(s.x + Math.sin(a) * 1.5, s.z + Math.cos(a) * 1.5, a + Math.PI);
      return 'look ' + G.camp.look(); // the eye at the telescope: the star chart and the sky turning
    },
    ride() {
      reset(); sky(0.38);
      const [x, z] = openAround(G.P.x + 520, G.P.z + 420, 14, 1, 2.8); // along a beach: the wheels in view, not buried in grass
      G.placeAt(x, z, 2.2);
      G.vehicles.summon('buggy');
    },
    rideBoard() { G.vehicles.board(); return G.vehicles.riding ? 'riding' : 'not aboard'; },
    rideView(shape) { const h = G.vehicles.vehicle ? G.vehicles.vehicle.hdg : G.P.face; view(h + Math.PI + (shape === 'p' ? 1.05 : 1.3), 0.2, shape === 'p' ? 6.2 : 6.8); },
    // everything at once: you paragliding off a snowy peak, others climbing the snow below by a tent and a fire,
    // a motorboat waiting at the shore far below
    outdoors(shape) {
      reset(); sky(0.36);
      G.progress.state.lvl = 8;
      G.progress.addItem('wood', 60);
      let site = window.__outSite || null;
      // high snow, falling away steadily on one side (somewhere to launch from)
      for (let r = 0; r < 30000 && !site; r += 200) for (let a = 0; a < 6.283 && !site; a += 200 / Math.max(r, 200)) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r, s = S(x, z); // from the world's middle: the same peak every run
        if (G.biome(s) !== 'snow' || s.h < 55) continue;
        for (let k = 0; k < 32; k++) {
          const b = k / 32 * 6.283, ux = Math.cos(b), uz = Math.sin(b);
          let ok = true;
          for (let t = 4; t <= 40; t += 4) {
            const drop = S(x + ux * (t - 4), z + uz * (t - 4)).h - S(x + ux * t, z + uz * t).h;
            if (drop < 0.8 || drop > 3.2) ok = false; // an even slope, steep but walkable
          }
          if (ok && G.biome(S(x + ux * 24, z + uz * 24)) === 'snow') { site = { x, z, ux, uz }; break; }
        }
      }
      window.__outSite = site;
      if (!site) return 'no site';
      const { x, z, ux, uz } = site, down = Math.atan2(ux, uz);
      const P = (t, sd = 0) => [x + ux * t + Math.cos(down) * sd, z + uz * t - Math.sin(down) * sd];
      // which side of the fall line the camera stands on: the lower one, so it sees across the slope
      const sg = S(...P(18, 14)).h < S(...P(18, -14)).h ? 1 : -1;
      // a camp on the snow: a tent and a fire
      if (!G.camp.pitch) {
        G.placeAt(...P(27, 6 * sg), down + Math.PI / 2 * sg);
        G.camp.pitchTent(); for (let i = 0; i < 20; i++) G.work.update(0.5, null);
      }
      const [fx, fz] = P(31, 6.5 * sg);
      G.fires.spawn(fx, S(fx, fz).h, fz, { id: 'out-fire', mine: false, ownerName: B[3] ? B[3].name : '', litUntil: G.serverNow() + 30 * 60e3 }, true);
      // climbers: one waves up at you, two are on their way up the snow, one sits by the fire
      [[25, 2.5, 'wave', 'nice launch!'], [29, -2, null, ''], [33, 1, null, '']].forEach(([t, sd, em, line], i) => {
        const [bx, bz] = P(t, sd * sg);
        if (em) bot(i, bx, bz, ...P(14, 0), em, line); else bot(i, bx, bz, ...P(-30, 0), null, line);
      });
      if (B[3]) G.bots.sitAt(G.fires.nearest(fx, fz, 2), 1, (q) => G.fires.isLit(q));
      // you: in the air over the slope, wing open, heading on down it
      const [gx, gz] = P(14, 0);
      G.placeAt(gx, gz, down);
      const anchor = { x: gx, z: gz, y: S(gx, gz).h + 11 };
      Object.assign(G.P, { y: anchor.y, vy: 0, grounded: false });
      G.glider.deploy();
      cancelAnimationFrame(window.__hold || 0);
      const hold = () => { if (!G.glider.active) return; Object.assign(G.P, anchor); window.__hold = requestAnimationFrame(hold); };
      hold();
      // from up the slope behind the wing: you in the air, the climbers and the camp on the snow below, the land beyond
      view(down + Math.PI + sg * 0.35, shape === 'p' ? 0.36 : 0.38, shape === 'p' ? 15 : 12);
      return 'site ' + Math.round(x) + ',' + Math.round(z) + ' h ' + Math.round(S(x, z).h) + ' glider ' + G.glider.active + ' tent ' + !!G.camp.pitch;
    },
    ruins() {
      reset(); sky(0.7);
      let site = window.__ruinSite || null;
      for (let r = 0; r < 20000 && !site; r += 1500) for (let a = 0; a < 6.283 && !site; a += 0.5) site = G.ruinSites(Math.cos(a) * r, Math.sin(a) * r, 2).find((q) => q.biome === 'desert') || null; // open sand reads best
      window.__ruinSite = site;
      if (!site) return 'no ruin';
      const d = 4.2, x = site.x + Math.sin(site.face) * d, z = site.z + Math.cos(site.face) * d;
      G.placeAt(x, z, site.face + Math.PI);
      view(site.face + 0.45, 0.2, 7.5);
    },
  };
  return 'ok';
})()
"""

HIDE_HUD = '.hud:not(#names):not(#stars){visibility:hidden!important} #stClose{visibility:hidden!important} #fade,#tour,#tourCard{display:none!important}'


async def shoot(pg, name, shape):
    (w, h), out_w = SHAPES[shape]
    png = await pg.screenshot(type='png')
    im = Image.open(io.BytesIO(png)).convert('RGB')
    im = im.resize((out_w, round(im.height * out_w / im.width)), Image.LANCZOS)
    path = os.path.join(OUT, f'{name}-{shape}.webp')
    im.save(path, 'WEBP', quality=64, method=6)
    print(f'  {name}-{shape}.webp  {im.width}x{im.height}  {os.path.getsize(path) // 1024} KB', flush=True)


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--chrome', default='/opt/pw-browsers/chromium-1243/chrome-linux64/chrome')
    ap.add_argument('--settle', type=float, default=14, help='seconds to let a scene settle (software GL is slow)')
    a = ap.parse_args()
    only = set(filter(None, a.only.split(',')))
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=a.chrome, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': 430, 'height': 932}, device_scale_factor=2)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: print('[pageerror]', e, file=sys.stderr))
        await pg.goto(URL, wait_until='load')
        await pg.wait_for_selector('#goGuest:not([hidden])', state='visible', timeout=90000)
        await pg.evaluate("document.getElementById('goGuest').click()")
        await pg.wait_for_timeout(1500)
        await pg.evaluate("document.getElementById('goNew').click()")
        await pg.wait_for_timeout(6000)
        await pg.evaluate("document.getElementById('crDone').click()")
        await pg.wait_for_timeout(9000)
        print('stage:', await pg.evaluate(STAGE), flush=True)
        await pg.add_style_tag(content=HIDE_HUD)
        settle = int(a.settle * 1000)

        async def run(js):
            r = await pg.evaluate(f'window.__stage.{js}')
            if r: print('   ', js, '→', r, flush=True)
            return r

        for name in ['together', 'fire', 'mine', 'stars', 'ride', 'ruins', 'outdoors']:
            if only and name not in only: continue
            print(name, flush=True)
            for shape in ('p', 'l'):
                (w, h), _ = SHAPES[shape]
                await pg.set_viewport_size({'width': w, 'height': h})
                if await run(f"{name}('{shape}')") in ('no mine', 'no ruin', 'no site'): break
                if name == 'stars':
                    await pg.wait_for_timeout(4000); await run('starsTent()'); await pg.wait_for_timeout(9000)
                    await run('starsScope()'); await pg.wait_for_timeout(11000); await run(f"starsFrame('{shape}')")
                if name == 'ride':
                    await pg.wait_for_timeout(5000); await run(f"rideBoard('{shape}')")
                    await pg.keyboard.down('w'); await pg.wait_for_timeout(9000); await pg.keyboard.up('w')
                    await run(f"rideView('{shape}')")
                await pg.wait_for_timeout(settle)
                await shoot(pg, name, shape)
        await b.close()

asyncio.run(main())
