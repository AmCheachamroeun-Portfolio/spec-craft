# Features

## Builder

- Install, replace and remove parts; case, motherboard, CPU, cooler, memory, storage, GPU, PSU, expansion cards and per-slot case fans.
- Switching the case or cooler re-validates the AIO radiator mount and clears fans the radiator now occupies.
- 3D scene stays in sync with the build; parts without a motherboard are staged on the floor in front of the case.
- View modes: assembled, panel off, exploded, airflow, showcase. Side panel: glass, ghost, off. Camera presets and focus on selection.
- Look tab: case colour presets, lighting presets, background, RGB effect/intensity/colour per target and per fan.
- Part detail tab: specifications, price override, fan direction, reference link, note that the model is representative.

## Undo and redo

Every edit to the active build is an undo step (up to 100). Typing a name, dragging an appearance control, editing a price and setting a budget collapse into one step when repeated within 800 ms. Redo is cleared by a new edit. Opening another build, a preset or a shared link starts a fresh history. History is session-only and is not saved.

Shortcuts (not while typing in a field): `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` or `Ctrl+Y` redo. The Parts panel has undo/redo buttons.

## Build checklist

Summary tab. Steps follow assembly order: case, motherboard, processor, cooler, memory, storage, graphics card (only required when the processor has no integrated graphics), power supply, case fans (optional), compatibility, power. Each step is done, to do, needs attention or optional, derived from the compatibility report. The first unfinished step is expanded with practical guidance and a Choose button.

## Compatibility

Compatible / warning / incompatible / insufficient data / incomplete. Each issue explains itself, and "Show alternatives" lists catalog parts that clear it without making the build worse. See [compatibility-engine.md](compatibility-engine.md).

## Collected prices

Prices can be collected periodically by a scheduled GitHub Actions job and shown with their source, link, last-checked date, availability and an Outdated tag. They are never described as live. Your own prices always win. With no source enabled (the shipped state) the app shows reference estimates. See [pricing.md](pricing.md).

## Plan a build and upgrade path

Summary tab. Choose a use case, keep any installed parts you want, and get up to three verified compatible builds inside the budget (best fit, balanced, lowest cost) with the reasons. An upgrade path lists compatible upgrade steps one at a time within an extra budget. Both are deterministic and compare specifications only. See [recommendation-methodology.md](recommendation-methodology.md).

## Not checked, clearances and connections

The Summary lists checks SpecCraft could not make for lack of data, plus a connections checklist for the installed parts. The Part tab shows clearances for graphics cards and air coolers from catalog dimensions.

## Pricing and budget

Reference price per part, per-part custom price, total, budget in USD or KHR with remaining/over amount, configurable KHR rate. See [pricing.md](pricing.md).

## Power

Estimated peak load, recommended PSU rating with configurable headroom, breakdown by component group. See [power-estimation.md](power-estimation.md).

## Upgrade ideas

Summary tab. For the graphics card, processor, first memory kit and first drive, the cheapest catalog part that is larger by that category's own specification (graphics memory, core count, kit capacity, drive capacity) and that the engine accepts without adding an incompatible or insufficient-data finding. It shows the price difference, flags a swap that would exceed the budget and notes any new warnings. The comparison is by specification only: no benchmarks are bundled, so SpecCraft never claims a performance gain.

## Presets and budget ranking

Ten complete presets with no compatibility errors. On My builds, entering a budget ranks presets that fit (by reference price) first, most expensive first, then the rest cheapest first. Presets with an unknown part price are never claimed to fit.

## Saved builds, comparison, import and export

Save up to 50 builds with a thumbnail; compare parts or builds side by side; export JSON, CSV, PDF (English), image, or copy a text summary. Imports are size-limited, schema-validated and reconciled against the catalog (unknown ids are dropped and reported). Share links encode the build in the URL (`/builder?b=...`) without a server; price overrides are not shared.

## Explorer and guides

Browse the catalog by category with a 3D preview and a "fits your build" indicator; nine short guides in English and Khmer.

## Catalog accuracy, Explorer and custom parts

Every catalog part carries a verification status (`verified`, `partial` or `unverified`) with a model number, source link and date. A part can only be marked verified when those are recorded; today all 82 parts are `unverified`, because no specification was re-checked against a manufacturer page in this work. Unverified status is shown on the part, in the planner and in exports of the planner result. The Explorer filters by manufacturer, socket, memory type, price, verification and more, keeps favorites and recently viewed parts, and compares up to three parts. You can add up to 60 custom parts (stored in your browser only). Custom parts are always `unverified`, are usable in the builder, picker and compare page, and are never chosen by the planner, upgrade path or replacement options.

## Planner profiles, requirements and before/after

The planner has 16 profiles (general, office, development, budget/1080p/1440p/4K gaming, streaming, video editing, graphic design, 3D rendering, AI/ML workstation, compact, quiet, energy-efficient, home server). You can set strict requirements (memory, storage, case size) and preferences (processor or graphics maker, cooling type, RGB, noise, efficiency, upgrade flexibility). Plans show a specification-fit-per-price figure, how many parts are unverified and how many compatibility checks could not be made. Planned builds and upgrade-path results can be compared with your current build in a before/after table of parts, cost, power and capacity. No frame rate, benchmark or bottleneck figure is ever shown. See [recommendation-methodology.md](recommendation-methodology.md).

## Assembly mode and 3D tools

A 12-step guide walks through the build in order. Parts appear in the 3D view in the order they are installed; the motherboard and the parts mounted on it start beside the case and move in at step 7. Each step's text adapts to the installed parts (socket, memory type and slot order hint, M.2 count, power connectors, cooler type, drive counts) and ends with a common mistake. Extra viewer tools: auto-rotate, fan spin, clearance view (published dimensions against case limits, as bars), isolate or hide the selected part. See [assembly-mode.md](assembly-mode.md).

## Build management

Saved builds can be marked as favorites, given one of six categories and free-text notes, searched, filtered and sorted by recent change, recent opening or name. Organizing data lives with the saved copy, not inside the build, so JSON exports and share links are unchanged. The Summary tab's export menu opens a printable shopping list and a printable assembly checklist (use the browser's print dialog to print or save as PDF).

## Glossary and part explanations

`/guides/glossary` explains 22 terms in English and Khmer. The Part tab shows the terms that matter for the selected part and the mistake people most often make with it. The Part tab also lists replacement options: other catalog parts the compatibility engine accepts in the current build, by price closeness and never by speed.

## Not implemented

Per-part clickable information hotspots, a drawn cable-routing view, price history and multi-source price comparison were left out. See [known-limitations.md](known-limitations.md).
