"""House modelling helpers. Positions are (east, south, height), in metres.
Group related parts in Blender, then join by shading method for the web.
"""

from contextlib import contextmanager
from math import cos, radians, sin, tau
from random import Random

import bmesh
import bpy
from mathutils import Matrix, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Lake at dusk")
scene.world.color = (0.085, 0.15, 0.32)
rng = Random(176)
objects = {}
lights = []
obstacles = []
windows = []
slides = {}
hinges = {}
frame = Matrix.Identity(4)
group = "Structure"


def finish(name, hex_color, metal=0, rough=0.6, emit=0):
    mat = bpy.data.materials.new(name)
    rgb = [((i / 255 + 0.055) / 1.055) ** 2.4 for i in bytes.fromhex(hex_color)]
    mat.diffuse_color = (*rgb, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    if emit:
        shader.inputs["Emission Color"].default_value = mat.diffuse_color
        shader.inputs["Emission Strength"].default_value = emit
    return mat


plaster = finish("Limewash", "efdab7")
chalk = finish("Chalk", "fff6dd")
pine = finish("Pine green", "234b49")
reed = finish("Reed", "9cafa1")
oak = finish("White oak", "c18c58")
cedar = finish("Cedar", "ab6440")
walnut = finish("Walnut", "75402a")
umber = finish("Smoked walnut", "522c21")
brass = finish("Brass", "f1b765", 0.75, 0.31)
black = finish("Cast iron", "242527", 0.38, 0.53)
stone = finish("Slate", "4c555b")
woods = [oak, cedar, walnut, umber]


def point(v):
    x, z, h = v
    return frame @ Vector((x, -z, h))


@contextmanager
def at(x=0, z=0, h=0, angle=0, name=None):
    """Local +z faces the viewer. Positive angles turn clockwise on the plan."""
    global frame, group
    old = frame, group
    frame = Matrix.Translation(point((x, z, h))) @ frame.to_3x3().to_4x4() @ Matrix.Rotation(-radians(angle), 4, "Z")
    group = name or group
    try:
        yield
    finally:
        frame, group = old


def footprint(x, z, w, d):
    corners = [point((x + i * w / 2, z + j * d / 2, 0)) for i in (-1, 1) for j in (-1, 1)]
    return [round(op(v), 4) for op in (min, max) for v in ([p.x for p in corners], [-p.y for p in corners])]


def obstacle(x, z, w, d):
    obstacles.extend(footprint(x, z, w, d))


def area(pos, target, watts, size, color=(1, 0.59, 0.31), length=None):
    data = bpy.data.lights.new(group, "AREA")
    data.energy, data.color, data.size = watts, color, size
    if length:
        data.shape, data.size_y = "RECTANGLE", length
    obj = bpy.data.objects.new(group + " light", data)
    obj.location = point(pos)
    obj.rotation_euler = (point(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)


def mesh(mode, mat):
    key = group, mode
    if key not in objects:
        objects[key] = bmesh.new(), [], []
    bm, materials, _ = objects[key]
    if mat not in materials:
        materials.append(mat)
    return bm, materials.index(mat)


def panel(mat, start, across, up, print_rect=None):
    """Quad for the light atlas with an optional print in the detail atlas."""
    origin = Vector(start)
    u, v = Vector(across), Vector(up)
    quad(mat, [origin, origin + u, origin + u + v, origin + v], print_rect)


def quad(mat, corners, print_rect=None):
    bm, index = mesh("Surface", mat)
    f = bm.faces.new([bm.verts.new(point(p)) for p in corners])
    f.material_index = index
    objects[group, "Surface"][2].append((f, mat, print_rect))


def rectangle(left, right, back, front, y):
    return [(left, front, y), (right, front, y), (right, back, y), (left, back, y)]


def rim(mat, outer, inner):
    for i in range(len(outer)):
        quad(mat, (outer[i - 1], outer[i], inner[i], inner[i - 1]))


def counter_slab(mat, bounds, bottom, height, inset):
    left, right, back, front = bounds
    if right <= left or front <= back:
        return
    base = rectangle(*bounds, bottom)
    edge = rectangle(*bounds, height - 0.005)
    top = rectangle(max(left, inset[0]), min(right, inset[1]), max(back, inset[2]), min(front, inset[3]), height)
    quad(mat, base[::-1])
    rim(mat, base, edge)
    rim(mat, edge, top)
    quad(mat, top)


def block(mat, center, size, bevel=0, *, mode=None):
    w, d, h = size
    assert min(size) > 0, (group, center, size)
    if not bevel and mode is None:
        x, z, y = [a - b / 2 for a, b in zip(center, size)]
        panel(mat, (x, z + d, y), (w, 0, 0), (0, 0, h))
        panel(mat, (x + w, z, y), (-w, 0, 0), (0, 0, h))
        panel(mat, (x, z, y), (0, d, 0), (0, 0, h))
        panel(mat, (x + w, z + d, y), (0, -d, 0), (0, 0, h))
        panel(mat, (x, z + d, y + h), (w, 0, 0), (0, -d, 0))
        panel(mat, (x, z, y), (w, 0, 0), (0, d, 0))
        return
    bm, index = mesh(mode or "Soft", mat)
    cube = bmesh.ops.create_cube(bm, size=1)["verts"]
    for v in cube:
        v.co = point(Vector(center) + Vector((v.co.x * w, -v.co.y * d, v.co.z * h)))
        for f in v.link_faces:
            f.material_index = index
    if bevel:
        bm.normal_update()
        bmesh.ops.bevel(
            bm,
            geom=list({e for v in cube for e in v.link_edges}),
            offset=min(bevel, 0.45 * min(size)),
            segments=2,
            affect="EDGES",
            material=index,
        )


def beam(mat, a, b, width, depth):
    """Rectangular timber in the local x/height plane."""
    u = Vector(b) - Vector(a)
    side = Vector((0, depth, 0))
    v = Vector((-u.z, 0, u.x)).normalized() * width
    start = Vector(a) - 0.5 * (side + v)
    for origin, s, t in [
        (start + side, u, v),
        (start + u, -u, v),
        (start, side, v),
        (start + side + u, -side, v),
        (start + v + side, u, -side),
        (start, u, side),
    ]:
        panel(mat, origin, s, t)


def rod(mat, a, b, r, n=12, top=None, *, mode="Soft"):
    bm, index = mesh(mode, mat)
    a, b = point(a), point(b)
    axis = b - a
    transform = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
    transform.translation = (a + b) / 2
    verts = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=n, radius1=r, radius2=r if top is None else top, depth=axis.length, matrix=transform
    )["verts"]
    for v in verts:
        for f in v.link_faces:
            f.material_index = index
            f.smooth = len(f.verts) == 4


def turn(mat, x, z, profile, n=20, *, stretch=1, mode="Soft"):
    """Turn a (radius, height) profile bottom to top around a vertical axis.
    Use radius zero at each end to cap it. Stretch scales its depth.
    """
    bm, index = mesh(mode, mat)
    previous = None
    for r, h in profile:
        if not r:
            ring = [bm.verts.new(point((x, z, h)))] * n
        else:
            ring = [
                bm.verts.new(point((x + r * cos(tau * i / n), z - stretch * r * sin(tau * i / n), h))) for i in range(n)
            ]
        if previous:
            for i in range(n):
                verts = dict.fromkeys([previous[i - 1], previous[i], ring[i], ring[i - 1]])
                f = bm.faces.new(list(verts))
                f.material_index = index
                f.smooth = True
        previous = ring


def globe(mat, center, radii, n=14, rings=8, *, mode="Soft"):
    """Ellipsoid with radii (east, south, vertical)."""
    x, z, h = center
    rx, rz, ry = radii
    profile = [(rx * sin(i * tau / (2 * rings)), h - ry * cos(i * tau / (2 * rings))) for i in range(rings + 1)]
    profile[-1] = (0, h + ry)
    turn(mat, x, z, profile, n, stretch=rz / rx, mode=mode)


def tube(mat, path, r, n=8, *, mode="Soft", closed=False):
    """Sweep a round profile, carrying its frame along the path."""
    bm, index = mesh(mode, mat)
    path = list(map(point, path))
    rings = []
    u = None
    for i, center in enumerate(path):
        before = path[i - 1] if i or closed else center
        after = path[(i + 1) % len(path)] if i + 1 < len(path) or closed else center
        tangent = (after - before).normalized()
        u = tangent.orthogonal().normalized() if u is None else (u - tangent * u.dot(tangent)).normalized()
        v = tangent.cross(u)
        rings.append([bm.verts.new(center + r * (u * cos(j * tau / n) + v * sin(j * tau / n))) for j in range(n)])
    for i in range(0 if closed else 1, len(rings)):
        prev, row = rings[i - 1], rings[i]
        for j in range(n):
            f = bm.faces.new((prev[j - 1], prev[j], row[j], row[j - 1]))
            f.material_index = index
            f.smooth = True
