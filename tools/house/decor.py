"""Textiles and framed prints. Local +z points out from the wall."""

from math import cos, exp, pi, sin, tau

from geometry import (
    area,
    at,
    block,
    brass,
    cedar,
    chalk,
    finish,
    globe,
    mesh,
    obstacle,
    panel,
    point,
    rod,
    tube,
    walnut,
)
from lighting import pin
from plan import room_at
from prints import ASPEN, MEADOW, PHASES, POND, RIDGE, BLOOM, CEDARS, CRANE, KILIM, MORNING, RUG, RUNNER, STARS

rust = finish("Sumac", "a54530")
honey = finish("Straw", "f3bb69")
velvet = finish("Blue spruce", "2a5c5f")
linen = finish("Oatmeal", "edc798")
wool = finish("Wool selvage", "6c3929")
ivory = finish("Print stock", "fff7ec")
gilt = finish("Gilt edge", "d69444")


def picture(art, width, *, mat=0.067, lamp=False):
    """Print, mat and stepped frame, centred on a wall at z=0."""
    height = width * art[3] / art[2]
    w, h = width + mat * 2, height + mat * 2
    block(walnut, (0, 0.022, 0), (w + 0.106, 0.05, h + 0.106))
    block(ivory, (0, 0.048, 0), (w, 0.009, h))
    panel(chalk, (-width / 2, 0.054, -height / 2), (width, 0, 0), (0, 0, height), art)
    for s in (-1, 1):
        for wood, size, step, depth in [(cedar, 0.044, 0.02, 0.055), (gilt, 0.013, -0.007, 0.068)]:
            block(wood, (s * (w / 2 + step), depth, 0), (size, 0.041, h + step * 2 + size))
            block(wood, (0, depth, s * (h / 2 + step)), (w + step * 2 - size, 0.041, size))
    if lamp:
        y = h / 2 + 0.207
        for x in (-w * 0.18, w * 0.18):
            pin((x, 0, y - 0.041), (x, 0.231, y + 0.044), 0.017)
        pin((-w * 0.281, 0.23, y), (w * 0.281, 0.23, y), 0.051)
        area((0, 0.26, y - 0.072), (0, 0, 0.14), 13, 0.077 * width, (1, 0.7, 0.42), width * 0.56)


def wall_art():
    for art, x, z, height, angle, width, lamp in [
        # The music and atlas cabinets flank the lab doors.
        (STARS, -3.83, 6.08, 2.22, 0, 1.57, True),
        (CRANE, 3.72, 6.08, 2.25, 0, 1.38, True),
        (BLOOM, -11.97, 10.12, 2.084, 180, 1.71, True),
        (CEDARS, -7.83, 6.08, 1.94, 0, 0.98, False),
        (MORNING, -6.08, 13.09, 2.129, 90, 1.96, True),
        (BLOOM, -15.6, -5.92, 2.26, 0, 1.45, False),
        (ASPEN, -11.48, -3.91, 1.976, 90, 1.079, False),
        (RIDGE, -6.08, -3.38, 2.179, 90, 1.78, False),
        (PHASES, -7.79, 1.12, 2.02, 180, 1.99, False),
        (POND, -15.26, 5.92, 1.94, 180, 0.829, False),
        (MEADOW, -6.08, 2.021, 1.96, 90, 0.91, False),
        (ASPEN, -8.33, 5.92, 1.858, 180, 0.68, False),
    ]:
        with at(x, z, height, angle, "Prints"):
            picture(art, width, lamp=lamp)


def rugs():
    for art, x, z, width, depth, rotation in [
        (RUG, -2.34, 12.94, 6.12, 4.84, 90),
        (KILIM, 3.9, 8.94, 3.58, 3.87, 0),
        (RUNNER, -9.47, 14.28, 3.71, 5.38, 0),
        (KILIM, -15.6, -3.72, 4.58, 3.38, 0),
        (RUG, -8.02, -3.38, 3.86, 3.47, 90),
    ]:
        with at(x, z, 0, rotation, room_at(x, z) + " carpet"):
            block(wool, (0, 0, 0.006), (width, depth, 0.012), mode="Soft")
            panel(chalk, (-width / 2, depth / 2, 0.014), (width, 0, 0), (0, -depth, 0), art)


def drape(side, width, top, bottom, mat):
    """Soft pleats open under the tieback and flare towards the hem."""
    # Allow the walker's 25 cm radius to overlap soft folds behind the chair.
    obstacle(side * (width / 2 - 0.17), -0.105, 0.4, 0.07)
    bm, index = mesh("Soft", mat)
    rows, folds = 21, 24

    def surface(i, j):
        u, t = i / folds, j / rows
        waist = exp(-(((t - 0.62) / 0.184) ** 2))
        width_scale = 1 - 0.52 * t - 0.25 * waist
        x = side * (width / 2 + 0.051 - (0.794 * width_scale * u + 0.08 * t))
        a = tau * (u * 4 + 0.04 * sin(t * 8 + u * 5))
        z = 0.041 * cos(a) * (0.96 - 0.46 * waist) + 0.016 * sin(5 * u + 4 * t)
        y = top - (top - bottom) * t + 0.024 * cos(a + 0.8) * t * t - 0.018 * sin(pi * u) * t
        return x, z, y

    previous = None
    for j in range(rows + 1):
        row = [bm.verts.new(point(surface(i, j))) for i in range(folds + 1)]
        if j:
            for i in range(1, folds + 1):
                corners = (previous[i - 1], previous[i], row[i], row[i - 1])
                f = bm.faces.new(corners if side > 0 else corners[::-1])
                f.material_index, f.smooth = index, True
        previous = row
    for j in [13, 13.32]:
        y = top - (top - bottom) * j / rows
        x = side * (width / 2 - 0.159)
        tube(
            honey,
            [
                (x + 0.186 * cos(tau * i / 16), 0.06 * sin(tau * i / 16), y - 0.011 * sin(tau * i / 16))
                for i in range(16)
            ],
            0.009,
            5,
            closed=True,
        )
    x, z, y = surface(folds, 13)
    tube(honey, [(x, 0, y), (x - side * 0.047, 0.037, y - 0.047), (x - side * 0.062, 0.046, y - 0.178)], 0.008, 5)
    rod(honey, (x - side * 0.062, 0.046, y - 0.313), (x - side * 0.062, 0.046, y - 0.173), 0.04, 10, 0.018)
    globe(gilt, (x - side * 0.062, 0.046, y - 0.172), (0.025, 0.025, 0.035), 10, 5)


def fabric():
    # Keep the lake and the arch unobstructed, drawing the curtains to the
    # piers. Only the outside edge of each great room bay needs a panel.
    for x, z, angle, w, top, sill, mat, sides, rollers in [
        (-19.2, -2.58, -90, 5.08, 3.2, 0.72, rust, [-1, 1], 5),
        (-8.7, -6, 0, 3.88, 3.2, 0.81, rust, [-1, 1], 3),
        (-9, 19.5, 180, 4.76, 3.26, 0.69, velvet, [-1, 1], 0),
        (-3.945, 19.5, 180, 3.03, 3.69, 0.68, rust, [1], 0),
        (3.945, 19.5, 180, 3.03, 3.69, 0.68, rust, [-1], 0),
    ]:
        with at(x, z, 0, angle, f"Curtains {x:g}, {z:g}"):
            if rollers:
                # Conceal one roller per pane behind a common pelmet.
                block(walnut, (0, 0.172, 3.068), (w + 0.08, 0.076, 0.088))
                pitch = w / rollers
                for i in range(rollers):
                    center = (i + 0.5) * pitch - w / 2
                    block(linen, (center, 0.172, 2.936), (pitch - 0.022, 0.006, 0.176))
                    block(cedar, (center, 0.172, 2.836), (pitch - 0.012, 0.022, 0.024))
            with at(z=0.28):
                pin((-w / 2 - 0.13, 0, top + 0.025), (w / 2 + 0.13, 0, top + 0.025), 0.023)
                for side in (-1, 1):
                    pin((side * w / 2, -0.212, top + 0.025), (side * w / 2, 0, top + 0.025), 0.021)
                    globe(brass, (side * (w / 2 + 0.149), 0, top + 0.025), (0.042, 0.041, 0.041), 10, 5, mode="Solid")
                for side in sides:
                    drape(side, w, top, sill, mat)
                    for i in range(5):
                        x0 = side * (w / 2 + 0.031 - i * 0.19)
                        tube(
                            brass,
                            [(x0, 0.04 * cos(i * tau / 10), top + 0.04 * sin(i * tau / 10)) for i in range(10)],
                            0.006,
                            4,
                            closed=True,
                            mode="Solid",
                        )
    # Paired shades on either side of the main headboard.
    for x in (-17.915, -13.285):
        with at(x, -5.824, 3.056, name="Roman shades"):
            for i in range(5):
                block(linen, (0, 0.018 - i * 0.006, -i * 0.109), (1.445, 0.059, 0.128), 0.023)
            for side in (-1, 1):
                block(rust, (side * 0.586, 0.053, -0.218), (0.037, 0.009, 0.552))
            block(walnut, (0, 0.038, 0.06), (1.567, 0.117, 0.102))

    # Bottom-up screens on the bath sill, with guides on the jambs and mullion.
    with at(-19.0765, 3.6, 1.4995, -90, "Bath shade"):
        for y in (0.018, 0.554):
            block(cedar, (0, 0, y), (3.036, 0.04, 0.036))
        for x in (-1.51, 0, 1.51):
            block(walnut, (x, 0, 0.286), (0.016, 0.04, 0.5))
        for x in (-0.755, 0.755):
            block(chalk, (x, 0, 0.286), (1.494, 0.012, 0.5))
            for i in range(1, 5):
                for side in (-1, 1):
                    block(linen, (x, side * 0.009, 0.036 + i * 0.1), (1.494, 0.006, 0.009))


def decorate():
    rugs()
    fabric()
    wall_art()
