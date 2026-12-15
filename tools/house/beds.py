"""A pair of walnut bedsteads. Distances along the mattress start at the head."""

from math import copysign, cos, exp, hypot, pi, sin

from geometry import (
    at,
    block,
    brass,
    cedar,
    finish,
    mesh,
    oak,
    point,
    quad,
    rod,
    tube,
    umber,
    walnut,
)

cotton = finish("Unbleached percale", "fff4df")
ecru = finish("Ecru linen", "ead5b7")
flax = finish("Linen cord", "c39d71")
clay = finish("Madder wool", "aa5036")
brick = finish("Oxide red", "743226")
apricot = finish("Apricot twill", "e79862")
spruce = finish("Spruce wool", "54817a")
fir = finish("Deep spruce", "294f50")
sage = finish("Willow twill", "accaac")


def loft_rows(rows, reverse=False):
    """Loft successive (finish, row) pairs. Split vertices at colour changes
    so the point-colour bake keeps narrow stripes crisp.
    """
    previous = last = lower = None
    for mat, path in rows:
        if previous:
            bm, index = mesh("Soft", mat)
            if lower is None or last != mat:
                lower = [bm.verts.new(point(p)) for p in previous]
            upper = [bm.verts.new(point(p)) for p in path]
            for i in range(1, len(path)):
                corners = (lower[i - 1], lower[i], upper[i], upper[i - 1])
                face = bm.faces.new(corners[::-1] if reverse else corners)
                face.material_index, face.smooth = index, True
            lower = upper
        previous, last = path, mat


def frame(w, d, h, main):
    # Set the deck back from the rounded nose and leave a reveal below its lip.
    block(walnut, (0, d / 2, 0.235), (w - 0.14, d - 0.09, 0.15))
    block(umber, (0, d / 2, 0.315), (w - 0.11, d - 0.07, 0.022))
    block(walnut, (0, d / 2 + 0.018, 0.345), (w - 0.055, d - 0.036, 0.045), 0.016)
    for side in (-1, 1):
        x = side * (w / 2 - 0.145)
        block(umber, (x, d - 0.145, 0.097), (0.144, 0.144, 0.194), 0.014)
        block(cedar, (x, d - 0.145, 0.049), (0.15, 0.15, 0.019), 0.006)
        rod(brass, (x, d - 0.046, 0.232), (x, d - 0.037, 0.232), 0.016, 10, mode="Solid")

    # The posts carry a shaped rail over solid, individually framed boards.
    span = w / 2 - 0.135

    def crest(x):
        t = x / span
        return h - 0.15 * (1 - cos(pi * t)) / 2 if main else h - 0.128 + 0.076 * t * t

    for side in (-1, 1):
        x = side * (w / 2 - 0.075)
        top = h - 0.119 if main else h
        block(walnut, (x, 0.073, (top - 0.04) / 2), (0.122, 0.122, top - 0.04))
        block(umber, (x, 0.074, top - 0.048), (0.134, 0.134, 0.026), 0.006)
        block(walnut, (x, 0.075, top - 0.019), (0.15, 0.15, 0.038), 0.012)
        for height in (top - 0.112, 0.77):
            rod(brass, (x, 0.132, height), (x, 0.14, height), 0.013, 10, mode="Solid")

    n = 7 if main else 5
    for i in range(n):
        a, b = (span * (2 * j / n - 1) for j in (i, i + 1))
        ya, yb = crest(a) - 0.063, crest(b) - 0.063
        z = 0.084
        quad(walnut if main else cedar, [(a, z, 0.3), (b, z, 0.3), (b, z, yb), (a, z, ya)])
        quad(umber, [(b, 0.026, 0.3), (a, 0.026, 0.3), (a, 0.026, ya), (b, 0.026, yb)])
        if i:
            block(umber, (a, 0.095, (ya + 0.3) / 2), (0.048, 0.03, ya - 0.3))
            block(walnut, (a, 0.112, (ya + 0.3) / 2), (0.031, 0.014, ya - 0.3))

    # Rolled cap, a shadow line and a narrow contrasting stringing.
    profile = [
        (None, 0.079, -0.10),
        (umber, 0.121, -0.10),
        (umber, 0.121, -0.085),
        (walnut, 0.121, -0.058),
        (oak, 0.121, -0.050),
        (walnut, 0.121, -0.028),
        (umber, 0.133, -0.028),
        (walnut, 0.139, -0.021),
        (walnut, 0.139, -0.009),
        (walnut, 0.13, 0),
        (walnut, 0.018, 0),
        (walnut, 0.018, -0.10),
        (umber, 0.079, -0.10),
    ]
    xs = [span * (i / 16 - 1) for i in range(33)]
    loft_rows((mat, [(x, z, crest(x) + dy) for x in xs]) for mat, z, dy in profile)

    # Three marquetry lozenges in the main suite, fanlights in the guest room.
    for i in (-1, 0, 1):
        x = i * 2 * span / n
        if main:
            y = crest(x) - 0.191
            for mat, r, z in [(oak, 0.059, 0.086), (umber, 0.047, 0.088), (cedar, 0.026, 0.09)]:
                r *= 0.76 if i else 1
                quad(mat, [(x - r * 1.45, z, y), (x, z, y - r), (x + r * 1.45, z, y), (x, z, y + r)])
        else:
            y = crest(x) - 0.199
            for j in range(-3, 4):
                a, b = 0.36 * j - 0.154, 0.36 * j + 0.154
                r = 0.088 - 0.007 * abs(j)
                quad(
                    oak if j % 2 == 0 else umber,
                    [
                        (x + sin(t) * length, 0.087, y + cos(t) * length)
                        for t, length in [(a, 0.013), (b, 0.013), (b, r), (a, r)]
                    ],
                )
            rod(brass, (x, 0.083, y), (x, 0.093, y), 0.012, 10, mode="Solid")


def pillow(w, h, loft, tilt, colors, phase):
    """Stuffed pillow built outwards from the knife edge on both faces."""
    body, trim, cord = colors
    c, s = cos(tilt), sin(tilt)

    def cover(u, v, side):
        # Bias-cut corners stand proud of the seam. Gather the ticking just
        # inside it with short creases that fade into the crown.
        x = u * w / 2 * (0.98 + 0.02 * v**4 - 0.016 * (u * v) ** 12)
        y = v * h / 2 * (0.95 + 0.05 * u**4 - 0.032 * (u * v) ** 12) + 0.007 * sin(6 * u + phase)
        tuck = 0.17 * u**6 * cos(12 * v + phase + 3 * u) + 0.12 * v**6 * sin(14 * u - 3 * v + phase)
        depth = side * loft * ((1 - u * u) * (1 - v * v)) ** 0.47 * (1 + tuck)
        depth += 0.011 * cos(5 * u + phase) * v * v + 0.009 * sin(7 * v - phase) * u * u
        return x, c * depth - s * y, c * y + s * depth

    us = [-cos(pi * i / 16) for i in range(17)]
    vs = [-cos(pi * i / 12) for i in range(13)]
    for side in (-1, 1):
        # Run stripes vertically, down the ends of the shams.
        loft_rows(
            ((trim if i in (4, 13) else body, [cover(u, v, side) for v in vs]) for i, u in enumerate(us)),
            reverse=side > 0,
        )
    perimeter = (
        [(u, -1) for u in us[:-1]]
        + [(1, v) for v in vs[:-1]]
        + [(u, 1) for u in us[:0:-1]]
        + [(-1, v) for v in vs[:0:-1]]
    )
    tube(cord, [cover(u, v, 0) for u, v in perimeter], 0.005, 4, closed=True)


def mattress(w, d):
    # Rounded ticking with two narrow rolls of woven binding. Sample the
    # long edges too, as the pillows shade only part of each side.
    def ring(inset, y):
        corners = [
            (w / 2 - 0.218, 0.221),
            (w / 2 - 0.218, d - 0.218),
            (0.218 - w / 2, d - 0.218),
            (0.218 - w / 2, 0.221),
        ]
        path = []
        for i, (x, z) in enumerate(corners):
            for j in range(5):
                a = (i - 1 + j / 4) * pi / 2
                path.append((x + (0.091 - inset) * cos(a), z + (0.091 - inset) * sin(a), y))
            dx, dz = corners[(i + 1) % 4]
            x0, z0, _ = path[-1]
            path.extend((x0 + (dx - x) * j / 6, z0 + (dz - z) * j / 6, y) for j in range(1, 6))
        return path + [path[0]]

    profile = [
        (None, 0.029, 0.362),
        (ecru, 0.009, 0.373),
        (ecru, 0.003, 0.389),
        (cotton, 0.003, 0.521),
        (cotton, 0, 0.543),
        (ecru, 0, 0.552),
        (cotton, 0.005, 0.57),
        (cotton, 0.017, 0.587),
        (cotton, 0.042, 0.597),
        (cotton, 0.083, 0.6),
    ]
    loft_rows(((mat, ring(inset, y)) for mat, inset, y in profile), reverse=True)
    edge = w / 2 - 0.2
    quad(cotton, [(-edge, d - 0.2, 0.599), (edge, d - 0.2, 0.599), (edge, 0.2, 0.599), (-edge, 0.2, 0.599)])


def quilt(w, d, main, colors):
    wool, border, stripe = colors
    # Parameterise by cloth distances from the two roll-over lines. At the
    # foot corners the spare fabric fans out along the diagonal.
    half, foot = w / 2 - 0.19, d - 0.19

    def drape(u, z, lift):
        a, b = max(0, abs(u) - half), max(0, z - foot)
        r = hypot(a, b)
        # Round the corner of the cut so it hangs just below the other hems.
        distance = (a**8 + b**8) ** 0.125
        angle = min(pi / 2, distance / 0.128)
        fall = max(0, distance - 0.128 * pi / 2)
        wave = sin(10 * u + 3 * z) + 0.57 * sin(19 * z - 6 * u) + 0.46 * sin(22 * u + 13 * z)
        ripple = 0.007 * wave + 0.003 * sin(31 * u - 5 * z)
        # Long diagonal folds run down from the turn-back and softer, shorter
        # puckers travel up from the hanging hem.
        crease = abs(u) - 0.53 + 0.32 * (z - 0.88) + 0.05 * sin(4 * u)
        folds = 0.032 * exp(-80 * crease**2) * exp(-4 * (z - 0.9) ** 2)
        folds += 0.007 * cos(33 * z + 8 * u) * exp(-8 * (abs(u) - half) ** 2)
        folds += 0.012 * sin(24 * u + 5 * z) * exp(-14 * (z - foot) ** 2)
        folds -= 0.014 * exp(-160 * (crease + 0.12) ** 2) * exp(-4 * (z - 0.92) ** 2)
        # Tuck the cuff down to the mattress behind the shams, keeping its
        # sides outside the ticking as the cloth turns the corner.
        if z < 0.8 and lift < 0:
            lift *= 1 - 0.86 * sin(angle)
        radius = 0.128 + (lift + ripple + folds) * (1 - 0.27 * sin(angle))
        radius -= 0.016 * exp(-90 * (z - 0.69) ** 2) * sin(angle)
        reach = radius * sin(angle) + fall * (0.049 + 0.045 * sin(27 * z + 31 * u))
        x = u if not a else copysign(half + reach * a / r, u)
        front = z if not b else foot + reach * b / r
        y = 0.565 + radius * cos(angle) - fall * (1 + 0.055 * wave)
        return x, front, y

    side = [0.039, 0.078, 0.117, 0.156, 0.196, 0.241, 0.287, 0.321, 0.338]
    xs = [-half - a for a in reversed(side)] + [half * (i / 16 - 1) for i in range(33)]
    xs += [half + a for a in side]
    # The duvet turns back to show its lighter lining, then a woven blanket
    # sits across the lower third with a mirrored border at each selvedge.
    rows = [
        (None, 0.603, -0.121),
        (ecru, 0.58, -0.037),
        (cotton, 0.59, 0.018),
        (cotton, 0.627, 0.046),
        (cotton, 0.688, 0.053),
        (cotton, 0.757, 0.039),
        (cotton, 0.795, 0.038),
        (flax, 0.805, 0.038),
        (cotton, 0.846, 0.041),
        (cotton, 0.867, 0.028),
        (ecru, 0.869, 0.007),
        (ecru, 0.89, 0),
    ]
    start, end = (1.41, 2.012) if main else (1.47, 1.99)
    rows += [(ecru, 0.89 + (start - 0.89) * i / 10, 0) for i in range(1, 11)]
    rows += [
        (border, start + 0.009, 0.017),
        (wool, start + 0.045, 0.02),
        (stripe, start + 0.06, 0.02),
        (border, start + 0.085, 0.02),
        (cotton, start + 0.107, 0.02),
        (border, start + 0.13, 0.02),
        (stripe, start + 0.144, 0.02),
    ]
    rows += [(wool, start + 0.144 + (end - start - 0.288) * i / 6, 0.02) for i in range(1, 7)]
    rows += [
        (stripe, end - 0.13, 0.02),
        (border, end - 0.107, 0.02),
        (cotton, end - 0.085, 0.02),
        (border, end - 0.06, 0.02),
        (stripe, end - 0.045, 0.02),
        (wool, end - 0.009, 0.02),
        (border, end, 0),
    ]
    rows += [(ecru, end + (foot - end) * i / 5, 0) for i in range(1, 6)]
    rows += [(ecru, foot + a, 0) for a in side]
    rows += [(flax, foot + 0.345, -0.012), (ecru, foot + 0.34, -0.043)]

    def row(z, lift):
        path = []
        for x in [-half - 0.34, *xs, half + 0.34]:
            bias = (0.01 * x + 0.109 * exp(-x * x)) * exp(-9 * (z - 0.65) ** 2)
            ripple = (0.014 * sin(5 * x + z) + 0.008 * cos(8 * x - 2 * z)) * min(1, (d - z + 0.2) * 3)
            turn = 0.036 if abs(x) > half + 0.339 and lift >= 0 else 0
            path.append(drape(x, z + bias + ripple, lift - turn))
        return path

    loft_rows(((mat, row(z, lift)) for mat, z, lift in rows), reverse=True)


def bed(name, w, d, h):
    main = name == "Main bed"
    colors = (clay, brick, apricot) if main else (spruce, fir, sage)
    with at(z=-d / 2):
        frame(w, d, h, main)
        mattress(w, d)
        quilt(w, d, main, colors)
        for s in (-1, 1):
            with at(s * (w - 0.23) / 4, 0.272, 0.85, s * 2):
                pillow((w - 0.294) / 2, 0.55, 0.116, 0.38, (cotton, ecru, flax), s)
            with at(s * (0.417 if main else 0.317), 0.527, 0.764 if main else 0.792, -s * 4):
                pillow(
                    0.765 if main else 0.562,
                    0.355 if main else 0.422,
                    0.093,
                    0.43,
                    (colors[0], colors[2], colors[1]),
                    s * 2,
                )
