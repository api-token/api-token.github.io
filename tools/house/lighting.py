"""Spun brass and opaline glass. Area lights are baked into the web model."""

from math import copysign, cos, sin, tau

from geometry import (
    area,
    at,
    block,
    brass,
    finish,
    globe,
    lights,
    oak,
    pine,
    point,
    rod,
    tube,
    turn,
    walnut,
)

from layout import ISLAND_CENTER, TABLE_CENTER
from plan import GALLERY_WALL, PORCH, ROOMS, room_at
from shell import EAVES, RIDGE

amber = (1, 0.53, 0.25)
warm = (1, 0.65, 0.40)
milk = finish("Opaline glass", "ffc788", rough=0.34, emit=1.6)
silk = finish("Lamp silk", "f9bf78", emit=0.96)


def pin(a, b, r, top=None):
    rod(brass, a, b, r, 12, top, mode="Solid")


def bulb(x, z, y, radius, stretch=1):
    globe(milk, (x, z, y), (radius, radius, radius * stretch), 16, 9, mode="Solid")
    p = point((x, z, y))
    lights.extend([p.x, p.z, -p.y, radius])


def hoop(x, z, y, r, wire, count=36):
    tube(
        brass,
        [(x + r * cos(tau * i / count), z + r * sin(tau * i / count), y) for i in range(count)],
        wire,
        6,
        mode="Solid",
        closed=True,
    )


def pitched_canopy(size):
    x = point((0, 0, 0)).x
    pitch = copysign((RIDGE - EAVES) / 6, x)
    top = RIDGE - x * pitch
    pin((-0.066 * pitch, 0, top - 0.066), (0, 0, top), size * 0.5, size)
    globe(brass, (0, 0, top - 0.072), (0.034, 0.034, 0.034), mode="Solid")
    return top


def canopy(y, top, size):
    if top is None:
        top = pitched_canopy(size)
    else:
        pin((0, 0, top - 0.066), (0, 0, top + 0.004), size * 0.5, size)
    pin((0, 0, y), (0, 0, top - 0.057), 0.016)
    pin((0, 0, y - 0.036), (0, 0, y + 0.116), 0.093, 0.052)
    return top


def chandelier():
    # Two concentric tiers on a central stem. The long stays land on the
    # upper rim, with scalloped brackets supporting the lower tier.
    y = 3.88
    canopy(y, None, 0.16)
    for r, h, n in [(1.24, y, 10), (0.64, y + 0.68, 5)]:
        for offset in [-0.04, 0.04]:
            hoop(0, 0, h + offset, r, 0.022, 60)
        for i in range(n):
            a = tau * i / n
            x, z = r * cos(a), r * sin(a)
            bulb(x, z, h - 0.235, 0.171, 1.12)
            pin((x, z, h - 0.079), (x, z, h + 0.078), 0.11, 0.043)
            pin((x, z, h - 0.444), (x, z, h - 0.389), 0.033, 0.071)
            if i % 2 == 0 or n == 5:
                pin((x, z, h + 0.059), (0, 0, 5.47), 0.014)
            if n == 10:
                tube(
                    brass,
                    [
                        (r * cos(a + t * tau / n), r * sin(a + t * tau / n), h + 0.05 + 0.13 * sin(t * tau / 2))
                        for t in [0, 0.2, 0.4, 0.6, 0.8, 1]
                    ],
                    0.011,
                    5,
                    mode="Solid",
                )
    turn(
        brass,
        0,
        0,
        [(0, 3.18), (0.068, 3.27), (0.048, 3.39), (0.147, 3.46), (0.068, 3.81), (0.08, 3.89), (0.043, 4.62)],
        18,
        mode="Solid",
    )
    pin((0, 0, 3.71), (0, 0, 3.85), 0.145)
    for i in range(5):
        a = i * tau / 5
        pin((0, 0, 3.75), (1.24 * cos(a), 1.24 * sin(a), y), 0.021)
    area((0, 0, 3.11), (0, 0, 0), 365, 2.6, warm)
    area((0, 0, 4.86), (0, 0, 6), 284, 2.5, amber)


def pendant(x, z, y, r, watts, *, top=3.64, shade=pine):
    with at(x, z, name=room_at(x, z) + " pendants"):
        canopy(y + 0.22 * r, top, 0.14)
        turn(
            shade,
            0,
            0,
            [
                (r, y - 0.1 * r),
                (r, y),
                (0.91 * r, y + 0.1 * r),
                (0.32 * r, y + 0.48 * r),
                (0.29 * r, y + 0.64 * r),
                (0, y + 0.65 * r),
            ],
            24,
        )
        hoop(0, 0, y - 0.06 * r, r, 0.014)
        pin((0, 0, y + 0.55 * r), (0, 0, y + 0.78 * r), 0.27 * r, 0.19 * r)
        bulb(0, 0, y - 0.08 * r, 0.76 * r, 0.58)
        area((0, 0, y - 0.56 * r), (0, 0, 0), watts, 1.73 * r, warm)
        area((0, 0, y + 0.86 * r), (0, 0, top + 0.25), watts * 0.39, r, amber)


def lantern(x, z, y=2.79, top=3.64, r=0.33, watts=109):
    with at(x, z, name=room_at(x, z) + " lanterns"):
        top = canopy(y + r * 0.87, top, 0.09 if top is None else 0.19)
        bulb(0, 0, y, r, 1.03)
        pin((0, 0, y + r * 0.89), (0, 0, y + r * 1.04), r * 0.5, r * 0.39)
        pin((0, 0, y - r * 1.22), (0, 0, y - r * 0.94), 0.038, r * 0.375)
        for i in range(8):
            a = i * tau / 8
            tube(
                brass,
                [
                    (r * cos(a) * cos(t), r * sin(a) * cos(t), y + 1.03 * r * sin(t))
                    for t in [-1.26 + j * 0.252 for j in range(11)]
                ],
                0.011,
                5,
                mode="Solid",
            )
        hoop(0, 0, y, r, 0.017)
        area((0, 0, y - 1.28 * r), (0, 0, 0), watts, r * 2, warm)
        area((0, 0, y + 1.07 * r), (0, 0, top + 0.3), watts * 0.43, r * 1.36, amber)


def sconce(x, z, angle=0, y=2.32):
    with at(x, z, y, angle, room_at(x, z) + " sconces"):
        block(walnut, (0, 0.028, 0), (0.22, 0.066, 0.55))
        block(oak, (0, 0.065, 0), (0.174, 0.022, 0.48))
        pin((0, 0.067, -0.16), (0, 0.344, -0.16), 0.024)
        pin((0, 0.316, -0.21), (0, 0.316, -0.08), 0.044, 0.085)
        bulb(0, 0.316, 0.075, 0.146, 1.38)
        pin((0, 0.316, 0.242), (0, 0.316, 0.274), 0.089, 0.061)
        for h in (-0.26, 0.32):
            area((0, 0.30, h), (0, 0, h * 2.1), 16, 0.23, amber)
        area((0, 0.47, 0.06), (0, 1.75, -0.14), 21, 0.33, amber)


def lighting():
    with at(-2.09, 12.94, name="Orbits"):
        chandelier()
    for x in (-5.58, 5.58):
        for z in (8.09, 12.91, 17.42):
            if x < 0 and z == 12.91:  # Flue
                continue
            area((x, z, 3.82), (x * 0.71, z, 5.08), 88, 0.31, amber, 2.25)
    for x in (-2.14, 2.14):
        sconce(x, 6.08, y=2.45)
    lantern(3.47, 8.44, 3.18, None, 0.36, 148)
    lantern(3.56, 17.23, 3.13, None, 0.36, 127)
    entry_x = (PORCH[0] + PORCH[2]) / 2
    lantern(entry_x, (PORCH[1] + PORCH[3]) / 2, 2.84, 3.43, 0.232, 64)
    gallery_x = (GALLERY_WALL + ROOMS["Entry gallery"][2]) / 2
    for z in (11.96, 14.85, 17.94):
        lantern(gallery_x, z, r=0.29, watts=119)
    for z in (11.11, 15.35):
        sconce(-6.08, z, 90)
    sconce(GALLERY_WALL + 0.08, 17.21, -90)
    lantern(-8.1, 8.1, r=0.29, watts=142)
    x, z = ISLAND_CENTER
    for offset in (-0.94, 0, 0.94):
        pendant(x + offset, z, 2.04, 0.325, 54)
    x, z = TABLE_CENTER
    for offset in (-1.12, 0, 1.12):
        pendant(x + offset, z, 1.98, 0.385, 37, shade=walnut)
    for x, z in [(-15.65, 11.82), (-12.28, 11.6), (-15.31, 16.43), (-11.86, 16.03), (-15.25, 8.1), (-11.35, 8.1)]:
        area((x, z, 3.23), (x, z, 0), 96, 1.35, warm)
    lantern(-15.6, -1.43, 2.89, r=0.393, watts=128)
    lantern(-8.71, -0.53, 2.89, r=0.36, watts=119)
    lantern(-11.4, 3.55, 2.82, r=0.246, watts=92)
    area((-11.42, 3.06, 2.48), (-11.4, 1.28, 2.25), 36, 1.18, warm)
    area((-8.04, 13.25, 2.83), (-6.48, 13.25, 1.47), 51, 1.38, warm)
    lantern(-7.81, 2.15, 2.93, r=0.24, watts=83)
    lantern(-7.65, 5.01, 2.9, r=0.226, watts=69)
    lantern(-16.19, 3.77, 2.89, r=0.293, watts=111)
    for x, z in [(-14.75, 2.47), (-8.58, 4.91), (-7.39, 2.46), (-17.02, 2.04)]:
        area((x, z, 3.22), (x, z - 0.29, 0.64), 48, 0.89, warm)
