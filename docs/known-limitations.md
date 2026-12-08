# Known limitations

## Verification gaps in the latest review

- **End-to-end tests were not run.** The review environment could not download a Chromium build. Run `pnpm exec playwright install chromium && pnpm test:e2e` locally. The specs themselves were only type-checked.
- **No visual inspection.** Desktop, tablet and phone layouts, the 3D scene and the new Checklist, Upgrade ideas and budget controls were not looked at in a browser. Use the manual checklist.
- **No measured frame rate, memory use or Lighthouse score.** None is reported because none was measured.
- Checks ran on a Linux copy of the project with its own `node_modules`; the project folder's `node_modules` holds macOS binaries and was not touched.
- Specification values in the catalog were not re-verified against manufacturer pages in this review.

## Product limits

- The catalog is small (82 parts) and covers four sockets. Prices are illustrative, not live.
- No custom hardware entries, no component information hotspots in 3D, no animated cable-routing view and no before/after build diff (the Compare page can compare the current build with saved builds and presets).
- Compatibility does not model lane sharing between M.2 and SATA, BIOS versions, cable lengths, front-panel connectors, RAM profiles or cooler mounting-kit variants.
- Upgrade ideas compare specifications only; they are not performance predictions.
- Undo history is kept in memory for the open tab only.
- PDF export is English only.
- `index.html` references `/og-image.png`, which is not in `public/` (social preview only).
- `pnpm format:check` fails on about 100 files that predate this review. They were not reformatted to keep the diff reviewable; new files are formatted.
