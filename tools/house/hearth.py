"""Great room inglenook. The west wall is at -d/2 in the local frame."""

from math import cos, sin, tau
from random import Random

from mathutils import Vector

from geometry import (
    area,
    black,
    block,
    brass,
    chalk,
    finish,
    globe,
    mesh,
    oak,
    panel,
    point,
    quad,
    rod,
    tube,
    turn,
    umber,
    walnut,
)
from prints import SIERRA
from shell import EAVES, RIDGE

fieldstone = [
    finish("Ledge " + c, c)
    for c in (
        "b19980",
        "a38872",
        "c3a386",
        "aa9582",
        "947c6a",
        "b79a7c",
        "93877e",
        "ccb396",
    )
]
mortar = finish("Pointing", "655548")
flag = finish("Honed bluestone", "67605a")
soot = finish("Soot", "231b1a")
brick = finish("Fireclay", "673b2c")
bark = finish("Charred oak", "352421")
jade = finish("Copper glaze", "27766b")
coal = finish("Coals", "fa490e", emit=1.3)
gold = finish("Wood fire", "ff9225", emit=2.2)
core = finish("Hot heart", "ffd878", emit=3.1)


def masonry(w, back, h, rng):
    # Projecting seat with a shadow line below the five flagstones.
    block(soot, (0, -0.023, 0.055), (w - 0.232, -2 * back - 0.064, 0.112))
    block(mortar, (0, -0.023, 0.145), (w - 0.162, -2 * back - 0.054, 0.137))
    for i in range(5):
        block(
            fieldstone[(i * 3) % 8],
            ((i - 2) * (w - 0.105) / 5, -0.019, 0.131),
            ((w - 0.105) / 5 - 0.008, -2 * back - 0.048, 0.157),
        )
        block(flag, ((i - 2) * w / 5, 0.001, 0.251), (w / 5 - 0.007, -2 * back - 0.002, 0.084))

    def course(left, right, low, high, front, count):
        edges = (
            [left] + [left + (right - left) * (i + rng.uniform(-0.32, 0.32)) / count for i in range(1, count)] + [right]
        )
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            # Full-depth stones turn the corner. Split a few long stones
            # into two thin ledges, carrying the joint down the return.
            rear = back + 0.002 if i in (0, count - 1) else front - 0.112
            beds = [low, high]
            if b - a > 0.42 and high - low > 0.15 and rng.random() < 0.36:
                beds.insert(1, low + (high - low) * rng.uniform(0.38, 0.62))
            for y, t in zip(beds, beds[1:]):
                face = front + rng.uniform(-0.023, 0.022)
                mat = rng.choice(fieldstone)
                # Leave out the buried back of each stone.
                l, r = a + 0.0045, b - 0.0045
                base = y + 0.0045
                up = (0, 0, t - y - 0.009)
                panel(mat, (l, face, base), (r - l, 0, 0), up)
                panel(mat, (l, rear, base), (0, face - rear, 0), up)
                panel(mat, (r, face, base), (0, rear - face, 0), up)
                panel(mat, (l, face, t - 0.0045), (r - l, 0, 0), (0, rear - face, 0))
                panel(mat, (l, rear, base), (r - l, 0, 0), (0, face - rear, 0))

    for s in (-1, 1):
        block(mortar, (s * 1.201, -0.291, 0.877), (0.717, 0.717, 1.17))
        beds = [0.293, 0.468, 0.573, 0.784, 0.913, 1.02, 1.223, 1.343, 1.462]
        for i, (y, t) in enumerate(zip(beds, beds[1:])):
            course(*sorted([s * (0.82 if t <= 1.02 else 1.04), s * 1.605]), y, t, 0.119, 2 if i % 3 else 3)

    # Stepped shoulders give way to a straight flue. The recessed continuous
    # backing keeps the wall from showing through the open mortar joints.
    beds = [1.73, 1.92, 2.03, 2.20, 2.42, 2.56, 2.73, 2.85, 3.07, 3.22, 3.4, 3.52, 3.71, 3.91, 4.068, h - 0.202]

    def shoulder(y):
        taper = min(1, (y - 1.73) / 2.04)
        return 1.51 - 0.68 * taper, 0.016 - 0.173 * taper

    def lining(y):
        x, z = shoulder(y)
        x, z = x - 0.041, z - 0.056
        return [(-x, back, y), (-x, z, y), (x, z, y), (x, back, y)]

    for y, t in [(beds[0], 3.77), (3.77, beds[-1])]:
        low, high = lining(y), lining(t)
        for i in range(3):
            quad(mortar, [low[i], low[i + 1], high[i + 1], high[i]])
    for y, t in zip(beds, beds[1:]):
        x, z = shoulder(y)
        course(-x, x, y, t, z, rng.randint(4, 6) if x > 1 else 4)

    # Cut the head of the chimney to the west vault. The roof starts at
    # the wall centre line, 80 mm beyond the back of the stonework.
    def height(z):
        return EAVES + (z - back + 0.08) * (RIDGE - EAVES) / 6 + 0.004

    y = beds[-1]
    for i in range(4):
        a, b = -0.826 + i * 0.415, -0.419 + i * 0.415
        z = rng.uniform(-0.173, -0.135)
        mat = rng.choice(fieldstone)
        panel(mat, (a, z, y), (b - a, 0, 0), (0, 0, height(z) - y))
        for x, u, v in [(a, back if i == 0 else -0.236, z), (b, z, back if i == 3 else -0.236)]:
            quad(mat, [(x, u, y), (x, v, y), (x, v, height(v)), (x, u, height(u))])
    panel(mortar, (-0.812, -0.213, y), (1.624, 0, 0), (0, 0, height(-0.213) - y))


def arch():
    # A low segmental arch. Each voussoir fans out to meet the level
    # underside of the mantel, with a dropped, proud central keystone.
    def edge(t, depth, gap=0):
        return (0.82 * (t + gap), depth, 1.22 - 0.20 * t * t)

    block(soot, (0, -0.53, 0.877), (1.68, 0.086, 1.17))
    for j in range(8):
        for i in range(-2, 3):
            panel(
                brick if (i + j) % 3 else bark,
                (i * 0.346 - 0.263 + 0.173 * (j % 2), -0.484, 0.298 + j * 0.141),
                (0.338, 0, 0),
                (0, 0, 0.133),
            )
    for s in (-1, 1):
        a, b = (s * 0.587, -0.489, 0.293), (s * 0.82, 0.103, 0.293)
        u, v = (a, b) if s > 0 else (b, a)
        panel(brick, u, Vector(v) - Vector(u), (0, 0, 0.84))
        block(black, (s * 0.810, 0.11, 0.657), (0.042, 0.068, 0.729), mode="Solid")
        # Trapezoidal springers fill the space between the fan and the piers.
        for base, top in [(1.024, 1.218), (1.227, 1.456)]:
            face = [
                (s * (0.823 + 0.48 * (y - 1.02)), 0.118, y) if inner else (s * 1.036, 0.118, y)
                for inner, y in [(True, base), (False, base), (False, top), (True, top)]
            ]
            quad(fieldstone[3], face if s > 0 else face[::-1])
    block(soot, (0, -0.16, 0.299), (1.641, 0.61, 0.018))
    for i in range(13):
        left, right = (2 * i - 13) / 13, (2 * i - 11) / 13
        z = 0.201 if i == 6 else 0.145 + 0.012 * (i % 3)
        mat = fieldstone[7 if i == 6 else (5, 0, 2, 3)[i % 4]]
        # Dark reveal and stone-lined soffit, both following the arch.
        a, b = edge(left, 0.10), edge(right, 0.10)
        quad(soot, [b, a, edge(left, -0.49), edge(right, -0.49)])
        rod(black, a, b, 0.035, 8, mode="Solid")
        a, b = edge(left, z, 0.005), edge(right, z, -0.005)
        if i == 6:
            a, b = (a[0], z, 1.179), (b[0], z, 1.179)
        c, d = (1.04 * right - 0.004, z, 1.461), (1.04 * left + 0.004, z, 1.461)
        quad(mat, [a, b, c, d])
        for p, q in [(a, b), (b, c), (d, a)]:
            quad(mat, [p, (p[0], 0.087, p[2]), (q[0], 0.087, q[2]), q])
        quad(mortar, [edge(left, 0.086), edge(right, 0.086), (1.04 * right, 0.086, 1.462), (1.04 * left, 0.086, 1.462)])


def mantel():
    for s in (-1, 1):
        # The corbel sweeps out of the pier in a pair of carved steps.
        x = s * 1.303
        block(umber, (x, 0.157, 1.185), (0.231, 0.128, 0.541))
        profile = [
            (0.204, 0.938),
            (0.241, 0.985),
            (0.254, 1.06),
            (0.231, 1.102),
            (0.231, 1.15),
            (0.252, 1.217),
            (0.300, 1.274),
            (0.377, 1.306),
            (0.394, 1.344),
            (0.394, 1.404),
        ]
        for (z, y), (v, t) in zip(profile, profile[1:]):
            panel(walnut, (x - 0.086, z, y), (0.172, 0, 0), (0, v - z, t - y))
            for sign in (-1, 1):
                a = x + sign * 0.086
                face = [(a, 0.181, y), (a, z, y), (a, v, t), (a, 0.181, t)]
                quad(walnut, face if sign < 0 else face[::-1])
        block(walnut, (x, 0.263, 1.43), (0.265, 0.327, 0.063))
        rod(brass, (x, 0.231, 1.027), (x, 0.258, 1.027), 0.031, 8, mode="Solid")

    for mat, y, t, w, z in [
        (umber, 1.459, 1.501, 3.32, 0.419),
        (walnut, 1.5, 1.636, 3.23, 0.378),
        (oak, 1.635, 1.656, 3.32, 0.432),
        (umber, 1.655, 1.68, 3.36, 0.447),
        (walnut, 1.679, 1.73, 3.46, 0.487),
    ]:
        rear = {walnut: -0.657, umber: -0.654, oak: -0.651}[mat]
        block(mat, (0, (z + rear) / 2, (y + t) / 2), (w, z - rear, t - y))
    # Peaked inlay with brass pins, continued in the print's corner joints.
    for x in (-1.304, 0, 1.304):
        for k in (-1, 0, 1):
            cx = x + k * 0.115
            tube(
                brass,
                [(cx + u, 0.379, 1.568 + v) for u, v in [(-0.06, 0), (0, 0.045), (0.06, 0), (0, -0.045)]],
                0.006,
                5,
                mode="Solid",
                closed=True,
            )
        rod(brass, (x, 0.373, 1.568), (x, 0.389, 1.568), 0.021, 8, mode="Solid")

    # Recess the print behind the gilt slip, leaving the shelf ends clear.
    block(umber, (0, -0.04, 2.409), (1.877, 0.217, 1.157))
    block(oak, (0, 0.072, 2.409), (1.755, 0.027, 1.041))
    block(chalk, (0, 0.088, 2.409), (1.709, 0.011, 0.994))
    panel(chalk, (-0.75, 0.095, 1.984), (1.5, 0, 0), (0, 0, 0.85), SIERRA)
    for s in (-1, 1):
        block(walnut, (s * 0.898, 0.093, 2.409), (0.093, 0.084, 1.177))
        block(walnut, (0, 0.096, 2.409 + s * 0.537), (1.704, 0.071, 0.087))
        block(brass, (s * 0.756, 0.097, 2.409), (0.012, 0.012, 0.861), mode="Solid")
        block(brass, (0, 0.096, 2.409 + s * 0.431), (1.508, 0.012, 0.012), mode="Solid")
        for t in (-1, 1):
            rod(
                brass,
                (s * 0.898, 0.128, 2.409 + t * 0.537),
                (s * 0.898, 0.145, 2.409 + t * 0.537),
                0.017,
                8,
                mode="Solid",
            )

    # A thrown bottle and low bowl opposite two bronze candlesticks.
    turn(
        jade,
        -1.306,
        0.207,
        [
            (0.091, 1.728),
            (0.103, 1.76),
            (0.134, 1.91),
            (0.13, 1.965),
            (0.107, 2.003),
            (0.054, 2.033),
            (0.05, 2.152),
            (0.064, 2.169),
            (0.064, 2.184),
            (0.045, 2.184),
            (0.043, 2.066),
            (0, 2.04),
        ],
    )
    turn(
        jade,
        -1.038,
        0.313,
        [
            (0.053, 1.728),
            (0.06, 1.751),
            (0.114, 1.79),
            (0.126, 1.844),
            (0.116, 1.844),
            (0.099, 1.797),
            (0.05, 1.77),
            (0, 1.77),
        ],
    )
    for x, z, y in [(1.143, 0.258, 1.923), (1.393, 0.194, 2.064)]:
        turn(
            brass,
            x,
            z,
            [
                (0.094, 1.728),
                (0.094, 1.751),
                (0.041, 1.778),
                (0.018, 1.813),
                (0.016, y - 0.068),
                (0.04, y - 0.039),
                (0.073, y - 0.024),
                (0.073, y - 0.013),
                (0.034, y),
                (0, y),
            ],
            16,
            mode="Solid",
        )
        rod(chalk, (x, z, y - 0.004), (x, z, y + 0.13), 0.028, 14)
        rod(soot, (x, z, y + 0.129), (x, z, y + 0.143), 0.003, 5)


def log(a, b, radius, rng):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    rod(bark, a, b, radius, 11)
    for p, s in [(a, -1), (b, 1)]:
        rod(brick, p - s * axis * 0.003, p + s * axis * 0.003, 0.81 * radius, 10)
        rod(soot, p, p + s * axis * 0.005, 0.54 * radius, 9)
    # Jagged glowing checks run along the grain, just through the bark.
    up = axis.cross(Vector((0, 1, 0))).normalized()
    front = up.cross(axis)
    for angle in (-0.46, 0.25, 1.02, 1.83):
        start = rng.uniform(0.06, 0.42)
        path = []
        for j in range(6):
            t = angle + rng.uniform(-0.14, 0.14)
            path.append(a.lerp(b, start + j * 0.097) + (front * cos(t) + up * sin(t)) * radius * 0.985)
        tube(coal, path, rng.uniform(0.004, 0.008), 5, mode="Solid")


def flame(x, z, y, r, h, lean):
    # Offset successive elliptical sections in two directions, fading
    # from the pale heart of the flame towards a copper-coloured tip.
    bm, hot = mesh("Fire", core)
    _, middle = mesh("Fire", gold)
    _, tip = mesh("Fire", coal)
    uv = bm.loops.layers.uv.get("Heat") or bm.loops.layers.uv.new("Heat")
    sides = 12
    lower = None
    for height, radius, dx, dz, mat in [
        (0, 0, 0, 0, hot),
        (0.17, 1, -0.18, 0, hot),
        (0.29, 0.96, -0.06, 0.14, hot),
        (0.41, 0.78, 0.22, 0.25, middle),
        (0.55, 0.58, 0.61, 0.12, middle),
        (0.68, 0.39, 0.91, -0.15, middle),
        (0.84, 0.2, 0.86, -0.28, tip),
        (1, 0, 1.19, 0, tip),
    ]:
        p = Vector((x + lean * dx, z + dz * r, y + h * height))
        if radius:
            row = [
                bm.verts.new(point(p + Vector((cos(i * tau / sides), -0.67 * sin(i * tau / sides), 0)) * radius * r))
                for i in range(sides)
            ]
        else:
            row = [bm.verts.new(point(p))] * sides
        if lower:
            for i in range(sides):
                face = bm.faces.new(list(dict.fromkeys([lower[i - 1], lower[i], row[i], row[i - 1]])))
                face.smooth = True
                face.material_index = mat
                for loop in face.loops:
                    loop[uv].uv = (loop.vert.co.z - y) / h, 0.5 + x
        lower = row


def fire(rng):
    for s in (-1, 1):
        x = s * 0.529
        block(black, (x, -0.138, 0.416), (0.054, 0.529, 0.055), mode="Solid")
        for z in (-0.37, 0.114):
            tube(
                black,
                [
                    (x - 0.106, z, 0.31),
                    (x - 0.071, z, 0.395),
                    (x, z, 0.427),
                    (x + 0.071, z, 0.395),
                    (x + 0.106, z, 0.31),
                ],
                0.023,
                8,
                mode="Solid",
            )
        turn(
            black,
            x,
            0.115,
            [
                (0.042, 0.399),
                (0.055, 0.451),
                (0.027, 0.485),
                (0.023, 0.671),
                (0.049, 0.698),
                (0.049, 0.715),
                (0.019, 0.769),
            ],
            12,
            mode="Solid",
        )
        globe(brass, (x, 0.115, 0.762), (0.052, 0.052, 0.06), 12, 7, mode="Solid")
        block(black, (0, -0.15 + s * 0.12, 0.444), (1.234, 0.037, 0.038), mode="Solid")
    for i in range(-4, 5):
        block(black, (i * 0.108, -0.139, 0.428), (0.032, 0.408, 0.024), mode="Solid")
    for i in range(44):
        x, z = rng.uniform(-0.492, 0.492), rng.uniform(-0.291, 0.163)
        r = rng.uniform(0.021, 0.061)
        mat = rng.choice([coal, coal, gold, soot, bark])
        globe(mat, (x, z, 0.313), (r, 0.72 * r, r * 0.5), 6, 3, mode="Solid" if mat in (coal, gold) else "Soft")
    log((-0.629, -0.267, 0.54), (0.567, -0.275, 0.54), 0.081, rng)
    log((-0.589, -0.049, 0.554), (0.623, -0.012, 0.554), 0.096, rng)
    log((-0.499, 0.041, 0.734), (0.366, -0.321, 0.689), 0.076, rng)
    log((-0.206, -0.257, 0.927), (0.457, 0.026, 0.704), 0.066, rng)
    for i in range(9):
        flame(
            (i - 4) * 0.111,
            rng.uniform(-0.219, -0.133),
            0.545,
            rng.uniform(0.056, 0.105),
            rng.uniform(0.303, 0.535),
            rng.uniform(-0.112, 0.112),
        )
    for x in (-0.281, 0.094, 0.316):
        flame(x, 0.043, 0.557, 0.059, rng.uniform(0.166, 0.303), rng.uniform(-0.094, 0.071))
    flame(-0.093, -0.034, 0.618, 0.083, 0.455, 0.111)
    flame(0.199, -0.016, 0.591, 0.073, 0.372, -0.065)
    area((0, 0.145, 0.69), (0, 1.57, 0.145), 76, 1.08, (1, 0.29, 0.064), 0.37)
    area((0, -0.113, 0.793), (0, -0.45, 0.955), 26, 0.71, (1, 0.32, 0.086), 0.259)


def hearth(w, d, h):
    rng = Random(730)
    masonry(w, -d / 2, h, rng)
    arch()
    mantel()
    fire(rng)
