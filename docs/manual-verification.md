# Manual verification checklist

Run `pnpm build && pnpm preview` and test in Chrome, plus Safari or Firefox, and on a real phone if possible.

## Builder basics

- [ ] Start from a preset (My builds, Use as starting point): the 3D scene shows the full build with no part floating, intersecting the case or sunk into the PSU shroud.
- [ ] Replace the case with each of the five cases: board, GPU, cooler, fans, drives and PSU stay seated.
- [ ] Replace the motherboard with ATX, mATX and ITX boards in a compatible case; memory and M.2 drives move to the new board.
- [ ] Install an AIO cooler: radiator appears in the chosen zone, tubes reach the pump, fans in its slots are removed.
- [ ] Remove each part: it disappears with its removal animation and the lists, price and power update.

## New features

- [ ] Undo and redo buttons in the Parts panel and `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`; typing in the build name does not trigger them.
- [ ] Summary tab: the checklist highlights the first unfinished step; Choose opens the right picker; the list reaches "Every required step is done" for a good preset.
- [ ] Make a build incompatible (wrong socket CPU): the affected steps show "needs attention".
- [ ] Upgrade ideas appear for a complete build; Swap installs the part; a swap past the budget is marked over budget.
- [ ] My builds: entering a budget ranks and dims presets; clearing it restores the normal order.

## Pricing and planning

- [ ] Summary shows "No collected prices yet" with the shipped empty price file, and totals use reference estimates.
- [ ] Put a hand-made entry in a copy of `prices.json` (with a recent `checkedAt`): the part shows the collected price, source link and date. Set `checkedAt` older than 14 days: an Outdated tag appears in the part detail, parts list and picker. Set availability to out of stock: the label appears and the planner skips the part.
- [ ] Type your own price for that part: it wins, and survives reload and export.
- [ ] Plan a build with a budget and each use case; apply one and use Undo. Keep a part and plan again. Try a budget far too low.
- [ ] Upgrade path with an extra budget; apply all steps; Undo.
- [ ] Summary: "Not checked" and "Connections to make" open and read sensibly in English and Khmer. Part tab "Clearances" matches the catalog numbers.
- [ ] Open the site with the browser console open and check for `Content-Security-Policy-Report-Only` violations on every page, including 3D and PDF export. If there are none, change the header in `vercel.json` to `Content-Security-Policy`.

## 3D view

- [ ] Modes: assembled, panel off, exploded, airflow, showcase. Glass, ghost, off.
- [ ] Camera presets, orbit, zoom, focus on selection, reset, fullscreen, screenshot.
- [ ] RGB effects and per-fan colours; lighting and background presets.
- [ ] Settings quality low, medium and high; the scene stays smooth and legible.
- [ ] Browser with WebGL disabled: a clear message instead of a blank page.
- [ ] Switch tabs or sleep the device. Force loss and restoration where the browser exposes the test extension. Let restoration time out and verify Retry 3D view, then cross-check on a real GPU with Safari and Firefox.

## Workspace, assembly and collection

- [ ] Assembly guide: Assemble tab, all 12 steps with a full build and with a build missing a processor or motherboard. Parts slide in at the right step; the board and its parts start beside the case and move in at step 7; the camera focuses each step's part; the last step closes the panel; ending the guide restores the earlier view.
- [ ] Open the View menu in both languages. Exercise auto-rotate, fan spin, clearance view for a GPU and air cooler, isolation, hide, and show hidden. Check selected-part names and clearance readings remain reachable on a phone.
- [ ] Explorer: filters, favorites, recently viewed, compare up to three, add a custom part, edit and delete it, reload (custom parts remain).
- [ ] Planner: each of the 16 profiles, requirements form, locked parts, preference effects, comparison and upgrade path. Preview with unsaved changes, inspect a compatibility finding, cancel, preview again, apply, and undo. Check that the saved copy updates only on save.
- [ ] Saved builds: list and grid, reload a new thumbnail, resave after changing hardware, check an older build with no thumbnail. Verify favorite, category, notes (type, click away, reload), search, sort, favorites filter, last-opened line.
- [ ] Printable shopping list and checklist: from Summary > Export, then the browser print preview (no header, footer or cut-off content; Khmer text prints).
- [ ] Glossary page and the "Terms for this part" section in English and Khmer; Replacement options swap a part and can be undone.

## Layout and accessibility

- [ ] Desktop three-column view, tablet portrait and landscape with the side panel open and collapsed, and phone with the bottom sheet compact and expanded. Check safe areas and touch orbit/pinch on a physical phone.
- [ ] Keyboard only: skip link, tab order, picker, dialogs close with Escape, visible focus.
- [ ] Screen reader: checklist steps announce their state; compatibility status is not colour only.
- [ ] Reduced motion enabled in the OS: animations are shortened or off.
- [ ] Light and dark themes; English and Khmer (text fits, Khmer font loads).

## Data

- [ ] Reload: the active build and settings return.
- [ ] Export JSON, import it back; import a broken file and an oversize file: clear errors.
- [ ] Copy a share link, open it in a private window.
- [ ] In dev tools, corrupt `speccraft:v1:active-build`, reload: the app starts clean and shows the recovery notice.

## Customization and Showcase

- [ ] Confirm that legacy builds retain their palettes and that lighting controls appear only for modeled emitters. Toggle synchronization, edit a zone independently and confirm the zone returns when synchronization is disabled.
- [ ] Save, rename, duplicate and delete presets. Copy appearance to a build with different hardware. Check JSON, share links and reload with an expanded palette and several zone overrides.
- [ ] Try a valid and invalid fan mount, radiator changes, intake and exhaust, both blade styles, fan stop and restart, and all assembly transitions with a customized build.
- [ ] Inspect dark and light studio settings across supported browsers. Check keyboard access, stronger system zoom, English and Khmer labels, reduced motion, and animation after backgrounding the tab.
- [ ] Start Showcase after an orbit gesture, return with the explicit button and Escape, and verify camera framing and panel state. Exercise each preset, orbit direction, all PNG compositions, transparency, and high resolution on physical mobile GPUs.

### AIO display, vertical GPU, measurements, comparison (written without a running 3D view)

These items were implemented and type-checked in a session that could not open the app in a browser, so none has been seen yet. Check each at 1440, 768 and 375 px, in light and dark themes, in English and Khmer.

- [ ] AIO display: with an AIO installed, Display appears in Customize. Clock, text and image modes render on the pump face (not mirrored, centered, inside the ring). Upload a valid image, a 5 MB image, a GIF and a renamed text file: only the valid one is accepted and errors read clearly. Reload: the image persists; export JSON and share link: it does not travel. Reset removes the stored image. Switching cooler to air hides the section.
- [ ] Vertical GPU: choose Vertical with a 2-slot and a 3-slot card in each bundled case. The card should stand parallel to the glass, clear the RAM, with the riser meeting the PCIe slot and the card's gold edge. Check Panel off, Exploded, Assembly, Showcase, saved-build thumbnails and the clearance row. Confirm the option disables itself when a case is too shallow.
- [ ] Anti-sag stand: horizontal card with the stand on; it should stand on the PSU shroud under the card, not float or pierce the card, for short and long cards.
- [ ] Measurements: toggle with M or the View menu. Lines sit next to the card, cooler, radiator and fan, labels are readable on a phone and the legend does not crowd the viewport.
- [ ] Keyboard shortcuts R, F, P, H, M, Escape, with menus, dialogs and text fields open (they should not trigger).
- [ ] Recent colors and favorite presets persist across reloads; swatch chips and the preset menu stay in sync.
- [ ] Compare > Builds > Appearance with saved builds that have thumbnails; Apply appearance, then Undo.
- [ ] Run `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`. At the start of this session `tsc` already reported 8 errors in `LookTab.tsx`, `WarningLinks.tsx`, `ExplorerPage.tsx` and `Airflow.tsx`; the session added none.


### Browser verification log (session 2, localhost:5174, built-in browser)

Checked by running the app: SpecCraft loads (title "SpecCraft — Build. Customize. Visualize."); the Balanced 1440p preset renders in 3D; vertical GPU mounting turns the card to face the glass with its fans visible; the browser console showed no errors (only the existing THREE.Clock deprecation warning); the cable glow toggle, glow color and note appear on Customize > Cables; no horizontal overflow at 375 px and 768 px in English or Khmer on the Customize tab; Khmer strings for the new controls appear.

Not checked by running the app, because the page reported `document.hidden = true` (the Claude window was covered, so the page stopped drawing and screenshots went stale): riser and anti-sag stand placement across cases, AIO display face and image orientation, measurement label readability, appearance comparison, Showcase, light theme, the glow color on cable sleeves, and Replace all on a populated zone. Those boxes above remain unchecked.


### Browser verification log (session 3, refinement, localhost:5174, built-in browser)

The browser pane was hidden for this whole session, so the page's animation frames ran at about 1.5 per second. Screenshots, layout, console output, DOM measurements and WebGL counters are valid; **frame rate and animation smoothness are not.**

Checked by running the app:

- SpecCraft loads at `/builder`. The 3D view was ready 3.5 s after a reload in dev mode (unbundled modules; a production build was not timed in the browser).
- No horizontal overflow at 375, 390 and 1024 px on Builder (including all five Customize sub-tabs), Explorer, My builds, Compare, Guides and Settings.
- Interactive controls on touch emulation (375 and 390 px) are 36 px or larger on Builder, Customize and Explorer. The Settings switch (36x20) is the known exception.
- Explorer maker and sort menus no longer clip their labels at 390 px.
- Khmer on Builder > Customize at about 1024 px: no clipped labels, no untranslated keys, correct active tab. Light theme: scene and contact shadow render correctly.
- Idle scene: 0 frames drawn in 4 s. Draw calls per frame in Airflow mode: about 720 before this session's changes, 245 after (same build, same machine). Assembled, camera-only frame: 236. While shadows refresh after a geometry change: 474 to 533 for a few frames, then back to 236.
- WebGL: forced context loss shows "Restoring the 3D view"; restore returned to a working view in about 2 s; loss without restore showed "The 3D view stopped" with a Retry button after the 4.5 s timer, and Retry produced a fresh working view.
- Thumbnail capture of the active build produced a 320x200 image with content (39% non-background pixels) and left the main context intact. The Save build button itself was not clicked.
- Unit tests (324 tests, 42 files), `tsc -b`, `eslint` (0 errors, 8 pre-existing warnings) and `vite build` pass. Tests and the build ran on a Linux copy of the repo, because `node_modules` here was installed on macOS and Vitest could not load its native binding.

Still to check by hand (boxes stay open):

- [ ] Frames per second and frame-time stability on real devices with the page visible: orbit, Airflow, animated RGB, Exploded, Showcase auto-rotate, in the High, Medium and Low profiles.
- [ ] Contact-shadow correctness after each of: Exploded and back, Panel off, install and remove a part, assembly steps, vertical GPU, case swap, Showcase capture. Compare against the previous build if in doubt.
- [ ] Physical phone and tablet: touch target comfort, pinch and drag in the viewport, Customize panel use with a thumb.
- [ ] Airflow mode with the shadows: arrows are not part of the baked shadow's refresh, so confirm there is no visible smear under the case.
- [ ] Settings switches on a touch device.
- [ ] The riser, anti-sag stand, AIO display face, measurement labels, appearance comparison and Showcase presets from the earlier session notes, which were still not judged visually.


## Final stabilization session (session 5)

Checked in the running app (details and numbers in [testing-report.md](testing-report.md)):

- Context loss recovers by itself and through "Retry 3D view"; the page never stays on "Restoring the 3D view".
- No horizontal overflow and no missing pages at 1024, 768, 390 and 375 px (and 1440 px earlier) on every route and both print routes.
- Khmer renders on every route with no raw keys.
- Settings switches (about 42x34 px) and Explorer favourite buttons (26x26 px) respond to clicks just outside their visible edge.
- The Builder journey, export menu, share-link round trip and the seven earlier bug fixes work on isolated storage.

Still open (boxes stay open):

- [ ] `pnpm test:e2e` on a machine with Chromium.
- [ ] `vite preview` on port 2000: every route, deep-link reload, console and CSP report-only messages.
- [ ] Orbit, Showcase and mode-transition frame times with the pane visible.
- [ ] Invalid AIO image uploads (GIF, renamed text file, over 4 MB) with real files.
- [ ] Visual pass of exploded, airflow and Showcase modes and the light theme.
- [ ] Print dialog and downloaded PNG/PDF opened in a native viewer.
- [ ] Safari, Firefox and a physical phone.

## Final E2E regression session (session 6)

Checked in the running production preview on port 2000 (details in [testing-report.md](testing-report.md)):

- Builder "View mode" select, "View" camera menu (8 presets, mouse and keyboard) and the Showcase round trip.
- Compare in Builds mode from query parameters: two named tables, both builds present.
- Deep links and no console errors on every route including both print routes; invalid print kind redirects.
- One `h1` on every page, including Builder and Explorer.
- Khmer and English, light and dark themes.

Still open (boxes stay open):

- [ ] `pnpm test:e2e` after upgrading to Node 24.15+ (or 22.22.2+) and running `pnpm build`; record the real counts. Expected total: 39 tests, with the desktop run skipping the mobile-only navigation test on purpose.
- [ ] With the browser pane visible: 3D rendering in all modes (Exploded, Airflow, Showcase), orbit and Showcase frame times.
- [ ] Downloaded PNG and PDF opened in a native viewer; native print dialog for `/print/shopping` and `/print/checklist`.
- [ ] Invalid AIO image uploads (GIF, renamed text file, over 4 MB) with real files.
- [ ] Keyboard-only pass of the whole Builder and a full colour-contrast measurement.

