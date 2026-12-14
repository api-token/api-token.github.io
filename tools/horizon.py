"""Build the observatory's 2:1 twilight panorama with NumPy and Pillow."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

rng = np.random.default_rng(11)
width = 4096
height = width // 2
x = np.arange(width)
moon = 1250, 925
# Only the band around the horizon needs terrain and atmospheric detail.
top, bottom = 740, 1200
y = np.arange(top, bottom, dtype=np.float32)[:, None]


def noise(n):
    samples = rng.standard_normal(n)
    return np.interp(x, np.linspace(0, width, n + 1), np.append(samples, samples[0]))


def field(w, h, rows=bottom - top):
    """Soft periodic noise with independent horizontal and vertical scales."""
    cols = max(2, round(width / w))
    data = rng.standard_normal((round(rows / h) + 1, cols), dtype=np.float32)
    img = Image.fromarray(np.pad(data, ((0, 0), (1, 1)), mode="wrap"))
    return np.asarray(
        img.resize((width, rows), Image.Resampling.BICUBIC, box=(1, 0, cols + 1, img.height))
    )


def clamp(a):
    return np.clip(a, 0, 1)


def gradient(levels, stops):
    keys, colors = zip(*stops)
    return np.stack([np.interp(levels, keys, c) for c in zip(*colors)], axis=-1).astype("f")


sky = gradient(
    np.arange(height),
    [
        (0, (4, 8, 24)),
        (540, (9, 23, 56)),
        (800, (16, 46, 94)),
        (867, (29, 68, 126)),
        (920, (65, 108, 166)),
        (942, (123, 144, 194)),
        (963, (197, 164, 196)),
        (980, (255, 188, 159)),
        (1015, (244, 161, 131)),
    ],
)
image = Image.fromarray(sky.astype("uint8")[:, None, :]).resize((width, height))
band = np.broadcast_to(sky[top:bottom, None, :], (bottom - top, width, 3)).copy()
haze = np.exp(-(((y - 967) / 55) ** 2))
band += (haze * (noise(8) * 7 + noise(23) * 4))[..., None] * [1, 0.5, 0.1]
# Long wisps catching the last light.
cloud = field(115, 6) + 0.52 * field(58, 3) + 0.24 * field(14, 1.5)
band += (clamp((cloud - 0.62) * 0.55) * haze)[..., None] * [28, 13, 7]

for u, v, value in zip(
    rng.integers(2, width - 2, 4100), rng.integers(140, 950, 4100), rng.uniform(0.2, 1, 4100) ** 2
):
    if v < top + 1:
        image.putpixel((u, v), tuple((sky[v] + value * 165).astype(int)))
    else:
        value *= min(1, (950 - v) / 60, max(0, (np.hypot(u - moon[0], v - moon[1]) - 27) / 45))
        star = band[v - top - 1 : v - top + 2, u - 1 : u + 2]
        star += value * 18
        star[1, 1] += value * 168
        if value > 0.86:
            star[1] += value * 18
            star[:, 1] += value * 18

# A tight aureole and a softer outer halo around the moon.
near = slice(moon[0] - 250, moon[0] + 250)
mx, my = x[near] - moon[0], y - moon[1]
r = np.hypot(mx, my)
halo = np.exp(-((r / 89) ** 2))[..., None] * [49, 62, 87]
halo += np.exp(-((r / 32) ** 2))[..., None] * [110, 122, 135]
band[:, near] += halo * (1 - band[:, near] / 255)
disc = clamp(21.5 - r)[..., None]
# Keep the maria just visible against the bright lunar disc.
maria = np.zeros_like(r)
for dx, dy, size in [(-8, -6, 5), (-12, 2, 4), (1, -10, 3), (5, -4, 3), (11, 0, 4)]:
    maria += np.exp(-((mx - dx) ** 2 + (my - dy) ** 2) / size**2)
band[:, near] += disc * ([255, 250, 224] - (maria * 12)[..., None] - band[:, near])


def skyline(level, anchors, roughness):
    """Place the main summits and passes seen through the windows."""
    ridge = level + noise(15) * roughness + noise(39) * roughness * 0.5
    for points in anchors:
        u, v = zip(*points)
        blend = clamp(np.minimum(x - u[0], u[-1] - x) / 65)
        ridge += blend * (np.interp(x, u, v) - ridge)
    ridge += sum(noise(2**k) * 0.61 ** (k - 8) * 1.9 for k in range(6, 12))
    return ridge


def mountains(ridge, base, rock, ice, mist, snowline):
    # Project successive cross sections down the near face of the range.
    # Lateral drift splits the crags into spurs. Steep faces shed their snow.
    rows = 180
    folds = sum(field(size, size * 2, rows) * size**0.72 for size in (44, 18, 8, 3, 1))
    drift = field(92, 120, rows) * 0.34
    z = np.arange(rows, dtype="f")[:, None]
    u = x + z * drift + folds * 0.32
    surface = np.interp(u, x, ridge, period=width).astype("f") + z + folds * 0.38
    dz, dx = np.gradient(surface)
    direction = np.tanh(8 * np.sin((moon[0] - x) * 2 * np.pi / width))
    sun = (dx * direction + 0.25) / np.sqrt(1 + dx * dx + dz * dz)
    snow = clamp((snowline - surface) / 26 + 0.24 - abs(dz) * 0.6 - abs(dx) * 0.27 - folds * 0.016)
    light = clamp(0.42 + sun * 0.72)
    shade = (light - 0.45) * 24
    veil = clamp((surface - base + 88) / 91) ** 2
    color = np.array(rock) + shade[..., None] + (snow * (0.24 + light * 0.62))[..., None] * ice
    color += veil[..., None] * (mist - color)
    # At each pixel draw the nearest cross section above the line of sight.
    depth = np.full(band.shape[:2], -1, dtype=np.int16)
    np.maximum.at(depth, (surface.astype(int).clip(top, bottom - 1) - top, x), z.astype(int))
    np.maximum.accumulate(depth, axis=0, out=depth)
    v, u = np.where(depth >= 0)
    band[v, u] = color[depth[v, u], u]


mountains(
    skyline(
        959,
        [
            [
                (780, 955),
                (910, 957),
                (966, 931),
                (1006, 948),
                (1056, 926),
                (1135, 960),
                (1180, 970),
                (1250, 986),
                (1301, 976),
                (1370, 937),
                (1427, 961),
                (1492, 918),
                (1635, 959),
            ],
            [(1660, 949), (1853, 953), (1914, 930), (2033, 971), (2182, 923), (2330, 972)],
        ],
        16,
    ),
    1035,
    [72, 96, 145],
    [143, 105, 77],
    [163, 154, 186],
    962,
)
mountains(
    skyline(
        983,
        [
            [
                (765, 998),
                (889, 948),
                (934, 958),
                (983, 927),
                (1018, 901),
                (1054, 935),
                (1077, 921),
                (1106, 956),
                (1155, 970),
                (1216, 1004),
                (1280, 987),
                (1346, 979),
                (1406, 933),
                (1426, 941),
                (1473, 904),
                (1518, 943),
                (1650, 982),
            ],
            [
                (1650, 990),
                (1810, 950),
                (1860, 964),
                (1937, 909),
                (1974, 957),
                (2010, 942),
                (2080, 991),
                (2150, 977),
                (2211, 938),
                (2350, 976),
            ],
        ],
        24,
    ),
    1060,
    [34, 61, 104],
    [175, 182, 185],
    [98, 128, 171],
    975,
)


def forest(hills, size, color, mist):
    # Draw the firs at double resolution, wrapping boughs across the seam.
    mask = Image.new("L", (2 * width, 2 * (bottom - top)))
    draw = ImageDraw.Draw(mask)
    contour = [*zip(2 * x, 2 * (hills - top)), (mask.width, 2 * (hills[0] - top))]
    draw.polygon([*contour, (mask.width, mask.height), (0, mask.height)], 255)
    for u in rng.integers(width, size=round(22 * width / size)):
        h = size * (0.2 + 0.8 * rng.random() ** 2)
        base = hills[u] - top + h * 0.11
        tip = base - h
        radius = h * rng.uniform(0.13, 0.21)
        for center in (u, u + width if u < radius else u - width):
            if center + radius < 0 or center - radius > width:
                continue
            if h < 12:
                draw.polygon(
                    [
                        (2 * center, 2 * tip),
                        (2 * (center - radius), 2 * base),
                        (2 * (center + radius), 2 * base),
                    ],
                    255,
                )
                continue
            draw.line((2 * center, 2 * tip, 2 * center, 2 * base), 255, max(1, int(h / 24)))
            for sign in (-1, 1):
                outline = [(center * 2, tip * 2)]
                for t in np.linspace(0.09, 0.89, int(h / 5)):
                    v = tip + h * t
                    reach = sign * radius * t**0.7 * rng.uniform(0.65, 1.14)
                    outline += [
                        (2 * (center + reach), 2 * (v + 0.085 * h)),
                        (2 * (center + 0.30 * reach), 2 * v),
                    ]
                draw.polygon([*outline, (2 * center, 2 * base)], 255)
    alpha = np.asarray(mask.resize((width, bottom - top), Image.Resampling.LANCZOS), dtype="f") / 255
    fog = clamp((y - hills.astype("f") + field(75, 6) * 4) / 48)
    for channel in range(3):
        view = band[..., channel]
        view += (color[channel] + fog * mist[channel] - view) * alpha


def village(center, level, count):
    """Distant clusters of windows along the contour, with soft amber bloom."""
    d = np.arange(-6, 7)
    r2 = d**2 + d[:, None] ** 2
    glow = 0.16 * np.exp(-r2 / 12) + np.exp(-r2 / 0.85)
    for _ in range(count):
        u = center + int(rng.normal(0, 14))
        v = int(level[u] - top + rng.normal(10, 2.8))
        band[v - 6 : v + 7, u - 6 : u + 7] += glow[..., None] * rng.uniform(0.45, 1.1) * [255, 139, 36]


valley = 1030 + noise(18) * 10 + noise(40) * 4
forest(valley, 9, [30, 56, 89], [55, 66, 75])
for center, count in [
    (400, 10),
    (905, 6),
    (1196, 11),
    (1250, 5),
    (1325, 7),
    (1932, 8),
    (2080, 12),
    (2174, 5),
    (2982, 9),
    (3690, 8),
]:
    village(center, valley, count)
opening = np.interp(
    x,
    [0, 780, 955, 1220, 1310, 1540, 1710, 2110, 2250, 2500, width],
    [0, 0, -35, 28, 21, -28, 0, 10, -20, 0, 0],
)
forest(1065 + opening * 0.54 + noise(16) * 10 + noise(53) * 4, 24, [16, 38, 64], [25, 35, 44])
forest(1113 + opening + noise(16) * 12 + noise(42) * 6, 81, [7, 20, 35], [0, 0, 0])

band += rng.normal(0, 0.85, band.shape[:2])[..., None]
image.paste(Image.fromarray(np.clip(band, 0, 255).astype("uint8")), (0, top))
image.paste((7, 20, 35), (0, bottom, width, height))
image.save(Path(__file__).resolve().parents[1] / "public/models/twilight.webp", quality=93)
