# Builds public/assets/models/paraglider.glb in Blender (run with bpy: python tools/paraglider.blend.py out.glb).
# A basic ram-air paraglider to suit the game: an arched canopy of alternating amber / cream cells with teal tips,
# a darker underside, suspension lines in three rows running down to two risers, and a simple seat harness.
# Origin = between the two carabiners (the pilot's shoulders); +y up; the leading edge faces +z in glTF.
import sys
import math
import bpy
import bmesh

OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else 'paraglider.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, rgb, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    b.inputs['Roughness'].default_value = rough
    return m

def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))

AMBER, CREAM, TEAL = mat('amber', hexrgb('F2B53C')), mat('cream', hexrgb('F2EEE4')), mat('teal', hexrgb('3FC1A8'))
UNDER = mat('under', hexrgb('C98F2E'))
LINE = mat('line', hexrgb('3A3D44'), 0.6)
STRAP = mat('strap', hexrgb('2A2D33'), 0.7)
SEAT = mat('seat', hexrgb('3FC1A8'), 0.7)

# ---------------------------------------------------------------- canopy
# Blender is z-up; the glTF exporter maps Blender (x, y, z) to glTF (x, z, -y), so the leading edge is at -y here.
R, H, TH = 4.2, 5.0, math.radians(60)  # arc radius, apex height above the carabiners, half arc angle
NS, NC = 26, 10                          # span stations (cells), chord stations
CZ = H - R                               # arc centre height

def chord_at(s):  # s in [-1, 1] along the span: elliptical planform
    return 1.95 * math.sqrt(max(0.0, 1 - 0.72 * s * s))

def thick(u):  # NACA-ish half thickness, as a fraction of chord
    return 5 * 0.14 * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4)

def camber(u):
    return 0.045 * (1 - (2 * u - 1) ** 2)

bm = bmesh.new()
top, bot = [], []
for i in range(NS + 1):
    s = -1 + 2 * i / NS
    th = s * TH
    nx, nz = math.sin(th), math.cos(th)          # outward normal of the arc
    cx, cz = R * nx, CZ + R * nz
    c = chord_at(s)
    sweep = 0.18 * s * s                          # tips sit a little aft
    rt, rb = [], []
    for j in range(NC + 1):
        u = (j / NC) ** 1.6                       # denser toward the leading edge
        y = -c * 0.5 + u * c + sweep
        t, cm = thick(u) * c, camber(u) * c
        rt.append(bm.verts.new((cx + nx * (cm + t), y, cz + nz * (cm + t))))
        rb.append(bm.verts.new((cx + nx * (cm - t * 0.55), y, cz + nz * (cm - t * 0.55))))
    top.append(rt); bot.append(rb)

faces_top, faces_bot = [], []
for i in range(NS):
    m_top = 2 if i in (0, 1, NS - 2, NS - 1) else (0 if (i // 2) % 2 == 0 else 1)
    for j in range(NC):
        f = bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]))
        f.material_index = m_top
        g = bm.faces.new((bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j], bot[i][j]))
        g.material_index = 3
# wingtip caps
for i, flip in ((0, False), (NS, True)):
    ring = top[i] + list(reversed(bot[i]))
    f = bm.faces.new(list(reversed(ring)) if flip else ring)
    f.material_index = 2
# the leading edge stays open (the cell mouths), the trailing edge closes on itself
bmesh.ops.remove_doubles(bm, verts=[v for row in top for v in row[-1:]] + [v for row in bot for v in row[-1:]], dist=0.02)
me = bpy.data.meshes.new('canopy')
bm.to_mesh(me)
bm.free()
canopy = bpy.data.objects.new('canopy', me)
for m in (AMBER, CREAM, TEAL, UNDER):
    me.materials.append(m)
bpy.context.collection.objects.link(canopy)
for p in me.polygons:
    p.use_smooth = True

# ---------------------------------------------------------------- lines and risers
RISER_TOP = 0.42
def bottom_point(s, u):
    th = s * TH
    nx, nz = math.sin(th), math.cos(th)
    c = chord_at(s)
    y = -c * 0.5 + u * c + 0.18 * s * s
    t = thick(u) * c * 0.55
    return (R * nx + nx * -t, y, CZ + R * nz + nz * -t)

def cyl(bm, a, b, r=0.009, sides=5):
    ax, ay, az = a; bx, by, bz = b
    dx, dy, dz = bx - ax, by - ay, bz - az
    L = math.sqrt(dx * dx + dy * dy + dz * dz)
    res = bmesh.ops.create_cone(bm, cap_ends=False, segments=sides, radius1=r, radius2=r, depth=L)
    v = res['verts']
    # orient the z-aligned cone along a→b
    import mathutils
    q = mathutils.Vector((0, 0, 1)).rotation_difference(mathutils.Vector((dx, dy, dz)).normalized())
    bmesh.ops.rotate(bm, verts=v, cent=(0, 0, 0), matrix=q.to_matrix())
    bmesh.ops.translate(bm, verts=v, vec=((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2))

bm = bmesh.new()
for side in (-1, 1):
    riser = (side * 0.21, 0.0, RISER_TOP)
    cyl(bm, (side * 0.2, 0.0, 0.0), riser, r=0.018, sides=6)  # the riser strap itself
    for k in range(5):                                            # five line attachment spans per side
        s = side * (0.12 + k * 0.2)
        for u in (0.12, 0.42, 0.74):                              # A, B and C rows
            cyl(bm, riser, bottom_point(s, u))
me = bpy.data.meshes.new('lines'); bm.to_mesh(me); bm.free()
lines = bpy.data.objects.new('lines', me); me.materials.append(LINE)
bpy.context.collection.objects.link(lines)

# brake toggles hanging off the rear risers, where the pilot's hands are
bm = bmesh.new()
for side in (-1, 1):
    bmesh.ops.create_cube(bm, size=1.0)
v = bm.verts[:]
for k, vert in enumerate(v):
    side = -1 if k < 8 else 1
    vert.co.x = vert.co.x * 0.035 + side * 0.24
    vert.co.y = vert.co.y * 0.035 + 0.06
    vert.co.z = vert.co.z * 0.11 + 0.3
me = bpy.data.meshes.new('toggles'); bm.to_mesh(me); bm.free()
toggles = bpy.data.objects.new('toggles', me); me.materials.append(STRAP)
bpy.context.collection.objects.link(toggles)

# ---------------------------------------------------------------- harness: shoulder straps down to a seat board
bm = bmesh.new()
for side in (-1, 1):
    cyl(bm, (side * 0.2, 0.0, 0.0), (side * 0.17, 0.12, -0.55), r=0.022, sides=6)   # straps down the back
seat = bmesh.ops.create_cube(bm, size=1.0)['verts']
for vert in seat:
    vert.co.x *= 0.42; vert.co.y *= 0.36; vert.co.z *= 0.06
    vert.co.y += 0.02; vert.co.z += -0.62
back = bmesh.ops.create_cube(bm, size=1.0)['verts']
for vert in back:
    vert.co.x *= 0.4; vert.co.y *= 0.07; vert.co.z *= 0.42
    vert.co.y += 0.2; vert.co.z += -0.4
me = bpy.data.meshes.new('harness'); bm.to_mesh(me); bm.free()
harness = bpy.data.objects.new('harness', me)
me.materials.append(SEAT)
bpy.context.collection.objects.link(harness)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('wrote', OUT)
