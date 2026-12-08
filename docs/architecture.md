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
    pricing/   price summary and currency formatting
    recommend/ budget presets and upgrade suggestions (pure)
    presets/   complete reference builds
    export/    JSON / CSV / PDF / image export, import validation, share links
    viewport/  3D scene (R3F): models, materials, lighting, camera, airflow
    builder/   builder page: parts panel, picker, summary, part detail, look
    builds/ compare/ explorer/ guides/ settings/   other routes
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

The canvas uses `frameloop="demand"`, so an idle scene costs no GPU time. Quality profiles (low/medium/high) set DPR cap, shadows, bloom, environment resolution and geometry segments; in `auto` mode drei's `PerformanceMonitor` steps quality down when frames are slow. Geometries are cached by dimensions and materials are shared. WebGL availability is detected before mounting the canvas, and context loss shows an overlay and invalidates the scene on restore.

Routes are lazy-loaded; the 3D viewport, PDF export and the engine are separate chunks.
