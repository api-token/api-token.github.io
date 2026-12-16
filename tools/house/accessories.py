"""Small pieces turned, bound and cast for the house."""

from math import cos, sin, tau
from random import Random

from decor import gilt, honey, linen, rust, velvet
from geometry import (
    area,
    at,
    black,
    block,
    brass,
    cedar,
    finish,
    globe,
    hinges,
    pine,
    plaster,
    point,
    reed,
    rod,
    tube,
    turn,
    umber,
    walnut,
)
from lighting import amber, hoop, milk, pin, silk

leather = finish("Cordovan binding", "642331")
indigo = finish("Indigo cloth", "324163")
malachite = finish("Glazed malachite", "21777a", rough=0.26)
bookcloth = (rust, leather, indigo, honey, pine, velvet, umber, reed, cedar)
rng = Random(236)


def lamp(x, z, y, scale=1, glaze=malachite):
    """Tapered silk shade and a glazed stoneware base."""
    with at(x, z, y):
        s = scale
        turn(
            glaze,
            0,
            0,
            [
                (r * s, h * s)
                for r, h in (
                    (0, 0),
                    (0.102, 0),
                    (0.106, 0.023),
                    (0.095, 0.04),
                    (0.132, 0.092),
                    (0.136, 0.155),
                    (0.118, 0.197),
                    (0.056, 0.26),
                    (0.052, 0.293),
                    (0.062, 0.304),
                    (0.062, 0.317),
                    (0, 0.317),
                )
            ],
        )
        hoop(0, 0, 0.122 * s, 0.135 * s, 0.005, 18)
        pin((0, 0, 0.31 * s), (0, 0, 0.67 * s), 0.024 * s)
        pin((0, 0, 0.304 * s), (0, 0, 0.34 * s), 0.067 * s, 0.034 * s)
        pin((0, 0, 0.395 * s), (0, 0, 0.452 * s), 0.031 * s, 0.042 * s)
        globe(milk, (0, 0, 0.503 * s), (0.057 * s, 0.057 * s, 0.071 * s), 14, 8, mode="Solid")
        pin((0, 0, 0.602 * s), (0, 0, 0.628 * s), 0.034 * s)
        for i in range(3):
            a = i * tau / 3
            u, v = s * cos(a), s * sin(a)
            pin((0.029 * u, 0.029 * v, 0.615 * s), (0.143 * u, 0.143 * v, 0.633 * s), 0.005 * s)
        globe(brass, (0, 0, 0.676 * s), (0.022 * s, 0.022 * s, 0.029 * s), 10, 5, mode="Solid")
        turn(silk, 0, 0, [(0.243 * s, 0.364 * s), (0.143 * s, 0.632 * s)], 32, mode="Solid")
        for r, h in [(0.243, 0.365), (0.143, 0.633)]:
            hoop(0, 0, h * s, r * s, 0.007, 24)
        area((0, 0, 0.345 * s), (0, 0, 0), 19 * s, 0.35 * s, amber)
        area((0, 0, 0.646 * s), (0, 0, 1.92), 34 * s, 0.28 * s, amber)


def books(x, z, h, count, width=0.295):
    """Closed volumes. Stagger the open edges and expose a round spine."""
    for i in range(count):
        with at(x, z, h, rng.uniform(-12, 12)):
            color = rng.choice(bookcloth)
            w = width * rng.uniform(0.87, 1.03)
            d = w * 0.714
            t = rng.uniform(0.032, 0.059)
            for y in [0.003, t - 0.003]:
                block(color, (0, 0, y), (w, d, 0.006), mode="Soft")
            block(plaster, (0, 0, t / 2), (w - 0.011, d - 0.012, t - 0.012), mode="Soft")
            rod(color, (-w / 2, d / 2 - 0.008, t / 2), (w / 2, d / 2 - 0.008, t / 2), t / 2, 8)
            h += t
    return h


def vase(x, z, y, h, mat):
    with at(x, z, y):
        turn(
            mat,
            0,
            0,
            [
                (r * h, a * h)
                for r, a in (
                    (0, 0),
                    (0.19, 0),
                    (0.2, 0.055),
                    (0.295, 0.21),
                    (0.32, 0.358),
                    (0.295, 0.522),
                    (0.16, 0.74),
                    (0.143, 0.905),
                    (0.17, 0.953),
                    (0.17, 1),
                    (0.138, 1),
                    (0.122, 0.912),
                    (0.117, 0.79),
                    (0, 0.76),
                )
            ],
            18,
        )
        for a in [0.32, 0.38]:
            turn(gilt, 0, 0, [(0.321 * h, a * h), (0.321 * h, (a + 0.025) * h)], 18)


def bowl(x, z, y, r, mat):
    with at(x, z, y):
        turn(
            mat,
            0,
            0,
            [
                (0, 0),
                (0.4 * r, 0),
                (0.4 * r, 0.12 * r),
                (0.76 * r, 0.27 * r),
                (0.99 * r, 0.51 * r),
                (r, 0.64 * r),
                (0.94 * r, 0.64 * r),
                (0.905 * r, 0.54 * r),
                (0.65 * r, 0.323 * r),
                (0, 0.22 * r),
            ],
            24,
        )
        hoop(0, 0, 0.64 * r, 0.98 * r, 0.006, 24)


def clock(x, z, y, angle):
    """Hand-painted dial, lacquered bezel and brass pendulum."""
    with at(x, z, y, angle, "Regulator"):
        block(walnut, (0, 0.07, -0.17), (0.519, 0.14, 0.81))
        block(umber, (0, 0.145, -0.31), (0.392, 0.023, 0.43))
        with at(name="ClockPendulum"):
            hinges["ClockPendulum"] = point((0, 0.175, 0))
            pin((0, 0.175, 0), (0, 0.175, -0.422), 0.012)
            pin((0, 0.16, -0.41), (0, 0.19, -0.41), 0.081)
        for r, mat, depth in [(0.35, walnut, 0.194), (0.307, brass, 0.208), (0.284, plaster, 0.217)]:
            rod(mat, (0, depth - 0.038, 0), (0, depth, 0), r, 40, mode="Solid")
        for i in range(12):
            a = tau * i / 12
            rod(umber, (0.222 * sin(a), 0.22, 0.222 * cos(a)), (0.26 * sin(a), 0.22, 0.26 * cos(a)), 0.008, 6)
        for name, depth, length, radius, turns in [
            ("ClockHour", 0.234, 0.136, 0.016, (10 + 8 / 60) / 12),
            ("ClockMinute", 0.262, 0.197, 0.011, 8 / 60),
        ]:
            with at(name=name):
                hinges[name] = point((0, depth, 0))
                tip = (length * sin(tau * turns), depth, length * cos(tau * turns))
                rod(black, (0, depth, 0), tip, radius, 8, mode="Solid")
        pin((0, 0.21, 0), (0, 0.28, 0), 0.022)


def orrery():
    """A brass orbital model for the atlas drawers."""
    turn(umber, 0, 0, [(0, 0), (0.218, 0), (0.206, 0.036), (0.166, 0.068), (0.153, 0.073), (0, 0.073)])
    pin((0, 0, 0.068), (0, 0, 0.31), 0.069, 0.03)
    globe(honey, (0, 0, 0.365), (0.065,) * 3, 14, 8)
    planets = [rust, linen, malachite, leather]
    inner, outer = 0.095, 0.209
    spacing = (outer - inner) / (len(planets) - 1)
    for i, mat in enumerate(planets):
        r = inner + i * spacing
        a = 2.38 * i + 0.31

        def orbit(t):
            return r * cos(t), r * sin(t), 0.36 + 0.13 * r * sin(2 * a + t)

        tube(brass, [orbit(j * tau / 32) for j in range(32)], 0.006, 5, mode="Solid", closed=True)
        pin((0, 0, 0.335), orbit(a), 0.009)
        globe(mat, orbit(a), (0.014 + i * 0.004,) * 3, 10, 6)


def turntable():
    """Belt drive deck with an LP, tone arm and cueing lever."""
    for x in [-0.2, 0.2]:
        for z in [-0.161, 0.161]:
            rod(black, (x, z, 0), (x, z, 0.027), 0.029, 10, mode="Solid")
    block(cedar, (0, 0, 0.065), (0.527, 0.433, 0.079))
    block(black, (0, 0, 0.108), (0.509, 0.416, 0.014), mode="Solid")
    platter, vinyl = 0.133, 0.135
    for mat, r, bottom, top in [
        (brass, 0.158, 0.115, platter),
        (black, 0.1525, platter, vinyl),
        (rust, 0.05, vinyl, vinyl + 0.0006),
        (brass, 0.0036, vinyl, 0.15),
    ]:
        rod(mat, (-0.043, 0, bottom), (-0.043, 0, top), r, 44, mode="Solid")
    pin((0.193, -0.151, 0.109), (0.193, -0.151, 0.183), 0.039)
    tube(
        brass,
        [
            (0.194, -0.217, 0.176),
            (0.193, -0.154, 0.176),
            (0.138, 0.05, 0.17),
            (0.106, 0.084, 0.159),
            (0.067, 0.09, 0.154),
        ],
        0.009,
        8,
        mode="Solid",
    )
    block(black, (0.07, 0.09, 0.154), (0.046, 0.022, 0.022), mode="Solid")
    pin((0.057, 0.09, vinyl), (0.057, 0.09, 0.144), 0.0006, 0.002)
    for x in [0.149, 0.219]:
        pin((x, 0.156, 0.114), (x, 0.156, 0.13), 0.021)
