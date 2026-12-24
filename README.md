# MH370 crowd forecast

Where did flight MH370 go down? This site pools the published guesses into one forecast, like a polling average, then crosses off the ocean floor that ships have already searched.

**Site:** https://ka82205.github.io/mh370-crowd-forecast/

- **Simple:** where it most likely is, [the night it vanished](https://ka82205.github.io/mh370-crowd-forecast/#night) step by step, [the wreckage](https://ka82205.github.io/mh370-crowd-forecast/#wreckage), [a map to drop your own pin on](https://ka82205.github.io/mh370-crowd-forecast/#pin), the chances in plain words and [common questions](https://ka82205.github.io/mh370-crowd-forecast/#questions).
- **[For nerds](https://ka82205.github.io/mh370-crowd-forecast/#nerds):** every guess with its source, the full map, sliders to change how far each clue is trusted, a replay of how it would have done before, and the math.

## The answer, as of December 23, 2026

| | |
|---|---|
| Best guess | near 34°S, about 1,200 miles west of Perth, Australia |
| 8 in 10 range | 31°S to 39°S along the 7th arc, the line where the plane's last satellite signal puts it |
| Best spot nobody has scanned | around 33.9°S, 95.4°E, with about 1% of the odds |
| Chance this season's search finds it | about 1 in 20 |

**What to keep in mind.** The guesses all rest on the same few clues, so they could all be wrong together. How far to trust each clue, the chance of a long glide and how often sonar misses a wreck are judgment calls. This is a hobby project. No search team or investigator has checked it.

## How it works

1. **Pool the guesses.** Each team's newest guess counts once. Teams that share a clue can be wrong together, and that shared error is learned from how much the guesses disagree.
2. **Lay the odds over the ocean floor.** A dive lands close to the arc. A glide can go much farther, mostly to the southeast.
3. **Cross off the scans.** Scanned seabed keeps a small share of its odds, because sonar can miss a wreck.

Everything is worked out in the browser, so the sliders change every number and map on the page for nerds.

**Would it have worked before?** Replayed through history, 10 of 15 new teams landed inside the 8 in 10 range it had set for the next guess. It should have been about 12, so its ranges run a little tight.

## Files

| | |
|---|---|
| `docs/index.html` | both pages |
| `docs/data.js` | the 31 published guesses with their sources, the 7th arc, the scanned seabed, the flight that night, the wreckage and the coastline |
| `docs/guesses.csv` | the same guesses as a spreadsheet |
| `docs/model.js` | the forecast |
| `docs/map.js` | the map drawing that both pages share |
| `docs/simple.js`, `docs/night.js` | the simple page and its map of the night |
| `docs/nerds.js` | the page for nerds |

There is nothing to build. To run it on a computer: `python3 -m http.server` in `docs/`.

## Sources

- **Scanned seabed and the 7th arc:** [MH370 Open Search Map](https://github.com/lilani-dk/mh370-open-search-map) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), which builds on Geoscience Australia data © the Governments of Australia, Malaysia and the People's Republic of China (CC BY 4.0). Resampled here onto a grid that follows the arc.
- **The 2025–26 scans:** worked out from ship positions by [Global Fishing Watch](https://globalfishingwatch.org), free for non-commercial use with credit.
- **The night:** times from Malaysia's [2018 safety report](https://web.archive.org/web/20210620063136/http://mh370.mot.gov.my/MH370SafetyInvestigationReport.pdf). The satellite circles and the 30 possible routes are our own simulation, built on the timings and frequencies in [Ashton et al. 2015](https://doi.org/10.1017/S037346331400068X).
- **The wreckage:** Malaysia's [list of pieces](https://www.mot.gov.my/en/Laporan%20MH%20370/Summary%20of%20Debris%20Recovered%20-%20Updated%2030%20Dec%202018.pdf), placed by beach name. The drift lines come from the open map's ocean model.
- **Coastline:** [Natural Earth](https://www.naturalearthdata.com).
- **The guesses:** each one links to its source on the page for nerds.
- **Fonts:** Fira Sans and Fira Sans Condensed, under the SIL Open Font License (`docs/fonts`).
