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
    w, h = 1248, 864
    rust, madder, ink, teal, flax, ochre = map(
        ImageColor.getrgb, ("#b94c31", "#782735", "#173740", "#43857c", "#f7daa1", "#e69b43")
    )
    y, x = np.ogrid[:h // 2, :w // 2]
    x, y = np.minimum(x, w // 2 - 1 - x), np.minimum(y, h // 2 - 1 - y)
    rug = np.full((h // 2, w // 2, 3), rust, dtype="uint8")

    def bands(distance, layers):
        for radius, color in layers:
            rug[distance <= radius] = color

    u, v = x - 36, y - 36
    a, b = abs(u % 92 - 45.5), abs(v % 90 - 44.5)
    diamond = a // 4 + b // 4
    alt = (u // 92 + v // 90) % 2 == 0
    bands(diamond, [(10, madder), (9, ochre), (8, ink), (6, flax), (5, teal), (3, ink)])
    rug[alt & (diamond == 9)] = teal
    rug[alt & ((diamond == 5) | (diamond == 4))] = madder
    star = np.minimum(np.maximum(a, b), (a + b) * 0.72)
    bands(star, [(9, ochre), (5, madder), (2, flax)])
    bands(abs(a - 21) + abs(b - 21), [(13, madder), (10, flax), (7, ink), (3, ochre)])
    gap = (46 - a) // 3 + (45 - b) // 3
    bands(gap, [(7, madder), (6, ink), (4, ochre), (3, rust), (1, flax), (0, ink)])

    edge, along = np.minimum(x, y), np.maximum(x, y)
    bands(edge, [(35, madder), (32, flax), (30, madder), (26, ink)])
    chain = np.where(along < 24, abs(along - 17.5), abs(along % 24 - 11.5))
    bands(chain // 2 + abs(edge - 17.5) // 2, [(5, teal), (3, flax), (2, madder), (0, ochre)])
    rug[(edge >= 27) & (edge < 29)] = ochre
    bands(edge, [(8, ochre), (6, rust), (2, flax), (1, madder)])
    rug[(edge >= 3) & (edge < 7) & (along % 6 < 3)] = ink

    y, x = np.ogrid[:h, :w]
    dye = noise(w, h, 36, 25)
    yarn = noise(w, h, w, h)
    warp = noise(w, h, 1, h)
    offset = np.rint(warp).clip(-1, 1).astype(int)
    cloth = rug[y // 2, ((x + offset) // 2) % (w // 2)]
    wear = 0.07 * dye + 0.065 * yarn + 0.04 * warp
    wear += 0.08 * np.cos(pi * x / 2) + 0.055 * np.cos(pi * (x // 2 + y // 2))
    return Image.fromarray((cloth * (1 + wear[:, :, None])).clip(0, 255).astype("uint8"))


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
    image = Image.new("RGB", (1904, 544), paper)

    def line(points, color, width=3):
        draw.line([(x * scale, y * scale) for x, y in points], color, round(width * scale), joint="curve")

    def disc(x, y, r, color, outline=None, width=2):
        draw.circle((x * scale, y * scale), r * scale, fill=color, outline=outline, width=width * scale)

    def text(x, y, s, color):
        draw.text((x * scale, y * scale), s, font=formula, anchor="mm", fill=color)

    def interference():
        # Young's double slit. Gold marks wave crests, teal the regions where
        # the two waves reinforce. The screen shows time-averaged intensity.
        slit, screen, wavelength = 162, 496, 33
        top, bottom = 141, 283
        for x in range(slit - wavelength, 59, -wavelength):
            line([(x, 73), (x, 351)], gold, 4)
        for y in (top, bottom):
            line([(58, y), (144, y)], cream)
            line([(132, y - 8), (144, y), (132, y + 8)], cream)

        x = np.arange((screen - slit) * scale + 1, dtype="f") / scale
        y = np.arange(71 * scale, 353 * scale, dtype="f")[:, None] / scale
        a = np.hypot(x, y - top) * (2 * pi / wavelength)
        b = np.hypot(x, y - bottom) * (2 * pi / wavelength)
        power = np.cos((a - b) / 2) ** 2
        field = np.empty((*power.shape, 3), dtype="uint8")
        field[:] = ImageColor.getrgb(ink)
        field[power > 0.65] = ImageColor.getrgb("#134b57")
        field[power > 0.9] = ImageColor.getrgb("#196565")
        field[(np.cos(a) > 0.95) | (np.cos(b) > 0.95)] = ImageColor.getrgb(gold)
        plate.paste(Image.fromarray(field), (slit * scale, 71 * scale))

        for lo, hi in [(69, top - 8), (top + 8, bottom - 8), (bottom + 8, 355)]:
            line([(slit, lo), (slit, hi)], aqua, 10)
        line([(screen, 69), (screen, 355)], aqua, 4)
        fringes = Image.fromarray((power[:, -1:, None] * ImageColor.getrgb(gold)).astype("uint8"))
        plate.paste(fringes.resize((49 * scale, fringes.height)), (507 * scale, 71 * scale))

    def polarization():
        # Project the two transverse electric field components onto the print.
        period, radius = 110, 57

        def project(x, u=0, v=0):
            # The plate's long axis (slope, -1) is perpendicular to the beam (1, slope).
            slope = 0.18
            x += 0.51 * u
            return x + slope * v, 212 + (x - 305) * slope - v

        def linear(x):
            return project(x, 0, radius * sqrt(2) * sin(2 * pi * (x - 80) / period))

        def circular(t):
            x = 351 + period * t / (2 * pi)
            return project(x), project(x, radius * cos(t), radius * sin(t))

        # Draw the outgoing wave behind the plate and the incoming wave on its near face.
        line([project(311), project(566)], cream)
        line([(553, 247), project(566), (550, 265)], cream)
        for t in np.linspace(-pi, 3.5 * pi, 73):
            line(circular(t), "#db9537" if cos(t) > 0 else "#427d81", 2.5)
        # Shade the back half of each turn to distinguish the helix from a sine wave.
        for i in range(-1, 4):
            start, end = max(-1, i - 0.5), i + 0.5
            tips = [circular(t)[1] for t in np.linspace(start * pi, end * pi, 90)]
            line(tips, gold if i % 2 == 0 else "#d87f30", 6)

        # A quarter-wave plate at 45° splits the input into equal components
        # and delays one by a quarter cycle, giving a constant-magnitude field.
        for x, fill, border in [(311, "#0c4d63", "#31878b"), (300, "#155565", aqua)]:
            rim = [project(x, 111 * cos(t), 111 * sin(t)) for t in np.linspace(0, 2 * pi, 150)]
            draw.polygon([(u * scale, v * scale) for u, v in rim], fill, outline=border, width=4 * scale)
        line([project(300), project(300, 68, -68)], aqua, 4)
        line([project(300, 45, -63), project(300, 68, -68), project(300, 65, -53)], aqua, 4)
        text(316, 154, "λ/4", cream)

        line([project(60), project(300)], cream)
        for x in range(80, 301, 6):
            line([project(x), linear(x)], "#bf8539")
        line([linear(x) for x in range(80, 301)], gold, 6)
        disc(*project(300), 6, cream)
        text(141, 335, "Linear", cream)
        text(466, 89, "Circular", cream)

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
        text(fx, cy - 40, "F", cream)
        # Focal length dimension, measured from the rear vertex.
        for x in (vertex, fx):
            for yy in range(205, 331, 14):
                line([(x, yy), (x, yy + 6)], aqua, 2)
            line([(x, 335), (x, 357)], aqua, 2)
        line([(vertex, 346), (fx, 346)], aqua, 2)
        text(vertex + f / 2, 315, "f", cream)

    prints = [
        ("Interference", "I ∝ cos²(Δφ / 2)", interference),
        ("Polarization", "Δφ = π / 2", polarization),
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
