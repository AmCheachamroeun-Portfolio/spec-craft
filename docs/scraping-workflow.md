# Price update workflow

`.github/workflows/update-prices.yml` runs the price pipeline (`scripts/prices/`) and commits `src/features/pricing/data/prices.json` when validated prices change.

## Schedule and safety

- Every day at 19:00 UTC, which is 02:00 in Cambodia (UTC+7, no daylight saving). GitHub can start scheduled runs a few minutes late. Also runnable by hand with **Run workflow**, which has a `dry_run` option.
- GitHub-hosted `ubuntu-latest`, 20-minute timeout.
- `concurrency: update-prices` with no cancellation, so runs never overlap and a running one is not cut off halfway.
- Workflow-level `permissions: {}`; only the one job gets `contents: write`. No secrets are used today.
- Actions are pinned to major versions. The commit step stages only `prices.json` and fails if any other file changed.
- A run that changes nothing commits nothing. Prices that are merely re-confirmed are written at most once a week (`HEARTBEAT_DAYS`), so quiet days cause no commits and no redeploys. A commit only happens when a price, availability or link changed, or the weekly re-confirmation is due.

## Steps

1. `pnpm install --frozen-lockfile`
2. `pnpm prices:check` validates the source config, fx table and manual prices without any network access.
3. `pnpm prices:update` (or `prices:dry-run`) fetches from enabled sources, matches, validates and merges.
4. The pricing and script tests run again against the result.
5. If `prices.json` changed and this is not a dry run, commit and push it.

## Pipeline

Per source: read `robots.txt` → fetch with delay, timeout, retries and backoff → adapter extracts quotes (feed or JSON-LD) → exact matching → currency conversion to USD → validation → merge.

Validation rejects: prices at or below $1 or above $20,000; a price outside 0.25 to 4 times the bundled reference; a drop of more than 60% or a rise of more than 150% against the previous collected price (manual prices are exempt from the jump checks); non-https links; future timestamps; unknown catalog ids.

Merge rules: previous entries are kept when a source fails or returns nothing; for the same part, in stock beats out of stock, then source priority (the order of sources in the config file), then the lower price; manual prices are a fallback only. The file is written to a temporary file, re-validated, then renamed, so a crash cannot leave a half-written file.

## Exit codes and logs

`0` success (including "nothing changed"); `1` configuration error or crash; `3` every enabled source failed (the previous prices are kept). Logs are one JSON object per line with source, product, outcome and reason. A short report goes to the run summary (`GITHUB_STEP_SUMMARY`, or the file given with `--summary`).

## Running locally

```bash
pnpm prices:check
pnpm prices:dry-run          # no file is written
pnpm prices:update -- --source my-source-id --prices /tmp/prices.json
```

Node 22.18 or newer runs the TypeScript scripts directly.

## What is not covered

The workflow file was validated by parsing the YAML and by tests that assert its schedule, permissions, concurrency, timeout and commit scope. It has not been run on GitHub, and `actionlint` could not be run in the review environment. Check the first manual run in the Actions tab.
