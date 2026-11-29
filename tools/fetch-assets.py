#!/usr/bin/env python3
"""Fetch the CC0 GLB models Voyage uses from 3dassets.dev, check them, and record where they came from.

    python3 tools/fetch-assets.py            # download what is missing
    python3 tools/fetch-assets.py --force    # download everything again

Each file is a self-contained binary glTF (textures embedded). Provenance is written to
public/assets/models/manifest.json and public/assets/LICENSES.md.
"""
import json, os, struct, sys, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (compatible; voyage-asset-fetch)'}
API = 'https://3dassets.dev/api/v1/assets/'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'models')

# file name → 3dassets slug, and what it is used for in the game
ASSETS = [
    # rides (src/vehicles.js)
    ('scooter.glb',       'skate-park-and-street-sports-kick-scooter-e917e852',   'Kick Scooter ride'),
    ('quad-bike.glb',     'fps-survival-forest-outpost-quad-bike-58c0c941',       'Trail Buggy ride'),
    ('hovercraft.glb',    'transport-collection-hd-coastal-hovercraft-370fd629',  'Hovercraft ride'),
    # mines (src/mines.js)
    ('mine-entrance.glb', 'medieval-mmo-starter-realm-mine-entrance-f884e898',    'Timbered mine mouth in the mountain'),
    ('ore-cart.glb',      'underground-mine-and-shaft-works-ore-cart-end-tipping-928aae12', 'Ore cart on the mine road'),
    ('track-panel.glb',   'underground-mine-and-shaft-works-track-narrow-straight-c7db920f', 'Narrow gauge rails'),
    ('ore-metal.glb',     'wipe-day-survival-island-metal-ore-node-6a20ffe2',     'Iron and copper seams'),
    ('ore-stone.glb',     'wipe-day-survival-island-stone-ore-node-3f02480a',     'Coal seam'),
    ('ore-sulfur.glb',    'wipe-day-survival-island-sulfur-ore-node-2d51b0d2',    'Sulphur-stained seam'),
    ('crystal-cluster.glb', 'sunken-city-and-underwater-ruins-glowing-crystal-clust-897febc9', 'Crystal seam'),
    ('pickaxe.glb',       'frontier-mining-pickaxe',                             'Pickaxe in hand'),
    ('lantern-storm.glb', 'lighthouse-and-rocky-coast-storm-lantern-0aaf62a0',    'Lantern in hand in the dark'),
    ('boulder-large.glb', 'stylized-trees-and-rocks-kit-boulder-large-a97dd24d',  'Rock around the mine mouth'),
    ('rock-lichen.glb',   'alpine-and-arctic-biomes-lichen-crusted-rock-94956233', 'Mossy rock on the mine knoll'),
    ('cave-mouth.glb',    'medieval-mmo-starter-realm-cave-mouth-1eb46440',         'Natural rock face round the mine mouth'),
    ('mine-timber.glb',   'underground-mine-and-shaft-works-timber-stack-96f1ed0e', 'Stacked pit props by the mine'),
    # camp (src/camp.js): a tent to sleep in, its kit, and a telescope for the stars
    ('bell-tent.glb',     'caravan-park-and-campsite-bell-tent-d7f74bfd',           'Canvas bell tent you pitch and sleep in'),
    ('sleeping-bag.glb',  'wipe-day-survival-island-sleeping-bag-504ec097',         'Bedroll laid out beside the tent'),
    ('camp-chair.glb',    'caravan-park-and-campsite-camping-chair-390fe145',       'Folding chair by the tent'),
    ('camp-lantern.glb',  'jungle-temple-and-stone-city-camp-lantern-5d84cd31',     'Lantern set by the tent door'),
    ('telescope.glb',     'amusement-arcade-and-seaside-pier-pier-telescope-15b3c7e5', 'Stargazing telescope, with its own tilt'),
    # ruins (src/ruins.js)
    ('column.glb',        'jungle-temple-and-stone-city-square-column-73398d46',  'Columns of the ring'),
    ('altar-stone.glb',   'jungle-temple-and-stone-city-altar-stone-47ef46f0',    'The altar at the centre'),
    ('glyph-panel.glb',   'jungle-temple-and-stone-city-glyph-panel-d08c0c92',    'Rune slabs'),
    ('rubble-pile.glb',   'jungle-temple-and-stone-city-rubble-pile-f4f42e06',    'Fallen stone'),
    ('lintel.glb',        'jungle-temple-and-stone-city-fallen-lintel-block-4e0ef3a7', 'Lintel and fallen drums'),
    ('brazier.glb',       'jungle-temple-and-stone-city-stone-brazier-b07c51d5',  'Brazier by the altar'),
    ('standing-stone.glb', 'medieval-mmo-starter-realm-standing-stone-7603d570',  'Rune pillar'),
    # things that grow and wash up (src/biomeProps.js)
    ('shell-scatter.glb', 'tropical-island-ecology-shell-scatter-a55528d8',       'Shells on the beach'),
    ('bottle.glb',        'moonlit-mischief-potion-bottle-eb5b0b7d',              'Bottle with a note'),
    ('flowers-red.glb',   'stylized-trees-and-rocks-kit-flower-red-07e8b96f',     'Wildflowers (red)'),
    ('flowers-white.glb', 'stylized-trees-and-rocks-kit-flower-white-patch-9ead5ba8', 'Wildflowers (white)'),
    ('tulip-clump.glb',   'turning-seasons-tulip-clump-e6a56b00',                 'Wildflowers (tulips)'),
    ('clover.glb',        'dense-temperate-forest-flora-clover-patch-947c39cc',   'Clover patch'),
    ('berry-bush.glb',    'stylized-trees-and-rocks-kit-bush-berry-c65307ae',     'Berry bush'),
    ('mushroom-group.glb', 'stylized-trees-and-rocks-kit-mushroom-group-55ee1945', 'Glow caps'),
    ('prickly-pear.glb',  'desert-canyons-and-oases-prickly-pear-ebfeaa29',       'Cactus with fruit'),
    ('cairn.glb',         'lighthouse-and-rocky-coast-stone-marker-cairn-d5d8a3b6', 'Cairn on the mountain'),
    ('ice-crystal.glb',   'alpine-snow-village-ice-crystal-cluster-60875060',     'Crystal in the snow'),
    ('stela.glb',         'jungle-temple-and-stone-city-carved-stela-48ee84fc',   'Carved stone in the jungle'),
    ('grass-patch.glb',   'stylized-trees-and-rocks-kit-grass-patch-b18b3255',    'Grass tuft under a prop'),
]

def get(url):
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60))

def check_glb(path):
    """A real binary glTF: 'glTF' magic, version 2, and a JSON chunk that parses."""
    with open(path, 'rb') as f:
        head = f.read(12)
        if len(head) < 12 or head[:4] != b'glTF':
            return None, 'not a GLB (magic %r)' % head[:4]
        version, length = struct.unpack('<II', head[4:12])
        if version != 2:
            return None, 'glTF version %d' % version
        clen, ctype = struct.unpack('<II', f.read(8))
        if ctype != 0x4E4F534A:
            return None, 'first chunk is not JSON'
        doc = json.loads(f.read(clen).decode('utf-8'))
        if os.path.getsize(path) != length:
            return None, 'file is %d bytes, header says %d' % (os.path.getsize(path), length)
    return doc, ''

def main():
    force = '--force' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    manifest, problems = [], []
    for name, slug, used in ASSETS:
        path = os.path.join(OUT, name)
        meta = get(API + slug)['data']
        if force or not os.path.exists(path):
            urllib.request.urlretrieve(meta['cdnUrl'], path) if False else None
            req = urllib.request.Request(meta['cdnUrl'], headers=UA)
            with urllib.request.urlopen(req, timeout=180) as r, open(path, 'wb') as f:
                f.write(r.read())
        doc, why = check_glb(path)
        if not doc:
            problems.append((name, why))
            print('BAD  %-22s %s' % (name, why))
            continue
        pack = (meta.get('pack') or {}).get('title') or ''
        author = (meta.get('author') or {}).get('name') or '3D Assets'
        manifest.append({
            'file': name, 'used': used, 'title': meta['title'], 'pack': pack, 'author': author,
            'license': (meta.get('license') or {}).get('name') or 'CC0 1.0 Universal',
            'licenseUrl': (meta.get('license') or {}).get('url') or 'https://creativecommons.org/publicdomain/zero/1.0/',
            'page': meta['url'], 'cdn': meta['cdnUrl'],
            'triangles': (meta.get('stats') or {}).get('triangles'),
            'meshes': len(doc.get('meshes') or []), 'materials': len(doc.get('materials') or []),
            'images': len(doc.get('images') or []), 'animations': len(doc.get('animations') or []),
            'bytes': os.path.getsize(path),
        })
        print('ok   %-22s %7d B  %5s tris  %d mesh  %d mat  %d img  %s' % (
            name, os.path.getsize(path), manifest[-1]['triangles'], len(doc.get('meshes') or []),
            len(doc.get('materials') or []), len(doc.get('images') or []), meta['title']))
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1, ensure_ascii=False)
    write_licences(manifest)
    total = sum(m['bytes'] for m in manifest)
    print('\n%d models, %.1f MB%s' % (len(manifest), total / 1e6, '' if not problems else ', %d BAD' % len(problems)))
    return 1 if problems else 0

def write_licences(manifest):
    lines = ['# Third-party assets', '',
             'Everything here is released for reuse. The licences are recorded so the credits page can name them.',
             '', '## Character', '',
             '- **RobotExpressive.glb** — “RobotExpressive” by **Tomás Laulhé** (Quaternius), modified by Don McCurdy.',
             '  CC0 1.0 Universal. <https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive>',
             '  Used for the survey automaton that stands by a mine.',
             '', '## Models (`public/assets/models/`)', '',
             'All models below come from **3dassets.dev**, are **CC0 1.0 Universal** (public domain: use, change and',
             'redistribute freely, no credit required) and are downloaded as self-contained `.glb` files with their',
             'textures embedded. Provenance is also kept machine-readable in `manifest.json`, and the fetch script',
             'lives at `tools/fetch-assets.py`.', '',
             '| file | model | source pack | triangles | used for |', '| --- | --- | --- | --- | --- |']
    for m in manifest:
        lines.append('| `%s` | %s | %s | %s | %s |' % (m['file'], m['title'], m['pack'] or '—', m['triangles'], m['used']))
    lines += ['', 'Each one: <https://creativecommons.org/publicdomain/zero/1.0/> · source page in `manifest.json`.', '',
              'No attribution is required by CC0; it is given here because the work deserves it.', '']
    with open(os.path.join(ROOT, 'public', 'assets', 'LICENSES.md'), 'w') as f:
        f.write('\n'.join(lines))

if __name__ == '__main__':
    sys.exit(main())
