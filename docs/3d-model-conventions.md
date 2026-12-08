# 3D model conventions

## Representative, not exact

Every model is generated in code (`src/features/viewport/models/`). Dimensions that matter (case size, card length and height, cooler height, board size) come from the catalog; the exterior detail is a representative shape for that kind of product. The part detail panel says so, and a graphics card whose dimensions are only `representative` triggers a compatibility warning. No retail model files are bundled.

## Coordinate frames (millimetres, scene scaled by 0.001)

- **Case frame**: origin on the floor at the footprint centre, +Y up, +Z towards the front, +X to the viewer's right when facing the front. The glass panel is on -X, so the motherboard tray is on the +X side.
- **Board frame**: origin at the centre of the PCB component surface, +X towards the front, +Y up, +Z out of the board towards the glass. The board group is rotated -90 degrees about Y.
- Board positions are written as (u, v), millimetres from the rear I/O edge and from the top edge, and converted by `toBoard`.
- A graphics card's origin is the PCIe slot at the bracket plane; the card runs along +X to its length, rises along board +Z to its height and hangs its fans towards -Y.
- A case fan's orientation is derived from its slot's outward vector and its intake or exhaust state (`faceOutward` in `viewport/orient.ts`); flipping a fan only changes that state.

## Mounting

All placement is data in `build/mounting.ts`: board position from case gaps, DIMM, M.2 and PCIe positions from `BOARD_SPECS`, fan slots from each case's `fanZones`, PSU box on the case floor, and drive positions on top of the PSU shroud. The scene never positions a part by hand, so the same maths backs the engine and the scene. `build/geometry.test.ts` checks, for every case, that boards, compatible graphics cards, the PSU, drives and fan slots stay inside the shell and clear of the PSU shroud.

## Materials, lighting and performance

Shared physically based materials in `viewport/materials.ts` (metal, glass, PCB); case paint is per-colour. Lighting presets in `viewport/lighting.ts` plus a procedurally lit environment map. Light and dark themes adjust the stage backdrop. Geometry is cached by dimensions (`viewport/core.ts`). Quality profiles control shadows, environment resolution, DPR cap and segment counts.

## Fan blades and baked shadows

Fan and graphics-card rotors build one merged blade geometry (`bladeRingGeo`), pitched and spaced exactly as the per-blade meshes were. The rotor group carries `userData.bakeIgnore` so the baked studio shadows ignore its rotation (see [architecture.md](architecture.md)). Any new spinning part should set the same flag on its rotating group, otherwise it keeps the shadows live on every frame.

## Adding a model

Add a key to `catalog/modelBuilders.ts`, implement it in `viewport/models/`, register it in `registry.tsx` (the registry is typed `Record<ModelBuilderKey, ...>`, so a missing implementation fails type-checking), then reference the key from the catalog item.

## Representative models, not retail scans

Every model is a procedural shape built from catalog dimensions (`representative: true` in the schema). Dimensions that drive fit checks come from the catalog and say where they come from (`dimensionBasis` for graphics cards). A shape never claims to be the exact retail product, and the Part tab says so. Case clearance numbers are shown as text in the Part tab (see [compatibility-engine.md](compatibility-engine.md)); the View menu's Measurements mode draws dimension lines that distinguish catalog values from model estimates.

## Connections guide

The Summary tab lists which cables normally join the installed parts (`build/cables.ts`). It is a checklist. Customize > Cables draws representative sleeved paths, not a cable simulation. SpecCraft makes no airflow or thermal simulation: the airflow arrows only show fan direction.

## Assembly mode

`features/assembly/steps.ts` defines the 12 steps and which step each slot appears in; `PcAssembly` hides slots that have not appeared yet by passing `present={false}` to their `Part`. Until the motherboard step, the board and everything mounted on it use the `outside` offset on `Part` (along the board normal, one case width plus 140 mm) so they sit beside the case. Isolation and hiding use the same `present` gate. Models are representative shapes; the assembly panel says so.

## Not implemented

Clickable information hotspots were not built. Cable sleeves, airflow arrows and the measurement lines are illustrative overlays, not simulations. See [known-limitations.md](known-limitations.md).
