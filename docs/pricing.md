# Pricing methodology

SpecCraft stays frontend-only: there is no server, database or live price API. Prices reach the app as a static JSON file that a scheduled GitHub Actions job may update. Prices are therefore **collected periodically**, never "real-time" or "live", and the app never calls them that.

## Where a price can come from

For every part, the app picks the first of these that exists:

1. **Your price.** A price you typed for that part in the build. Marked as yours and never overwritten by collected data.
2. **Collected price.** An entry in `src/features/pricing/data/prices.json`, written by the update job (see [scraping-workflow.md](scraping-workflow.md)). It carries the source name and link, the date it was last checked, whether the part was in stock, and whether the price is outdated.
3. **Reference estimate.** The illustrative number bundled with the hardware catalog (`price.amountUsd`). Not a market price.
4. **Unknown.** Excluded from totals and counted, so a total never hides missing data.

The shipped `prices.json` is empty because no permitted automated source has been verified yet (see [pricing-sources.md](pricing-sources.md)). Until a source is enabled, every price is a reference estimate or yours.

## What the UI shows

- Part detail: your price field, the collected source with a link, "last checked" date, availability, and an **Outdated** tag when the check is older than 14 days.
- Summary: the total, the budget, percentage used, what remains or how far the build is over budget, the date prices were last collected (or that none were), and counts of outdated and unavailable parts.
- Planner: the same editable budget as Summary, clear feedback when it is too low, and formatted totals with warnings for missing or outdated prices.
- Parts list and picker: an Outdated tag and an availability label next to a price when relevant.
- Explorer and Compare use the same resolution rules.

Colour is never the only signal: each state has a word.

## Outdated, unavailable and missing data

- **Outdated**: collected more than 14 days ago (`STALE_AFTER_DAYS`), or timestamped more than a day in the future. The price is still shown, flagged, and used. The update job re-confirms prices at least weekly, so an outdated price means the job or its source has been failing.
- **Unavailable**: the latest data says out of stock or discontinued. The price is shown with that label. The planner skips such parts unless told otherwise.
- **Malformed or missing file**: `parsePriceCatalog` drops bad entries one by one and never throws. If the whole file is unusable the app falls back to reference estimates.

## Build total

`summarizePrices` groups identical parts into quantity lines and uses the resolution order above. Totals are rounded to cents. Share links do not include your prices.

## Budget and currency

The budget is stored in USD. The summary shows the amount remaining or exceeded. KHR is a display conversion at a rate you set in Settings (default 4,100 KHR per USD, allowed 1,000 to 20,000, rounded to the nearest 100 riel). The app does not fetch exchange rates. The update job converts foreign-currency source prices with the static table in `data/fx-rates.json`, which is maintained by hand and dated.

## Guarantees of the update job

It never replaces a valid price with zero, null, a mismatched product, a price outside sanity limits, or an implausible jump; it keeps the previous entry when a source fails; and it writes the file atomically. Details in [scraping-workflow.md](scraping-workflow.md).
