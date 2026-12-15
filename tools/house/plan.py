"""Wall centre lines in metres, as seen from above in the web viewer (+z south).
An opening is (kind, start, end, sill, head) measured along its wall.
"""

# The lab's door lining ends 7 cm past the centre line. The two adjoining
# walls are only skinned on the house side, leaving the original room intact.
WALLS = [
    # horizontal, constant z
    ("x", -5.6, -12, -6, [("window", -11.45, -8.25, .65, 2.56)]),
    ("x", -1.2, -12, -6, [("main", -7.39, -6.31, 0, 2.36)]),
    ("x", 2, -12, -7.75, []),
    ("x", 6, -12, -7.75, []),
    ("x", 6, -6, 6, [("lab", -1.22, 1.22, 0, 3.09)]),
    ("x", 9.2, -12, -9.2, [("window", -11.46, -9.74, 1.18, 2.49)]),
    ("x", 10.6, -9.2, -6, [("entry", -8.61, -6.59, 0, 2.68)]),
    ("x", 12.8, -6, 6, [
        ("window", -5.32, -2.53, 1.08, 2.75),
        ("window", -1.89, 1.89, .48, 3.18),
        ("window", 2.53, 5.46, .59, 2.75),
    ]),
    # vertical, constant x
    ("z", -12, -5.6, 9.2, [
        ("window", -4.77, -2.06, .68, 2.56),
        ("window", -.69, 1.49, 1.62, 2.56),
        ("window", 2.68, 5.32, .78, 2.56),
        ("window", 6.64, 8.42, 1.18, 2.49),
    ]),
    ("z", -9.2, 6, 10.6, [("laundry", 6.53, 7.59, 0, 2.36)]),
    ("z", -7.75, -1.2, 6, [
        ("bath", .37, 1.43, 0, 2.36),
        ("guest", 4.37, 5.43, 0, 2.36),
    ]),
    ("z", -6, -5.6, 12.8, [("passage", 6.42, 8.22, 0, 2.68)]),
    ("z", 6, 6, 12.8, [("window", 7.19, 11.92, .59, 2.75)]),
]

# Open zones share an uninterrupted floor. Private rooms have sliding doors.
ROOMS = {
    "Optics lab": (-6, -6, 6, 6),
    "Main bedroom": (-12, -5.6, -6, -1.2),
    "Bath": (-12, -1.2, -7.75, 2),
    "Guest room": (-12, 2, -7.75, 6),
    "Hall": (-7.75, -1.2, -6, 6),
    "Laundry": (-12, 6, -9.2, 9.2),
    "Entry": (-9.2, 6, -6, 10.6),
    "Gallery": (-6, 6, 1.85, 8.45),
    "Kitchen": (-6, 8.45, -2.2, 12.8),
    "Dining": (-2.2, 8.45, 1.85, 12.8),
    "Living": (1.85, 6, 6, 12.8),
}
