"""Frame-and-panel cases, low window seats and the library wall."""

from random import Random

from accessories import bookcloth, books, bowl, lamp, malachite, orrery, turntable, vase
from beds import pillow
from botanical import bouquet, greenery
from decor import gilt, honey, linen, rust, velvet
from geometry import (
    area,
    at,
    black,
    block,
    brass,
    cedar,
    oak,
    obstacle,
    panel,
    pine,
    plaster,
    reed,
    rod,
    stone,
    umber,
    walnut,
)
from lighting import amber

rng = Random(391)


def handle(x, z, h, side, width):
    """Brass loop with a pair of rectangular escutcheons."""
    span = 0.083 if side else min(0.114, width * 0.24)
    u, v = (0, span) if side else (span, 0)
    for s in (-1, 1):
        block(brass, (x + s * u, z + 0.014, h + s * v), (0.026, 0.03, 0.034), mode="Solid")
    rod(brass, (x - u, z + 0.029, h - v), (x + u, z + 0.029, h + v), 0.009, 8, mode="Solid")


def leaf(x, z, y, width, height, mat, side=0):
    """Inset field on a cupboard or the front of a deep drawer."""
    block(walnut, (x, z + 0.014, y), (width - 0.009, 0.03, height - 0.011))
    if height > 0.33:
        face = z + 0.041
        block(mat, (x, face - 0.008, y), (width - 0.082, 0.016, height - 0.087))
        if height > 0.64:
            face = z + 0.0475
            block(cedar, (x, face - 0.0045, y), (width - 0.151, 0.009, height - 0.168))
            for s in (-1, 1):
                for dy in (-0.297, 0.297):
                    block(
                        mat, (x + s * (width / 2 - 0.123), z + 0.051, y + dy * height), (0.022, 0.012, height * 0.247)
                    )
            # A tiny marquetry motif sits at the head of each tall leaf.
            a = min(0.112, width * 0.152)
            for r, wood, offset in [(a, oak, 0.049), (0.67 * a, mat, 0.051)]:
                panel(wood, (x, z + offset, y + 0.273 * height - r), (r, 0, r), (-r, 0, r))
    else:
        face = z + 0.038
        block(mat, (x, face - 0.007, y), (width - 0.06, 0.014, height - 0.051))
    handle(x + side * (width / 2 - 0.089), face, min(y, 1.22), side, width)


def cabinet(w, d, h, layout, mat=cedar):
    """Each pair of letters is a pair of doors. Digits specify drawer counts."""
    tall = h > 1.3
    z, stop = d / 2 - 0.08, h - (0.154 if tall else 0.08)
    base = 0.155 if h > 0.55 else 0.056
    width = (w - 0.19) / len(layout)
    block(umber, (0, -0.027, (base + stop) / 2), (w - 0.108, d - 0.105, stop - base))
    for s in (-1, 1):
        for t in (-1, 1):
            block(walnut, (s * (w / 2 - 0.074), t * (d / 2 - 0.099), stop / 2), (0.08, 0.078, stop))
        block(walnut, (s * (w / 2 - 0.062), -0.032, (stop + base) / 2), (0.036, d - 0.108, stop - base))
    for y, size, m, trim in [
        (base - 0.023, 0.046, walnut, 0.061),
        (stop + 0.014, 0.028, walnut, 0.042),
        (stop + 0.033, 0.01, oak, 0.039),
        (h - 0.021, 0.042, walnut, 0),
    ]:
        block(m, (0, 0, y), (w - trim, d - trim, size))
    if tall:
        block(mat, (0, 0, h - 0.078), (w - 0.069, d - 0.072, 0.078))
        block(oak, (0, 0, h - 0.048), (w - 0.034, d - 0.043, 0.013))
    for i, key in enumerate(layout):
        x = width * (i + 0.5 - len(layout) / 2)
        if key.isdigit():
            step = (stop - base) / int(key)
            for j in range(int(key)):
                leaf(x, z, base + step * (j + 0.5), width, step, mat)
        else:
            step = 0.317 if tall else 0
            if tall:
                leaf(x, z, base + 0.155, width, 0.307, mat)
            leaf(x, z, (stop + base + step) / 2, width, stop - base - step, mat, 1 if key == "L" else -1)


def bedside_clock():
    block(walnut, (0, 0, 0.013), (0.136, 0.081, 0.026), 0.006)
    with at(h=0.096):
        rod(brass, (0, -0.032, 0), (0, 0.032, 0), 0.079, 24, mode="Solid")
        rod(plaster, (0, 0.032, 0), (0, 0.035, 0), 0.068, 24, mode="Solid")
        for x, y in [(0, 0.058), (0, -0.058), (-0.058, 0), (0.058, 0)]:
            rod(brass, (x, 0.035, y), (x, 0.038, y), 0.005, 6, mode="Solid")
        for x, y in [(-0.029, 0.017), (0.024, 0.043)]:
            rod(black, (0, 0.039, 0), (x, 0.039, y), 0.004, 6, mode="Solid")
        rod(brass, (0, 0.035, 0), (0, 0.046, 0), 0.007, 8, mode="Solid")


def casework(name, w, d, h):
    if name in ("Wardrobe", "Guest wardrobe"):
        cabinet(w, d, h, "LRLRLR" if w > 3 else "LRLR", pine if w > 3 else oak)
    elif name.endswith((" left", " right")):
        cabinet(w, d, h, "2")
        left = name.endswith(" left")
        s = -1 if left else 1
        lamp(s * 0.065, -0.066, h, 0.94 if w > 0.7 else 0.83)
        if left:
            books(0.156, 0.117, h, 2, 0.247)
        elif name == "Main right":
            with at(-0.18, 0.122, h, 24):
                bedside_clock()
        else:
            bowl(-0.17, 0.105, h, 0.104, rust)
    elif name == "Library":
        library(w, d, h)
    elif name == "Dresser":
        cabinet(w, d, h, "3343")
        with at(-1.045, 0, h):
            bouquet(0.81, 4)
        bowl(-0.46, 0.07, h, 0.149, malachite)
        books(0.819, 0.026, h, 3, 0.365)
        vase(1.12, -0.021, h, 0.339, pine)
    elif name == "Music cabinet":
        cabinet(w, d, h, "LR3LR", pine)
        with at(-0.24, 0, h):
            turntable()
        books(0.39, -0.021, h, 3)
        for x in (-1.18, 1.18):
            block(umber, (x, 0, h + 0.19), (0.26, 0.241, 0.38))
            block(pine, (x, 0.123, h + 0.19), (0.226, 0.012, 0.345))
            for y, r in [(0.123, 0.092), (0.274, 0.042)]:
                rod(black, (x, 0.126, h + y), (x, 0.14, h + y), r, 20)
                rod(stone, (x, 0.138, h + y), (x, 0.153, h + y), r * 0.78, 20, r * 0.38)
    elif name == "Atlas chest":
        cabinet(w, d, h, "4444")
        with at(0.174, 0, h):
            orrery()
        books(-0.827, 0.016, h, 3, 0.381)
        with at(1.216, 0, h):
            greenery(0.529, 5)
    elif name == "Buffet":
        cabinet(w, d, h, "LR3LR")
        for i, (x, size) in enumerate([(-1.29, 0.48), (-0.971, 0.341), (1.22, 0.53)]):
            vase(x, -0.045, h, size, [malachite, rust, plaster][i])
        bowl(0.068, 0.053, h, 0.218, velvet)
        books(0.795, 0.007, h, 2, 0.31)
    elif name == "Print cabinet":
        cabinet(w, d, h, "3LR3", pine)
        books(0.89, 0, h, 3, 0.32)
        vase(1.237, -0.011, h, 0.387, rust)
        with at(-1.137, 0, h):
            greenery(0.53, 3)
    else:
        raise ValueError(name)


def volumes(x, z, y, length):
    """Bound books share a single page block. Vary the bindings in small sets."""
    pos = x - length / 2
    while pos < x + length / 2 - 0.041:
        count = rng.randrange(2, 6)
        mat = rng.choice(bookcloth)
        height = rng.uniform(0.227, 0.327)
        for i in range(count):
            w = min(rng.uniform(0.048, 0.085), x + length / 2 - pos)
            if w < 0.029:
                return
            h = height * rng.uniform(0.928, 1.05)
            front = z + rng.uniform(-0.01, 0.01)
            mid = pos + w / 2
            block(mat, (mid, front - 0.104, y + h / 2), (w - 0.004, 0.208, h), mode="Soft")
            block(plaster, (mid, front - 0.105, y + h - 0.002), (w - 0.014, 0.184, 0.007), mode="Soft")
            for band, span in [(0.15, 0.012), (0.68, 0.023), (0.82, 0.008)]:
                block(gilt, (mid, front + 0.002, y + band * h), (w * 0.75, 0.004, span), mode="Soft")
            pos += w


def library(w, d, h):
    """Book bays over closed cabinets, with continuous concealed shelf lights."""
    cabinet(w, d, 0.846, "LRLRLR", pine)
    block(umber, (0, -d / 2 + 0.072, (h + 0.79) / 2), (w - 0.153, 0.053, h - 0.79))
    pitch, step = (w - 0.175) / 3, 0.421
    for i in range(4):
        x = (i - 1.5) * pitch
        block(walnut, (x, -0.033, (h + 0.791) / 2), (0.075, d - 0.092, h - 0.798))
        block(cedar, (x, 0.201, (h + 0.78) / 2), (0.09, 0.053, h - 0.796))
    for i in range(3):
        x = (i - 1) * pitch
        for j in range(5):
            y = 0.846 + step * j
            if j:
                block(walnut, (x, -0.038, y - 0.024), (pitch - 0.073, d - 0.115, 0.048))
                block(cedar, (x, 0.182, y - 0.027), (pitch - 0.062, 0.021, 0.056))
            with at(x, 0.031, y):
                if (i, j) in [(0, 1), (1, 3), (2, 0)]:
                    books(-0.207, 0, 0, 3, 0.322)
                    vase(0.224, 0, 0, 0.312, reed)
                elif (i, j) in [(2, 3), (0, 4)]:
                    with at(-0.262, 0):
                        greenery(0.316, i + 3)
                    volumes(0.187, 0.093, 0, 0.547)
                else:
                    volumes(-0.032, 0.093, 0, rng.uniform(0.73, 0.931))
    for y, width, depth, mat in [
        (h - 0.129, w - 0.069, d - 0.07, cedar),
        (h - 0.086, w - 0.044, d - 0.051, oak),
        (h - 0.04, w, d - 0.005, walnut),
    ]:
        block(mat, (0, 0, y), (width, depth, 0.08))
    for y in [1.644, 2.486, 2.928]:
        area((0, 0.184, y - 0.008), (0, 0.036, y - 0.322), 12, 0.066, amber, w - 0.217)

    # Portable steps park against the end panel, clear of the cupboard doors.
    with at(w / 2 + 0.39, 0.07):
        obstacle(0, 0, 0.69, 0.4)
        for s in (-1, 1):
            block(walnut, (0, s * 0.16, 0.021), (0.67, 0.046, 0.042))
        for i in (-1, 0, 1):
            x, top = i * 0.23, (2 - i) * 0.21
            block(oak, (x, 0, top - 0.015), (0.23, 0.4, 0.03))
            leg = top - 0.03 - 0.042
            for s in (-1, 1):
                block(walnut, (x, s * 0.16, 0.042 + leg / 2), (0.144, 0.038, leg))


def bench(name, w, d, h):
    back = name == "Gallery bench"
    seat = 0.488 if back else h
    base = seat - 0.127
    if name in ("Lake seat", "Dining seat"):
        cabinet(w, d, base, "111")
    else:
        for s in [-1, 1]:
            for q in [-1, 1]:
                block(walnut, (s * (w / 2 - 0.093), q * (d / 2 - 0.094), base / 2), (0.115, 0.114, base))
            block(walnut, (0, s * (d / 2 - 0.088), base - 0.073), (w - 0.223, 0.051, 0.125))
        block(cedar, (0, 0, base - 0.025), (w, d, 0.05))
    mat = velvet if name in ("Lake seat", "Bed bench") else rust
    n = 3 if w > 2.4 else 1
    width = (w - 0.072) / n
    sill_inset = 0.108 if name == "Lake seat" else 0
    for i in range(n):
        x = (i + 0.5 - n / 2) * width
        block(mat, (x, sill_inset / 2, seat - 0.063), (width - 0.009, d - sill_inset - 0.07, 0.126), 0.049)
        block(honey, (x, sill_inset / 2, seat - 0.051), (width - 0.012, d - sill_inset - 0.067, 0.009), 0.004)
    if back:
        block(walnut, (0, -d / 2 + 0.032, (h + base) / 2), (w, 0.063, h - base))
        block(oak, (0, -d / 2 + 0.042, h - 0.029), (w, 0.085, 0.058))
    if n > 1:
        if name == "Dining seat":
            inset, depth, rise = 0.52, -0.062, 0.194
        elif back:
            inset, depth, rise = 0.377, -0.122, 0.191
        else:
            inset, depth, rise = 0.377, -0.135, 0.198
        for s in [-1, 1]:
            with at(s * (w / 2 - inset), depth, seat + rise, s * 16):
                pillow(0.556, 0.402, 0.12, 0.358, (rust if mat == velvet else velvet, honey, linen), s)
