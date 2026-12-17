"""Timber frame and glazing. Placement follows plan.py, in metres."""

from math import cos, pi, sin
from random import Random

from geometry import (
    area,
    at,
    beam,
    black,
    block,
    brass,
    cedar,
    chalk,
    finish,
    footprint,
    hinges,
    oak,
    obstacle,
    point,
    panel,
    pine,
    plaster,
    quad,
    reed,
    rod,
    slides,
    stone,
    tube,
    umber,
    walnut,
    windows,
    woods,
)
from layout import BEDROOMS, KITCHEN, SERVICE
from plan import ENTRY_SPAN, GALLERY_RETURN, LAKE_WINDOW, POCKETS, PORCH, ROOMS, WALLS, room_at

EAVES = 4.23
RIDGE = 6.35
CEILING = 3.64
PORCH_PLATE = 3.25
PORCH_SOFFIT = 3.425
PORCH_ROOF = 0.17
# The east posts fit between the window casings and the bookcase. Across
# the room the south post needs a little more room to clear the stone hearth.
EAST_POSTS = (6.22, 10.84, 14.72, 19.28)
WEST_POSTS = (6.22, 10.84, 14.98, 19.28)
POST_WIDTH = 0.20
BAY_CASING = 0.088
DOOR_CASING = 0.1585
SERVICE_FACE = 0.186
SERVICE_WALL = ROOMS["Powder room"][2]
SKY = (0.22, 0.43, 1)
honey = finish("Honey oak", "b77e50")
cherry = finish("Cherry", "9c583c")
ash = finish("Ash", "d09664")
woods.extend([honey, cherry, ash])
lodge = finish("Spruce plaster", "427072")
clay = finish("Clay wash", "bf745b")
celadon = finish("Mineral green", "88aaa2")
sandstone = finish("Travertine", "debea1")
slate = finish("Soapstone", "475258")
rattan = finish("Cane", "c29361")
skyline = finish("Night blue", "2c4658")
tile = finish("Pale jade", "c0d1be")
brass_strip = finish("Inlay", "d0a152")
rng = Random(116)


def floor(name, left, back, right, front):
    # Narrow open joints show the dark bedding below the edges of each board.
    if name in ("Bath", "Laundry", "Powder room", "Entry gallery"):
        n = round((right - left) / 0.57)
        m = round((front - back) / 0.57)
        w, d = (right - left) / n, (front - back) / m
        for j in range(m):
            # Continue the same check pattern into the recess by the porch.
            first = 0
            if name == "Entry gallery" and back + (j + 0.5) * d > ROOMS["Kitchen"][3]:
                first = round((GALLERY_RETURN - left) / w)
            for i in range(first, n):
                mat = (sandstone if (i + j) % 2 else slate) if name == "Entry gallery" else tile
                start = back + j * d
                if i < 0:
                    start = max(start, ROOMS["Kitchen"][3])
                end = back + (j + 1) * d
                panel(mat, (left + i * w, end, 0), (w - 0.005, 0, 0), (0, start - end + 0.005, 0))
        return
    hardwood(left, back, right, front)


def hardwood(left, back, right, front):
    n = round((front - back) / 0.24)
    step = (front - back) / n
    for j in range(n):
        x = left
        while x < right - 0.01:
            w = min(right - x, rng.uniform(0.84 if x == left else 2.6, 4.05))
            mat = rng.choice([cedar, honey, honey, ash, cherry, oak])
            panel(mat, (x, back + (j + 1) * step, 0), (w - 0.003, 0, 0), (0, 0.003 - step, 0))
            x += w


def window(a, b, sill, head, side, *, east_bay=False, fanlight=False):
    width = b - a
    mid, h = (a + b) / 2, (sill + head) / 2
    x, z, r, t = footprint(mid, 0, width, 0.25)
    windows.extend([x, sill, z, r, head, t])
    area((mid, -side * 0.19, h), (mid, side * 2, h - 0.7), 57 * width * (head - sill), width * 0.94, SKY, head - sill)
    count = max(1, round(width / 1.38))
    if width > 4 and count % 2 == 0:
        count += 1
    gap = width / count
    jamb_height = head - sill - 0.085
    for i in range(count + 1):
        block(walnut, (a + gap * i, 0, h), (0.083, 0.207, jamb_height))
    for y in (sill,) if fanlight else (head, sill):
        block(walnut, (mid, 0, y), (width + 0.083, 0.207, 0.085))
    bead_bottom = sill + (0.0425 if width < 0.5 else 0.06 if east_bay else 0.0795)
    bead_height = head - 0.503 - bead_bottom
    # Narrow lights across the top of each pane. Keep the broad central view open.
    for i in range(count):
        l = a + gap * i
        block(cedar, (l + gap / 2, 0, head - 0.47), (gap - 0.083, 0.11, 0.066))
        for s in (-1, 1):
            edge = l + gap / 2 + s * (gap / 2 - 0.0495)
            block(honey, (edge, side * 0.012, bead_bottom + bead_height / 2), (0.016, 0.024, bead_height), mode="Soft")
            block(walnut, (l + gap / 2 + s * gap * 0.294, 0, head - 0.24), (0.027, 0.068, 0.395))
    if width < 0.5:
        return
    if east_bay:
        # A narrow casing with a reveal at the jamb. The ends of the stool
        # and head cap stop 10 mm short of the timber beside the bookcase.
        for x in (a - BAY_CASING + 0.04, b + BAY_CASING - 0.04):
            block(cedar, (x, 0.102, h + 0.042), (0.08, 0.042, head - sill - 0.036))
        block(cedar, (mid, 0.102, head + 0.064), (width + 2 * BAY_CASING, 0.042, 0.08))
        block(oak, (mid, 0.115, head + 0.117), (width + 0.2, 0.069, 0.026))
        block(oak, (mid, 0.058, sill + 0.042), (width + 0.2, 0.28, 0.036))
        block(cedar, (mid, 0.101, sill - 0.017), (width + 2 * BAY_CASING, 0.04, 0.082))
        return
    if fanlight:
        bottom, top = sill + 0.0795, head - 0.0425
        for x in (a - 0.066, b + 0.066):
            block(cedar, (x, side * 0.133, (bottom + top) / 2), (0.114, 0.106, top - bottom))
    else:
        for x in (a - 0.066, b + 0.066):
            block(cedar, (x, side * 0.108, h), (0.114, 0.052, head - sill + 0.042))
        block(cedar, (mid, side * 0.108, head + 0.067), (width + 0.246, 0.052, 0.092))
        block(oak, (mid, side * 0.119, head + 0.133), (width + 0.29, 0.077, 0.04))
    block(oak, (mid, side * 0.082, sill + 0.056), (width + 0.28, 0.299, 0.047))
    block(cedar, (mid, side * 0.127, sill - 0.025), (width + 0.19, 0.072, 0.098))


def door_casing(a, b, height, side, *, lab=False, back=0.077, reveal=0.0075):
    mid = (a + b) / 2
    w = b - a + 0.30
    if lab:
        height += reveal
    jamb_size = (DOOR_CASING - reveal, 0.135 - back, height)
    for edge, direction in ((a, -1), (b, 1)):
        center = edge + direction * (DOOR_CASING + reveal) / 2
        block(walnut, (center, side * (back + 0.135) / 2, height / 2), jamb_size)
        x = edge + direction * 0.083
        block(honey, (x, side * 0.13, height / 2), (0.108, 0.018, height))
        for cy, size in ((0.12, 0.24), (height - 0.13, 0.092)):
            block(walnut, (x, side * 0.145, cy), (0.178, 0.058, size))
    under_cornice = side == 1 and height + 0.194 > CEILING - 0.292
    if under_cornice:
        block(cedar, (mid, 0.1135, height + 0.033), (w, 0.067, 0.066))
        block(oak, (mid, 0.127, height + 0.081), (w + 0.094, 0.094, 0.03))
        return
    for mat, y, width, rear, front, h in [
        (cedar, height + 0.056, w, back if lab else 0.08, 0.147, 0.112),
        (oak, height + 0.13, w + 0.094, 0.08, 0.174, 0.036),
        (walnut, height + 0.171, w + 0.15, 0.08, 0.193, 0.046),
    ]:
        block(mat, (mid, side * (rear + front) / 2, y), (width, front - rear, h))


def slider(kind, a, b, head):
    mid, width = (a + b) / 2, b - a
    dx = (width - 0.115) * POCKETS[kind]
    x, z, x1, z1 = footprint(mid, 0, width, 0.056)
    ex, ez, *_ = footprint(mid + dx, 0, width, 0.056)
    name = kind.title() + "Door"
    slides[name] = [x, z, x1, z1, round(ex - x, 4), round(ez - z, 4)]
    with at(mid, name=name):
        hand = (width / 2 - 0.062) * -POCKETS[kind]
        edge = width / 2 + 0.005
        for low, high in [(0.004, 0.95), (1.15, head - 0.004)]:
            block(walnut, (0, 0, (low + high) / 2), (2 * edge, 0.04, high - low), mode="Door")
        for left, right in [(-edge, hand - 0.026), (hand + 0.026, edge)]:
            block(walnut, ((left + right) / 2, 0, 1.05), (right - left, 0.04, 0.2), mode="Door")
        block(umber, (hand, 0, 1.05), (0.052, 0.004, 0.2), mode="Door")
        for side in [-1, 1]:
            for height, length in [(0.49, 0.71), (1.72, 1.35)]:
                for depth, trim, mat in [(0.023, 0.205, cedar), (0.026, 0.288, pine)]:
                    block(mat, (0, side * depth, height), (width - trim, 0.005, length - trim + 0.205), mode="Door")
            for x in [-0.19, 0, 0.19]:
                block(honey, (x, 0.031 * side, 1.72), (0.024, 0.006, 1.27), mode="Door")
            for sign in (-1, 1):
                block(brass, (hand + sign * 0.026, side * 0.023, 1.05), (0.012, 0.006, 0.19), 0.001, mode="Door")
                block(brass, (hand, side * 0.023, 1.05 + sign * 0.107), (0.064, 0.006, 0.024), 0.002, mode="Door")
            if kind in ("bath", "powder"):
                rod(brass, (hand, side * 0.02, 1.22), (hand, side * 0.026, 1.22), 0.029, 20, mode="Door")
                inside = side == (1 if kind == "bath" else -1)
                depth = 0.016 if inside else 0.001
                size = (0.044, depth, 0.012) if inside else (0.019, depth, 0.003)
                block(black, (hand, side * (0.026 + depth / 2), 1.22), size, 0.002, mode="Door")


def front_door(a, b, head):
    mid = (a + b) / 2
    r = ENTRY_SPAN / 2
    saddle = 0.021
    bottom, top = saddle + 0.006, head - 0.01
    for side, name in [(-1, "PorchWestDoor"), (1, "PorchEastDoor")]:
        hinge = mid + side * r
        end = a if side < 0 else b
        left, right = sorted((end, hinge + side * 0.105))
        window(left, right, 0.31, head, -1)
        block(cedar, ((left + right) / 2, 0, 0.15), (right - left, 0.16, 0.3))
        block(umber, (hinge + side * 0.032, 0.066, head / 2), (0.087, 0.049, head))
        obstacle((end + hinge) / 2, 0, abs(end - hinge), 0.16)

        # On the interior face, keep the swept panel clear of the fixed stop.
        hinges[name] = point((hinge, 0, 0))
        with at(hinge, name=name):
            x = -side * r / 2
            y = (top + bottom) / 2
            block(cherry, (x, 0, y), (r - 0.004, 0.074, top - bottom), mode="Door")
            block(umber, (x, 0, bottom - 0.0025), (r - 0.004, 0.054, 0.005), mode="Door")
            if name == "PorchWestDoor":
                block(walnut, (r, -0.046, y), (0.036, 0.018, top - bottom), mode="Door")
                for sign in (-1, 1):
                    block(brass, (r - 0.0015, 0, 1.31 + sign * 0.047), (0.001, 0.054, 0.05), mode="Door")
                    block(brass, (r - 0.0015, sign * 0.018, 1.31), (0.001, 0.018, 0.044), mode="Door")
            for height in (0.28, 1.52, 2.76):
                rod(brass, (0, 0, height - 0.069), (0, 0, height + 0.069), 0.013, mode="Door")
                block(brass, (-side * 0.04, -0.039, height), (0.076, 0.004, 0.084), mode="Door")
                block(brass, (-side * 0.002, -0.024, height), (0.004, 0.03, 0.084), mode="Door")
            for face in [-1, 1]:
                for y, h in [(0.51, 0.75), (1.85, 1.68), (2.81, 0.15)]:
                    block(oak, (x, face * 0.047, y), (0.51, 0.022, h), mode="Door")
                    block(pine, (x, face * 0.061, y), (0.45, 0.012, h - 0.05), mode="Door")
                hand = -side * (r - 0.081)
                for y in (1.05, 1.57):
                    rod(brass, (hand, face * 0.036, y), (hand, face * 0.121, y), 0.025, mode="Door")
                rod(brass, (hand, face * 0.121, 1.035), (hand, face * 0.121, 1.585), 0.019, mode="Door")
    block(oak, (mid, 0, saddle - 0.012), (b - a, 0.312, 0.024))
    porch(mid)


def porch(entry):
    # The open sides, like glazed bays, keep the lake visible to the web camera.
    west, north, east, south = PORCH
    mid, span, depth = (west + east) / 2, east - west, south - north
    windows.extend([west, 0, north, east, 3.54, south])
    with at(mid, name="Porch"):
        for i in range(10):
            block(walnut, (0, (i + 0.5) * depth / 10, -0.071), (span, depth / 10 - 0.003, 0.124))
        edge, front = span / 2 - 0.133, depth - 0.14
        run = front - 0.13
        block(stone, (0, run / 2, -0.26), (span - 0.18, run, 0.254))
        block(umber, (0, front, -0.178), (span - 0.02, 0.26, 0.09))

        high = PORCH_SOFFIT + PORCH_ROOF
        low = high - 0.02 * (depth - 0.08)
        lip = depth + 0.05
        with at(angle=90):
            cut_timber(cedar, [
                (0.08, PORCH_SOFFIT), (depth, PORCH_SOFFIT), (depth, low), (0.08, high),
            ], span)
            cut_timber(stone, [
                (0.08, high), (lip, low - 0.001), (lip, low + 0.011), (0.08, high + 0.012),
            ], span)
            cut_timber(stone, [
                (0.08, high + 0.012), (0.13, high + 0.011), (0.13, CEILING), (0.08, CEILING),
            ], span)
        block(stone, (0, lip - 0.006, low - 0.019), (span, 0.012, 0.036))
        block(oak, (0, depth + 0.015, low - 0.09), (span, 0.03, 0.17))

        end = front - 0.1065
        height = PORCH_SOFFIT - PORCH_PLATE
        center = PORCH_PLATE + height / 2
        block(walnut, (0, 0.145, center), (span, 0.13, height))
        block(walnut, (0, front, center), (span - 0.058, 0.213, height))
        gate = entry - mid
        for side in (-1, 1):
            x = side * edge
            block(umber, (side * (span / 2 - 0.05), run / 2, -0.178), (0.08, run, 0.09))
            block(stone, (x, front, -0.333), (0.26, 0.26, 0.22))
            block(walnut, (x, (0.21 + end) / 2, center), (0.169, end - 0.21, height))
            block(walnut, (x, front, (PORCH_PLATE - 0.009) / 2), (0.208, 0.213, PORCH_PLATE + 0.009))
            for y in (0.16, PORCH_PLATE - 0.026):
                block(oak, (x, front, y), (0.265, 0.257, 0.052))
            beam(cedar, (side * 1.45, front, 3.29), (x, front, 2.734), 0.124, 0.126)

            obstacle(x, depth / 2, 0.145, depth - 0.22)
            newel(x, 0.275)
            with at(x, (0.35 + end) / 2, angle=90):
                railing(end - 0.35)

            post = gate + side * 0.615
            newel(post, front)
            start, stop = post + side * 0.075, x - side * 0.104
            with at((start + stop) / 2, front):
                railing(abs(stop - start))
        obstacle(0, front, 2 * edge, 0.145)
        with at(gate, front):
            porch_gate()
        with at(gate, depth):
            approach()
        area((0, depth + 0.19, 1.62), (0, 0, 1.19), 194, span * 0.92, SKY, 2.9)


def newel(x, z):
    block(walnut, (x, z, 0.56), (0.15, 0.15, 1.138))
    block(oak, (x, z, 1.152), (0.184, 0.184, 0.046))


def railing(span):
    count = round(span / 0.15)
    for y in (0.172, 1.01):
        block(cedar, (0, 0, y), (span, 0.104, 0.08))
    block(oak, (0, 0, 1.085), (span, 0.143, 0.07))
    for i in range(count):
        x = span * ((i + 0.5) / count - 0.5)
        block(walnut, (x, 0, 0.591), (0.058, 0.07, 0.758))


def porch_gate():
    railing(0.884)
    for side in (-1, 1):
        block(walnut, (side * 0.484, 0, 0.591), (0.084, 0.104, 1.058))
    beam(cedar, (-0.484, -0.063, 0.172), (0.484, -0.063, 1.01), 0.076, 0.022)
    for y, face in [(0.172, 0.074), (1.01, 0.052)]:
        block(black, (-0.438, -face - 0.006, y), (0.19, 0.012, 0.052), mode="Solid")
        block(black, (-0.58, -0.081, y), (0.094, 0.012, 0.052), mode="Solid")
        rod(black, (-0.533, -0.078, y - 0.055), (-0.533, -0.078, y + 0.055), 0.016, mode="Solid")
    block(brass, (0.533, -0.085, 1.01), (0.19, 0.022, 0.035), mode="Solid")


def approach():
    block(stone, (0, 0.18, -0.29), (1.34, 0.36, 0.22), 0.008, mode="Solid")
    block(oak, (0, 0.19, -0.164), (1.38, 0.38, 0.032), 0.006, mode="Solid")
    block(stone, (0, 0.83, -0.45), (1.38, 0.94, 0.326), 0.012, mode="Solid")
    # Follow the south bank down from the landing, bedding each slab in the slope.
    granite = finish("Granite", "56697a")
    for i in range(8):
        slab = granite if i % 2 == 0 else stone
        block(slab, (0, 1.54 + i * 0.46, -0.58 - i * 0.095), (1.14, 0.444, 0.25), 0.008, mode="Solid")


wall_finishes = {
    "Great room": lodge,
    "Main bedroom": plaster,
    "Guest room": celadon,
    "Bath": reed,
    "Powder room": clay,
    "Entry gallery": skyline,
    "Hall": plaster,
    "Laundry": celadon,
    "Kitchen": plaster,
    "Dining": plaster,
}


def trim(a, b, side, top, mat, base=True, crown=True, face=0.08, return_face=None):
    if b <= a or not mat:
        return

    def strip(m, y, d, h):
        end = b if return_face is None else b - (return_face - 0.001 + d)
        block(m, ((a + end) / 2, side * (face - 0.001 + d / 2), y), (end - a, d, h))

    if base:
        strip(umber, 0.085, 0.044, 0.17)
        strip(cedar, 0.183, 0.052, 0.026)
    if base and mat in (lodge, skyline, plaster) and top > 0.91:
        strip(walnut, 0.504, 0.029, 0.616)
        strip(oak, 0.842, 0.054, 0.06)
        n = max(1, round((b - a) / 0.49)) if b - a >= 0.032 else 0
        for i in range(n):
            block(cedar, (a + (i + 0.5) * (b - a) / n, side * 0.118, 0.504), (0.032, 0.022, 0.614))
    if crown and top >= 3.6:
        strip(walnut, top - 0.14, 0.078, 0.28)
        strip(honey, top - 0.272, 0.106, 0.04)


def exterior(a, b, low, high, *, porch_wall=False):
    panel(pine, (a, 0.08, low), (b - a, 0, 0), (0, 0, high - low))
    n = round((b - a) / 0.412)
    for i in range(n):
        x = a + (b - a) * (i + 0.5) / n
        top = min(high, PORCH_PLATE) if porch_wall and PORCH[0] < x < PORCH[2] else high
        block(lodge, (x, 0.097, (top + low) / 2), (0.045, 0.04, top - low))


def eaves(start, end):
    x, span = (start + end) / 2, end - start
    block(stone, (x, 0.069, -0.146), (span, 0.131, 0.387))
    block(cedar, (x, 0.13, 0.073), (span, 0.077, 0.128))
    block(walnut, (x, 0.19, 3.524), (span, 0.382, 0.133))
    block(cedar, (x, 0.393, 3.606), (span, 0.068, 0.217))
    block(slate, (x, 0.217, 3.729), (span, 0.472, 0.044))
    n = round(span / 0.62)
    for i in range(n):
        block(cedar, (start + span * (i + 0.5) / n, 0.221, 3.404), (0.094, 0.273, 0.117))
    # Diffuse light off snow and the lake.
    area((x, 1.34, 1.02), (x, 0, 1.52), span * 31, span, SKY, 1.63)


def wall(axis, q, start, end, openings):
    gable = axis == "x" and start == -6
    top = EAVES if gable or axis == "z" and abs(q) == 6 else CEILING
    side = 1 if (axis, q) in [("x", -6), ("z", 6)] else -1
    frame = (0, q, 0, 0) if axis == "x" else (q, 0, 0, 90)
    east_bay = axis == "z" and q == 6
    lake_wall = LAKE_WINDOW in openings
    with at(*frame, name="Walls"):
        if lake_wall:
            _, left, right, _, head = LAKE_WINDOW
            top = head - 0.0425
            block(walnut, (0, -0.058, (EAVES + top) / 2), (11.84, 0.324, EAVES - top))
            block(honey, (0, -0.23, top + 0.028), (11.84, 0.02, 0.037))
            for l, r in [(start + 0.30, left - 0.123), (right + 0.123, end - 0.30)]:
                trim(l, r, side, top, lodge, base=False)
        west_face = axis == "z" and q in (-19.2, -18)
        porch_wall = any(kind == "entry" for kind, *_ in openings)
        # Both wings are visible from the open sides of the south porch.
        outside = west_face or axis == "x" and q >= 17.8
        if west_face:
            eaves(start, end)
        # Break long spans at returns so finishes can change between rooms.
        joints = sorted({p for bounds in ROOMS.values() for p in (bounds[::2] if axis == "x" else bounds[1::2])})
        door_edges = {x for kind, a, b, *_ in openings if kind != "window" for x in (a, b)}

        def infill(a, b, low, high):
            if high <= low or b <= a:
                return
            edges = [a] + [p for p in joints if a < p < b] + [b]
            for l, r in zip(edges, edges[1:]):
                for s in (-1, 1):
                    x, z, *_ = footprint((l + r) / 2, s * 0.11, 0, 0)
                    room = room_at(x, z)
                    mat = wall_finishes.get(room)
                    if not mat:
                        if outside and s == 1:
                            exterior(l, r, low, high, porch_wall=porch_wall)
                        continue
                    eave_wall = axis == "z" and mat == lodge
                    # The roof has already risen above the eave at the inner face.
                    rise = 0.08 * (RIDGE - EAVES) / 6 if eave_wall and high == top else 0
                    panel(mat, (l if s > 0 else r, 0.08 * s, low), ((r - l) * s, 0, 0), (0, 0, high + rise - low))
                    if low == 0:
                        # Return the skirting and panelling into each post.
                        edge, end_trim = l, r
                        if l in door_edges:
                            edge += DOOR_CASING
                        if r in door_edges:
                            end_trim -= DOOR_CASING
                        if east_bay:
                            # Run the low skirting under the full stool. The
                            # taller panelling butts into the outside casing.
                            inset = BAY_CASING if high == top else -BAY_CASING
                            if l == a and l != start:
                                edge += inset
                            if r == b and r != end:
                                end_trim -= inset
                        if eave_wall:
                            for post in EAST_POSTS if q > 0 else WEST_POSTS:
                                if l < post < r:
                                    trim(edge, post - POST_WIDTH / 2, s, high, mat, crown=False)
                                    edge = post + POST_WIDTH / 2
                        trim(edge, end_trim, s, high, mat, crown=False)
                    if high == top and not eave_wall and not lake_wall:
                        height = CEILING if axis == "z" and q == -6 and s == 1 else top
                        face = SERVICE_FACE if room == "Powder room" and axis == "z" and q == SERVICE_WALL else 0.08
                        end_face = SERVICE_FACE if room == "Powder room" and axis == "x" and r == SERVICE_WALL else None
                        trim(l, r, s, height, mat, base=False, face=face, return_face=end_face)

        edge = start
        for opening in openings:
            kind, a, b, low, high = opening
            infill(edge, a, 0, top)
            obstacle((edge + a) / 2, 0, a - edge, 0.16)
            infill(a, b, high, top)
            infill(a, b, 0, low)
            if low:
                obstacle((a + b) / 2, 0, b - a, 0.16)
            if kind == "window":
                window(a, b, low, high, side, east_bay=east_bay, fanlight=opening == LAKE_WINDOW)
                if outside:
                    for x in (a - 0.054, b + 0.054):
                        block(cedar, (x, 0.125, (low + high) / 2), (0.144, 0.09, high - low))
                    for y in (low, high):
                        block(oak, ((a + b) / 2, 0.141, y), (b - a + 0.317, 0.186, 0.107))
            elif kind == "lab":
                door_casing(a, b, high, 1, lab=True, back=0.068, reveal=0.001)
            else:
                # The opening has real, wood-lined returns. Keep a slot in
                # the sliding door jambs where the leaf disappears.
                for x, direction in ((a, -1), (b, 1)):
                    if kind in POCKETS:
                        for s in (-1, 1):
                            block(walnut, (x, s * 0.066, high / 2), (0.032, 0.037, high))
                        if direction != POCKETS[kind]:
                            block(walnut, (x + direction * 0.012, 0, high / 2), (0.01, 0.095, high))
                    else:
                        block(walnut, (x, 0, high / 2), (0.036, 0.166, high))
                block(walnut, ((a + b) / 2, 0, high + 0.009), (b - a + 0.02, 0.166, 0.018))
                for s in (-1, 1):
                    door_casing(a, b, high, s)
                if kind == "entry":
                    front_door(a, b, high)
                elif kind in POCKETS:
                    slider(kind, a, b, high)
            edge = b
        infill(edge, end, 0, top)
        obstacle((edge + end) / 2, 0, end - edge, 0.16)


def gable(z, rear=False):
    # A radial fanlight in the south gable. Each interval is bounded by the
    # curve below and the pitch of the roof above.
    with at(0, z, EAVES, 0 if rear else 180, "Gable"):
        radius = 1.63

        def arch(i):
            a = i * pi / 32
            return -radius * cos(a), radius * sin(a)

        def upper(x):
            return x, 0, RIDGE - EAVES + 0.02 - abs(x) * (RIDGE - EAVES) / 6

        pts = [(-6, 0), (0, 0), (6, 0)] if rear else [(-6, 0)] + [arch(i) for i in range(33)] + [(6, 0)]
        for (l, low), (r, high) in zip(pts, pts[1:]):
            quad(lodge, [(l, 0, low), (r, 0, high), upper(r), upper(l)])
            if not rear:
                quad(lodge, [upper(l), upper(r), (r, 0, high), (l, 0, low)])
        if not rear:
            windows.extend([-radius, EAVES, z - 0.15, radius, EAVES + radius, z + 0.15])
            for scale, size, mat in [(1, 0.091, walnut), (0.936, 0.022, honey), (0.38, 0.042, cedar)]:
                tube(mat, [(x * scale, 0.046, y * scale) for x, y in pts[1:-1]], size, 10)
            for i in range(1, 8):
                x, y = arch(i * 4)
                rod(walnut, (0, 0.045, 0), (x, 0.045, y), 0.032, 10)
            area((0, -0.25, 0.85), (0, 2, 0.2), 245, 2.6, SKY, 1.4)
        else:
            block(walnut, (0, 0.05, -0.016), (11.84, 0.18, 0.145))
            block(honey, (0, 0.104, -0.094), (11.84, 0.112, 0.037))


WEST = [(-12.6, 2.1, 13.2, 16.2), (-12, 14, 12, 7.6), (-9, 18.65, 6, 1.7)]


def cut_timber(mat, section, depth):
    """Extrude a four-corner elevation, keeping the grain along the long edges."""
    front = [(x, depth / 2, y) for x, y in section]
    back = [(x, -depth / 2, y) for x, y in section]
    quad(mat, front)
    quad(mat, back[::-1])
    for i in range(4):
        quad(mat, [back[i - 1], back[i], front[i], front[i - 1]])


def wall_post(side, height):
    # Ease the two exposed arrises. Leave the back square against the plaster.
    w = POST_WIDTH / 2
    corners = [(-0.11, -w + 0.009), (-0.101, -w), (0.11, -w), (0.11, w), (-0.101, w), (-0.11, w - 0.009)]
    for i, (x, z) in enumerate(corners):
        u, v = corners[i - 1]
        panel(walnut, (side * x, side * z, 0), (side * (u - x), side * (v - z), 0), (0, 0, height))
    obstacle(0, 0, 0.22, POST_WIDTH)
    # Oak peg through the plate and the post tenon.
    rod(oak, (0, 0, height + 0.092), (-side * 0.113, 0, height + 0.092), 0.014)


def great_room_frame():
    pitch = (RIDGE - EAVES) / 6

    def roofline(x):
        return RIDGE - abs(x) * pitch

    # The plates span the openings. House the rafter feet into the top
    # of each plate, with plumb cuts at the ridge and wall.
    seat = 3.99
    bearing = seat - 0.28
    with at(name="Wall plates"):
        for side, posts in [(-1, WEST_POSTS), (1, EAST_POSTS)]:
            x = side * 5.81
            # Stop the west plate at the two shoulders of the flue.
            spans = [(6.08, 12.10), (13.76, 19.42)] if side < 0 else [(6.08, 19.42)]
            for start, end in spans:
                block(walnut, (x, (start + end) / 2, (seat + bearing) / 2), (0.22, end - start, seat - bearing))
            for z in posts:
                with at(x, z):
                    wall_post(side, bearing)

    with at(name="Roof"):
        for side in (-1, 1):
            panel(
                cedar,
                (-6 if side < 0 else 0, 6, EAVES if side < 0 else RIDGE),
                (6, 0, -side * (RIDGE - EAVES)),
                (0, 13.5, 0),
            )

        # A short ridge piece and two rows of purlins on each slope span
        # each bay. Their ends meet the sides of the trusses.
        for a, b in zip(EAST_POSTS, EAST_POSTS[1:]):
            length = b - a - POST_WIDTH
            mid = (a + b) / 2
            block(walnut, (0, mid, RIDGE - 0.16), (0.22, length, 0.32))
            with at(0, mid):
                for x in (-3.77, -1.8, 1.8, 3.77):
                    left, right = x - 0.11, x + 0.11
                    bottom = roofline(x) - 0.2685
                    cut_timber(walnut, [
                        (left, bottom), (right, bottom),
                        (right, roofline(right)), (left, roofline(left)),
                    ], length)

    for z in EAST_POSTS:
        # The two end frames follow the gable walls around the fanlight.
        truss = z in EAST_POSTS[1:-1]
        with at(0, z, name="King-post trusses" if truss else "Gable rafters"):
            neck = 0.15 if truss else 0
            for left, right in [(-5.92, -neck), (neck, 5.92)]:
                cut_timber(walnut, [
                    (left, roofline(left) - 0.32),
                    (right, roofline(right) - 0.32),
                    (right, roofline(right)),
                    (left, roofline(left)),
                ], POST_WIDTH)
            if not truss:
                continue

            # The continuous tie seats on both plates. The king post hangs
            # the tie at midspan, with struts rising to the inner purlins.
            top = seat + 0.26
            shoulder = seat + 0.009
            block(walnut, (0, 0, (shoulder + top) / 2), (11.84, 0.24, top - shoulder))
            with at(angle=90):
                cut_timber(walnut, [
                    (-0.111, seat), (0.111, seat), (0.12, shoulder), (-0.12, shoulder),
                ], 11.84)
            block(cedar, (0, 0, (top + RIDGE) / 2), (2 * neck, POST_WIDTH, RIDGE - top))
            foot = top + 0.16
            slope = (roofline(1.8) - 0.32 - foot) / (1.8 - neck)

            def strut_edge(offset):
                # Plumb at the king post, bevelled against the rafter soffit.
                x = 1.8 - offset / (slope + pitch)
                return [(neck, foot + offset), (x, roofline(x) - 0.32)]

            section = strut_edge(-0.09) + strut_edge(0.09)[::-1]
            cut_timber(cedar, section, 0.15)
            cut_timber(cedar, [(-x, y) for x, y in reversed(section)], 0.15)
            for side in (-1, 1):
                for x in (0.07, 5.44, 5.63):
                    rod(oak, (side * x, -0.123, top - 0.10), (side * x, 0.123, top - 0.10), 0.014)


def roof():
    with at(name="Roof"):
        for x, z, w, d in WEST:
            panel(chalk, (x - w / 2, z - d / 2, CEILING), (w, 0, 0), (0, d, 0))
    great_room_frame()
    with at(name="West wing beams"):
        for x in (-19, -17.24, -13.75, -11.4, -8.86, -6.18):
            block(walnut, (x, 8.1, 3.512), (0.17, 4.1, 0.278))
        for z, end in ((6.21, -6.06), (9.99, -6.19)):
            block(cedar, ((-19.14 + end) / 2, z, 3.469), (end + 19.14, 0.218, 0.357))
        for z in (10.46, 11.75, 16.95):
            block(walnut, (-12, z, 3.51), (11.9, 0.201, 0.28))


def outlet():
    block(brass, (0, 0.006, 0), (0.082, 0.014, 0.126), 0.005, mode="Solid")
    block(chalk, (0, 0.014, 0), (0.041, 0.009, 0.09), 0.003, mode="Solid")
    for y in (-0.025, 0.025):
        for x in (-0.0065, 0.0065):
            block(black, (x, 0.019, y + 0.005), (0.003, 0.002, 0.01), mode="Solid")
        rod(black, (0, 0.018, y - 0.007), (0, 0.02, y - 0.007), 0.003, 8, mode="Solid")
    for y in (-0.004, 0.004):
        block(stone, (0, 0.02, y), (0.015, 0.004, 0.005), mode="Solid")


def electrics():
    for x, z, angle in [(-11.69, 1.12, 180), (-11.11, 1.12, 180), (-7.71, 19.42, 180), (-1.54, 6.08, 0)]:
        with at(x, z, 1.18, angle, room_at(x, z) + " switch"):
            block(brass, (0, 0.006, 0), (0.082, 0.014, 0.126), 0.005, mode="Solid")
            block(chalk, (0, 0.018, 0), (0.042, 0.019, 0.059), 0.005, mode="Solid")
    for x, z in [(-13.57, 1.28), (-8.095, 3.8)]:
        with at(x, z, 1.18, name=room_at(x, z) + " outlet"):
            outlet()
    for name, x, z, angle, _, d, h in KITCHEN + SERVICE + BEDROOMS:
        with at(x, z, 0, angle, name):
            if name == "Coffee bar":
                with at(-0.12, -d / 2 + 0.057, 1.18):
                    outlet()
            elif name == "Wash counter":
                with at(0.24, -0.48 + 0.046, 1.18):
                    outlet()
            elif name == "Writing desk":
                with at(0.29, -0.295, h):
                    rod(brass, (0, 0, 0), (0, 0, 0.005), 0.036, 20, mode="Solid")
                    rod(chalk, (0, 0, 0.005), (0, 0, 0.007), 0.026, 20, mode="Solid")
                    for i in (-1, 1):
                        block(black, (i * 0.0065, -0.005, 0.007), (0.003, 0.01, 0.002), mode="Solid")
                    rod(black, (0, 0.007, 0.007), (0, 0.007, 0.008), 0.003, 8, mode="Solid")


def structure():
    kitchen_left, back, corner_x, corner_z = ROOMS["Kitchen"]
    great_left, great_back, right, front = ROOMS["Great room"]
    with at(name="Floors"):
        for x, z, w, d in [(0, 12.75, 12, 13.5), *WEST]:
            block(stone, (x, z, -1.504), (w, d, 3), mode="Solid")
        for name, bounds in ROOMS.items():
            if name not in ("Optics lab", "Kitchen", "Dining", "Great room"):
                floor(name, *bounds)
        # The great room boards continue through the northern opening into dining.
        hardwood(ROOMS["Dining"][0], great_back, right, back)
        hardwood(great_left, back, right, front)
        hardwood(kitchen_left, back, corner_x, corner_z)
    # Give the shared service wall a deeper lining than the other partitions.
    with at(name="Service wall"):
        center = SERVICE_WALL - SERVICE_FACE + 0.054
        block(clay, (center, 4.86, CEILING / 2), (0.108, 2.28, CEILING))
        block(umber, (-6.197, 4.86, 0.088), (0.025, 2.28, 0.176))
        obstacle(center, 4.86, 0.108, 2.28)
    for spec in WALLS:
        wall(*spec)
    gable(6.08, True)
    gable(19.42)
    roof()

    # Cap both open ends of the dining span and the projecting corner by the sink.
    for x, z in [(-16.95, back), (corner_x, back), (corner_x, corner_z)]:
        with at(x, z, name="Kitchen post"):
            block(walnut, (0, 0, CEILING / 2), (0.26, 0.28, CEILING))
            block(umber, (0, 0, 0.085), (0.29, 0.31, 0.17))
            block(oak, (0, 0, CEILING - 0.29), (0.33, 0.39, 0.06))
            obstacle(0, 0, 0.26, 0.28)

    with at(GALLERY_RETURN, corner_z, angle=90, name="Gallery return"):
        # Close the siding corner flush with the back of the sink counter.
        block(walnut, (0.04, 0, CEILING / 2), (0.20, 0.26, CEILING))
        span = front - corner_z
        exterior(0.14, span - 0.08, 0, CEILING)
        block(cedar, (span, 0.06, CEILING / 2), (0.16, 0.12, CEILING))
