# Known limitations

## Verification gaps in the latest review

- **End-to-end tests were not run.** The review environment could not download a Chromium build. Run `pnpm exec playwright install chromium && pnpm test:e2e` locally. The specs themselves were only type-checked.
- **No visual inspection.** Desktop, tablet and phone layouts, the 3D scene and the new Checklist, Upgrade ideas and budget controls were not looked at in a browser. Use the manual checklist.
- **No measured frame rate, memory use or Lighthouse score.** None is reported because none was measured.
- Checks ran on a Linux copy of the project with its own `node_modules`; the project folder's `node_modules` holds macOS binaries and was not touched.
- Specification values in the catalog were not re-verified against manufacturer pages in this review.

## Pricing and planning

- **No price source is enabled.** The pipeline is complete and tested, but no permitted automated source was verified, so `prices.json` is empty and the app shows reference estimates. See [pricing-sources.md](pricing-sources.md).
- The update workflow has not run on GitHub, and `actionlint` was not run. It was checked by parsing and by tests of its text.
- The currency table for foreign-currency sources is static and dated, not fetched.
- The planner chooses one memory kit and one drive and ignores fans and accessories. Scores compare specifications with rules-of-thumb targets, never performance.
- The compatibility engine checks power supply length only when both the supply length and the case limit are in the catalog. It does not check cable counts, lane sharing or board memory-support lists, or whether a radiator and graphics card collide. It lists these as "Not checked" instead.
- The 3D scene has no information hotspots and no drawn cables. Clearances appear as a bar view of published numbers, not a 3D fit simulation. The assembly guide is educational; it does not model tool access or manufacturer-specific steps.
- Price history and multi-source comparison are not implemented. The price file stores one entry per part, and `prices.json` is still empty, so only reference estimates appear.
- **The 3D assembly mode, new toolbar, clearance view and print pages were not looked at in a browser in this work.** Only typecheck, unit tests and a production build ran.
- All 82 catalog parts are `unverified`: no specification was checked against a manufacturer page.
- Notes, favorites and categories on saved builds are not part of JSON export or share links.
- The Content-Security-Policy in `vercel.json` is report-only until it has been tried in a real browser (see [manual-verification.md](manual-verification.md)).

## Product limits

- The catalog is small (82 parts) and covers four sockets. Prices are illustrative, not live.
- Custom parts are stored in the browser only, are always unverified, and are not offered by the planner. There are no 3D information hotspots or cable-routing view.
- Compatibility does not model lane sharing between M.2 and SATA, BIOS versions, cable lengths, front-panel connectors, RAM profiles (XMP/EXPO speeds above a processor's official speed are not flagged) or cooler mounting-kit variants.
- Upgrade ideas compare specifications only; they are not performance predictions.
- Undo history is kept in memory for the open tab only.
- PDF export is English only.
- `index.html` references `/og-image.png`, which is not in `public/` (social preview only).
- `pnpm format:check` fails on about 100 files that predate this review. They were not reformatted to keep the diff reviewable; new files are formatted.
- The review ran on a Linux copy of the project. Playwright could not download a browser there, so no end-to-end, visual, responsive, performance or accessibility-in-browser check was made.
