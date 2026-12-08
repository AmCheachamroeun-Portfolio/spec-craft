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
    builder/   builder page: parts panel, picker, summary, part detail, look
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

## Price data

`scripts/prices/` is a separate Node program, run by `.github/workflows/update-prices.yml`, that writes `src/features/pricing/data/prices.json`. The app imports that file at build time, so there is still no server. The zod schema in `pricing/priceSchema.ts` is shared by the script (before writing) and the app (before using), and the app drops any entry that does not validate. `cheerio` is a dev dependency used by the script only. See [scraping-workflow.md](scraping-workflow.md).

