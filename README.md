# Optical Observatory

Ryan Brown’s portfolio opens in a walkable optics lab. Walk with WASD, turn with the left and right arrows, or drag to look around. On a phone, use the stick to walk while dragging elsewhere to look. Press R to return to the entrance.

Tap the circular display or press Space to cycle through four simulated wavefronts. The monitors show the same fringe image and a set of horizontal profiles. The optical assembly is illustrative.

## Run locally

The checked-in GLB and WebP files are ready to use. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Run `npm run build` and `npm run preview` to check the production bundle.

## Edit the room

The Blender script builds the lab in meters, bakes the architecture lighting, and exports the display UVs and collision boxes with the geometry. Run it at the repository root with Blender 5.2. The optional `BLEND_FILE` saves an editable scene before the exporter replaces the architectural materials with a single atlas material.

```sh
BLEND_FILE=/tmp/observatory.blend blender -b --factory-startup -t 3 --python-exit-code 1 -P tools/observatory.py
sh tools/denoise.sh
```

The bake defaults to CPU. Set `OPTIX=1` to use a supported NVIDIA device. The denoising pass uses ImageMagick and Intel Open Image Denoise. Rebuild the horizon separately with `python tools/horizon.py` using NumPy and Pillow.

Three.js supplies the sky, reflections, and live displays. The desk and telescope are scenery. The previous room model and textures remain in `artwork/room` outside the web build.
