import os
import sys
from itertools import pairwise
from math import cos, pi, radians, sin, tau
from pathlib import Path
from random import Random

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from curtains import TIE_BOTTOM, TIE_HALF_WIDTH, TIE_HEIGHT, TIE_TUBE, drape

root = Path(__file__).resolve().parents[1]
dest = root / "public" / "models"
rng = Random(21)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Blue hour")
scene.world.color = (0.085, 0.16, 0.36)
geometry = {}
surfaces = []
glows = []
obstacles = []
steam = []
opening_half_width = 1.26
casing_edge = 1.38
desk_y = 5.04


def material(name, color, metal=0, rough=0.55, emit=0):
    mat = bpy.data.materials.new(name)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    rgba = [c / 255 for c in bytes.fromhex(color)]
    rgba = [((v + 0.055) / 1.055) ** 2.4 for v in rgba] + [1]
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    if emit:
        shader.inputs["Emission Color"].default_value = rgba
        shader.inputs["Emission Strength"].default_value = emit
    mat.diffuse_color = rgba
    return mat


plaster = material("Peacock plaster", "406368")
walnut = material("Walnut", "794629")
oak = material("Honey oak", "bf8150")
teak = material("Teak", "a06542")
wood = (walnut, oak, teak, material("Elm", "ae724e"), material("Chestnut", "955734"))
green = material("Enamel", "20484a")
velvet = material("Velvet", "266664", rough=0.93)
linen = material("Flax", "ebc891", rough=0.9)
clay = material("Terracotta", "b45739")
rust = material("Russet", "a93f26", rough=0.88)
curtain_cloth = material("Curtain", "923e2a", rough=0.92)
gold = material("Saffron", "eda341")
canvas = material("Cotton", "fff9ef")
relief = material("California relief", "fff9ef", rough=0.8)
graphite = material("Graphite", "343940")
black = material("Anodized", "20252b", 0.48, 0.36)
rubber = material("Rubber", "121419")
steel = material("Steel", "999ba5", 0.7, 0.48)
silver = material("Alloy", "d2d5dc", 0.76, 0.26)
brass = material("Brass", "f1b965", 0.72, 0.32)
bronze = material("Bronze", "ad6b36", 0.63, 0.38)
paper = material("Vellum", "ecdaba")
glass = material("Lens", "244768", 0.82, 0.12)
ivory = material("Porcelain", "fff6dd", 0.08, 0.26)
celadon = material("Celadon", "63b4a5", 0.16, 0.22)
maple = material("Maple", "e2a659")
rosewood = material("Rosewood", "793426", 0.05, 0.35)
persimmon = material("Persimmon", "ff541c")
warm = material("Filament", "ffaf55", emit=2.2)
opal = material("Opaline", "ffc28e", emit=1.49)
display = material("Fringes", "42100b", emit=1)
screen = material("Readout", "102127", emit=1)
leaves = [material("Jade", "346039"), material("Sage", "708c39"), material("Myrtle", "214836")]
amber = (1, 0.48, 0.22)
honey = (1, 0.65, 0.38)
night = (0.21, 0.43, 1)


def mesh(mat):
    if mat not in geometry:
        geometry[mat] = bmesh.new()
    return geometry[mat]


def block(mat, center, size, bevel=0, bake=False, angle=0):
    bm = mesh(mat)
    verts = bmesh.ops.create_cube(bm, size=1)["verts"]
    for v in verts:
        x, y, z = (a * b for a, b in zip(v.co, size))
        v.co = Vector(center) + Vector(
            (x * cos(angle) - y * sin(angle), y * cos(angle) + x * sin(angle), z)
        )
    if bevel:
        # Bevel needs the rotated face normals to cut inward at each corner.
        bm.normal_update()
        bmesh.ops.bevel(
            bm,
            geom=list({e for v in verts for e in v.link_edges}),
            offset=min(bevel, min(size) * 0.45),
            segments=2,
            affect="EDGES",
        )
    elif bake:
        for face in dict.fromkeys(f for v in verts for f in v.link_faces):
            surfaces.append((mat, face, None))


def slab(mat, x, y, z, w, d, h):
    block(mat, (x, y, z), (w, d, h), bake=True)


def shaft(mat, a, b, r, sides=16, top=None):
    bm = mesh(mat)
    a, b = Vector(a), Vector(b)
    axis = b - a
    rot = axis.to_track_quat("Z", "Y")
    verts = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=sides, radius1=r, radius2=r if top is None else top, depth=axis.length
    )["verts"]
    for v in verts:
        v.co = (a + b) / 2 + rot @ v.co
    return verts


def post(mat, x, y, bottom, height, r, sides=16):
    shaft(mat, (x, y, bottom), (x, y, bottom + height), r, sides)


def torus(mat, center, radius, tube, vertical=False, count=36, tilt=None, arc=None):
    bm = mesh(mat)
    start, end = arc or (0, 2 * pi)
    loops = []
    for i in range(count):
        ring = []
        for j in range(6):
            a, b = start + (end - start) * i / (count - 1 if arc else count), 2 * pi * j / 6
            r = radius + tube * cos(b)
            x, y, z = r * cos(a), r * sin(a), tube * sin(b)
            offset = Vector((x, -z, y) if vertical else (x, y, z))
            if tilt:
                offset.rotate(tilt)
            ring.append(bm.verts.new(Vector(center) + offset))
        loops.append(ring)
    for i, row in enumerate(loops[1:] if arc else loops):
        prev = loops[i] if arc else loops[i - 1]
        for j in range(6):
            bm.faces.new((prev[j - 1], row[j - 1], row[j], prev[j]))


def light(pos, target, power, color, width, length=None):
    data = bpy.data.lights.new("Softbox", "AREA")
    data.energy, data.color, data.size = power, color, width
    if length:
        data.shape, data.size_y = "RECTANGLE", length
    obj = bpy.data.objects.new("Softbox", data)
    obj.location = pos
    obj.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)


def obstacle(x, y, w, d):
    bounds = [x - w / 2, -y - d / 2, x + w / 2, -y + d / 2]
    obstacles.append(bounds)
    return bounds


def panel(mat, origin, across, up, print_rect=None):
    """One-sided surface, with optional print coordinates in finishes.webp."""
    bm = mesh(mat)
    o, u, v = map(Vector, (origin, across, up))
    face = bm.faces.new([bm.verts.new(p) for p in (o, o + u, o + u + v, o + v)])
    surfaces.append((mat, face, print_rect))


def mounted_print(mat, origin, across, up, print_rect, depth):
    panel(mat, origin, across, up, print_rect)
    o, u, v = map(Vector, (origin, across, up))
    back = v.cross(u).normalized() * depth
    for a, b in pairwise((o, o + u, o + u + v, o + v, o)):
        panel(graphite, a, back, b - a)


def globe(mat, center, r, rings=10, sides=20, transform=None):
    bm = mesh(mat)
    verts = bmesh.ops.create_uvsphere(bm, u_segments=sides, v_segments=rings, radius=r)["verts"]
    for v in verts:
        if transform is not None:
            v.co = transform @ v.co
        v.co += Vector(center)
        for face in v.link_faces:
            face.smooth = True


def lamp(x, y, z, r, power):
    globe(opal, (x, y, z), r)
    glows.append([x, z, -y, r])
    for side in (-1, 1):
        light((x, y, z + side * (r + 0.015)), (x, y, z + side), power, amber, 1.9 * r)


# World-space bounds. End the walls at the hall, leaving the leaves to the runtime.
wall_obstacles = [
    [-6.3, -6.5, -5.9, 6.08],
    [5.9, -6.5, 6.3, 6.08],
    [-6.5, -6.3, 6.5, -5.9],
    [-6.5, 5.9, -1.22, 6.08],
    [1.22, 5.9, 6.5, 6.08],
]


NORTH_JAMBS = (-3, -0.8, 1.4, 3.6, 5.8)
EAST_JAMBS = (-1.5, 0.325, 2.15, 3.975, 5.8)


def architecture():
    # Lay individual boards so the seams follow the staggered joints.
    block(rubber, (0, 0, -0.054), (12, 12, 0.1))
    for i in range(48):
        x = -6
        while x < 5.99:
            w = min(6 - x, rng.uniform(1.1 if x == -6 else 2.4, 4.3))
            panel(rng.choice(wood[1:]), (x, i * 0.25 - 6, 0), (w - 0.005, 0, 0), (0, 0.245, 0))
            x += w
    panel(teak, (-6, 6, 4.66), (12, 0, 0), (0, -12, 0))
    for i in range(25):
        block(walnut, (-6 + i * 0.5, 0, 4.65), (0.018, 12, 0.03))
    for y in (-5.67, -3, 0, 3, 5.67):
        slab(walnut, 0, y, 4.49, 12, 0.23, 0.32)
        slab(teak, 0, y, 4.325, 12, 0.29, 0.055)
    obstacles.extend(wall_obstacles)
    for side in (-1, 1):
        slab(walnut, side * 4.7, 0, 4.46, 0.21, 12, 0.39)
        for y in (-4.4, -1.5, 1.5, 4.4):
            light((side * 4.3, y, 4.04), (side * 4.8, y, 4.69), 33, amber, 0.45, 2.1)

    # Leave the entrance open between the jambs and below the lintel.
    for right, left in ((5.91, opening_half_width), (-opening_half_width, -5.91)):
        panel(plaster, (right, -5.91, 0), (left - right, 0, 0), (0, 0, 4.66))
    panel(plaster, (opening_half_width, -5.91, 3.14), (-2 * opening_half_width, 0, 0), (0, 0, 1.52))
    panel(plaster, (-5.91, -6, 0), (0, 12, 0), (0, 0, 4.66))
    panel(plaster, (-6, 5.91, 0), (3, 0, 0), (0, 0, 4.66))
    panel(plaster, (5.91, -1.5, 0), (0, -4.5, 0), (0, 0, 4.66))
    # Butt the boards together vertically and at the corners to avoid coplanar faces.
    for bottom, top, m in (
        (0, 0.195, teak),
        (0.195, 0.845, walnut),
        (0.845, 0.915, oak),
        (4.04, 4.36, walnut),
    ):
        z, h = (bottom + top) / 2, top - bottom
        if bottom >= 4:
            slab(m, 0, -5.86, z, 2 * 5.79, 0.14, h)
            # Above the California map, fit the trim between the side board and first window post.
            left, right = -5.79, -3 - 0.15 / 2
            slab(m, (left + right) / 2, 5.86, z, right - left, 0.14, h)
        else:
            for side in (-1, 1):
                x = side * (5.79 + casing_edge) / 2
                slab(m, x, -5.86, z, 5.79 - casing_edge, 0.14, h)
        slab(m, -5.86, 0, z, 0.14, 11.8, h)
        slab(m, 5.86, -3.7, z, 0.14, 4.45, h)
    for i in range(25):
        x = -5.76 + i * 0.48
        if abs(x) > casing_edge:
            block(teak, (x, -5.779, 0.5), (0.04, 0.04, 0.68))
        block(teak, (-5.779, -5.76 + i * 0.48, 0.5), (0.04, 0.04, 0.68))
    for x in NORTH_JAMBS:
        slab(walnut, x, 5.85, 2.3, 0.15, 0.26, 4.6)
        block(bronze, (x, 5.71, 2.3), (0.029, 0.023, 4.6))
    for y in EAST_JAMBS:
        slab(walnut, 5.85, y, 2.3, 0.26, 0.15, 4.6)
        block(bronze, (5.71, y, 2.3), (0.023, 0.029, 4.6))
    corner = 5.85 - 0.26 / 2
    for left, right in pairwise(NORTH_JAMBS):
        for x in (left + 0.084, min(right - 0.075, corner) - 0.009):
            block(oak, (x, 5.837, 2.3125), (0.018, 0.026, 3.315))
    for left, right in pairwise(EAST_JAMBS):
        for y in (left + 0.084, min(right - 0.075, corner) - 0.009):
            block(oak, (5.837, y, 2.3125), (0.026, 0.018, 3.315))
    for z, h, m in ((0.3, 0.6, walnut), (4.315, 0.69, walnut), (0.61, 0.09, oak)):
        d = 0.49 if z == 0.61 else 0.23
        slab(m, 1.46, 5.83, z, 8.97, d, h)
        slab(m, 5.83, 2.1, z, d, 7.34, h)
    light((1.4, 6.18, 2.3), (0, 0, 0.5), 1060, night, 8, 3)
    light((6.18, 2.4, 2.4), (0, 2, 0.3), 750, night, 6, 2.7)
    cloth = drape()
    curtain(cloth, -2.92, 5.45, False, jamb=(-3, 5.74), behind_desk=True)
    # Leave room for the two perpendicular curtains to flare at the corner.
    curtain(cloth, 4.9, 5.45, False, jamb=(5.735, 5.8))
    curtain(cloth, 5.46, -1.51, True, jamb=(5.74, -1.5))
    curtain(cloth, 5.46, 4.9, True, jamb=(5.8, 5.735))


def curtain(cloth, x, y, side, *, jamb, behind_desk=False):
    def at(u, v, z):
        return (x + v, y + u, z) if side else (x + u, y + v, z)

    obstacle(x, y, 0.3 if side else 0.76, 0.76 if side else 0.3)
    points, faces = cloth
    bm = mesh(curtain_cloth)
    verts = []
    for u, v, z in points:
        if behind_desk and z < TIE_BOTTOM:
            t = min(1, (TIE_BOTTOM - z) / (TIE_BOTTOM - 1.1))
            v += (desk_y + 0.52 - y - v) * t * t * (3 - 2 * t)
        verts.append(bm.verts.new(at(u, v, z)))
    for indices in faces:
        face = bm.faces.new([verts[i] for i in indices])
        if side:
            face.normal_flip()
        face.smooth = True

    top = max(z for _, _, z in points)
    edge = sorted((u, v) for u, v, z in points if z == top)
    rod = top + 0.078
    shaft(bronze, at(-0.515, 0, rod), at(0.515, 0, rod), 0.018)
    first_jamb = EAST_JAMBS[0] - y if side else NORTH_JAMBS[0] - x
    for u in (max(-0.4, first_jamb), 0.4):
        shaft(bronze, at(u, 0, rod), at(u, 0.28, rod), 0.013)
    for (a, va), (b, vb) in pairwise(edge):
        if (va < 0) != (vb < 0):
            u = a + (b - a) * va / (va - vb)
            shaft(brass, at(u, 0, top - 0.009), at(u, 0, rod), 0.009, 10)

    radius = TIE_HALF_WIDTH + 0.0006 + TIE_TUBE
    center = Vector((x, y, TIE_HEIGHT))
    mount = Vector((*jamb, TIE_HEIGHT))
    torus(brass, center, radius, TIE_TUBE)
    shaft(bronze, center + (mount - center).normalized() * radius, mount, 0.016)


def chandelier():
    # Brass orbits and opal planets, suspended clear of the view out the windows.
    post(bronze, 0, 0, 4.2, 0.11, 0.36, 48)
    post(brass, 0, 0, 3.48, 0.72, 0.038)
    post(bronze, 0, 0, 3.39, 0.14, 0.12)
    for i in range(3):
        a = i * 2 * pi / 3
        x, y = 1.85 * cos(a), 1.85 * sin(a)
        shaft(brass, (0, 0, 3.46), (x, y, 3.46), 0.019)
        post(black, x, y, 3.46, 1.2, 0.009, 8)
        post(brass, x, y, 3.41, 0.14, 0.043)
    for r, z, t, m in [
        (1.85, 3.46, 0.041, bronze),
        (1.85, 3.421, 0.012, brass),
        (1.85, 3.53, 0.012, brass),
        (0.99, 3.46, 0.022, brass),
    ]:
        torus(m, (0, 0, z), r, t, count=96)
    for i in range(6):
        a = i * pi / 3 - 0.16
        x, y = 1.85 * cos(a), 1.85 * sin(a)
        r = 0.126 if i % 2 else 0.153
        z = 3.225 if i % 2 else 3.094
        post(brass, x, y, z, 3.46 - z, 0.016, 10)
        post(bronze, x, y, z + r * 0.85, 0.064, r * 0.46)
        post(brass, x, y, z - r - 0.024, 0.04, 0.024, 10)
        lamp(x, y, z, r, 23)
    lamp(0, 0, 3.16, 0.265, 55)
    torus(bronze, (0, 0, 3.16), 0.265, 0.008, count=48)
    post(brass, 0, 0, 2.864, 0.051, 0.045)
    post(brass, 0, 0, 3.375, 0.071, 0.15)
    light((0, 0, 2.79), (0, 0, 1), 172, (1, 0.84, 0.67), 3.4, 1.7)


def rug():
    panel(canvas, (-3.38, -2.34, 0.012), (6.76, 0, 0), (0, 4.68, 0), (9, 553, 1246, 862))
    bm = mesh(rust)
    corners = [Vector((x, y)) for x, y in [(-3.38, -2.34), (3.38, -2.34), (3.38, 2.34), (-3.38, 2.34)]]
    binding = []
    for i, start in enumerate(corners):
        count = 58 if i % 2 == 0 else 40
        for j in range(count):
            x, y = start.lerp(corners[(i + 1) % 4], j / count)
            width = rng.uniform(0.008, 0.012)
            top = bm.verts.new((x, y, 0.012))
            foot = bm.verts.new((x + width * x / 3.38, y + width * y / 2.34, 0))
            binding.append((top, foot))
    for (a, b), (c, d) in pairwise(binding + binding[:1]):
        bm.faces.new((a, b, d, c))


def bench():
    # Same 48 x 24 grid and origin as the editor, at four times actual size.
    bounds = obstacle(0.05, 0.05, 4.8, 2.4)
    for x in (-1.79, 1.89):
        for y in (-0.79, 0.89):
            for z, h, r, mat in [
                (0, 0.08, 0.24, rubber),
                (0.08, 0.58, 0.21, green),
                (0.09, 0.045, 0.22, bronze),
                (0.57, 0.065, 0.223, bronze),
                (0.66, 0.03, 0.22, brass),
                (0.69, 0.105, 0.176, steel),
            ]:
                post(mat, x, y, z, h, r, 28)
            for z in (0.18, 0.23, 0.51):
                post(brass, x, y, z, 0.012, 0.214, 28)
        slab(walnut, x, 0.05, 0.39, 0.22, 1.57, 0.3)
    slab(green, 0.05, 0.05, 0.71, 4.62, 2.25, 0.09)
    slab(walnut, 0.05, 0.05, 0.85, 4.79, 2.39, 0.2)
    # The tapped-hole shader works in local millimeters, centered on the plate.
    plate = steel.copy()
    block(plate, (0, 0, -9.75), (1200, 600, 19.5), 4)
    board = make_object("Breadboard", geometry.pop(plate), [plate])
    board.location = (0.05, 0.05, 1.005)
    board.scale = (0.004,) * 3
    board["tapGrid"] = {"pitch": 25, "radius": 3, "top": 0}
    for side in (-1, 1):
        x, y = 0.05 + side * 2.4, 0.05 + side * 1.2
        # Run the long rails through the corners and fit the end rails between them.
        for mat, z, depth, height in [(bronze, 0.758, 0.018, 0.026), (brass, 0.916, 0.016, 0.009)]:
            block(mat, (0.05, y, z), (4.8 + depth, depth, height))
            block(mat, (x, 0.05, z), (depth, 2.4 - depth, height))
        for i in range(15):
            along = 0.05 + (i - 7) * 0.33
            shaft(brass, (along, y - 0.009, 0.84), (along, y + 0.009, 0.84), 0.012, 8)
        for i in range(8):
            along = 0.05 + (i - 3.5) * 0.32
            shaft(brass, (x - 0.009, along, 0.84), (x + 0.009, along, 0.84), 0.012, 8)
    return bounds


def rounded_rect(w, h, radius, segments):
    for corner, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(segments + 1):
            a = (corner + i / segments) * pi / 2
            yield sx * (w / 2 - radius) + radius * cos(a), sy * (h / 2 - radius) + radius * sin(a)


def join_rings(bm, inner, outer, *, smooth=False):
    for i in range(len(inner)):
        bm.faces.new((inner[i - 1], outer[i - 1], outer[i], inner[i])).smooth = smooth


def rounded_plate(mat, x, y, w, d, profile, radius=0.012, segments=3):
    bm = mesh(mat)
    prev = None
    for inset, z in profile:
        outline = rounded_rect(w - 2 * inset, d - 2 * inset, radius, segments)
        ring = [bm.verts.new((x + dx, y + dy, z)) for dx, dy in outline]
        if prev is None:
            bm.faces.new(ring)
        else:
            join_rings(bm, prev, ring)
        prev = ring


def monitor():
    rounded_plate(black, -2, desk_y + 0.08, 0.48, 0.26, ((0.008, 0.951), (0, 0.943), (0, 0.925)))
    post(steel, -2, desk_y + 0.11, 0.95, 0.56, 0.034)

    bm = mesh(black)
    glass = mesh(screen)
    rim = [(-2 + x, desk_y + 0.016, 1.57 + z) for x, z in rounded_rect(1.44, 0.81, 0.005, 3)]
    glass.faces.new([glass.verts.new(p) for p in rim])
    prev = [bm.verts.new(p) for p in rim]
    for depth, w, h, z, radius in (
        (0.016, 1.464, 0.846, 1.564, 0.017),
        (0.020, 1.472, 0.854, 1.564, 0.021),
        (0.048, 1.472, 0.854, 1.564, 0.021),
        (0.056, 1.456, 0.838, 1.564, 0.018),
        (0.094, 0.84, 0.46, 1.54, 0.06),
        (0.122, 0.38, 0.26, 1.54, 0.04),
    ):
        ring = [bm.verts.new((-2 + dx, desk_y + depth, z + dz)) for dx, dz in rounded_rect(w, h, radius, 3)]
        join_rings(bm, prev, ring)
        prev = ring
    bm.faces.new(prev[::-1])


def place_prop(build, position, degrees, *, scale=1):
    existing = {v for bm in geometry.values() for v in bm.verts}
    build()
    transform = Matrix.Translation(position) @ Matrix.Rotation(radians(degrees), 4, "Z") @ Matrix.Scale(scale, 4)
    for bm in geometry.values():
        verts = [v for v in bm.verts if v not in existing]
        if verts:
            bmesh.ops.transform(bm, matrix=transform, verts=verts)


def keyboard():
    ansi_60_rows = (
        [1] * 13 + [2],
        [1.5] + [1] * 12 + [1.5],
        [1.75] + [1] * 11 + [2.25],
        [2.25] + [1] * 10 + [2.75],
        [1.25] * 3 + [6.25] + [1.25] * 4,
    )
    pitch = 0.01905
    case = ((0.003, 0.944), (0, 0.941), (0, 0.929), (0.003, 0.925))
    rounded_plate(black, 0, 0, 15 * pitch + 0.008, 5 * pitch + 0.008, case, radius=0.005)
    keycap = ((0.003, 0.957), (0.002, 0.956), (0.0008, 0.943))
    for row, widths in enumerate(ansi_60_rows):
        y = (2 - row) * pitch
        left = -7.5 * pitch
        for units in widths:
            w = units * pitch
            x = left + w / 2
            left += w
            mat = paper if units in (1, 6.25) else steel
            rounded_plate(mat, x, y, w, pitch, keycap, radius=0.002, segments=1)


def mouse():
    rounded_plate(black, 0, 0, 0.06, 0.104, ((0, 0.934), (0.002, 0.925)), radius=0.027)
    bm = mesh(paper)
    prev = None
    for w, d, offset, z in (
        (0.02, 0.032, -0.014, 0.966),
        (0.046, 0.068, -0.011, 0.961),
        (0.061, 0.095, -0.005, 0.95),
        (0.064, 0.11, 0, 0.936),
        (0.058, 0.102, 0, 0.934),
    ):
        outline = rounded_rect(w, d, w * 0.46, 5)
        ring = [bm.verts.new((dx, offset + dy, z)) for dx, dy in outline]
        if prev is None:
            bm.faces.new(ring).smooth = True
        else:
            join_rings(bm, prev, ring, smooth=True)
        prev = ring
    shaft(black, (0, 0.023, 0.961), (0, 0.0425, 0.95), 0.001, 8)
    shaft(black, (0, 0.0425, 0.95), (0, 0.055, 0.936), 0.001, 8)
    shaft(black, (-0.004, 0.018, 0.959), (0.004, 0.018, 0.959), 0.01)


def workstation():
    for x in [-0.1, 0.65]:
        post(black, x, desk_y + 0.17, 0.94, 0.61, 0.046)
        block(black, (x, desk_y + 0.17, 0.95), (0.22, 0.28, 0.05), 0.01)
    for mat, y, r in [
        (black, 0.76, 0.586),
        (steel, 0.62, 0.556),
        (black, 0.616, 0.54),
        (brass, 0.596, 0.491),
        (rubber, 0.58, 0.48),
        (display, 0.565, 0.45),
    ]:
        y += desk_y - 0.55
        depth = 0.3 if r == 0.586 else 0.028
        shaft(mat, (0.275, y + depth / 2, 1.91), (0.275, y - depth / 2, 1.91), r, 96)
    for i in range(48):
        a = i * pi / 24
        x, z = 0.275 + 0.515 * cos(a), 1.91 + 0.515 * sin(a)
        shaft(silver, (x, desk_y + 0.053, z), (x, desk_y + 0.039, z), 0.015 if i % 4 == 0 else 0.005, 8)
    light((0.28, desk_y - 0.09, 1.91), (0.28, desk_y - 0.98, 1), 30, (1, 0.012, 0.003), 0.8)

    slab(oak, -2, desk_y, 0.88, 5.8, 1, 0.09)
    post(brass, -1.1, desk_y, 0.925, 0.005, 0.036, 20)
    post(ivory, -1.1, desk_y, 0.93, 0.002, 0.026, 20)
    for side in (-1, 1):
        block(black, (-1.1 + side * 0.0065, desk_y + 0.005, 0.932), (0.003, 0.01, 0.002))
    post(black, -1.1, desk_y - 0.007, 0.932, 0.001, 0.003, 8)
    obstacle(-2, desk_y, 5.8, 1.03)
    for x in [-4.43, -3.47, -0.61, 0.36]:
        block(walnut, (x, desk_y + 0.07, 0.02), (0.83, 0.74, 0.04))
        slab(walnut, x, desk_y + 0.05, 0.45, 0.91, 0.84, 0.82)
        for j in range(4):
            z = 0.17 + 0.19 * j
            block(walnut, (x, desk_y - 0.37, z), (0.84, 0.03, 0.14))
            slab(green, x, desk_y - 0.4, z, 0.885, 0.045, 0.174)
            block(brass, (x, desk_y - 0.44, z + 0.035), (0.31, 0.052, 0.018))

    monitor()
    place_prop(keyboard, (-2.035, desk_y - 0.35, 0), -5)
    place_prop(mouse, (-1.79, desk_y - 0.33, 0), 12)
    light((-2, desk_y - 0.04, 1.48), (-2, desk_y - 0.52, 0.87), 18, (0.26, 0.59, 1), 0.9)

    stool_y = desk_y - 0.79
    post(black, -2, stool_y, 0.03, 0.43, 0.05)
    post(steel, -2, stool_y, 0.46, 0.15, 0.032)
    footrest = Vector((-2, stool_y, 0.282))
    ring_radius = 0.22
    post(bronze, -2, stool_y, 0.26, 0.044, 0.066, 24)
    torus(brass, footrest, ring_radius, 0.015)
    for i in range(5):
        a = i * pi * 0.4
        radial = Vector((cos(a), sin(a), 0))
        shaft(brass, footrest + radial * 0.055, footrest + radial * ring_radius, 0.01)
        x, y, _ = footrest + radial * 0.31
        shaft(steel, (-2, stool_y, 0.15), (x, y, 0.07), 0.026)
        post(rubber, x, y, 0, 0.08, 0.047)
    post(black, -2, stool_y, 0.61, 0.018, 0.145, 32)
    post(clay, -2, stool_y, 0.628, 0.062, 0.205, 48)
    obstacle(-2, stool_y, 0.72, 0.72)


def telescope():
    lacquer = material("Ivory lacquer", "ecdaba", 0.08, 0.29)
    obstacle(4.1, 3, 1.55, 1.55)
    pivot = Vector((4.1, 3, 1.78))
    vertical = Vector((0, 0, 1))
    # Aim between the east mullions. All optical stations run toward the sky.
    axis = Vector((1, -0.19, 0.55)).normalized()
    side = vertical.cross(axis).normalized()
    up = axis.cross(side)
    forward = side.cross(vertical)
    floor = pivot - vertical * pivot.z

    def at(station, lateral=0, height=0):
        return pivot + axis * station + side * lateral + up * height

    def turn(mat, profile, origin=pivot, direction=axis, sides=36):
        """Revolve (station, radius) pairs. Reverse the path for a bore."""
        bm = mesh(mat)
        u = direction.orthogonal().normalized()
        v = direction.cross(u)
        circle = [u * cos(i * 2 * pi / sides) + v * sin(i * 2 * pi / sides) for i in range(sides)]
        rings = [
            [bm.verts.new(origin + direction * s + r * d) for d in circle]
            for s, r in profile
        ]
        for (a, b), ((s, _), (t, _)) in zip(pairwise(rings), pairwise(profile)):
            for i in range(sides):
                face = bm.faces.new((a[i - 1], a[i], b[i], b[i - 1]))
                face.smooth = s != t

    def rail(mat, start, end, across, width, depth, bevel=0.005):
        bm = mesh(mat)
        along = (end - start).normalized()
        normal = along.cross(across)
        verts = bmesh.ops.create_cube(bm, size=1)["verts"]
        for vertex in verts:
            x, y, z = vertex.co
            vertex.co = start.lerp(end, z + 0.5) + across * (x * width) + normal * (y * depth)
        for face in {f for vertex in verts for f in vertex.link_faces}:
            face.normal_update()
        bmesh.ops.bevel(
            bm, geom=list({e for vertex in verts for e in vertex.link_edges}),
            offset=bevel, segments=1, affect="EDGES",
        )

    turn(lacquer, [(-0.56, 0.114), (-0.55, 0.121), (0.53, 0.121), (0.54, 0.125)])
    turn(bronze, [(0.49, 0.12), (0.5, 0.129), (0.532, 0.129), (0.557, 0.147)])
    turn(brass, [(0.545, 0.138), (0.55, 0.151), (0.582, 0.151), (0.586, 0.147)])
    turn(lacquer, [(0.582, 0.147), (0.801, 0.147)])
    turn(brass, [(0.784, 0.146), (0.787, 0.151), (0.805, 0.151), (0.81, 0.148),
                 (0.81, 0.138), (0.806, 0.135)])
    turn(black, [(0.806, 0.135), (0.602, 0.135), (0.602, 0.117), (0.593, 0.113)])
    turn(glass, [(0.592, 0.115), (0.599, 0.09), (0.604, 0.06), (0.607, 0.025)])
    shaft(glass, at(0.59), at(0.607), 0.025, 36)
    turn(rubber, [(0.795, 0.151), (0.795, 0.156), (0.814, 0.156), (0.818, 0.152),
                  (0.818, 0.139), (0.815, 0.136)])
    shaft(rubber, at(0.809), at(0.815), 0.14, 36)
    for s in (-0.497, 0.46):
        turn(brass, [(s, 0.12), (s + 0.002, 0.123), (s + 0.01, 0.123), (s + 0.012, 0.12)])

    turn(brass, [(-0.581, 0.112), (-0.575, 0.13), (-0.532, 0.13), (-0.526, 0.12)])
    turn(black, [(-0.74, 0.058), (-0.73, 0.068), (-0.655, 0.068), (-0.635, 0.075),
                 (-0.6, 0.109), (-0.585, 0.117), (-0.575, 0.117)])
    turn(brass, [(-0.755, 0.044), (-0.755, 0.062), (-0.75, 0.07), (-0.726, 0.07), (-0.723, 0.066)])
    turn(silver, [(-0.873, 0.045), (-0.75, 0.045)], sides=28)
    rail(bronze, at(-0.854, 0, -0.048), at(-0.664, 0, -0.048), side, 0.026, 0.014, 0.002)
    for i in range(9):
        p = at(-0.844 + i * 0.01, 0, -0.056)
        shaft(brass, p - side * 0.012, p + side * 0.012, 0.003, 6)
    rail(black, at(-0.721, 0, -0.066), at(-0.654, 0, -0.066), side, 0.148, 0.066)
    pinion = at(-0.688, 0, -0.078)
    shaft(brass, pinion - side * 0.12, pinion + side * 0.12, 0.013)
    for sign in (-1, 1):
        out = side * sign
        shaft(bronze, pinion + out * 0.101, pinion + out * 0.135, 0.043, 24)
        turn(brass, [(0.102, 0.042), (0.106, 0.048), (0.13, 0.048), (0.134, 0.042)], pinion, out, 24)
        shaft(black, pinion + out * 0.134, pinion + out * 0.14, 0.025)
        shaft(brass, pinion + out * 0.139, pinion + out * 0.144, 0.01, 6)

    def ocular(base, direction, length):
        end = base + direction * length
        # Stop inside the housing so the barrel cap doesn't overlap the lens face.
        shaft(silver, base, end - direction * 0.054, 0.029)
        turn(black, [(-0.062, 0.028), (-0.054, 0.04), (-0.02, 0.04), (-0.012, 0.034),
                     (0.004, 0.034), (0.004, 0.022), (-0.002, 0.02)], end, direction, 20)
        shaft(brass, end - direction * 0.04, end - direction * 0.031, 0.041, 20)
        shaft(glass, end - direction * 0.01, end, 0.022, 20)

    diagonal = at(-0.926)
    shaft(brass, at(-0.9), at(-0.846), 0.052, 24)
    rail(black, at(-0.981), at(-0.87), side, 0.108, 0.11, 0.016)
    shaft(bronze, diagonal - side * 0.056, diagonal + side * 0.056, 0.03)
    shaft(brass, diagonal + up * 0.051, diagonal + up * 0.096, 0.044, 24)
    ocular(diagonal + up * 0.095, up, 0.111)

    finder = at(0, -0.071, 0.206)
    for s in (-0.463, -0.293):
        rail(black, at(s, -0.04, 0.105), at(s, -0.071, 0.185), axis, 0.033, 0.035)
        shaft(brass, finder + axis * (s - 0.013), finder + axis * (s + 0.013), 0.042, 24)
        shaft(black, finder + axis * s + up * 0.04, finder + axis * s + up * 0.055, 0.008, 8)
    turn(lacquer, [(-0.52, 0.029), (-0.507, 0.033), (-0.215, 0.033)], finder, axis, 24)
    shaft(black, finder - axis * 0.611, finder - axis * 0.515, 0.03, 24)
    shaft(brass, finder - axis * 0.576, finder - axis * 0.559, 0.033, 24)
    shaft(glass, finder - axis * 0.612, finder - axis * 0.608, 0.019)
    turn(brass, [(-0.232, 0.032), (-0.218, 0.043), (-0.164, 0.043),
                 (-0.164, 0.036), (-0.176, 0.036)], finder, axis, 24)
    shaft(glass, finder - axis * 0.222, finder - axis * 0.175, 0.037, 24)

    for s in (-0.194, 0.194):
        turn(bronze, [(s - 0.032, 0.12), (s - 0.028, 0.139), (s + 0.028, 0.139), (s + 0.032, 0.12)])
        turn(brass, [(s - 0.018, 0.138), (s - 0.015, 0.142), (s + 0.015, 0.142), (s + 0.018, 0.138)])
        shaft(black, at(s, 0, 0.136), at(s, 0, 0.159), 0.016, 8)
    base = floor + vertical * 1.446
    rail(black, base - side * 0.227, base + side * 0.227, forward, 0.145, 0.068, 0.014)
    for sign in (-1, 1):
        out = sign * side
        rail(black, at(-0.22, sign * 0.14), at(0.22, sign * 0.14), up, 0.065, 0.029)
        rail(black, base + out * 0.194, pivot + out * 0.205, forward, 0.108, 0.054, 0.012)
        rail(bronze, base + out * 0.22, pivot + out * 0.231, forward, 0.045, 0.01, 0.004)
        shaft(bronze, pivot + out * 0.148, pivot + out * 0.242, 0.072, 32)
        shaft(brass, pivot + out * 0.239, pivot + out * 0.255, 0.062, 32)
        shaft(black, pivot + out * 0.254, pivot + out * 0.27, 0.042, 24)
        shaft(brass, pivot + out * 0.269, pivot + out * 0.28, 0.022, 6)
    turn(black, [(1.239, 0.062), (1.239, 0.113), (1.26, 0.145), (1.327, 0.145),
                 (1.337, 0.127), (1.337, 0.087), (1.419, 0.087)], floor, vertical, 32)
    shaft(bronze, floor + vertical * 1.223, floor + vertical * 1.244, 0.09, 24)
    turn(brass, [(1.34, 0.086), (1.346, 0.114), (1.371, 0.114), (1.376, 0.086)], floor, vertical, 32)
    for start, delta in (
        (pivot - side * 0.215 - vertical * 0.052, -forward * 0.368 - side * 0.083 - vertical * 0.108),
        (base - vertical * 0.084 - forward * 0.084, -forward * 0.272 + side * 0.172 - vertical * 0.08),
    ):
        stem = delta.normalized()
        end = start + delta
        shaft(bronze, start, start + stem * 0.089, 0.026)
        shaft(silver, start, end, 0.01, 12)
        shaft(brass, end - stem * 0.095, end - stem * 0.073, 0.026)
        shaft(black, end - stem * 0.077, end, 0.031, 20)
        shaft(brass, end - stem * 0.004, end + stem * 0.006, 0.026)

    tray = floor + vertical * 0.69
    underside = tray - vertical * 0.026
    brace = underside - vertical * 0.0125
    for i in range(3):
        a = pi / 6 + i * 2 * pi / 3
        radial = Vector((cos(a), sin(a), 0))
        tangent = vertical.cross(radial)
        hinge = floor + radial * 0.169 + vertical * 1.288
        foot = floor + radial * 0.714 + vertical * 0.064
        rail(bronze, hinge - radial * 0.068, hinge + radial * 0.026, tangent, 0.06, 0.071)
        shaft(brass, hinge - tangent * 0.087, hinge + tangent * 0.087, 0.022)
        for sign in (-1, 1):
            offset = tangent * sign
            rail(teak, hinge + offset * 0.054, hinge.lerp(foot, 0.625) + offset * 0.054,
                 tangent, 0.041, 0.067, 0.006)
            shaft(bronze, hinge + offset * 0.031, hinge + offset * 0.076, 0.036, 20)
            shaft(black, hinge + offset * 0.086, hinge + offset * 0.097, 0.017, 6)
        rail(walnut, hinge.lerp(foot, 0.337), foot, tangent, 0.064, 0.063, 0.006)
        for fraction in (0.369, 0.59):
            center = hinge.lerp(foot, fraction)
            rail(brass, hinge.lerp(foot, fraction - 0.019), hinge.lerp(foot, fraction + 0.019),
                 tangent, 0.16, 0.08)
            shaft(bronze, center + radial * 0.035, center + radial * 0.058, 0.015, 8)
        shaft(bronze, foot, hinge.lerp(foot, 0.914), 0.044, 16, 0.049)
        shaft(brass, hinge.lerp(foot, 0.917), hinge.lerp(foot, 0.932), 0.051, 16)
        shaft(rubber, foot - vertical * 0.064, foot + vertical * 0.013, 0.058, 20, 0.049)
        joint = hinge.lerp(foot, (hinge.z - brace.z) / (hinge.z - foot.z))
        rail(bronze, brace + radial * 0.136, joint, tangent, 0.038, 0.025)
    shaft(walnut, underside, tray, 0.244, 36)
    shaft(black, tray, tray + vertical * 0.006, 0.234, 36)
    torus(brass, tray + vertical * 0.004, 0.24, 0.01)
    for i, length in enumerate((0.097, 0.131, 0.112)):
        base = tray + vertical * 0.006 + forward * ((i - 1) * 0.115)
        shaft(bronze, base, base + vertical * 0.021, 0.046, 20)
        ocular(base + vertical * 0.02, vertical, length)


def plant(x, y, z, scale=1, pot=clay, angle=0):
    """Folded leaves with different heights on the inner and outer whorls."""
    s = scale
    shaft(pot, (x, y, z), (x, y, z + 0.49 * s), 0.21 * s, 28, 0.29 * s)
    post(pot, x, y, z + 0.43 * s, 0.09 * s, 0.31 * s, 28)
    post(rubber, x, y, z + 0.52 * s, 0.012 * s, 0.27 * s, 28)
    post(brass, x, y, z + 0.41 * s, 0.02 * s, 0.286 * s, 28)
    for i in range(17 if s > 0.55 else 11):
        a = angle + i * 2.4
        side = Vector((-sin(a), cos(a), 0))
        out = Vector((cos(a), sin(a), 0))
        up = Vector((0, 0, 1))
        h = rng.uniform(0.49, 0.76) + 0.048 * i
        reach = rng.uniform(0.39, 0.63) - 0.012 * i
        start = Vector((x, y, z + 0.51 * s)) + out * 0.069 * s
        stem = start + (out * reach * 0.52 + up * h * 0.65) * s
        shaft(leaves[2], start, stem, 0.009 * s, 5)
        bm = mesh(rng.choice(leaves))
        prev = None
        for j in range(7):
            t = j / 6
            mid = stem + (out * reach * t + up * (0.51 * h * t - 0.61 * t * t + i * 0.017 * t)) * s
            width = s * (0.005 + 0.132 * sin(pi * t) ** 0.68)
            row = [bm.verts.new(mid + (side * k - up * abs(k) * 0.37) * width) for k in (-1, 0, 1)]
            if prev:
                for k in range(2):
                    bm.faces.new((prev[k], row[k], row[k + 1], prev[k + 1])).smooth = True
            prev = row


def books(x, y, z, count, angle=0):
    for _ in range(count):
        m = rng.choice([green, rust, gold, velvet, graphite, clay])
        a = angle + rng.uniform(-0.19, 0.19)

        # Work in the book's frame, with the spine along the near (-Y) edge.
        def part(mat, dx, dy, dz, size, bevel=0):
            center = (x + dx * cos(a) - dy * sin(a), y + dx * sin(a) + dy * cos(a), z + 0.029 + dz)
            block(mat, center, size, bevel=bevel, angle=a)

        for side in (-1, 1):
            part(m, 0, 0.008, side * 0.025, (0.33, 0.22, 0.006))
        part(paper, 0, 0.006, 0, (0.322, 0.216, 0.044))
        part(m, 0, -0.111, 0, (0.33, 0.018, 0.056), bevel=0.004)
        for offset in (-0.132, -0.118, 0.132):
            part(brass, offset, -0.12, 0, (0.005, 0.002, 0.046))
        z += 0.057


def mug(x, y, z):
    post(bronze, x, y, z, 0.005, 0.055, 32)
    coffee_radius = 0.0365
    # Revolve the wall up, over the lip and down to the coffee, about 70% up the cup.
    bm = mesh(linen)
    rings = [
        [bm.verts.new((x + r * cos(i * tau / 28), y + r * sin(i * tau / 28), z + h)) for i in range(28)]
        for r, h in ((0.036, 0.005), (0.045, 0.095), (0.039, 0.095), (coffee_radius, 0.07))
    ]
    for a, b in pairwise(rings):
        for i in range(28):
            bm.faces.new((a[i - 1], a[i], b[i], b[i - 1]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    # The handle's open ends sink into the wall, clear of the cup's interior.
    torus(linen, (x + 0.046, y, z + 0.055), 0.026, 0.007, True, 16, arc=(-2.2, 1.75))
    torus(linen, (x, y, z + 0.095), 0.042, 0.0035, count=28)
    post(walnut, x, y, z + 0.07, 0.001, coffee_radius, 28)
    steam.extend((x, z + 0.071, -y, coffee_radius))


def shade(x, y, z, r):
    # Folded linen around a brass standard.
    post(bronze, x, y, z, r * 0.16, r * 0.63, 32)
    post(brass, x, y, z, r * 4.3, r * 0.054)
    for i in range(3):
        post(bronze, x, y, z + r * (0.16 + i * 1.91), r * 0.19, r * 0.106)
    z += r * 4.2
    bm = mesh(opal)
    folds = []
    for i in range(64):
        a = i * pi / 32
        v = Vector((cos(a), sin(a), 0)) * r * (1 if i % 2 else 0.942)
        row = [bm.verts.new(Vector((x, y, z + h * r)) + v * k) for h, k in ((0, 1), (1.25, 0.56))]
        folds.append(row)
    for i, row in enumerate(folds):
        last = folds[i - 1]
        bm.faces.new((last[0], row[0], row[1], last[1]))
    for h, k in ((0, 1), (1.25, 0.56)):
        torus(bronze, (x, y, z + h * r), k * r, 0.016 * r)
    post(brass, x, y, z, r * 1.37, r * 0.04, 8)
    post(opal, x, y, z + 0.05 * r, 0.01, r * 0.92, 32)
    glows.append([x, z + r * 0.55, -y, r])
    light((x, y, z - 0.01), (x, y, z - 1), 500 * r * r, amber, 1.5 * r)
    light((x, y, z + r), (x, y, z + 1), 270 * r * r, amber, r * 0.8)


def field_camera(x, y, z):
    # Turn the lens into the room to show the bellows behind the front standard.
    angle = 0.5
    rotation = Euler((0, 0, angle)).to_matrix()

    def point(depth, side, height):
        return Vector((x, y, z)) + rotation @ Vector((depth, side, height))

    def board(mat, center, size, bevel=0.005):
        block(mat, point(*center), size, bevel, angle=angle)

    board(walnut, (0, 0, 0.025), (0.49, 0.46, 0.05), 0.012)
    board(teak, (-0.205, 0, 0.268), (0.08, 0.49, 0.436), 0.012)
    board(graphite, (-0.248, 0, 0.27), (0.012, 0.42, 0.36))
    board(rubber, (-0.205, 0, 0.537), (0.045, 0.2, 0.025), 0.01)
    board(oak, (0.125, 0, 0.27), (0.046, 0.338, 0.306), 0.009)
    board(walnut, (0.15, 0, 0.27), (0.012, 0.251, 0.251))
    for s in (-1, 1):
        board(brass, (-0.205, s * 0.087, 0.51), (0.036, 0.022, 0.048))
        board(brass, (0.04, s * 0.18, 0.058), (0.404, 0.026, 0.016))
        board(bronze, (0.125, s * 0.18, 0.237), (0.035, 0.022, 0.342))
        for height in (0.092, 0.27):
            shaft(brass, point(0.125, s * 0.191, height), point(0.125, s * 0.219, height), 0.026)
        for height in (0.14, 0.4):
            shaft(brass, point(0.148, s * 0.145, height), point(0.155, s * 0.145, height), 0.009)

    # Alternating ridges and valleys taper from the plate holder to the lens board.
    bm = mesh(rust)
    for i in range(17):
        t = i / 16
        half = 0.16 - 0.053 * t + 0.028 * (i % 2)
        row = [
            bm.verts.new(point(-0.165 + 0.267 * t, s * (half + 0.02), 0.27 + h * half))
            for s, h in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        if i:
            for j in range(4):
                bm.faces.new((prev[j - 1], prev[j], row[j], row[j - 1]))
        prev = row

    for mat, start, end, radius in (
        (brass, 0.156, 0.173, 0.112),
        (black, 0.173, 0.203, 0.093),
        (brass, 0.203, 0.296, 0.081),
        (bronze, 0.25, 0.265, 0.087),
        (brass, 0.296, 0.318, 0.098),
        (rubber, 0.318, 0.322, 0.082),
    ):
        shaft(mat, point(start, 0, 0.27), point(end, 0, 0.27), radius, 32)
    # A shallow convex face picks up the room reflections around the edge of the glass.
    globe(glass, point(0.322, 0, 0.27), 0.067, 14, 32, rotation @ Matrix.Diagonal((0.28, 1, 1)))


def orrery(x, y, z):
    post(walnut, x, y, z, 0.064, 0.236, 40)
    post(brass, x, y, z + 0.064, 0.009, 0.225, 40)
    post(green, x, y, z + 0.073, 0.034, 0.204, 40)
    post(bronze, x, y, z + 0.107, 0.04, 0.094, 32)
    post(brass, x, y, z + 0.147, 0.33, 0.023)
    globe(gold, (x, y, z + 0.48), 0.116, 16, 32)

    # Each planet has its own collar and arm on the central spindle.
    planets = (
        (0.075, 0.45, 0.39, 0.079, linen),
        (-0.061, -0.464, 0.313, 0.051, clay),
        (-0.087, -0.265, 0.459, 0.064, velvet),
        (0.026, 0.197, 0.36, 0.032, paper),
    )
    for i, (dx, dy, height, radius, mat) in enumerate(planets):
        arm = z + 0.172 + i * 0.044
        post(bronze, x, y, arm - 0.017, 0.034, 0.043)
        shaft(brass, (x, y, arm), (x + dx, y + dy, arm), 0.01, 10)
        post(brass, x + dx, y + dy, arm, z + height - arm, 0.008, 10)
        center = (x + dx, y + dy, z + height)
        globe(mat, center, radius)
        if mat == linen:
            tilt = Euler((0.38, 0.44, 0))
            torus(brass, center, 0.112, 0.013, tilt=tilt)
            torus(bronze, center, 0.136, 0.006, tilt=tilt)
            for a in (0, tau / 3, 2 * tau / 3):
                direction = tilt.to_matrix() @ Vector((cos(a), sin(a), 0))
                shaft(brass, center, Vector(center) + direction * 0.136, 0.002, 6)


def library():
    # Tall bookshelves on the west wall, with a low cabinet and lights under each shelf.
    archives = {
        (0, 0): ("MAPS", "LOGS"),
        (2, 2): ("MOON", "SUN"),
        (3, 1): ("FILM", "SKY"),
        (4, 0): ("DATA", "LENS"),
    }
    obstacle(-5.46, 0.32, 0.98, 7.68)
    slab(walnut, -5.49, 0.32, 0.48, 0.81, 7.58, 0.96)
    slab(oak, -5.44, 0.32, 0.98, 0.93, 7.68, 0.09)
    slab(teak, -5.79, 0.32, 2.29, 0.16, 7.6, 2.56)
    for bay in range(6):
        y = -3.43 + bay * 1.5
        slab(walnut, -5.56, y, 2.29, 0.51, 0.083, 2.61)
        block(bronze, (-5.3, y, 2.29), (0.024, 0.038, 2.59))
        if bay == 5:
            continue
        seam = y + 0.75
        for side in (-1, 1):
            door = seam + side * 0.37
            slab(green, -5.065, door, 0.49, 0.06, 0.714, 0.79)
            slab(velvet, -5.03, door, 0.49, 0.022, 0.57, 0.65)
            # Center each pull on the narrow stile beside the meeting edge.
            pull = seam + side * 0.049
            for z in (0.575, 0.775):
                shaft(bronze, (-5.035, pull, z), (-4.994, pull, z), 0.012, 10)
            post(brass, -4.994, pull, 0.545, 0.26, 0.016, 10)
        for level in range(3):
            z = 1.798 + level * 0.59
            if (level + bay) % 4 == 2:
                plant(-5.4, y + 0.5, z, 0.32, linen)
                books(-5.48, y + 1.02, z, 5, pi / 2)
            elif (bay, level) in archives:
                for offset, label in zip((0.42, 1.06), archives[bay, level]):
                    slab(rust if level else green, -5.51, y + offset, z + 0.16, 0.38, 0.59, 0.32)
                    slab(walnut, -5.5, y + offset, z + 0.336, 0.403, 0.612, 0.046)
                    block(brass, (-5.31, y + offset, z + 0.16), (0.02, 0.174, 0.083))
                    block(paper, (-5.298, y + offset, z + 0.16), (0.005, 0.14, 0.05))
                    letters(label, (-5.295, y + offset, z + 0.149), 0.032, graphite, pi / 2, flat=True)
            else:
                pos = y + 0.082
                while pos < y + 1.33:
                    w, h = rng.uniform(0.056, 0.127), rng.uniform(0.287, 0.49)
                    m = rng.choice([rust, plaster, green, graphite, gold, paper, clay])
                    if w > 0.096:
                        covers = (m, graphite, m) if w > 0.11 else (m, green)
                        width = w / len(covers)
                        for i, cover in enumerate(covers):
                            spine = pos + (i + 0.5) * width
                            height = h * (0.58, 0.51, 0.56)[i]
                            slab(cover, -5.46, spine, z + height / 2, 0.19, width - 0.003, height)
                            block(paper, (-5.364, spine, z + height * 0.74), (0.003, width - 0.01, 0.044))
                    else:
                        slab(m, -5.51, pos + w / 2, z + h / 2, 0.32, w - 0.006, h)
                        for height in (0.056, h - 0.067, h - 0.045):
                            block(brass, (-5.348, pos + w / 2, z + height), (0.005, w - 0.017, 0.009))
                    pos += w
        if bay == 1:
            field_camera(-5.34, y + 0.75, 1.025)
        elif bay == 3:
            orrery(-5.33, y + 0.75, 1.025)
        elif bay == 2:
            plant(-5.27, y + 0.75, 1.025, 0.53, green)
        else:
            books(-5.28, y + 0.75, 1.025, 4, pi / 2)
    for i in range(4):
        z = 1.76 + 0.59 * i
        slab(oak, -5.55, 0.32, z, 0.546, 7.64, 0.074)
        block(warm, (-5.32, 0.32, z - 0.04), (0.033, 7.4, 0.012))
        light((-5.23, 0.32, z - 0.068), (-5.55, 0.32, z - 0.43), 49, amber, 0.07, 7.47)
    slab(walnut, -5.55, 0.32, 3.62, 0.61, 7.72, 0.14)


def slr_camera():
    block(rubber, (0, 0, 0.064), (0.225, 0.084, 0.12), 0.014)
    block(silver, (0, 0, 0.006), (0.223, 0.083, 0.012), 0.005)
    block(silver, (0, 0, 0.116), (0.226, 0.086, 0.029), 0.007)
    block(black, (0.081, -0.042, 0.057), (0.046, 0.035, 0.093), 0.012)
    block(silver, (0, -0.004, 0.135), (0.085, 0.076, 0.018), 0.006)
    for side in (-1, 1):
        shaft(steel, (0.039 * side, 0.024, 0.13), (0.019 * side, 0.024, 0.16), 0.005, 10)
        shaft(bronze, (0.103 * side, -0.042, 0.107), (0.103 * side, -0.052, 0.107), 0.007)
        torus(silver, (0.112 * side, -0.049, 0.103), 0.009, 0.0018, True, 16)

    bm = mesh(silver)
    base, top = [
        [bm.verts.new((x, y, z)) for x, y in ((-w, -0.045), (w, -0.045), (w, 0.031), (-w, 0.031))]
        for w, z in ((0.044, 0.134), (0.022, 0.161))
    ]
    join_rings(bm, top, base)
    bm.faces.new(top)
    block(black, (0, 0, 0.163), (0.034, 0.04, 0.004))
    for x in (-0.015, 0.015):
        block(silver, (x, 0, 0.166), (0.006, 0.04, 0.004))
    for x, r in ((-0.081, 0.019), (0.056, 0.016), (0.092, 0.009)):
        post(black, x, 0, 0.13, 0.012, r, 20)
        post(silver, x, 0, 0.142, 0.004, r * 0.95, 20)
        post(black, x, 0, 0.146, 0.0008, r * 0.64)
        for i in range(12):
            a = i * pi / 6
            post(paper, x + 0.81 * r * cos(a), 0.81 * r * sin(a), 0.146, 0.0004, 0.00075, 6)

    for mat, start, end, radius in (
        (silver, 0.04, 0.054, 0.057),
        (rubber, 0.054, 0.125, 0.052),
        (steel, 0.064, 0.069, 0.053),
        (black, 0.076, 0.1, 0.053),
        (silver, 0.11, 0.114, 0.053),
        (rubber, 0.125, 0.138, 0.055),
        (glass, 0.138, 0.139, 0.039),
    ):
        shaft(mat, (-0.009, -start, 0.063), (-0.009, -end, 0.063), radius, 32)
    for i in range(56):
        a = i * tau / 56
        x, z = -0.009 + 0.053 * cos(a), 0.063 + 0.053 * sin(a)
        shaft(rubber, (x, -0.076, z), (x, -0.1, z), 0.0016, 6)
    center = (-0.009, -0.139, 0.063)
    for radius, mat in ((0.049, steel), (0.041, rubber), (0.034, black), (0.025, rubber)):
        torus(mat, center, radius, 0.0014, True, 32)
    globe(glass, center, 1, 8, 24, Matrix.Diagonal((0.024, 0.005, 0.024)))
    glint = Euler((0, 0.6, 0)).to_matrix() @ Matrix.Diagonal((0.006, 0.001, 0.003))
    globe(silver, (-0.016, -0.1435, 0.071), 1, 6, 12, glint)
    shaft(persimmon, (-0.066, -0.042, 0.093), (-0.066, -0.047, 0.093), 0.006)

    post(rubber, 0.18, -0.057, 0, 0.012, 0.055, 32)
    torus(black, (0.18, -0.057, 0.012), 0.048, 0.002, count=32)
    for side in (-1, 1):
        block(black, (0.18 + side * 0.026, -0.057, 0.013), (0.019, 0.052, 0.005), 0.002)


def desk_details():
    block(walnut, (-4.41, 5.886, 3.39), (1.43, 0.048, 0.12))
    slab(walnut, -4.41, 5.8, 2.53, 1.81, 0.127, 2.21)
    slab(oak, -4.41, 5.723, 2.53, 1.74, 0.045, 2.14)
    mounted_print(
        relief, (-5.225, 5.69, 1.52), (1.63, 0, 0), (0, 0, 2.016), (1280.5, 544.5, 751, 927), 0.0105
    )
    shaft(brass, (-5.04, 5.42, 3.73), (-3.78, 5.42, 3.73), 0.047)
    for x in (-4.79, -4.03):
        shaft(brass, (x, 5.42, 3.73), (x, 5.91, 3.73), 0.018)
    light((-4.41, 5.32, 3.68), (-4.41, 5.69, 2.4), 30, honey, 1.22, 0.12)
    plant(-4.53, desk_y + 0.07, 0.925, 0.55)
    shade(-3.07, desk_y + 0.03, 0.925, 0.188)
    for x, y, s, pot, angle in (
        (-4.9, -4.46, 1.3, clay, 0),
        (4.01, 5.11, 0.94, green, 0),
        (1.53, 4.82, 1.02, clay, radians(-14)),
    ):
        obstacle(x, y, 0.76 * s, 0.76 * s)
        plant(x, y, 0, s, pot, angle)


def cushion(mat, center, size, angle=(0, 0, 0), *, seat_top=False):
    # A soft rectangular profile, with a little crown across each face.
    bm = mesh(mat)
    rot = Euler(angle).to_matrix()
    exponent = 0.35

    def soft(t):
        return (1 if t >= 0 else -1) * abs(t) ** exponent

    latitudes = [(i / 16 - 0.5) * pi for i in range(1, 16)]
    if seat_top:
        # Give the vertex bake enough samples under the pillows for contact shadows.
        latitudes.extend(pi / 2 - r ** (1 / exponent) for r in (0.5, 0.4, 0.3, 0.2, 0.1))
    rings = []
    for b in latitudes:
        row = []
        for j in range(24):
            a = j * pi / 12
            p = Vector((soft(cos(a)) * soft(cos(b)), soft(sin(a)) * soft(cos(b)), soft(sin(b))))
            q = Vector([t * d / 2 for t, d in zip(p, size)])
            row.append(bm.verts.new(Vector(center) + rot @ q))
        if rings:
            prev = rings[-1]
            for k in range(24):
                bm.faces.new((prev[k - 1], prev[k], row[k], row[k - 1])).smooth = True
        rings.append(row)
    for sign, row in [(-1, rings[0]), (1, rings[-1])]:
        pole = bm.verts.new(Vector(center) + rot @ Vector((0, 0, sign * size[2] / 2)))
        for k in range(24):
            bm.faces.new((row[(k - sign) % len(row)], row[k], pole)).smooth = True


def seat(y, count):
    pitch, arm = 0.712, 0.144
    x, w = 5.03, pitch * count
    width = w + 2 * arm
    obstacle(x, y, 0.96, width)
    slab(walnut, x, y, 0.2, 0.856, width, 0.112)
    slab(teak, x + 0.36, y, 0.546, 0.112, width, 0.58)
    for side in (-1, 1):
        end = y + side * (w + arm) / 2
        for dx in (-0.32, 0.32):
            post(bronze, x + dx, end, 0, 0.144, 0.034)
        # Fit the side panel between the uprights and put a separate pad on the rail.
        slab(walnut, x - 0.376, end, 0.374, 0.08, arm, 0.236)
        cushion(velvet, (x - 0.016, end, 0.374), (0.64, arm, 0.236))
        slab(teak, x - 0.08, end, 0.536, 0.768, arm, 0.088)
        cushion(velvet, (x - 0.06, end, 0.608), (0.704, 0.128, 0.056))
    for i in range(count):
        pos = y - w / 2 + (i + 0.5) * pitch
        cushion(velvet, (x - 0.087, pos, 0.356), (0.782, pitch, 0.2), seat_top=True)
        cushion(velvet, (x + 0.177, pos, 0.746), (0.224, pitch, 0.576), (0, 0.15, 0))
    # The end pillows lean against the backs. The lumbar pillow rests against the russet one.
    cushion(gold, (x - 0.082, y + w / 2 - 0.227, 0.679), (0.208, 0.424, 0.416), (0.075, 0.29, -0.14))
    if count > 1:
        cushion(rust, (x - 0.08, y - w / 2 + 0.26, 0.703), (0.192, 0.496, 0.472), (-0.065, 0.32, 0.12))
        cushion(linen, (x - 0.27, y - w / 2 + 0.632, 0.604), (0.176, 0.44, 0.28), (0, 0.28, -0.27))


def turned_profile(mat, x, y, profile, sides):
    bm = mesh(mat)
    circle = [(cos(i * tau / sides), sin(i * tau / sides)) for i in range(sides)]
    prev = None
    for radius, z in profile:
        ring = [bm.verts.new((x + radius * dx, y + radius * dy, z)) for dx, dy in circle]
        if prev is None:
            bm.faces.new(ring[::-1])
        else:
            join_rings(bm, ring, prev, smooth=True)
        prev = ring
    bm.faces.new(prev)


def go_board():
    foot = ((0.011, 0), (0.016, 0.007), (0.018, 0.016), (0.016, 0.023))
    for x in (-0.12, 0.12):
        for y in (-0.12, 0.12):
            turned_profile(walnut, x, y, foot, 12)
    block(walnut, (0, 0, 0.031), (0.332, 0.349, 0.021), 0.005)
    block(maple, (0, 0, 0.052), (0.332, 0.349, 0.027), 0.004)
    board_top = 0.052 + 0.027 / 2
    line_height = 0.0003
    for i in range(-4, 5):
        block(walnut, (0.036 * i, 0, board_top + line_height / 2), (0.002, 0.306, line_height))
        block(walnut, (0, 0.038 * i, board_top + line_height), (0.29, 0.002, 2 * line_height))
    for x, y in ((-2, -2), (2, 2), (2, -2), (-2, 2), (0, 0)):
        post(rubber, x * 0.036, y * 0.038, board_top + 2 * line_height, line_height, 0.0034, 12)
    stones = (
        (rubber, ((-2, -2), (2, 2), (-2, -1), (-2, 0), (-1, 1), (3, -1), (1, -2), (2, 1), (0, 2))),
        (ivory, ((-2, 2), (2, -2), (-1, -2), (-1, -1), (0, 0), (1, 1), (1, 2), (2, -1))),
    )
    shape = Matrix.Diagonal((0.0168, 0.0168, 0.0086))
    for mat, points in stones:
        for x, y in points:
            globe(mat, (x * 0.036, y * 0.038, 0.074), 1, 8, 16, shape)


def poppies():
    vase = (
        (0.063, 0), (0.067, 0.009), (0.067, 0.019), (0.086, 0.055), (0.095, 0.11),
        (0.093, 0.135), (0.082, 0.156), (0.058, 0.18), (0.037, 0.194), (0.032, 0.222),
        (0.032, 0.252), (0.04, 0.257), (0.04, 0.263), (0.028, 0.263), (0.026, 0.207),
    )
    turned_profile(celadon, 0, 0, vase, 36)
    torus(brass, (0, 0, 0.016), 0.066, 0.002)
    torus(brass, (0, 0, 0.26), 0.04, 0.002)
    torus(green, (0, 0, 0.208), 0.035, 0.003)
    radii, heights = zip(*vase[:6])
    for i in range(9):
        h = 0.088 + i * 0.005
        torus(celadon, (0, 0, h), np.interp(h, heights, radii), 0.001)

    flowers = (
        (-0.166, 0.018, 0.436, 0.92, persimmon),
        (0.015, 0.046, 0.584, 1, clay),
        (0.126, 0.025, 0.502, 0.83, gold),
        (-0.044, -0.052, 0.464, 0.82, ivory),
        (0.093, -0.073, 0.39, 0.8, persimmon),
        (-0.117, 0.03, 0.535, 0.46, None),
    )
    random = Random(8)
    _, sage, myrtle = leaves
    for j, (x, y, z, scale, color) in enumerate(flowers):
        def branch(t):
            return Vector((x * t**1.5, y * t, 0.207 + (z - 0.207) * (1.38 * t - 0.38 * t * t)))

        stem = [branch(i / 10) for i in range(11)]
        for a, b in pairwise(stem):
            shaft(myrtle, a, b, 0.0024, 6)
        for t in (0.32, 0.56):
            angle = random.uniform(0, tau)
            d = Vector((0.05 * cos(angle), 0.05 * sin(angle), 0.048))
            shape = Euler((0, 0.82, angle)).to_matrix() @ Matrix.Diagonal((0.017, 0.006, 0.042))
            globe(sage if j % 2 else myrtle, branch(t) + d * 0.48, 1, 6, 12, shape)
        tip = stem[-1]
        if color is None:
            bud = Euler((0, -0.56, 0)).to_matrix() @ Matrix.Diagonal((0.012, 0.014, 0.026))
            globe(sage, tip, 1, 8, 12, bud)
            continue
        rot = Euler((random.uniform(0.4, 1.25), random.uniform(-0.36, 0.36), random.uniform(-0.75, 0.75))).to_matrix()
        for i in range(6):
            a = i * tau / 6 + j
            center = tip + rot @ Vector((0.024 * cos(a), 0.024 * sin(a), 0.017 if i % 2 else 0.012)) * scale
            shape = rot @ Euler((0, -0.44, a)).to_matrix() @ Matrix.Diagonal((0.029, 0.027, 0.008))
            globe(color, center, scale, 6, 12, shape)
        globe(rubber, tip + rot @ Vector((0, 0, 0.016 * scale)), 0.012 * scale, 6, 12)
        for i in range(9):
            a = i * tau / 9
            center = tip + rot @ Vector((0.012 * cos(a), 0.012 * sin(a), 0.02)) * scale
            globe(gold, center, 0.002 * scale, 4, 6)


def lounge():
    seat(-3.68, 3)
    seat(0.26, 1)
    shade(4.97, -1.11, 0, 0.399)
    obstacle(4.97, -1.11, 0.62, 0.62)
    for i in range(3):
        y = -2.48 - i * 1.21
        block(walnut, (5.892, y, 2.72), (0.036, 0.91, 0.1))
        slab(walnut, 5.786, y, 2.39, 0.18, 1.161, 1.03)
        slab(teak, 5.689, y, 2.39, 0.03, 1.12, 0.989)
        mounted_print(
            canvas, (5.668, y + 0.535, 1.924), (0, -1.07, 0), (0, 0, 0.932),
            (10 + 640 * i, 1498, 620, 540), 0.006
        )
        shaft(bronze, (5.765, y, 4.2), (5.792, y, 4.2), 0.066, 24)
        shaft(brass, (5.51, y, 4.2), (5.775, y, 4.2), 0.019)
        post(bronze, 5.42, y, 3.96, 0.32, 0.102)
        post(opal, 5.42, y, 3.955, 0.012, 0.095)
        light((5.3, y, 3.93), (5.83, y, 2.3), 32, honey, 0.36)
    coffee_table = (3.64, -3.79)
    for x, y in (coffee_table, (4.66, 1.48)):
        obstacle(x, y, 0.92, 0.92)
        for j in range(3):
            a = j * 2 * pi / 3
            # Shear a vertical taper so both ends stay parallel to the floor.
            for v in shaft(walnut, (x, y, 0), (x, y, 0.49), 0.031, 12, 0.047):
                radius = 0.39 + (0.255 - 0.39) * v.co.z / 0.49
                v.co.x += radius * cos(a)
                v.co.y += radius * sin(a)
        post(bronze, x, y, 0.47, 0.052, 0.493, 36)
        post(teak, x, y, 0.518, 0.061, 0.5, 48)
    x, y = coffee_table
    mug(x - 0.13, y - 0.138, 0.579)


def door_pull(x, face):
    bottom, top, socket = 1.13, 1.49, 0.029
    # Stepped rosettes sit flush on the flat stile, clear of the panel molding.
    for z in (bottom, top):
        for mat, start, end, base, tip in (
            (bronze, 0, 0.009, 0.046, 0.044),
            (brass, 0.009, 0.013, 0.041, 0.037),
            (bronze, 0.013, socket, 0.033, 0.024),
        ):
            shaft(mat, (x, face + start, z), (x, face + end, z), base, 32, tip)

    # Sweep a single round grip through two quarter bends into the sockets.
    bm = mesh(brass)
    bend, radius = 0.06, 0.019
    rings = []
    for center, start in ((bottom + bend, -pi / 2), (top - bend, 0)):
        for i in range(9):
            angle = start + i * pi / 16
            ring = []
            for j in range(16):
                a = j * pi / 8
                r = bend + radius * sin(a)
                ring.append(bm.verts.new((
                    x + radius * cos(a), face + socket + r * cos(angle), center + r * sin(angle)
                )))
            rings.append(ring)
    for lower, upper in pairwise(rings):
        for j in range(16):
            bm.faces.new((lower[j - 1], lower[j], upper[j], upper[j - 1])).smooth = True


def articulate_doors(room):
    """Separate the closed, baked entrance without repacking either UV layer."""
    hinges = {}
    for side, name in ((-1, "WestDoor"), (1, "EastDoor")):
        hinge = bpy.data.objects.new(name, None)
        hinge.location = (side * 1.212, -6.05, 0)
        scene.collection.objects.link(hinge)
        hinges[side] = hinge

    for source in (room, bpy.data.objects["Brass"], bpy.data.objects["Bronze"]):
        panel = source == room
        fixed = bmesh.new()
        fixed.from_mesh(source.data)
        if panel:
            # Only the six faces of the light blocker, behind the jambs and sill.
            backing = []
            for face in fixed.faces:
                x, y, z = face.calc_center_median()
                if abs(x) < 1.221 and y < -6.065 and round(z, 3) in (0, 1.545, 3.09):
                    backing.append(face)
            assert len(backing) == 6
            bmesh.ops.delete(fixed, geom=backing, context="FACES")

        for side, hinge in hinges.items():
            # The atlas has disconnected quads. Split by the closed leaf's bounds,
            # including the curved metalwork, but excluding the jambs and threshold.
            for v in fixed.verts:
                x, y, z = v.co
                v.select = 0 < side * x < 1.22 and -6.06 < y < -5.87 and 0.015 < z < 3.085
            part = fixed.copy()
            bmesh.ops.delete(part, geom=[v for v in part.verts if not v.select], context="VERTS")
            bmesh.ops.delete(fixed, geom=[v for v in fixed.verts if v.select], context="VERTS")
            if panel:
                # Replace the unlit rear of the slab with a copy of the lit face.
                rear = [f for f in part.faces if f.calc_center_median().y < -6.04]
                assert len(part.faces) == 42 and len(rear) == 1
                bmesh.ops.delete(part, geom=rear, context="FACES")
            front = [f for f in part.faces if f.calc_center_median().y > -6]
            mirrored = bmesh.ops.duplicate(part, geom=front)["geom"]
            for elem in mirrored:
                if isinstance(elem, bmesh.types.BMVert):
                    elem.co.y = -12.04 - elem.co.y
            bmesh.ops.reverse_faces(part, faces=[f for f in mirrored if isinstance(f, bmesh.types.BMFace)])
            if panel:
                # Seal against the frame and meeting edge at the outer face. A
                # 2 mm bevel clears the other leaf through the first few degrees.
                for v in part.verts:
                    x, y, z = v.co
                    if z < 0.03 or z > 3.07:
                        inset = 0.002 if y > -6.02 else 0
                        v.co.x = side * (inset if abs(x) < 0.01 else 1.22 - inset)
                        v.co.z = 0.01 + inset if z < 0.03 else 3.09 - inset
            part.transform(Matrix.Translation(-hinge.location))
            obj = make_object(hinge.name + ("Panel" if panel else source.name), part, source.data.materials)
            obj.parent = hinge
            if panel:
                obj["labPanel"] = True
        fixed.to_mesh(source.data)
        fixed.free()


def radio():
    for x in (-0.141, 0.141):
        for y in (-0.06, 0.06):
            post(black, x, y, 0, 0.022, 0.021)
    block(rosewood, (0, 0, 0.138), (0.397, 0.18, 0.246), 0.032)
    block(brass, (0, -0.085, 0.138), (0.366, 0.02, 0.218), 0.01)
    block(walnut, (0, -0.093, 0.138), (0.358, 0.015, 0.21), 0.007)

    block(rubber, (-0.058, -0.1, 0.138), (0.222, 0.008, 0.184), 0.004)
    for i in range(-21, 22):
        block(linen, (-0.058 + i * 0.005, -0.104, 0.138), (0.0016, 0.002, 0.182))
    for i in range(-16, 17):
        block(oak, (-0.058, -0.105, 0.138 + i * 0.0054), (0.22, 0.001, 0.0022))
    for i in range(-4, 5):
        block(rosewood, (-0.058, -0.11, 0.138 + i * 0.021), (0.225, 0.012, 0.007), 0.003)

    block(brass, (0.112, -0.104, 0.173), (0.109, 0.008, 0.114), 0.004)
    block(green, (0.112, -0.108, 0.173), (0.103, 0.006, 0.108), 0.003)
    for i in range(-2, 3):
        z = 0.173 + i * 0.019
        block(linen, (0.112, -0.11175, z - 0.003), (0.09, 0.0015, 0.001))
        for j in range(-9, 10):
            height = 0.006 if j % 3 == 0 else 0.003
            block(paper, (0.112 + j * 0.0048, -0.112, z), (0.0007, 0.002, height))
    block(persimmon, (0.13, -0.113, 0.173), (0.002, 0.002, 0.1))
    for x in (0.083, 0.142):
        shaft(brass, (x, -0.1, 0.077), (x, -0.117, 0.077), 0.024, 24)
        shaft(ivory, (x, -0.117, 0.077), (x, -0.132, 0.077), 0.019, 24)
        block(walnut, (x, -0.13275, 0.089), (0.002, 0.0015, 0.012))
    for x in (-0.084, 0.084):
        block(brass, (x, 0, 0.264), (0.033, 0.033, 0.009), 0.003)
    handle = (
        (-0.084, 0, 0.265), (-0.077, 0, 0.293), (-0.066, 0, 0.298),
        (0.066, 0, 0.298), (0.077, 0, 0.293), (0.084, 0, 0.265),
    )
    for a, b in pairwise(handle):
        shaft(rosewood, a, b, 0.009, 12)
    for point in handle[1:-1]:
        globe(rosewood, point, 0.009, 6, 12)


def entrance():
    # The jambs line the recess. Only the thin casing sits proud of the plaster.
    slab(walnut, 0, -5.99, 3.115, 2 * opening_half_width, 0.16, 0.05)
    slab(teak, 0, -5.894, 3.174, 2 * casing_edge, 0.032, 0.128)
    slab(oak, 0, -5.887, 3.251, 2.82, 0.046, 0.026)
    slab(teak, 0, -5.88, 3.294, 2.9, 0.06, 0.06)
    slab(oak, 0, -5.965, 0.005, 2.44, 0.21, 0.01)
    block(brass, (1.54, -5.904, 1.18), (0.082, 0.014, 0.126), 0.005)
    block(ivory, (1.54, -5.892, 1.18), (0.042, 0.019, 0.059), 0.005)
    # Temporary light blocker for the bake. Keep its islands in the existing atlas.
    slab(walnut, 0, -6.08, 1.545, 2.44, 0.02, 3.09)
    face = -5.99
    for s in (-1, 1):
        slab(walnut, s * 1.24, -5.99, 1.545, 0.04, 0.16, 3.09)
        slab(teak, s * 1.31, -5.894, 1.555, 0.14, 0.032, 3.11)
        x = 0.61 * s
        slab(teak, x, face - 0.03, 1.55, 1.204, 0.06, 3.06)
        for z, height in ((0.582, 0.78), (1.98, 1.77)):
            slab(oak, x, face + 0.009, z, 0.937, 0.018, height)
            slab(walnut, x, face + 0.025, z, 0.866, 0.014, height - 0.07)
            slab(green, x, face + 0.038, z, 0.776, 0.012, height - 0.16)
        door_pull(s * 0.075, face)
        for height in (0.28, 1.55, 2.82):
            post(brass, s * 1.212, -6.05, height - 0.069, 0.138, 0.007)
            block(bronze, (s * 1.172, -6.052, height), (0.08, 0.004, 0.084))
        if s < 0:
            # Follow the 2 mm bevel across the 60 mm stile. Only 0.3 mm stands proud.
            bevel = 0.002 / 0.06
            for depth, z, width, height in (
                (0.035, 1.263, 0.04, 0.05), (0.035, 1.357, 0.04, 0.05),
                (0.02, 1.31, 0.01, 0.044), (0.049, 1.31, 0.012, 0.044),
            ):
                block(brass, (-depth * bevel - 0.0007, -6.05 + depth, z), (0.002, width, height), angle=bevel)
        x = s * 1.976
        slab(walnut, x, -5.815, 2.11, 0.32, 0.19, 0.68)
        shaft(brass, (x, -5.725, 1.91), (x, -5.408, 1.91), 0.031)
        post(bronze, x, -5.408, 1.85, 0.196, 0.072)
        lamp(x, -5.408, 2.22, 0.2, 36)
        light((x, -5.43, 2.25), (x * 0.85, -5.9, 2.45), 20, amber, 0.4)
        light((x, -5.35, 3.94), (x, -3, 1.2), 84, honey, 1.3)

    # A small brass armillary on the cabinet by the doors.
    x, y = 3.4, -5.406
    obstacle(x, y, 2, 0.81)
    slab(walnut, x, y, 0.453, 1.81, 0.68, 0.916)
    slab(oak, x, y, 0.937, 1.93, 0.778, 0.083)
    # Two paneled doors flank a stack of drawers under the armillary.
    face = y + 0.379
    grip = face + 0.041
    for side in (-1, 1):
        door = x + side * 0.586
        slab(green, door, y + 0.346, 0.47, 0.562, 0.066, 0.787)
        slab(velvet, door, face + 0.005, 0.47, 0.418, 0.022, 0.647)
        pull = x + side * 0.341
        for z in (0.555, 0.755):
            shaft(bronze, (pull, face, z), (pull, grip, z), 0.012, 10)
        post(brass, pull, grip, 0.525, 0.26, 0.016, 10)
    for z in (0.199, 0.47, 0.741):
        slab(green, x, y + 0.346, z, 0.562, 0.066, 0.245)
        for mount in (x - 0.1, x + 0.1):
            shaft(bronze, (mount, face, z), (mount, grip, z), 0.012, 10)
        shaft(brass, (x - 0.13, grip, z), (x + 0.13, grip, z), 0.016, 10)
    plant(4.09, y, 0.9785, 0.446, linen, radians(108))
    post(bronze, x, y, 0.978, 0.064, 0.232, 24)
    post(brass, x, y, 1.04, 0.204, 0.049)
    center = Vector((x, y, 1.645))
    globe(brass, center, 0.12)
    torus(brass, center, 0.43, 0.027, True, 52)
    torus(bronze, center, 0.38, 0.022, count=48)
    for j in (-1, 1):
        shaft(brass, (x + j * 0.31, y, center.z), (x + j * 0.43, y, center.z), 0.009)

        def point(a, slope=j):
            return center + Vector((0.31 * cos(a), 0.21 * sin(a), slope * 0.26 * sin(a)))

        delta = Vector((0.19 * j, 0, 0.42))
        shaft(brass, center - delta, center + delta, 0.01, 8)
        for i in range(32):
            shaft(brass, point(i * pi / 16), point((i + 1) * pi / 16), 0.012, 6)
    light((3.4, -5.05, 3.83), center, 58, amber, 0.6)
    letters("RYAN BROWN", (-3.7, -5.908, 2.38), 0.28, paper, pi)
    letters("ZERNIKE PRECISION OPTICS", (-3.7, -5.908, 2.12), 0.117, paper, pi)
    light((-3.74, -5.13, 3.55), (-3.74, -5.91, 2.27), 34, amber, 2.1, 0.32)


def letters(text, pos, size, mat, angle=0, *, flat=False):
    curve = bpy.data.curves.new(text, "FONT")
    curve.body, curve.size, curve.align_x = text, size, "CENTER"
    if flat:
        curve.resolution_u = 2
    else:
        curve.extrude = 0.002
    curve.space_character = 1.13
    curve.materials.append(mat)
    obj = bpy.data.objects.new(text, curve)
    obj.location = pos
    obj.rotation_euler = (pi / 2, 0, angle)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    if flat:
        obj.data.transform(obj.matrix_world)
        mesh(mat).from_mesh(obj.data)
        bpy.data.objects.remove(obj, do_unlink=True)


def add_finishes(room, colors):
    # Keep the editable scene textured without multiplying these maps into the light bake.
    prints = bpy.data.images.load(str(dest / "finishes.webp"))
    prints.pack()
    for i, mat in enumerate(colors):
        if mat not in (*wood, canvas, relief):
            continue
        mat = mat.copy()
        room.data.materials[i] = mat
        tree = mat.node_tree
        uv = tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "Finishes"
        texture = tree.nodes.new("ShaderNodeTexImage")
        texture.image = prints
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.inputs[1].default_value = mat.diffuse_color
        tree.links.new(uv.outputs[0], texture.inputs[0])
        tree.links.new(texture.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])
    sky = bpy.data.images.load(str(dest / "twilight.webp"))
    sky.pack()
    tree = scene.world.node_tree
    tex = tree.nodes.new("ShaderNodeTexEnvironment")
    tex.image = sky
    tree.links.new(tex.outputs[0], tree.nodes["Background"].inputs[0])


def sculpt_map(atlas, panel, layers):
    """Replace the flat panel with terrain, keeping both texture layers registered."""
    with np.load(root / "artwork/california.npz") as data:
        points, triangles = data["vertices"], data["triangles"]
    a, b, _, d = panel.loops
    across, up = b.vert.co - a.vert.co, d.vert.co - a.vert.co
    # Exaggerate vertical distances about 17 times at the scale of the framed map.
    normal = across.cross(up).normalized() * 0.000026
    width, height, _ = map(int, points.max(axis=0))
    # End the bevel at the backing so coastal slopes don't shade the flat margins.
    points[points[:, 2] < 100, 2] = 0
    verts = []
    mapping = {}
    for x, y, elevation in points:
        s, t = float(x) / width, float(y) / height
        vert = atlas.verts.new(a.vert.co + across * s + up * t + normal * float(elevation))
        verts.append(vert)
        mapping[vert] = [
            a[layer].uv.lerp(b[layer].uv, s) + (d[layer].uv - a[layer].uv) * t for layer in layers
        ]
    for indices in triangles:
        face = atlas.faces.new([verts[i] for i in indices])
        face.material_index = panel.material_index
        face.smooth = any(points[indices, 2])
        for loop in face.loops:
            for layer, coord in zip(layers, mapping[loop.vert]):
                loop[layer].uv = coord
    bmesh.ops.delete(atlas, geom=list(panel.verts), context="VERTS")


def smooth_lighting(img, panels):
    pixels = np.empty((img.size[1], img.size[0], 4), dtype=np.float32)
    img.pixels.foreach_get(pixels.ravel())
    # A soft falloff over four texels (about 6 cm) keeps the lamp gradients intact.
    kernel = np.array([1, 4, 9, 15, 18, 15, 9, 4, 1], dtype=np.float32)
    radius = len(kernel) // 2
    for x, y, w, h in panels:
        patch = pixels[y : y + h, x : x + w, :3]
        for axis in (0, 1):
            rows = np.moveaxis(patch, axis, 0)
            padded = np.pad(rows, ((radius, radius), (0, 0), (0, 0)), mode="edge")
            rows[:] = sum(k * padded[i : i + len(rows)] for i, k in enumerate(kernel)) / kernel.sum()
    img.pixels.foreach_set(pixels.ravel())


def bake():
    resolution = int(os.getenv("ATLAS_SIZE", "3072"))
    size = 100
    padding = 4
    atlas = bmesh.new()
    uv = atlas.loops.layers.uv.new("UVMap")
    details = atlas.loops.layers.uv.new("Finishes")
    colors = list(geometry)
    rects = []
    for mat, f, print_rect in surfaces:
        pts = [v.co.copy() for v in f.verts]
        w, h = (pts[0] - pts[1]).length, (pts[1] - pts[2]).length
        if print_rect:
            x, y, dx, dy = print_rect
            coords = [(x, y + dy), (x + dx, y + dy), (x + dx, y), (x, y)]
        else:
            coords = [(1970, 1770)] * 4  # Unprinted white patch
        if mat == relief:
            # Keep north up and allocate extra texels for the shadows between ridges.
            w, h = w * 4, h * 4
        elif h > w:
            coords = coords[1:] + coords[:1]
            pts = pts[1:] + pts[:1]
            w, h = h, w
        if mat in wood:
            dx, dy = min(2010, 240 * w), min(480, 240 * h)
            x, y = rng.uniform(12, 2036 - dx), rng.uniform(12, 500 - dy)
            coords = [(x, y + dy), (x + dx, y + dy), (x + dx, y), (x, y)]
        rects.append((w, h, mat, pts, coords))
        geometry[mat].faces.remove(f)
    rects.sort(key=lambda r: (-r[1], -r[0]))
    while True:
        x = y = row = 0
        packed = []
        for w, h, *_ in rects:
            w, h = max(2, round(w * size)), max(2, round(h * size))
            if x + w + 2 * padding > resolution:
                y += row
                x = row = 0
            packed.append((x + padding, y + padding, w, h))
            x += w + padding * 2
            row = max(row, h + padding * 2)
        if y + row <= resolution:
            break
        size -= 1
        if size <= 0:
            raise ValueError("Increase ATLAS_SIZE")
    print(f"Packing {len(rects)} surfaces at {size} px/m", flush=True)
    panels = []
    for (width, _, mat, pts, coords), (x, y, w, h) in zip(rects, packed):
        if mat == plaster and width > 1:  # The small book covers share the plaster color.
            panels.append((x, y, w, h))
        face = atlas.faces.new([atlas.verts.new(p) for p in pts])
        face.material_index = colors.index(mat)
        corners = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        for loop, (u, v), (s, t) in zip(face.loops, corners, coords):
            loop[details].uv = (s / 2048, 1 - t / 2048)
            loop[uv].uv = (u / resolution, v / resolution)
        if mat == relief:
            sculpt_map(atlas, face, (uv, details))
    props = []
    for mat, bm in geometry.items():
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        if bm.faces:
            obj = make_object(mat.name, bm, [mat])
            if mat in (green, velvet, clay, linen, gold, rust, curtain_cloth, *leaves):
                props.append(obj)
    room = make_object("Architecture", atlas, colors)
    room.data.uv_layers.active_index = 0
    room["table"] = table_bounds
    room["glows"] = [n for point in glows for n in point]
    room["obstacles"] = [n for bounds in obstacles for n in bounds]
    room["steam"] = steam
    bpy.context.view_layer.objects.active = room
    room.select_set(True)
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    if os.getenv("OPTIX") and prefs.get_devices_for_type("OPTIX"):
        prefs.compute_device_type = "OPTIX"
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == "OPTIX"
        scene.cycles.device = "GPU"
    scene.cycles.samples = int(os.getenv("SAMPLES", "96"))
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    img = bpy.data.images.new("Irradiance", resolution, resolution, float_buffer=True)
    for m in colors:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = img
        m.node_tree.nodes.active = node
    bpy.ops.object.bake(
        type="DIFFUSE", pass_filter={"COLOR", "DIRECT", "INDIRECT"}, margin=4, margin_type="EXTEND"
    )
    smooth_lighting(img, panels)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 93
    scene.render.image_settings.color_mode = "RGB"
    img.save_render(str(dest / "architecture.webp"), scene=scene)
    for m in colors:
        m.node_tree.nodes.remove(m.node_tree.nodes.active)
    # Cycles can bake directly to the vertices of soft furnishings and foliage.
    # This keeps the round forms smooth without hundreds of small islands in the light map.
    room.select_set(False)
    for obj in props:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = props[0]
    bpy.ops.object.join()
    soft = bpy.context.object
    soft.name = "Furnishings"
    soft.data.color_attributes.new(name="Light", type="BYTE_COLOR", domain="POINT")
    samples = scene.cycles.samples
    scene.cycles.samples = 256
    bpy.ops.object.bake(
        type="DIFFUSE", pass_filter={"COLOR", "DIRECT", "INDIRECT"}, target="VERTEX_COLORS"
    )
    scene.cycles.samples = samples
    soft.select_set(False)
    room.select_set(True)
    bpy.context.view_layer.objects.active = room
    if path := os.getenv("BLEND_FILE"):
        add_finishes(room, colors)
        camera = bpy.data.objects.new("Entry", bpy.data.cameras.new("Entry"))
        scene.collection.objects.link(camera)
        camera.location = (-1.54, -4.81, 1.73)
        camera.rotation_euler = (
            (Vector((0, 0, 1.49)) - camera.location).to_track_quat("-Z", "Y").to_euler()
        )
        camera.data.lens = 16.1
        scene.camera = camera
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.overlay.show_overlays = False
                area.spaces.active.shading.color_type = "MATERIAL"
    articulate_doors(room)
    if path:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(path).resolve()))
    web_materials(room, soft)


def web_materials(room, soft):
    # The closed leaves and temporary light blocker shadow the back of the
    # sill, jambs and lintel. Sample only the lit depth of each face when
    # exporting the working doors. Keep the full wood grain on UV1.
    mesh = room.data
    light = mesh.uv_layers["UVMap"].data
    lining = {(0, -5.965, 0.01), (1.22, -5.99, 1.545), (0, -5.99, 3.09)}
    edges = {}
    for face in mesh.polygons:
        x, y, z = face.center
        center = round(abs(x), 3), round(y, 3), round(z, 3)
        if center in ((0, -5.86, 0.005), (0, -6.07, 0.005)):
            edges[center[1]] = face.loop_indices
        if center not in lining:
            continue
        # The atlas packs the short side (depth) along V.
        mid_v = sum(light[i].uv.y for i in face.loop_indices) / 4
        for i in face.loop_indices:
            if mesh.vertices[mesh.loops[i].vertex_index].co.y < -6:
                light[i].uv.y = mid_v
    # The rear lip of the sill was entirely covered by the blocker.
    for rear, front in zip(edges[-6.07], edges[-5.86]):
        light[rear].uv = light[front].uv

    soft.data.materials.clear()
    soft.data.materials.append(material("Baked props", "ffffff"))
    baked = material("Baked", "ffffff")
    for obj in scene.objects:
        if obj == room or obj.get("labPanel"):
            obj.data.materials.clear()
            obj.data.materials.append(baked)


def make_object(name, bm, materials):
    data = bpy.data.meshes.new(name)
    if name in ("Fringes", "Readout"):
        uv = bm.loops.layers.uv.new("UVMap")
        for face in bm.faces:
            for loop in face.loops:
                x, _, z = loop.vert.co
                if name == "Fringes":
                    u, v = (x - 0.275) / 0.9, (z - 1.91) / 0.9
                else:
                    u, v = (x + 2) / 1.44, (z - 1.57) / 0.81
                loop[uv].uv = (u + 0.5, v + 0.5)
    bm.normal_update()
    bm.to_mesh(data)
    for mat in materials:
        data.materials.append(mat)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    bm.free()
    return obj


architecture()
chandelier()
rug()
table_bounds = bench()
workstation()
telescope()
desk_details()
library()
lounge()
entrance()
place_prop(slr_camera, (-4.02, desk_y - 0.25, 0.925), 46, scale=0.62)
place_prop(go_board, (3.736, -3.635, 0.579), -72, scale=0.62)
place_prop(poppies, (4.756, 1.635, 0.579), -65)
place_prop(radio, (2.76, -5.406, 0.9785), 176)
bake()
bpy.ops.export_scene.gltf(
    filepath=str(dest / "observatory.glb"),
    export_extras=True,
    export_vertex_color="ACTIVE",
    export_yup=True,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
