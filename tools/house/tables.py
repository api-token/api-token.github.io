"""Writing and occasional tables, with lamps, books and tea for two."""

from math import cos, pi, sin

from accessories import books, lamp, malachite, vase
from botanical import greenery
from cabinetry import leaf
from decor import linen, rust, velvet
from dining import chair, oval_top
from geometry import (
    at,
    black,
    block,
    cedar,
    chalk,
    globe,
    oak,
    pine,
    rod,
    stone,
    tube,
    turn,
    umber,
    walnut,
)
from lighting import hoop, pin


def pedestal(w, d, h):
    r = min(w, d) * 0.286
    for x in (-w * 0.255, w * 0.255):
        turn(
            walnut,
            x,
            0,
            [
                (r * a, (h - 0.059) * y)
                for a, y in (
                    (0, 0),
                    (0.87, 0),
                    (1, 0.046),
                    (0.98, 0.108),
                    (0.743, 0.144),
                    (0.673, 0.195),
                    (0.48, 0.239),
                    (0.36, 0.34),
                    (0.29, 0.54),
                    (0.31, 0.66),
                    (0.4, 0.716),
                    (0.39, 0.789),
                    (0.33, 0.817),
                    (0.37, 0.927),
                    (0.65, 0.97),
                    (0.65, 1),
                    (0, 1),
                )
            ],
            24,
        )
        for a, y in [(0.974, 0.072), (0.351, 0.357), (0.396, 0.742)]:
            hoop(x, 0, (h - 0.059) * y, r * a, 0.006, 24)
    oval_top(w, d, h)


def console(w, d, h, desk=False):
    top = h - 0.051
    for s in (-1, 1):
        x = s * (w / 2 - 0.097)
        for sign in (-1, 1):
            z = sign * (d / 2 - 0.094)
            block(walnut, (x, z, top / 2), (0.079, 0.076, top))
            block(oak, (x, z, 0.07), (0.087, 0.083, 0.053))
            block(umber, (x, z, 0.565), (0.09, 0.083, 0.033))
        block(cedar, (x, 0, 0.179), (0.053, d - 0.144, 0.065))
        block(cedar, (x, 0, top - 0.073), (0.058, d - 0.14, 0.146))
    if desk:
        opening = 0.74
        width = (w - 0.284 - opening) / 2
        for s in (-1, 1):
            x = s * (opening + width) / 2
            block(umber, (x + s * 0.015, 0, top - 0.075), (width + 0.03, d - 0.244, 0.15))
            leaf(x, d / 2 - 0.123, top - 0.076, width, 0.153, cedar)
        block(walnut, (0, -d / 2 + 0.092, 0.221), (w - 0.192, 0.042, 0.087))
    else:
        block(umber, (0, 0, top - 0.075), (w - 0.225, d - 0.244, 0.15))
        count = 3 if w > 1 else 1
        width = (w - 0.284) / count
        for i in range(count):
            leaf((i - (count - 1) / 2) * width, d / 2 - 0.123, top - 0.076, width, 0.153, cedar)
        block(cedar, (0, 0, 0.207), (w - 0.162, d - 0.173, 0.035))
    block(oak, (0, 0, h - 0.048), (w - 0.044, d - 0.02, 0.017))
    block(walnut, (0, 0, h - 0.021), (w, d, 0.042))


def tea():
    # Shallow red lacquer tray, two cups, and a pot with a swept handle.
    turn(
        rust,
        0,
        0,
        [(0, 0), (0.333, 0), (0.351, 0.024), (0.351, 0.038), (0.341, 0.038), (0.322, 0.018), (0, 0.018)],
        32,
        stretch=0.79,
    )
    with at(-0.104, -0.04, 0.018):
        turn(
            malachite,
            0,
            0,
            [
                (0, 0),
                (0.065, 0),
                (0.073, 0.018),
                (0.099, 0.034),
                (0.111, 0.081),
                (0.106, 0.122),
                (0.077, 0.157),
                (0.066, 0.163),
                (0.063, 0.175),
                (0, 0.175),
            ],
        )
        turn(chalk, 0, 0, [(0.074, 0.163), (0.067, 0.18), (0.041, 0.192), (0, 0.195)])
        globe(velvet, (0, 0, 0.203), (0.023, 0.016, 0.018), 10, 5)
        tube(umber, [(0, 0.124 * cos(i * pi / 16), 0.114 + 0.162 * sin(i * pi / 16)) for i in range(17)], 0.011, 7)
        for z in [-0.11, 0.11]:
            rod(malachite, (0, z * 0.75, 0.111), (0, z * 1.2, 0.111), 0.019, 10)
        rod(malachite, (0.063, 0, 0.066), (0.156, 0, 0.162), 0.042, 12, 0.014)
        rod(velvet, (0.152, 0, 0.16), (0.158, 0, 0.164), 0.013, 12)
    for z in [-0.109, 0.093]:
        x = 0.134
        turn(
            chalk,
            x,
            z,
            [(0, 0.018), (0.041, 0.018), (0.043, 0.032), (0.061, 0.088), (0.056, 0.088), (0.05, 0.079), (0, 0.046)],
            14,
        )
        rod(umber, (x, z, 0.065), (x, z, 0.075), 0.051, 14)


def writing_top(h):
    block(velvet, (0, 0.033, h + 0.006), (0.797, 0.482, 0.012), 0.006)
    with at(-0.027, 0.06, h + 0.012, -4):
        block(rust, (0, 0, 0.004), (0.41, 0.271, 0.008), 0.004)
        for s in (-1, 1):
            block(linen, (s * 0.098, 0, 0.015), (0.19, 0.253, 0.016), 0.007)
            block(chalk, (s * 0.098, 0, 0.024), (0.191, 0.254, 0.004), mode="Soft")
            for i in range(9):
                block(
                    stone,
                    (s * 0.098, 0.09 - i * 0.021, 0.027),
                    (0.116 + 0.016 * sin(3.24 * i + s), 0.002, 0.001),
                    mode="Soft",
                )
        rod(black, (0.162, 0.132, 0.03), (0.191, -0.046, 0.03), 0.007, 9, mode="Solid")
        pin((0.191, -0.046, 0.03), (0.194, -0.066, 0.03), 0.007, 0.001)
    books(-0.575, -0.085, h, 3, 0.297)
    lamp(0.559, -0.14, h, 0.747, pine)
    with at(-0.637, 0.196, h):
        greenery(0.255, 4)


def tables(name, w, d, h):
    if name == "Desk chair":
        chair(w, d, h)
        for s in [-1, 1]:
            x = (w / 2 - 0.043) * s
            block(walnut, (x, 0.148, 0.543), (0.043, 0.042, 0.254))
            block(cedar, (x, -0.023, 0.676), (0.062, 0.431, 0.046), 0.016)
    elif name == "Writing desk":
        console(w, d, h, True)
        writing_top(h)
    elif name == "Sofa table":
        console(w, d, h)
        for x in [-1.174, 1.174]:
            vase(x, -0.009, h, 0.375, malachite)
        books(-0.617, 0, h, 3, 0.321)
        books(-0.235, -0.006, h, 2, 0.294)
        with at(0.485, 0, h):
            greenery(0.425, 9)
        for x, n in [(-0.894, 3), (0.684, 2), (0.991, 4)]:
            books(x, 0, 0.224, n, 0.249)
    elif name == "Hall console":
        console(w, d, h)
        with at(0, 0, h):
            greenery(0.351, 3)
    elif name == "Tea table":
        pedestal(w, d, h)
        with at(-0.133, 0.062, h):
            tea()
        books(0.5, -0.049, h, 2, 0.347)
        with at(-0.651, 0, h):
            greenery(0.279, 5)
    elif name.endswith(" lamp"):
        r = w / 2
        turn(
            walnut,
            0,
            0,
            [
                (0, 0),
                (r * 0.69, 0),
                (r * 0.75, 0.043),
                (0.092, 0.084),
                (0.06, h * 0.462),
                (0.07, h * 0.693),
                (0.12, h - 0.056),
                (r, h - 0.047),
                (r, h),
                (0, h),
            ],
            24,
        )
        hoop(0, 0, h - 0.026, r, 0.006, 24)
        lamp(0, 0, h, 1.196, rust if name == "Reading lamp" else malachite)
    else:
        raise ValueError(name)
