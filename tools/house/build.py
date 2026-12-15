"""Run with Blender from the repository root, see README."""
import os
import sys
from pathlib import Path

import bpy

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
from geometry import lights, objects, obstacles, scene, slides, windows
from shell import structure

root = here.parents[1]
dest = root / "public/models"
structure()


def make_objects():
    for (name, mode), (bm, mats, _) in objects.items():
        data = bpy.data.meshes.new(name)
        bm.normal_update()
        bm.to_mesh(data)
        for m in mats:
            data.materials.append(m)
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        if mode == "Door":
            obj["slide"] = slides[name]
        bm.free()


make_objects()
shell = bpy.data.objects["Walls"]
shell["obstacles"] = obstacles
shell["windows"] = windows
if lights:
    shell["glows"] = lights

if path := os.getenv("BLEND_FILE"):
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(path).resolve()), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(dest / "house.glb"), export_extras=True, export_yup=True,
    export_cameras=False, export_lights=False, export_animations=False,
)
