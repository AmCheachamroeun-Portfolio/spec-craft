# Testing and bug-fixing report (session 4)

Baseline commit `f391c49`. The session ran in a Linux sandbox against a copy of the repository; source changes were copied back to the project folder. Nothing was committed.

## Environment

- Node 22.23.5; pnpm was not installed on the host sandbox, so pnpm 10.34.9 was installed separately for the run (the project does not pin a pnpm version). The `node_modules` in the project folder holds macOS binaries and was not touched.
- The commands below are the configured `package.json` scripts.

| Command          | Baseline                            | Final                       |
| ---------------- | ----------------------------------- | --------------------------- |
| `pnpm lint`      | 0 errors, 8 warnings (fast-refresh) | 0 errors, 8 warnings (same) |
| `pnpm typecheck` | 0 errors                            | 0 errors                    |
| `pnpm test`      | 42 files, 324 tests passed          | 50 files, 432 tests passed (measured afterwards at commit `9556d5f`) |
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


## Correction to the session 4 record

The final unit-test count was never written down for session 4. It was measured afterwards by running the suite on a clean checkout of commit `9556d5f` (the end of session 4): **50 files, 432 tests passed**, lint 0 errors and the same 8 fast-refresh warnings.

# Final stabilization session (session 5)

Starting point: commit `9556d5f` plus no local changes. The session ran partly in a Linux sandbox (commands, unit tests, build) and partly in the Claude desktop app's built-in browser pane, which loaded the real running dev server on the Mac at port 2000. Nothing was committed, pushed or deployed. The user's own saved builds on `localhost:2000` were not modified: destructive and fixture-based tests used the separate `127.0.0.1:2000` origin, which has its own empty browser storage. One Settings switch on `localhost:2000` was toggled to measure its click area and put back immediately.

## Command results

| Command | Result |
| --- | --- |
| `pnpm lint` | 0 errors, **0 warnings** (was 8 fast-refresh warnings; fixed by moving helpers, no rule disabled) |
| `pnpm typecheck` | 0 errors |
| `pnpm test` | **52 files, 520 tests passed** (was 50 files, 432 tests) |
| `pnpm build` | passed; inline-script hash in `vercel.json` still matches `dist/index.html` |
| `pnpm audit` | no known vulnerabilities (all and production-only) |
| `pnpm test:e2e` | **not run: blocked** (Chromium download refused by the sandbox network allowlist) |
| `vite preview` smoke test on port 2000 | **not run** (needs a shell on the Mac; see the manual steps below) |

## Fixed and reverified

| # | Finding | Fix | Evidence |
| --- | --- | --- | --- |
| 1 | Picker warnings for tight GPU, cooler and PSU fit showed the raw `{{case}}` text and long floating-point numbers. | `compat/engine.ts` now passes the case name and rounds margins to 0.1 mm. | New `compat/issueMessages.test.ts` checks every `{{placeholder}}` in English and Khmer is supplied by the engine, plus a rounding case (fails on the old code); live app checked. |
| 2 | Pasting appearance settings that have other studio sections but no display dropped the destination AIO display and its image. | `copyCompatibleAppearance` keeps the destination display. | New case in `build/appearanceTransfer.test.ts`. |
| 3 | PDF export stretched the screenshot and was about 7 MB. | Aspect-preserving, height-capped placement and compressed output (`pdf.ts`). | New `export/pdf.test.ts` (3 of 4 tests fail on the old code); live export went from about 7.08 MB to about 220 KB. |
| 4 | Custom manufacturer website links accepted any URL scheme, as the part links did. | `manufacturersSchema` accepts http(s) only. | `catalog/catalog.test.ts` ("manufacturer links"). |
| 5 | LED source link on the Look tab lacked `noopener`. | `rel="noopener noreferrer"`. | Code review. |
| 6 | 8 fast-refresh warnings. | Non-component helpers moved to `builder/previewState.ts`, `builder/warningSlots.ts`, `builder/studioActions.ts`; importers updated. | Lint 0 warnings; all unit tests pass; app loads with no console errors, Planner and Customize tabs open. |
| 7 | Settings switches were 36x20 px with no larger click area. | Invisible 42x34 px extension on the switch (look unchanged). | Measured in the live app; a click just outside the visible switch toggles it. |
| 8 | Explorer favourite (heart) buttons were 22x22 px. | Invisible extension to 26x26 px (look unchanged). | Measured in the live app. |

The seven session 4 fixes were reverified in the browser (isolated storage): case switch removes fans and undo restores them; LCD image replace, undo, duplicate and delete keep or release images correctly; an unreadable library entry is set aside with a notice while good builds load; pasting an appearance keeps the destination display; share links and JSON imports reject tampered, oversized, wrongly typed and prototype-key data and strip bidirectional control characters.

## Verified in the running application

- Builder journey on `localhost:2000` and `127.0.0.1:2000`: scene loads, Parts, Planner and Customize tabs, undo and redo, export menu (JSON, CSV, PNG, PDF, copy), share link round trip.
- WebGL context loss: forcing a loss shows "Restoring the 3D view" and "Retry 3D view"; restoring the context brought back the full scene on the same canvas within 3 seconds; losing it again and pressing Retry also recovered. The page never stayed stuck.
- Responsive sweep at 1440 (earlier), 1024, 768, 390 and 375 px across Builder, Explorer, My builds, Compare, Guides, a guide page, Settings and both print routes: no page-level horizontal overflow and no "Page not found". The Explorer category strip is a deliberate horizontal scroller.
- Khmer sweep on the same pages (excluding 1440): every page renders Khmer text, `lang="km"`, no raw translation keys, no overflow; switching back to English restored `lang="en"`.
- DOM accessibility checks on six pages: no unnamed buttons, links or form controls, no images without `alt`, no skipped heading levels, a `main` landmark and a skip link everywhere. Findings: the Builder and Explorer pages have no `h1`; the checkboxes are 14 px but sit inside labels, so the label text is the larger target.
- Console: no errors during the sweeps above.
- One idle-scene sample (visible pane, Apple M2 Pro, device pixel ratio 2, 1328x1332 canvas): 360 frames in 3 s, mean 8.4 ms, 95th percentile 9.0 ms, worst 17.1 ms; page JavaScript heap about 96 MB, 97 MB after the test. This is a single idle sample, not a benchmark.

## Implemented but not verified in this session

- Playwright E2E.
- Production build served by `vite preview` on port 2000.
- Frame timing while orbiting, Showcase presets, mode transitions and any animation in motion: the browser pane was hidden for part of the session, which throttles frames to about 1 per second, so those numbers were discarded rather than reported. Draw-call and triangle counts were not re-collected.
- Visual review of every 3D mode (exploded, airflow, Showcase) and of light and dark themes beyond the pages listed above.
- Invalid LCD uploads in the browser (GIF, renamed text file, over 4 MB): the logic in `lib/imageStore.ts` was reviewed (type allow-list, 4 MB cap, decode check, re-encode to 256 px WebP so embedded metadata is dropped), but it was not exercised with real files in the browser this session.
- Repeated-action memory leak checks over long sessions.
- Real PNG/PDF output opened in a native viewer and the native print dialog.
- Safari, Firefox and physical touch devices.
- Screen-reader behaviour and colour contrast measurement.

## Manual steps for the owner

1. On the Mac, in the project folder: `pnpm exec playwright install chromium`, then `pnpm test:e2e` (the config reuses a server on port 2000). Record the real counts here.
2. `pnpm build`, then `pnpm exec vite preview --host 127.0.0.1 --port 2000 --strictPort`. Open `/builder`, `/explorer`, `/builds`, `/compare`, `/guides`, `/settings` and `/print/shopping`. Check the console for errors and for `Content-Security-Policy-Report-Only` messages, reload on a deep link, and force a context loss as described above.
3. With the browser pane visible, orbit the Builder for 10 seconds and record frame times, then repeat on Showcase.
4. Upload a GIF, a renamed `.txt` and an image over 4 MB as the AIO display image and confirm each shows a clear error and leaves the existing image alone.

# Final E2E regression session (session 6)

Starting point: commit `439240b`. Commands (lint, typecheck, unit tests, build, audit) ran in a Linux sandbox on a separate copy of the project with its own `node_modules`, so the Mac's installation was not touched. The running production preview on the Mac at `127.0.0.1:2000` was inspected in the Claude desktop app's built-in browser. Nothing was committed, pushed or deployed.

## Original local E2E result (run by the owner on the Mac)

38 tests: **35 passed, 2 failed, 1 skipped.** These numbers come from the owner's run; the sandbox cannot run Playwright (see "Not verified").

## Root causes and fixes

| Test | Root cause | Fix |
| --- | --- | --- |
| `builder.spec.ts` "switches view mode and camera view with accessible controls" | **Outdated test, not an app bug.** The toolbar was consolidated earlier: view modes are a native select named "View mode" (Assembled, Panel off, Exploded, Airflow, Showcase) and the camera presets are radio items in the "View" menu. The test still looked for radio buttons named "Exploded", "Front" and so on, which no longer exist. Showcase also swaps the toolbar for the Showcase controls. | Test rewritten to follow the real flow: choose each mode in the select and check its value, enter Showcase and leave it with "Return to Builder" (the earlier mode is restored), then open the View menu and check every one of the 8 camera presets (Front, Rear, Side, Top, 3D, Right, Interior, Close-up) is selectable and reported as checked. Added one keyboard test for the View menu. No assertion removed, no timeout raised, no forced click. |
| `explorer.spec.ts` "comparing builds works from query parameters" | **Ambiguous test.** Builds mode intentionally renders two tables (hardware and compatibility, and appearance), so `getByRole('table')` matched both. | App: each comparison table now has a visually hidden `<caption>` ("Part comparison", "Hardware and compatibility comparison", "Appearance comparison"; Khmer included), so assistive technology also gets a name for each table. Test: tables are found by name, and it checks that the query parameters restore the Builds mode, both builds appear in both tables, the hardware rows (compatibility, processor) and the appearance rows (lighting effect, case colour) show each build's data, and both "Apply appearance" buttons exist. The appearance comparison is unchanged. |
| Skipped test (`responsive.spec.ts` "the navigation is reachable through the menu button") | **Intentional.** The test calls `test.skip` on viewports 1024 px or wider because the menu button exists only below that breakpoint. The `desktop-chrome` project runs every spec and skips it; the `mobile-chrome` project (Pixel 7, 412 px) runs `responsive.spec.ts` and executes it. | Left as is; reason documented here. |

One more fix came from the page-heading check: the Builder and Explorer pages had no `h1`. Each now has a visually hidden `h1` using the existing "Builder" and "Explorer" labels (absolutely positioned, so the layout is unchanged). A new unit test checks the Builder heading in English and Khmer.

## Command results (sandbox, Node 22.23.5, pnpm 12.26.0)

| Command | Result |
| --- | --- |
| `pnpm lint` | 0 errors, 0 warnings |
| `pnpm typecheck` | 0 errors (includes `tests/e2e` and `playwright.config.ts`) |
| `pnpm test` | **52 files, 521 tests passed** (was 520; +1 Builder heading test) |
| `pnpm build` | passed |
| `pnpm audit` | no known vulnerabilities |
| `pnpm test:e2e` | **not run here**: Chromium cannot be downloaded in the sandbox. `playwright test --list` shows 39 tests (36 desktop, 3 mobile): the previous 38 plus the new keyboard test. |

## Verified in the running production preview (built-in browser, port 2000)

The server on port 2000 was confirmed to be SpecCraft. It was serving an older build, so the freshly built `dist` (built in the sandbox from the same source plus these fixes) was copied into the project's `dist` folder and the pages were reloaded. Old hashed files could not be deleted from `dist` and stay there unused until the next `pnpm build`.

- Builder toolbar: "View mode" select with the five modes; "View" menu with eight radio items and correct checked state; choosing one closes the menu; opens with Enter, moves with the arrow keys and returns focus to the button. Showcase shows a "Camera" select and "Return to Builder", and returning restores the previous mode.
- Compare with `?builds=preset:entry-1080p,preset:enthusiast-4k`: Builds mode selected, two captioned tables, both builds in both, expected rows and both Apply buttons present. Khmer captions render.
- Deep-link loads of `/builder`, `/explorer`, `/builds`, `/guides`, `/guides/choosing-a-case`, `/settings`, `/compare`, `/print/shopping`, `/print/checklist`: no console errors. `/print/bogus` redirects to the Builder; an unknown route shows "Page not found".
- Headings: every page has one `h1` (Builder and Explorer after this session's fix).
- Language and theme: Khmer (`lang="km"`) and back to English; light and dark themes switch; body text contrast is high in both (roughly 15:1 or better, computed from the body colours only, not every element).

## Not verified in this session

- Playwright E2E (needs Chromium on the Mac): the rewritten Builder and Compare tests were checked against the real DOM and accessibility semantics in the browser, but they have **not been executed by Playwright**.
- Everything that needs a visible browser pane: the pane was hidden, so the page ran as a background page and the 3D view showed "The 3D view stopped" because animation frames were throttled (not treated as an app bug; context-loss recovery was verified in session 5). 3D rendering, Exploded, Airflow and Showcase visuals, orbit and Showcase frame times and the canvas-based checks remain open.
- Real PNG and PDF exports in a native viewer, the native print dialog, invalid LCD uploads with real files, full colour-contrast and screen-reader checks, Safari, Firefox and physical touch devices.
- The production build the Mac will serve is the sandbox-built copy; run `pnpm build` on the Mac for a native build.

## Node.js compatibility

`jsdom@31.0.1` and `w3c-xmlserializer@6.0.0` require Node `^22.22.2 || ^24.15.0 || >=26.0.0`. Node 24.14.0 is just below the 24.x range, which is why pnpm printed the engine warnings. The warnings are correct and were not suppressed. `package.json` `engines` was `>=22.18` (too loose) and now matches that range; the README says the same. Recommended: upgrade to the latest Node 24.x (24.15.0 or later) on the Mac, or use Node 22.22.2+. The sandbox ran everything above on 22.23.5 without warnings. The CI workflow uses `node-version: 22`, which resolves to the latest 22.x and satisfies the range. The lockfile was not changed and no global Node installation was modified.

