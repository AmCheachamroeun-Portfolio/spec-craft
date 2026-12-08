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

Shared physically based materials in `viewport/materials.ts` (metal, glass, PCB); case paint is per-colour. Lighting presets in `viewport/lighting.ts` plus an image-based environment. Geometry is cached by dimensions (`viewport/core.ts`). Quality profiles control shadows, bloom, environment resolution, DPR cap and segment counts.

## Adding a model

Add a key to `catalog/modelBuilders.ts`, implement it in `viewport/models/`, register it in `registry.tsx` (the registry is typed `Record<ModelBuilderKey, ...>`, so a missing implementation fails type-checking), then reference the key from the catalog item.

## Representative models, not retail scans

Every model is a procedural shape built from catalog dimensions (`representative: true` in the schema). Dimensions that drive fit checks come from the catalog and say where they come from (`dimensionBasis` for graphics cards). A shape never claims to be the exact retail product, and the Part tab says so. Case clearance numbers are shown as text in the Part tab (see [compatibility-engine.md](compatibility-engine.md)); the scene does not draw measurement overlays.

## Connections guide

The Summary tab lists which cables normally join the installed parts (`build/cables.ts`). It is a checklist, not a 3D cable simulation. SpecCraft draws no cables and makes no airflow or thermal simulation: the airflow arrows only show fan direction.

## Not implemented

Clickable information hotspots, a drawn cable-routing view, a step-by-step 3D assembly mode and measurement overlays in the scene were not built: without a browser to look at the result in this review they could not be checked, and a wrong overlay is worse than none. The checklist and the connections guide cover the same ground in text.

