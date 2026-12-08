# Hardware catalog

JSON files in `src/features/catalog/data/`, one per category, each `{ "schemaVersion": 1, "items": [...] }`. Every item is validated at start-up by the Zod schemas in `catalog/schemas.ts` plus cross-field checks in `catalog/catalog.ts` (for example: air coolers need a height, AIO coolers need a radiator size, NVMe drives must be M.2, a CPU's `maxPowerW` cannot be below its `tdpW`). If anything is invalid the app refuses to start and lists every error, so bad data cannot reach the engine.

## Contents

82 parts: 5 cases, 11 motherboards, 14 CPUs, 13 graphics cards, 9 memory kits, 8 drives, 7 power supplies, 8 coolers, 5 case fans, 2 PCIe cards. Sockets AM4, AM5, LGA1700, LGA1851; DDR4 and DDR5; ATX, mATX and ITX boards; ATX and SFX power supplies.

## Fields that matter for compatibility

| Category    | Fields used by the engine                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| CPU         | socket, family, memory types, max memory, TDP and maximum power, integrated graphics                                       |
| Motherboard | socket, chipset, form factor, memory type, slots, max memory, M.2 slots, SATA ports, supported CPU families, BIOS families |
| Memory      | type, modules, capacity per module, speed, optional height                                                                 |
| Graphics    | length, height, slot width, board power, vendor-recommended PSU, power connectors, dimension basis                         |
| Case        | board and PSU form factors, outer size, max GPU length, max cooler height, expansion slots, drive bays, fan zones          |
| Cooler      | type, sockets, height (air), radiator size (AIO), rated TDP, memory clearance                                              |
| PSU         | wattage, form factor, native 16-pin cable                                                                                  |
| Storage     | interface, form factor, capacity                                                                                           |

## Accuracy rules

- Never invent a specification. If a number is not known, leave the optional field out; the engine then reports "insufficient data" instead of guessing (for example memory height against a cooler's clearance).
- `supportedCpuFamilies` absent means "not verified": the engine reports insufficient data for that board and CPU pair.
- Graphics cards carry `dimensionBasis` (`founders-edition`, `reference`, `partner-listed`, `representative`). A `representative` size triggers a warning that the length should be checked against the real product.
- Prices are labelled; see [pricing.md](pricing.md).
- Case fan-zone geometry (span, inset, offsets) and drive-bay layout drive the 3D scene; they are representative of the case class, not CAD data.

## Verification status and custom parts

Each part has `verification` (`verified`, `partial`, `unverified`), `modelNumber`, `specSource` (an https link), `lastVerified` (a date) and `custom`. Cross-checks in `catalog.ts` reject `verified` or `partial` entries that lack the recorded source, date or model number. Do not set a part to verified unless you compared it with the manufacturer's page; leave it `unverified` otherwise. Power supplies may carry `lengthMm` and cases `maxPsuLengthMm`; the power supply length rule only runs when both exist.

Custom parts (`custom-` ids, up to 60) are validated with the same schemas, forced to `unverified` with no source, and stored in the browser (`STORAGE_KEYS.customParts`). `listItems` returns curated parts only; `listAllItems` adds custom ones for the Explorer, picker and compare page.

The current catalog contains 82 curated items. All 82 are `unverified`, with zero recorded manufacturer verification URLs, exact model numbers or product-page URLs in the catalog JSON. Where available, the interface links to the manufacturer's site as a starting point. The Explorer shows procedural previews and category icons using the project's own assets. Representative GPU dimensions remain labelled, and the 3D previews depict part geometry for inspection rather than exact retail product appearances.

## Adding a part

1. Add an object to the right JSON file following a neighbouring entry. Use a kebab-case id.
2. Choose a `model.builder` from `catalog/modelBuilders.ts` (the 3D shape used).
3. Run `pnpm test`: the catalog, geometry and engine tests will reject inconsistent data, and the geometry test checks the part against every case.
4. Add a product link in `productUrl` only if you have verified it; otherwise the manufacturer site from `manufacturers.json` is used.

Collected prices are not stored in the catalog. They live in `src/features/pricing/data/prices.json`, keyed by catalog id, so the catalog stays a record of specifications. `price.amountUsd` in the catalog is the illustrative reference estimate.

## Visual customization metadata

Catalog entries may carry optional `led` metadata for a fixed-color LED, RGB, addressable RGB, or a confirmed absence of lighting. The metadata can specify modeled zones and a source. The older RGB flags enable representative model emitters. They should not be treated as verified manufacturer zone information. The case light strip is an illustrative addition. Two fan entries now cite their manufacturer for addressable lighting: the Corsair SP120 RGB ELITE uses a hub emitter in the model, and the Lian Li SL120 V2 uses side diffusers. The source record covers the lighting capability, while the independent 3D controls remain illustrative. [Corsair product specifications](https://www.corsair.com/ww/en/p/case-fans/co-9050108-ww/icue-sp120-rgb-elite-performance-120mm-pwm-fan-a-single-pack-co-9050108-ww) · [Lian Li product specifications](https://lian-li.com/product/uni-fan-sl-v2/)

Fan and radiator mounts use a case's declared zone, position, sizes and span. The schema can describe rear, front, top, side and bottom mounts. The Builder only offers positions recorded for the selected case. No side or bottom mount specifications were added to the bundled catalog in this pass. Visual finishes are stored separately from the product entry.
