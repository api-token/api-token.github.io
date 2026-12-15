"""Structure, openings and exterior envelope shared by all furnishing passes."""
from geometry import (
    area, at, beam, block, brass, cedar, chalk, footprint, oak, obstacle, panel, pine,
    plaster, reed, slides, stone, umber, walnut, windows,
)
from plan import POCKETS, WALLS

EAVES = 4.23
RIDGE = 6.35
CEILING = 3.64
SKY = (.22, .43, 1)


def window(a, b, sill, head, side):
    width = b - a
    mid, h = (a + b) / 2, (sill + head) / 2
    x, z, r, t = footprint(mid, 0, width, .25)
    windows.extend([x, sill, z, r, head, t])
    area((mid, -side*.19, h), (mid, side*2, h-.7), 85*width*(head-sill),
         width*.94, SKY, head-sill)
    count = max(2, round(width/1.2))
    for i in range(count+1):
        block(walnut, (a + width*i/count, 0, h), (.075, .21, head-sill))
    for y in (head, sill):
        block(walnut, (mid, 0, y), (width+.075, .21, .085))
    block(oak, (mid, side*.065, sill+.04), (width+.19, .285, .045))


def slider(kind, a, b, head):
    mid, width = (a+b)/2, b-a
    # Hide the moving panel in the wall with its pull still exposed.
    dx = (width-.115) * POCKETS[kind]
    x, z, x1, z1 = footprint(mid, 0, width, .056)
    ex, ez, *_ = footprint(mid+dx, 0, width, .056)
    name = kind.title() + "Door"
    slides[name] = [x, z, x1, z1, round(ex-x, 4), round(ez-z, 4)]
    with at(mid, name=name):
        block(cedar, (0, 0, head/2), (width+.01, .04, head-.008), mode="Door")
        for side in [-1, 1]:
            block(pine, (0, .023*side, head/2), (width-.26, .006, head-.32), mode="Door")
            hand = (width/2-.062) * (-1 if dx > 0 else 1)
            block(brass, (hand, .024*side, 1.05), (.044, .008, .23), mode="Door")


def front_door(a, b, head):
    mid = (a+b)/2
    block(pine, (mid, 0, head/2), (1.42, .086, head))
    for left, right in [(a, mid-.71), (mid+.71, b)]:
        window(left, right, .31, head, -1)
        block(cedar, ((left+right)/2, 0, .15), (right-left, .16, .3))


def wall(axis, q, start, end, openings):
    great = axis == 'x' and start == -6
    top = EAVES if great or axis == 'z' and abs(q) == 6 else CEILING
    side = 1 if (axis, q) in [('x', -6), ('z', 6)] else -1
    frame = (0, q, 0, 0) if axis == 'x' else (q, 0, 0, 90)
    with at(*frame, name="Walls"):
        def infill(a, b, low, high):
            if high > low:
                block(plaster, ((a+b)/2, 0, (low+high)/2), (b-a, .16, high-low))

        edge = start
        for kind, a, b, low, high in openings:
            infill(edge, a, 0, top)
            obstacle((edge+a)/2, 0, a-edge, .16)
            infill(a, b, high, top)
            infill(a, b, 0, low)
            if low or kind == "entry":
                obstacle((a+b)/2, 0, b-a, .16)
            if kind == "window":
                window(a, b, low, high, side)
            elif kind == "entry":
                front_door(a, b, high)
            elif kind not in ("lab", "passage"):
                slider(kind, a, b, high)
            edge = b
        infill(edge, end, 0, top)
        obstacle((edge+end)/2, 0, end-edge, .16)
        if great:
            infill(-6, 6, top, RIDGE+.02)


WEST = [(-12.6, 2.1, 13.2, 16.2), (-12, 14, 12, 7.6), (-9, 18.65, 6, 1.7)]


def structure():
    with at(name="Floors"):
        for x, z, w, d in [(0, 12.75, 12, 13.5), *WEST]:
            block(stone, (x, z, -1.51), (w, d, 3), mode="Solid")
            panel(oak, (x-w/2, z+d/2, 0), (w, 0, 0), (0, -d, 0))
    for wall_spec in WALLS:
        wall(*wall_spec)

    with at(name="Roof"):
        for x, z, w, d in WEST:
            block(chalk, (x, z, CEILING+.06), (w+.12, d, .12))
        for side in (-1, 1):
            beam(cedar, (side*6.1, 12.75, EAVES+.039), (0, 12.75, RIDGE+.071), .14, 13.62)
