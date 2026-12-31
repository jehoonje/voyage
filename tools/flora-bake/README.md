# flora-bake

How `public/assets/models/wonder-flora.glb` and `swamp-flora.glb` were made from TreeGen Studio presets
(https://github.com/SamG-Coder/ProcThreeTree, MIT). `flora.json` / `swamp.json` list each plant: its preset, seed,
mesh detail (`factor`, TreeGen's `createMeshLOD`) and any recipe overrides (the swamp trees' summer-green leaves).

    git clone https://github.com/SamG-Coder/ProcThreeTree ptt && (cd ptt && npm i --ignore-scripts)
    mkdir bake && cp tools/flora-bake/* bake/        # bake.html expects /ptt and /bake side by side
    python3 -m http.server 4180 &                    # from the folder holding ptt/ and bake/
    node bake/bake.mjs bake/flora.json flora-raw.glb # headless Chrome (playwright) builds and exports them
    (cd bake && npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp)
    node bake/pack.mjs flora-raw.glb public/assets/models/wonder-flora.glb   # meshopt, small PNG leaves / JPEG bark

The parts are named `<kind>_bark` / `<kind>_leaf`; the kinds are `FLORA_KINDS` in src/wonderFloraPlan.js.

## The land's own plants (Dec 31: willow, tree fern, cacti, autumn trees, wildflowers)

Kept at TreeGen's own quality: 512 px pictures, bark and rib relief, spines, colours as they come.

- `cacti.json`, `treefern.json`, `meadow.json` → `bake-node.mjs` (whole plants, thinned with `createMeshLOD`; `h` metres
  tall, `normal` relief size, `spines` the share of a cactus's spines kept; `...Far` the lighter make).
- `crowns.json`, `willow.json` → `node bake/crowns.mjs <list> out.glb` (headless Chrome, `CHROME=`): a tree of 35 000+
  leaf triangles is redrawn as leaf cards, each a photograph of a handful of its own leaves; the bough's wood stays.
- `pack-fine.mjs in.glb out.glb [rims]` packs them (WebP, meshopt). `rims` for what the game's leaf shader draws
  (fall-trees, weeping-willow, treefern): it wants colours darkened by their alpha, else every leaf has a pale edge.
- `fruit-cactus.mjs` makes the small fruiting organ pipe one picks from out of the cactus bake.

`src/plantModels.js` dresses the game's types in them, `src/seasons.js` the autumn walks, `src/wonderFlora.js` the flowers.
