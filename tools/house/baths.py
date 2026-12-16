"""Bath fittings and laundry built-ins. Local +z is the working side."""

from math import cos, pi, sin, tau

from geometry import (
    at,
    black,
    block,
    brass,
    cedar,
    chalk,
    finish,
    footprint,
    globe,
    mesh,
    oak,
    obstacle,
    pine,
    plaster,
    panel,
    point,
    reed,
    rod,
    stone,
    tube,
    turn,
    umber,
    walnut,
)

celadon = finish("Celadon glaze", "88ada2")
mist = finish("Sea salt", "ccdbcc")
linen = finish("Flax", "d5b689")
clay = finish("Fired clay", "c07150")
leaf = finish("Sweet bay", "62835a")
mirror = finish("Silvered glass", "acc8c8", 0.65, 0.22)
smoke = finish("Smoked glass", "2e444b", 0.36, 0.22)
opal = finish("Opal shade", "ffe9b6", emit=0.75)
glass = finish("Shower glass", "a6ddd4", rough=0.18)
glass.surface_render_method = "BLENDED"
glass.diffuse_color[3] = 0.13
glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.13


def pin(a, b, r, top=None):
    rod(brass, a, b, r, 10, top, mode="Solid")


def lozenge(mat, x, z, y, r):
    panel(mat, (x, z, y - r), (r, 0, r), (-r, 0, r))


def cupboard(x, z, y, w, h, hand=0):
    """Frame, field and brass pull. z is the carcass face."""
    block(walnut, (x, z + 0.012, y), (w - 0.009, 0.026, h - 0.01))
    block(cedar, (x, z + 0.026, y), (w - 0.096, 0.012, h - 0.087))
    knob = x + hand * (w / 2 - 0.074)
    pin((knob, z + 0.031, y), (knob, z + 0.054, y), 0.01, 0.019)
    pin((knob, z + 0.053, y), (knob, z + 0.062, y), 0.02)


def towels(x, z, y, w=0.34):
    for i, mat in enumerate((reed, chalk, linen)):
        block(mat, (x + 0.005 * i, z - 0.007 * i, y + 0.035 + 0.069 * i), (w - 0.014 * i, 0.25, 0.07), 0.03)


def bottle(x, z, y, mat, h=0.16):
    turn(
        mat,
        x,
        z,
        [
            (0, y),
            (0.039, y),
            (0.042, y + 0.009),
            (0.042, y + h - 0.039),
            (0.038, y + h - 0.027),
            (0.018, y + h - 0.018),
            (0.018, y + h),
        ],
        12,
    )
    rod(umber, (x, z, y + h - 0.006), (x, z, y + h + 0.017), 0.021, 10)
    rod(plaster, (x, z, y + h * 0.32), (x, z, y + h * 0.62), 0.0425, 12)


def herb(x, z, y):
    turn(
        clay,
        x,
        z,
        [
            (0, y),
            (0.061, y),
            (0.087, y + 0.115),
            (0.094, y + 0.12),
            (0.094, y + 0.14),
            (0.08, y + 0.14),
            (0.08, y + 0.125),
        ],
        14,
    )
    rod(umber, (x, z, y + 0.12), (x, z, y + 0.132), 0.081, 14)
    # Alternating upright and spreading sprays with folded, pointed leaves.
    for i in range(9):
        with at(x, z, y + 0.128, 137 * i):
            reach = 0.1 + 0.052 * (i % 2)
            rise = 0.14 + 0.04 * (i % 3)
            rod(pine, (0, 0, 0), (reach * 0.48, 0, rise * 0.82), 0.0035, 5)
            bm, index = mesh("Soft", leaf if i % 2 else pine)
            a, b, c, l, r = [
                bm.verts.new(point(p))
                for p in (
                    (reach * 0.34, 0, rise * 0.58),
                    (reach * 0.72, 0, rise),
                    (reach, 0, rise * 0.91),
                    (reach * 0.63, -0.034, rise * 0.87),
                    (reach * 0.63, 0.034, rise * 0.87),
                )
            ]
            for tri in ((a, b, l), (l, b, c), (a, r, b), (b, r, c)):
                bm.faces.new(tri).material_index = index


def tap(x, z, y, reach=0.225):
    """Deck-mounted bridge mixer with a gooseneck and porcelain levers."""
    with at(x, z, y):
        for s in (-0.105, 0.105):
            pin((s, 0, 0), (s, 0, 0.017), 0.035, 0.029)
            pin((s, 0, 0.016), (s, 0, 0.125), 0.019)
            rod(chalk, (s, 0, 0.117), (1.66 * s, 0, 0.117), 0.009, 8, 0.014)
        pin((-0.11, 0, 0.078), (0.11, 0, 0.078), 0.016)
        r = reach / 2
        arc = [(0, r - r * cos(i * pi / 10), 0.226 + r * sin(i * pi / 10)) for i in range(11)]
        tube(brass, [(0, 0, 0.077), *arc, (0, reach, 0.195)], 0.013, mode="Solid")
        pin((0, reach, 0.177), (0, reach, 0.203), 0.018)


def tub(w, d, h):
    # One continuous shell, rolled over at the rim and down into the well.
    r = w / 2
    turn(
        chalk,
        0,
        0.055,
        [
            (0, 0.049),
            (0.63, 0.049),
            (0.72, 0.064),
            (0.8, 0.11),
            (0.9, 0.25),
            (r - 0.018, h - 0.083),
            (r, h - 0.035),
            (r - 0.003, h - 0.012),
            (r - 0.021, h),
            (r - 0.064, h),
            (r - 0.081, h - 0.013),
            (r - 0.09, h - 0.043),
            (0.83, 0.324),
            (0.754, 0.214),
            (0.684, 0.17),
            (0.585, 0.154),
            (0, 0.154),
        ],
        48,
        stretch=0.52,
    )
    turn(umber, 0, 0.055, [(0, 0), (0.604, 0), (0.625, 0.052), (0, 0.052)], 32, stretch=0.52)
    rod(brass, (0.4, 0.055, 0.153), (0.4, 0.055, 0.16), 0.043, 20, mode="Solid")
    block(walnut, (0.1, -d / 2 + 0.058, h / 2), (0.49, 0.116, h))
    tap(0.1, -d / 2 + 0.054, h, 0.31)
    for i in (-1, 0, 1):
        block(oak, (-0.52 + i * 0.082, 0.055, h + 0.013), (0.076, 0.99, 0.028))
    for z in (-0.39, 0.5):
        block(walnut, (-0.52, z, h + 0.031), (0.25, 0.023, 0.014))
    globe(mist, (-0.52, 0.24, h + 0.053), (0.069, 0.047, 0.027), 12, 6)
    bottle(-0.52, -0.18, h + 0.027, pine)


def looking_glass(x, back):
    # Layered arch with a thin brass sight edge, spring line 1.91 m.
    for mat, r, z, mode in (
        (walnut, 0.401, 0, "Soft"),
        (brass, 0.358, 0.041, "Solid"),
        (mirror, 0.347, 0.048, "Mirror"),
    ):
        bm, index = mesh(mode, mat)
        sill = 1.455 - r
        outline = [(-r, sill), (r, sill)] + [(r * cos(i * pi / 20), 1.91 + r * sin(i * pi / 20)) for i in range(21)]

        def surface(depth):
            return [bm.verts.new(point((x + dx, back + depth, y))) for dx, y in outline]

        front = surface(z + (0.043 if mat == walnut else 0.009))
        bm.faces.new(front).material_index = index
        if mat == mirror:
            continue
        rear = surface(z)
        bm.faces.new(rear[::-1]).material_index = index
        for i in range(len(front)):
            bm.faces.new((rear[i - 1], rear[i], front[i], front[i - 1])).material_index = index


def vanity(w, d, h, double):
    back = -0.44 if double else -0.42  # plaster face
    top, face = h - 0.15, d / 2 - 0.074
    for x in (-w / 2 + 0.071, w / 2 - 0.071):
        for z in (-d / 2 + 0.066, face - 0.033):
            block(walnut, (x, z, 0.131), (0.084, 0.084, 0.262))
    block(umber, (0, -0.034, (top + 0.141) / 2), (w - 0.062, d - 0.077, top - 0.221))
    block(oak, (0, -0.03, top - 0.07), (w - 0.028, d - 0.062, 0.045))
    block(plaster, (0, (back + d / 2) / 2, top - 0.027), (w, d / 2 - back, 0.054), 0.012)
    block(mist, (0, back + 0.023, (top + 1.025) / 2), (w - 0.012, 0.046, 1.025 - top))
    pitch = w / (2 if double else 1)
    for x in (-pitch / 2, pitch / 2) if double else (0,):
        for side in (-1, 1):
            cupboard(x + side * 0.212, face, 0.43, 0.424, 0.526, -side)
        turn(
            chalk,
            x,
            0.055,
            [
                (0, top),
                (0.167, top),
                (0.203, top + 0.014),
                (0.247, top + 0.061),
                (0.28, h - 0.018),
                (0.279, h),
                (0.26, h),
                (0.247, h - 0.013),
                (0.222, h - 0.069),
                (0.186, top + 0.051),
                (0.14, top + 0.038),
                (0, top + 0.038),
            ],
            32,
            stretch=0.702,
        )
        rod(brass, (x, 0.055, top + 0.037), (x, 0.055, top + 0.043), 0.026, 16, mode="Solid")
        tap(x, -0.22, top)
        looking_glass(x, back)
    bank = (pitch - 0.848) / 2 - 0.035
    for i in range(3):
        y = 0.255 + 0.175 * i
        for side in (-1, 1):
            cupboard(side * (w / 2 - 0.035 - bank / 2), face, y, bank, 0.175)
        if double:
            cupboard(0, face, y, pitch - 0.848, 0.175)
    for x in (-w / 2 + 0.118, 0, w / 2 - 0.118) if double else (-0.535, 0.535):
        block(walnut, (x, back + 0.018, 1.787), (0.116, 0.036, 0.316))
        pin((x, back + 0.032, 1.69), (x, back + 0.156, 1.69), 0.014)
        for y in (1.696, 1.919):
            pin((x, back + 0.145, y - 0.017), (x, back + 0.145, y + 0.017), 0.067, 0.061)
        rod(opal, (x, back + 0.145, 1.71), (x, back + 0.145, 1.904), 0.056, 16, mode="Solid")
    herb(-w / 2 + 0.175, -0.09, top)
    bottle(w / 2 - 0.169, 0.018, top, celadon)
    if double:
        towels(0, 0.069, top, 0.32)
        bottle(w / 2 - 0.287, 0.107, top, clay, 0.13)


def toilet(w, d, h):
    back = -d / 2
    block(chalk, (0, back + 0.107, 0.561), (w - 0.068, 0.204, 0.482), 0.054)
    block(mist, (0, back + 0.108, h - 0.019), (w - 0.058, 0.216, 0.038), 0.016)
    pin((0.1, back + 0.11, h - 0.003), (0.1, back + 0.11, h + 0.006), 0.028)
    block(chalk, (0, back + 0.235, 0.192), (0.27, 0.235, 0.383), 0.045)
    turn(
        chalk,
        0,
        0.039,
        [
            (0, 0),
            (0.131, 0),
            (0.14, 0.018),
            (0.126, 0.086),
            (0.122, 0.156),
            (0.136, 0.215),
            (0.181, 0.271),
            (0.197, 0.344),
            (0.197, 0.391),
            (0.182, 0.404),
            (0, 0.404),
        ],
        28,
        stretch=1.29,
    )
    turn(mist, 0, 0.039, [(0.162, 0.402), (0.185, 0.409), (0.184, 0.424), (0.166, 0.43)], 28, stretch=1.29)
    turn(
        chalk,
        0,
        0.039,
        [(0, 0.428), (0.188, 0.428), (0.198, 0.442), (0.191, 0.459), (0.165, 0.466), (0, 0.47)],
        28,
        stretch=1.29,
    )


def privacy(w, d, h):
    for x in (-w / 2 + 0.048, w / 2 - 0.048):
        block(walnut, (x, 0, h / 2), (0.096, d, h))
    span = w - 0.192
    block(celadon, (0, 0, 0.618), (span, 0.066, 1.036))
    for y in (0.097, 1.136, h - 0.042):
        block(oak, (0, 0, y), (span, d - 0.015, 0.084))
    for i in range(-5, 6):
        block(walnut, (i * span / 12, 0, (h + 1.094) / 2), (0.035, 0.055, h - 1.262))
    # Twin-faced marquetry repeats the diamond frieze of the shower.
    for angle in (0, 180):
        with at(angle=angle):
            for i in (-1, 0, 1):
                x, y = i * 0.231, 0.886 - 0.19 * abs(i)
                block(oak, (x, 0.037, (y + 0.135) / 2), (0.023, 0.01, y - 0.135))
                lozenge(umber, x, 0.043, y, 0.135)
                lozenge(oak, x, 0.044, y, 0.115)
                lozenge(pine, x, 0.045, y, 0.085)
                lozenge(mist, x, 0.046, y, 0.046)


shower_tray = []


def shower(w, d, h):
    back, front = -d / 2, d / 2
    # Level ledges carry the glass. Both slopes meet the full-width channel.
    rim, slope = 0.086, 0.02
    span = w - 0.08
    wall = back + 0.051
    drain = back + 0.174
    near, far = drain + 0.019, drain - 0.019
    low = rim - slope * (front - near)
    base = low - 0.012
    shower_tray[:] = [*footprint(0, (near + front) / 2, span, front - near), rim, slope]
    block(mist, (0, 0, base / 2), (w, d, base))
    for side in (-1, 1):
        block(mist, (side * (w / 2 - 0.02), 0, (rim + base) / 2), (0.04, d, rim - base))
    panel(mist, (-span / 2, front, base), (span, 0, 0), (0, 0, rim - base))
    panel(mist, (-span / 2, front, rim), (span, 0, 0), (0, near - front, low - rim))
    panel(mist, (-span / 2, far, low), (span, 0, 0), (0, wall - far, slope * (far - wall)))

    # Leave open slots between the bars, with the grate below the tray edges.
    panel(black, (-span / 2, near, base + 0.001), (span, 0, 0), (0, far - near, 0))
    for side in (-1, 1):
        panel(mist, (side * span / 2, drain + side * 0.019, low - 0.002), (-side * span, 0, 0), (0, 0, 0.002))
        block(stone, (0, drain + side * 0.014, base + 0.005), (span, 0.01, 0.01))
    for i in range(-7, 8):
        block(stone, (i * span / 15, drain, base + 0.005), (0.011, 0.018, 0.01))

    obstacle(0, back + 0.016, w, 0.07)
    block(mist, (0, back + 0.016, h / 2), (w, 0.07, h))
    for i in range(8):
        for j in range(7):
            tile = (celadon, reed, celadon, celadon, reed)[(i * 2 + j * 3) % 5]
            panel(
                tile,
                (-w / 2 + i * w / 8 + 0.002, back + 0.053, 0.088 + 0.332 * j),
                (w / 8 - 0.004, 0, 0),
                (0, 0, 0.328),
            )
    for i in range(8):
        x = (i - 3.5) * w / 8
        lozenge(pine, x, back + 0.055, 2.246, 0.073)
        lozenge(mist, x, back + 0.056, 2.246, 0.044)

    # Open entry with one transparent face per pane.
    def pane(x, z, dx, dz):
        obstacle(x + dx / 2, z + dz / 2, abs(dx) + 0.018, abs(dz) + 0.018)
        bm, index = mesh("Solid", glass)
        bm.faces.new(
            [
                bm.verts.new(point(p))
                for p in ((x, z, 0.084), (x + dx, z + dz, 0.084), (x + dx, z + dz, 2.23), (x, z, 2.23))
            ]
        ).material_index = index
        for y in (0.094, 2.23):
            block(brass, (x + dx / 2, z + dz / 2, y), (abs(dx) or 0.017, abs(dz) or 0.017, 0.017), mode="Solid")
        pin((x + dx, z + dz, rim), (x + dx, z + dz, 2.233), 0.009)

    for s in (-1, 1):
        pane(s * (w / 2 - 0.023), wall, 0, front - 0.026 - wall)
    pane(w / 2 - 0.0315, front - 0.026, -0.452, 0)
    # Exposed riser with thermostatic bar, rain rose and a hand shower.
    z = back + 0.157
    obstacle(-0.1, z, 0.65, 0.13)
    for x in (-0.118, 0.118):
        pin((x, back + 0.05, 1.16), (x, z, 1.16), 0.021)
        pin((x, back + 0.05, 1.16), (x, back + 0.075, 1.16), 0.048, 0.035)
    pin((-0.193, z, 1.16), (0.193, z, 1.16), 0.04)
    for x in (-0.172, 0.172):
        rod(chalk, (x - 0.018, z, 1.16), (x + 0.018, z, 1.16), 0.043, 16)
    tube(
        brass,
        [
            (0, z, 1.16),
            (0, z, 2.241),
            (0, z + 0.014, 2.284),
            (0, z + 0.05, 2.3),
            (0, -0.098, 2.3),
            (0, -0.071, 2.282),
            (0, -0.06, 2.246),
        ],
        0.016,
        10,
        mode="Solid",
    )
    pin((0, back + 0.05, 2.08), (0, z, 2.08), 0.019)
    turn(
        brass,
        0,
        -0.06,
        [(0, 2.198), (0.18, 2.198), (0.183, 2.217), (0.152, 2.229), (0.026, 2.257), (0, 2.257)],
        32,
        mode="Solid",
    )
    for i in range(18):
        x, f = 0.137 * cos(tau * i / 18), -0.06 + 0.137 * sin(tau * i / 18)
        rod(stone, (x, f, 2.192), (x, f, 2.2), 0.006, 6)
    pin((-0.346, back + 0.05, 1.506), (-0.346, z, 1.506), 0.029)
    pin((-0.346, z, 1.346), (-0.346, z, 1.64), 0.016, 0.023)
    pin((-0.346, z - 0.017, 1.64), (-0.346, z + 0.031, 1.64), 0.052, 0.067)
    rod(stone, (-0.346, z + 0.03, 1.64), (-0.346, z + 0.035, 1.64), 0.058, 16)
    tube(
        brass,
        [
            (-0.346, z, 1.346),
            (-0.4, z + 0.036, 0.674),
            (-0.376, z + 0.041, 0.533),
            (-0.31, z + 0.047, 0.464),
            (-0.222, z + 0.051, 0.461),
            (-0.154, z + 0.049, 0.53),
            (-0.111, z + 0.037, 0.709),
            (-0.066, z, 1.16),
        ],
        0.009,
        mode="Solid",
    )
    obstacle(0.457, back + 0.158, 0.346, 0.213)
    block(oak, (0.457, back + 0.158, 1.006), (0.346, 0.213, 0.038))
    bottle(0.382, back + 0.167, 1.025, pine, 0.204)
    bottle(0.517, back + 0.144, 1.025, clay)


def linen_press(w, d, h):
    face = d / 2 - 0.07
    block(umber, (0, -0.029, 0.061), (w - 0.162, d - 0.17, 0.122))
    block(pine, (0, -d / 2 + 0.025, h / 2), (w - 0.115, 0.045, h - 0.215))
    for s in (-1, 1):
        block(walnut, (s * (w / 2 - 0.056), -0.025, h / 2), (0.063, d - 0.056, h - 0.14))
    for y in (0.132, 0.84, 1.261, 1.682, h - 0.089):
        block(oak, (0, -0.023, y), (w - 0.171, d - 0.052, 0.046))
    block(walnut, (0, 0, h - 0.035), (w, d, 0.07))
    for y, height in ((0.5, 0.65), (2.096, 0.748)):
        block(umber, (0, face - 0.241, y), (w - 0.149, 0.482, height + 0.032))
        for s in (-1, 1):
            cupboard(s * (w - 0.18) / 4, face, y, (w - 0.18) / 2, height, -s)
    towels(-0.383, 0.068, 0.863, 0.424)
    towels(0.104, 0.039, 0.863, 0.391)
    bottle(0.463, 0.082, 0.863, celadon, 0.234)
    herb(-0.465, 0.014, 1.284)
    # Rolled towels with visible coils at the folded ends.
    for i, (x, y) in enumerate(
        [(-0.065, 1.377), (0.126, 1.377), (0.317, 1.377), (0.508, 1.377), (0.03, 1.539), (0.221, 1.539)]
    ):
        mat = (linen, chalk, reed)[i % 3]
        rod(mat, (x, -0.107, y), (x, 0.199, y), 0.093, 20)
        rod(mat, (x, 0.198, y), (x, 0.208, y), 0.062, 16)
        rod(stone, (x, 0.207, y), (x, 0.209, y), 0.014, 10)


def machine(x, front, dryer):
    with at(x, front):
        block(umber, (0, -0.34, 0.038), (0.642, 0.6, 0.076))
        block(mist if dryer else chalk, (0, -0.369, 0.467), (0.695, 0.657, 0.816), 0.026)
        # Recessed porthole, rubber gasket and smoked door glass.
        for mat, r, z, depth in (
            (stone, 0.255, -0.043, 0.022),
            (chalk, 0.241, -0.022, 0.021),
            (black, 0.203, -0.002, 0.012),
            (smoke, 0.178, 0.008, 0.013),
        ):
            rod(mat, (0, z, 0.429), (0, z + depth, 0.429), r, 36, mode="Solid")
        tube(
            brass,
            [(0.224 * cos(i * tau / 36), 0.001, 0.429 + 0.224 * sin(i * tau / 36)) for i in range(36)],
            0.005,
            6,
            closed=True,
            mode="Solid",
        )
        block(stone, (0.214, 0.008, 0.429), (0.03, 0.021, 0.105), 0.009)
        block(stone, (0, -0.039, 0.777), (0.66, 0.019, 0.118), 0.009)
        pin((0, -0.03, 0.78), (0, -0.001, 0.78), 0.046)
        block(black, (0, 0, 0.805), (0.005, 0.003, 0.021))
        block(black, (0.185, -0.028, 0.78), (0.194, 0.007, 0.071))
        for i in range(3):
            block(celadon, (0.131 + 0.049 * i, -0.023, 0.78), (0.026, 0.004, 0.011))
        if dryer:
            for i in range(6):
                block(stone, (-0.17 + i * 0.066, -0.04, 0.14), (0.048, 0.006, 0.014))
        else:
            block(mist, (-0.189, -0.028, 0.779), (0.21, 0.01, 0.077), 0.005)
            block(stone, (-0.189, -0.022, 0.793), (0.162, 0.006, 0.012))


def laundry(w, d, h):
    back, front = -0.48, d / 2  # service chase behind appliances
    for i in range(2):
        machine(0.531 + 0.719 * i, front - 0.027, i == 1)
    block(walnut, (w / 2 - 0.027, -0.024, 0.444), (0.054, d - 0.055, 0.888))
    block(umber, (-0.747, -0.057, 0.065), (1.663, d - 0.18, 0.13))
    block(walnut, (-0.747, -0.035, 0.403), (1.766, d - 0.084, 0.598))
    block(walnut, (-0.297, -0.035, 0.789), (0.866, d - 0.084, 0.174))
    block(walnut, (-1.6, -0.035, 0.789), (0.06, d - 0.084, 0.174))
    block(walnut, (-1.151, -0.277, 0.789), (0.838, 0.21, 0.174))
    for s in (-1, 1):
        cupboard(-1.151 + s * 0.219, front - 0.077, 0.394, 0.438, 0.521, -s)
    for i in range(3):
        cupboard(-0.286, front - 0.077, 0.251 + i * 0.247, 0.823, 0.247)
    # Farmhouse sink. The apron replaces the front edge of the slab.
    x = -1.151
    for a, b in ((-w / 2, x - 0.419), (x + 0.419, w / 2)):
        block(plaster, ((a + b) / 2, (back + front) / 2, h - 0.032), (b - a, front - back, 0.064))
    block(plaster, (x, (back - 0.172) / 2, h - 0.032), (0.838, -0.172 - back, 0.064))
    block(chalk, (x, 0.109, h - 0.218), (0.838, 0.562, 0.04))
    for s in (-1, 1):
        block(chalk, (x + s * 0.396, 0.109, h - 0.093), (0.046, 0.562 - 2 * 0.046, 0.21))
    for z in (-0.149, front - 0.023):
        block(chalk, (x, z, h - 0.093), (0.838, 0.046, 0.21))
    rod(stone, (x, 0.07, h - 0.2), (x, 0.07, h - 0.194), 0.049, 18)
    tap(x, -0.269, h, 0.285)
    block(celadon, (0, back + 0.023, h + 0.347), (w, 0.046, 0.694))
    # Drying rail and a folded hand towel above the work surface.
    for x in (0.437, 1.43):
        pin((x, back + 0.045, 1.477), (x, back + 0.132, 1.477), 0.017)
    pin((0.416, back + 0.131, 1.477), (1.451, back + 0.131, 1.477), 0.014)
    block(linen, (0.729, back + 0.13, 1.293), (0.306, 0.056, 0.411), 0.022)
    for y in (1.136, 1.158):
        block(pine, (0.729, back + 0.158, y), (0.288, 0.004, 0.009))
    block(oak, (0, back + 0.173, 1.653), (w, 0.346, 0.049))
    block(walnut, (0, back + 0.181, 2.553), (w, 0.362, 0.073))
    for s in (-1, 1):
        block(umber, (1.103 * s, back + 0.147, 2.097), (1.108, 0.294, 0.84))
        for i in (-1, 1):
            cupboard(1.103 * s + i * 0.273, back + 0.294, 2.097, 0.546, 0.833, -i)
    block(pine, (0, back + 0.022, 2.097), (1.098, 0.044, 0.84))
    block(oak, (0, back + 0.157, 2.083), (1.1, 0.314, 0.043))
    for s in (-1, 1):
        towels(s * 0.236, back + 0.173, 2.105, 0.398)
    for x, mat in ((-0.334, mist), (-0.131, linen), (0.072, mist)):
        rod(mat, (x, back + 0.17, 1.678), (x, back + 0.17, 1.884), 0.084, 16)
        rod(oak, (x, back + 0.17, 1.881), (x, back + 0.17, 1.91), 0.088, 16)
    bottle(0.337, back + 0.16, 1.678, clay, 0.245)
    herb(-0.48, -0.134, h)
    bottle(-0.25, -0.155, h, pine, 0.245)
    bottle(-0.117, -0.115, h, celadon, 0.19)
    towels(1.205, 0.038, h, 0.484)


def service(name, w, d, h):
    if name in ("Vanity", "Powder vanity"):
        vanity(w, d, h, name == "Vanity")
    elif name in ("Bath WC", "Powder WC"):
        toilet(w, d, h)
    else:
        {"Tub": tub, "Shower": shower, "Privacy wall": privacy, "Bath linen": linen_press, "Wash counter": laundry}[
            name
        ](w, d, h)


def towel_rail(width, length, colors):
    """Towels folded over a brass bar, with paired stripes near the hem."""
    for side in (-1, 1):
        x = side * (width / 2 - 0.029)
        pin((x, 0, 0), (x, 0.025, 0), 0.037)
        pin((x, 0.02, 0), (x, 0.127, 0), 0.013)
    pin((-width / 2, 0.121, 0), (width / 2, 0.121, 0), 0.015)
    step = (width - 0.128) / len(colors)
    for i, mat in enumerate(colors):
        x = (i + 0.5 - len(colors) / 2) * step
        block(mat, (x, 0.115, -length / 2), (step - 0.021, 0.067, length + 0.085), 0.031)
        for y in (0.022, 0.051):
            block(pine, (x, 0.149, y - length), (step - 0.065, 0.003, 0.011), mode="Soft")


def bath_details():
    for x, z, y, angle, w, h, colors in [
        (-18.28, 5.92, 1.53, 180, 1.27, 0.72, (mist, chalk)),
        (-13.28, 2.49, 1.4, 90, 0.57, 0.432, (linen,)),
        (-7.55, 3.8, 1.42, 0, 0.525, 0.413, (mist,)),
        (-7.79, 1.28, 1.749, 0, 2.03, 0.811, (mist, linen, chalk)),
    ]:
        with at(x, z, y, angle, "Towels"):
            towel_rail(w, h, colors)
    for x, z, angle in [(-14.16, 5.92, 180), (-6.186, 4.761, 90)]:
        with at(x, z, 0.669, angle, "Paper"):
            pin((-0.083, 0, 0), (-0.083, 0.146, 0), 0.016)
            pin((-0.091, 0.119, 0), (0.083, 0.119, 0), 0.012)
            rod(chalk, (-0.058, 0.119, 0), (0.058, 0.119, 0), 0.071, 20)
            rod(umber, (0.057, 0.119, 0), (0.06, 0.119, 0), 0.023, 14)
            block(chalk, (0, 0.189, -0.071), (0.116, 0.005, 0.143), mode="Soft")
    with at(-6.895, 3.8, 1.534, name="Powder shelf"):
        block(oak, (0, 0.098, 0), (0.847, 0.209, 0.041))
        for x in (-0.304, 0.304):
            block(walnut, (x, 0.069, -0.074), (0.04, 0.132, 0.109))
        herb(0.209, 0.103, 0.02)
        bottle(-0.219, 0.117, 0.02, celadon, 0.236)
        bottle(-0.084, 0.128, 0.02, clay)
    with at(-17.021, 3.677, name="Teak mat"):
        for x in (-0.213, 0.213):
            block(umber, (x, 0, 0.007), (0.056, 1.352, 0.014))
        for j in range(-7, 8):
            block(oak, (0, 0.093 * j, 0.026), (0.641, 0.086, 0.024))
