"""Build the house in Blender. See docs/house for the repeatable stages."""

import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
from mathutils import Matrix, Vector

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
from bake import bake, configure, select, unwrap
from geometry import (
    at,
    block,
    hinges,
    lights,
    objects,
    obstacle,
    obstacles,
    pine,
    reed,
    scene,
    slides,
    walnut,
    windows,
)
from layout import BEDROOMS, DINING, GALLERY, GREAT, KITCHEN, SERVICE
from plan import ROOMS, room_at
from shell import structure
from beds import bed
from botanical import palm
from decor import decorate
from hearth import hearth
from seating import SEATING, seating
from dining import dining
from cabinetry import casework, bench
from piano import piano
from kitchen import kitchen
from baths import bath_details, service, shower_tray
from lighting import lighting
from tables import tables
from accessories import clock
from entry import hall_tree, umbrellas

root = here.parents[1]
dest = Path(os.getenv("HOUSE_OUT", root / "public/models")).resolve()
dest.mkdir(parents=True, exist_ok=True)
stage = os.getenv("HOUSE_STAGE", "finished")
if stage not in ("shell", "mass", "finished"):
    raise ValueError("Use HOUSE_STAGE=shell, mass or finished")


def place(item):
    name, _, _, _, w, d, h = item
    # The finished piano and shower supply their own collision bounds.
    if stage == "mass" or name not in ("Grand piano", "Shower"):
        obstacle(0, 0, w, d)
    if stage == "mass":
        mat = pine if "chair" in name or "bed" in name or name == "Sofa" else reed if h > 2 else walnut
        block(mat, (0, 0, h / 2), (w, d, h))
    elif name in SEATING:
        seating(name, w, d, h)
    elif name.endswith(" palm"):
        palm(name, w, d, h)
    elif name in ("Main bed", "Guest bed"):
        bed(name, w, d, h)
    elif name in ("Grand piano", "Piano stool"):
        piano(name, w, d, h)
    elif name in ("Dining table", "Dining chair"):
        dining(name, w, d, h)
    elif name == "Hearth":
        hearth(w, d, h)
    elif item in KITCHEN:
        kitchen(name, w, d, h)
    elif item in SERVICE:
        service(name, w, d, h)
    elif name.endswith((" bench", " seat")):
        bench(name, w, d, h)
    elif name == "Hall tree":
        hall_tree(w, d, h)
    elif name == "Umbrellas":
        umbrellas()
    elif name in ("Sofa table", "Tea table", "Hall console", "Writing desk", "Desk chair") or name.endswith(" lamp"):
        tables(name, w, d, h)
    else:
        casework(name, w, d, h)


origins = {}


def furnishings():
    chair = 0
    for item in GREAT + GALLERY + DINING + KITCHEN + BEDROOMS + SERVICE:
        name, x, z, angle, *_ = item
        if name == "Dining chair":
            chair += 1
            name += f" {chair}"
        origins[name] = x, -z, 0
        with at(x, z, 0, angle, name):
            place(item)


def make_objects():
    batches = {}
    for (name, mode), (bm, mats, _) in objects.items():
        data = bpy.data.meshes.new(name)
        bm.normal_update()
        bm.to_mesh(data)
        for m in mats:
            data.materials.append(m)
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        if name in hinges:
            obj.location = hinges[name]
            data.transform(Matrix.Translation(-obj.location))
        elif mode == "Door":
            obj["slide"] = slides[name]
        elif mode == "Mirror":
            # Both arches over a double vanity share a plane and one reflection.
            obj.name = name + " glass"
            obj["mirrorRoom"] = ROOMS["Bath" if name == "Vanity" else "Powder room"]
        else:
            batches.setdefault(mode, []).append(obj)
        bm.free()
    return batches


def arrange_furniture():
    """One movable parent per piece, with hardware, upholstery and lights attached."""
    collections = {}
    parents = {}
    for name, pos in origins.items():
        room = room_at(pos[0], -pos[1])
        if room not in collections:
            collections[room] = bpy.data.collections.new(room)
            scene.collection.children.link(collections[room])
        parent = bpy.data.objects.new(name + " pivot", None)
        parent.location = pos
        parent.empty_display_size = 0.24
        collections[room].objects.link(parent)
        parents[name] = parent
    for obj in list(scene.collection.objects):
        name = obj.name.split(".")[0].removesuffix(" light").removesuffix(" glass")
        if name in parents:
            parent = parents[name]
            obj.parent = parent
            obj.matrix_parent_inverse = Matrix.Translation(-parent.location)
            parent.users_collection[0].objects.link(obj)
            scene.collection.objects.unlink(obj)
    return parents.values()


def save_scene(path, surfaces):
    # Leave all the pieces separate in Blender. The lab is linked from its own
    # file, so house edits never duplicate or modify the optics collection.
    target = Path(path).resolve()
    parents = arrange_furniture()
    collection = bpy.data.collections.new("Optics lab")
    scene.collection.children.link(collection)
    lab = root / "artwork/observatory.blend"
    with bpy.data.libraries.load(str(lab), link=True) as (source, linked):
        linked.objects = [name for name in source.objects if name != "Entry"]
    for obj in linked.objects:
        collection.objects.link(obj)
    linked.objects[0].library.filepath = "//" + os.path.relpath(lab, target.parent)
    camera = bpy.data.objects.new("Great room", bpy.data.cameras.new("Great room"))
    scene.collection.objects.link(camera)
    camera.location = (1.75, -8.15, 1.73)
    camera.rotation_euler = (Vector((-0.6, -14.9, 1.78)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 18
    scene.camera = camera
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "MATERIAL"
            area.spaces.active.overlay.show_overlays = False
    for name, pos in slides.items():
        if name in ("MainDoor", "GuestDoor"):
            bpy.data.objects[name].location = (pos[4], -pos[5], 0)
    before = {}
    detail = bpy.data.images.load(str(root / "public/models/house-finishes.webp"))
    detail.pack()
    detail.filepath = "//" + os.path.relpath(detail.filepath, target.parent)
    for obj in surfaces:
        for i, mat in enumerate(obj.data.materials):
            if mat not in before:
                painted = mat.copy()
                tree = painted.node_tree
                uv = tree.nodes.new("ShaderNodeUVMap")
                uv.uv_map = "Detail"
                texture = tree.nodes.new("ShaderNodeTexImage")
                texture.image = detail
                mix = tree.nodes.new("ShaderNodeMixRGB")
                mix.blend_type = "MULTIPLY"
                mix.inputs[0].default_value = 1
                mix.inputs[1].default_value = mat.diffuse_color
                tree.links.new(uv.outputs[0], texture.inputs[0])
                tree.links.new(texture.outputs[0], mix.inputs[2])
                tree.links.new(mix.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])
                before[mat] = painted
            obj.data.materials[i] = before[mat]
    world = scene.world.node_tree
    sky = world.nodes.new("ShaderNodeTexEnvironment")
    sky.image = bpy.data.images.load(str(root / "public/models/twilight.webp"))
    sky.image.pack()
    sky.image.filepath = "//" + os.path.relpath(sky.image.filepath, target.parent)
    world.links.new(sky.outputs[0], world.nodes["Background"].inputs[0])
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True, copy=True, relative_remap=False)
    for parent in parents:
        bpy.data.objects.remove(parent, do_unlink=True)
    world.nodes.remove(sky)
    for name in slides:
        bpy.data.objects[name].location = (0, 0, 0)
    unpainted = {v: k for k, v in before.items()}
    for obj in surfaces:
        for i, mat in enumerate(obj.data.materials):
            obj.data.materials[i] = unpainted[mat]
    scene.collection.children.unlink(collection)


def combine(batch, name):
    if not batch:
        return None
    select(batch[0])
    for obj in batch[1:]:
        obj.select_set(True)
    if len(batch) > 1:
        bpy.ops.object.join()
    batch[0].name = name
    return batch[0]


def room_batches(batch, label):
    """Give the renderer room-sized meshes to cull outside the field of view."""
    if not batch:
        return []
    bpy.context.view_layer.update()
    rooms = {}
    for obj in batch:
        a, b = obj.bound_box[0], obj.bound_box[6]
        x, z = (a[0] + b[0]) / 2, -(a[1] + b[1]) / 2
        room = room_at(x, z) or "Structure"
        rooms.setdefault(room, []).append(obj)
    root = bpy.data.objects.new(label, None)
    scene.collection.objects.link(root)
    groups = []
    for room, parts in rooms.items():
        group = combine(parts, label + " " + room)
        group.parent = root
        groups.append(group)
    return groups


structure()
lighting()
if stage != "shell":
    furnishings()
if stage == "finished":
    decorate()
    bath_details()
    clock(-11.4, 1.28, 2.127, 0)
patches = unwrap()
batches = make_objects()
configure()
if path := os.getenv("BLEND_FILE"):
    save_scene(path, batches["Surface"])
shell = combine(batches["Surface"], "Walls")
soft = room_batches(batches.get("Soft"), "Textiles")
room_batches(batches.get("Solid"), "Fittings")
flames = combine(batches.get("Fire"), "Fire")
shell["obstacles"] = obstacles
shell["windows"] = windows
if shower_tray:
    shell["showerTray"] = shower_tray
if lights:
    shell["glows"] = lights
bake(shell, soft, patches, dest)
if flames:
    # The viewer colours all the rings in one pass using their height UVs.
    flames.data.materials.clear()
with TemporaryDirectory() as tmp:
    raw = Path(tmp) / "house.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(raw),
        export_extras=True,
        export_yup=True,
        export_vertex_color="ACTIVE",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    # Preserve movable nodes, collision extras and both texture sets. Floating
    # UVs avoid a texture transform that would be lost when assigning the bake.
    subprocess.run(
        [
            root / "node_modules/.bin/gltfpack",
            "-cc",
            "-ce",
            "ext",
            "-kn",
            "-ke",
            "-kv",
            "-vp",
            "16",
            "-vtf",
            "-vt",
            "16",
            "-i",
            raw,
            "-o",
            dest / "house.glb",
        ],
        check=True,
    )
