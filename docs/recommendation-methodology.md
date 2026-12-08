# Recommendation methodology

Everything on this page is deterministic: the same inputs give the same answer, with no network, no model and no random choice. There are no benchmark numbers anywhere in SpecCraft. A "score" is how much of a simple specification target a build meets. It is **not** a performance prediction.

## Use cases

`src/features/recommend/useCases.ts` defines 16 profiles (general, office, development, budget gaming, 1080p, 1440p and 4K gaming, streaming, video editing, graphic design, 3D rendering, AI/ML workstation, compact, quiet, energy-efficient, home server). Older saved ids (`gaming`, `content`) are mapped by `normalizeUseCase`. Each profile has weights (how much processor, graphics, memory and storage matter for that work) and targets (a size that counts as enough, for example 32 GB of memory or 12 GB of graphics memory for gaming). These are plain rules of thumb chosen for the app, written out in the file so they can be reviewed and changed.

A part scores by the share of its target its published specification meets, capped at 100%, so money is not rewarded beyond what the use case asks for:

- processor: thread count and boost clock;
- graphics: graphics memory; a processor with built-in graphics earns a stated share of the target instead, which is high for office and development and low for gaming;
- memory: total capacity;
- storage: total capacity, lower if there is no SSD.

## Requirements and preferences

`requirements.ts` holds the strict requirements (memory, storage, case size; builds that miss them are rejected) and the soft preferences (processor and graphics maker, cooling type, RGB, noise, efficiency, upgrade flexibility). Preferences add a bounded number of points to the ranking only; the displayed fit score is never changed by them. Noise and efficiency preferences are rules of thumb on published specifications (cooler size, estimated power), not measurements. Each plan reports how many parts are `unverified`, how many compatibility checks could not be made, and specification fit per 100 USD. `build/diff.ts` builds the before/after table (parts, cost, estimated power, memory, storage, graphics memory, threads, cores) and never predicts frame rates or bottlenecks.

## Build planner (`planner.ts`)

Input: a budget, a use case, and optionally the current build with some parts locked. Output: up to three alternatives.

1. Parts are chosen one category at a time: case, board, processor, memory, cooler, graphics, storage, power supply.
2. After each choice the full compatibility engine runs on the partial build. A part that makes the build incompatible, or leaves any check without enough data, is dropped.
3. Branches that can no longer finish inside the budget, even with the cheapest remaining part in every category, are cut.
4. A beam search keeps the best 160 partial builds at each step. It runs three times with different weights on cost, so cheap and strong builds both survive.
5. From the finished builds it picks: **best fit** (highest score), **balanced** (best score per dollar among builds within 15% of the best) and **lowest cost** (cheapest within 60% of the best). One build can fill several roles. Each warning costs 2 points of score.

Rules it never breaks:

- Never exceeds the budget. Prices come from the same resolution as the rest of the app: your price, then collected, then reference.
- Never offers a part with an unknown price, so the total can always be checked.
- Skips parts the collected data lists as out of stock or discontinued (unless allowed). Outdated prices are used but flagged on the result, or skipped if you ask.
- Keeps locked parts exactly. If they conflict with each other, or already cost more than the budget, it says so and plans nothing.

Explicit outcomes instead of silence: `ok`, `budget-too-low` (with the cheapest compatible total found, so you know what would work), `locked-incompatible` (with the findings), `locked-over-budget`, and `no-valid-configuration` (with the category where nothing suitable was left). Diagnostics count how many parts were set aside for each reason.

## Upgrade path (`upgradePath.ts`)

Given a build and an extra budget, it repeatedly takes the single swap of processor, graphics card, first memory kit or first drive with the best score gain per dollar that fits what is left and keeps the build free of blocking findings. A graphics swap that fails only on power can include the cheapest power supply that fixes it, and the supply's cost is included in the step. It lists steps in order with cost, remaining budget, score change and any new warnings. Swaps whose price is unknown are skipped and counted.

`suggestUpgrades` (in `recommend.ts`) is the older one-step-per-category list shown as "Upgrade ideas".

## Budget presets

`matchPresetsToBudget` ranks the ready-made presets: those whose total fits the budget first, most expensive first, then the rest cheapest first. A preset with any unknown price is never claimed to fit.

## Limits

- Targets are rules of thumb, not measurements. A different target would change the ranking.
- The planner chooses one memory kit and one drive. Extra drives, fans and accessories are not planned.
- The catalog is small, so plans are limited to what is in it.
- Prices are collected periodically, or illustrative. The plan is only as current as the price it used.
