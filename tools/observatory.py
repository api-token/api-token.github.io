import os
from itertools import pairwise
from math import cos, pi, sin
from pathlib import Path
from random import Random

import bmesh
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
dest = root / "public" / "models"
rng = Random(21)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Blue hour")
scene.world.color = (0.05, 0.11, 0.23)
geometry = {}
surfaces = []
obstacles = []


def material(name, color, metal=0, rough=0.55, emit=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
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


concrete = material("Concrete", "484951")
floor = material("Basalt", "343842")
stone = material("Stone", "67696d")
graphite = material("Graphite", "343940")
black = material("Anodized", "20252b", 0.48, 0.36)
rubber = material("Rubber", "121419")
steel = material("Steel", "858b95", 0.8, 0.31)
silver = material("Alloy", "d2d5dc", 0.76, 0.26)
brass = material("Brass", "db974f", 0.75, 0.3)
copper = material("Copper", "aa6641", 0.55, 0.4)
wood = material("Oak", "9d6846")
paper = material("Vellum", "d1c4ab")
red = material("Vermilion", "c6321b", 0.25)
glass = material("Lens", "244768", 0.82, 0.12)
warm = material("Tungsten", "ffce92", emit=4)
white = material("Ceramic", "fff5e2", emit=2)
signal = material("Ruby", "ff2008", emit=5)
beam = material("Beam", "ff1608", emit=4)
display = material("Fringes", "42100b", emit=1)
screen = material("Readout", "102127", emit=1)
leaf = material("Fern", "416355")


def mesh(mat):
    if mat not in geometry:
        geometry[mat] = bmesh.new()
    return geometry[mat]


def block(mat, center, size, bevel=0, bake=False, angle=0):
    bm = mesh(mat)
    verts = bmesh.ops.create_cube(bm, size=1)["verts"]
    for v in verts:
        x, y, z = (a * b for a, b in zip(v.co, size))
        v.co = Vector(center) + Vector((x * cos(angle) - y * sin(angle), y * cos(angle) + x * sin(angle), z))
    if bevel:
        bmesh.ops.bevel(
            bm,
            geom=list({e for v in verts for e in v.link_edges}),
            offset=min(bevel, min(size) * 0.45),
            segments=2,
            affect="EDGES",
        )
    elif bake:
        for face in dict.fromkeys(f for v in verts for f in v.link_faces):
            surfaces.append((mat, face))


def slab(mat, x, y, z, w, d, h):
    block(mat, (x, y, z), (w, d, h), bake=True)


def shaft(mat, a, b, r, sides=24, top=None):
    bm = mesh(mat)
    a, b = Vector(a), Vector(b)
    axis = b - a
    rot = axis.to_track_quat("Z", "Y")
    verts = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=sides, radius1=r, radius2=r if top is None else top, depth=axis.length
    )["verts"]
    for v in verts:
        v.co = (a + b) / 2 + rot @ v.co


def post(mat, x, y, bottom, height, r, sides=24):
    shaft(mat, (x, y, bottom), (x, y, bottom + height), r, sides)


def torus(mat, center, radius, tube, vertical=False, count=64):
    bm = mesh(mat)
    loops = []
    for i in range(count):
        ring = []
        for j in range(8):
            a, b = 2 * pi * i / count, 2 * pi * j / 8
            r = radius + tube * cos(b)
            x, y, z = r * cos(a), r * sin(a), tube * sin(b)
            ring.append(bm.verts.new(Vector(center) + Vector((x, -z, y) if vertical else (x, y, z))))
        loops.append(ring)
    for i, row in enumerate(loops):
        prev = loops[i - 1]
        for j in range(8):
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
    obstacles.append([x - w / 2, -y - d / 2, x + w / 2, -y + d / 2])


def architecture():
    for i in range(8):
        for j in range(8):
            slab(floor, i * 1.5 - 5.25, j * 1.5 - 5.25, -0.05, 1.495, 1.495, 0.10)
    block(rubber, (0, 0, -0.13), (12, 12, 0.08))
    for i in range(8):
        x = i * 1.5 - 5.25
        slab(graphite, x, 0, 4.88, 1.48, 12, 0.16)
        slab(concrete, x, -6, 2.4, 1.493, 0.18, 4.8)
        block(black, (x - 0.75, 0, 4.68), (0.11, 12, 0.25))
    for side in [-1, 1]:
        obstacle(6.1 * side, 0, 0.4, 13)
        obstacle(0, 6.1 * side, 13, 0.4)
        for y in [-5.6, -3, 0, 3, 5.6]:
            block(black, (side * 3, y, 4.46), (6, 0.16, 0.34))
            block(steel, (side * 3, y, 4.29), (6, 0.23, 0.026))
        for i in range(3):
            x = side * (4.4 + i * 0.17)
            shaft(steel, (x, -6, 4.15), (x, 6, 4.15), 0.059)
        for y in (-4.2, 0, 4.2):
            block(black, (side * 3.7, y, 4.08), (0.18, 2.9, 0.13))
            block(warm, (side * 3.7, y, 4), (0.085, 2.78, 0.025))
            light((side * 3.7, y, 3.97), (side * 4.8, y, 0), 95, (1, 0.54, 0.27), 0.14, 2.7)

    for i in range(8):
        slab(concrete, -6, i * 1.5 - 5.25, 2.4, 0.2, 1.494, 4.8)
    for i in range(2):
        slab(concrete, -5.25 + i * 1.5, 6, 2.4, 1.49, 0.25, 4.8)
    for i in range(3):
        slab(concrete, 6, -5.25 + i * 1.5, 2.4, 0.2, 1.494, 4.8)

    for i in range(5):
        x = -3 + i * 2.2
        block(black, (x, 5.86, 2.4), (0.12, 0.2, 4.8))
        block(steel, (x, 5.75, 2.4), (0.028, 0.02, 4.8))
    for i in range(4):
        block(black, (5.86, -1.5 + i * 1.85, 2.4), (0.2, 0.1, 4.8))
    for z, height in ((0.27, 0.54), (4.38, 0.84), (3.48, 0.045), (0.96, 0.06)):
        slab(graphite, 1.5, 5.95, z, 9, 0.22, height)
        slab(graphite, 5.95, 2.25, z, 0.22, 7.5, height)
    slab(wood, 1.5, 5.74, 0.56, 9, 0.39, 0.07)
    slab(wood, 5.74, 2.25, 0.56, 0.39, 7.5, 0.07)
    light((1.4, 6.2, 2.3), (0, 0, 0.55), 1040, (0.12, 0.35, 1), 8, 3)
    light((6.2, 2.4, 2.4), (0, 2, 0.3), 780, (0.13, 0.38, 1), 6, 2.7)

    for i in range(26):
        slab(wood, -5.77, -5.8 + i * 0.13, 2.25, 0.17, 0.066, 4.5)
    for i in range(24):
        slab(wood, 5.8, -5.78 + i * 0.165, 2.2, 0.16, 0.095, 4.4)
    for side in [-1, 1]:
        slab(black, side * 5.78, -3.6, 0.13, 0.24, 4.6, 0.25)
        block(warm, (side * 5.64, -3.6, 0.2), (0.02, 4.55, 0.022))
        light((side * 5.5, -3.6, 0.28), (side * 5.9, -3.6, 0.02), 36, (1, 0.37, 0.13), 0.08, 4)
    slab(black, 0, -5.78, 1.65, 2.98, 0.22, 3.3)
    for side in [-1, 1]:
        slab(graphite, side * 0.655, -5.63, 1.53, 1.28, 0.12, 3.05)
        slab(black, side * 0.65, -5.55, 1.83, 1.05, 0.05, 0.56)
        block(steel, (side * 0.29, -5.48, 1.12), (0.055, 0.09, 0.48), 0.012)
        block(warm, (side * 1.43, -5.655, 1.64), (0.02, 0.03, 3.22))
    block(signal, (0, -5.643, 3.18), (0.56, 0.06, 0.03))
    obstacle(0, -5.8, 3, 0.65)
    for i in range(42):
        shaft(black, (-5.8, -5.46 + i * 0.27, 4.08), (-5.4, -5.46 + i * 0.27, 4.08), 0.032, 10)
    for x in (-5.4, -5.55):
        shaft(copper, (x, -5.9, 4.08), (x, 5.9, 4.08), 0.074)

    for r, z, t, mat in [
        (1.95, 3.32, 0.073, black),
        (1.95, 3.253, 0.03, white),
        (1.84, 3.32, 0.027, brass),
        (1.95, 3.39, 0.018, steel),
    ]:
        torus(mat, (0, 0, z), r, t, count=128)
    for i in range(8):
        a = i * pi / 4
        x, y = 1.95 * cos(a), 1.95 * sin(a)
        post(black, x, y, 3.34, 1.46, 0.013, 8)
        post(brass, x, y, 3.36, 0.12, 0.032)
        light((x, y, 3.21), (x * 0.6, y * 0.6, 0), 43, (1, 0.78, 0.6), 0.9)


def bench():
    obstacle(0, 0, 4.32, 2.04)
    for x in (-1.64, 1.64):
        for y in (-0.7, 0.7):
            for z, h, r, mat in [
                (0, 0.08, 0.24, rubber),
                (0.08, 0.58, 0.21, black),
                (0.66, 0.03, 0.22, brass),
                (0.69, 0.105, 0.176, steel),
            ]:
                post(mat, x, y, z, h, r, 40)
            for i in range(6):
                post(steel, x, y, 0.15 + i * 0.07, 0.009, 0.214)
        slab(graphite, x, 0, 0.35, 0.25, 1.3, 0.4)
    slab(black, 0, 0, 0.75, 4.14, 1.94, 0.13)
    slab(graphite, 0, 0, 0.87, 4.31, 2.02, 0.16)
    slab(stone, 0, 0, 0.977, 4.32, 2.04, 0.054)
    for y in (-1.017, 1.017):
        block(steel, (0, y, 0.807), (4.3, 0.02, 0.021))
        block(brass, (0, y, 0.942), (4.3, 0.02, 0.009))
        for i in range(21):
            x = i * 0.204 - 2.04
            shaft(silver, (x, y - 0.01, 0.876), (x, y + 0.01, 0.876), 0.013, 10)
    for i in range(43):
        for j in range(20):
            post(rubber, (i - 21) * 0.1, (j - 9.5) * 0.1, 1.004, 0.001, 0.009, 6)
    for x in [-2.4, 2.4]:
        for y in [-1.32, 1.32]:
            block(paper, (x, y * 0.81, 0.003), (0.026, 0.52, 0.004))
            block(paper, (x * 0.89, y, 0.003), (0.555, 0.026, 0.004))

    block(black, (-1.54, -0.38, 1.24), (1, 0.48, 0.43), 0.035)
    block(red, (-1.56, -0.38, 1.36), (0.98, 0.49, 0.13), 0.018)
    for i in range(14):
        block(rubber, (-1.93 + 0.052 * i, -0.38, 1.46), (0.025, 0.38, 0.028))
    for i in range(3):
        shaft(
            [signal, warm, steel][i], (-1.9 + i * 0.062, -0.645, 1.17), (-1.9 + i * 0.062, -0.61, 1.17), 0.015
        )
    shaft(silver, (-1.05, -0.38, 1.36), (-0.92, -0.38, 1.36), 0.108)
    shaft(black, (-1, -0.38, 1.36), (-0.86, -0.38, 1.36), 0.075)

    for x, y, r in [
        (-0.56, -0.38, 0.16),
        (0.45, -0.38, 0.104),
        (1.56, -0.38, 0.15),
        (1.56, 0.46, 0.155),
        (-0.53, 0.46, 0.136),
        (-1.65, 0.46, 0.14),
    ]:
        block(black, (x, y, 1.03), (0.31, 0.29, 0.05), 0.012)
        post(steel, x, y, 1.05, 0.15, 0.059)
        post(black, x, y, 1.06, 0.08, 0.078)
        post(brass, x, y, 1.185, 0.018, 0.063)
        post(silver, x, y, 1.2, 0.16 - r * 0.6, 0.035)
        shaft(black, (x, y - 0.115, 1.12), (x, y, 1.12), 0.027)
        a = pi / 4 if x > 1 else 0

        center = Vector((x, y, 1.36))
        normal = Vector((cos(a), sin(a), 0))
        for mat, half_depth, radius in [
            (black, 0.045, r),
            (brass, 0.051, r * 0.88),
            (glass, 0.055, r * 0.76),
        ]:
            offset = normal * half_depth
            shaft(mat, center - offset, center + offset, radius, 48)
        for dy in [-0.115, 0.115]:
            for dx in [-0.12, 0.12]:
                post(silver, x + dx, y + dy, 1.054, 0.008, 0.012, 8)
        post(black, x, y, 1.36 + r - 0.02, 0.069, 0.025)
        post(silver, x, y, 1.36 + r + 0.045, 0.02, 0.026)
    path = [(-0.88, -0.38), (1.56, -0.38), (1.56, 0.46), (-1.65, 0.46)]
    for (x, y), (u, v) in pairwise(path):
        shaft(beam, (x, y, 1.36), (u, v, 1.36), 0.006, 8)
    for x, y in path:
        light((x, y, 1.28), (x, y, 1), 9, (1, 0.008, 0.002), 0.22)
    for x in [-0.1, 0.65]:
        post(black, x, 0.72, 1.02, 0.61, 0.046)
        block(black, (x, 0.72, 1.03), (0.22, 0.28, 0.05), 0.01)
    for mat, y, r in [
        (black, 0.76, 0.586),
        (steel, 0.638, 0.556),
        (black, 0.616, 0.54),
        (brass, 0.596, 0.491),
        (rubber, 0.58, 0.48),
        (display, 0.565, 0.45),
    ]:
        depth = 0.3 if r == 0.586 else 0.028
        shaft(mat, (0.275, y + depth / 2, 1.91), (0.275, y - depth / 2, 1.91), r, 96)
    for i in range(48):
        a = i * pi / 24
        x, z = 0.275 + 0.515 * cos(a), 1.91 + 0.515 * sin(a)
        shaft(silver, (x, 0.599, z), (x, 0.589, z), 0.015 if i % 4 == 0 else 0.005, 8)
    light((0.28, 0.46, 1.91), (0.28, -0.6, 1), 52, (1, 0.012, 0.003), 0.8)


def workshop():
    slab(wood, -2, 5.08, 0.88, 5.8, 1, 0.09)
    obstacle(-2, 5.08, 5.8, 1.03)
    for x in [-4.43, -3.47, -0.61, 0.36]:
        slab(graphite, x, 5.13, 0.45, 0.91, 0.84, 0.82)
        for j in range(4):
            z = 0.17 + 0.19 * j
            slab(black, x, 4.68, z, 0.885, 0.045, 0.174)
            block(steel, (x, 4.64, z + 0.035), (0.31, 0.052, 0.018))
    for x in [-2.61, -1.4]:
        block(black, (x, 5.16, 0.95), (0.44, 0.26, 0.04), 0.018)
        post(steel, x, 5.18, 0.96, 0.47, 0.04)
        block(black, (x, 5.15, 1.49), (1.19, 0.09, 0.72), 0.028)
        block(screen, (x, 5.1, 1.49), (1.13, 0.008, 0.64))
        block(black, (x, 4.78, 0.942), (0.52, 0.19, 0.03), 0.012)
        for i in range(5):
            block(steel, (x, 4.71 + i * 0.035, 0.96), (0.48, 0.014, 0.006))
        light((x, 5.04, 1.43), (x, 4.56, 0.87), 13, (0.26, 0.59, 1), 0.69)
    post(black, -2, 3.7, 0.03, 0.44, 0.05)
    for i in range(5):
        a = i * pi * 0.4
        x, y = -2 + 0.31 * cos(a), 3.7 + 0.31 * sin(a)
        shaft(steel, (-2, 3.7, 0.15), (x, y, 0.07), 0.026)
        post(rubber, x, y, 0.01, 0.07, 0.047)
    post(black, -2, 3.7, 0.46, 0.103, 0.342, 48)
    torus(steel, (-2, 3.7, 0.282), 0.22, 0.015)
    obstacle(-2, 3.7, 0.64, 0.64)

    slab(graphite, -5.52, 0.7, 0.46, 0.73, 5.68, 0.92)
    slab(wood, -5.45, 0.7, 0.946, 0.94, 5.82, 0.082)
    obstacle(-5.5, 0.7, 1.14, 5.95)
    for j in range(6):
        y = j * 0.94 - 1.65
        slab(black, -5.12, y, 0.49, 0.034, 0.913, 0.76)
        block(steel, (-5.08, y, 0.77), (0.04, 0.34, 0.024))
        for i in range(3):
            z = 1.71 + i * 0.59
            if j == 0:
                slab(wood, -5.65, 0.7, z, 0.5, 5.8, 0.065)
                block(warm, (-5.47, 0.7, z - 0.042), (0.038, 5.58, 0.014))
                light((-5.47, 0.7, z - 0.059), (-5.8, 0.7, z - 0.55), 30, (1, 0.38, 0.12), 0.08, 5.56)
            if (i + j) % 3:
                block(graphite, (-5.66, y, z + 0.19), (0.36, 0.72, 0.31), 0.017)
                block(black, (-5.65, y, z + 0.325), (0.396, 0.75, 0.046), 0.009)
                block(paper, (-5.475, y + 0.13, z + 0.2), (0.006, 0.21, 0.078))
                block(steel, (-5.469, y - 0.13, z + 0.2), (0.02, 0.13, 0.04))
            else:
                for n in range(7):
                    h = rng.uniform(0.25, 0.46)
                    block(
                        rng.choice([wood, brass, red, paper, black, steel]),
                        (-5.66, y - 0.32 + n * 0.093, z + 0.033 + h / 2),
                        (0.3, 0.087, h),
                    )
        for i in range(3):
            x = -5.28
            post(steel, x, y - 0.23 + i * 0.23, 0.99, 0.04, 0.087)
            post(black, x, y - 0.23 + i * 0.23, 1.03, 0.15 + i * 0.025, 0.062)
            post(brass, x, y - 0.23 + i * 0.23, 1.14 + i * 0.025, 0.009, 0.064)

    for x in [2.3, 3.52, 4.74, -3.75]:
        obstacle(x, -5.46, 1.2, 0.88)
        slab(black, x, -5.47, 1.19, 1.17, 0.8, 2.38)
        for dx in [-0.28, 0.28]:
            slab(graphite, x + dx, -5.045, 1.19, 0.548, 0.05, 2.23)
            for i in range(6):
                block(rubber, (x + dx, -5.017, 1.92 + i * 0.035), (0.3, 0.012, 0.017))
            block(steel, (x + dx, -4.99, 1.08), (0.038, 0.05, 0.27), 0.009)
            block(paper, (x + dx, -5.012, 1.67), (0.2, 0.012, 0.066))
    for x, y in [(-5.18, -4), (4.96, -1.27), (5.02, 5.08)]:
        obstacle(x, y, 0.72, 0.72)
        shaft(graphite, (x, y, 0), (x, y, 0.62), 0.28, 28, 0.36)
        torus(brass, (x, y, 0.598), 0.357, 0.008)
        for i in range(26):
            a = rng.uniform(0, 2 * pi)
            tip = Vector(
                (
                    x + cos(a) * rng.uniform(0.29, 0.69),
                    y + sin(a) * rng.uniform(0.29, 0.69),
                    rng.uniform(1.1, 2),
                )
            )
            base = Vector((x, y, 0.6))
            mid = base.lerp(tip, 0.62) + Vector((0, 0, 0.27))
            delta = Vector((-sin(a) * 0.082, cos(a) * 0.082, 0.025))
            shaft(leaf, base, mid, 0.009, 5)
            bm = mesh(leaf)
            points = [base, mid + delta, tip, mid - delta]
            v = [bm.verts.new(p) for p in points]
            bm.faces.new(v)

    obstacle(4.1, 3, 1.55, 1.55)
    for i in range(3):
        a = i * 2 * pi / 3
        foot = Vector((4.1 + 0.77 * cos(a), 3 + 0.77 * sin(a), 0.04))
        top = Vector((4.1, 3, 1.26))
        shaft(wood, foot, top, 0.049, 10, 0.075)
        shaft(black, foot, foot.lerp(top, 0.19), 0.058, 10)
    post(black, 4.1, 3, 1.19, 0.24, 0.16)
    post(brass, 4.1, 3, 1.33, 0.03, 0.165)
    axis = Vector((0.2, 0.93, 0.31)).normalized()
    pivot = Vector((4.1, 3, 1.5))
    for a, b, r, mat in [
        (-0.9, -0.57, 0.045, black),
        (-0.72, -0.42, 0.077, brass),
        (-0.57, 0.64, 0.154, paper),
        (-0.58, -0.51, 0.17, black),
        (-0.27, -0.19, 0.17, steel),
        (0.15, 0.22, 0.17, steel),
        (0.54, 0.635, 0.17, brass),
        (0.636, 0.65, 0.148, glass),
    ]:
        shaft(mat, pivot + axis * a, pivot + axis * b, r, 40)


def letters(text, pos, size, mat, angle=0):
    curve = bpy.data.curves.new(text, "FONT")
    curve.body, curve.size, curve.align_x = text, size, "CENTER"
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


def details():
    def cable(points, mat, r):
        for a, b in pairwise(points):
            shaft(mat, a, b, r, 8)

    for j in range(2):
        points = []
        for i in range(39):
            t = i / 38
            points.append(
                (
                    -1.93 + j * 0.11 + 1.88 * t,
                    -0.15 + 0.86 * t + 0.14 * sin(4 * pi * t),
                    1.019 + 0.013 * j + 0.13 * (1 - t) ** 17 + 0.029 * t**12,
                )
            )
        cable(points, red if j else rubber, 0.011)
    for i in range(3):
        torus(rubber, (1.08, 0.26, 1.021 + i * 0.012), 0.19 + i * 0.018, 0.009)
    for i in range(2):
        x = -1.87 + i * 0.95
        cable(
            [
                (x, -0.58, 1.04),
                (x, -0.8, 1.024),
                (x, -1.024, 1.018),
                (x, -1.055, 0.97),
                (x, -1.12, 0.51),
                (x + 0.09, -1.12, 0.36),
                (x + 0.25, -1.095, 0.31),
                (x + 0.39, -1.08, 0.4),
                (x + 0.52, -0.82, 0.7),
            ],
            rubber,
            0.013,
        )
    block(black, (1.41, -0.786, 1.06), (0.75, 0.325, 0.111), 0.018)
    for i in range(5):
        x = 1.53 + i * 0.046
        post(signal if i < 3 else steel, x, -0.732, 1.117, 0.01, 0.009, 12)
    for i in range(3):
        x = 1.245 + i * 0.234
        post(steel, x, -0.83, 1.11, 0.023, 0.069, 32)
        post(black, x, -0.83, 1.13, 0.037, 0.057, 32)
        block(warm, (x, -0.867, 1.168), (0.005, 0.032, 0.003))
    for i in range(2):
        block(rubber, (-0.21, -0.793, 1.022 + i * 0.039), (0.51, 0.317, 0.035), 0.009)
        block(paper, (-0.21, -0.793, 1.035 + i * 0.038), (0.494, 0.3, 0.021))
    for i in range(12):
        x = -0.425 + i * 0.036
        block(graphite, (x, -0.775, 1.084), (0.002, 0.26, 0.001))
    for i in range(6):
        block(graphite, (-0.217, -0.884 + i * 0.043, 1.084), (0.43, 0.002, 0.001))
    cable([(-0.425 + i * 0.014, -0.783 + sin(i * 0.4) * 0.072, 1.086) for i in range(30)], red, 0.002)
    shaft(brass, (0.1, -0.91, 1.018), (0.19, -0.67, 1.018), 0.012, 12)

    for x in [-4.17, -0.11]:
        post(black, x, 4.88, 0.924, 0.043, 0.154)
        post(steel, x, 4.88, 0.967, 0.017, 0.146)
        shaft(black, (x, 4.88, 0.98), (x - 0.21, 4.91, 1.48), 0.021)
        shaft(black, (x - 0.21, 4.91, 1.48), (x + 0.07, 4.87, 1.73), 0.018)
        shaft(brass, (x - 0.21, 4.94, 1.48), (x - 0.21, 4.88, 1.48), 0.043)
        shaft(black, (x + 0.09, 4.87, 1.72), (x + 0.09, 4.87, 1.51), 0.043, 32, 0.169)
        post(warm, x + 0.09, 4.87, 1.505, 0.01, 0.159)
        light((x + 0.09, 4.87, 1.49), (x + 0.09, 4.9, 0.91), 19, (1, 0.54, 0.29), 0.19)
        for j in range(3):
            block(paper, (x + 0.13, 4.81, 0.939 + 0.026 * j), (0.33, 0.33, 0.025), angle=j * 0.21)

    for x in [-2.1, 2.1]:
        block(black, (x, -5.87, 3.65), (0.28, 0.07, 0.27))
        letters("III", (x, -5.82, 3.58), 0.18, signal, pi)
    for j in range(3):
        block(black, (-5.64, -3.92, 2.44 + j * 0.37), (0.062, 2.24, 0.34))
    letters("RYAN BROWN", (-5.6, -3.92, 2.72), 0.264, white, pi / 2)
    letters("PRECISION OPTICS", (-5.6, -3.92, 2.408), 0.111, warm, pi / 2)


def signage():
    letters("01", (-4.49, 5.861, 2.25), 1.74, white)
    letters("O P T I C S", (-4.5, 5.86, 1.9), 0.23, warm)
    block(signal, (-4.48, 5.85, 3.71), (1.85, 0.035, 0.033))
    light((-4.5, 5.68, 3.7), (-4.5, 5.97, 3.58), 9, (1, 0.018, 0.002), 1.7, 0.04)
    letters("O B S E R V A T O R Y", (0, -5.868, 3.67), 0.26, white, pi)
    letters("R. BROWN", (0.02, -1.022, 0.84), 0.082, paper)
    letters("I N T E R F E R O M E T E R", (-1.54, -0.631, 1.343), 0.038, white)


def bake():
    resolution = int(os.getenv("ATLAS_SIZE", "2048"))
    size = 64
    padding = 4
    atlas = bmesh.new()
    uv = atlas.loops.layers.uv.new("UVMap")
    colors = list(geometry)
    rects = []
    for mat, f in surfaces:
        pts = [v.co.copy() for v in f.verts]
        w, h = (pts[0] - pts[1]).length, (pts[1] - pts[2]).length
        if h > w:
            pts = pts[1:] + pts[:1]
            w, h = h, w
        rects.append((w, h, mat, pts))
        geometry[mat].faces.remove(f)
    rects.sort(key=lambda r: (-r[1], -r[0]))
    while True:
        x = y = row = 0
        packed = []
        for w, h, mat, pts in rects:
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
    for (_, _, mat, pts), (x, y, w, h) in zip(rects, packed):
        face = atlas.faces.new([atlas.verts.new(p) for p in pts])
        face.material_index = colors.index(mat)
        for loop, (u, v) in zip(face.loops, [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]):
            loop[uv].uv = (u / resolution, v / resolution)
    for mat, bm in geometry.items():
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        if bm.faces:
            make_object(mat.name, bm, [mat])
    room = make_object("Architecture", atlas, colors)
    room["obstacles"] = [n for bounds in obstacles for n in bounds]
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
    scene.cycles.samples = int(os.getenv("SAMPLES", "32"))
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
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 92
    scene.render.image_settings.color_mode = "RGB"
    img.save_render(str(dest / "architecture.webp"), scene=scene)
    for m in colors:
        m.node_tree.nodes.remove(m.node_tree.nodes.active)
    if path := os.getenv("BLEND_FILE"):
        camera = bpy.data.objects.new("Entry", bpy.data.cameras.new("Entry"))
        scene.collection.objects.link(camera)
        camera.location = (1.52, -4.48, 1.73)
        camera.rotation_euler = (
            (Vector((-0.07, 0, 1.46)) - camera.location).to_track_quat("-Z", "Y").to_euler()
        )
        camera.data.lens = 19.5
        scene.camera = camera
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.overlay.show_overlays = False
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(path).resolve()))
    room.data.materials.clear()
    room.data.materials.append(material("Baked", "ffffff"))
    for face in room.data.polygons:
        face.material_index = 0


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
                    u, v = (x + (2.61 if x < -2 else 1.4)) / 1.13, (z - 1.49) / 0.64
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
bench()
workshop()
details()
signage()
bake()
bpy.ops.export_scene.gltf(
    filepath=str(dest / "observatory.glb"),
    export_extras=True,
    export_yup=True,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
)
