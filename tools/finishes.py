"""Surface details for the lab. The light bake stays separate so fine patterns survive denoising."""

from math import cos, pi, sin, sqrt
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
    paper, ink, rust = "#ffefd0", "#102f3d", "#93381f"
    aqua, gold, cream = "#65d6ce", "#ffb640", "#fff4d1"
    # Supersample the three 624 × 544 prints above the sofa.
    scale = 3
    title = ImageFont.truetype("P052-Bold.otf", 54 * scale)
    formula = ImageFont.truetype("P052-Italic.otf", 32 * scale)
    label = ImageFont.truetype("P052-Roman.otf", 34 * scale)
    image = Image.new("RGB", (1904, 544), paper)

    def line(points, color, width=3):
        draw.line([(x * scale, y * scale) for x, y in points], color, round(width * scale), joint="curve")

    def disc(x, y, r, color, outline=None, width=2):
        draw.circle((x * scale, y * scale), r * scale, fill=color, outline=outline, width=width * scale)

    def text(x, y, s, color, font=label):
        draw.text((x * scale, y * scale), s, font=font, anchor="mm", fill=color)

    def interference():
        # Equal-amplitude, in-phase sources separated by 190 px. A path
        # difference of one wavelength (55 px) restores full brightness.
        y, x = np.mgrid[-169 * scale : 169 * scale, -270 * scale : 270 * scale].astype("f") / scale
        r1, r2 = np.hypot(x + 95, y), np.hypot(x - 95, y)
        phase = 2 * pi * (r1 - r2) / 55
        power = np.cos(phase / 2) ** 2
        colors = ["#0a2136", "#0e354a", "#125268", "#13757c", "#3eaaa1", "#a8d6b4", "#ffdb81", "#ffac38"]
        palette = np.array([ImageColor.getrgb(c) for c in colors], dtype="uint8")
        bands = (power * len(colors)).clip(0, len(colors) - 1).astype("uint8")
        art = Image.fromarray(palette[bands])
        plate.paste(art, (42 * scale, 43 * scale))
        for x in (312 - 95, 312 + 95):
            disc(x, 212, 15, ink, cream, 3)
            disc(x, 212, 6, cream)

    def polarizer(x, degree, light):
        text(x, 90, f"{degree}°", cream)
        disc(x, 210, 77, light, aqua, 3)
        a = degree * pi / 180
        c, s = cos(a), sin(a)

        def rotate(d, h):
            return (x + d * c + h * s, 210 - d * s + h * c)

        hatch = "#914124" if degree != 90 else "#21616e"
        for h in range(-60, 61, 15):
            r = sqrt(70**2 - h * h)
            line([rotate(-r, h), rotate(r, h)], hatch, 2)
        arrow = ink if degree == 0 else cream
        line([rotate(-60, 0), rotate(60, 0)], arrow, 7)
        for k in (-1, 1):
            line([rotate(k * 46, -12), rotate(k * 60, 0), rotate(k * 46, 12)], arrow, 6)
        text(x, 338, f"{round(100 * c * c)}%", gold)

    def polarization():
        # Rotate the transmission axis relative to horizontal input polarization.
        polarizer(139, 0, "#ffb632")
        polarizer(312, 45, "#bd792e")
        polarizer(485, 90, "#071e30")

    def focus():
        # Plano-asphere. From the flat entrance to F every ray has the same
        # optical path length n*t + hypot(F - x, h).
        vertex, cy, f, n = 267, 195, 192, 1.52
        fx = vertex + f

        def surface(h):
            a = (n - 1) * f
            return vertex - h * h / (a + sqrt(a * a + (n * n - 1) * h * h))

        outline = [(188, cy - 129)] + [(surface(h), cy + h) for h in range(-129, 130)] + [(188, cy + 129)]
        draw.polygon(
            [(x * scale, y * scale) for x, y in outline], "#156371", outline=aqua, width=3 * scale
        )
        line([(surface(h) - 7, cy + h) for h in range(-122, 123)], "#2d959b", 5)
        for h in range(-111, 112, 37):
            x = surface(h)
            line([(65, cy + h), (x, cy + h), (557, cy - h * (557 - fx) / (fx - x))], gold, 5)
            line([(106, cy + h - 8), (119, cy + h), (106, cy + h + 8)], gold, 4)
        disc(fx, cy, 9, cream)
        text(fx, cy - 40, "F", cream, formula)
        # Focal length dimension, measured from the rear vertex.
        for x in (vertex, fx):
            for yy in range(205, 331, 14):
                line([(x, yy), (x, yy + 6)], aqua, 2)
            line([(x, 335), (x, 357)], aqua, 2)
        line([(vertex, 346), (fx, 346)], aqua, 2)
        text(vertex + f / 2, 315, "f", cream, formula)

    prints = [
        ("Interference", "I ∝ cos²(Δφ / 2)", interference),
        ("Polarization", "T = cos² θ", polarization),
        ("Focusing", "f = 350 mm", focus),
    ]
    for i, (name, equation, draw_art) in enumerate(prints):
        plate = Image.new("RGB", (624 * scale, 544 * scale), paper)
        draw = ImageDraw.Draw(plate)
        for inset, width, color in [(14, 4, ink), (23, 1, rust)]:
            d = inset * scale
            draw.rectangle((d, d, plate.width - d, plate.height - d), outline=color, width=width * scale)
        draw.rectangle((42 * scale, 43 * scale, 582 * scale, 381 * scale), fill=ink)
        draw_art()
        draw.rectangle((41 * scale, 42 * scale, 583 * scale, 382 * scale), outline=ink, width=3 * scale)
        draw.text((312 * scale, 449 * scale), name, font=title, anchor="ms", fill=ink)
        draw.text((312 * scale, 501 * scale), equation, font=formula, anchor="ms", fill=rust)
        gap = draw.textlength(equation, font=formula) / 2 + 18 * scale
        for side in (-1, 1):
            draw.line(
                (312 * scale + side * gap, 491 * scale, (312 + side * 200) * scale, 491 * scale),
                rust,
                2 * scale,
            )
        image.paste(plate.resize((624, 544), Image.Resampling.LANCZOS), (640 * i, 0))
    return image


atlas.paste(grain(), (0, 0))
atlas.paste(kilim(), (8, 552))
atlas.paste(california(), (1280, 544))
atlas.paste(plates(), (8, 1496))
atlas.save(Path(__file__).resolve().parents[1] / "public/models/finishes.webp", quality=79)
