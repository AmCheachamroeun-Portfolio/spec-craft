# Assembly mode

A guided, 12-step walk through installing the parts of the current build. It is educational and read-only: it changes what the 3D view shows and the side panel text, never the build.

## Steps

1. Prepare the workspace (case and motherboard appear; the board sits beside the case)
2. Processor
3. Memory
4. M.2 storage
5. Air cooler (a liquid cooler is installed in step 10)
6. Power supply
7. Motherboard into the case
8. Graphics card and add-in cards
9. 2.5 inch and 3.5 inch drives
10. Liquid cooler radiator and case fans
11. Cables
12. Tidy up, close the case, first start

A step with nothing to install in this build is shown dimmed with a note, so the numbering stays stable.

## How it adapts

`buildAssemblySteps(parts)` in `src/features/assembly/steps.ts` is a pure function of the installed parts. Notes come from catalog fields only: processor socket (and whether the contact pins are on the chip or the board), memory type, module count and the usual slot order, M.2 count against the board's M.2 slots, power supply form factor and wattage, graphics card connectors (with a warning when a 12-pin or 16-pin card is paired with a supply not listed as having a native cable), drive counts, radiator size and zone, fan count. Cable rows come from `build/cables.ts` and select the part they connect to.

Each step also carries a plain-language common mistake. The same text is reused on the Part tab and in the printable checklist.

## Viewer controls

Use View to start or end the guide, auto-rotate, spin fans, show clearances, isolate a selected part, or hide it. Progress and navigation stay visible while instructions scroll. Starting the guide removes the side panel and clears isolation; the last step closes the panel. Ending it restores the previous panel and view mode.

## What it is not

It does not simulate cables, tool access, cooler orientation or any manufacturer's manual. Models are representative shapes. For exact steps, screw sizes and connector positions, follow the manuals of the parts you bought.

## Tests

`src/features/assembly/steps.test.ts` covers step order, that every installed slot appears and is visible by the last step, and the cable-to-part mapping. `AssemblyPanel.test.tsx` covers start, next, end and panel restoration. Nothing here was checked visually in a browser.
