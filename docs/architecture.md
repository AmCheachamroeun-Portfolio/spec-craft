# Architecture

Vite + React 19 + TypeScript (strict). Three.js through React Three Fiber and drei. Zustand for state, Zod for validation, i18next for English and Khmer, Tailwind CSS 4, Radix primitives. No backend.

## Layout

```
src/
  app/         shell: routes, header, footer, theme/language sync, error states
  features/
    build/     pure build model: types, mutations, mounting maths, history, checklist
    catalog/   hardware JSON + Zod schemas + validated lookup
    compat/    deterministic compatibility engine and replacement search
    power/     power estimate
    pricing/   price resolution (your price, collected, reference), freshness, currency formatting, bundled prices.json
    recommend/ budget presets, upgrade ideas, build planner, upgrade path (pure)
    presets/   complete reference builds
    export/    JSON / CSV / PDF / image export, import validation, share links
    viewport/  3D scene (R3F): models, materials, lighting, camera, airflow
    builder/   builder page: parts panel, picker, summary, part detail, look. Non-component helpers live in
               their own modules (previewState.ts, warningSlots.ts, studioActions.ts) so component files export
               only components and React Fast Refresh keeps working
    builds/ compare/ explorer/ guides/ settings/   other routes
  scripts/prices/  Node-only price update pipeline (not part of the app bundle)
  stores/      build (with undo/redo), library, settings, view
  lib/         versioned localStorage, small utilities
  i18n/        locale files (en, km) with a key-parity test
```

Business logic (compatibility, pricing, power, history, checklist, recommendations, mounting maths) is plain TypeScript with no React or Three.js imports, so it is unit-tested directly. React components only read state and call store actions.

## Data flow

`catalog JSON` → Zod validation at start-up (`validateCatalog`, throws with all errors if invalid) → `getItem` / `listItems`.
`useBuild` holds one `Build` (ids only). `resolveParts(build)` turns ids into catalog items once, and the engines (`evaluateBuild`, `estimatePower`, `summarizePrices`) consume that. The 3D scene (`PcAssembly`) reads the same build and derives every placement from `build/mounting.ts`, so the panel lists, the report and the scene cannot drift apart.

## State and persistence

- `useBuild`: active build plus an in-memory undo/redo `history`. Autosaved (debounced) to `speccraft:v1:active-build`, flushed on `pagehide`.
- `useLibrary`: saved builds (max 50) in `speccraft:v1:builds`.
- `useSettings`: theme, language, quality, currency, KHR rate, power headroom, camera behaviour.

All stored data is wrapped in `{ v, data }` and read through `readVersioned`: corrupt, invalid or newer-than-supported data is copied to `speccraft:corrupt:<key>` and the app starts from a clean default instead of crashing. `readVersioned` accepts a migration map (`{ [fromVersion]: fn }`) so a future schema change ships as a migration instead of a reset.

## Rendering

The Builder creates one renderer through React Three Fiber. The canvas renders on demand, with updates requested by orbit controls, scene changes and active animations. Quality tiers cap DPR, shadows, environment resolution and geometry detail. Automatic quality picks a stable tier from device hints. Geometry is cached by dimensions and materials are shared. The studio uses direct lighting, an environment map and contact shadows without a postprocessing pass.

The loading state clears after the first rendered frame. Context loss pauses demand rendering and starts a 4.5-second deadline. On native restoration, SpecCraft rebuilds the studio environment and contact shadows and waits for the next frame. Retry starts a fresh Canvas and keeps the active build and view state in their stores. A separate 12-second startup deadline gives users a retry action if initialization stalls.

Planner previews live in Builder UI state. Only scene rendering and read-only inspection use the preview configuration. The active build remains the source for saving, history and local persistence. Applying makes one undoable edit.

A save generates a snapshot in a temporary assembled scene using the existing renderer and a separate camera. The snapshot is encoded at 320 × 200 as WebP or JPEG and capped at 14,000 characters per image. This caps newly generated thumbnail strings across 50 builds at 700,000 characters in existing versioned LocalStorage. Legacy images remain readable. A stale capture cannot replace a thumbnail belonging to a newer hardware configuration.

Routes are lazy-loaded; the 3D viewport, PDF export and the engine are separate chunks.

PDF export places the 3D screenshot with its real aspect ratio, capped at 300 pt high and centred, and writes a compressed file (about 220 KB for a typical capture instead of about 7 MB).

## Rendering performance

The Builder canvas renders on demand (`frameloop="demand"`): an idle scene draws no frames, and each animation (orbit damping, fan spin, animated RGB, explode, install) calls `invalidate()` only while it is moving. Animation also pauses when the tab is hidden or reduced motion is requested (`motionPaused()` in `viewport/motion.tsx`).

Studio shadows are baked, not redrawn. `viewport/BakedShadows.tsx` replaces a bare drei `ContactShadows` (which re-renders the whole scene with a depth material and two blur passes on every frame) and turns off the directional light's automatic shadow-map refresh. It watches the assembled hardware with `viewport/sceneSignature.ts`, a checksum of visibility and world transforms, refreshes both shadows while that checksum changes (explode, install, part swap, mode change) and freezes them two calm frames later. Fan rotors are tagged `userData.bakeIgnore` so spinning fans do not keep the shadows live. Airflow arrows and measurement lines are outside the hashed group. The checksum is read from the previous frame's matrices, hence the two calm frames. A WebGL context restore remounts the component (`key` on `restoreCount`) and marks the shadow map dirty again.

A fan or GPU rotor draws all its blades as one merged geometry (`bladeRingGeo` in `viewport/core.ts`, cached per size, blade count, pitch and offset) instead of one mesh per blade.

Every 3D surface resolves its quality tier with `useResolvedQuality()` (the Settings choice, or one tier picked from device hints for "Auto"). Saved-build thumbnails are captured from the existing renderer with the low profile and add no second WebGL context. The Explorer part preview is its own small canvas, mounted only on that page.

## Appearance data and rendering

The optional `appearance.studio` record extends the existing appearance schema. Older records retain their RGB fields and resolve legacy defaults. Global lighting, product-bound zone profiles, finishes, panels, cables, cooling preferences and Showcase preferences stay inside the individual build. Active builds and saved builds use the same schema as JSON and share links. Normal links retain their existing shape. Large lighting configurations can use compact zone tuples within the existing link size limit.

The customization editor writes through the active build store and its existing history. Slider edits coalesce through the appearance history key. Named lighting presets use a separately validated local key. They are available to the editor and Showcase on the same device.

Catalog `led` metadata can record none, fixed-color, RGB, or addressable RGB, along with model zones and a source. The earlier RGB boolean supports existing representative visual models. It does not verify manufacturer-supported control or LED topology. The scene uses only the emitters in the rendered model. Per-zone overrides match an installed part ID and a stable slot and zone key.

The 3D workspace, thumbnails and Showcase use the existing renderer. Lighting and rotors update in the frame loop without React state changes. The studio reuses cabinet geometry, keeps emitter materials scoped to the scene, and disposes paint, mesh perforation clones and temporary finish materials. Rotor and lighting animations pause when reduced motion is active or the page is hidden. Capture uses a temporary bounded drawing-buffer size and the current camera projection, then restores the interactive dimensions.


## Display, mounting and measurement architecture

`appearance.studio.display` and `appearance.studio.gpu` are optional records, so builds saved before them still validate. The display image id (`lcd-...`) is validated by regex and resolved through `lib/imageStore.ts`, a small IndexedDB wrapper with its own database (`speccraft-images`). `viewport/lcd.tsx` owns one canvas texture per visible pump, redraws it when settings change or the minute changes (15 second timer, only for the clock mode and never for thumbnails), and disposes the texture, material and loaded bitmap on unmount. Thumbnails capture the pump with the same settings but never start timers or read IndexedDB.

Vertical mounting math (`gpuThicknessMm`, `verticalGpuFit`, `effectiveGpuMount`) lives in `build/mounting.ts` beside the other placement data. `PcAssembly` rotates the unchanged card model by -90 degrees about the board X axis, floats it 62 mm above the board and adds a flat riser; `compat/clearances.ts` reports the depth row. The anti-sag stand is derived from the card underside and stops on the front edge of the PSU shroud.

`viewport/dimensions.ts` computes measurement end points and values as plain data. `Measurements.tsx` draws them with drei `Line` and canvas-texture sprites that contain only a number and a unit, so no localized text is needed inside the Canvas. The legend is regular DOM in `SceneStatus`.

Cable illumination is two optional fields on `studio.cables` (`glow`, `glowColor`); `CableSleeves` turns them into an emissive material tint. `replaceZoneFans` in `build/model.ts` clears a zone and refills it, and the picker's `replaceZone` mode uses it to list fans of every size the case supports for that zone. `library.duplicate` calls `copyImage` so a duplicate never shares an IndexedDB image id, and the copied-appearance clipboard lives in `stores/recentColors.ts` with the display image stripped.

Recent colors and favorite lighting presets are kept in `stores/recentColors.ts` under their own versioned keys. Appearance comparison reads `build/appearanceFacts.ts`, a pure summary function, and reuses saved thumbnails.

## Price data

`scripts/prices/` is a separate Node program, run by `.github/workflows/update-prices.yml`, that writes `src/features/pricing/data/prices.json`. The app imports that file at build time, so there is still no server. The zod schema in `pricing/priceSchema.ts` is shared by the script (before writing) and the app (before using), and the app drops any entry that does not validate. `cheerio` is a dev dependency used by the script only. See [scraping-workflow.md](scraping-workflow.md).

