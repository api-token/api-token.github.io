# Observatory lakeshore consensus

## Decision

Model a sheltered, mixed sand-and-gravel shore in a glacial basin. Give the water a shallow shelf, let the exposed bank rise gently, then take up the remaining height on the wooded slope toward the lab. Keep a visible apron of cool gray stone between the trees and water on both shores. Retain the moonlit opening, dense distant forest and snow higher up. Exclude houses and exposed dirt from the shore.

The field evidence, independent terrain review and mesh measurements agree on separating the beach from the upland. A single slope for the whole bank would miss that distinction. Steeper rocky headlands are plausible, but a gentler depositional shore suits these two windows.

## What shapes the shore

- **Basin and sediment.** Glacial erosion and deposits leave an uneven basin with rock outcrops and pockets of loose sediment. The [Tahoe Regional Planning Agency handbook, table 8-5](https://tahoebmp.org/Documents/BMPHandbook/Ch8_ShorezoneProtectiveStructuresandBMPs.pdf) includes 0–9% morainic and alluvial shores and 5–15% volcanic and morainic shores, alongside much steeper districts. Those classes describe regional terrain. They do not specify the slope at the waterline.
- **Wave exposure and sorting.** The distance wind blows over open water limits wave growth. Waves move and sort sediment, leaving coarser stones in some areas and a lower, finer bed in others. [Margaret Winter’s 2012 survey of 19 South Island lakes](https://ourarchive.otago.ac.nz/view/delivery/64OTAGO_INST/12396633480001891/13397113700001891) reports typical mixed sand-and-gravel slopes of 10–20% and considerably steeper pure gravel profiles (chapter 4, discussion of figure 4.7). Table 4.4 gives median widths of 7.1 m for mixed, 4.77 m for composite and 3.18 m for pure gravel beaches. Width runs from the water to the storm berm (§3.3.1). Lake Manapouri mixed profiles in appendix 1, p. 249, range from 13–16%. The study found no universal grain-size rule for slope.
- **Cross-check.** [Jennings and Shulmeister, 2002, table 2](https://www.vliz.be/imisdocs/publications/ocrd/53230.pdf) found 4–13% grades on mixed marine beaches. The overlap reinforces the choice of a gentle profile. The lake survey carries more weight here because ocean swell, tides and fetch differ.
- **Tree line.** Inundation, wave wash and sometimes spring ice disturb the lower shore and prevent continuous soil and plant cover. See the [Minnesota DNR Lakeshore System, pp. 1–2](https://files.dnr.state.mn.us/natural_resources/npc/lake_shore/ebf_lk_system.pdf). The measured distance to the berm is a useful spatial reference. It does not establish a fixed distance to the first conifer.
- **Appearance.** [Sand Harbor](https://parks.nv.gov/parks/lake-tahoe-nevada-state-park) illustrates clustered stones and partially submerged boulders. [Lake McDonald](https://www.nps.gov/glac/planyourvisit/lakemcdonald.htm) shows the dark reflection under a far treeline. These informed the palette and composition. No reference imagery is used as an asset.

## Diagnosis and targets

The pre-redesign mesh flattened only a narrow elevation band. The transition concentrated the drop just uphill. Coarse triangles on the far side cut across that band. Trees were placed by elevation, with separate hand-placed pines bypassing that rule. The closest near pine and far grove center were 0.44 m and 0.38 m from water. Along the north and east views, the steepest one-metre drops were 0.53 m and 0.57 m.

Use the gentler end of the lake study and the overlap with the Tahoe classes. These targets fit the scale of the room and the view through its windows.

| Feature | Design target | Reason |
| --- | --- | --- |
| Exposed bank | About 10–13% (5.7–7.4°) for the first 5 m | Leave enough room to read the slope and wet edge |
| Shallows | About 5–8% for the first few metres underwater | Continue the profile into a gradual change in water color |
| Trees | At least 5 m horizontal clearance for trunks and grove centers, with extra space for the wider far groves | Keep branches and roots back from the active shore |
| Lab slope | Water about 16–18 m from the two window viewpoints, with a smooth change of grade above the beach | Spread the roughly 3 m fall without losing the lake behind a shoulder |

Grade is vertical rise divided by horizontal run. A 10% grade rises 0.5 m over 5 m. The lake survey averaged full beach profiles. The five-metre check below isolates the part of this scene closest to the water.

## Applied design and checks

The model now measures distance to a pair of irregular shorelines. The first 3 m underwater follow a 6.5% grade, then deepen. On land the nominal grade is 11.8%, with small variations along the shore. The grade changes gradually between 4 and 6 m inland. This leaves room to reach the lab floor without compressing the drop into a short ledge. The soil texture fades out within 10.5 m of the lab center, well before the beach. Wet gravel darkens at the water and larger cobbles cluster higher up.

The comparison uses the mesh immediately before the profile redesign. All distances are horizontal. Both cameras are 1.73 m above the lab floor. North uses (x, z) = (2.43, −5.10) at 0.346 radians clockwise from north. East uses (5.16, −1.08) at 1.54 radians.

| Measurement | North before | North revised | East before | East revised |
| --- | ---: | ---: | ---: | ---: |
| Camera to water | 13.8 m | 16.8 m | 10.3 m | 16.0 m |
| Largest drop over any metre on the way to the water | 0.53 m | 0.32 m | 0.57 m | 0.27 m |
| Average grade over the last 5 m of dry ground | 10.4% | 9.0% | 30.9% | 12.1% |

The north beach was already gentle at the water. The steep section above it needed the extra room. In the east, both sections needed regrading. Oblique views cross more ground than a line perpendicular to the shore, so their apparent grades can be lower than the design grade.

Across 360 evenly spaced directions from the room center, the median five-metre grade fell from 25.3% to 12.0% on the near side and from 27.5% to 10.8% across the lake. Every direction now crosses the mesh waterline twice. Measuring from each tree position to the closest line segment where the terrain meets the lake gives a minimum of 5.58 m for individual pines and 7.10 m for grove centers. Branches and the outer trees painted into each seven-tree cluster can extend closer.

The denser shoreline costs about 13,500 additional terrain and water triangles. The open lake uses wider mesh spacing. All 1,734 distant groves share one instanced draw. On the near shore, each fir has a distinct lean, crown profile and branch spacing. The trunks share one instanced draw. Branches are batched by stand, with extra shoots visible near the windows. Terrain color and contact shadows are computed once, and the water reuses the shore vertices without a reflection pass.
