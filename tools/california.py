"""Prepare the wall map from NOAA ETOPO 2022 and the Census cartographic state boundary.

Run only to refresh the source terrain. Pass the directory containing the two surface
GeoTIFFs and the Census ZIP described in the README. Normal Blender builds are offline.
"""

import sys
from pathlib import Path

import numpy as np
import shapefile
from PIL import Image, ImageDraw
from pydelatin import Delatin
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates

source = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1] / "artwork"

# California Albers, north up. Each map pixel spans 1.45 km on the ground.
w, h = 752, 928
step, west, north = 1450, -462000, 616600
projection = Transformer.from_crs(4269, 3310, always_xy=True)
# Sample pixel centers on a finer outline so narrow channels such as the Golden Gate stay open.
scale = 8
mask = Image.new("1", (w * scale, h * scale))
draw = ImageDraw.Draw(mask)
with shapefile.Reader(str(source / "cb_2024_us_state_500k.zip")) as states:
    state = next(r.shape for r in states.iterShapeRecords() if r.record.STUSPS == "CA")
    for polygon in state.__geo_interface__["coordinates"]:
        for i, ring in enumerate(polygon):
            xy = projection.itransform(ring)
            draw.polygon(
                [
                    (round(((x - west) / step + 0.5) * scale), round(((north - y) / step + 0.5) * scale))
                    for x, y in xy
                ],
                fill=i == 0,
            )
mask = mask.resize((w, h), Image.Resampling.NEAREST)

# Inverse project only the land pixels and sample the 15 arc-second cell centers.
row, col = np.nonzero(mask)
lon, lat = projection.transform(west + col * step, north - row * step, direction="INVERSE")
elevation = np.full((h, w), -1000, dtype=np.int16)
for meridian in (-135, -120):
    with Image.open(source / f"ETOPO_2022_v1_15s_N45W{-meridian}_surface.tif") as tile:
        take = (lon >= meridian) & (lon < meridian + 15)
        coords = [(45 - lat[take]) * 240 - 0.5, (lon[take] - meridian) * 240 - 0.5]
        values = map_coordinates(np.asarray(tile), coords, order=1, mode="nearest")
        elevation[row[take], col[take]] = np.rint(values.clip(-86))

# A raised plinth, a softly beveled perimeter, and a coarser mesh than the printed detail.
height = gaussian_filter((elevation + 1000).astype("f"), 1.15)
surface = Delatin(height, max_points=10500)
np.savez_compressed(
    out / "california.npz",
    elevation=elevation,
    vertices=surface.vertices.round().astype("uint16"),
    triangles=surface.triangles.astype("uint16"),
)
