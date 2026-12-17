# Observatory house

![The great room looking toward the lake](views/great-room.webp)

Choose **Walk lab** or open `/#lab`. Use **WASD** or the touch stick to walk and drag to look around. Press **R** to return to the lab entrance or **B** to open the workbench. You can keep moving while help is open.

Turn around at the entrance to find the double doors. Tap a door, use the on-screen button or press **E** to open or close it. If you block a moving door, step clear to let it finish or use the door control again to reverse it.

[Open the illustrated tour](tour.html) locally to compare the design stages and look around the finished rooms. Use the left and right arrows to switch views. In **Floor plans**, tap a room to zoom in, then switch between drawings to see how the furniture fits.

## Floor plans

[Architectural plan](floor-plan.svg) · [Furniture and walking routes](furniture.svg)

[![Architectural plan, north up](floor-plan.svg)](floor-plan.svg) | [![Furnished plan with circulation paths](furniture.svg)](furniture.svg)
:---:|:---:
Walls, windows and door swings | Furnishings and circulation

The single level measures **621.24 m²** to the wall centerlines, including the lab. The covered south porch adds 8 m². The existing 12 × 12 m optics lab occupies the northeast corner. Its double doors open into a **12 × 13.5 m great room** with a 6.35 m ridge and a fanlight overlooking the south shore.

Openings on either side of the hearth let visitors make a circuit through the dining room, kitchen and gallery. The route past the coffee bar keeps foot traffic out of the space between the island and sink. The bedrooms and utility rooms open onto a separate hall. The walk ends at the closed porch gate. The steps and flagstone path beyond it are scenery. See [the lakeshore notes](../lakeshore.md) for the island extension and the views from the lab.

## Great room framing

![Two king-post trusses seen from the lab doors, with the lake windows beyond](views/king-post.webp)

The room is a modern interpretation of an **American Rustic lodge**. The tall timber hall, stone hearth and setting recall the [National Park Service description of Old Faithful Inn](https://www.nps.gov/places/000/old-faithful-inn.htm). The squared beams and broad lake windows are departures from the log construction and small panes typical of [historic Rustic buildings](https://www.historycolorado.org/rustic).

Look up from the piano to see the two **king-post trusses**. Each has a full-width tie beam at the feet of the rafters, a central hanging post and two diagonal struts. The horizontal timbers running along the roof slopes are purlins. Below them, wall plates carry the framing over the windows to posts on solid wall. The end walls follow the roof pitch, leaving the arched fanlight open.

The [American Wood Council explains why low ties matter](https://awc.org/faq/what-is-the-difference-between-a-collar-tie-and-a-rafter-tie/). They resist the tendency of loaded rafters to push the walls apart. The truss layout follows the joint drawings in John Treybal’s [King Post Truss Joinery Analysis](https://www.tfguild.org/timber-frame-engineering-council/publications/view/16) (slides 2, 9, 14 and 22). That example has a shorter span and steeper pitch. The model simplifies concealed joints and has no structural calculations for this room.

## Arrangement

The layout follows Form School feng shui, with attention to shelter, sightlines and the paths people take.

- **Entrance and gallery.** The checkerboard floor spans the full 6 m at the porch doors, then narrows to 4.2 m between the paneled walls. The print cabinet faces the coat hooks, with a bench at the far end. From the porch, turn left for the kitchen, right for the great room or continue past the print cabinet to dining.
- **Great room.** A low console backs the sofa. Two angled chairs turn toward the fire and each other. The path to the windows runs behind the sofa, clear of the tea table. The grand piano sits diagonally near the lab entrance, with the reading chair in the quieter lake corner.
- **Kitchen and dining.** The kitchen and dining room share an open span between two timber posts. From the island, the cook looks across the oval table toward the north wall. The 3.12 m island sits between the ovens and the coffee bar, with about 1.5 m of clearance on either side. Two banks of drawers extend the prep counter along the south wall.
- **Bedrooms and study.** Both beds have solid walls behind the headboards, paired bedside tables and space to approach from either side. The beds sit off the door axes. The desk faces diagonally toward the guest room entrance with a wall behind the chair.
- **Bath, powder room and laundry.** These doors start closed and slide into the walls. A short wall screens the main toilet. The powder room toilet sits to the side of the opening.

![The checkered gallery looking in from the porch doors, with the print cabinet on the left and the hall tree on the right](views/gallery.webp)

## From the plan to the model

The [wall and opening dimensions](../../tools/house/plan.py) use meters, with +X east and +Z south in Three.js. In Blender, south maps to −Y and height to +Z. The [furniture schedule](../../tools/house/layout.py) sets each piece's center, clockwise rotation, width, depth and height. The same footprints drive walking collisions.

The empty shell established the room proportions and window views. Simple volumes made it possible to test furniture sizes and walking routes before modeling the joinery, upholstery and smaller objects. Comparing the piano in the north and south bays led to the north placement, keeping the lake corner open for reading.

| Empty shell | Furniture volumes | Finished room |
| --- | --- | --- |
| ![Empty great room](views/shell.webp) | ![Large pieces as blocks](views/volumes.webp) | ![Finished great room](views/hearth-wall.webp) |

## Edit and rebuild

Open [house.blend](../../artwork/house.blend) in Blender 5.3 with [observatory.blend](../../artwork/observatory.blend) in the same folder. The house links the lab and packs its own surface and sky textures. In the Outliner, expand a room and select a parent such as **Sofa pivot** to move a piece and its fittings together. Changes to the generated web model belong in the [Blender scripts](../../tools/house/build.py). Rebuilding replaces edits made directly in the generated file.

The checked-in site assets are ready to use. To regenerate them, run these commands from the repository root with Blender 5.3, Node.js, Python, NumPy and Pillow available. The first command installs the project dependencies, including gltfpack. The second redraws the prints and rugs and reuses the lab's existing wood grain. It can be skipped if the finishes are unchanged.

```sh
npm ci
python -B tools/house/finishes.py
BLEND_FILE="$PWD/artwork/house.blend" blender -b --factory-startup -t 3 --python-exit-code 1 -P tools/house/build.py
```

The finished bake uses a 4096 × 4096 light map and 512 Cycles samples, with twice as many samples for vertex colors. The default device is the CPU. Set `OPTIX=1` on a supported NVIDIA system. Set `SAMPLES=24` for a quick study. Omit `BLEND_FILE` to export only the web assets.

The finished build runs [Blender's cloth solver](../../tools/house/scarves.py) for 90 frames to drape the two scarves over the hall tree. It attaches the fringe to the settled hems and saves the final pose in both the Blender scene and the web model.

For an empty or blocked-out study, direct the output to a separate directory. Change `shell` to `mass` to include furniture volumes. Keep the downloaded repository in place so the saved study can resolve its link to the lab.

```sh
study=$(mktemp -d)
HOUSE_STAGE=shell HOUSE_OUT="$study" BLEND_FILE="$study/study.blend" SAMPLES=24 \
  blender -b --factory-startup -t 3 --python-exit-code 1 -P tools/house/build.py
```

## In the browser

The house geometry, lighting and finishes load on the first attempt to open the lab doors. The browser keeps the lab usable if that download fails and offers a retry. Each swinging or sliding door checks the walker's position along its travel, including with reduced motion enabled.

The lab and house have separate light maps. The house uses a second UV set for wood grain, art and woven patterns. Most curved surfaces carry baked vertex colors. Grouping furniture by room lets Three.js skip groups outside the camera view.

The hall clock starts at 10:08 and advances while visible. The fire flickers in view from the great room. Reduced motion keeps both still and skips animated door travel. On supported devices, both arches of the double vanity share one reflection, visible even through the open bathroom door.

Run `npm test` and `npm run build` after changing the models or viewer. The [walkthrough tests](../../test/house.test.js) use the exported geometry and collision bounds to check door travel, the clear gallery, routes through each room and the limits of the porch.

## Walkthrough audit

The [original report, findings and inventory](https://github.com/api-token/api-token.github.io/tree/6768dc43c0816013870b1deb8b43b535f7615a0a/docs/house/realism-audit) describe the house before the fixes. All 97 findings were addressed in [#81](https://github.com/api-token/api-token.github.io/pull/81) (15 P1), [#82](https://github.com/api-token/api-token.github.io/pull/82) (44 P2) and [#83](https://github.com/api-token/api-token.github.io/pull/83) (38 P3).
