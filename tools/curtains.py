from math import pi, sin, sqrt

import bpy


TIE_HALF_WIDTH = 0.124
TIE_HEIGHT = 1.46
TIE_TUBE = 0.024
TIE_BOTTOM = TIE_HEIGHT - TIE_TUBE


def drape():
    """Return local XYZ vertices and triangle indices, facing the viewer at -Y."""
    hem, rod = 0.094, 4.09
    bottom, top = TIE_BOTTOM, TIE_HEIGHT + TIE_TUBE
    columns = 61
    # Each cloth vertex has equal mass. Pack an extra row into the hem.
    heights = [hem] + [bottom - 0.06 * j for j in range(22, -1, -1)]
    heights += [top + (rod - top) * j / 44 for j in range(44)] + [rod]
    vertices, faces, pins = [], [], []
    for j, z in enumerate(heights):
        lower = z <= bottom
        t = (bottom - z) / (bottom - hem) if lower else (z - top) / (rod - top)
        fold_z = bottom - 0.2 * t if lower else z
        # Below the ring the pleats open only slightly and take up the fabric in depth.
        release = 0.11 * t * (2 - t) if lower else t
        fullness = 1 + release * (1.27 - 1.65 * (1 - t) ** 2) if lower else 1
        width = 0.466 if lower else 0.5
        spread = width - (width - TIE_HALF_WIDTH) * (1 - release) ** 2
        gather = (1 - release) ** 3
        slack = sin(pi * release) * (0.45 if lower else 1)
        for i in range(columns):
            u = 2 * i / (columns - 1) - 1
            phase = 4 * pi * u + 0.81 * sin(5 * u + fold_z) + 0.32 * sin(8 * u - 1.2 * fold_z)
            opening = 0.105 * sqrt(1 - u * u)
            loose = 0.066 * (1 + 0.30 * sin(7 * u + z)) * sin(phase) + 0.025 * u * u
            depth = gather * opening * sin(phase) + (1 - gather) * loose
            depth *= fullness
            depth -= slack * (0.051 + 0.034 * sin(4 * u + z))
            roll = -0.012 * sin(2 * phase) * (1 - u**8) * release
            bow = slack * ((1 - u * u) * (0.074 + 0.052 * sin(4 * u + z)))
            k = len(vertices)
            vertices.append((u * spread + bow + roll, depth, z))
            if z in (bottom, top, rod):
                pins.append(k)
            if i and j:
                faces.append((k - columns - 1, k - columns, k, k - 1))

    scene = bpy.context.scene
    frame, subframe = scene.frame_current, scene.frame_subframe
    mesh = bpy.data.meshes.new("Curtain")
    panel = bpy.data.objects.new("Curtain", mesh)
    try:
        scene.collection.objects.link(panel)
        mesh.from_pydata(vertices, [], faces)
        pinned = panel.vertex_groups.new(name="Rod and tie")
        pinned.add(pins, 1.0, "REPLACE")
        cloth = panel.modifiers.new("Drape", "CLOTH")
        settings = cloth.settings
        settings.vertex_group_mass = pinned.name
        settings.quality = 6
        settings.mass = 0.015
        settings.air_damping = 10
        settings.tension_stiffness = settings.compression_stiffness = 50
        settings.shear_stiffness = 15
        settings.bending_stiffness = settings.bending_damping = 0.1
        cloth.collision_settings.use_collision = False

        graph = bpy.context.evaluated_depsgraph_get()
        for step in range(1, 51):
            scene.frame_set(step)
        reduce = panel.modifiers.new("Simplify folds", "DECIMATE")
        reduce.ratio = 0.57
        reduce.vertex_group = pinned.name
        reduce.invert_vertex_group = True
        reduce.vertex_group_factor = 50
        reduce.use_collapse_triangulate = True
        graph.update()
        result = panel.evaluated_get(graph).data
        return [tuple(v.co) for v in result.vertices], [list(p.vertices) for p in result.polygons]
    finally:
        bpy.data.objects.remove(panel, do_unlink=True)
        bpy.data.meshes.remove(mesh)
        scene.frame_set(frame, subframe=subframe)
