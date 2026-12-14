"""Generate reusable fir boughs and seamless ground / ripple detail for the observatory."""

from math import cos, pi, sin
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw

dest = Path(__file__).resolve().parents[1] / "public/models"


def fir():
    # Draw back to front so the upper sprays dust the shaded branches with snow.
    random = Random(34).uniform
    tree = Image.new("RGBA", (1024, 2048))
    draw = ImageDraw.Draw(tree)
    draw.polygon([(512, 12), (531, 2048), (493, 2048)], "#151924")
    for i in reversed(range(155)):
        t = (i + 1) / 155
        angle = i * 2.4
        length = 410 * t**0.78 * random(0.66, 1.12)
        dx = cos(angle) * length
        dy = length * (0.38 + 0.24 * sin(angle)) + 13
        level = t * 1640
        shade = random(0.35, 1) * (1 - 0.5 * t)
        for j in range(36):
            u = j / 36
            x = 512 + dx * u
            y = level + dy * u + length * 0.14 * sin(pi * u)
            reach = (length * 0.28 + 12) * random(0.4, 1.16) * (1 - u * 0.64)
            spread = random(-1, 1)
            for k in range(8):
                s = k / 8
                a = x + reach * spread * s
                b = y + reach * s * random(0.25, 0.84)
                light = shade * random(0.1, 1) ** 2
                color = (10 + int(88 * light), 26 + int(113 * light), 37 + int(143 * light))
                w = (1 - s * 0.7) * (4 + reach * 0.15)
                draw.polygon([(a - w, b), (a + w, b), (a + spread * w, b + 2.6 * w)], "#081723")
                draw.polygon([(a - w, b), (a + w, b + w), (a, b - w)], color)

    # Across the lake one cutout carries a small grove. Overlap the lower
    # branches so the canopy remains dense even at reduced mip levels.
    grove = Image.new("RGBA", (640, 512))
    for x, h in [(190, 418), (449, 380), (313, 512), (113, 292), (346, 347), (515, 316), (231, 260)]:
        w = round(h * random(0.38, 0.56))
        pine = tree.resize((w, h), Image.Resampling.LANCZOS)
        if x % 2:
            pine = pine.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        grove.alpha_composite(pine, (x - w // 2, 512 - h))
    grove.resize((320, 256), Image.Resampling.LANCZOS).save(dest / "grove.webp", quality=83)


def bough():
    # One spray seen from above. Its midrib runs along the horizontal fold
    # of a 3D branch, with shorter, uneven fans of needles toward the tip.
    rand = Random(129).uniform
    image = Image.new("RGBA", (1024, 768))
    draw = ImageDraw.Draw(image)
    draw.polygon([(0, 372), (990, 384), (0, 396)], "#433b3c")

    def tuft(x, y, angle, length, light):
        dx, dy = cos(angle), sin(angle)
        tip = (x + dx * length, y + dy * length)
        draw.line((x, y, *tip), "#112d36", 8)
        for i in range(42):
            t = i / 42
            base = (x + t * dx * length, y + t * dy * length)
            a = angle + (-1) ** i * rand(0.28, 1.35)
            reach = rand(11, 28) * (1 - 0.46 * t)
            value = light * (0.35 + 0.65 * t) * rand(0.24, 1.29)
            color = (9 + int(140 * value), 32 + int(153 * value), 43 + int(174 * value))
            draw.line((*base, base[0] + reach * cos(a), base[1] + reach * sin(a)), color, 4)

    for i in range(26):
        t = i / 26
        side = (-1) ** i
        angle = side * rand(0.67, 1.37)
        length = rand(152, 282) * (1 - t**2)
        x = 30 + t * 880
        y = 384
        draw.line((x, y, x + length * cos(angle), y + length * sin(angle)), "#172831", 9)
        light = rand(0.15, 0.96)
        for j in reversed(range(12)):
            u = j / 12
            a = angle + (-1) ** j * rand(0.23, 1.12)
            size = rand(55, 108) * (1 - 0.4 * u) * (1 - 0.5 * t)
            tuft(x + length * u * cos(angle), y + length * u * sin(angle), a, size, light)
    for i in range(20):
        tuft(51 + 44 * i, 384, rand(-0.7, 0.7), rand(50, 115), rand(0.35, 1))
    image.resize((512, 384), Image.Resampling.LANCZOS).save(dest / "bough.webp", quality=88)


def detail():
    rng = np.random.default_rng(51)
    size = 512
    value = np.zeros((size, size), dtype="f")
    for n in (4, 8, 16, 32, 64, 128, 256, 512):
        pixels = rng.standard_normal((n, n), dtype="f")
        sample = Image.fromarray(np.pad(pixels, 2, mode="wrap"))
        tile = sample.resize((size, size), Image.Resampling.BICUBIC, box=(2, 2, n + 2, n + 2))
        value += np.asarray(tile) * 14
        if n == 32:
            patches = value.copy()
    Image.fromarray((value + 160).clip(0, 255).astype("uint8")).save(dest / "scree.webp", quality=75)

    # Irregular patches of exposed loam with scattered pine needles.
    dirt = np.clip((patches * 0.7 + value * 0.3 - 9) / 14, 0, 1)
    base = 157 + value * 0.78
    soil = (89 + value * 0.5 + rng.normal(0, 24, value.shape))[..., None] * [1, 0.49, 0.19]
    pixels = base[..., None] + dirt[..., None] * (soil - base[..., None])
    ground = Image.fromarray(pixels.clip(0, 255).astype("uint8"))
    draw = ImageDraw.Draw(ground)
    for x, y in rng.integers(9, size - 9, size=(2700, 2)):
        if dirt[y, x] + 0.045 < rng.random():
            continue
        angle = rng.uniform(0, 2 * pi)
        length = rng.uniform(3, 9)
        tone = rng.choice(["#381c0c", "#c5823b", "#583427", "#99733d"])
        draw.line((x, y, x + cos(angle) * length, y + sin(angle) * length), tone)
    ground.save(dest / "ground.webp", quality=84)


fir()
bough()
detail()
