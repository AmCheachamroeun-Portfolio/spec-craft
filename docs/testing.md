# Testing

## Commands

```bash
pnpm install
pnpm typecheck      # app + Vite/Playwright configs
pnpm lint
pnpm test           # Vitest, jsdom
pnpm build          # tsc -b && vite build
pnpm audit
pnpm exec playwright install chromium   # once
pnpm test:e2e       # builds, serves the preview, runs Playwright
```

E2E runs against the production preview on port 4173 with software WebGL (SwiftShader). Set `E2E_BASE_URL` to test a running server or `E2E_CHROME` to use an existing Chrome.

## What the unit and integration tests cover

| Area                            | File(s)                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------- |
| Compatibility rules             | `compat/engine.test.ts`                                                      |
| Pricing, KHR formatting, budget | `pricing/pricing.test.ts` (override, collected, reference, outdated, unavailable, malformed file) |
| Power estimate and headroom     | `power/power.test.ts`                                                        |
| Install, replace, remove, fans  | `build/model.test.ts`, `stores/stores.test.ts`                               |
| Undo and redo                   | `build/history.test.ts`, `stores/stores.test.ts`, `builder/builder.test.tsx` |
| Checklist                       | `build/checklist.test.ts`, `builder/builder.test.tsx`                        |
| Placement geometry per case     | `build/geometry.test.ts`                                                     |
| Budget presets and upgrades     | `recommend/recommend.test.ts`                                                |
| Build planner                   | `recommend/planner.test.ts` (budget, locked parts, stale and unavailable prices, determinism) |
| Upgrade path                    | `recommend/upgradePath.test.ts`                                              |
| Planner and upgrade panels      | `builder/Planner.test.tsx`                                                   |
| Clearances, connections guide   | `compat/clearances.test.ts`, `build/cables.test.ts`                          |
| Price scripts (extraction, matching, validation, merge, store, http, robots, CLI, workflow) | `scripts/prices/*.test.ts` using synthetic fixtures only |
| Security headers                | `scripts/security.test.ts`                                                   |
| Presets are valid               | `presets/presets.test.ts`                                                    |
| Catalog validation              | `catalog/catalog.test.ts`                                                    |
| Import, export, share links     | `export/export.test.ts`                                                      |
| Versioned storage, corruption   | `lib/storage.test.ts`, `stores/stores.test.ts`                               |
| Theme and language switching    | `app/app.test.tsx`, `i18n/i18n.test.ts` (key parity en/km, placeholders)     |

The price scripts tests run in a plain Node environment and never touch the network: the HTTP client takes an injected fetch and clock, and the fixtures are invented files.

End-to-end specs in `tests/e2e/` cover routes, the builder flow, the library (import/export round trip), explorer, settings and a phone viewport.

## What the tests do not cover

The 3D scene is not asserted pixel by pixel. Scene geometry is covered by the maths tests above; how it looks needs the [manual checklist](manual-verification.md). Touch gestures on a real phone, WebGL context loss and GPU performance are manual.
