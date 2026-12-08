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
| Pricing, KHR formatting, budget | `pricing/pricing.test.ts`                                                    |
| Power estimate and headroom     | `power/power.test.ts`                                                        |
| Install, replace, remove, fans  | `build/model.test.ts`, `stores/stores.test.ts`                               |
| Undo and redo                   | `build/history.test.ts`, `stores/stores.test.ts`, `builder/builder.test.tsx` |
| Checklist                       | `build/checklist.test.ts`, `builder/builder.test.tsx`                        |
| Placement geometry per case     | `build/geometry.test.ts`                                                     |
| Budget presets and upgrades     | `recommend/recommend.test.ts`                                                |
| Presets are valid               | `presets/presets.test.ts`                                                    |
| Catalog validation              | `catalog/catalog.test.ts`                                                    |
| Import, export, share links     | `export/export.test.ts`                                                      |
| Versioned storage, corruption   | `lib/storage.test.ts`, `stores/stores.test.ts`                               |
| Theme and language switching    | `app/app.test.tsx`, `i18n/i18n.test.ts` (key parity en/km, placeholders)     |

End-to-end specs in `tests/e2e/` cover routes, the builder flow, the library (import/export round trip), explorer, settings and a phone viewport.

## What the tests do not cover

The 3D scene is not asserted pixel by pixel. Scene geometry is covered by the maths tests above; how it looks needs the [manual checklist](manual-verification.md). Touch gestures on a real phone, WebGL context loss and GPU performance are manual.
