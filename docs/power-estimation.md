# Power estimation

`src/features/power/power.ts`. An estimate for sizing a power supply, not a measurement.

## Method

Estimated peak load = CPU maximum power (AMD PPT or Intel maximum turbo power from the catalog) + graphics card total board power + fixed allowances for everything that does not publish a figure:

| Part             | Allowance                                |
| ---------------- | ---------------------------------------- |
| Motherboard      | ATX 40 W, mATX 30 W, ITX 25 W            |
| Memory           | 3 W per DDR4 module, 5 W per DDR5 module |
| Storage          | NVMe 7 W, SATA SSD 3 W, hard drive 8 W   |
| AIO cooler       | 8 W pump plus 2 W per supplied fan       |
| Air cooler       | 2 W per supplied fan                     |
| Case fans, cards | the catalog `powerW` of each part        |

The load is rounded to the nearest 10 W. The recommended PSU rating is the unrounded load plus headroom (default 25%, 0 to 100% in Settings), rounded up to the next 50 W.

## How it is used

A PSU below the load is `incompatible`; below the recommendation, `warning`. Separately, a PSU below the graphics card vendor's recommended wattage warns, and a card with a 16-pin connector warns when the PSU has no native 16-pin cable. These are different checks and can both appear.

## Limits

No transient spikes, no efficiency curve, no overclocking, no per-rail current limits and no connector counting beyond the 16-pin check. The allowances are round engineering numbers, not measurements of specific parts.
