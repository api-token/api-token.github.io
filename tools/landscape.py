"""Generate reusable fir boughs and seamless ground / ripple detail for the observatory."""

from math import cos, pi, sin
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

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
    tree.resize((512, 1024), Image.Resampling.LANCZOS).save(dest / "fir.webp", quality=86)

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


def chalet():
    # A small gabled silhouette with lit windows for the settlement across the lake.
    image = Image.new("RGBA", (192, 128))
    draw = ImageDraw.Draw(image)
    draw.polygon([(12, 128), (12, 56), (58, 16), (104, 56), (104, 128)], "#281e21")
    draw.rectangle((104, 58, 180, 128), "#111a29")
    draw.rectangle((125, 4, 137, 40), "#192433")
    draw.polygon([(0, 64), (57, 9), (133, 9), (191, 64), (109, 64), (57, 22)], "#596e91")
    draw.line([(0, 65), (57, 17), (109, 65), (191, 65)], "#13192a", 7)
    light = Image.new("RGBA", image.size)
    for x, y in [(53, 47), (25, 77), (79, 77), (117, 77), (136, 77), (158, 77)]:
        ImageDraw.Draw(light).rectangle((x, y, x + 10, y + 14), "#ffb23f")
        draw.rectangle((x, y, x + 10, y + 14), "#fff5b2")
        draw.line((x + 5, y, x + 5, y + 14), "#5e3528", 1)
    glow = light.filter(ImageFilter.GaussianBlur(8))
    image.paste("#ff8726", (0, 0, *image.size), glow.getchannel("A"))
    image.save(dest / "chalet.webp", lossless=True)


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
chalet()
detail()
