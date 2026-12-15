"""Storage and soft edges by the front door."""

from math import cos, pi, sin

from cabinetry import cabinet
from decor import honey, linen, rust, velvet
from geometry import at, block, brass, cedar, globe, mesh, oak, pine, point, rod, tube, turn, umber, walnut
from lighting import hoop, pin


def umbrellas():
    turn(
        velvet,
        0,
        0,
        [
            (0, 0),
            (0.165, 0),
            (0.17, 0.032),
            (0.185, 0.42),
            (0.195, 0.453),
            (0.199, 0.48),
            (0.176, 0.48),
            (0.17, 0.463),
            (0.151, 0.091),
            (0, 0.091),
        ],
        20,
    )
    for y, r in [(0.04, 0.171), (0.434, 0.19), (0.47, 0.197)]:
        hoop(0, 0, y, r, 0.009, 20)
    for x, z, h, mat, a in [(-0.064, -0.056, 0.993, rust, 184), (0.063, 0.034, 0.887, pine, -23)]:
        with at(x, z, 0, a):
            rod(umber, (0, 0, 0.09), (0, 0, h - 0.056), 0.014, 10)
            turn(mat, 0, 0, [(0.024, 0.256), (0.064, h - 0.259), (0.078, h - 0.157), (0.021, h - 0.153)], 12)
            rod(honey, (0, 0, h - 0.266), (0, 0, h - 0.238), 0.067, 12)
            tube(
                walnut,
                [(0.051 - 0.051 * cos(pi * i / 10), 0, h - 0.066 + 0.051 * sin(pi * i / 10)) for i in range(11)]
                + [(0.102, 0, h - 0.113)],
                0.016,
                8,
            )


def scarf(mat):
    # A loop passing over a brass peg, with two unequal tails.
    bm, index = mesh("Soft", mat)
    for s in (-1, 1):
        prev = None
        for j in range(17):
            t = j / 16
            y = 1.994 - (1.141 + s * 0.091) * t
            row, fringe = [], []
            for i in range(9):
                u = i / 8
                x = s * (0.027 + 0.091 * t**0.38) + (0.056 + 0.134 * t**0.42) * (u - 0.5)
                z = -0.011 + 0.023 * sin(4 * pi * u + 0.9 * t) + 0.016 * cos(8 * t + s) - 0.079 * t**0.51
                p = x, z, y + 0.02 * cos(u * pi)
                row.append(bm.verts.new(point(p)))
                fringe.append(p)
            if prev:
                for i in range(1, len(row)):
                    f = bm.faces.new((row[i - 1], row[i], prev[i], prev[i - 1]))
                    f.smooth, f.material_index = True, index
            prev = row
        for x, z, y in fringe:
            rod(linen, (x, z, y), (x, z, y - 0.063), 0.003, 4, 0.004)


def hall_tree(w, d, h):
    cabinet(w, d, 0.416, "11111")
    block(velvet, (0, 0.058, 0.448), (w - 0.172, d - 0.191, 0.068), 0.031)
    block(umber, (0, -0.219, 1.454), (w - 0.124, 0.124, 2.12))
    for i in range(15):
        step = (w - 0.169) / 15
        block(walnut if i % 2 else cedar, ((i - 7) * step, -0.156, 1.43), (step - 0.008, 0.019, 2.023))
    for x in (-w / 2 + 0.08, w / 2 - 0.08):
        block(walnut, (x, -0.109, 1.47), (0.109, 0.27, h - 0.418))
        block(oak, (x, 0.028, 1.47), (0.068, 0.012, h - 0.469))
    for y in (0.565, 1.885, 2.26):
        block(walnut, (0, -0.105, y), (w - 0.203, 0.102, 0.132))
    for i in range(6):
        x = (i - 2.5) * 0.519
        pin((x, -0.058, 1.88), (x, 0.096, 1.982), 0.018)
        globe(brass, (x, 0.1, 1.983), (0.043, 0.043, 0.043), 10, 5, mode="Solid")
        if i in (1, 4):
            with at(x, 0.101):
                scarf(rust if i == 1 else velvet)
    block(oak, (0, -0.008, 2.275), (w - 0.094, 0.563, 0.052))
    block(walnut, (0, -0.071, h - 0.049), (w, d - 0.193, 0.096))
    # Woven storage bins, with oval label pulls.
    for i in range(4):
        x = (i - 1.5) * 0.762
        block(linen, (x, -0.004, 2.39), (0.669, 0.365, 0.177), 0.016)
        for j in range(5):
            block(honey, (x, 0.179, 2.32 + j * 0.034), (0.647, 0.011, 0.016), mode="Soft")
        block(umber, (x, 0.192, 2.39), (0.162, 0.025, 0.052), 0.012)
        block(oak, (x, 0.204, 2.39), (0.136, 0.007, 0.036), mode="Soft")
