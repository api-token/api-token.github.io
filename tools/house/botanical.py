"""Lodge plants and cut flowers. All dimensions in the caller's local frame."""

from math import cos, pi, sin, tau
from random import Random

from mathutils import Vector

from geometry import chalk, finish, globe, mesh, point, rod, tube, turn, umber, walnut

celadon = finish("Ash celadon", "99b5a0", rough=0.32)
ochre = finish("Honey slip", "d0954e", rough=0.33)
oxide = finish("Iron red stoneware", "a55539", rough=0.42)
malachite = finish("Copper green glaze", "24605a", rough=0.31)
oat = finish("Oatmeal glaze", "e5c99e", rough=0.39)
loam = finish("Potting soil", "382621")
greens = [
    finish("Laurel", "204d36"),
    finish("Camellia", "326842"),
    finish("Fern", "50844c"),
    finish("New growth", "83a052"),
]
stem = finish("Leaf stalk", "698342")
rose = finish("Wild rose", "de6556")
apricot = finish("Apricot blossom", "ffac6e")
pollen = finish("Pollen", "ecae31")

up = Vector((0, 0, 1))


def _radial(a):
    return Vector((cos(a), sin(a), 0))


def _blade(base, angle, reach, rise, bow, width, color, roll, *, large=False):
    """A folded blade with a parabolic midrib and a slight twist towards the tip."""
    bm, index = mesh("Soft", color)
    forward = _radial(angle)
    side = _radial(angle + pi / 2)
    steps = 10 if large else 8
    columns = (-1, -0.5, -0.04, 0.04, 0.5, 1) if large else (-1, 0, 1)
    if large:
        _, vein = mesh("Soft", stem)
    prev = None
    for i in range(steps + 1):
        # Sample more closely around the rounded heel and tip.
        t = 0.5 - 0.5 * cos(pi * i / steps)
        center = base + forward * (reach * t) + up * (rise * t + 4 * bow * t * (1 - t))
        normal = (up * reach - forward * (rise + 4 * bow * (1 - 2 * t))).normalized()
        if i in (0, steps):
            row = [bm.verts.new(point(center))] * len(columns)
        else:
            radius = width * sin(pi * i / steps) ** 1.2
            row = []
            for s in columns:
                fold = 0.23 * abs(s) - 0.17 * s * s + roll * s * (t + 0.2)
                row.append(bm.verts.new(point(center + radius * (side * s + normal * fold))))
        if prev:
            for j in range(1, len(row)):
                verts = dict.fromkeys((prev[j - 1], prev[j], row[j], row[j - 1]))
                face = bm.faces.new(list(verts))
                face.material_index = vein if large and j == 3 else index
                face.smooth = True
        prev = row


def _pot(r, h, glaze, belly, neck):
    """Thrown jardinière with a dark foot, a band of slip and a rolled rim."""
    turn(umber, 0, 0, [(0, 0), (0.62 * r, 0), (0.65 * r, 0.065 * h)], 24)
    turn(
        glaze,
        0,
        0,
        [
            (0.65 * r, 0.065 * h),
            (0.71 * r, 0.09 * h),
            (0.86 * r, 0.24 * h),
            (0.967 * r, (0.12 + belly / 2) * h),
            (r, belly * h),
            ((0.75 + 0.25 * neck) * r, (0.405 + belly / 2) * h),
            (neck * r, 0.81 * h),
        ],
        24,
    )
    turn(ochre, 0, 0, [(neck * r, 0.81 * h), ((neck + 0.01) * r, 0.835 * h), (neck * r, 0.855 * h)], 24)
    lip = neck * r
    turn(
        glaze,
        0,
        0,
        [
            (lip, 0.855 * h),
            (0.98 * lip, 0.91 * h),
            (1.04 * lip, 0.96 * h),
            (1.02 * lip, h),
            (0.93 * lip, h),
            (0.9 * lip, 0.96 * h),
            (0.9 * lip, 0.87 * h),
        ],
        24,
    )
    turn(loam, 0, 0, [(0.9 * lip, 0.87 * h), (0.63 * lip, 0.89 * h), (0, 0.89 * h)], 24)


def palm(name, w, d, h):
    """The four floor pots have individual habits, from clumping to woody."""
    rng = Random(name)
    r = min(0.77 * w, 0.51)
    size, glaze, belly, neck = {
        "South palm": (0.27, malachite, 0.62, 0.91),
        "East palm": (0.26, oat, 0.46, 0.78),
        "Dining palm": (0.24, oxide, 0.72, 0.97),
        "Gallery palm": (0.29, celadon, 0.53, 0.85),
    }[name]
    pot = h * size
    _pot(0.394 * min(w, d), pot, glaze, belly, neck)
    soil = 0.87 * pot
    length = h - soil
    if name == "Gallery palm":
        # Umbrella tree. Stagger the whorls along two curving canes.
        for k, count in enumerate((7, 4)):
            path = [
                up * (soil + length * (0.7 - 0.24 * k) * i / (count - 1))
                + _radial(k * pi + 0.38 * i) * r * (0.08 + 0.015 * i)
                for i in range(count)
            ]
            tube(walnut, path, 0.012 * h, 8)
            # The leader forks into a second, slightly lower crown.
            for i in range(1, count + 1):
                start = path[min(i, count - 1)]
                a = 2.4 * i + 1.6 * k
                crown = start + _radial(a) * r * 0.34 + up * length * (0.237 if i == count - 1 else 0.115)
                tube(stem, [start, start.lerp(crown, 0.5) + up * 0.04, crown], 0.011, 5)
                for j in range(7):
                    angle = a + j * tau / 7
                    tip = crown + _radial(angle) * 0.047 * r
                    tube(stem, [crown, tip], 0.004, 4)
                    _blade(
                        tip,
                        angle,
                        rng.uniform(0.32, 0.43) * r,
                        -0.035 * length,
                        length * rng.uniform(0.043, 0.076),
                        0.13 * r,
                        greens[rng.randrange(1, 4)],
                        rng.uniform(-0.5, 0.5),
                    )
        return
    if name == "Dining palm":
        # Rubber fig, with an offset lower leader on the room side.
        for k, count in enumerate((14, 9)):
            path = [
                up * (soil + length * i * (0.045 if k else 0.058))
                + Vector((r * (0.04 + 0.18 * k + 0.065 * sin(0.57 * i)), r * (0.08 - 0.2 * k + 0.05 * cos(i)), 0))
                for i in range(count)
            ]
            tube(walnut, path, 0.019 if k else 0.026, 7)
            for i, start in enumerate(path[2:], 2):
                a = 2.4 * i + 1.1 * k
                heel = start + _radial(a) * 0.127 * r + up * 0.048
                rod(oxide, start, heel, 0.009, 5, 0.006)
                fresh = i == count - 1
                _blade(
                    heel,
                    a,
                    (0.34 if fresh else rng.uniform(0.45, 0.59)) * r,
                    0.246 * length - 0.048 if fresh else rng.uniform(0.03, 0.19),
                    (0.036 if fresh else 0.073) * length,
                    0.188 * r,
                    greens[3 if fresh else rng.randrange(3)],
                    rng.uniform(-0.55, 0.55) * (0.24 if fresh else 1),
                    large=True,
                )
        return

    # Bird of paradise in two ranks, and a lower, spreading peace lily.
    fan = name == "South palm"
    count = 16 if fan else 21
    for i in range(count):
        t = i / (count - 1)
        a = 2.4 * i + rng.uniform(-0.22, 0.22)
        if fan:
            a = (i % 2) * pi + 0.23 + 0.8 * sin(a)
        direction = _radial(a)
        # Keep the low rear tier of the lily clear of the music cabinet.
        spread = 0.71 if not fan and direction.y < -0.45 and t < 0.58 else 1
        base = up * soil + direction * r * rng.uniform(0.05, 0.2)
        heel = direction * r * (0.38 - 0.26 * t) * spread + up * (soil + length * (0.19 + 0.32 * t))
        tube(stem, [base, base.lerp(heel, 0.55) - direction * 0.04, heel], 0.014 if fan else 0.01, 6)
        reach = r * (0.58 - 0.28 * t) * rng.uniform(0.84, 1) * spread
        rise = length * (0.49 * t - (0.13 if fan else 0.19) * (1 - t))
        bow = length * (0.075 + (0.075 if fan else 0.11) * (1 - t))
        _blade(
            heel,
            a,
            reach,
            rise,
            bow,
            r * (0.255 if fan else 0.20) * rng.uniform(0.8, 1.1),
            greens[rng.randrange(3) if t < 0.8 else rng.randrange(1, 4)],
            rng.uniform(-0.65, 0.65),
            large=True,
        )
    if not fan:
        for a, t in ((0.66, 0.64), (2.5, 0.73), (4.42, 0.52)):
            start = up * soil
            tip = start + up * length * t + _radial(a) * 0.44 * r
            tube(stem, [start, start.lerp(tip, 0.57) - _radial(a) * 0.06, tip], 0.008, 5)
            _blade(tip, a, 0.084, 0.22, 0.036, 0.056, chalk, 0.44)
            rod(pollen, tip, tip + up * 0.105 - _radial(a) * 0.014, 0.013, 6, 0.008)


def greenery(height, seed=1):
    """A rosette for a shelf or table."""
    rng = Random(seed)
    h = height
    glaze = rng.choice((malachite, oxide, oat))
    turn(
        glaze,
        0,
        0,
        [
            (r * h, y * h)
            for r, y in (
                (0, 0),
                (0.135, 0),
                (0.14, 0.028),
                (0.2, 0.073),
                (0.232, 0.205),
                (0.215, 0.3),
                (0.22, 0.34),
                (0.193, 0.34),
                (0.191, 0.3),
            )
        ],
        16,
    )
    turn(loam, 0, 0, [(0.191 * h, 0.3 * h), (0, 0.31 * h)], 16)
    a = rng.random() * tau
    for i in range(18):
        t = i / 17
        a += rng.uniform(2.2, 2.6)
        base = up * h * 0.295 + _radial(a) * 0.044 * h
        heel = up * h * (0.4 + 0.21 * t) + _radial(a) * (0.19 - 0.14 * t) * h
        tube(stem, [base, base.lerp(heel, 0.5) + up * 0.04 * h, heel], 0.008 * h, 4)
        _blade(
            heel,
            a,
            (0.32 - 0.19 * t) * h,
            (0.49 * t - 0.1) * h,
            (0.116 - 0.045 * t) * h,
            rng.uniform(0.082, 0.116) * h,
            greens[rng.randrange(3) if i < 14 else 3],
            rng.uniform(-0.6, 0.6) * (1 - 0.9 * t),
        )


def _bottle(h, glaze, lean):
    """A full shoulder sweeping into an off-centre neck."""
    bm, index = mesh("Soft", glaze)
    _, stripe = mesh("Soft", ochre)
    profile = [
        (0.092, 0, 0),
        (0.097, 0.03, 0),
        (0.14, 0.095, -0.2),
        (0.15, 0.16, -0.26),
        (0.143, 0.215, -0.21),
        (0.118, 0.27, 0),
        (0.071, 0.314, 0.53),
        (0.052, 0.35, 0.92),
        (0.049, 0.39, 1),
        (0.05, 0.402, 1),
        (0.061, 0.43, 1),
        (0.043, 0.432, 1),
        (0.042, 0.381, 1),
    ]
    previous = [bm.verts.new(point((0, 0, 0)))] * 16
    for r, y, shift in profile:
        center = up * y * h + lean * shift
        row = [bm.verts.new(point(center + _radial(-i * tau / 16) * r * h)) for i in range(16)]
        for i in range(16):
            vertices = dict.fromkeys((previous[i - 1], previous[i], row[i], row[i - 1]))
            face = bm.faces.new(list(vertices))
            face.material_index = stripe if y == 0.402 else index
            face.smooth = True
        previous = row


def bouquet(height, seed=1):
    """Branching sprays of wild roses in a narrow-necked bottle."""
    rng = Random(seed)
    h = height
    glaze = rng.choice((celadon, malachite, oat))
    a = rng.random() * tau
    lean = _radial(a) * 0.04 * h
    _bottle(h, glaze, lean)
    for i, (spread, top) in enumerate(((0.21, 0.903), (0.34, 0.72), (0.285, 0.81))):
        a += 2.29
        foot = lean + up * 0.38 * h
        tip = lean + h * (up * top + _radial(a) * spread)
        fork = foot.lerp(tip, 0.48) - _radial(a) * 0.071 * h
        tube(stem, [foot, fork, tip], 0.005 * h, 5)
        for j in (-1, 1):
            angle = a + 1.14 * j
            _blade(fork, angle, 0.211 * h, 0.046 * h, 0.049 * h, 0.048 * h, greens[1 + i % 2], rng.uniform(-0.6, 0.6))
            _blade(
                foot.lerp(fork, 0.69),
                angle - 0.44,
                0.174 * h,
                0.12 * h,
                0.034 * h,
                0.042 * h,
                greens[1],
                rng.uniform(-0.44, 0.44),
            )
        for j in range(3 if i == 0 else 2):
            center = tip
            if j:
                angle = a + (-1 if j == 1 else 1) * 1.34
                center = fork + h * (_radial(angle) * 0.19 + up * rng.uniform(0.1, 0.19))
                tube(stem, [fork, center], 0.004 * h, 4)
            radius = h * rng.uniform(0.064, 0.09)
            color = (chalk, apricot, rose)[(i + j) % 3]
            normal = (up + _radial(a + 2 * j) * rng.uniform(0.5, 1.8)).normalized()
            side = normal.orthogonal().normalized()
            across = normal.cross(side)
            bm, index = mesh("Soft", color)
            for k in range(5):
                theta = a + tau * k / 5
                axis = side * cos(theta) + across * sin(theta)
                wing = normal.cross(axis)
                petal = [
                    center + radius * (axis * x + wing * y + normal * z)
                    for x, y, z in (
                        (0, 0, 0),
                        (0.56, 0.42, 0.22),
                        (0.92, 0.32, 0.4),
                        (1, 0, 0.44),
                        (0.92, -0.32, 0.4),
                        (0.56, -0.42, 0.22),
                    )
                ]
                ring = [bm.verts.new(point(v)) for v in petal]
                mid = bm.verts.new(point(center + radius * (axis * 0.6 + normal * 0.12)))
                for l in range(6):
                    face = bm.faces.new((mid, ring[l - 1], ring[l]))
                    face.smooth, face.material_index = True, index
            globe(pollen, center + normal * 0.13 * radius, (0.23 * radius,) * 3, 6, 3)
