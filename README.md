# Optical Observatory

Ryan Brown’s portfolio opens on a 3D optical breadboard. Place optics anywhere on the grid to split, steer and recombine beams. **Lens design** opens the thick-lens studio, **Hardware** opens the mechanical assembly workspace and **Walk lab** enters the room.

## Build an experiment

A new bench starts empty. The B60120L Nexus board has 48 × 24 M6 mounting holes on a 25 mm pitch. **Thorlabs parts** connects to the local CAD library. If the board model is missing, dots mark the mounting grid. The tray lists shortcuts for available Thorlabs models.

Choose a part and tap a hole. Drag an assembly to move it, use the arrow keys to move one hole at a time or enter the base coordinates in millimeters. Press R or Shift+R to rotate the assembly by 45°. **Undo** restores the previous layout. The browser saves up to 48 assemblies locally. Older layouts reopen with standalone optical roles assigned to mounts and bases snapped to the nearest hole.

Drag empty space to orbit, scroll or pinch to zoom, and right-drag or use two fingers to pan. **Top view** looks straight down for alignment. **Fit** restores the original view.

### Place Thorlabs hardware

Open **Thorlabs parts** in the breadboard inspector. Search the local catalog by SKU or description. Select a result to see its 3D model and overall dimensions in millimeters. Drag to rotate, scroll or pinch to zoom, and choose **Fit** to reset the view. Larger models may skip the thumbnail or offer **Load large preview**.

Choose **Place on board** or **+** beside a result. From the search field, use the up and down arrows to preview results and Enter to start placement. **Inspect in 3D** centers the camera on the selection.

1. Place **PH40/M** over an M6 hole, then choose **TR30/M** and tap the holder. Green rings show compatible mounting points. You can also drag a loose part onto another part or select an assembly and use **Attach to** in search.
2. Add **LMR1/M** directly to the post or put an **MS1/M** stage between them. Choose a different M4 hole on the stage in the inspector. The base stays fixed when the upper mount moves. **Detach** removes the top part. **Undo** restores it.
3. Choose a **Simulated optical function** at the aperture. For a simple alignment exercise, use one mount as a laser and another as a detector. Turn the detector toward the source. Adjust **Insertion** and **Mount rotation** while watching the measured power.

New posts seat at their mechanical insertion limit. New optical mounts start with a small random rotation of 0.5° to 3° in either direction for manual adjustment. This is an exercise setting and makes no claim about manufacturing tolerances. Saved settings persist. The reference layouts explicitly use centered LMR1/M assemblies for comparison.

The breadboard renders local Thorlabs meshes. Light sources, detectors and optics are ideal simulation settings at a supported aperture. Light travels in a horizontal plane at each source’s height. The tracer uses the aperture chord at that height and approximates the housing as a circular rim. Empty mounts have no optical effect.

Automatic joints cover known bases, holders, posts, stages and mounts. For other parts, look for **Choose a mounting hole**, verify the thread and depth against the drawing and select the bore. A confirmed M6 hole can register directly to the board. Other confirmed holes can fit a compatible post or stage. Loose items rest on the table. The editor checks occupied base holes and joint types but does not check complete mesh collisions, screw clearance or support under overhangs.

### Try an interferometer

- Choose **Mach–Zehnder** from **Examples**. A 50/50 splitter sends light down two arms. Two mirrors steer the beams into a second splitter. Sweep the phase shifter from 0° to 180° to send the 1 mW input from D1 to D2. At 90° each reads 0.500 mW. Set a mount at (−125, 75) to act as a beam stop to block one arm. Both detectors now read 0.250 mW regardless of the phase setting.
- **Michelson** uses the same splitter twice. Move one mirror with the **Mirror travel** control. A displacement of 158.2 nm at a wavelength of 632.8 nm adds half a wavelength to the round trip, changing the detector from bright to dark. The other output returns to the laser and counts as absorbed power.

### More examples

Choose **Split & focus**. A 1 mW source sends half its power through a lens to D1. A mirror folds the other path through a 45° polarizer, so D2 receives 0.250 mW. Rotate the pass axis to 90° to extinguish D2. Switch to **Double pass** to see a quarter-wave plate and a mirror route the returning beam through a polarizing splitter.

The origin (0, 0) is the tap 12.5 mm left and below the board center. Positive X points right and positive Y points up in the top view. Angles run counterclockwise from positive X. The sum of base and mount rotation gives the optical normal or laser direction. Mirrors and detectors accept light only from their front. A mirror at 135° turns a rightward beam upward.

## Breadboard physics and limits

The model traces a uniform collimated beam in one plane. It samples 1,025 positions across the beam and draws nine representative rays. A ray carries a complex Jones vector. Its squared magnitude gives power. P lies in the board plane and S points vertically. Laser polarization, polarizer pass axes and wave plate fast axes run from P toward S. The polarizing splitter transmits P and reflects S.

Lenses use the paraxial thin-lens approximation with signed focal length. Stay close to the lens axis for meaningful results. Mirrors reflect specularly. The selected mount limits the clear aperture. An iris can narrow the aperture. The board reports detected, absorbed and escaped power, plus a warning if more than a millionth of the input remains at the tracing limit. Each sample traces up to 128 segments, dropping branches below one billionth of that sample’s initial power. Spot width is the span of detected rays. Zero width at an ideal focus is a geometric prediction.

Rays from the same laser sample interfere when they leave a splitter at the same position and in the same direction. The arms can contain different numbers of optics. The model adds complex amplitudes using the optical path difference, laser wavelength, thin-lens phase, mirror travel and phase shifter settings. A lossless symmetric beam splitter shifts reflected light by 90° relative to transmission. Mirror travel changes phase without moving the rendered mount. Unmatched rays, separate lasers and successive trips around a feedback loop add in power. The model does not predict cavity resonances.

The model omits spatial fringe patterns, diffraction, lens aberrations, finite coherence length, nonideal coatings and out-of-plane propagation. It models clipping in one dimension, so an iris transmits a fraction of beam width. The red lines visualize paths, and detector readings quantify power.

## Bolt hardware together

Open **Hardware** or use the `#hardware` URL fragment. Pick a ring in 3D or choose a part in the assembly list and select its mounting point. The orange preview follows the chosen part and rotation. **Explode** separates each joint to show the setscrews, studs and clamps. Removing a part removes its attached branch. **Undo** restores it.

Try **Clear**, select a hole on the [MB1015/M](https://www.thorlabs.com/item/mb1015_m) board, bolt down a **PH30/M** holder, then clamp a **TR50/M** post. Thread an **MS1/M** translation stage onto its stud and fasten an **LMR1/M** to the center tap. Changing boards starts a fresh layout. The [MB4](https://www.thorlabs.com/item/mb4) uses ¼-20 threads on a 25.4 mm pitch. A clamp accepts either series of half-inch post. Studs and taps must match the thread.

This is a separate mechanical layout. It checks occupied sockets, thread type, insertion and approximate rectangular clearances. It does not simulate torque, thread strength, tool access, stage travel or optical propagation. Rotations are placement choices. The built-in parts use dimensioned illustrations with measured mounting points. The browser remembers layouts made entirely of built-in parts. Custom components last for the session.

### Local CAD

**Choose folder** in **Thorlabs parts** and **Local STEP library** in Hardware share the same converted `.optomech` files on this device. Browser folder selection supports SKU search. Breadboard layouts save part numbers and adjustments locally. Reconnect the folder after reloading to see the meshes.

For automatic local access, set `THORLABS_MODELS` in the ignored `.env.local` file to the absolute path of the converted models folder and restart Vite. The development server accepts same-origin loopback requests for the index and individual models. It reads descriptions from an optional `catalog.jsonl` beside the models folder. The production bundle contains no catalog or vendor geometry. The breadboard reads up to 288 MiB uncompressed per model. Very large tables can be slow to render.

In **Hardware**, the library works with the joint editor. Matching part numbers replace the illustrations with local meshes. Inspect another model to see its bodies and possible mounting points. Choose a bottom tap and optionally a separate tap on the opposite face. Verify both against the drawing before enabling them. STEP can represent a tap using a pilot or nominal diameter and can omit threads, holes and individual parts. The detector considers straight cylindrical faces only. Automatic suggestions cover common M3, M4, M6, 4-40, 8-32 and ¼-20 sizes near the six outer faces. A candidate can also be a clearance hole or a shaft bore.

The optional offline converter uses CMake, a C++17 compiler, Open CASCADE 7.9, nlohmann/json and Python 3. Run from the repository root with your own STEP files. Use the SKU as the filename, encoding a slash as `%2F`. Keep vendor CAD and generated meshes outside the site.

```sh
cmake -S tools/step -B /tmp/optics-step -DCMAKE_BUILD_TYPE=Release
cmake --build /tmp/optics-step
python3 tools/step/convert.py --extractor /tmp/optics-step/extract --out ~/optics-models ~/CAD/*.step
```

### Sealed Nexus breadboards

For supported Nexus boards, the viewer removes internal sealing cups from the display mesh. A shader draws the tapped holes on the top plate, including the rim and view-dependent shading inside each bore. The mounting coordinates and body list still come from the original CAD data. The holes are visual and do not cut through the mesh for collision or picking. Unrecognized grids keep the original mesh.

To reduce local transfer and decompression costs, run `node tools/step/boards.js ~/optics-models` after conversion. This writes optional `.optomech.display` files beside the originals. Vite uses a cached mesh when it is at least as new as its source. Browser folder selection can simplify the original files directly.

## Design an objective

Select **Lens design** or open `#design` to start with the **Alignment bench** on a fresh visit. Choose **Air-spaced triplet** from the optical system menu for a centered design, or **Free design** to keep the current adjustments. Orbit by dragging, zoom with the wheel or pinch, and pan with a right drag or two fingers. Toggle **Mounts** to inspect the glass. Select an element in the 3D view, the assembly list or the optical section. On narrow screens, use the chart button to switch between 3D and analysis.

**Add lens** inserts an element after the selection. Build up to 12 elements. Edit a number and press Enter or leave the field to apply it. Drag an element after the first in the optical section to change the preceding air gap. The arrow buttons reorder the stack. Flip exchanges the surfaces and reverses both signs.

Lengths are in millimeters. Light travels from left to right. A positive radius puts the center of curvature on the right and a negative radius on the left. Zero denotes a plane. Thickness and air gaps are axial vertex distances. Set a zero air gap and matching adjacent radii for a cemented interface. The editor checks axial and rim clearance and samples the facing surfaces of misaligned elements. It keeps the previous prescription when it detects an overlap.

The app saves the current design in this browser. Export a JSON file to keep a design, then use the folder button to reopen it. The breadboard stores its own layout.

## Align the mounted optics

Start on the **Alignment bench**. Lens 01 is seated off center and at an angle, and the screen is out of focus. The slide and lift are fitted. Attach the two angular stages under the lens. Choose **Inspect** to zoom in and use the reset-view button to see the whole bench.

Drag any silver dial vertically or type its reading. The signed Δ beside each stage is the remaining error. Dial zero means no correction. Detaching a stage removes only its correction. Work toward a combined center error of at most 0.05 mm and combined angular error of at most 0.05°. Drag the screen along the rail to focus. The spot centroid must land within 80 µm of the crosshair, with RMS radius at most 115 µm and pupil transmission at least 99%.

**Reseat** starts a fresh triplet exercise with new offsets. Changing the prescription, light settings or axial lens spacing switches to free design. In free design, **Best focus** can position the screen automatically. A distant image plane beyond the modeled rail is virtual.

### Modular hardware

Select a lens and choose **Stages**, or select the laser or screen mount. The stack runs from the post adapter up to the optic holder. It accepts a lateral slide (Z), a vertical lift (Y), a tip cradle and a tilt turntable in that order. Tip aims +X toward +Y and tilt aims +X toward +Z. Translations and rotations are limited to ±5 mm and ±5°. Cemented lenses share a stack and rotate about the middle of the group. The laser pivots about its emitting face. The screen accepts both translations and stays perpendicular to the rail.

Drag a lens post along the rail to change the air gap ahead of its group. The source and first lens stay fixed along the rail. Closely spaced lenses share a carrier. Use the optical section for individual air gaps.

The original models use a common M4 interface inspired by Thorlabs’ [MS1/M slide](https://www.thorlabs.com/item/ms1_m), [GN05/M goniometer](https://www.thorlabs.com/item/gn05_m), [RP01/M rotation stage](https://www.thorlabs.com/item/rp01_m), [TR30/M post](https://www.thorlabs.com/item/tr30_m), [PH20/M holder](https://www.thorlabs.com/item/ph20_m) and [LMR1/M retaining-ring mount](https://www.thorlabs.com/item/lmr1_m). The deck, rail and source draw on Standa’s [25 mm pitch M6 breadboard](https://www.standa.lt/products/catalog/optical_tables?item=642), [19 mm dovetail rail](https://www.standa.lt/products/catalog/brackets_rails?item=298), [carriers](https://www.standa.lt/products/catalog/brackets_rails?item=299) and [compact laser heads](https://www.standa.lt/products/catalog/lasers_laser_accessories?item=419). The simulator adapts post length for the nominal stack height. Dimensions and travel are illustrative. It does not model mechanical interference or backlash.

## Lens model

The studio traces a steerable collimated beam through spherical and planar surfaces using Snell’s law. Sellmeier coefficients for N-BK7, N-F2, N-SF11 and fused silica set the glass indices at the chosen wavelength between 400 and 700 nm. Effective focal length and back focus are paraxial. **Best focus** finds the forward plane of minimum geometric RMS spot radius. You can also enter an image distance from the last vertex. A message identifies the reference plane for a system with no forward focus.

For centered lenses the solver samples 1,024 equal-area annuli. Each surviving annulus contributes a point to the spot diagram, distributed in azimuth for display. With alignment offsets, the solver traces individual rays in three dimensions. The section shows a vertical projection. RMS is measured about the centroid. The plot is centered on the crosshair during alignment and the centroid during free design. The Y and Z readout gives the centroid displacement from the crosshair. The focal lengths remain nominal values for the centered system. Pupil transmission is the fraction that clears every aperture and avoids total internal reflection. The rendered glass, cells, beam colors and glow illustrate the layout. The calculation omits diffraction, absorption, Fresnel losses, coatings and multi-field imaging.

## Walk through the lab

Choose **Walk lab** or open `/#lab` directly to enter the observatory at twilight. Walk with WASD, turn with the left and right arrows, or drag to look around. On a phone, use the stick to walk while dragging elsewhere to look. Press R to return to the entrance.

Tap the optical table or press B to edit the experiment. The rear display is a separate wavefront study. Tap the round display, use the **Wavefront** button or press Space while the lab has focus to cycle through four patterns and their horizontal profiles.

## Run locally

The checked-in GLB and WebP files are ready to use. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Run `npm test` to check the optical laws, example readings and layout constraints. Run `npm run build` and `npm run preview` to check the production bundle.

## Edit the room

Open [the editable scene](artwork/observatory.blend) in Blender 5.2 to inspect the room, lights and entry camera. The sky and surface textures are packed into the file. The live wavefront screens, movable parts and rays come from Three.js.

To change the web model, edit `tools/observatory.py`. Cycles bakes the finished surfaces, bounced light and broad reflections into a 4096 × 4096 texture. Reflections on the optical table, floor and wall art use the entry camera and stay fixed as you walk. Lamps, fabric and foliage use baked vertex colors. The room and sky share Blender’s AgX color transform.

Run Blender at the repository root. The optional `BLEND_FILE` saves a copy with the original materials before export.

```sh
BLEND_FILE=/tmp/observatory.blend blender -b --factory-startup -t 3 --python-exit-code 1 -P tools/observatory.py
```

The bake defaults to CPU and includes Cycles denoising. Set `OPTIX=1` to use a supported NVIDIA device. For a quick lighting preview, set `ATLAS_SIZE=2048` and `SAMPLES=12` when running Blender.

The original panorama and surface patterns live in `artwork/twilight.webp` and `artwork/finishes.webp`. Run `python tools/horizon.py` or `python tools/finishes.py` with NumPy and Pillow 10.4 or newer to regenerate them before baking. Blender writes the web textures to `public/models`.

The room enlarges the 1,200 × 600 mm breadboard fourfold for visibility and uses the same 48 × 24 hole pattern as the editor. The desk and telescope are scenery. The previous room model and textures remain in `artwork/room` outside the web build.

### California relief

The framed map above the desk uses [NOAA ETOPO 2022](https://doi.org/10.25921/fd45-gt74) elevations and the [2024 Census state boundaries](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip). It uses the California Albers projection (EPSG 3310) with about 17× vertical exaggeration. The Blender mesh and the elevation colors both come from `artwork/california.npz`, so normal rebuilds work offline.

To refresh the terrain, put the Census ZIP and the [15 arc-second surface tiles](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/) `ETOPO_2022_v1_15s_N45W135_surface.tif` and `ETOPO_2022_v1_15s_N45W120_surface.tif` in one directory. With NumPy, Pillow, SciPy, pyshp, pyproj and pydelatin installed, run `python tools/california.py /path/to/data`, then `python tools/finishes.py` and rebuild the room as above.
