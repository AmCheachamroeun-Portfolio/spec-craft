# Features

## Builder

- Install, replace and remove parts; case, motherboard, CPU, cooler, memory, storage, GPU, PSU, expansion cards and per-slot case fans.
- Switching the case or cooler re-validates the AIO radiator mount and clears fans the radiator now occupies.
- 3D scene stays in sync with the build; parts without a motherboard are staged on the floor in front of the case.
- View modes: assembled, panel off, exploded, airflow, showcase. Side panel: glass, ghost, off. Camera presets and focus on selection.
- Customize tab: lighting, physical appearance, cooling, cables and studio settings. The phone and tablet workspace includes a direct Customize control.
- Builder layout: at 1120px and wider, the workspace has three columns. From 700px to 1119px, it uses a collapsible side panel. Narrower screens use a compact bottom sheet that expands from the Parts, Details and Planner controls. The View menu keeps camera, panel, assembly, display and screenshot controls within reach, and selected hardware is identified below the canvas.
- Part detail tab: specifications, price override, fan direction, reference link, note that the model is representative.

## Customization studio

- Lighting has a master switch, global palette, brightness, speed, direction and seven effects. Fan rings, hubs and side diffusers, RAM kits, GPU lighting, cooler lighting, the AIO pump and radiator-fan group each have a separate editor where their model has an emitter. Synchronization temporarily uses global settings and keeps independent edits for when you switch it off. The case can have an illustrative segmented light strip.
- Eleven curated lighting palettes include quiet whites, warm amber, cool blues and an animated spectrum. Save, rename, duplicate and delete up to 24 named lighting presets in this browser. Appearance can also be copied between builds during a session. Slot-specific settings apply to matching catalog parts.
- Case paint, clear or tinted glass, front and top cover views, and component finishes change the visualization. Recolored materials represent conceptual finishes. The selected product entry still determines price, specifications, and compatibility.
- The cable view draws representative sleeved paths for installed hardware. It includes 24-pin and EPS power, GPU power, SATA power and data, and selected fan or cooler leads. Use the two sleeve colors and optional cable combs to compare looks.
- Cooling includes global start and stop, visual speed, per-fan overrides including stopped rotors, and a conventional or reverse-blade presentation. Install fans through the case mount picker. Use the Cooling panel to move an AIO to a supported mount and switch the radiator fan direction. Airflow uses labeled direction arrows and particles for both case fans and the radiator.
- Showcase expands the existing viewport and hides Builder panels. Camera presets include both sides, rear, top, three-quarter, interior and close-up. Controls include automatic rotation, speed and direction, studio background, floor shadows, panel visibility, lighting presets, brightness and fans. Return to Builder restores the previous orbit and view state. PNG export supports landscape, square and portrait compositions, with a 960, 1600 or 2048 pixel longest edge and an optional transparent background.


## AIO display, graphics card mounting and measurements

- **Pump display.** When an AIO cooler is installed the Customize tab gains a Display section. It shows a clock (local device time, 12 or 24 hour), custom text (24 characters) or an uploaded image, with background color, text color and brightness. It is an illustrative screen: the catalog does not record whether a given cooler has one. Images are checked (PNG, JPEG or WebP, up to 4 MB), cropped to a square, resized to 256 px and stored in this browser's IndexedDB only. Builds hold a short image id, not the image. JSON exports, share links and imports drop that id, so the image never travels. Nothing on the display is live telemetry.
- **Graphics card mounting.** Appearance has a Graphics card section: horizontal (on the motherboard) or vertical on a generic riser, plus an optional anti-sag stand for horizontal cards. Vertical mounting is conceptual because no bundled case records a verified vertical bracket. The depth check compares standoff + card thickness against the case's published cooler-height limit (the same number that sets the board-to-panel space), shows the result as a clearance row, disables the option when it does not fit, and falls back to horizontal when a case or card change makes it impossible.
- **Measurements.** View menu > Measurements draws dimension lines for card length and thickness, air-cooler height, radiator length and fan size, with a legend under the viewport. Cyan lines use catalog dimensions and show the case limit where one exists. Amber lines marked ≈ are read from the representative model (card thickness).
- **Lighting conveniences.** Recently used colors appear under every color control, lighting presets show swatches and can be favorited, and the cable panel has black, white and two-tone quick looks.
- **Illuminated sleeves.** Customize > Cables has an Illuminated sleeves toggle and a glow color. The glow is a fixed emissive tint (no animation, so it adds no render cost) and is labelled conceptual: it does not claim any cable kit has LEDs. It is included in appearance comparison.
- **Replace all fans in a zone.** Each fan zone in the parts list has Replace all next to Fill zone. It swaps every fan in the zone for one model, which also lets the zone move to another supported fan size (single-slot replacement keeps one size per zone). The new count matches the old one, limited by what the case offers at the new size, and the airflow direction of slots that stay populated is kept.
- **Copied appearance survives reloads.** Copy appearance now keeps its copy in this browser (versioned local storage) so it can be pasted into another saved build after a reload. A copied or pasted display never carries the local image: the destination keeps its own image, or falls back to the clock.
- **Duplicated builds** get their own stored copy of the display image, so changing or removing it in one build never affects the other.
- **Keyboard shortcuts** (outside text fields and menus, no modifier): `R` reset camera, `F` focus the selected part, `P` cycle the side panel, `H` hide or show the selected part, `M` toggle measurements, `Esc` leave Showcase or fullscreen.
- **Appearance comparison.** Compare > Builds adds an Appearance table (lighting effect, colors, brightness, case color, glass, side panel, cables, GPU mounting, fan animation, pump display, background) with the saved thumbnails of the compared builds, highlighting the differences. "Apply appearance" copies the parts that fit the current build as one undoable edit. No extra WebGL renderer is created.

## Undo and redo

Every edit to the active build is an undo step (up to 100). Typing a name, dragging an appearance control, editing a price and setting a budget collapse into one step when repeated within 800 ms. Redo is cleared by a new edit. Opening another build, a preset or a shared link starts a fresh history. History is session-only and is not saved.

Shortcuts (not while typing in a field): `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` or `Ctrl+Y` redo. The Parts panel has undo/redo buttons.

## Build checklist

Summary tab. Steps follow assembly order: case, motherboard, processor, cooler, memory, storage, graphics card (only required when the processor has no integrated graphics), power supply, case fans (optional), compatibility, power. Each step is done, to do, needs attention or optional, derived from the compatibility report. The first unfinished step includes practical guidance and a Choose button. When complete, the checklist collapses into a completion summary.

## Compatibility

Compatible / warning / incompatible / insufficient data / incomplete. Summary, Planner and Upgrade ideas link compatibility findings to affected parts. Inspecting a part highlights it in 3D and opens its details. "Show alternatives" in Summary lists catalog parts that clear the finding without making the build worse. See [compatibility-engine.md](compatibility-engine.md).

## Collected prices

Prices can be collected periodically by a scheduled GitHub Actions job and shown with their source, link, last-checked date, availability and an Outdated tag. They are never described as live. Your own prices always win. With no source enabled (the shipped state) the app shows reference estimates. See [pricing.md](pricing.md).

## Plan a build and upgrade path

The Planner is a dedicated tab, with direct access on phones and tablets. Enter a budget shared with Summary, choose a use case, and optionally keep installed parts. Results include up to three options that pass the applicable compatibility rules, their differences and their specification limits. Common notices appear once where possible. Preview an option in the existing 3D workspace, inspect its price and compatibility, then cancel or apply it as one undoable edit. The saved copy updates when you save the build. An upgrade path lists compatible upgrade steps within an extra budget. Both recommendations are deterministic and compare specifications only. See [recommendation-methodology.md](recommendation-methodology.md).

## Not checked, clearances and connections

The Summary lists checks SpecCraft could not make for lack of data, plus a connections checklist for the installed parts. The Part tab shows clearances for graphics cards and air coolers from catalog dimensions.

## Pricing and budget

Reference price per part, per-part custom price, and total. The Summary shows the configured budget, remaining or over-budget amount, and percentage used. USD and KHR use the existing configurable exchange rate. See [pricing.md](pricing.md).

## Power

Estimated peak load, recommended PSU rating with configurable headroom, breakdown by component group. See [power-estimation.md](power-estimation.md).

## Upgrade ideas

Summary tab. For the graphics card, processor, first memory kit and first drive, the cheapest catalog part that is larger by that category's own specification (graphics memory, core count, kit capacity, drive capacity) and that the engine accepts without adding an incompatible or insufficient-data finding. It shows the price difference, flags a swap that would exceed the budget and notes any new warnings. The comparison is by specification only: no benchmarks are bundled, so SpecCraft never claims a performance gain.

## Presets and budget ranking

Ten complete presets with no compatibility errors. On My builds, entering a budget ranks presets that fit (by reference price) first, most expensive first, then the rest cheapest first. Presets with an unknown part price are never claimed to fit.

## Saved builds, comparison, import and export

Save up to 50 builds with a compact 3D thumbnail when WebGL capture is available. Saved builds support list and grid layouts. You can compare parts or builds side by side; export JSON, CSV, PDF (English, screenshot keeps its proportions), image, or copy a text summary. Imports are size-limited, schema-validated and reconciled against the catalog (unknown ids are dropped and reported). Share links encode the build in the URL (`/builder?b=...`) without a server; price overrides are not shared.

## Explorer and guides

Browse the catalog by category with a procedural 3D preview and explicit compatibility labels. The filter can hide confirmed incompatibilities. Representative model qualifiers appear below the product name. Guides in English and Khmer link to the relevant part in your build, a matching assembly step or a filtered Explorer view.

## Catalog accuracy, Explorer and custom parts

Every catalog part carries a verification status (`verified`, `partial` or `unverified`) with a model number, source link and date. A part can only be marked verified when those are recorded; today all 82 parts are `unverified`, because no specification was re-checked against a manufacturer page in this work. Unverified status is shown on the part, in the planner and in exports of the planner result. The Explorer filters by manufacturer, socket, memory type, price, verification and more, keeps favorites and recently viewed parts, and compares up to three parts. You can add up to 60 custom parts (stored in your browser only). Custom parts are always `unverified`, are usable in the builder, picker and compare page, and are never chosen by the planner, upgrade path or replacement options.

## Planner profiles, requirements and before/after

The planner has 16 profiles (general, office, development, budget/1080p/1440p/4K gaming, streaming, video editing, graphic design, 3D rendering, AI/ML workstation, compact, quiet, energy-efficient, home server). You can set strict requirements (memory, storage, case size) and preferences (processor or graphics maker, cooling type, RGB, noise, efficiency, upgrade flexibility). Plans show a specification-fit-per-price figure, how many parts are unverified and how many compatibility checks could not be made. Planned builds and upgrade-path results can be compared with your current build in a before/after table of parts, cost, power and capacity. No frame rate, benchmark or bottleneck figure is ever shown. See [recommendation-methodology.md](recommendation-methodology.md).

## Assembly mode and 3D tools

A 12-step guide walks through the build in order. Parts appear in the 3D view in the order they are installed; the motherboard and the parts mounted on it start beside the case and move in at step 7. Each step's text adapts to the installed parts (socket, memory type and slot order hint, M.2 count, power connectors, cooler type, drive counts) and ends with a common mistake. Extra viewer tools: auto-rotate, fan spin, clearance view (published dimensions against case limits, as bars), isolate or hide the selected part. See [assembly-mode.md](assembly-mode.md).

## Build management

Saved builds can be marked as favorites, given one of six categories and free-text notes, searched, filtered and sorted by recent change, recent opening or name. Organizing data lives with the saved copy, not inside the build, so JSON exports and share links are unchanged. The Summary tab's export menu opens a printable shopping list and a printable assembly checklist. Both use A4 sizing and hide navigation and controls in print. The shopping list includes specifications, quantities, prices and compatibility findings.

## Glossary and part explanations

`/guides/glossary` explains 22 terms in English and Khmer. The Part tab shows the terms that matter for the selected part and the mistake people most often make with it. The Part tab also lists replacement options: other catalog parts the compatibility engine accepts in the current build, by price closeness and never by speed.

## Touch devices and rendering efficiency

On touch devices (`pointer: coarse`) buttons, tabs, segmented controls and color swatches grow to a 36 to 44 px hit area; desktop density is unchanged. The Explorer filter row puts the maker and sort menus two to a row on phones so their labels are not clipped. Small controls keep their look but have a larger invisible click area: Settings switches about 42x34 px and Explorer favourite buttons 26x26 px. The studio shadows refresh only when the hardware changes, and fan and graphics-card rotors draw their blades as one mesh. See [architecture.md](architecture.md) and [refinement-session.md](refinement-session.md).

## Not implemented

Per-part clickable information hotspots, a drawn cable-routing view, price history and multi-source price comparison were left out. See [known-limitations.md](known-limitations.md).
