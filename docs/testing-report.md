# Testing and bug-fixing report (session 4)

Baseline commit `f391c49`. The session ran in a Linux sandbox against a copy of the repository; source changes were copied back to the project folder. Nothing was committed.

## Environment

- Node 22.23.5; pnpm was not installed on the host sandbox, so pnpm 10.34.9 was installed separately for the run (the project does not pin a pnpm version). The `node_modules` in the project folder holds macOS binaries and was not touched.
- The commands below are the configured `package.json` scripts.

| Command          | Baseline                            | Final                       |
| ---------------- | ----------------------------------- | --------------------------- |
| `pnpm lint`      | 0 errors, 8 warnings (fast-refresh) | 0 errors, 8 warnings (same) |
| `pnpm typecheck` | 0 errors                            | 0 errors                    |
| `pnpm test`      | 42 files, 324 tests passed          | see "Final run" below       |
| `pnpm build`     | passed                              | passed                      |
| `pnpm audit`     | not run                             | no known vulnerabilities    |
| `pnpm test:e2e`  | not run: blocked                    | not run: blocked            |

## Bugs found and fixed

| #   | Bug                                                                                                                                                                                                 | Root cause                                                            | Fix                                                                                                                                                                                                                       | Regression test                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | Switching case kept fans in slots the new case lacks. They still counted toward price, power and checklist but could not be mounted.                                                                | `setSingle` reconciled the radiator mount but not the fans.           | `reconcileFans` / `reconcileMounting` in `build/model.ts`, used by `setSingle` and by JSON and share-link import.                                                                                                         | `build/mountingReconcile.test.ts` (fails without the fix) |
| 2   | Replacing, removing or resetting the AIO LCD image deleted the stored file at once, so a saved copy of the build and undo pointed at a missing image. Deleting a saved build left its image behind. | `deleteImage` was called without checking who else referenced the id. | `releaseImage` in `stores/library.ts` deletes only unreferenced images (saved builds, open build, undo/redo). Saved-build delete uses it. A duplicate whose source image is missing no longer points at a missing record. | `stores/displayImages.test.ts`                            |
| 3   | One unreadable saved build discarded the whole library on load.                                                                                                                                     | The library was validated as one array.                               | Entries are validated one by one; unreadable ones are kept under a side key and a notice shows the count (English and Khmer).                                                                                             | `stores/libraryRecovery.test.ts`                          |
| 4   | Pasting an appearance without studio settings removed the destination's AIO display and image reference.                                                                                            | `copyCompatibleAppearance` returned a clone of the source.            | Keeps the destination display.                                                                                                                                                                                            | `build/appearanceTransfer.test.ts`                        |
| 5   | The planner accepted a NaN budget and returned builds with no real limit.                                                                                                                           | Every `cost > budget` check is false for NaN.                         | Non-finite budgets return `budget-too-low` with no options.                                                                                                                                                               | `recommend/plannerRobustness.test.ts`                     |
| 6   | Imported or shared names could carry bidirectional overrides (U+202E and similar).                                                                                                                  | `sanitizeText` removed only ASCII controls.                           | Also removes U+2028-2029, U+202A-202E, U+2066-2069. Zero-width characters stay (Khmer word breaks).                                                                                                                       | `export/importHardening.test.ts`                          |
| 7   | `z.url()` accepted `javascript:` and `data:` links on custom parts, rendered as `href`.                                                                                                             | Schema allowed any URL scheme.                                        | Product and source links accept http(s) only.                                                                                                                                                                             | `catalog/catalog.test.ts`                                 |

## Tests added

`catalog/integrity.test.ts` (11 cross-record catalog checks), `compat/boundaries.test.ts` (30 threshold and unknown-data checks), `build/mountingReconcile.test.ts`, `build/appearanceTransfer.test.ts`, `stores/displayImages.test.ts`, `stores/libraryRecovery.test.ts`, `recommend/plannerRobustness.test.ts` (every use case, edge budgets, locks), `export/importHardening.test.ts` (versions, missing fields, prototype keys, size, Khmer, share-link tampering), plus one link-safety test.

## Verified by automated tests

- Catalog: unique ids, names and model numbers; socket and memory-type consistency; board capacities against the 3D layout; fan zones inside the case; radiator layouts representable; cooler data self-consistent. No data defects found.
- Compatibility: GPU length, cooler height and PSU length at the exact warning and blocking thresholds; PSU wattage at the load; memory slots and capacity; M.2, SATA and bay limits; fan and radiator rules; unknown data is never reported as compatible. No engine defects found.
- Planner: all 16 use cases at three budgets stay compatible, complete and within budget; determinism; locked parts; applying a plan keeps appearance and price overrides.
- Persistence, import and export at the logic level, as listed above.

## Not verified (blocked by the environment)

- Playwright E2E (Chromium download refused by the sandbox network) and every browser-based phase: 3D rendering, RGB and fan visuals, LCD display, interactive modes, Showcase and PNG capture, WebGL context loss, responsive widths, print layouts, accessibility checks in a browser, performance measurements (draw calls, frame timing).
- The built-in browser cannot open servers started from the sandbox, so no live check was possible.
- Contrast, touch-target and screen-reader behaviour were not tested. The Settings switches remain 36x20 px (existing limitation).
- No performance numbers were collected. Production bundle (gzip): main chunk 219 kB, storage chunk 178 kB, jsPDF 129 kB, Builder page 33 kB, Viewport 19 kB.

## Remaining manual checklist

Run `pnpm test:e2e` on a machine with Chromium, then follow [manual-verification.md](manual-verification.md), adding: case switch with fans populated (fans should disappear and undo should restore them), replace LCD image then undo, save a build with an LCD image then delete it, paste an appearance onto a build with an LCD image.
