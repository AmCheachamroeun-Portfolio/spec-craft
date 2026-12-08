# SpecCraft

A frontend-only interactive 3D PC builder and hardware compatibility checker. Pick a case, board, processor, memory, storage, graphics card, power supply and cooling, watch the build assemble in 3D, and see compatibility, price and power estimates update as you go.

Everything runs in the browser. There is no backend, database, account, paid API or live price feed. Prices can be collected periodically by a scheduled GitHub Actions job (no source is enabled yet) and are never described as live. Builds live in `localStorage` and can be exported, imported or shared as a link.

## Quick start

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

Requires Node 22.22.2+ (22.x), 24.15+ (24.x) or 26+, and pnpm 10+. The Node range is set by the test environment (jsdom 31); the price scripts run TypeScript directly, which needs Node 22.18+.

| Script              | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `pnpm dev`          | Vite dev server                                                     |
| `pnpm build`        | Type-check (`tsc -b`) then production build into `dist/`            |
| `pnpm preview`      | Serve the production build                                          |
| `pnpm typecheck`    | `tsc -b --noEmit` for the app and for Vite/Playwright configs       |
| `pnpm lint`         | ESLint                                                              |
| `pnpm test`         | Vitest unit and integration tests (jsdom)                           |
| `pnpm test:e2e`     | Playwright end-to-end tests against the preview build               |
| `pnpm format:check` | Prettier check (see [known limitations](docs/known-limitations.md)) |
| `pnpm prices:check` | Validate the price source configuration (no network)                |
| `pnpm prices:dry-run` | Run the price pipeline without writing anything                   |
| `pnpm prices:update` | Run the price pipeline and update `prices.json`                    |

## Features

Build and compare: 3D builder, compatibility engine, price and budget tracking, power estimate, presets, saved builds, comparison, JSON/CSV/PDF/image export, share links, English and Khmer, light and dark themes.

Added since: collected-price display with freshness and availability, a deterministic build planner and upgrade path, a "Not checked" list, clearances and a connections guide, and security headers. Earlier: undo and redo, a step-by-step build checklist, deterministic upgrade ideas, and budget-aware preset ranking. Latest round: catalog verification status and custom parts, Explorer filters, favorites, recent parts and part comparison; 16 planner profiles with requirements, locking, replacement options and before/after build diffs; a 12-step 3D assembly guide with clearance view, isolation and fan-spin controls; saved-build favorites, categories, notes and search; printable shopping list and assembly checklist; a 22-term glossary with per-part explanations. See [docs/features.md](docs/features.md).

Builder refinements include a phone bottom sheet, a collapsible tablet workspace, a dedicated Planner with cancelable 3D previews, and compact saved-build thumbnails. The 3D view can retry after a graphics failure, and the two print views use A4 layouts. See [features](docs/features.md) and [remaining verification](docs/manual-verification.md).

Customize controls global lighting and individual lighting zones, model finishes, cable sleeves, and illustrative fan animation. Switch the 3D view to Showcase for fullscreen presentation, a configurable turntable, and clean PNG export. Appearance travels with the build in My builds, JSON, and share links. See [features](docs/features.md).

## Documentation

- [Architecture](docs/architecture.md)
- [Features](docs/features.md)
- [Hardware catalog](docs/hardware-catalog.md)
- [Compatibility engine](docs/compatibility-engine.md)
- [Pricing methodology](docs/pricing.md)
- [Pricing sources](docs/pricing-sources.md)
- [Price update workflow](docs/scraping-workflow.md)
- [Recommendation methodology](docs/recommendation-methodology.md)
- [Power estimation](docs/power-estimation.md)
- [3D model conventions](docs/3d-model-conventions.md)
- [Assembly mode](docs/assembly-mode.md)
- [Asset licensing](docs/asset-licensing.md)
- [Testing](docs/testing.md)
- [Known limitations](docs/known-limitations.md)
- [Manual verification checklist](docs/manual-verification.md)

## Honest scope

3D models are procedural, representative shapes, not scans of retail products. Prices are illustrative reference estimates unless a catalog entry says otherwise. The compatibility engine only reports what the catalog data supports; when data is missing it says so instead of guessing.
