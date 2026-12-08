# Compatibility engine

`src/features/compat/engine.ts`. A pure function: `evaluateBuild(build, headroomPercent)` returns a `CompatReport`. Same input, same output; no network, no randomness, no model.

## States

| State          | Meaning                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- |
| `compatible`   | No issue found.                                                                               |
| `warning`      | Works on paper but tight, needs a BIOS update, needs an adapter or is below a recommendation. |
| `incompatible` | Will not fit or work.                                                                         |
| `insufficient` | The catalog lacks the data to decide (never reported as compatible).                          |
| `incomplete`   | A required part is missing.                                                                   |

Build status is the worst of: incompatible, then incomplete, then insufficient, then warning. Each category also gets its own status for the parts list.

## Rules

| Rule id                                      | Checks                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `cpu-socket`                                 | CPU socket equals board socket                                                                                       |
| `cpu-support`                                | Board lists the CPU family (else incompatible); BIOS-update families warn; unverified board data is `insufficient`   |
| `memory-type`                                | Kit type matches the board and the CPU                                                                               |
| `memory-capacity`                            | Modules fit the slots; total capacity within board and CPU limit; mixed kits warn                                    |
| `case-form-factor`                           | Board size accepted by the case                                                                                      |
| `gpu-length`, `gpu-slots`                    | Card length versus case limit (warning within 10 mm); slot width versus case and board; representative size warns    |
| `cooler-socket`, `cooler-height`             | Socket support; air cooler height versus case limit (warning within 5 mm)                                            |
| `cooler-rating`, `cooler-ram`                | Rated TDP below CPU TDP warns; memory height versus cooler clearance (unknown height is `insufficient`)              |
| `radiator`                                   | AIO radiator size supported by the chosen case zone; fans in the radiator's slots warn                               |
| `psu-form-factor`                            | PSU form factor accepted (SFX in an ATX-only case warns about an adapter)                                            |
| `psu-length`                                 | Power supply length versus the case limit, only when both numbers exist (else listed under Not checked)              |
| `psu-power`, `psu-connector`                 | PSU below estimated load is incompatible; below headroom or the card's recommended wattage warns; 16-pin cable warns |
| `storage-m2`, `storage-sata`, `storage-bays` | M.2 slots, SATA ports and 2.5/3.5-inch bays (a 2.5-inch drive in a free 3.5-inch bay warns about an adapter)         |
| `fan-mount`                                  | Fan size supported by the zone and slot exists; mixed sizes in one zone                                              |
| `expansion`                                  | PCIe cards versus free case slots and ITX single-slot boards                                                         |
| `required-part`                              | Case, board, CPU, memory, storage, PSU, cooler, and a GPU when the CPU lacks integrated graphics                     |

## Explanations and alternatives

Each issue has a translation key and parameters, rendered in the user's language. `suggestReplacements` (in `candidates.ts`) simulates every catalog part of the issue's category and returns up to three that remove the issue without adding new ones, ranked by price closeness. The part picker uses `evaluateCandidate` to mark parts that would conflict before they are installed.

## What was not checked

Every report carries a `notChecked` list: checks SpecCraft cannot make because the catalog has no verified data for them, listed only for parts that are installed (power supply length against the case, the number of cables a supply provides, lane sharing between M.2 and SATA, and the board maker's tested-memory list). The Summary tab shows them under "Not checked". A "compatible" result covers the rules above and nothing else.

## Clearances

`compat/clearances.ts` lists, for a selected graphics card or air cooler, the published dimension next to the published limit of the installed case or cooler: card length, expansion slots, cooler height and memory height under the cooler. A missing number is shown as "Not in the catalog", never estimated.

## Issue ids

Rules create issues without shared state. `evaluateBuild` numbers repeats within one report (`rule:message:n`), so ids are unique per report and identical for identical builds.

## Not covered

Shared resource conflicts such as M.2 slots that disable SATA ports or lane sharing are not modelled: the catalog has no verified per-board data for them, and SpecCraft does not guess. BIOS requirements are expressed per CPU family, not per BIOS version. Cable length, front-panel connectors, RAM profile support and cooler mounting-kit variants are not checked.
