"""Surface details for the lab. The light bake stays separate so fine patterns survive denoising."""

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter, ImageFont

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


def california():
    # Hypsometric tints and hillshade preserve small valleys between the mesh vertices.
    with np.load(Path(__file__).resolve().parents[1] / "artwork/california.npz") as data:
        elevation = data["elevation"].astype("f")
    land = elevation > -1000
    h, w = land.shape
    colors = [
        "#6bb798",
        "#81cfa1",
        "#bbcb80",
        "#f6cf81",
        "#e89753",
        "#c7663a",
        "#e5ad73",
        "#fff0c4",
        "#fffbed",
    ]
    levels = [-86, 65, 300, 750, 1200, 1800, 2350, 2900, 3500]
    ramp = np.array([ImageColor.getrgb(c) for c in colors])
    rock = np.stack([np.interp(elevation, levels, channel) for channel in ramp.T], axis=-1)
    dy, dx = np.gradient(elevation.clip(0))
    shade = (0.96 + (dx + dy) / 360) / np.sqrt(1 + (dx**2 + dy**2) / 115000)
    rock *= np.clip(shade, 0.52, 1.32)[:, :, None]
    # Offset outlines pick out the coast and islands against the dark backing.
    mask = Image.fromarray(land.astype("uint8") * 255)
    image = Image.new("RGB", (w, h), "#0a2c37")
    draw = ImageDraw.Draw(image)
    for x in range(76, w - 26, 75):
        draw.line((x, 101, x, h - 32), "#183d46")
    for y in range(124, h - 30, 75):
        draw.line((30, y, w - 30, y), "#183d46")
    for radius, color in [(12, "#42767b"), (6, "#80a39a"), (2, "#ffda86")]:
        expanded = mask.filter(ImageFilter.MaxFilter(2 * radius + 1))
        edge = expanded.filter(ImageFilter.GaussianBlur(radius / 2)).point(lambda p: (p - 100) * 5)
        line = ImageChops.subtract(edge, edge.filter(ImageFilter.MinFilter(5 if radius == 2 else 3)))
        image.paste(color, (0, 0, w, h), line)
    image.paste(Image.fromarray(rock.clip(0, 255).astype("uint8")), mask=mask)
    gold, ivory = "#e6ae62", "#fff0c8"
    for inset in (11, 21):
        draw.rectangle((inset, inset, w - inset, h - inset), outline=gold, width=2)
    draw.text(
        (w // 2, 64), "C A L I F O R N I A", font=ImageFont.load_default(size=56), anchor="mm", fill=ivory
    )
    for x in (48, 605):
        draw.line((x, 65, x + 99, 65), gold, 2)
    # Compass rose in the open northeast corner.
    cx, cy = 557, 265
    draw.text((cx, cy - 108), "N", font=ImageFont.load_default(size=26), anchor="mm", fill=ivory)
    for r in (54, 69):
        draw.circle((cx, cy), r, outline=gold, width=2)
    for i in range(8):
        angle = pi * i / 4
        r = 87 if i % 2 == 0 else 45
        tip = cx + cos(angle) * r, cy + sin(angle) * r
        for sign, color in [(-1, ivory), (1, "#b47637")]:
            edge = cx - sign * sin(angle) * 11, cy + sign * cos(angle) * 11
            draw.polygon([(cx, cy), tip, edge], fill=color)
    draw.circle((cx, cy), 6, "#0a2c37")
    # The scale spans 200 km at 1.45 km per pixel.
    for x in (71, 140):
        draw.rectangle((x, 761, x + 69, 772), outline=ivory, width=2)
        draw.rectangle((x, 761, x + 34, 772), fill=ivory)
    draw.text((140, 796), "200 km", font=ImageFont.load_default(size=24), anchor="mm", fill=ivory)
    return image


def plates():
    # The three pure modes on the wavefront monitor (src/optics.js). Show signed
    # wavefront height before the cosine that turns it into bright and dark fringes.
    paper, ink, rust = "#ffefd0", "#102f3d", "#93381f"
    colors = [
        "#102e44", "#11526b", "#118384", "#63b7a8", "#b2dac1", "#ffebbb",
        "#ffca61", "#f79136", "#ed5933", "#c63824", "#842034",
    ]
    palette = np.array([ImageColor.getrgb(c) for c in colors], dtype="uint8")
    # Draw at three times the atlas resolution for smooth contours and lettering.
    scale = 3
    radius = 155 * scale
    axis = np.linspace(-1, 1, 2 * radius + 1, dtype="f")
    x, y = np.meshgrid(axis, axis)
    r2 = x * x + y * y
    aperture = Image.fromarray(r2 <= 1)
    modes = [
        ("Defocus", 2, 0, "2ρ² − 1", 2 * r2 - 1),
        ("Astigmatism", 2, 2, "ρ² cos 2θ", x * x - y * y),
        ("Coma", 3, 1, "(3ρ³ − 2ρ) cos θ", (3 * r2 - 2) * x),
    ]
    title = ImageFont.truetype("P052-Bold.otf", 54 * scale)
    formula = ImageFont.truetype("P052-Italic.otf", 32 * scale)
    symbol = ImageFont.truetype("P052-Italic.otf", 45 * scale)
    label = ImageFont.truetype("P052-Roman.otf", 24 * scale)
    image = Image.new("RGB", (1904, 544), paper)
    for i, (name, n, m, equation, wave) in enumerate(modes):
        plate = Image.new("RGB", (624 * scale, 544 * scale), paper)
        draw = ImageDraw.Draw(plate)
        for inset, width, color in [(14, 4, ink), (23, 1, rust)]:
            d = inset * scale
            draw.rectangle((d, d, plate.width - d, plate.height - d), outline=color, width=width * scale)

        cx, cy = 312 * scale, 218 * scale
        bands = ((wave + 1) * len(colors) / 2).clip(0, len(colors) - 1).astype("uint8")
        plate.paste(Image.fromarray(palette[bands]), (cx - radius, cy - radius), aperture)
        draw.circle((cx, cy), radius, outline=ink, width=3 * scale)
        draw.circle((cx, cy), radius + 6 * scale, outline=ink, width=2 * scale)
        for deg in range(0, 360, 5):
            a = deg * pi / 180
            length = 16 if deg % 45 == 0 else 9 if deg % 15 == 0 else 4
            ticks = [(cx + r * scale * cos(a), cy + r * scale * sin(a)) for r in (164, 164 + length)]
            draw.line(ticks, ink, (3 if deg % 45 == 0 else 2) * scale)

        # Zernike indices and a common scale for the unit-peak polynomials.
        draw.text((63 * scale, cy + 13 * scale), "Z", font=symbol, fill=ink, anchor="ls")
        for digit, dy in [(m, -9), (n, 20)]:
            draw.text((94 * scale, cy + dy * scale), str(digit), font=label, fill=ink, anchor="ls")
        for h in (160, 276):
            draw.line((59 * scale, h * scale, 108 * scale, h * scale), rust, 2 * scale)
        for k, color in enumerate(colors):
            h = cy + (5 - k) * 15 * scale
            draw.rectangle((528 * scale, h - 7 * scale, 555 * scale, h + 7 * scale), fill=color)
        for value, dy in [("+1", -98), ("−1", 116)]:
            draw.text((542 * scale, cy + dy * scale), value, font=label, anchor="ms", fill=ink)

        draw.text((cx, 454 * scale), name, font=title, anchor="ms", fill=ink)
        draw.text((cx, 501 * scale), equation, font=formula, anchor="ms", fill=rust)
        gap = draw.textlength(equation, font=formula) / 2 + 18 * scale
        for side in (-1, 1):
            draw.line((cx + side * gap, 491 * scale, cx + side * 196 * scale, 491 * scale), rust, 2 * scale)
        image.paste(plate.resize((624, 544), Image.Resampling.LANCZOS), (640 * i, 0))
    return image


atlas.paste(grain(), (0, 0))
atlas.paste(kilim(), (8, 552))
atlas.paste(california(), (1280, 544))
atlas.paste(plates(), (8, 1496))
atlas.save(Path(__file__).resolve().parents[1] / "public/models/finishes.webp", quality=79)
