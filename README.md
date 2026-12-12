# Optical Observatory

Ryan Brown’s portfolio opens in a 3D lens design studio. **Breadboard** opens a separate planar experiment for beam routing and polarization. **Walk lab** enters the room.

## Design an objective

Start with the air-spaced triplet. Orbit by dragging, zoom with the wheel or pinch, and pan with a right drag or two fingers. Toggle **Mounts** to inspect the glass. Select an element in the 3D view, the assembly list or the optical section. On narrow screens, use the chart button to switch between 3D and analysis.

**Add lens** inserts an element after the selection. Build up to 12 elements. Edit a number and press Enter or leave the field to apply it. Drag an element after the first in the optical section to change the preceding air gap. The arrow buttons reorder the stack. Flip exchanges the surfaces and reverses both signs.

Lengths are in millimeters. Light travels from left to right. A positive radius puts the center of curvature on the right and a negative radius on the left. Zero denotes a plane. Thickness and air gaps are axial vertex distances. Set a zero air gap and matching adjacent radii for a cemented interface. The editor rejects intersecting surfaces and keeps the previous valid prescription.

The app saves the current design in this browser. Export a JSON file to keep a design, then use the folder button to reopen it. The breadboard stores its own layout.

## Align the mounted optics

Drag a post along the rail to change the air space ahead of that group. The source and first lens are stationary along the rail. Closely spaced lenses share a support, so use the optical section for individual gaps. Drag the reticle to set the image distance manually. **Best focus** resumes automatic placement. A distant image plane beyond the modeled rail is virtual.

Choose **Alignment** on any lens to install or remove a four-axis stage. The air-spaced triplet starts with one on its first lens. Drag the silver micrometers vertically or enter values. The two translations move the lens vertically (Y) and laterally (Z) by up to ±5 mm. Tip aims +X toward +Y and tilt aims +X toward +Z, each up to ±5°. The pivot is halfway between the lens vertices. Cemented elements share one stage and rotate about the middle of the group. **Zero axes** keeps the stage installed. Removing it also clears its offsets.

The parametric hardware draws on Standa’s [15 mm breadboard with 25 mm M6 spacing](https://www.standa.lt/products/catalog/optical_tables?item=642), [12 mm posts](https://www.standa.lt/products/catalog/mounts_accessories?item=155), [locking holders](https://www.standa.lt/products/catalog/mounts_accessories?item=156), [19 mm dovetail rail](https://www.standa.lt/products/catalog/brackets_rails?item=298), [carriers](https://www.standa.lt/products/catalog/brackets_rails?item=299), [round cells](https://www.standa.lt/products/catalog/optical_mounts?item=17), [four-axis mount](https://www.standa.lt/products/catalog/optical_positioners?item=682) and [compact laser heads](https://www.standa.lt/products/catalog/lasers_laser_accessories?item=419). The original meshes adapt to the prescription. Stage travel, source housing and clearances are illustrative. The simulator does not check hardware collisions or model backlash.

## Lens model

The studio traces an on-axis, collimated beam through spherical and planar surfaces using Snell’s law. Sellmeier coefficients for N-BK7, N-F2, N-SF11 and fused silica set the glass indices at the chosen wavelength between 400 and 700 nm. Effective focal length and back focus are paraxial. **Best focus** finds the forward plane of minimum geometric RMS spot radius. You can also enter an image distance from the last vertex. A message identifies the reference plane for a system with no forward focus.

For centered lenses the solver samples 1,024 equal-area annuli. Each surviving annulus contributes a point to the spot diagram, distributed in azimuth for display. With alignment offsets, the solver traces individual rays in three dimensions. The section shows a vertical projection. The spot plot and RMS use the centroid, and the Y and Z readout gives its displacement from the axis. The focal lengths remain nominal values for the centered system. Pupil transmission is the fraction that clears every aperture and avoids total internal reflection. The rendered glass, cells, beam colors and glow illustrate the layout. The calculation omits diffraction, absorption, Fresnel losses, coatings and off-axis fields.

## Walk through the lab

Walk with WASD, turn with the left and right arrows, or drag to look around. On a phone, use the stick to walk while dragging elsewhere to look. Press R to return to the entrance.

Tap the optical table or press B to edit the experiment. The rear display is a separate wavefront study. Tap it or press Space to cycle through four patterns and their horizontal profiles.

## Build an experiment

Select a component, then click or tap a free position. Drag an existing mount or enter its coordinates in millimeters. The board snaps to a 25 mm grid. Switch to 1 mm for fine adjustments, or nudge a selected part with Shift and the arrow keys. Use **Undo** to recover a cleared layout or return from an example. The browser saves the current layout locally.

Start with **Split & focus**. A 1 mW source sends half its power through a lens to D1. A mirror folds the other path through a 45° polarizer, so D2 receives 0.250 mW. Rotate the pass axis to 90° to extinguish D2. Switch to **Double pass** to see a quarter-wave plate and a mirror route the returning beam through a polarizing splitter.

The board center is (0, 0). Positive X points right and positive Y points up in the top view. Angles run counterclockwise from positive X. The gold arrow marks the surface normal or laser direction. Mirrors and detectors accept light only from their front. A mirror at 135° turns a rightward beam upward.

## Breadboard physics and limits

The model traces a uniform collimated beam in one plane. It samples 1,025 positions across the beam and draws nine representative rays. A ray carries a complex Jones vector. Its squared magnitude gives power. P lies in the board plane and S points vertically. Laser polarization, polarizer pass axes and wave plate fast axes run from P toward S. The polarizing splitter transmits P and reflects S.

Lenses use the paraxial thin-lens approximation with signed focal length. Stay close to the lens axis for meaningful results. Mirrors reflect specularly. Each optic has a 60 mm clear aperture within a 70 mm mount. An iris can narrow the aperture. The board reports detected, absorbed and escaped power, plus a warning if more than a millionth of the input remains at the tracing limit. Each sample traces up to 128 segments, dropping branches below one billionth of that sample’s initial power. Spot width is the span of detected rays. Zero width at an ideal focus is a geometric prediction.

Independent paths add in power. The model omits diffraction, interference between paths, lens aberrations, spectral effects, nonideal coatings and out-of-plane propagation. It models clipping in one dimension, so an iris transmits a fraction of beam width. The red lines visualize paths, and detector readings quantify power.

## Run locally

The checked-in GLB and WebP files are ready to use. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Run `npm test` to check the optical laws, example readings and layout constraints. Run `npm run build` and `npm run preview` to check the production bundle.

## Edit the room

The Blender script builds the lab in meters, bakes the architecture lighting, and exports the display UVs and collision boxes with the geometry. Run it at the repository root with Blender 5.2. The optional `BLEND_FILE` saves an editable scene before the exporter replaces the architectural materials with a single atlas material.

```sh
BLEND_FILE=/tmp/observatory.blend blender -b --factory-startup -t 3 --python-exit-code 1 -P tools/observatory.py
sh tools/denoise.sh
```

The bake defaults to CPU. Set `OPTIX=1` to use a supported NVIDIA device. The denoising pass uses ImageMagick and Intel Open Image Denoise. Rebuild the horizon separately with `python tools/horizon.py` using NumPy and Pillow.

Three.js builds the movable parts and draws the traced rays in both views. The room enlarges the 1,080 × 510 mm breadboard fourfold for visibility. Three.js also supplies the sky, reflections, and live displays. The desk and telescope are scenery. The previous room model and textures remain in `artwork/room` outside the web build.
