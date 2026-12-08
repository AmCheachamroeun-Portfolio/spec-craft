# Known limitations

## Verification scope

- Focused local Chromium checks covered the Builder at 1440px, 768px and 375px, with 1024px tablet landscape as an additional check. They exercised Planner preview, thumbnail persistence, assembly navigation, and WebGL restoration and retry. The two print routes generated A4 PDFs in Chrome, including Khmer output. A forced loss restored normally in the baseline browser. The intermittent stuck state reported during the original inspection remains unconfirmed.
- The original selection label used a nested Drei DOM root with synchronous cleanup. The new scene uses a regular Builder label and renderer-owned context listeners. The reported React warning was not reproduced in the focused baseline check.
- The refinement session (session 3) inspected the running app in the built-in browser at about 1024 px, 390 px and 375 px, in dark, light and Khmer. It measured draw calls through the live renderer and exercised context loss, restore and retry. The browser pane was hidden for that session, so the page's animation frames ran at about 1.5 per second: **no frames-per-second figure was measured**, and animation smoothness, camera transitions and Showcase presets were not judged in motion. See [refinement-session.md](refinement-session.md).
- Full end-to-end and cross-browser testing, physical touch devices, native print dialog checks, and GPU performance measurements remain open. See [manual-verification.md](manual-verification.md).

## Pricing and planning

- **No price source is enabled.** The pipeline is complete and tested, but no permitted automated source was verified, so `prices.json` is empty and the app shows reference estimates. See [pricing-sources.md](pricing-sources.md).
- The update workflow has not run on GitHub, and `actionlint` was not run. It was checked by parsing and by tests of its text.
- The currency table for foreign-currency sources is static and dated, not fetched.
- The planner chooses one memory kit and one drive and ignores fans and accessories. Scores compare specifications with rules-of-thumb targets, never performance.
- The compatibility engine checks power supply length only when both the supply length and the case limit are in the catalog. It does not check cable counts, lane sharing or board memory-support lists, or whether a radiator and graphics card collide. It lists these as "Not checked" instead.
- The 3D scene has no information hotspots. Cable sleeves are representative. Clearances appear as a bar view of published numbers, not a 3D fit simulation. The assembly guide is educational; it does not model tool access or manufacturer-specific steps.
- Price history and multi-source comparison are not implemented. The price file stores one entry per part, and `prices.json` is still empty, so only reference estimates appear.
- All 82 catalog parts are `unverified`. Exact model numbers, product-page URLs and manufacturer specification verification remain to be recorded. The bundled hardware previews are representative procedural geometry.
- Notes, favorites and categories on saved builds are not part of JSON export or share links.
- The Content-Security-Policy in `vercel.json` is report-only until it has been tried in a real browser (see [manual-verification.md](manual-verification.md)).

## Product limits

- The catalog is small (82 parts) and covers four sockets. Prices are illustrative, not live.
- Custom parts are stored in the browser only, are always unverified, and are not offered by the planner. There are no 3D information hotspots.
- Compatibility does not model lane sharing between M.2 and SATA, BIOS versions, cable lengths, front-panel connectors, RAM profiles (XMP/EXPO speeds above a processor's official speed are not flagged) or cooler mounting-kit variants.
- Upgrade ideas compare specifications only; they are not performance predictions.
- Undo history is kept in memory for the open tab only.
- PDF export is English only.
- `index.html` references `/og-image.png`, which is not in `public/` (social preview only).
- `pnpm format:check` fails on about 100 files that predate this review. They were not reformatted to keep the diff reviewable; new files are formatted.

## Rendering

- Baked studio shadows ignore the spin of fan blades, so a blade's own shadow on the floor does not rotate. The effect is negligible but is a visible difference from live shadows in a very close view. Airflow arrows are drawn into the baked contact shadow once, at the moment of the last refresh.
- Adaptive resolution (lowering the pixel ratio when frames run slow) was not added: with on-demand rendering and a throttled or hidden tab, frame timings are not a reliable signal. Quality is chosen from device hints and Settings.
- There is no frame-rate cap for animated scenes on the Low profile.
- The Settings switches keep their 36x20 px look; their click area is extended to about 42x34 px with an invisible extension. The Explorer favourite buttons are 22 px with a 26 px click area. Checkboxes are 14-16 px but sit inside labels. These sizes meet the 24 px WCAG 2.2 minimum but not the 44 px touch guideline; no physical touch device was tested.
- The `THREE.Clock` deprecation message in the dev console comes from React Three Fiber and is not produced by SpecCraft code.

## Customization and Showcase

- Lighting zones and exterior finishes depict the procedural hardware. Exact retail finishes, verified manufacturer LED topology and model-specific lighting protocols have limited or missing catalog data.
- The bundled cases currently describe front, top and rear mounts. Side and bottom positions require case-specific catalog data. Vertical GPU mounting is conceptual: the catalog lacks verified vertical bracket and riser data, so it uses a generic riser and an approximate depth check derived from the case's cooler-height limit. The anti-sag stand is a generic pillar.
- Cable sleeves show representative visible paths and use a limited number of fan and drive leads. Check the actual component manuals for port locations, connector fit and cable routing. Airflow and rotor speed are educational visualization settings. They provide no measured fan telemetry or cooling predictions.
- Showcase restores the live Builder orbit within the active session. The exported image uses a solid studio color or transparency. The interactive stage's CSS gradient is separate from the captured scene. Very large builds and tightly framed portrait captures still benefit from manual composition.
- The AIO display is illustrative; no catalog cooler records whether it has a screen. Display images exist only in the browser that uploaded them and are not part of JSON exports, share links or duplicated-build sharing. Duplicating a saved build copies the stored image under a new id.
- Measurements show catalog dimensions and one model-derived estimate (card thickness, marked ≈). There is no ruler for case clearance in 3D beyond the card length and cooler height limits, and no measurement for components the model cannot place (a radiator with no mount).
- GPU support accessory catalog entries and a Technical Blueprint studio background were not implemented. Illuminated sleeves exist but are a fixed-color conceptual look. Removing a saved build deletes its stored display image only when no other saved build, the open build or an undo step still refers to it. Replacing, removing or resetting an image in the Builder never deletes it right away, because undo and saved copies may still show it; those images stay in this browser (a few kilobytes each) until a saved build that owned them is removed or the browser's site data is cleared. The vertical riser, anti-sag stand and measurement lines were written without being inspected in a running 3D view (see the session notes in manual-verification.md).
- Appearance comparison uses saved thumbnails, which show a build as it looked when it was saved. Presets and the unsaved current build have no thumbnail.

## Testing session (session 4)

- Browser, 3D and Playwright E2E verification did not run in that session. Chromium could not be downloaded in the sandbox, and the built-in browser cannot open servers started from the sandbox. Everything in [testing-report.md](testing-report.md) marked "unverified" still needs the manual checklist.
- Applying a planned build clears case fans (the planner does not choose fans). Undo restores them.
- `sanitizeText` is applied to imported and shared names and to saved-build renames, not to the open build's name field or to AIO display text; both are rendered as plain text by React and drawn on a canvas.

## Final stabilization session (session 5)

- Playwright E2E and the `vite preview` production smoke test did not run (Chromium download blocked; no shell on the Mac). Steps are in [testing-report.md](testing-report.md).
- Frame timing in motion and draw-call counts were not collected: the browser pane was hidden for part of the session, which throttles animation frames. Only one idle sample exists (mean 8.4 ms on an Apple M2 Pro).
- Images chosen for the AIO display are limited to 4 MB, but a small file can still decode to very large dimensions; the browser decodes it before it is shrunk to 256 px, which could use a lot of memory for extreme images.
- `pnpm format:check` still fails on files that predate this work (114 TypeScript files at the end of this session). Files touched in this session were not reformatted, so the diff only holds real changes; new files are formatted.
- The seven fixes of session 4 are covered by unit tests and were reverified in the browser; see the "Final stabilization session" section of the testing report.

## Final E2E regression session (session 6)

- Playwright E2E could not be run in the sandbox (no Chromium). The two failing specs were fixed and checked against the real page in a browser, but Playwright itself has not executed them; the owner's run decides the final E2E count.
- The built-in browser pane was hidden, so 3D rendering, Exploded, Airflow and Showcase visuals and frame times are still unverified.
- The Builder and Explorer `h1` gap listed in session 5 is fixed (hidden heading, session 6).
- Required Node.js is `^22.22.2 || ^24.15.0 || >=26.0.0` (set by jsdom 31). Node 24.14.0 and older 22.x releases work only with engine warnings.
- The `desktop-chrome` E2E project skips the mobile-only navigation test by design; the `mobile-chrome` project runs it.
- `pnpm format:check` still fails on files that predate this work; the files touched here were not reformatted.

