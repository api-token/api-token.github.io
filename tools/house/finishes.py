"""Original screen prints and wool rugs for the house. Run with Python and Pillow."""

from math import cos, sin, tau
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw

from prints import (
    ASPEN,
    MEADOW,
    PHASES,
    POND,
    RIDGE,
    SIZE,
    BLOOM,
    CEDARS,
    CRANE,
    KILIM,
    MORNING,
    RUG,
    RUNNER,
    SIERRA,
    STARS,
)

dest = Path(__file__).resolve().parents[2] / "public/models"
rng = Random(43)
pixels = np.random.default_rng(135)
atlas = Image.new("RGB", SIZE, "white")
atlas.paste(Image.open(dest / "finishes.webp").crop((0, 0, 2048, 512)))

ink = "#172d36"
jade = "#206465"
mist = "#8cb2a3"
paper = "#f4dfb4"
gold = "#e4a14b"
brick = "#ad4730"
red = "#802f2c"
slate = "#385464"


def sheet(rect, color):
    global image, draw, w, h
    _, _, w, h = rect
    image = Image.new("RGB", (w, h), color)
    draw = ImageDraw.Draw(image)


def paste(rect, wool=False):
    texture = pixels.normal(1, 0.073 if wool else 0.032, (h, w, 1))
    if wool:
        texture += pixels.normal(0, 0.054, (h, 1, 1))
        texture[::2, ::2] *= 1.15
        texture[1::2, 1::2] *= 0.82
    printed = np.uint8(np.clip(np.asarray(image) * texture, 0, 255))
    atlas.paste(Image.fromarray(printed), rect[:2])


def circle(x, y, r, fill, stroke=None, width=1):
    draw.ellipse((x - r, y - r, x + r, y + r), fill, stroke, width)


def star(x, y, r, color, n=8, q=0.57):
    draw.polygon(
        [
            (x + r * (q if i % 2 else 1) * cos(tau * i / (2 * n)), y + r * (q if i % 2 else 1) * sin(tau * i / (2 * n)))
            for i in range(n * 2)
        ],
        color,
    )


def flower(x, y, r, a, b, c):
    star(x, y, r, a, 8, 0.51)
    star(x, y, r * 0.73, b, 8, 0.54)
    circle(x, y, r * 0.3, c)
    circle(x, y, r * 0.13, a)


def rug(rect, field, border, accent, count):
    sheet(rect, border)
    for k, m in [
        (6, accent),
        (10, border),
        (17, paper),
        (21, field),
        (31, border),
        (68, accent),
        (74, ink),
        (78, gold),
        (82, field),
    ]:
        draw.rectangle((k, k, w - k, h - k), m)
    for j in (0, 1):
        u, v = (w, h) if j else (h, w)
        times = round((u - 96) / 45)
        for i in range(times + 1):
            for side in (49, v - 49):
                t = 48 + (u - 96) * i / times
                x, y = (t, side) if j else (side, t)
                flower(x, y, 19, paper, accent if i % 2 else brick, gold)
    rx = (w - 206) / count
    ry = (h - 208) / (2 if rect == RUNNER else 3)
    for i in range(count):
        for j in range(2 if rect == RUNNER else 3):
            x, y = 103 + (i + 0.5) * rx, 104 + (j + 0.5) * ry
            for a, b, m in [(0, 0, border), (9, 8, gold), (14, 13, accent), (27, 24, field)]:
                draw.polygon([(x, y - ry / 2 + b), (x + rx / 2 - a, y), (x, y + ry / 2 - b), (x - rx / 2 + a, y)], m)
            r = min(rx, ry) * 0.205
            flower(x, y, r, gold, border, paper)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    xx, yy = x + sx * rx * 0.361, y + sy * ry * 0.366
                    flower(xx, yy, 0.35 * r, accent, paper, border)
                    draw.line(
                        [(xx, yy), (xx + sx * rx * 0.09, yy), (xx + sx * rx * 0.09, yy + sy * ry * 0.08)], gold, 3
                    )
    if rect == RUG:
        for r, m in [(263, gold), (256, ink), (246, brick), (229, gold), (220, jade), (205, ink)]:
            star(w / 2, h / 2, r, m, 12, 0.76)
        for i in range(12):
            flower(w / 2 + 128 * cos(i * tau / 12), h / 2 + 128 * sin(i * tau / 12), 32, gold, brick, paper)
        flower(w / 2, h / 2, 112, paper, red, gold)
        star(w / 2, h / 2, 25, ink)
    paste(rect, True)


def pine_tree(x, y, length, m):
    draw.line([(x, y), (x, y - length)], m, round(length * 0.024) + 1)
    for j in range(37):
        u = j / 44
        a = y - length * (1 - u)
        for s in (-1, 1):
            radius = s * length * (0.006 + 0.21 * u) * rng.uniform(0.54, 1.18)
            draw.polygon(
                [
                    (x, a),
                    (x + radius * 0.83, a + length * 0.086),
                    (x + radius, a + length * 0.11),
                    (x + radius * 0.33, a + length * 0.081),
                    (x + radius * 0.12, a + length * 0.099),
                    (x, a + length * 0.094),
                ],
                m,
            )


def mountain(rect, dawn=False):
    sheet(rect, slate)
    base = (26, 68, 79) if dawn else (24, 50, 76)
    sky = (237, 180, 101) if dawn else (220, 110, 70)
    for y in range(h):
        f = (min(1, y / (0.62 * h))) ** 1.32
        draw.line((0, y, w, y), tuple(round(a + (b - a) * f) for a, b in zip(base, sky)))
    sunx = w * (0.28 if dawn else 0.72)
    suny = h * 0.31
    for i in range(90):
        x = rng.randrange(w)
        y = rng.uniform(0, 0.34 * h)
        circle(x, y, rng.uniform(0.3, 2.15), paper)
    for i in range(3):
        circle(sunx, suny, min(w, h) * (0.137 + i * 0.025), None, gold, 2)
    circle(sunx, suny, min(w, h) * 0.13, paper)
    for i, color in enumerate(("#a45948" if dawn else "#87414a", "#524352", slate, "#19535a", ink)):
        t = np.arange(w)
        center = w * (0.67 if dawn else 0.35)
        rise = h * (0.37 + i * 0.064)
        y = rise - 0.31 * h * np.maximum(0, 0.87 - 3.3 * abs((t - center) / w)) * (i < 2)
        for step, f in [(5, 0.16), (23, 0.036), (70, 0.014), (250, 0.005)]:
            y += np.interp(t, np.linspace(0, w, step), pixels.uniform(-h * f, h * f, step))
        draw.polygon([(0, h), (0, y[0])] + list(zip(t.tolist(), y.tolist())) + [(w, h)], color)
        if i == 0:
            for x in range(w):
                if y[x] < h * 0.32:
                    f = (0.35 * h - y[x]) * rng.uniform(0.11, 0.46)
                    draw.line((x, y[x], x + f * 0.64, y[x] + f), paper)
        if i == 3:
            for x in range(0, w, 4):
                pine_tree(x, y[x] + 4, rng.uniform(3, 25), color)
    # Broken bands of light reflected on the lake.
    bank = round(h * 0.672)
    draw.rectangle((0, bank, w, h), jade)
    for i in range(2700):
        y = rng.randrange(bank, h)
        x = rng.randrange(w)
        u = (y - bank) / (h - bank)
        sun = abs(x - sunx) < (1.6 - u) * rng.uniform(1, 0.073 * w)
        m = rng.choice([gold, paper, brick]) if sun else rng.choice([slate, mist, ink, jade, jade])
        draw.line((x, y, x + rng.uniform(3, 21 + 34 * u), y), m, rng.randint(1, 2))
    for s in range(2):
        x = 0 if s == 0 else w
        draw.polygon([(x, h), (x, h * 0.72), (w * (0.39 if s == 0 else 0.72), h)], ink)
        for i in range(26):
            v = rng.random() ** 2
            pine_tree(
                x + (1 - 2 * s) * (0.07 + v * 0.2) * w,
                h * (0.825 + 0.149 * v),
                h * (0.74 - 0.63 * v) * rng.uniform(0.3, 1),
                ink,
            )
    paste(rect)


def atlas_chart():
    sheet(STARS, ink)
    for radius in [38, 87, 140, 200, 268, 270, 286, 306, 310]:
        circle(324, 324, radius, None, gold if radius > 260 else slate, 2)
    for i in range(120):
        a = i * tau / 120
        draw.line([(324 + r * cos(a), 324 + r * sin(a)) for r in (272, 304 if i % 10 == 0 else 285)], gold, 2)
        if i % 10 == 0:
            draw.line((324, 324, 324 + 265 * cos(a), 324 + 265 * sin(a)), slate)
    for i in range(780):
        radius = rng.uniform(0, 267**2) ** 0.5
        a = rng.uniform(0, tau)
        circle(324 + radius * cos(a), 324 + radius * sin(a), rng.uniform(0.25, 1.48), paper)
    for points in [
        [(92, 246), (133, 289), (187, 277), (178, 239), (92, 246)],
        [(187, 277), (203, 213), (247, 174), (315, 164)],
        [(218, 440), (294, 367), (331, 455), (393, 383), (410, 434)],
        [(431, 234), (451, 304), (509, 378), (551, 245), (469, 186), (431, 234)],
    ]:
        draw.line(points, mist, 3)
        for x, y in points:
            star(x, y, 9, paper, 4, 0.35)
    circle(324, 324, 17, gold)
    circle(333, 317, 15, ink)
    paste(STARS)


def petals(rect, crane):
    sheet(rect, "#396568" if crane else "#e5c79d")
    circle(w * 0.66, h * 0.32, 145, gold if crane else "#c26041")
    for i in range(27):
        x = rng.uniform(0, w)
        length = rng.uniform(0.26, 0.93) * h
        if crane and x > 0.18 * w:
            length *= 0.4
        curve = rng.uniform(-0.12, 0.12) * w
        stalk = [(x + curve * (i / 20) ** 2, h - length * i / 20) for i in range(21)]
        draw.line(stalk, ink, width=4)
        for j in [4, 7, 11, 14, 17]:
            sx, sy = stalk[j]
            sign = 1 if j % 2 else -1
            draw.polygon(
                [(sx, sy), (sx + sign * 35, sy - 36), (sx + sign * 91, sy - 57), (sx + sign * 44, sy - 11)],
                rng.choice([ink, jade, slate]),
            )
        if not crane:
            flower(*stalk[-1], rng.uniform(25, 59), rng.choice([paper, gold, brick]), brick, ink)
    if crane:
        draw.line([(260, 467), (287, 573), (265, 649)], ink, 7)
        draw.line([(250, 467), (211, 568), (212, 638)], ink, 7)
        draw.ellipse([151, 335, 316, 489], paper)
        draw.polygon([(158, 351), (273, 437), (88, 515), (57, 507)], paper)
        draw.line([(295, 400), (342, 309), (317, 256), (285, 231), (293, 157), (324, 144)], paper, 33, joint="curve")
        draw.ellipse([294, 120, 365, 164], paper)
        draw.ellipse([302, 115, 343, 132], brick)
        circle(341, 141, 6, ink)
        draw.polygon([(360, 139), (504, 155), (360, 158)], ink)
        for i in range(9):
            draw.polygon([(210, 358 + i * 8), (66 + i * 9, 512), (171 + i * 11, 461)], slate if i % 3 == 0 else ink)
    paste(rect)


rug(RUG, red, ink, mist, 4)
rug(KILIM, jade, ink, brick, 3)
rug(RUNNER, "#853c2d", "#1f3c42", "#64a6a0", 2)
mountain(SIERRA)
mountain(MORNING, True)
mountain(CEDARS, True)
atlas_chart()
petals(CRANE, True)
petals(BLOOM, False)


def phases():
    sheet(PHASES, ink)
    for y in [18, h - 18]:
        draw.line((14, y, w - 14, y), gold, 2)
    for i in range(6):
        star(61 + i * 72, 43, 6, brick, 4, 0.34)
        star(61 + i * 72, h - 43, 6, brick, 4, 0.34)
    # Elliptical terminator on a sphere, waxing on the right.
    for i in range(-3, 4):
        x = w / 2 + i * 64
        y = h / 2
        r = 25 if i else 30
        circle(x, y, r, slate, gold, 1)
        for j in range(-r + 1, r):
            end = (r * r - j * j) ** 0.5
            left, right = -end, end * cos(i * tau / 8)
            if i < 0:
                left, right = -right, end
            draw.line((x + left, y + j, x + right, y + j), paper)
        if not i:
            circle(x, y, 37, None, gold, 1)
    paste(PHASES)


def grove():
    sheet(ASPEN, slate)
    circle(308, 168, 115, gold)
    for i, color in enumerate([jade, ink]):
        for x in range(-45, w + 45, 16):
            pine_tree(x, h, rng.uniform(92, 304) - 64 * i, color)
    for x, width, lean in [(51, 31, 19), (128, 19, -36), (232, 17, -67), (411, 31, 38), (359, 12, 21)]:
        draw.line((x, h + 9, x + lean, -9), paper, width)
        for i in range(21):
            y = rng.uniform(0, h)
            stem = x + (1 - y / h) * lean
            draw.line((stem - width / 2, y, stem + rng.uniform(-0.34, 0.47) * width, y - 5), ink, 3)
        for i in range(5):
            y = rng.uniform(16, 360)
            stem = x + (1 - y / h) * lean
            direction = (-1) ** i
            end = stem + direction * rng.uniform(54, 136)
            draw.line((stem, y, end, y - 72), paper, 3)
            for j in range(12):
                t = rng.uniform(0.45, 1)
                circle(
                    stem + t * (end - stem) + rng.uniform(-24, 24),
                    y - 72 * t + rng.uniform(-32, 17),
                    rng.uniform(4, 13),
                    rng.choice((brick, gold, paper, red)),
                )
    paste(ASPEN)


def pond():
    sheet(POND, jade)
    for x, y in [(87, 219), (412, 365), (223, 521)]:
        for i in range(8):
            radius = 31 + i * i * 5
            draw.ellipse((x - radius, y - radius * 0.55, x + radius, y + radius * 0.55), outline=mist, width=2)
    for x, y, r in [(37, 492, 88), (390, 99, 105), (184, 53, 58), (306, 118, 45), (97, 379, 56)]:
        draw.pieslice((x - r, y - r * 0.67, x + r, y + r * 0.67), 32, 361, ink)
        for i in range(4):
            a = i * 1.76 + 0.34
            draw.line((x, y, x + 0.86 * r * cos(a), y + 0.59 * r * sin(a)), jade, 2)
    for x, y, sign in [(166, 197, 1), (307, 362, -1)]:

        def at(u, v):
            return x + sign * (u + 0.0015 * v * v), y + sign * v

        for s in (-1, 1):
            draw.polygon([at(0, 75), at(39 * s, 138), at(0, 117)], gold)
            draw.polygon([at(26 * s, -43), at(63 * s, 5), at(33 * s, 0)], paper)
        draw.polygon(
            [at(42 * cos(i * tau / 40) * (1 - 0.52 * sin(i * tau / 40)), 86 * sin(i * tau / 40)) for i in range(40)],
            paper,
        )
        for u, v, r in [(2, -57, 18), (-17, -21, 21), (8, 7, 15), (-4, 38, 13)]:
            circle(*at(u, v), r, brick)
        for s in [-1, 1]:
            circle(*at(s * 22, -64), 4, ink)
    paste(POND)


def ridges(rect):
    sheet(rect, "#e2b77c")
    circle(w * 0.71, h * 0.28, h * 0.182, paper)
    for j, color in enumerate(("#be7457", red, slate, jade, ink)):
        y = 0.51 + 0.099 * j
        line = [(0, h)]
        for i in range(w):
            u = i / w
            z = 0.075 * sin(12 * u - 2 * j) + 0.031 * sin(26 * u + 5 * j)
            peak = max(0, 0.34 - 1.47 * abs(u - 0.26)) * max(0, 1 - j * 0.48)
            line.append((i, h * (y + z - peak) + rng.random() * 4))
        draw.polygon(line + [(w, h)], color)
    for x in [0.43, 0.52, 0.58, 0.66]:
        y = h * (0.21 + 0.064 * sin(14 * x))
        draw.line([(x * w - 9, y - 5), (x * w, y), (x * w + 9, y - 5)], ink, 2)
    if rect == MEADOW:
        for _ in range(44):
            x, y = rng.randrange(w), rng.uniform(h * 0.46, h)
            draw.line((x - 23, h, x, y), ink, 3)
            flower(x, y, rng.uniform(7, 22), gold, brick, paper)
    paste(rect)


phases()
grove()
pond()
ridges(RIDGE)
ridges(MEADOW)
atlas.save(dest / "house-finishes.webp", quality=85, method=6)
