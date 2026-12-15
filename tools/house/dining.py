"""Walnut trestle table and a set of eight slat-back chairs."""

from math import cos, sin, tau

from botanical import bouquet, celadon, malachite
from geometry import (
    at,
    beam,
    block,
    brass,
    cedar,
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

teal = finish("Peacock linen", "246065")
honey = finish("Marigold linen", "d9933e")
flax = finish("Basket weave", "d9b789")
ecru = finish("Unbleached linen", "f6e3bb")
madder = finish("Madder thread", "ac472c")
china = finish("Ivory bone china", "fff2d8", rough=0.26)
tea = finish("Darjeeling", "703316", rough=0.19)
flame = finish("Candle flame", "ffbd56", emit=4)


def _post(mat, foot, head, bottom, top):
    """Raked, square-section joinery with level ends."""

    def corners(center, size):
        x, z, y = center
        return [(x + i * size / 2, z + j * size / 2, y) for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]

    a, b = corners(foot, bottom), corners(head, top)
    quad(mat, a[::-1])
    quad(mat, b)
    for i in range(4):
        quad(mat, [a[i - 1], a[i], b[i], b[i - 1]])


def _cushion(w, cloth, welt):
    """Loft a plump seat through rounded rectangles, keeping the seam snug."""
    bm, index = mesh("Soft", cloth)
    previous = [bm.verts.new(point((0, 0.041, 0.414)))] * 16
    for scale, y in (
        (0.87, 0.414),
        (0.97, 0.421),
        (1, 0.438),
        (1, 0.454),
        (0.988, 0.472),
        (0.94, 0.484),
        (0.75, 0.49),
        (0.43, 0.493),
        (0, 0.494),
    ):
        if scale:
            outline = []
            for i, (sx, sz) in enumerate(((1, -1), (-1, -1), (-1, 1), (1, 1))):
                for j in range(4):
                    a = (i + j / 3) * tau / 4
                    outline.append(
                        (
                            scale * (sx * (w / 2 - 0.05) + 0.042 * cos(a)),
                            0.041 + scale * (sz * 0.1835 - 0.042 * sin(a)),
                            y,
                        )
                    )
            row = [bm.verts.new(point(v)) for v in outline]
            if y == 0.454:
                tube(welt, outline, 0.0035, 5, closed=True)
        else:
            row = [bm.verts.new(point((0, 0.041, y)))] * 16
        for i in range(16):
            verts = dict.fromkeys((previous[i - 1], previous[i], row[i], row[i - 1]))
            face = bm.faces.new(list(verts))
            face.material_index, face.smooth = index, True
        previous = row


def chair(w, d, h):
    cloth, welt = (honey, madder) if w > 0.54 else (teal, flax)
    x, back = w / 2 - 0.043, -d / 2 + 0.096
    for s in (-1, 1):
        for z in (back, 0.203):
            _post(walnut, (s * (x + 0.015), z * 1.17, 0), (s * x, z, 0.406), 0.027, 0.047)
        block(cedar, (s * x, 0, 0.159), (0.021, 0.441, 0.034))
        _post(walnut, (s * x, back, 0.406), (s * x, back - 0.066, h - 0.014), 0.047, 0.041)
        block(umber, (s * x, back - 0.066, h - 0.014), (0.052, 0.052, 0.018))
        for offset in (0.095, 0.137):
            _post(cedar, (s * offset, back, 0.404), (s * offset * 1.12, back - 0.055, h - 0.088), 0.023, 0.026)
    block(walnut, (0, 0, 0.159), (2 * x, 0.024, 0.036))
    block(walnut, (0, 0.005, 0.377), (2 * x + 0.035, 0.434, 0.06))
    block(oak, (0, 0.012, 0.409), (w - 0.03, 0.454, 0.014))

    # Wide central splat and gently cambered crest rail with an oak lozenge
    # on each face. The splat narrows below the shoulder blades.
    with at(0, back, 0.406, 90):
        beam(walnut, (0, 0, 0), (-0.04, 0, 0.334), 0.026, 0.092)
        beam(walnut, (-0.04, 0, 0.332), (-0.057, 0, 0.487), 0.028, 0.124)
    prev = None
    for i in range(-3, 4):
        y = h - 0.042 - 0.033 * (i / 3) ** 2
        section = [
            (x * i / 3, back - 0.059 + dz, y + dy)
            for dz, dy in ((0.019, -0.038), (-0.019, -0.038), (-0.019, 0.038), (0.019, 0.038))
        ]
        if prev:
            for j in range(4):
                quad(walnut, [prev[j - 1], prev[j], section[j], section[j - 1]])
        prev = section
    for s in (-1, 1):
        z = back - 0.059 + s * 0.0205
        panel(oak, (0, z, h - 0.071), (0.035 * s, 0, 0.029), (-0.035 * s, 0, 0.029))
        for j in (-1, 1):
            block(umber, (j * 0.099, z, h - 0.049), (0.015, 0.004, 0.015))

    _cushion(w, cloth, welt)


def oval_top(w, d, h):
    # Cut long planks on chords. The half-step at each end keeps every
    # grain-mapped face a quad, even at the two narrowest planks.
    a, b, n = w / 2, d / 2, 64
    outline = [(a * cos((i + 0.5) * tau / n), -b * sin((i + 0.5) * tau / n)) for i in range(n)]
    for i in range(n // 2 - 1):
        plank = [outline[j] for j in (i, i + 1, -i - 2, -i - 1)]
        quad(walnut, [(0.963 * x, 0.963 * z, h) for x, z in plank])
        quad(umber, [(0.978 * x, 0.978 * z, h - 0.062) for x, z in reversed(plank)])
    for i in range(n):
        x, z = outline[i - 1]
        u, v = outline[i]
        for mat, r, y, t, k in (
            (umber, 0.978, h - 0.062, 1, h - 0.045),
            (walnut, 1, h - 0.045, 1, h - 0.008),
            (cedar, 1, h - 0.008, 0.994, h),
            (umber, 0.994, h, 0.974, h),
            (oak, 0.974, h, 0.963, h),
        ):
            quad(mat, [(x * r, z * r, y), (u * r, v * r, y), (u * t, v * t, k), (x * t, z * t, k)])


def _trestles(h):
    block(walnut, (0, 0, 0.22), (0.083, 1.985, 0.117))
    for s in (-1, 1):
        with at(0, s * 0.812):
            block(walnut, (0, 0, 0.071), (0.975, 0.165, 0.074))
            block(cedar, (0, 0, 0.116), (0.74, 0.156, 0.029))
            block(walnut, (0, 0, h - 0.094), (1.13, 0.168, 0.07))
            block(walnut, (0, 0, (h + 0.004) / 2), (0.164, 0.18, h - 0.246))
            block(oak, (0, s * 0.13, 0.226), (0.041, 0.037, 0.202))
            for hand in (-1, 1):
                block(umber, (hand * 0.39, 0, 0.019), (0.158, 0.15, 0.038))
                beam(cedar, (hand * 0.335, 0, 0.115), (hand * 0.073, 0, 0.529), 0.069, 0.115)
                beam(walnut, (hand * 0.065, 0, 0.458), (hand * 0.445, 0, h - 0.117), 0.08, 0.132)


def _setting(tilt):
    # The diner sits at +z. A band of green slip edges the ivory well.
    turn(teal, 0, 0, [(0.3, 0), (0.3, 0.003)], 28, stretch=0.73)
    for mat, r, t in ((teal, 0.3, 0.29), (flax, 0.29, 0.277), (ecru, 0.277, 0)):
        turn(mat, 0, 0, [(r, 0.003), (t, 0.003)], 28, stretch=0.73)
    with at(h=0.003):
        turn(china, 0, 0, [(0, 0), (0.082, 0), (0.111, 0.009), (0.144, 0.018), (0.146, 0.023), (0.14, 0.025)], 28)
        turn(malachite, 0, 0, [(0.14, 0.025), (0.13, 0.024)], 28)
        turn(china, 0, 0, [(0.13, 0.024), (0.11, 0.013), (0.09, 0.009), (0, 0.009)], 28)
        with at(angle=tilt):
            block(teal, (0, 0, 0.018), (0.063, 0.16, 0.018), mode="Soft")
            for s in (-1, 1):
                rod(teal, (s * 0.031, -0.081, 0.018), (s * 0.031, 0.081, 0.018), 0.009, 8)
                block(flax, (0, s * 0.062, 0.0275), (0.067, 0.005, 0.002), mode="Soft")
            block(brass, (0, 0, 0.019), (0.064, 0.024, 0.02), mode="Solid")
            for s in (-1, 1):
                rod(brass, (s * 0.031, -0.013, 0.019), (s * 0.031, 0.013, 0.019), 0.01, 8, mode="Solid")

        # Tined fork, knife and a small loop-handled cup at the right.
        for s in (-1, 1):
            rod(brass, (s * 0.172, 0.113, 0.005), (s * 0.172, -0.018, 0.005), 0.006, 6, 0.0035, mode="Solid")
        block(brass, (0.168, -0.058, 0.005), (0.015, 0.093, 0.005), mode="Solid")
        block(brass, (-0.172, -0.029, 0.005), (0.025, 0.029, 0.006), mode="Solid")
        for j in range(4):
            block(brass, (-0.1825 + 0.007 * j, -0.065, 0.005), (0.003, 0.046, 0.004), mode="Solid")
        with at(0.151, -0.143, angle=17 + tilt):
            turn(
                celadon,
                0,
                0,
                [(0, 0), (0.024, 0), (0.026, 0.006), (0.038, 0.024), (0.042, 0.07), (0.039, 0.07), (0.037, 0.057)],
                16,
            )
            turn(tea, 0, 0, [(0.037, 0.057), (0, 0.057)], 16)
            tube(
                celadon,
                [(0.04, 0, 0.059), (0.059, 0, 0.061), (0.065, 0, 0.051), (0.061, 0, 0.036), (0.036, 0, 0.021)],
                0.005,
                6,
            )


def _runner():
    block(teal, (0, 0, 0.002), (0.336, 2.52, 0.004), mode="Soft")
    for s in (-1, 1):
        for x, width, mat in ((0.143, 0.009, honey), (0.129, 0.004, flax)):
            panel(mat, (s * x - width / 2, 1.26, 0.005), (width, 0, 0), (0, -2.52, 0))
        with at(0, s * 1.09, 0.005):
            for k, mat in enumerate((honey, madder, ecru)):
                r = 0.099 - 0.032 * k
                panel(mat, (-r, 0, 0.001 * k), (r, r, 0), (r, -r, 0))
            for i in range(-8, 9):
                block(flax, (i * 0.018, s * 0.188, -0.002), (0.01, 0.042, 0.002), mode="Soft")
        with at(0.033 * s, s * 0.59, 0.004):
            turn(
                brass,
                0,
                0,
                [
                    (0, 0),
                    (0.072, 0),
                    (0.07, 0.012),
                    (0.034, 0.021),
                    (0.019, 0.063),
                    (0.048, 0.082),
                    (0.053, 0.099),
                    (0, 0.099),
                ],
                16,
                mode="Solid",
            )
            rod(chalk, (0, 0, 0.099), (0, 0, 0.203), 0.04, 16)
            globe(flame, (0, 0, 0.222), (0.009, 0.009, 0.021), 8, 4, mode="Solid")
    with at(h=0.004):
        bouquet(0.42, seed=17)


def dining(name, w, d, h):
    if name == "Dining chair":
        chair(w, d, h)
    elif name == "Dining table":
        _trestles(h)
        oval_top(w, d, h)
        with at(h=h):
            _runner()
            for s in (-1, 1):
                with at(0, s * 1.579, angle=90 - 90 * s):
                    _setting(9 * s)
                for i in (-1, 0, 1):
                    with at(s * (0.56 - 0.12 * abs(i)), i * 0.861, angle=s * (i * 19 - 90)):
                        _setting(6 * s - 8 * i)
