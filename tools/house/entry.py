"""Storage and soft edges by the front door."""

from math import cos, pi, sin

from cabinetry import cabinet
from decor import honey, linen, rust, velvet
from geometry import at, block, brass, cedar, globe, oak, pine, rod, tube, turn, umber, walnut
from lighting import hoop, pin
from scarves import PEG_BASE, PEG_RADIUS, PEG_TIP, drape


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


def hall_tree(w, d, h):
    cabinet(w, d, 0.416, "11111")
    post = w / 2 - 0.08
    post_width = 0.109
    clear = 2 * post - post_width
    block(velvet, (0, 0.081, 0.45), (clear - 0.03, 0.42, 0.068), 0.031)
    block(umber, (0, -0.219, 1.454), (w - 0.124, 0.124, 2.12))
    for i in range(15):
        step = (w - 0.169) / 15
        block(walnut if i % 2 else cedar, ((i - 7) * step, -0.156, 1.43), (step - 0.008, 0.019, 2.023))
    for x in (-post, post):
        block(walnut, (x, -0.109, 1.47), (post_width, 0.27, h - 0.418))
        block(oak, (x, 0.028, 1.47), (0.068, 0.012, h - 0.469))
    for y in (0.565, 1.885, 2.183):
        block(walnut, (0, -0.105, y), (w - 0.203, 0.102, 0.132))
    pegs = []
    for i in range(6):
        x = (i - 2.5) * 0.519
        pin((x, *PEG_BASE), (x, *PEG_TIP), PEG_RADIUS)
        globe(brass, (x, 0.1, 1.983), (0.043, 0.043, 0.043), 10, 5, mode="Solid")
        if i in (1, 4):
            pegs.append(x)
    drape(pegs)
    block(oak, (0, 0.064, 2.275), (clear, 0.42, 0.052))
    block(walnut, (0, -0.071, h - 0.049), (w, d - 0.193, 0.096))
    # Seasonal bins above the five everyday drawers. Bake the linen on the
    # light atlas so the weave casts shadows between the front corners.
    for i in range(4):
        with at((i - 1.5) * clear / 4, 0.055, 2.39):
            block(linen, (0, 0, 0), (0.669, 0.365, 0.178))
            for j in range(-2, 3):
                block(honey, (0, 0.185, j * 0.032), (0.647, 0.006, 0.012), mode="Soft")
            block(umber, (0, 0.196, 0), (0.162, 0.025, 0.052), 0.012)
            block(oak, (0, 0.208, 0), (0.136, 0.007, 0.036), mode="Soft")
