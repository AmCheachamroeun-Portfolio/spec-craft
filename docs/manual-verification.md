# Manual verification checklist

Run `pnpm build && pnpm preview` and test in Chrome, plus Safari or Firefox, and on a real phone if possible.

## Builder basics

- [ ] Start from a preset (My builds, Use as starting point): the 3D scene shows the full build with no part floating, intersecting the case or sunk into the PSU shroud.
- [ ] Replace the case with each of the five cases: board, GPU, cooler, fans, drives and PSU stay seated.
- [ ] Replace the motherboard with ATX, mATX and ITX boards in a compatible case; memory and M.2 drives move to the new board.
- [ ] Install an AIO cooler: radiator appears in the chosen zone, tubes reach the pump, fans in its slots are removed.
- [ ] Remove each part: it disappears with its removal animation and the lists, price and power update.

## New features

- [ ] Undo and redo buttons in the Parts panel and `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`; typing in the build name does not trigger them.
- [ ] Summary tab: the checklist highlights the first unfinished step; Choose opens the right picker; the list reaches "Every required step is done" for a good preset.
- [ ] Make a build incompatible (wrong socket CPU): the affected steps show "needs attention".
- [ ] Upgrade ideas appear for a complete build; Swap installs the part; a swap past the budget is marked over budget.
- [ ] My builds: entering a budget ranks and dims presets; clearing it restores the normal order.

## 3D view

- [ ] Modes: assembled, panel off, exploded, airflow, showcase. Glass, ghost, off.
- [ ] Camera presets, orbit, zoom, focus on selection, reset, fullscreen, screenshot.
- [ ] RGB effects and per-fan colours; lighting and background presets.
- [ ] Settings quality low, medium and high; the scene stays smooth and legible.
- [ ] Browser with WebGL disabled: a clear message instead of a blank page.
- [ ] Switch tabs or sleep the device: the scene recovers.

## Layout and accessibility

- [ ] Desktop, tablet and phone widths: no horizontal scroll, panels reachable, the viewport is large.
- [ ] Keyboard only: skip link, tab order, picker, dialogs close with Escape, visible focus.
- [ ] Screen reader: checklist steps announce their state; compatibility status is not colour only.
- [ ] Reduced motion enabled in the OS: animations are shortened or off.
- [ ] Light and dark themes; English and Khmer (text fits, Khmer font loads).

## Data

- [ ] Reload: the active build and settings return.
- [ ] Export JSON, import it back; import a broken file and an oversize file: clear errors.
- [ ] Copy a share link, open it in a private window.
- [ ] In dev tools, corrupt `speccraft:v1:active-build`, reload: the app starts clean and shows the recovery notice.
