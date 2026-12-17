# Optical Observatory

Ryan Brown’s portfolio opens on a 3D optical breadboard. Place optics anywhere on the grid to split, steer and recombine beams. **Walk lab** enters the room.

## Build an experiment

A new bench starts empty. The B60120L Nexus board has 48 × 24 M6 mounting holes on a 25 mm pitch. The public site loads the [parts catalog](https://models.apitoken.dev/v1/catalog.json) automatically and fetches individual viewer models as needed. If the catalog is unavailable, you can still use the illustrated board and common hardware. The bench uses movable illustrations for supported stages and kinematic mounts because the imported mesh is rigid.

Open **Add part** and search for **mirror** or **lens**. Choose the mounted optic and tap a free hole. A mirror comes in a **KM100** kinematic mount and a lens in an **LMR1/M** lens mount. Both include a post and holder. To use a post that is already on the board, tap the post instead of a hole. The optic goes on that post without the extra post and holder. You can also place an empty mount and install an optic later.

Place a **Laser** to the left of a **Detector** on the same row to measure a 1 mW beam. Select the laser barrel to change power, wavelength, beam width or polarization. Setting power to zero switches off the beam. A new mirror on that row faces the laser and sends the beam back. Its reflecting face is about 16 mm ahead of the post, so check alignment when you rotate it.

Choose a part and tap a hole. Hover over a component to highlight it and pause briefly to open its controls. Click or tap to select it immediately. The selection stays active when you move to the inspector. For a hidden part, Shift-click the stack to cycle through its components or use the numbered selector in the inspector.

Choose **Duplicate**, use **Copy** and **Paste**, or press Ctrl+C then Ctrl+V (Cmd+C then Cmd+V on Mac) to copy the selected part and everything mounted on it to a free spot nearby. **Delete** removes that same group and frees its mounting points. Select the bottom stage to copy a whole XY stack, or the upper stage to leave the bottom one in place.

Drag the fixed body to move the whole assembly, use the arrow keys to move one hole at a time or enter the base coordinates in millimeters. Select the base and press R or Shift+R to rotate the assembly by 45°. Four-bolt bases turn in 90° steps. Select a part mounted on a stage, such as a mirror or its post holder, and R turns it at its own joint instead: 45° for a single screw, 90° for a bolt pattern. **Undo** restores the previous layout. Each design can hold up to 48 assemblies. Older layouts reopen with standalone optical roles assigned to mounts and bases snapped to the nearest hole.

Drag empty space to orbit, scroll or pinch to zoom, and right-drag or use two fingers to pan. **Top view** looks straight down for alignment. **Fit** restores the original view.

### Manage designs

The bench saves changes in this browser and reopens the last design you used. Your existing layout becomes your first design. Choose **File** to start a new design, open a saved one, rename it, duplicate it or delete it. Switching designs clears **Undo**. **Clear board** empties the current design and can be undone.

Use **Export JSON** to keep a backup or move a layout to another browser. **Import JSON** opens the layout as a new design.

### Place Thorlabs hardware

Open **Add part** to browse by category or search by name, purpose or Thorlabs part number. Try `post`, `mirror mount`, `xy stage` or `1 inch lens`. Folder imports use part-number patterns when titles are missing. Search across all categories if you can't find a model.

Select a hardware result to see its 3D model and overall dimensions in millimeters. Drag to rotate, scroll or pinch to zoom, and choose **Fit** to reset the view. Larger models may skip the thumbnail or offer **Load large preview**.

Choose **Place on board**, **Snap to part** or **+** beside a result. Parts without a matching board interface can be staged with **Set down loose**. From the search field, use the up and down arrows to preview results and Enter to start placement. **Inspect in 3D** centers the camera on the selection.

1. Place **PH40/M** over an M6 hole, then choose **TR30/M** and tap the holder. Green rings show compatible mounting points. You can also drag a loose part onto another part or select an assembly and use **Attach to** in search.
2. Add **LMR1/M** directly to the post or put an **MS1/M** stage between them. Choose a different M4 hole on the stage in the inspector. The base stays fixed when the upper mount moves. **Detach** removes the most recently attached part. **Undo** restores it.
3. Select **Install optic** on the LMR1/M and choose **Lens**. For a mirror, start with a **KM100** on the post and choose **Install mirror**. **Remove lens** or **Remove mirror** leaves the aligned mount in place. **Detach** removes the mount and its optic together.

For a purely mechanical build, try **RSHT2/M → RS75/M → PH40/M → TR30/M → CP02/M**. The two **Insertion** controls adjust the pillar and the smaller post independently. A threaded **KM05/M** takes the M4 post stud. **POLARIS-K1** takes an M4 or #8 cap screw in place of the stud.

With the CAD library, **UPH40/M** anchors through its slot with the post 25 mm from the board screw. For a pedestal holder, anchor a matching fork first. For example, **CF125 → BE1/M → PH40/M** clamps the adapter against the table and seats the holder on its M6 stud. A single **KCB1C/M** cube flips to put its M6 tap on the board or its M4 tap on a metric TR post. The opposite tap stays available. Choosing mounting points manually fixes the orientation.

### Use the remaining holes

The green rings show compatible connections throughout the selected assembly. Select an earlier component and use **All compatible parts** to add a branch. Changing a mounting hole moves the children of that connection with it. The other branches stay in place.

- **Shared base** — Place **MB1015/M**, add **DTS25/M → RP01/M**, then select **MB1015/M** again and add a post at an unused tap. An imperial **MB4** can be set down loose and takes ¼-20 hardware.
- **Dovetail rail** — Try **RLA150/M → RC2/M → PH40/M → TR30/M**. Select the rail again to add another carrier. Adjust **Rail position** to slide each carrier along the rail.
- **Cage** — Try **TR30/M → CP02/M → ER2-P4 → CP33/M**. A pack places four rods together. Four individual rods of equal length also work. Select the rod set to add another plate and adjust **Plate center** to move it. SR rods fit the 16 mm pattern. ER rods fit 30 or 60 mm patterns. **SP05/M** and **LCP33/M** bridge different spacings.
- **Empty tubes** — Choose a free SM1 face on **CP02/M** for **SM1L10**, or use **SM1A2** to step up to **SM2L10**. **TR30/M → SM1RC/M → SM1L10** holds the barrel in a slip ring with adjustable **Tube offset**. Threaded fits assume that any obstructing retaining rings have been moved.

### Adjust components in 3D

Drag a knob, carriage, post, carrier, iris lever or optical dial. Drag up or right to increase travel or raise a post. Select a component and drag the labeled controls at the bottom of the view to reach every axis, including those hidden by other parts. **Joint** changes the mounting orientation, **Mount** turns the optic on its post and **Base** rotates the whole assembly. Use the inspector for exact values.

The TTR001 illustration allows ±2° of pitch and roll and ±5° of yaw. GNL and XRNG goniometers tilt by up to 5° around the center of the mounting plane. These pivots, limits and screw turns are illustrative. A single-axis goniometer tilts along its local X axis. Turn its base 90° to tilt across the other axis.

### Stack stages

For XY travel, place a **Translation** stage and snap a second one onto it. With the upper stage selected, press **R** or click **↺ 90°**. The lower **Travel** control moves the entire upper stage. The upper **Travel** control moves its carriage along the perpendicular axis. Use **Base** to turn the whole stack.

Choose the **DTS25/M** translation stage in **Add part** and tap a free area of the board. Choose **RP01/M** and hover over the slide. The green preview aligns the four clearance holes with the M6 taps. Click to attach. Use the rotation selector to turn the upper stage without turning the slide. Add **TR30/M** at the center or **LMR1/M** on a side tap. The mounting-hole selector moves the upper part and everything attached to it.

The [DTS25/M](https://www.thorlabs.com/item/dts25_m) and [DTS50/M](https://www.thorlabs.com/item/dts50_m) slides accept the [RP01/M](https://www.thorlabs.com/item/rp01_m) and [RP005/M](https://www.thorlabs.com/item/rp005_m) platforms. The smaller MS1/M lacks the required M6 pattern. The DTS bases have Ø7.5 mm clearances on a 50.6 mm square. The bench checks the radial offset at each corner against the screw clearance. Four-bolt bases reserve all taps inside their bolt rectangle. The RP005/M sits between four neighboring board holes, with its coordinates referring to one corner.

A stage can also require a pair, a triangle, a cross or a rectangle of bolts. Try **PT101/M → PT1/M**. The inspector selects a compatible quarter turn automatically. During placement, press **R** to turn the part until the bolt pattern lines up.

Some parts need clearance below their mounting face. Try **MB3045A/M → MAX601/M** to seat the projecting screw in the center opening, or **MB3030/M → DDS050/M** to put the connector beyond the board edge. **MGS80/M** sits loose and accepts **MGS60/M** crosswise. The lower model omits its table holes.

### Other CAD parts

The picker uses the part’s mounting profile first. For example, **FLM1/M** fits the 19 mm pair on **FMB1/M**, while **FDM25/M** fits the 25 mm board grid. If the title names a tap and the CAD has one matching face bore, placement waits for that model and uses the tap automatically. Check it against the drawing. For parts with no confirmed connection, choose **Set mounting points** in the preview. Orange marks the bottom hole and green marks an optional separate tap on the opposite face. Enter a face, thread and CAD coordinates in millimeters if the model omits a bore. Confirm the thread, depth and access in the drawing. Now use **Attach to** or place the part and snap another component onto its top tap. The bench remembers these points with the assembly.

When building by hand, posts seat at their mechanical insertion limit. Empty optical mounts start with a small random rotation of 0.5° to 3° in either direction for manual adjustment. This is an exercise setting and makes no claim about manufacturing tolerances. Saved settings persist. Complete optics start at the same beam height. Reference layouts use centered mirrors to turn the beam at grid intersections.

### Recognize simulated optics

Each optic has its own 3D illustration. Hover to identify the optic and its mount, or choose **Inspect in 3D** to see the optical face. The inspector names the Thorlabs drawing used as a visual reference. The detector is a **DET36A2** with a square sensor and a BNC connector. Both beam splitters are 1″ cubes with a diagonal interface, the **BS013** non-polarizing and the **PBS251** polarizing cube, clamped in the pocket of a **BSH1/M** platform. The cube turns with its platform. Select the cube to remove it and keep the empty platform. A lone cube from **Add part** snaps into any free BSH1/M.

Turn the pass or fast axis to move the white index marks. The violet band identifies a quarter-wave plate and amber identifies a half-wave plate. The iris is an **SM1D25** on an **SM1T2** coupler in an **LMR1/M**. Adjust it to move the blades and lever, up to its 25 mm maximum. Switching the focal length sign changes the lens curvature.

The laser is a **CPS635R** module, a Ø11 mm collimated diode housing, clamped in an **AD11F** threaded into an **LMR1/M**. Select the CPS635R to remove it or slide it in the clamp. A lone CPS635R from **Add part** snaps into any free AD11F.

The **DET36A2**, the **BT610/M** beam trap and the **EO-PM-NR-C1** phase modulator attach directly to their posts. Their sensor, entrance and aperture sit 25 mm or more above the tap, so each stands on a 30 mm post in a **PH30/M**. The phase modulator takes its 1/4"-20 tap on an **AS4M25E** adapter. Select one to remove it and keep the post, or place one alone from **Add part** and add its holder and post. The DET36A2 sensor is 10.7 mm ahead of its post, so the Thin lens example uses a 339.3 mm focal length to keep the focus on it. The simulated detector and phase modulator keep a 22.9 mm clear aperture, larger than the real 3.6 mm sensor and Ø2 mm modulator input. The centered reference mirror in the examples is still an illustration, because no catalog mount puts the mirror face on the post axis.

Previously saved layouts retain their original mounts and optical positions. Saved lasers, splitters, detectors, irises, beam stops and phase shifters reopen on these catalog parts at the same beam height. A splitter saved before the cubes were separate parts reopens with its cube in the BSH1/M, the post raised 1.905 mm to keep the beam height. A post that cannot sink far enough in its PH40/M moves to a PH30/M. The assembly, mounting points and optical settings remain idealized. Colors, apertures and sizes are adapted for visibility and do not imply that the referenced product fits the assembly or has the simulated specifications.

Drag the upper knob on the L-shaped mirror mount to adjust pitch and the lower knob to adjust yaw. Each turns the mirror up to 3° in either direction. Set both angles to zero in the inspector to restore alignment.

The laser launches a line of rays in the local frame of its aperture. Reflections can steer those rays above or below the launch height. The tracer checks each ray against circular apertures and housing rims. Empty mounts have no optical effect.

The bench supports up to 48 parts per assembly. It checks modeled holes, threads, clamps and bolt patterns, including occupied taps and overlap between carriers or plates on the same track. Custom joints model a single connection on each of two opposite faces. The bench checks selected projections against breadboard openings and edges. It cannot verify full mesh collisions during travel, screw engagement, tool access or stability. The built-in illustrations simplify housings and actuators. Many less common assemblies require local CAD, and parts without a verified interface may need manual mounting points.

### Try an interferometer

- Choose **Mach–Zehnder** from **Examples**. A 50/50 splitter sends light down two arms. Two mirrors steer the beams into a second splitter. Sweep the phase shifter from 0° to 180° to send the 1 mW input from D1 to D2. At 90° each reads 0.500 mW. Place a **Beam stop** at (−125, 75) to block one arm. Both detectors now read 0.250 mW regardless of the phase setting.
- **Michelson** uses the same splitter twice. Move one mirror with the **Mirror travel** control. A displacement of 158.2 nm at a wavelength of 632.8 nm adds half a wavelength to the round trip, changing the detector from bright to dark. The other output returns to the laser and counts as absorbed power.

### More examples

Choose **Split & focus**. A 1 mW source sends half its power through a lens to D1. A mirror folds the other path through a 45° polarizer, so D2 receives 0.250 mW. Rotate the pass axis to 90° to extinguish D2. Switch to **Double pass** to see a quarter-wave plate and a mirror route the returning beam through a polarizing splitter.

The origin (0, 0) is the tap 12.5 mm left and below the board center. Positive X points right and positive Y points up in the top view. Angles run counterclockwise from positive X. The sum of base and mount rotation gives the optical normal or laser direction. Mirrors and detectors accept light only from their front. A mirror at 135° turns a rightward beam upward.

## See what a detector receives

Choose **Examples → Interference fringes**. Open **Detector** or select **View field** in the detector list. D1 and D2 see complementary fringes. Sweep the phase delay to move them. The upper mirror has 0.012° of mount rotation, giving a fringe spacing of about 1.51 mm at 632.8 nm. Set it to zero to align the beams. For a diffraction pattern, choose **Thin lens** and switch to **Log**.

Expand the image or double-click it. Point, tap or use the arrow keys to probe the irradiance. Press P to find the peak. Coordinates are in millimetres relative to the detector center, with positive x to your right as you face the detector and positive y upward. A dashed circle marks the clear aperture when its edge is visible. The view automatically frames small spots. The power reading always integrates the full simulated detector.

False color shows irradiance per square millimetre. Each image scales to its own peak by default. **Lock scale** holds that reference across edits and detector switches. Brighter values saturate at the top color. **Log** spans four decades below the reference. The image dims while the worker recalculates.

## Breadboard physics and limits

Each laser launches a collimated, monochromatic circular beam of uniform irradiance. Beam width is its diameter. A worker propagates a 512 × 512 complex field on each branch by scalar Fresnel diffraction. It tracks the quadratic wavefront curvature separately from the sampled envelope. A scaled Fourier transform resolves the neighborhood of a focus. The lens applies the ideal paraxial thin-lens phase in both transverse dimensions. Optical surfaces use their mounted positions, heights, projected circular apertures and rotations. The detector integrates optical power over the mount opening. Its illustrated square sensor and electronics are visual references.

The field carries a Jones vector. P lies in the board plane and S points vertically. Laser polarization, polarizer pass axes and wave plate fast axes run from P toward S. An unrotated polarizing splitter transmits P and reflects S. Stage roll rotates the polarization axes. The symmetric lossless splitter adds a 90° phase shift on reflection. Mirror travel changes the optical path by twice the travel times the cosine of the incidence angle, without moving the mount.

The detector sums overlapping fields from the same source and feedback round using path length, wavelength, polarization and local wavefront phase. It averages the relative phase ramp over each detector bin. Independent lasers and separate feedback rounds add in power. The test suite integrates the irradiance map, including any part outside the displayed crop, and compares with the reported milliwatts.

Use near-axis beams at lenses and detectors. This is a paraxial envelope model with 3D steering and projected masks. Strong convergence, grazing incidence and large offsets can violate the approximation. The finite FFT grid can alias edges, wrap diffracted light around the window or miss weak tails. The interface flags some sampling and angle limits. Peak values and faint fringes are particularly sensitive to resolution. Branches below one ten-millionth of the source power are dropped. The solver flags incomplete results when it reaches its limits of 96 interactions per source, 12 queued branches or 24 arrivals per layout. It omits aberrations, dispersion, nonideal coatings, finite coherence, cavity resonances, detector response and noise.

The red alignment rays, incident estimates and expandable **Geometric ray budget** sample a line across the laser aperture at 1,025 positions, with nine representative rays drawn. These estimates can differ from the two-dimensional measurements. For example, a centered iris half the beam diameter passes roughly one quarter of the power near the laser, while the ray slice passes half.

## Bolt hardware together

Open `/#hardware` directly to use the mechanical assembly workspace. Pick a ring in 3D or choose a part in the assembly list and select its mounting point. The orange preview follows the chosen part and rotation. **Explode** separates each joint to show the setscrews, studs and clamps. Removing a part removes its attached branch. **Undo** restores it.

Try **Clear**, select a hole on the [MB1015/M](https://www.thorlabs.com/item/mb1015_m) board, bolt down a **PH30/M** holder, then clamp a **TR50/M** post. Thread an **MS1/M** translation stage onto its stud and fasten an **LMR1/M** to the center tap. Changing boards starts a fresh layout. The [MB4](https://www.thorlabs.com/item/mb4) uses ¼-20 threads on a 25.4 mm pitch. A clamp accepts either series of half-inch post. Studs and taps must match the thread.

This is a separate mechanical layout. It checks occupied sockets, thread type, insertion and approximate rectangular clearances. It does not simulate torque, thread strength, tool access, stage travel or optical propagation. Rotations are placement choices. The built-in parts use dimensioned illustrations with measured mounting points. The browser remembers layouts made entirely of built-in parts. Custom components last for the session.

### Local CAD

**Choose folder** in **Add part** or **Hardware → STEP library** replaces the catalog in both views for this session. The browser reads converted `.optomech` files on this device. Breadboard layouts save part numbers and adjustments locally. Reload to restore the default catalog.

The Vite development server uses a local catalog. For automatic local access, set `THORLABS_MODELS` in the ignored `.env.local` file to the absolute path of the converted models folder and restart Vite. The development server accepts same-origin loopback requests for the index and individual models. It reads descriptions from an optional `catalog.jsonl` beside the models folder. The production bundle contains no vendor meshes or local catalog files. The breadboard reads up to 288 MiB uncompressed per model. Very large tables can be slow to render.

Run `node tools/audit-mounts.js /path/to/models` to check the catalog against the converted CAD. It prints unresolved codes and fails on new gaps, incomplete patterns, wrong spacing and inconsistent mounting faces. `no-candidate` means the detector found no supported face bore. A slot or an omitted hole may still exist.

Run `node tools/audit-mounts.js --reviewed` for the 1,670 parts with candidate bores that needed review. The report gives each code, placement, example parts and the interface or constraint. A `deck` part fits the main M6 grid. For `parent`, place the example assembly first and attach the part to it. For `platform`, set the part down loose and attach the example to its top. Other rows identify oversized parts, accessories and interfaces that the bench cannot represent.

`npm test` checks the published inventory in `test/fixtures/catalog-mounts.txt` and `test/fixtures/catalog-interfaces.tsv` offline. Each SKU belongs in one file. The tests check expected bolt patterns and place and reload the reviewed assemblies. Set `THORLABS_MODELS` to the converted models folder for bore, face and mesh checks, including the automatically inferred taps. Confirm thread, screw access and engagement against the drawing before adding a profile.

In **Hardware**, the library works with the joint editor. Matching part numbers replace the illustrations with local meshes. Inspect another model to see its bodies and possible mounting points. Choose a bottom tap and optionally a separate tap on the opposite face. Verify both against the drawing before enabling them. STEP can represent a tap using a pilot or nominal diameter and can omit threads, holes and individual parts. The detector considers straight cylindrical faces only. Automatic suggestions cover common M3, M4, M6, 4-40, 8-32 and ¼-20 sizes near the six outer faces. A candidate can also be a clearance hole or a shaft bore.

The optional offline converter uses CMake, a C++17 compiler, Open CASCADE 7.9, nlohmann/json and Python 3. Run from the repository root with your own STEP files. Use the SKU as the filename, encoding a slash as `%2F`. Keep vendor CAD and generated meshes outside the site repository.

```sh
cmake -S tools/step -B /tmp/optics-step -DCMAKE_BUILD_TYPE=Release
cmake --build /tmp/optics-step
python3 tools/step/convert.py --extractor /tmp/optics-step/extract --out ~/optics-models ~/CAD/*.step
```

### Sealed Nexus breadboards

For supported Nexus boards, the viewer removes internal sealing cups from the display mesh. A shader draws the tapped holes on the top plate, including the rim and view-dependent shading inside each bore. The mounting coordinates and body list still come from the original CAD data. The holes are visual and do not cut through the mesh for collision or picking. Unrecognized grids keep the original mesh.

To reduce local transfer and decompression costs, run `node tools/step/boards.js ~/optics-models` after conversion. This writes optional `.optomech.display` files beside the originals. Vite uses a cached mesh when it is at least as new as its source. Browser folder selection can simplify the original files directly.

## Walk through the lab and house

Choose **Walk lab** or open `/#lab` directly to enter the observatory at twilight. Walk with WASD, turn with the left and right arrows, or drag to look around. On a phone, use the stick to walk while dragging elsewhere to look. Press R to return to the entrance.

Turn around at the entrance and tap the double doors or face them and press **E**. The passage by the lake windows leads to the checkered entry gallery and south porch. Take the passage on the other side of the hearth for the dining room, kitchen and bedroom hall. The same controls work on the sliding doors. See the [floor plans and room views](docs/house/README.md).

Tap the optical table or press B to edit the experiment. Both desk screens show the selected detector image using the workbench’s color scale. The monitor plots irradiance across its center row as a fraction of the image peak. Tap either screen, use **Detector** or press Space to cycle through the detectors on the board. The screens go dark when the board has no detectors.

## Run locally

The checked-in GLB and WebP files are ready to use. The browser needs WebGL 2.

```sh
npm ci
npm run dev
```

Run `npm test` to check the optical laws, example readings and layout constraints. Run `npm run build` and `npm run preview` to check the production bundle.

## Edit the room

Open [the house](artwork/house.blend) with [the lab](artwork/observatory.blend) beside it. The furniture is grouped by room. The [house guide](docs/house/README.md) covers the layout, the empty shell and the finished Blender export.

Open [the editable scene](artwork/observatory.blend) in Blender 5.2 to inspect the room, lights and entry camera. The sky and surface textures are packed into the file. The live detector screens, movable parts and rays come from Three.js.

To change the web model, edit `tools/observatory.py`. The script builds the room in meters, bakes lighting into a texture for the architecture and vertex colors for furnishings, and exports the display UVs, lamp positions and collision boxes. Run it at the repository root. The optional `BLEND_FILE` saves a copy before materials are combined for the web.

```sh
BLEND_FILE=/tmp/observatory.blend blender -b --factory-startup -t 3 --python-exit-code 1 -P tools/observatory.py
sh tools/denoise.sh
```

The generator runs Blender's cloth solver once for all four curtains. Edit `tools/curtains.py` to adjust the pleats, hem or stiffness. The rod and brass tieback pin the cloth while it settles. The generator simplifies the final frame and bakes the folds into the furnishings' vertex colors. The browser loads a static mesh.

The bake defaults to CPU. Set `OPTIX=1` to use a supported NVIDIA device. The denoising pass uses ImageMagick and Intel Open Image Denoise. To regenerate the mountain panorama or the wood grain, rug and prints, run `python tools/horizon.py` or `python tools/finishes.py` with NumPy and Pillow 10.4 or newer before saving the Blender scene.

The prints above the sofa illustrate [Young’s double-slit experiment](https://openstax.org/books/university-physics-volume-3/pages/3-1-youngs-double-slit-interference), the **Quarter-wave plate** example and the 350 mm focal length from **Thin lens**. The [quarter-wave plate](https://www.rp-photonics.com/waveplates.html) converts linear polarization to circular polarization when its fast axis is at 45° to the incoming electric field. Regenerating the prints with `tools/finishes.py` requires the P052 OpenType fonts (Italic and Bold) from [URW Base 35](https://github.com/ArtifexSoftware/urw-base35-fonts).

The walkable scene adds the lakeshore in `src/landscape.js`. Nearby firs have tapered trunks and irregular rings of branches. Smaller shoots appear as you approach the windows. The distant forest uses a single instanced mesh. The lake reflects the mountain panorama, with local shading around stones in the shallows. The [lakeshore report](docs/lakeshore.md) explains the beach profile and tree placement. Run `python tools/landscape.py` with NumPy and Pillow to regenerate the exterior textures independently of the Blender bake.

The room enlarges the 1,200 × 600 mm breadboard fourfold for visibility and uses the same 48 × 24 hole pattern as the editor. The desk and telescope are scenery. The previous room model and textures remain in `artwork/room` outside the web build.

### California relief

The framed map above the desk uses [NOAA ETOPO 2022](https://doi.org/10.25921/fd45-gt74) elevations and the [2024 Census state boundaries](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip). It uses the California Albers projection (EPSG 3310) with about 17× vertical exaggeration. The Blender mesh and the elevation colors both come from `artwork/california.npz`, so normal rebuilds work offline.

To refresh the terrain, put the Census ZIP and the [15 arc-second surface tiles](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/) `ETOPO_2022_v1_15s_N45W135_surface.tif` and `ETOPO_2022_v1_15s_N45W120_surface.tif` in one directory. With NumPy, Pillow, SciPy, pyshp, pyproj and pydelatin installed, run `python tools/california.py /path/to/data`, then `python tools/finishes.py` and rebuild the room as above.
