# Pricing sources

This page records which price sources were considered, what was found, and how to enable one. Nothing here is an invented working source.

## Status

**No automated source is enabled.** `data/price-sources.json` has an empty `sources` list, so the update job runs, validates, and commits nothing. The architecture, validation, tests and manual fallback are complete. Enabling a real source needs a person to confirm that the source permits this use and to fill in the configuration below.

## What was checked (December 2026)

Each source's published terms and robots rules were read before deciding, as they stood during this review. No page was fetched in bulk and no protection was bypassed.

| Source type                            | Finding                                                                                                           | Decision                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Best Buy (developer API)               | A public product API exists, but its terms restrict how long data may be cached and displayed.                    | Not enabled. Needs a licence read. |
| PCPartPicker                           | Product pages are disallowed for automated access in robots rules, and there is no public API.                    | Not used.                         |
| Newegg (marketplace API)               | The API is for sellers managing their own listings, not for reading other people's prices.                        | Not used.                         |
| Amazon                                 | Terms prohibit scraping.                                                                                          | Not used.                         |
| Cambodian computer shops (storefronts) | No statement of permission found, and no public feed.                                                             | Not used without written consent. |

Terms change. Re-read them before enabling anything. The table is a record of the reasoning, not legal advice.

## Rules the code enforces

- A source cannot be `enabled` unless it carries a `permission` record (basis, evidence URL, date, notes). The schema rejects it otherwise (`scripts/prices/config.ts`).
- Only `https` URLs. Redirects must stay on the same host and scheme.
- `robots.txt` is fetched per host and honoured, including `Crawl-delay`. If it cannot be read because of a 401, 403, server error or network error, the host is treated as blocked. A 404 means no rules.
- A 401, 403 or 429 response is final: no retry, and the host is skipped for the rest of the run. There is no CAPTCHA, login or anti-bot workaround, and no paid scraping service.
- A pause between requests to the same host (default 2.5 s), a 15 s timeout, at most 2 retries with exponential backoff (and `Retry-After` honoured), and a 2 MB response cap.
- Anything read from a source is untrusted: it is parsed as data, length-limited, matched by exact identifiers, and validated before it can reach `prices.json`. Page text is never executed or rendered.

## Source kinds

- **`feed`**: a JSON or CSV product feed or official API. Preferred. May use a bearer token held in a repository secret named by `tokenEnv`; the token itself is never in the repository.
- **`product-pages`**: structured data (JSON-LD `Product` and `Offer`) from specific product pages, read with Cheerio. Only with permission, and only while `robots.txt` allows the page.

## Matching a product to a catalog part

Mappings are written by hand in the source's `products` object, keyed by catalog id:

1. Exact MPN, GTIN or SKU match.
2. Otherwise the title must contain every model token of the catalog name, with no variant suffix (such as `X3D` or `K` where the catalog part has none), no used, refurbished, open-box or bundle wording, and no second product in the same listing.
3. Anything ambiguous is rejected and logged rather than guessed.

## Enabling a source

1. Confirm in writing or in published terms that automated reads are allowed. Record where in `permission`.
2. Copy an entry from `data/price-sources.example.json` into `data/price-sources.json`; set real URLs and field names; map catalog ids to the retailer's identifiers.
3. If a token is needed, add it as a repository secret and uncomment the matching `env:` line in the workflow.
4. Run `pnpm prices:check`, then `pnpm prices:dry-run`, and read the log.
5. Set `enabled` to `true` and run the workflow once manually with `dry_run` on.

## Manual fallback

`data/manual-prices.json` takes hand-entered prices with a source name, link and date. They are validated like any other, used only when no collected price exists, and never replace newer collected data. Run `pnpm prices:update -- --manual-only` to apply them.

## Fixtures

Tests use only synthetic files in `scripts/prices/fixtures/`. No real shop was contacted to produce them.
