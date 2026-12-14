"""Surface details for the lab. The light bake stays separate so fine patterns survive denoising."""

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

rng = np.random.default_rng(19)
atlas = Image.new("RGB", (2048, 2048), "white")


def noise(width, height, steps, rows):
    pixels = rng.normal(size=(rows, steps)).astype("float32")
    return np.asarray(Image.fromarray(pixels).resize((width, height), Image.Resampling.BICUBIC))


def grain():
    w, h = 2048, 512
    x, y = np.meshgrid(np.arange(w), np.arange(h))
    t = y + 2 * noise(w, h, 5, 10) + 0.5 * noise(w, h, 13, 21)
    for _ in range(12):
        dx, dy = x - rng.integers(w), y - rng.integers(h)
        t += dy * np.exp(-((dx / 96) ** 2 + (dy / 19) ** 2)) * 2
    rings = np.sin(t * 0.8 + noise(w, h, 9, 23))
    value = 222 + noise(w, h, 9, 74) * 13 + noise(w, h, 120, h) * 9
    value += 9 * rings - 25 * (rings > 0.93) + noise(w, h, w, h) * 6
    return Image.fromarray(value.clip(88, 255).astype("uint8"))


def kilim():
    rug = Image.new("RGB", (1248, 864))
    draw = ImageDraw.Draw(rug)
    brick, wine, ink, ivory, moss, ochre = "#b44731", "#752432", "#183640", "#ffdf9c", "#428482", "#ea973f"
    for r, color in [
        (0, wine),
        (7, ivory),
        (11, brick),
        (24, ochre),
        (28, ink),
        (82, ochre),
        (86, wine),
        (99, ivory),
        (103, brick),
        (116, wine),
        (120, brick),
    ]:
        draw.rectangle((r, r, 1247 - r, 863 - r), fill=color)

    def rosette(x, y, r, color):
        points = []
        for i in range(16):
            a = i * pi / 8
            d = r * (0.53 if i % 2 else 1)
            points.append((x + d * cos(a), y + d * sin(a)))
        draw.polygon(points, fill=color)

    for i in range(2):
        for x in range(48, 1248, 48):
            rosette(x, 55 + i * 753, 23, ochre if x % 96 else ivory)
            rosette(x, 55 + i * 753, 12, wine)
        for y in range(96, 816, 48):
            rosette(55 + i * 1137, y, 23, ivory if y % 96 else moss)
            rosette(55 + i * 1137, y, 12, wine)
    for x in range(144, 1110, 48):
        for y in range(144, 727, 48):
            rosette(x, y, 11, wine)
            rosette(x, y, 6, ochre)
    for y in (240, 432, 624):
        for x in range(240, 1104, 192):
            dark = ink if (x + y) % 384 else wine
            for r, color in [(107, wine), (98, ochre), (92, dark), (71, ivory), (62, moss), (48, ink)]:
                draw.polygon([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], fill=color)
            rosette(x, y, 44, ochre)
            rosette(x, y, 28, brick)
            rosette(x, y, 15, ivory)
            for dx in (-46, 46):
                for dy in (-46, 46):
                    rosette(x + dx, y + dy, 18, ivory)
                    rosette(x + dx, y + dy, 11, wine)
    w, h = rug.size
    wear = noise(w, h, 36, 25) * 0.095 + noise(w, h, w, h) * 0.09 + noise(w, h, 1, h) * 0.04
    return Image.fromarray((np.asarray(rug) * (1 + wear[:, :, None])).clip(0, 255).astype("uint8"))


def moon():
    # Screen-printed lunar plate with a stippled terminator and brass scales.
    w, h = 752, 928
    image = Image.new("RGB", (w, h), "#102b37")
    draw = ImageDraw.Draw(image)
    gold, pearl = "#e6ae62", "#ffe4af"
    for _ in range(620):
        x, y = rng.integers(32, w - 32), rng.integers(32, h - 32)
        if 180 < x < 570 and 744 < y < 854:
            continue
        draw.circle((x, y), rng.choice([1, 1, 1, 2]), pearl)
    for inset in (12, 24):
        draw.rectangle((inset, inset, w - inset, h - inset), outline=gold, width=3)
    cx, cy = 376, 388
    for r in (230, 264, 306, 317):
        draw.circle((cx, cy), r, outline=gold, width=2)
    for i in range(120):
        a = i * pi / 60
        inner = 267 if i % 5 == 0 else 290
        draw.line(
            (cx + inner * cos(a), cy + inner * sin(a), cx + 305 * cos(a), cy + 305 * sin(a)), gold, 3
        )
    for i in range(8):
        a = i * pi / 4
        x, y = cx + 317 * cos(a), cy + 317 * sin(a)
        draw.polygon([(x, y - 38), (x - 10, y), (x, y + 38), (x + 10, y)], fill=gold)
        draw.polygon([(x - 38, y), (x, y - 10), (x + 38, y), (x, y + 10)], fill=gold)
    n = 422
    y, x = np.mgrid[-1 : 1 : n * 1j, -1 : 1 : n * 1j]
    z = np.sqrt((1 - x * x - y * y).clip(0))
    albedo = sum(noise(n, n, 2**k, 2**k) * 0.66 ** (k - 3) for k in range(3, 9))
    for _ in range(230):
        u, v = rng.uniform(-1, 1, 2)
        r = rng.uniform(0.008, 0.067)
        d = np.hypot(x - u, y - v) / r
        albedo += np.where(d < 1, (x - u) / r * 2, 0)
    intensity = (x * 0.76 + z * 0.65 - y * 0.19).clip(0, 1) ** 0.48
    intensity *= (0.93 + albedo * 0.08 + noise(n, n, n, n) * 0.04).clip(0.49, 1.1)
    disc = np.array([29, 58, 66]) + intensity[:, :, None] * [231, 171, 102]
    image.paste(
        Image.fromarray(disc.clip(0, 255).astype("uint8")),
        (cx - n // 2, cy - n // 2),
        Image.fromarray(z > 0),
    )
    draw.circle((cx, cy), n // 2, outline=pearl, width=3)
    draw.text((cx, 796), "L  U  N  A", fill=pearl, font=ImageFont.load_default(size=76), anchor="mm")
    draw.line((166, 866, 586, 866), gold, 3)
    return image


def plates():
    # Companion illustrations above the sofa.
    image = Image.new("RGB", (1904, 544), "#ffe5b5")
    draw = ImageDraw.Draw(image)
    ink, red, gold, blue = "#183a43", "#be4f2f", "#efa534", "#308380"
    for i, name in enumerate(("INTERFERENCE", "DISPERSION", "FOCUS")):
        x = i * 640
        draw.rectangle((x + 10, 10, x + 613, 533), outline=ink, width=5)
        draw.text((x + 312, 461), name, font=ImageFont.load_default(size=35), anchor="mm", fill=ink)
    for i in range(18):
        for s, color in ((-1, blue), (1, red)):
            draw.circle((312 + 70 * s, 230), 9 * i + 6, outline=color, width=5)
    draw.polygon([(950, 64), (749, 384), (1151, 384)], fill=ink)
    draw.line((682, 304, 865, 201), red, 10)
    draw.line((864, 201, 1032, 199), "white", 10)
    for i, color in enumerate([red, gold, blue, ink]):
        draw.line((1032, 199, 1215, 245 + i * 30), color, 15)
    draw.ellipse((1490, 58, 1614, 398), blue, outline=ink, width=4)
    for i in range(-4, 5):
        y = 228 + i * 34
        draw.line([(1320, y), (1552, y), (1810, 228 - i * 10)], red, 5)
    return image


atlas.paste(grain(), (0, 0))
atlas.paste(kilim(), (8, 552))
atlas.paste(moon(), (1280, 544))
atlas.paste(plates(), (8, 1496))
atlas.save(Path(__file__).resolve().parents[1] / "public/models/finishes.webp", quality=79)
