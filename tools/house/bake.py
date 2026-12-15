"""Pack the two UV sets and bake the house lighting in Cycles."""

import os
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bpy
import numpy as np

from geometry import finish, objects, scene, woods
from prints import SIZE as PRINT_SIZE

SIZE = int(os.getenv("ATLAS_SIZE", 4096))
MARGIN = 4


def unwrap():
    rng = Random(317)
    patches = []
    for (_, mode), (bm, _, faces) in objects.items():
        if mode != "Surface":
            continue
        uv = bm.loops.layers.uv.new("Light")
        detail = bm.loops.layers.uv.new("Detail")
        for face, mat, rect in faces:
            loops = list(face.loops)
            # The gable tapers to the eaves. Allocate for the longer of
            # each pair of opposite edges to avoid stretching the light map.
            edges = [(loop.vert.co - loop.link_loop_next.vert.co).length for loop in loops]
            w, h = max(edges[::2]), max(edges[1::2])
            if h > w and not rect:
                loops = loops[1:] + loops[:1]
                w, h = h, w
            if not rect:
                if mat in woods:
                    dw, dh = min(2000, w * 255), min(490, h * 255)
                    rect = rng.uniform(8, 2040 - dw), rng.uniform(8, 504 - dh), dw, dh
                else:
                    rect = 3050, 20, 0, 0  # unprinted
            x, y, dw, dh = rect
            for loop, u, v in zip(loops, [x, x + dw, x + dw, x], [y + dh, y + dh, y, y]):
                loop[detail].uv = u / PRINT_SIZE[0], 1 - v / PRINT_SIZE[1]
            patches.append((w, h, loops, uv))

    # Pack the longest side horizontally. Measure in world units to give the
    # whole house the same contact-shadow resolution, regardless of room.
    patches.sort(key=lambda patch: (-patch[1], -patch[0]))
    for density in range(100, 0, -1):
        x = y = row = 0
        packed = []
        for w, h, *_ in patches:
            w, h = max(2, round(w * density)), max(2, round(h * density))
            if x + w + 2 * MARGIN > SIZE:
                y += row
                x = row = 0
            if y + h + 2 * MARGIN > SIZE or w + 2 * MARGIN > SIZE:
                break
            packed.append((x + MARGIN, y + MARGIN, w, h))
            x += w + 2 * MARGIN
            row = max(row, h + 2 * MARGIN)
        else:
            print(f"House: {len(packed)} faces at {density} pixels per metre", flush=True)
            break
    else:
        raise ValueError("ATLAS_SIZE is too small for these surfaces")
    for (x, y, w, h), (_, _, loops, uv) in zip(packed, patches):
        for loop, u, v in zip(loops, [x, x + w, x + w, x], [y, y, y + h, y + h]):
            loop[uv].uv = u / SIZE, v / SIZE
    return packed


def configure():
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(os.getenv("SAMPLES", 512))
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.cycles.sample_clamp_indirect = 5
    scene.render.dither_intensity = 0
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    if os.getenv("OPTIX") and prefs.get_devices_for_type("OPTIX"):
        prefs.compute_device_type = "OPTIX"
        prefs.refresh_devices()
        for device in prefs.devices:
            device.use = device.type == "OPTIX"
        scene.cycles.device = "GPU"


def select(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def smooth(light, patches):
    """Filter indirect light within each UV island. Replicate filtered edges
    into the gutters so mipmaps do not bring back noise at the corners.
    """
    pixels = np.empty((SIZE, SIZE, 4), dtype=np.float32)
    light.pixels.foreach_get(pixels.ravel())
    if not np.isfinite(pixels).all() or np.max(pixels[:, :, 0]) == 0:
        raise RuntimeError("Invalid lighting bake. Check GPU memory and temporary space")
    for x, y, w, h in patches:
        patch = pixels[y : y + h, x : x + w, :3]
        for axis in (0, 1):
            rows = np.moveaxis(patch, axis, 0)
            padded = np.pad(rows, ((2, 2), (0, 0), (0, 0)), mode="edge")
            rows[:] = (padded[:-4] + 4 * padded[1:-3] + 6 * rows + 4 * padded[3:-1] + padded[4:]) / 16
        pixels[y - MARGIN : y + h + MARGIN, x - MARGIN : x + w + MARGIN, :3] = np.pad(
            patch, ((MARGIN, MARGIN), (MARGIN, MARGIN), (0, 0)), mode="edge"
        )
    light.pixels.foreach_set(pixels.ravel())


def tone_vertices(data, layer):
    """Apply the same AgX view transform as the walls to HDR vertex colours.
    A temporary lossless image lets Blender run its own colour processor.
    """
    count = len(layer.data)
    width = 1024
    height = (count + width - 1) // width
    pixels = np.zeros(width * height * 4, dtype=np.float32)
    layer.data.foreach_get("color", pixels[: count * 4])
    if not np.isfinite(pixels).all() or not pixels[::4].any():
        raise RuntimeError("Invalid furnishing bake")
    pixels[3::4] = 1
    data.color_attributes.remove(layer)
    with TemporaryDirectory() as tmp:
        path = str(Path(tmp) / "swatches.png")
        image = bpy.data.images.new("Swatches", width, height, float_buffer=True)
        image.pixels.foreach_set(pixels)
        scene.render.image_settings.file_format = "PNG"
        image.save_render(path, scene=scene)
        bpy.data.images.remove(image)
        result = bpy.data.images.load(path)
        result.pixels.foreach_get(pixels)
        bpy.data.images.remove(result)
    mapped = data.color_attributes.new(name="Light", type="BYTE_COLOR", domain="POINT")
    mapped.data.foreach_set("color_srgb", pixels[: count * 4])
    data.color_attributes.active_color_index = 0
    data.color_attributes.render_color_index = 0


def bake(surfaces, soft, patches, dest):
    select(surfaces)
    surfaces.data.uv_layers.active_index = 0
    materials = set(surfaces.data.materials)
    light = bpy.data.images.new("House light", SIZE, SIZE, float_buffer=True)
    for mat in materials:
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = light
        mat.node_tree.nodes.active = node
    passes = {"COLOR", "DIRECT", "INDIRECT"}
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=MARGIN, margin_type="EXTEND")
    smooth(light, patches)
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 90
    scene.render.image_settings.color_mode = "RGB"
    light.save_render(str(dest / "house-light.webp"), scene=scene)
    for mat in materials:
        mat.node_tree.nodes.remove(mat.node_tree.nodes.active)
    bpy.data.images.remove(light)
    if soft:
        select(soft[0])
        for obj in soft:
            obj.select_set(True)
            obj.data.color_attributes.new(name="Linear", type="FLOAT_COLOR", domain="POINT")
        scene.cycles.samples *= 2
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, target="VERTEX_COLORS")
        fabric = finish("Baked fabrics", "ffffff")
        for obj in soft:
            tone_vertices(obj.data, obj.data.color_attributes["Linear"])
            obj.data.materials.clear()
            obj.data.materials.append(fabric)
    surfaces.data.materials.clear()
    surfaces.data.materials.append(finish("Baked surfaces", "ffffff"))
