# Asset licensing

## 3D models and images

SpecCraft bundles **no third-party 3D models, textures or photographs**. All 3D geometry is procedural code written for this project. Nothing is downloaded at run time, and no paid asset is required.

Part names and manufacturer names are used only to identify products for compatibility information; they are trademarks of their owners and SpecCraft is not affiliated with or endorsed by them. Reference links point to the manufacturers' own sites.

## Fonts and icons

| Asset            | Package                       | License |
| ---------------- | ----------------------------- | ------- |
| Inter (variable) | `@fontsource-variable/inter`  | OFL-1.1 |
| Noto Sans Khmer  | `@fontsource/noto-sans-khmer` | OFL-1.1 |
| Icons            | `lucide-react`                | ISC     |

The logo mark (`public/logo-mark.svg`, `favicon.svg`) and the app icons derived from it (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) are original to this project.

## Code dependencies

All production dependencies are MIT, ISC, Apache-2.0, OFL-1.1 or Zlib (`postprocessing`). Versions and licenses were read from the installed packages' `package.json` on 2026-12-08. `pnpm audit` reported no known vulnerabilities on the same date.

## Missing asset

`index.html` references `/og-image.png` for social previews. That file does not exist yet; it is a marketing asset and was intentionally not generated.

## Added in the pricing and planning work

No fonts, images, models or other assets were added. New dependencies: `cheerio` (MIT, dev-only, used by the price scripts and not bundled into the app). Collected price data is not licensed content: only a number, a link and a date are stored, and only from sources that have recorded permission (see [pricing-sources.md](pricing-sources.md)).
