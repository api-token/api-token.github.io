"""Kitchen joinery and countertop fittings. Each run faces local +z."""

from math import cos, sin, tau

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
    globe,
    mesh,
    oak,
    panel,
    pine,
    plaster,
    point,
    quad,
    reed,
    rod,
    stone,
    tube,
    turn,
    umber,
    walnut,
)

field = finish("Spruce panels", "183d39")
ivory = finish("Honed limestone", "f2e2c6")
glaze = finish("Juniper glaze", "47817a")
glass = finish("Smoked enamel", "151d21", 0.22, 0.19)
oven_glass = finish("Oven glass", "27373f", 0.22, 0.15)
oven_glass.surface_render_method = "BLENDED"
oven_glass.diffuse_color[3] = 0.42
oven_glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.42
copper = finish("Persimmon", "c05429")
leaf = finish("Basil", "639043")
lemon = finish("Meyer lemon", "f0b535")
ochre = finish("Ochre ceramic", "e7ad59")
SPLASH_DEPTH = 0.028


def pull(x, z, y, length=0.13, vertical=False, *, recess=0):
    """Square-footed brass bridge pull."""
    dx, dy = (0, length / 2) if vertical else (length / 2, 0)
    for s in (-1, 1):
        block(brass, (x + s * dx, z + 0.015 - recess / 2, y + s * dy), (0.016, 0.032 + recess, 0.016), mode="Solid")
    rod(brass, (x - dx, z + 0.031, y - dy), (x + dx, z + 0.031, y + dy), 0.011, 8, mode="Solid")


def front(x, z, w, bottom, top, hand=0, *, knob=False):
    """Inset leaf or drawer, including the dark reveal between neighbours."""
    h, y = top - bottom - 0.009, (top + bottom) / 2
    w -= 0.009
    rail = min(0.059, h * 0.24)
    recess = 0.0075
    block(field, (x, z - recess - 0.0085, y), (w, 0.017, h))
    for s in (-1, 1):
        block(pine, (x + s * (w - rail) / 2, z - 0.004, y), (rail, 0.013, h))
        block(pine, (x, z - 0.004, y + s * (h - rail) / 2), (w - 2 * rail, 0.013, rail))
    if knob:
        grip = x + hand * (w - rail) / 2
        low = bottom + 0.0045 + rail / 2
        rod(brass, (grip, z, low), (grip, z + 0.026, low), 0.013, 10, 0.009, mode="Solid")
        globe(brass, (grip, z + 0.03, low), (0.021, 0.014, 0.021), 10, 6, mode="Solid")
    elif hand:
        pull(x + hand * (w / 2 - 0.046), z, min(top - 0.121, max(bottom + 0.12, 1.13)), min(h * 0.35, 0.21), True)
    else:
        pull(x, z, y, min(w * 0.48, 0.23), recess=recess)


def drawers(x, z, w, top):
    for low, high in ((0.13, 0.421), (0.421, 0.703), (0.703, top)):
        front(x, z, w, low, high)


def doors(x, z, w, top):
    for s in (-1, 1):
        front(x + s * w / 4, z, w / 2, 0.13, top, -s)


def base(w, d, top, island=False, basin=None, dishwasher=None):
    """Recessed plinth and stepped rails under the stone."""
    back = -d / 2 + (0.084 if island else 0.055)
    face = d / 2 - 0.06
    depth = face - 0.024 - back
    mid = back + depth / 2
    for mat, inset, y, height, length in (
        (umber, 0.09, 0.054, 0.108, depth - 0.105),
        (walnut, 0.042, 0.118, 0.024, depth),
    ):
        end = w / 2 - inset
        spans = [(-end, end)] if not dishwasher else [(-end, dishwasher[0]), (dishwasher[1], end)]
        for a, b in spans:
            block(mat, ((a + b) / 2, mid, y), (b - a, length, height))
    spans = [(-w / 2 + 0.052, w / 2 - 0.052)]
    if basin:
        left, right = basin
        spans = [(spans[0][0], left), (right, spans[0][1])]
        block(umber, ((left + right) / 2, mid, 0.405), (right - left, depth, 0.55))
    for a, b in spans:
        block(umber, ((a + b) / 2, mid, (top + 0.13) / 2), (b - a, depth, top - 0.13))
        block(walnut, ((a + b) / 2, mid, top + 0.01), (b - a, depth, 0.02))
    if not island:
        for s in (-1, 1):
            block(pine, (s * (w / 2 - 0.053), mid + 0.013, (top + 0.13) / 2), (0.058, depth + 0.026, top - 0.13))
    return face


def rectangle(left, right, back, front, y):
    return [(left, front, y), (right, front, y), (right, back, y), (left, back, y)]


def rim(mat, outer, inner):
    for i in range(4):
        quad(mat, [outer[i - 1], outer[i], inner[i], inner[i - 1]])


def worktop(w, d, h, opening=None):
    """Ease only the perimeter so the cutout stays flush with the fittings."""

    def slab(left, right, back, front):
        if right <= left or front <= back:
            return
        bottom = rectangle(left, right, back, front, h - 0.042)
        edge = rectangle(left, right, back, front, h - 0.005)
        top = rectangle(
            max(left, -w / 2 + 0.005),
            min(right, w / 2 - 0.005),
            max(back, -d / 2 + 0.005),
            min(front, d / 2 - 0.005),
            h,
        )
        quad(ivory, bottom[::-1])
        rim(ivory, bottom, edge)
        rim(ivory, edge, top)
        quad(ivory, top)

    if not opening:
        slab(-w / 2, w / 2, -d / 2, d / 2)
        return
    x, z, width, depth = opening
    a, b = x - width / 2, x + width / 2
    slab(-w / 2, a, -d / 2, d / 2)
    slab(b, w / 2, -d / 2, d / 2)
    slab(a, b, -d / 2, z - depth / 2)
    slab(a, b, z + depth / 2, d / 2)


def splash(w, z, h, *, corner=False):
    # One row below the wood sill, with a limestone cap.
    block(ivory, (0, z + SPLASH_DEPTH / 2, h + 0.031), (w, SPLASH_DEPTH, 0.062))
    tiled = w - SPLASH_DEPTH if corner else w
    count = round(tiled / 0.166)
    step = tiled / count
    for i in range(count):
        panel(
            (reed, glaze, reed, field, glaze)[i % 5],
            (-w / 2 + i * step + 0.002, z + SPLASH_DEPTH + 0.001, h + 0.004),
            (step - 0.004, 0, 0),
            (0, 0, 0.049),
        )


def diamond(x, z, y, r):
    for s in (-1, 1):
        for t in (-1, 1):
            beam(oak, (x + s * r, z, y), (x, z, y + t * r), 0.018, 0.014)
    inset = min(0.035, 0.44 * r)
    panel(ochre, (x, z + 0.009, y - inset), (inset, 0, inset), (-inset, 0, inset))


def pantry(w, d, h):
    z = d / 2 - 0.068
    block(umber, (0, -0.039, 0.057), (w - 0.18, d - 0.21, 0.114))
    for y, height, mat, trim in (
        (0.126, 0.032, walnut, 0.066),
        (2.213, 0.046, walnut, 0.048),
        (h - 0.111, 0.058, pine, 0.068),
        (h - 0.065, 0.034, oak, 0.046),
        (h - 0.024, 0.048, walnut, 0.006),
    ):
        block(mat, (0, 0, y), (w - trim, d - trim, height))

    widths = (0.78, 0.865, 1.014, w - 0.16 - 0.78 - 0.865 - 1.014)
    left = -w / 2 + 0.08
    a = left + widths[0] + 0.024
    b = a + widths[1] - 0.048
    half = w / 2 - 0.038
    counter, upper = 0.94, 1.56
    for start, end, low, high in (
        (-half, a, 0.114, h - 0.082),
        (b, half, 0.114, h - 0.082),
        (a, b, 0.114, counter - 0.042),
        (a, b, upper, h - 0.082),
    ):
        block(field, ((start + end) / 2, -0.046, (low + high) / 2), (end - start, d - 0.094, high - low))
    with at((a + b) / 2):
        block(oak, (0, -0.33, (upper + counter) / 2), (b - a, 0.096, upper - counter))
        worktop(b - a, 0.72, counter)
    for i, width in enumerate(widths):
        x = left + width / 2
        block(pine, (left, z - 0.009, (h + 0.002) / 2), (0.048, 0.045, h - 0.282))
        for s in (-1, 1):
            front(x + s * (width - 0.05) / 4, z, (width - 0.05) / 2, 2.238, h - 0.14, -s, knob=True)
        if i == 0:
            front(x, z, width - 0.05, 0.144, 0.537)
            for bottom in (0.54, 1.138):
                oven(x, z, bottom)
            front(x, z, width - 0.05, 1.738, 2.188)
        elif i == 2:
            fridge(x, z)
        else:
            bottom = upper if i == 1 else 0.627
            for s in (-1, 1):
                front(x + s * (width - 0.05) / 4, z, (width - 0.05) / 2, bottom, 2.188, -s)
            top = counter - 0.042 if i == 1 else bottom
            mid = (0.144 + top) / 2
            front(x, z, width - 0.05, 0.144, mid)
            front(x, z, width - 0.05, mid, top)
        left += width
    block(pine, (left, z - 0.009, (h + 0.002) / 2), (0.048, 0.045, h - 0.282))
    for s in (-1, 1):
        block(pine, (s * (w / 2 - 0.043), -0.026, (h + 0.002) / 2), (0.036, d - 0.06, h - 0.282))


def oven(x, z, bottom):
    with at(x, z, bottom):
        block(black, (0, -0.009, 0.296), (0.723, 0.039, 0.593))
        for s in (-1, 1):
            block(glass, (s * 0.31, 0.017, 0.23), (0.06, 0.014, 0.407), mode="Solid")
            block(stone, (s * 0.276, 0.021, 0.208), (0.008, 0.022, 0.244), mode="Solid")
            block(stone, (0, 0.021, 0.208 + s * 0.118), (0.544, 0.022, 0.008), mode="Solid")
        block(glass, (0, 0.017, 0.05625), (0.56, 0.014, 0.0595), mode="Solid")
        block(glass, (0, 0.017, 0.38175), (0.56, 0.014, 0.1035), mode="Solid")
        block(glass, (0, 0.012, 0.208), (0.544, 0.004, 0.228), mode="Solid")
        for y in (0.139, 0.211):
            rod(stone, (-0.272, 0.018, y), (0.272, 0.018, y), 0.0025, 8, mode="Solid")
        bm, index = mesh("Solid", oven_glass)
        pane = [(-0.272, 0.094), (0.272, 0.094), (0.272, 0.322), (-0.272, 0.322)]
        bm.faces.new([bm.verts.new(point((u, 0.029, v))) for u, v in pane]).material_index = index
        pull(0, 0.024, 0.399, 0.53)
        block(glass, (0, 0.014, 0.517), (0.2, 0.008, 0.067), mode="Solid")
        for s in (-1, 1):
            block(stone, (s * 0.2225, 0.013, 0.517), (0.245, 0.017, 0.107))
            block(stone, (0, 0.013, 0.517 + s * 0.0435), (0.2, 0.017, 0.02))
            rod(brass, (s * 0.26, 0.02, 0.517), (s * 0.26, 0.048, 0.517), 0.034, mode="Solid")
            block(black, (s * 0.26, 0.049, 0.533), (0.004, 0.003, 0.019))


def fridge(x, z):
    with at(x, z):
        block(black, (0, -0.011, 1.165), (0.956, 0.033, 2.045))
        for s in (-1, 1):
            block(stone, (s * 0.236, 0.011, 1.407), (0.462, 0.027, 1.338))
            pull(s * 0.055, 0.024, 1.204, 0.68, True)
        block(stone, (0, 0.011, 0.437), (0.935, 0.027, 0.574))
        pull(0, 0.024, 0.654, 0.68)
        for j in range(4):
            block(stone, (0, 0.012, 2.097 + j * 0.024), (0.91, 0.017, 0.009))


def sink(d, h):
    """Open fireclay apron sink, strainer and porcelain-lever bridge mixer."""
    edge = d / 2
    block(chalk, (0, edge - 0.022, h - 0.13), (0.83, 0.044, 0.26))
    block(chalk, (0, edge - 0.557, h - 0.13), (0.83, 0.036, 0.26))
    for s in (-1, 1):
        block(chalk, (s * 0.397, edge - 0.2915, h - 0.13), (0.036, 0.495, 0.26))
    drain = edge - 0.402
    floor = rectangle(-0.379, 0.379, edge - 0.539, edge - 0.044, h - 0.218)
    flange = rectangle(-0.054, 0.054, drain - 0.054, drain + 0.054, h - 0.226)
    basket = rectangle(-0.04, 0.04, drain - 0.04, drain + 0.04, h - 0.231)
    rim(chalk, floor, flange)
    rim(stone, flange, basket)
    quad(chalk, rectangle(-0.379, 0.379, edge - 0.539, edge - 0.044, h - 0.26)[::-1])
    well = rectangle(-0.04, 0.04, drain - 0.04, drain + 0.04, h - 0.24)
    rim(stone, basket, well)
    quad(black, well)
    for i in range(-2, 3):
        block(stone, (i * 0.016, drain, h - 0.2325), (0.008, 0.08, 0.003), mode="Solid")
    with at(0, edge - 0.648, h):
        for s in (-1, 1):
            x = s * 0.125
            turn(
                brass,
                x,
                0,
                [(0, 0), (0.038, 0), (0.029, 0.017), (0.018, 0.02), (0.018, 0.116), (0, 0.116)],
                12,
                mode="Solid",
            )
            rod(chalk, (x, 0, 0.113), (x + s * 0.077, 0, 0.132), 0.01, 8, 0.016)
        rod(brass, (-0.125, 0, 0.067), (0.125, 0, 0.067), 0.013, mode="Solid")
        arch = [(0, 0.109 - 0.109 * cos(tau * i / 20), 0.279 + 0.109 * sin(tau * i / 20)) for i in range(11)]
        tube(brass, [(0, 0, 0.062), *arch, (0, 0.218, 0.213)], 0.015, 10, mode="Solid")
        rod(brass, (0, 0.218, 0.19), (0, 0.218, 0.226), 0.026, 12, 0.019, mode="Solid")


def sink_run(w, d, h):
    x = 1.05
    top = h - 0.062
    machine, width = 0.322, 0.613
    bay = machine - width / 2, machine + width / 2
    z = base(w, d, top, basin=(x - 0.415, x + 0.415), dishwasher=bay)
    worktop(w, d, h, (x, d / 2 - 0.2875, 0.83, 0.575))
    splash(w, -d / 2, h, corner=True)
    with at(x):
        doors(0, z, 0.83, h - 0.261)
        sink(d, h)
    # South run owns the blind corner. Return the splash to the west wall.
    with at(w / 2, SPLASH_DEPTH / 2, 0, 90):
        splash(d - SPLASH_DEPTH, 0, h)
    block(pine, (w / 2 - 0.424, z - 0.012, (top + 0.13) / 2), (0.68, 0.024, top - 0.13))
    doors(1.79, z, 0.65, top)
    drawers(-2.39, z, 0.86, top)
    doors(-1.44, z, 1.04, top)
    drawers(-0.455, z, 0.93, top)
    with at(machine, z):
        block(black, (0, -0.152, 0.065), (width, 0.064, 0.13))
        block(black, (0, -0.023, (top + 0.13) / 2), (width, 0.004, top - 0.13))
        block(pine, (0, -0.0105, (top + 0.13) / 2), (0.596, 0.021, top - 0.146))
        pull(0, 0, top - 0.085, 0.414)
    with at(-1.87, -0.103, h):
        herbs()
    with at(-1.5, 0.044, h, 7):
        board()
    with at(0.45, -0.19, h):
        bottle(glaze, 0.175)


def board():
    block(oak, (0, 0, 0.014), (0.446, 0.293, 0.028), 0.009)
    for s in (-1, 1):
        block(walnut, (s * 0.184, 0, 0.029), (0.01, 0.275, 0.003))
    # Scored loaf.
    globe(cedar, (0, 0, 0.088), (0.143, 0.099, 0.074), 14, 6)
    for x in (-0.065, 0, 0.065):
        tube(oak, [(x - 0.021, -0.061, 0.136), (x, 0, 0.163 - 0.12 * abs(x)), (x + 0.021, 0.061, 0.136)], 0.005, 5)


def bottle(mat, height):
    turn(mat, 0, 0, [(0, 0), (0.04, 0), (0.04, height * 0.68), (0.018, height * 0.8), (0.018, height), (0, height)], 12)
    rod(oak, (0, 0, height), (0, 0, height + 0.018), 0.015, 10)


def herbs():
    turn(cedar, 0, 0, [(0, 0), (0.071, 0), (0.098, 0.111), (0.106, 0.111), (0.106, 0.136), (0, 0.136)], 14)
    rod(umber, (0, 0, 0.136), (0, 0, 0.138), 0.095, 14)
    for i in range(11):
        with at(angle=i * 137.5):
            end = 0.07 + 0.021 * (i % 4)
            high = 0.245 + 0.036 * (i % 3)
            rod(leaf, (0, 0, 0.135), (end, 0, high), 0.003, 5)
            for s in (-1, 1):
                globe(leaf if s > 0 else pine, (end - 0.01, s * 0.022, high - 0.008), (0.051, 0.024, 0.012), 6, 3)


def west_run(w, d, h):
    top = h - 0.062
    z = base(w, d, top)
    # Leave 8 mm at the front for the draped linen.
    with at(0, -0.004):
        worktop(w, d - 0.008, h)
    splash(w, -d / 2, h)
    block(pine, (-1.311, z - 0.012, (top + 0.13) / 2), (0.082, 0.024, top - 0.13))
    drawers(-0.849, z, 0.84, top)
    doors(0.012, z, 0.882, top)
    drawers(0.895, z, 0.884, top)
    # Folded linen straddles the stone edge between the door pulls.
    with at(-0.225, d / 2 - 0.007, h):
        block(reed, (0, -0.1235, 0.003), (0.242, 0.261, 0.006))
        block(reed, (0, 0.003, -0.117), (0.242, 0.006, 0.234))
        for x in (-0.094, -0.084, 0.084, 0.094):
            panel(chalk, (x, 0.0065, -0.234), (0.005, 0, 0), (0, 0, 0.24))
            panel(chalk, (x, 0.006, 0.0065), (0.005, 0, 0), (0, -0.26, 0))
    with at(0.969, -0.052, h):
        herbs()
    with at(0.638, -0.132, h):
        bottle(field, 0.279)
    with at(0.504, -0.156, h):
        bottle(copper, 0.217)
    with at(-0.77, 0.024, h, -18):
        kettle()


def kettle():
    turn(
        glaze, 0, 0, [(0, 0), (0.087, 0), (0.119, 0.046), (0.123, 0.093), (0.106, 0.15), (0.068, 0.182), (0, 0.182)], 18
    )
    turn(chalk, 0, 0, [(0, 0.181), (0.079, 0.181), (0.071, 0.192), (0, 0.203)], 16)
    globe(brass, (0, 0, 0.209), (0.019, 0.019, 0.016), 8, 4, mode="Solid")
    tube(walnut, [(0.115 * cos(i * tau / 20), 0, 0.12 + 0.174 * sin(i * tau / 20)) for i in range(11)], 0.012, 8)
    rod(glaze, (0, 0.089, 0.083), (0, 0.19, 0.182), 0.043, 10, 0.02)
    rod(black, (0, 0.19, 0.182), (0, 0.191, 0.183), 0.015, 10)


def induction():
    block(glass, (0, 0, -0.014), (0.9, 0.52, 0.028), mode="Solid")
    with at(0, 0.31):
        block(black, (0, 0, -0.038), (0.9, 0.1, 0.008))
        for s in (-1, 1):
            block(black, (0, s * 0.044, -0.017), (0.9, 0.012, 0.034))
        for x in (-0.444, 0, 0.444):
            block(black, (x, 0, -0.02), (0.012, 0.076, 0.028))
        for z in (-0.019, 0, 0.019):
            block(stone, (0, z, -0.002), (0.9, 0.006, 0.008), mode="Solid")
    for x, z, r in ((-0.254, -0.119, 0.106), (-0.245, 0.118, 0.093), (0.23, 0.108, 0.121), (0.247, -0.135, 0.084)):
        tube(
            stone,
            [(x + r * cos(i * tau / 24), z + r * sin(i * tau / 24), 0.001) for i in range(24)],
            0.002,
            4,
            closed=True,
        )
    for i in range(5):
        block(reed, ((i - 2) * 0.028, -0.207, 0.001), (0.019, 0.006, 0.002))
    with at(0.23, 0.108, 0):
        turn(copper, 0, 0, [(0, 0), (0.111, 0), (0.128, 0.023), (0.132, 0.13), (0.139, 0.14), (0, 0.14)], 20)
        turn(copper, 0, 0, [(0, 0.14), (0.138, 0.14), (0.125, 0.158), (0.073, 0.17), (0, 0.174)], 20)
        rod(brass, (0, 0, 0.17), (0, 0, 0.202), 0.016, 12, 0.03, mode="Solid")
        for s in (-1, 1):
            tube(
                black,
                [
                    (s * 0.117, -0.045, 0.099),
                    (s * 0.173, -0.042, 0.12),
                    (s * 0.173, 0.042, 0.12),
                    (s * 0.117, 0.045, 0.099),
                ],
                0.01,
            )


def fruit():
    turn(
        chalk,
        0,
        0,
        [
            (0, 0),
            (0.099, 0),
            (0.065, 0.024),
            (0.071, 0.039),
            (0.16, 0.068),
            (0.206, 0.125),
            (0.2, 0.132),
            (0.15, 0.081),
            (0.08, 0.06),
            (0, 0.06),
        ],
        20,
    )
    for i in range(7):
        with at(0, 0, 0.116, i * 360 / 7):
            globe((lemon, copper, lemon, leaf)[i % 4], (0.115, 0, 0), (0.052, 0.047, 0.053), 10, 5)
    globe(lemon, (0, 0, 0.121), (0.062, 0.054, 0.063), 10, 5)
    globe(copper, (0.052, -0.037, 0.198), (0.046, 0.046, 0.048), 10, 5)


def inlay(w, z, top, count):
    """Oak stringing set into square-framed island panels."""
    y = (0.13 + top) / 2
    block(field, (0, z - 0.018, y), (w, 0.021, top - 0.13))
    for i in range(count + 1):
        block(pine, ((i / count - 0.5) * (w - 0.076), z, y), (0.076, 0.028, top - 0.13))
    for s in (-1, 1):
        block(pine, (0, z + 0.001, y + s * (top - 0.22) / 2), (w, 0.03, 0.09))
        block(oak, (0, z + 0.017, y + s * 0.193), (w - 0.094, 0.009, 0.015))
    for i in range(count):
        x = ((i + 0.5) / count - 0.5) * (w - 0.076)
        diamond(x, z + 0.01, y, 0.137)
        for s in (-1, 1):
            block(walnut, (x + s * 0.093, z + 0.004, y), (0.033, 0.02, 0.374))


def island(w, d, h):
    top = h - 0.062
    z = base(w, d, top, island=True)
    worktop(w, d, h, (-0.38, -0.13, 0.9, 0.62))
    with at(-0.38, -0.18, h):
        induction()
    with at(0.86, 0.103, h):
        fruit()
    # Gallery side is furniture. The cook works from the opposite side.
    inlay(w - 0.2, z, top, 3)
    post_inset = 0.091
    foot = 0.103
    bank = (w - 2 * post_inset - foot) / 3
    with at(angle=180):
        for i in (-1, 0, 1):
            drawers(i * bank, z, bank, top)
    for s in (-1, 1):
        with at(angle=s * 90):
            inlay(d - 0.206, w / 2 - 0.039, top, 1)
            for t in (-1, 1):
                x = t * (d / 2 - 0.092)
                block(walnut, (x, w / 2 - post_inset, top / 2), (0.094, 0.094, top))
                block(oak, (x, w / 2 - post_inset, 0.115), (foot, foot, 0.036))
                for y in (0.191, top - 0.07):
                    block(brass, (x, w / 2 - 0.04, y), (0.017, 0.011, 0.017), mode="Solid")


def mug(mat):
    turn(
        mat, 0, 0, [(0, 0), (0.035, 0), (0.046, 0.033), (0.047, 0.099), (0.042, 0.099), (0.039, 0.023), (0, 0.019)], 12
    )
    tube(mat, [(0.04 + 0.035 * sin(i * tau / 12), 0, 0.055 + 0.032 * cos(i * tau / 12)) for i in range(7)], 0.007, 6)
    rod(oak, (0, 0, 0.013), (0, 0, 0.019), 0.043, 12)


def jar(mat, height):
    turn(mat, 0, 0, [(0, 0), (0.07, 0), (0.081, 0.021), (0.081, height - 0.022), (0.068, height), (0, height)], 14)
    rod(walnut, (0, 0, height), (0, 0, height + 0.018), 0.077, 14)
    rod(brass, (0, 0, height + 0.018), (0, 0, height + 0.039), 0.014, 8, mode="Solid")


def espresso():
    # Rounded enamel heat exchanger, brew group and slotted drip tray.
    block(black, (0, 0, 0.029), (0.445, 0.407, 0.058), 0.014)
    block(stone, (0, 0.103, 0.061), (0.393, 0.179, 0.011))
    for i in range(11):
        block(black, (i * 0.033 - 0.165, 0.103, 0.068), (0.009, 0.142, 0.004))
    block(glaze, (0, -0.106, 0.246), (0.424, 0.193, 0.409), 0.024)
    block(glaze, (0, 0.035, 0.373), (0.451, 0.293, 0.178), 0.023)
    block(brass, (0, 0.183, 0.373), (0.409, 0.01, 0.122), mode="Solid")
    block(black, (0, -0.009, 0.466), (0.418, 0.321, 0.018))
    for s in (-1, 1):
        x = s * 0.147
        rod(black, (x, 0.184, 0.373), (x, 0.22, 0.373), 0.033)
        rod(walnut, (x, 0.216, 0.373), (x, 0.254, 0.373), 0.024, 12, 0.032)
    rod(black, (0, 0.182, 0.375), (0, 0.2, 0.375), 0.05, 20)
    rod(chalk, (0, 0.2, 0.375), (0, 0.203, 0.375), 0.042, 20)
    beam(black, (0, 0.205, 0.375), (0.023, 0.205, 0.392), 0.005, 0.005)
    rod(brass, (0, 0.108, 0.238), (0, 0.108, 0.289), 0.061, 14, mode="Solid")
    rod(black, (0, 0.108, 0.212), (0, 0.108, 0.239), 0.022)
    rod(walnut, (0.042, 0.134, 0.254), (0.147, 0.244, 0.233), 0.013, 10, 0.022)
    tube(brass, [(-0.149, 0.119, 0.286), (-0.199, 0.167, 0.209), (-0.217, 0.167, 0.126)], 0.008, mode="Solid")
    with at(0, 0.102, 0.07, 11):
        mug(chalk)
    with at(-0.397, -0.034):
        block(black, (0, 0.028, 0.014), (0.186, 0.28, 0.028), 0.008)
        block(stone, (0, -0.019, 0.13), (0.134, 0.157, 0.236), 0.014)
        rod(black, (0, 0, 0.232), (0, 0, 0.287), 0.089, 14)
        rod(umber, (0, 0, 0.287), (0, 0, 0.429), 0.051, 14, 0.094)
        rod(black, (0, 0, 0.429), (0, 0, 0.453), 0.098, 14)
        rod(brass, (0, 0.062, 0.219), (0, 0.126, 0.158), 0.032, 10, mode="Solid")


def coffee(w, d, h):
    counter = 0.94
    top = counter - 0.062
    z = base(w, d, top)
    worktop(w, d, counter)
    bay = (w - 0.168) / 3
    doors(-bay, z, bay, top)
    drawers(0, z, bay, top)
    doors(bay, z, bay, top)

    # Tiled recess, oak shelf nosings and an overhanging walnut cornice.
    back = -d / 2
    block(plaster, (0, back + 0.028, (counter + h) / 2), (w - 0.1, 0.055, h - counter))
    for row in range(6):
        for i in range(18):
            tile = (glaze, reed, glaze, field, pine)[(i * 3 + row * row) % 5]
            panel(tile, ((i - 9) * 0.166, back + 0.057, counter + 0.002 + row * 0.101), (0.162, 0, 0), (0, 0, 0.097))
    block(walnut, (0, back + 0.204, h - 0.028), (w, 0.408, 0.056))
    block(oak, (0, back + 0.194, h - 0.072), (w - 0.046, 0.388, 0.032))
    block(pine, (0, back + 0.106, h - 0.151), (w - 0.14, 0.101, 0.126))
    for x in (-1.12, 0, 1.12):
        diamond(x, back + 0.164, h - 0.151, 0.048)
    for s in (-1, 1):
        x = s * (w / 2 - 0.088)
        block(walnut, (x, back + 0.169, (h - 0.088 + counter) / 2), (0.087, 0.334, h - 0.088 - counter))
        block(oak, (x, back + 0.34, (h - 0.088 + counter) / 2), (0.033, 0.009, h - 0.088 - counter))
    daily = 1.59
    for shelf in (daily, 2.036):
        block(walnut, (0, back + 0.19, shelf - 0.027), (w - 0.264, 0.276, 0.054))
        block(oak, (0, back + 0.334, shelf - 0.019), (w - 0.264, 0.012, 0.027))
        for s in (-1, 1):
            with at(s * 1.33, back + 0.083, shelf, 90):
                beam(walnut, (0, 0, -0.233), (0.195, 0, -0.045), 0.045, 0.058)
    area((0, back + 0.26, daily - 0.071), (0, 0.05, counter), 14, 1.98, length=0.065)
    with at(-0.52, 0.018, counter):
        espresso()
    for i, mat in enumerate((glaze, chalk, copper, glaze, chalk)):
        with at(-1.086 + i * 0.19, back + 0.195, daily, i * 13 - 26):
            mug(mat)
    for i, mat in enumerate((glaze, chalk, glaze)):
        with at(0.467 + 0.245 * i, back + 0.201, daily):
            jar(mat, 0.187 + 0.041 * (i % 2))
    for x, mat, height in ((-1.04, chalk, 0.209), (-0.814, glaze, 0.163), (0.84, copper, 0.192), (1.045, chalk, 0.241)):
        with at(x, back + 0.192, 2.036):
            jar(mat, height)
    with at(-0.066, back + 0.196, 2.036):
        kettle()
    with at(1.093, 0.022, counter):
        herbs()
    with at(0.412, -0.061, counter):
        jar(chalk, 0.211)
    with at(0.184, 0.014, counter, 36):
        mug(glaze)


def kitchen(name, w, d, h):
    {"Pantry": pantry, "West counter": west_run, "Sink counter": sink_run, "Cook island": island, "Coffee bar": coffee}[
        name
    ](w, d, h)
