"""Settle the two hall scarves over the pegs before baking the house."""

from math import cos, pi, sin

import bpy

import geometry
from decor import linen, rust, velvet
from geometry import mesh, objects, point, rod, scene

PEG_BASE = (-0.058, 1.88)
PEG_TIP = (0.096, 1.982)
PEG_RADIUS = 0.018
COLUMNS = 17


def strip(x, style, vertices, pins):
    """Start with a loose fold over the sloped shaft, opening out toward each hem."""
    rows = []
    slope = (PEG_TIP[1] - PEG_BASE[1]) / (PEG_TIP[0] - PEG_BASE[0])
    # Eight rows bend around the peg. The longer end hangs on opposite
    # sides for the two scarves.
    left, right = (67, 76) if style == 0 else (76, 63)
    for j in range(-left, right + 1):
        side = -1 if j < 0 else 1
        angle = min(abs(j) / 4, 1) * pi / 2
        drop = max(abs(j) - 4, 0) * 0.016
        release = 1 - (1 + 5 * drop) ** -2
        twist = 0.25 + 0.65 * side * sin(4 * drop + style) * release**3
        # Preserve the fold and both hems. The tails need fewer rows after settling.
        if abs(j) <= 15 or j % 3 == 0 or j in (-left, right):
            rows.append(range(len(vertices), len(vertices) + COLUMNS))
        for i in range(COLUMNS):
            u = i / (COLUMNS - 1)
            fold = sin(4 * pi * u + style + 0.85 * sin(5 * u + side * drop * 3))
            depth = -0.038 + 0.086 * u
            height = PEG_BASE[1] + slope * (depth - PEG_BASE[0])
            radius = 0.037 + 0.008 * fold
            across = 0.17 * (u - 0.5)
            spread = radius * sin(angle) * (1 - release)
            spread += release * (0.072 + 0.018 * style + across * cos(twist) - 0.023 * fold * sin(twist))
            depth += release * (0.055 - 0.086 * u + 0.023 * release * fold + across * sin(twist) + 0.038 * side)
            height += radius * cos(angle) - drop
            k = len(vertices)
            # Two points of grip keep the uneven load from sliding off.
            if j == 0 and i in (5, 13):
                pins.append(k)
            vertices.append(point((x + side * spread, depth, height)))
    return rows


def grid(start, end):
    return [(k - COLUMNS - 1, k - COLUMNS, k, k - 1) for k in range(start + COLUMNS, end) if k % COLUMNS]


def drape(pegs):
    vertices, faces, pins, strips = [], [], [], []
    for style, x in enumerate(pegs):
        start = len(vertices)
        strips.append(strip(x, style, vertices, pins))
        faces.extend(grid(start, len(vertices)))

    temporary = []

    def link(name):
        obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
        temporary.append(obj)
        scene.collection.objects.link(obj)
        return obj

    frame = scene.frame_current
    try:
        # Use the actual hardware and timber while the hall tree is still separate.
        for mode in ("Solid", "Surface"):
            rack = link("Hall tree collider")
            objects[geometry.group, mode][0].to_mesh(rack.data)
            rack.modifiers.new("Rack", "COLLISION")
            rack.collision.thickness_outer = 0.002
        cloth = link("Scarves")
        cloth.data.from_pydata(vertices, [], faces)
        pinned = cloth.vertex_groups.new(name="Grip on peg")
        pinned.add(pins, 1.0, "REPLACE")
        sim = cloth.modifiers.new("Drape", "CLOTH")
        settings = sim.settings
        settings.vertex_group_mass = pinned.name
        settings.quality = 8
        settings.time_scale = 0.55
        settings.mass = 0.007
        settings.air_damping = 1.5
        settings.tension_stiffness = settings.compression_stiffness = 45
        settings.shear_stiffness = 15
        settings.bending_stiffness = 0.04
        settings.bending_damping = 0.2
        collision = sim.collision_settings
        collision.distance_min = 0.0035
        collision.use_self_collision = True
        collision.self_distance_min = 0.003
        graph = bpy.context.evaluated_depsgraph_get()
        for step in range(1, 91):
            scene.frame_set(step)
        smooth = cloth.modifiers.new("Soften folds", "SMOOTH")
        smooth.factor = 0.48
        smooth.iterations = 3
        graph.update()
        settled = [v.co.copy() for v in cloth.evaluated_get(graph).data.vertices]
        local = geometry.frame.inverted()
        # Give the two sides separate lighting and attach fringe at the settled edges.
        for rows, mat in zip(strips, (rust, velvet)):
            for hem in (rows[0], rows[-1]):
                for i in hem:
                    x, y, h = local @ settled[i]
                    rod(linen, (x, -y, h), (x, -y, h - 0.06 - 0.004 * sin(i)), 0.002, 4, 0.0025)
            panel = link("Wool")
            coords = [settled[i] for row in rows for i in row]
            panel.data.from_pydata(coords, [], grid(0, len(coords)))
            thick = panel.modifiers.new("Wool", "SOLIDIFY")
            thick.thickness = 0.002
            thick.offset = 0
            graph.update()
            data = panel.evaluated_get(graph).data
            bm, index = mesh("Soft", mat)
            verts = [bm.verts.new(v.co) for v in data.vertices]
            for poly in data.polygons:
                face = bm.faces.new([verts[i] for i in poly.vertices])
                face.smooth = True
                face.material_index = index
    finally:
        for obj in temporary:
            data = obj.data
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.meshes.remove(data)
        scene.frame_set(frame)
