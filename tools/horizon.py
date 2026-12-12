from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

rng = np.random.default_rng(11)
width = 4096
height = width // 2
x = np.arange(width)
y = np.arange(height)[:, None]
sky = np.empty((height, width, 3), dtype=np.float32)
ramp = [
    (0, (3, 5, 13)),
    (550, (8, 15, 37)),
    (850, (24, 51, 93)),
    (943, (75, 107, 148)),
    (1000, (196, 119, 105)),
    (1024, (130, 94, 85)),
]
for ch in range(3):
    sky[:, :, ch] = np.interp(y, [h for h, c in ramp], [c[ch] for h, c in ramp])
for i in range(2500):
    u, v = rng.integers(2, width - 2), rng.integers(130, 920)
    value = rng.uniform(23, 115)
    sky[v - 1 : v + 2, u - 1 : u + 2] += 0.12 * value
    sky[v, u] += value
sky += rng.normal(0, 1.4, (height, width, 1))


def noise(n):
    samples = rng.standard_normal(n)
    return np.interp(x, np.linspace(0, width, n + 1), np.append(samples, samples[0]))


for layer, (level, color) in enumerate([(940, (62, 83, 120)), (985, (34, 52, 80)), (1028, (16, 33, 53))]):
    ridge = level + sum(noise(2**k) * 38 * 0.6 ** (k - 4) for k in range(4, 12))
    start = ridge.astype(int)
    for i in range(370):
        row = start + i
        slope = np.clip(np.gradient(ridge) * 0.38, -1, 1)
        snowy = np.clip((level - row - 4) / 58, 0, 1) * (1 - layer * 0.5)
        sky[row, x] = color + (slope * 9 + snowy * (32 + slope * 33) + i * 0.036)[:, None]
        ridge = 0.64 * ridge + 0.36 * np.roll(ridge, 1) + rng.normal(0, 0.32, width)
image = Image.fromarray(np.clip(sky, 0, 255).astype("uint8"))
draw = ImageDraw.Draw(image)
for level, color in [(1055, "#102030"), (1098, "#08121e")]:
    hills = level + noise(13) * 22 + noise(49) * 6
    draw.polygon([*zip(x, hills), (width, height), (0, height)], fill=color)
    for u in range(width):
        v = hills[u]
        h = int(12 + rng.power(0.53) * 62)
        for j in range(5):
            top = v - h + j * h * 0.13
            r = h * (0.033 + 0.018 * j)
            draw.polygon([(u, top), (u - r, top + h * 0.33), (u + r, top + h * 0.33)], fill=color)
for i in range(135):
    u = int(rng.integers(width))
    draw.point((u, hills[u] - rng.uniform(24, 60)), fill="#ffb776")
image.save(Path(__file__).resolve().parents[1] / "public/models/twilight.webp", quality=93)
