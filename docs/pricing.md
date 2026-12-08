# Pricing methodology

Frontend only: no scraping, no price API, no generated prices.

## Where prices come from

Every catalog item has a `price` object: `amountUsd` (or `null`), `status` (`illustrative` or `verified`), `source` and `referenceDate`. The bundled prices are **illustrative reference estimates**, not live market prices, and are shown as such. `verified` is reserved for a price checked against a named source on a stated date; no bundled entry uses it today. `productUrl` links to a product page only when one has been verified; otherwise the manufacturer website is used.

## Build total

`summarizePrices` groups identical parts into quantity lines. Unit price is the user's override if set, otherwise the catalog price, otherwise unknown. Unknown prices are excluded from the total and counted, so a total never hides missing data. Totals are rounded to cents.

## Custom prices and budget

A custom price per part (in the display currency) replaces the reference price for that part in that build and is marked in the breakdown. The budget is stored in USD; the summary shows the remaining or exceeded amount. Share links do not include custom prices.

## Currency

Amounts are stored in USD. KHR is a display conversion with a configurable rate (default 4,100 KHR per USD, allowed 1,000 to 20,000) set in Settings; KHR amounts are rounded to the nearest 100 riel. The rate is user-supplied and not fetched.
