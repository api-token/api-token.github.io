"""A rosewood concert grand on the short stick, and its matching duet bench."""

from math import asin, atan2, ceil, cos, exp, hypot, sin

import bmesh
from mathutils import Vector

from geometry import block, finish, globe, mesh, obstacles, point, rod, tube, turn

case = finish("French polish", "331e20", rough=0.27)
edge = finish("Ebonised pear", "1b1418", rough=0.3)
veneer = finish("Rosewood", "613129", rough=0.34)
gilt = finish("Old gold", "dba658", 0.78, 0.35)
plate = finish("Bronzed iron", "b67436", 0.56, 0.46)
spruce = finish("Soundboard", "e6ad66")
copper = finish("Wound bass", "d78650", 0.66, 0.38)
wire = finish("Piano wire", "d9cbbb", 0.65, 0.35)
felt = finish("Wool felt", "ac172b")
ivory = finish("Ivories", "fff4dc")
ebony = finish("Sharps", "141118", rough=0.32)
paper = finish("Vellum", "ffefca")
ink = finish("Engraving", "44342d")
hide = finish("Cordovan", "682127", rough=0.46)


def face(mat, corners, mode="Soft", *, cuts=0):
    bm, index = mesh(mode, mat)
    f = bm.faces.new([bm.verts.new(point(p)) for p in corners])
    f.material_index = index
    if cuts:  # Give the vertex bake samples away from the rim / binding.
        triangles = bmesh.ops.triangulate(bm, faces=[f])["faces"]
        edges = {e for tri in triangles for e in tri.edges}
        bmesh.ops.subdivide_edges(bm, edges=list(edges), cuts=cuts, use_grid_fill=True)


def strip(mat, lower, upper, mode="Solid", *, closed=False, smooth=True):
    """Share normals along a moulding, keeping its arrises sharp."""
    bm, index = mesh(mode, mat)
    pairs = [(bm.verts.new(point(a)), bm.verts.new(point(b))) for a, b in zip(lower, upper)]
    for i in range(0 if closed else 1, len(pairs)):
        a, b = pairs[i - 1]
        c, d = pairs[i]
        f = bm.faces.new((a, c, d, b))
        f.material_index, f.smooth = index, smooth


def moulding(profile, contour, *, closed=False):
    """Each finish applies from the previous contour up to this one."""
    previous = None
    for inset, height, mat in profile:
        row = contour(inset, height)
        if previous:
            strip(mat, previous, row)
            if closed:
                face(mat, [previous[-1], previous[0], row[0], row[-1]], "Solid")
        previous = row


def across(mat, x, width, profile, mode="Solid"):
    """Extrude a side elevation, traced from the front along the top."""
    left, right = [[(x + s * width / 2, z, y) for z, y in profile] for s in (-1, 1)]
    face(mat, left, mode)
    face(mat, reversed(right), mode)
    strip(mat, right, left, mode, closed=True, smooth=False)


def outline(radius, tail):
    # Follow the bent side from the treble shoulder, around the tail, up the spine.
    path = [Vector((radius, 0.70)), Vector((radius, 0.34))]
    for a, b, c, steps in [
        ((radius, -0.23), (0.17, -0.22), (0.085, -0.79), 13),
        ((0.035, -1.12), (-0.095, tail), (-0.43, tail), 9),
        ((-0.705, tail), (-radius, -1.13), (-radius, -0.91), 8),
    ]:
        start = path[-1]
        for i in range(1, steps + 1):
            t = i / steps
            path.append(
                start * (1 - t) ** 3
                + Vector(a) * (3 * t * (1 - t) ** 2)
                + Vector(b) * (3 * t * t * (1 - t))
                + Vector(c) * t**3
            )
    path.append(Vector((-radius, 0.70)))
    normals = []
    for i in range(len(path)):
        dx, dz = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        normals.append(Vector((dz, -dx)))

    def contour(inset, y):
        return [(*(p + n * inset), y) for p, n in zip(path, normals)]

    return contour


def piano_bounds(contour, radius, front):
    # Slice the rotated case and keyboard into narrow boxes for the walker.
    rim = [(radius, front, 0), *contour(0, 0), (-radius, front, 0)]
    path = [(p.x, -p.y) for p in map(point, rim)]
    left = min(x for x, z in path)
    width = max(x for x, z in path) - left
    count = ceil(width / 0.1)
    for i in range(count):
        lo, hi = left + width * i / count, left + width * (i + 1) / count
        # Extrema occur at rim vertices or where an edge crosses a slice boundary.
        depths = [z for x, z in path if lo <= x <= hi]
        for (x, z), (u, v) in zip(path, path[1:] + path[:1]):
            for cut in (lo, hi):
                if min(x, u) < cut < max(x, u):
                    depths.append(z + (cut - x) * (v - z) / (u - x))
        obstacles.extend(round(n, 4) for n in (lo, min(depths), hi, max(depths)))


def belly(contour):
    moulding(
        [
            (0.006, 0.611, None),
            (0, 0.617, edge),
            (0, 0.641, case),
            (0.006, 0.647, veneer),
            (0.006, 0.653, gilt),
            (0.006, 0.918, case),
            (0.006, 0.921, gilt),
            (0.006, 0.937, case),
            (0, 0.944, veneer),
            (0, 0.96, edge),
            (0.005, 0.965, case),
            (0.069, 0.965, veneer),
            (0.074, 0.96, case),
            (0.074, 0.821, veneer),
        ],
        contour,
    )
    face(edge, reversed(contour(0.006, 0.611)), "Solid")
    face(spruce, contour(0.074, 0.828), cuts=3)
    moulding([(0.073, 0.83, None), (0.073, 0.868, plate), (0.11, 0.868, gilt), (0.11, 0.83, plate)], contour)
    block(plate, (0, 0.676, 0.856), (1.49, 0.11, 0.056), 0.008, mode="Solid")
    block(felt, (-0.51, 0.621, 0.896), (0.41, 0.02, 0.036), mode="Soft")
    block(felt, (0.205, 0.621, 0.884), (1.02, 0.02, 0.012), mode="Soft")

    def course(mat, count, front, x, z):
        bass = mat == copper
        height, radius, pitch = (0.914, 0.002, 0.006) if bass else (0.89, 0.001, 0.004)
        slope = (front - x) / (0.636 - z)
        for j in range(count):
            offset = (j - (count - 1) / 2) * pitch
            pin = (front + offset + slope * j * 0.012, 0.636 + j * 0.012)
            rod(gilt, (*pin, 0.88), (*pin, height + 0.008), 0.0025, 6, mode="Solid")
            rod(mat, (*pin, height), (x + offset, z, height), radius, 5 if bass else 4, mode="Solid")

    bass_bridge = [(-0.57, -1.105, 0.871), (-0.17, -1.025, 0.871)]
    tube(plate, bass_bridge, 0.044, 8, mode="Solid")
    single_bass, paired_bass = 10, 14
    bass_notes = single_bass + paired_bass
    for i in range(bass_notes):
        t = (i + 0.5) / bass_notes
        x, z, _ = Vector(bass_bridge[0]).lerp(Vector(bass_bridge[1]), t)
        course(copper, 1 if i < single_bass else 2, -0.684 + 0.36 * t, x, z)

    bridge = [
        (-0.46, -0.95, 0.86),
        (-0.18, -0.83, 0.86),
        (-0.07, -0.61, 0.86),
        (0.19, -0.255, 0.86),
        (0.5, 0.005, 0.86),
        (0.655, 0.195, 0.86),
    ]
    tube(plate, bridge, 0.033, 8, mode="Solid")
    treble_notes = (16, 8, 16, 16, 8)
    for a, b, notes in zip(bridge, bridge[1:], treble_notes):
        for i in range(notes):
            x, z, _ = Vector(a).lerp(Vector(b), (i + 0.5) / notes)
            course(wire, 3, 0.86 * x + 0.104, x, z)

    for x, u, z in [
        (-0.699, -0.67, -1.015),
        (-0.319, -0.12, -0.962),
        (0.029, 0.11, -0.46),
        (0.356, 0.454, -0.106),
        (0.706, 0.698, 0.21),
    ]:
        rod(plate, (x, 0.686, 0.876), (x, 0.686, 0.952), 0.018, 10, mode="Solid")
        rod(plate, (u, z, 0.823), (u, z, 0.95), 0.024, 10, 0.019, mode="Solid")
        rod(plate, (x, 0.686, 0.952), (u, z, 0.95), 0.023, 8, 0.019, mode="Solid")


def lid(contour, r, height):
    # Rotate about the long bass hinge. The folded forepart sets the high point.
    hinge = 0.977
    span = 2 * r - 0.005
    angle = asin((height - hinge) / hypot(span, 0.064)) - atan2(0.064, span)

    def lift(x, z, y):
        return (-r + (x + r) * cos(angle) - y * sin(angle), z, hinge + (x + r) * sin(angle) + y * cos(angle))

    def leaf(inset, y):
        row = contour(inset, y)
        return [lift(x, z - inset if z > 0.69 else z, y) for x, z, _ in row]

    def fold(inset, y):
        return [
            lift(x, z, y)
            for x, z in [
                (r - inset, 0.7 - inset),
                (r - inset, 0.347 + inset),
                (-r + 0.014 + inset, 0.347 + inset),
                (-r + 0.014 + inset, 0.7 - inset),
            ]
        ]

    for shape, base in [(leaf, 0), (fold, 0.034)]:
        face(veneer if not base else case, reversed(shape(0.004, base)), "Solid")
        moulding(
            [
                (0.004, base, None),
                (0, base + 0.004, case),
                (0, base + 0.025, edge),
                (0.005, base + 0.03, case),
                (0.022, base + 0.03, case),
                (0.025, base + 0.03, gilt),
            ],
            shape,
            closed=True,
        )
        face(case, shape(0.025, base + 0.03), "Solid")

    for z in (-0.76, -0.115, 0.535):
        rod(gilt, (-r, z - 0.058, hinge), (-r, z + 0.058, hinge), 0.011, 10, mode="Solid")
        block(gilt, (-r, z, 0.95), (0.006, 0.085, 0.038), mode="Solid")
    for x in (-0.625, 0, 0.625):
        rod(gilt, lift(x - 0.052, 0.702, 0.032), lift(x + 0.052, 0.702, 0.032), 0.007, 8, mode="Solid")

    foot, cup = Vector((r - 0.047, 0.375, 0.961)), Vector(lift(0.582, 0.24, 0))
    rod(edge, foot, cup, 0.021, 10, 0.013, mode="Solid")
    for a, b in [(0, 0.08), (0.94, 1)]:
        rod(gilt, foot.lerp(cup, a), foot.lerp(cup, b), 0.022, 10, mode="Solid")


def keyboard(r, front):
    block(case, (0, (0.7 + front) / 2, 0.654), (2 * r, front - 0.7, 0.086), 0.008, mode="Solid")
    block(edge, (0, 1.177, 0.706), (1.464, 0.203, 0.028), 0.005, mode="Solid")
    block(gilt, (0, front, 0.655), (2 * r - 0.026, 0.002, 0.004), mode="Solid")
    for s in (-1, 1):
        across(
            case,
            s * (r - 0.037),
            0.074,
            [
                (front - 0.012, 0.768),
                (front - 0.018, 0.778),
                (1.224, 0.783),
                (1.163, 0.794),
                (1.119, 0.82),
                (1.088, 0.862),
                (1.058, 0.924),
                (1.028, 0.954),
                (0.977, 0.965),
                (0.7, 0.965),
                (0.7, 0.652),
                (front - 0.012, 0.652),
            ],
        )
        block(veneer, (s * 0.684, 1.149, 0.731), (0.132, 0.229, 0.07), 0.006, mode="Solid")
        block(gilt, (s * 0.674, 1.266, 0.742), (0.072, 0.006, 0.004), mode="Solid")
    block(case, (0, 0.884, 0.813), (2 * r - 0.144, 0.371, 0.277), 0.008, mode="Solid")
    block(edge, (0, 1.07, 0.87), (1.464, 0.021, 0.155), 0.007, mode="Solid")
    block(veneer, (0, 1.076, 0.938), (1.464, 0.027, 0.018), 0.004, mode="Solid")
    block(felt, (0, 1.077, 0.752), (1.24, 0.014, 0.018), mode="Soft")
    # A0 through C8. Set the sharps slightly outwards in each group of two or three.
    pitch = 1.232 / 52
    shifts = {0: -0.0015, 1: 0.0015, 3: -0.0022, 4: 0, 5: 0.0022}
    for i in range(52):
        x = (i - 25.5) * pitch
        across(
            ivory,
            x,
            pitch - 0.0011,
            [
                (1.25, 0.751),
                (1.19, 0.751),
                (1.087, 0.751),
                (1.081, 0.751),
                (1.081, 0.719),
                (1.248, 0.719),
                (1.248, 0.744),
                (1.252, 0.744),
                (1.252, 0.749),
            ],
            "Soft",
        )
        degree = (i + 5) % 7  # C = 0
        if degree in shifts and i < 51:
            across(
                ebony,
                x + pitch / 2 + shifts[degree],
                0.0133,
                [(1.173, 0.767), (1.17, 0.769), (1.085, 0.769), (1.076, 0.75), (1.177, 0.75)],
                "Soft",
            )

    # Inlaid mountain mark between two hairlines on the fallboard.
    for s in (-1, 1):
        block(gilt, (s * 0.309, 1.081, 0.86), (0.464, 0.002, 0.002), mode="Solid")
        for x, size in [(0, 0.027), (0.033, 0.016)]:
            rod(gilt, (s * x, 1.082, 0.854 + size), (s * (x + size), 1.082, 0.854 - size / 2), 0.0023, 5, mode="Solid")
    globe(gilt, (0, 1.082, 0.849), (0.006, 0.002, 0.006), 8, 4, mode="Solid")


def music_desk():
    # Recessed panel and pierced wings behind the open folio.
    def desk(x, y, depth=0):
        return (x, 0.992 - 0.39 * y + depth, 0.958 + y)

    def slat(x, width, bottom, top):
        across(
            veneer, x, width, [desk(0, y, t)[1:] for y, t in [(top, 0), (top, -0.024), (bottom, -0.024), (bottom, 0)]]
        )

    slat(0, 0.486, 0, 0.31)
    slat(0, 0.79, 0.31, 0.341)
    slat(0, 0.79, 0, 0.034)
    for s in (-1, 1):
        for x, width in [(0.273, 0.013), (0.317, 0.025), (0.377, 0.036)]:
            slat(s * x, width, 0.034, 0.31)
        for x in (0.277, 0.36):
            rod(gilt, desk(s * x, 0.325), desk(s * x, 0.325, 0.004), 0.007, 8, mode="Solid")
    lip_top = 0.009
    block(case, (0, 0.998, 0.958), (0.825, 0.108, 2 * lip_top), 0.004, mode="Solid")
    block(gilt, (0, 1.052, 0.958), (0.796, 0.003, 0.004), mode="Solid")
    across(
        hide,
        0,
        0.008,
        [desk(0, lip_top + y, t)[1:] for y, t in [(0.288, 0.01), (0.288, 0), (0, 0), (0, 0.01)]],
    )
    for side in (-1, 1):
        # Two planes per page give a soft spine shadow and a lift at the fore-edge.
        def page(x, y, relief=0):
            bow = min(x * 0.25, 0.016 - 0.05 * x)
            return desk(side * x, y + lip_top, 0.008 + bow + relief)

        def patch(mat, points, relief=0.0007):
            corners = [page(x, y, relief) for x, y in points]
            face(mat, corners if side == 1 else reversed(corners), cuts=3 if mat == paper else 0)

        def line(x, y, length, height):
            patch(ink, [(x, y), (x + length, y), (x + length, y + height), (x, y + height)])

        for a, b in [(0, 0.05333), (0.05333, 0.219)]:
            rim = [page(a, 0.287), page(b, 0.287), page(b, 0.287, -0.007), page(a, 0.287, -0.007)]
            face(paper, rim if side == 1 else reversed(rim))
            patch(paper, [(a, 0), (b, 0), (b, 0.287), (a, 0.287)], 0)
        fore_edge = [page(0.219, y, t) for y, t in [(0, 0), (0, -0.007), (0.287, -0.007), (0.287, 0)]]
        face(paper, fore_edge if side == 1 else reversed(fore_edge))
        line(0.079, 0.261, 0.07, 0.0035)
        line(0.09, 0.255, 0.048, 0.001)
        # Paired staves, bar lines and beamed groups; all engraving is geometry.
        for system in range(4):
            bottom = 0.024 + 0.058 * system
            for x in (0.019, 0.109, 0.199):
                line(x, bottom, 0.0008, 0.037)
            for hand in range(2):
                y = bottom + 0.023 * hand
                for i in range(5):
                    for a, b in [(0.019, 0.05333), (0.05333, 0.199)]:
                        line(a, y + 0.0035 * i, b - a, 0.0006)
                # Two measures of a broken-chord figure. Keep the stems and
                # noteheads facing the same way on both sides of the binding.
                for bar in range(2):
                    pitches = (0, 2, 4, 5, 4) if hand else (4, 2, 3, 1, 0)
                    root = (bar + 2 * system + side) % 3
                    for i, pitch in enumerate(pitches):
                        u = 0.035 + 0.09 * bar + 0.016 * i
                        x = u if side == 1 else 0.218 - u
                        v = y + 0.00175 * (root + pitch)
                        patch(
                            ink,
                            [
                                (x - 0.003, v),
                                (x - 0.002, v - 0.002),
                                (x, v - 0.002),
                                (x + 0.003, v),
                                (x + 0.002, v + 0.002),
                                (x, v + 0.002),
                            ],
                            0.001,
                        )
                        stem = x + side * (0.002 if hand else -0.003)
                        stop = y + (0.019 if hand else -0.005)
                        line(stem, min(v, stop), 0.001, abs(stop - v))
                        if i in (1, 3):
                            line(stem if side == 1 else stem - 0.016, stop - 0.0009, 0.016, 0.0018)


def undercarriage(r):
    compressed_pile, wheel_radius = 0.012, 0.033
    axle = compressed_pile + wheel_radius
    for x, z in [(-r + 0.135, 1.049), (r - 0.135, 1.049), (-0.403, -1.061)]:
        # Split brass casters below a fluted, tapered leg.
        for offset in (-0.017, 0.017):
            rod(gilt, (x + offset - 0.012, z, axle), (x + offset + 0.012, z, axle), wheel_radius, 12, mode="Solid")
        rod(edge, (x - 0.034, z, axle), (x + 0.034, z, axle), 0.01, 8, mode="Solid")
        turn(
            gilt,
            x,
            z,
            [(0.01, axle), (0.01, 0.076), (0.046, 0.083), (0.046, 0.094), (0.038, 0.1), (0.038, 0.122)],
            12,
            mode="Solid",
        )
        turn(
            case,
            x,
            z,
            [
                (0.036, 0.113),
                (0.046, 0.131),
                (0.038, 0.145),
                (0.035, 0.16),
                (0.06, 0.444),
                (0.067, 0.456),
                (0.067, 0.472),
                (0.058, 0.482),
                (0.074, 0.523),
                (0.072, 0.542),
            ],
            12,
            mode="Solid",
        )
        for y, radius in [(0.122, 0.044), (0.452, 0.069), (0.537, 0.076)]:
            rod(gilt, (x, z, y), (x, z, y + 0.007), radius, 12, mode="Solid")
        block(case, (x, z, 0.578), (0.162, 0.164, 0.086), 0.008, mode="Solid")
        for direction in (-1, 1):
            rod(veneer, (x + direction * 0.035, z, 0.163), (x + direction * 0.06, z, 0.438), 0.005, 6, mode="Solid")

    block(case, (0, 0.897, 0.58), (0.336, 0.122, 0.074), 0.012, mode="Solid")
    block(case, (0, 0.897, 0.131), (0.323, 0.132, 0.093), 0.016, mode="Solid")
    block(gilt, (0, 0.897, 0.101), (0.325, 0.133, 0.009), mode="Solid")
    for s in (-1, 1):
        tube(
            case,
            [
                (s * x, 0.897, y)
                for x, y in [
                    (0.127, 0.147),
                    (0.099, 0.205),
                    (0.078, 0.298),
                    (0.083, 0.36),
                    (0.106, 0.447),
                    (0.133, 0.505),
                    (0.133, 0.559),
                ]
            ],
            0.023,
            10,
            mode="Solid",
        )
        rod(plate, (s * 0.106, 0.868, 0.166), (s * 0.24, 0.463, 0.614), 0.009, 7, mode="Solid")
    for x in (-0.057, 0, 0.057):
        rod(gilt, (x, 0.897, 0.166), (x, 0.897, 0.568), 0.0065, 8, mode="Solid")
        rod(gilt, (x, 0.948, 0.122), (x, 1.054, 0.076), 0.011, 8, mode="Solid")
        globe(gilt, (x, 1.063, 0.076), (0.021, 0.055, 0.011), 10, 5, mode="Solid")


def bench(w, d, h):
    for s in (-1, 1):
        for t in (-1, 1):
            x, z = s * (w / 2 - 0.072), t * (d / 2 - 0.067)
            turn(
                case,
                x,
                z,
                [
                    (0, 0.008),
                    (0.031, 0.008),
                    (0.024, 0.063),
                    (0.03, 0.076),
                    (0.024, 0.093),
                    (0.04, 0.304),
                    (0.035, 0.326),
                    (0.04, 0.345),
                ],
                8,
                mode="Solid",
            )
            rod(gilt, (x, z, 0), (x, z, 0.027), 0.029, 8, mode="Solid")
        rod(gilt, (s * (w / 2 - 0.06), 0, 0.376), (s * (w / 2 - 0.02), 0, 0.376), 0.014, 8, mode="Solid")
        rod(edge, (s * (w / 2 - 0.023), 0, 0.376), (s * (w / 2 - 0.004), 0, 0.376), 0.039, 12, mode="Solid")
        rod(gilt, (s * (w / 2 - 0.006), 0, 0.376), (s * w / 2, 0, 0.376), 0.04, 12, mode="Solid")
    block(case, (0, 0, 0.381), (w - 0.067, d - 0.053, 0.091), 0.009, mode="Solid")
    block(gilt, (0, 0, 0.367), (w - 0.065, d - 0.051, 0.004), mode="Solid")
    block(edge, (0, 0, 0.427), (w - 0.024, d - 0.018, 0.025), 0.008, mode="Solid")

    # A single continuous leather surface pulled down at the eight buttons.
    bm, index = mesh("Soft", hide)
    nx, nz = 32, 16

    def cushion(i, j, inset=0, drop=0):
        u, v = 2 * i / nx - 1, 1 - 2 * j / nz
        x = u * (w / 2 - 0.004 - inset - 0.024 * abs(v) ** 12)
        z = v * (d / 2 - 0.004 - inset - 0.024 * abs(u) ** 20)
        dist2 = ((i % 8) - 4) ** 2 + ((j % 8) - 4) ** 2
        return (x, z, h - drop - 0.019 * exp(-0.48 * dist2) - 0.011 * (u**8 + v**8))

    rows = [[bm.verts.new(point(cushion(i, j, 0.016))) for i in range(nx + 1)] for j in range(nz + 1)]
    for j in range(nz):
        for i in range(nx):
            f = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
            f.material_index, f.smooth = index, True
            if i % 8 == j % 8 == 4:
                globe(hide, cushion(i, j, 0.016, -0.003), (0.011, 0.011, 0.005), 7, 3)
    border = (
        [(i, 0) for i in range(nx)]
        + [(nx, j) for j in range(nz)]
        + [(nx - i, nz) for i in range(nx)]
        + [(0, nz - j) for j in range(nz)]
    )

    def welt(inset, drop):
        return [cushion(i, j, inset, drop) for i, j in border]

    strip(hide, welt(0.009, 0.075), welt(0, 0.021), "Soft", closed=True)
    strip(hide, welt(0, 0.021), welt(0.016, 0), "Soft", closed=True)
    tube(veneer, welt(0, 0.027), 0.003, 5, closed=True)


def piano(name, w, d, h):
    if name == "Piano stool":
        bench(w, d, h)
        return
    radius = w / 2 - 0.013
    contour = outline(radius, -d / 2 + 0.008)
    front = d / 2 - 0.003
    piano_bounds(contour, radius, front)
    belly(contour)
    lid(contour, radius, h)
    keyboard(radius, front)
    music_desk()
    undercarriage(radius)
