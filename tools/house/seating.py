"""Walnut settles and easy chairs. All pieces face local +z."""

from math import cos, pi, sin

from geometry import at, block, brass, cedar, finish, mesh, oak, point, rod, tube, umber, walnut

peacock = finish("Kingfisher velvet", "147479")
bottle = finish("Bottle green mohair", "216053")
saddle = finish("Russet hide", "b65d36", rough=0.46)
lichen = finish("Lichen chenille", "82988a")
jade = finish("Jade welt", "52978a")
honey = finish("Honey welt", "e29e57")
linen = finish("Oatmeal yarn", "f8dfaf")
madder = finish("Persian red yarn", "a33729")
ochre = finish("Marigold yarn", "e89d32")
ink = finish("Petrol yarn", "193f45")

# Cover, piping and width of the arm board (leg inset on the footstool).
SEATING = {
    "Sofa": (peacock, jade, 0.236),
    "North chair": (saddle, honey, 0.157),
    "South chair": (saddle, honey, 0.157),
    "Reading chair": (bottle, jade, 0.178),
    "Ottoman": (bottle, jade, 0.178),
    "Bedroom chair": (lichen, linen, 0.148),
}


def outline(w, d, radius):
    """Rounded corners with intermediate samples for the long, bowed edges."""
    for i, (sx, sz) in enumerate(((1, -1), (-1, -1), (-1, 1), (1, 1))):
        x, z = sx * (w / 2 - radius), sz * (d / 2 - radius)
        for j in range(4):
            a = (i + j / 3) * pi / 2
            u, v = x + radius * cos(a), z - radius * sin(a)
            yield u, v
        for t in (1 / 3, -1 / 3):
            yield (x * t, v) if i % 2 == 0 else (u, z * t)


def pad(fabric, cord, w, d, thickness, kind):
    """Loft a box cushion from the underside to the crown, with sewn welts.
    Local depth becomes the vertical dimension on the reclining backs.
    """
    back, arm = kind == "back", kind == "arm"
    edge = list(outline(w, d, min(0.10, w * 0.38)))
    bm, index = mesh("Soft", fabric)

    def shape(x, z, t):
        if back:
            # Sweep the shoulders forward and let the top corners fall away.
            u = 2 * x / w
            # Compress the rear face against the inside of the cap rail.
            depth = max(0.98 * t + 0.199 * z + 0.037 * u * u, -0.071)
            return x, depth, -0.98 * z + 0.199 * t - 0.026 * u * u
        if arm:
            rise = (0.5 - z / d) ** 3
            return x, z, t + (0.14 if w < 0.2 else 0.18) * rise * (0.5 + t / thickness)
        return x, z, t

    # Ease the edge in by a fixed distance, independently of the cushion's
    # aspect ratio. The two interior rings carry a little extra stuffing.
    profile = [
        (0.55, -0.50),
        (0.11, -0.48),
        (0.035, -0.42),
        (0.009, -0.32),
        (0, -0.15),
        (0, 0.15),
        (0.009, 0.32),
        (0.035, 0.42),
        (0.105, 0.475),
        (0.48, 0.497),
    ]

    def vertex(p):
        return bm.verts.new(point(p))

    lower = [vertex(shape(0, 0, -thickness / 2))] * len(edge)
    for inset, height in profile + [(1, 0.5)]:
        if inset == 1:
            upper = [vertex(shape(0, 0, thickness / 2))] * len(edge)
        else:
            ix, iz = (inset, inset) if inset > 0.3 else (inset * thickness / w, inset * thickness / d)
            path = [shape(x * (1 - ix), z * (1 - iz), height * thickness) for x, z in edge]
            upper = [vertex(p) for p in path]
            if height == 0.32 or (height == -0.32 and kind == "seat"):
                tube(cord, path, 0.0045, 5, closed=True)
        for i in range(len(edge)):
            corners = dict.fromkeys((lower[i - 1], lower[i], upper[i], upper[i - 1]))
            face = bm.faces.new(list(corners))
            face.material_index, face.smooth = index, True
        lower = upper


def scatter(w, h, colors, lean):
    """A knife-edge cushion with a stepped, woven lozenge and striped ends."""
    field, motif, border, eye = colors
    # Reuse vertices within a colour only. The light bake writes a single
    # colour per point, so sharing across the pattern would blur the weave.
    bm, _ = mesh("Soft", field)
    verts = {}

    def cover(i, j, side):
        u, v = i / 8 - 1, j / 8 - 1
        x = 0.5 * w * u * (0.95 + 0.05 * v**4)
        y = 0.5 * h * v * (0.91 + 0.09 * u**4) + 0.009 * sin(5 * u + lean)
        loft = 0.108 * ((1 - u * u) * (1 - v * v)) ** 0.46
        tuck = 0.16 * (u**6 * sin(15 * v + lean) + v**6 * cos(13 * u))
        z = side * loft * (1 + tuck) + 0.009 * v * v * sin(7 * u)
        return x + lean * y, 0.94 * z - 0.34 * y, 0.94 * y + 0.34 * z - lean * x

    def stitch(i, j, side, index):
        key = i, j, side, index
        if key not in verts:
            verts[key] = bm.verts.new(point(cover(i, j, side)))
        return verts[key]

    def patch(corners, side, mat):
        _, index = mesh("Soft", mat)
        face = bm.faces.new([stitch(x, y, side, index) for x, y in corners[::side]])
        face.material_index, face.smooth = index, True

    for side in (-1, 1):
        for j in range(16):
            for i in range(16):
                a, b = min(i, 15 - i), min(j, 15 - j)
                corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                mat = field
                if a in (1, 2):
                    mat = border if a == 1 else motif
                elif side > 0:
                    if h < 0.35:
                        mat = (field, field, border, field, motif, eye, border, motif)[b]
                    elif a + b >= 9:
                        # Split across the diagonal of the weave at the
                        # diamond's edges, preserving the cloth curvature.
                        bands = (field, border, motif, motif, border, eye, eye)
                        k = a + b - 9
                        start = (0 if i < 8 else 1) if j < 8 else (3 if i < 8 else 2)
                        corners = corners[start:] + corners[:start]
                        patch(corners[:2] + corners[3:], side, bands[k])
                        patch(corners[1:], side, bands[k + 1])
                        continue
                    elif a == 4 and b in (2, 3):
                        mat = eye
                patch(corners, side, mat)
    perimeter = [(i, 0) for i in range(16)] + [(16, j) for j in range(16)]
    perimeter += [(16 - i, 16) for i in range(16)] + [(0, 16 - j) for j in range(16)]
    tube(border, [cover(i, j, 0) for i, j in perimeter], 0.005, 4, closed=True)


def frame(w, d, h, arm, sofa, stool):
    # The posts run through the apron. A dark shoe and exposed tenon mark
    # each leg, and paired vertical splats carry the wide arm boards.
    span = w / 2 - arm / 2
    end = d / 2 - 0.091
    block(umber, (0, 0, 0.206), (2 * span, 2 * end, 0.116))
    block(walnut, (0, 0, 0.261), (2 * span + 0.042, 2 * end + 0.046, 0.037))
    for side in (-1, 1):
        x = side * span
        block(walnut, (0, side * end, 0.201), (2 * span - 0.068, 0.066, 0.095))
        block(walnut, (x, 0, 0.201), (0.066, 2 * end - 0.068, 0.095))
        for sign in (-1, 1):
            z = sign * end
            top = 0.269 if stool else 0.59 if z > 0 else h - 0.102
            block(walnut, (x, z, top / 2), (0.097, 0.099, top))
            block(umber, (x, z, 0.027), (0.105, 0.107, 0.028))
            block(cedar, (x + side * 0.05, z, 0.202), (0.012, 0.048, 0.043))
            rod(brass, (x, z + sign * 0.048, 0.201), (x, z + sign * 0.055, 0.201), 0.012, 8, mode="Solid")
        if stool:
            continue
        for t in (-0.66, -0.44, 0, 0.44, 0.66):
            block(walnut, (x, t * end, 0.42), (0.041, 0.083 if not t else 0.051, 0.306))
        block(umber, (x, 0, 0.562), (arm - 0.039, d - 0.104, 0.032))
        block(walnut, (x, 0.037, 0.591), (arm, d - 0.088, 0.042))
        block(cedar, (x, end + 0.051, 0.529), (0.056, 0.016, 0.04))
        rod(brass, (x, end + 0.054, 0.529), (x, end + 0.067, 0.529), 0.011, 8, mode="Solid")
        block(umber, (x, -end, h - 0.106), (0.111, 0.113, 0.03))
        block(walnut, (x, -end, h - 0.083), (0.126, 0.128, 0.026))

    if stool:
        return
    if sofa:
        for z in (-end, end):
            block(walnut, (0, z, 0.084), (0.085, 0.087, 0.168))
            block(umber, (0, z, 0.027), (0.093, 0.095, 0.028))
    for bay in [-1, 0, 1] if sofa else [0]:
        width = 2 * span / (3 if sofa else 1)
        for t in (-0.38, -0.24, 0, 0.24, 0.38):
            x = width * (bay + t)
            block(walnut, (x, -end, (h + 0.09) / 2), (0.122 if not t else 0.063, 0.041, h - 0.35))
    block(walnut, (0, -end, h - 0.16), (2 * span - 0.076, 0.084, 0.109))
    block(oak, (0, -end - 0.043, h - 0.185), (2 * span - 0.092, 0.007, 0.009))
    block(umber, (0, -end, h - 0.098), (2 * span - 0.082, 0.097, 0.026))


def seating(name, w, d, h):
    sofa, stool = name == "Sofa", name == "Ottoman"
    fabric, cord, arm = SEATING[name]
    frame(w, d, h, arm, sofa, stool)
    if stool:
        with at(h=(h + 0.26) / 2):
            pad(fabric, cord, w - 0.01, d - 0.01, h - 0.26, "seat")
        return

    for side in (-1, 1):
        with at(side * (w - arm) / 2, 0.073, 0.671):
            pad(fabric, cord, arm - 0.009, d - 0.177, 0.142, "arm")

    span = w - 2 * arm
    step = span / (3 if sofa else 1)
    for i in [-1, 0, 1] if sofa else [0]:
        with at(i * step, 0.057, 0.365):
            pad(fabric, cord, step - 0.009, d - 0.145, 0.207, "seat")
        # Allow for the top welt above the edge of the tilted back.
        with at(i * step, 0.212 - d / 2, (h + 0.404 - 0.019) / 2):
            pad(fabric, cord, step - 0.006, (h - 0.404 - 0.019) / 0.98, 0.251, "back")

    if sofa:
        with at(-span / 2 + 0.28, 0.465 - d / 2, 0.667, -19):
            scatter(0.49, 0.46, (ochre, madder, linen, ink), -0.15)
        with at(span / 2 - 0.27, 0.465 - d / 2, 0.671, 17):
            scatter(0.475, 0.47, (madder, ochre, linen, ink), 0.12)
        with at(span / 2 - 0.647, 0.547 - d / 2, 0.583, 7):
            scatter(0.524, 0.284, (linen, peacock, ochre, madder), -0.055)
    elif name == "Reading chair":
        with at(0.035, 0.452 - d / 2, 0.596, 8):
            scatter(0.519, 0.31, (ochre, ink, linen, madder), 0.06)
    elif name == "Bedroom chair":
        with at(-0.067, 0.462 - d / 2, 0.649, -14):
            scatter(0.449, 0.419, (madder, bottle, linen, ochre), -0.12)
