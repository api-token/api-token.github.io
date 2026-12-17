"""Wall centre lines in metres, as seen from above in the web viewer (+z south).
An opening is (kind, start, end, sill, head) measured along its wall.
"""

# The gallery widens at the porch doors beyond the end of the kitchen.
GALLERY_WALL = -10.2
GALLERY_RETURN = -12
LAKE_WINDOW = ("window", -2.05, 2.05, 0.43, 4.15)

# The lab's door lining ends 7 cm past the centre line. The back of each
# adjoining wall sits behind the original plaster.
WALLS = [
    # horizontal, constant z
    (
        "x",
        -6,
        -19.2,
        -6,
        [
            # A solid central wall for the headboard, with a view on either side.
            ("window", -18.66, -17.17, 0.76, 3.02),
            ("window", -14.03, -12.54, 0.76, 3.02),
            ("window", -10.64, -6.76, 0.68, 3.02),
        ],
    ),
    (
        "x",
        1.2,
        -19.2,
        -6,
        [
            ("main", -13.02, -11.96, 0, 2.56),
            ("guest", -10.84, -9.78, 0, 2.56),
        ],
    ),
    ("x", 3.72, -9.52, -6, []),
    ("x", 6, -19.2, -6, [("passage", -12.23, -10.57, 0, 2.95)]),
    ("x", 6, -6, 6, [("lab", -1.22, 1.22, 0, 3.09)]),
    # Leave the full span between the pantry and the entry corner open to dining.
    ("x", 10.2, -19.2, -17, []),
    ("x", 10.2, GALLERY_WALL, -6, [("passage", -8.18, -6.46, 0, 2.95)]),
    ("x", 17.8, -18, GALLERY_RETURN, [("window", -17.22, -12.78, 1.08, 3.02)]),
    ("x", 17.8, GALLERY_RETURN, GALLERY_WALL, []),
    (
        "x",
        19.5,
        GALLERY_RETURN,
        -6,
        [
            ("window", -11.61, -10.49, 1.28, 3.04),
            ("entry", -10.09, -7.91, 0, 3.04),
            ("window", -7.51, -6.39, 1.28, 3.04),
        ],
    ),
    (
        "x",
        19.5,
        -6,
        6,
        [
            ("window", -5.46, -2.43, 0.56, 3.54),
            LAKE_WINDOW,
            ("window", 2.43, 5.46, 0.56, 3.54),
        ],
    ),
    # vertical, constant x
    (
        "z",
        -19.2,
        -6,
        10.2,
        [
            ("window", -5.12, -0.04, 0.59, 3.02),
            ("window", 2.09, 5.11, 1.42, 3.02),
            ("window", 6.54, 9.66, 0.68, 3.02),
        ],
    ),
    ("z", -18, 10.2, 17.8, [("window", 14.28, 16.97, 1.08, 3.02)]),
    ("z", -13.2, 1.28, 6, [("bath", 3.05, 4.19, 0, 2.56)]),
    ("z", GALLERY_RETURN, 17.8, 19.5, []),
    ("z", GALLERY_WALL, 10.2, 17.8, [("passage", 14.74, 16.56, 0, 2.95)]),
    ("z", -11.4, -6, 1.2, []),
    (
        "z",
        -9.6,
        1.28,
        6,
        [
            ("laundry", 1.48, 2.53, 0, 2.56),
            ("powder", 4.77, 5.82, 0, 2.56),
        ],
    ),
    (
        "z",
        -6,
        -6,
        19.5,
        [
            ("passage", 7.37, 9.88, 0, 3.24),
            ("passage", 16.33, 18.35, 0, 3.24),
        ],
    ),
    (
        "z",
        6,
        6,
        19.5,
        [
            ("window", 6.93, 10.63, 0.56, 3.54),
            ("window", 14.93, 18.56, 0.56, 3.54),
        ],
    ),
]

ROOMS = {
    "Optics lab": (-6, -6, 6, 6),
    "Main bedroom": (-19.2, -6, -11.4, 1.2),
    "Guest room": (-11.4, -6, -6, 1.2),
    "Bath": (-19.2, 1.2, -13.2, 6),
    "Hall": (-13.2, 1.2, -9.6, 6),
    "Laundry": (-9.6, 1.2, -6, 3.72),
    "Powder room": (-9.6, 3.72, -6, 6),
    "Dining": (-19.2, 6, -6, 10.2),
    "Kitchen": (-18, 10.2, GALLERY_WALL, 17.8),
    "Entry gallery": (GALLERY_WALL, 10.2, -6, 19.5),
    "Great room": (-6, 6, 6, 19.5),
}

# -1 stows toward the lower coordinate on the wall, +1 toward the higher.
POCKETS = {"main": -1, "guest": 1, "bath": -1, "laundry": 1, "powder": -1}

# A roofed lookout, enclosed by a balustrade along all three open edges.
PORCH = (-11, 19.5, -7, 21.5)
ENTRY_SPAN = 1.36


def room_at(x, z):
    if GALLERY_RETURN < x <= GALLERY_WALL and ROOMS["Kitchen"][3] < z < PORCH[1]:
        return "Entry gallery"
    for name, (left, back, right, front) in ROOMS.items():
        if left < x < right and back < z < front:
            return name
    if PORCH[0] < x < PORCH[2] and PORCH[1] < z < PORCH[3]:
        return "Porch"
    return None
