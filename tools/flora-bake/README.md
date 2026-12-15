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
