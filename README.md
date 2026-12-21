# ATLAS — Living World Lab

**v1.6.0:** the world is now a real-time 3D simulator (drag to orbit, pinch to zoom).

Version 1.0.1 · Static mobile-first browser application · No runtime dependencies · Optional Gemini API key.

ATLAS is an experimental spatial ecosystem and civilization simulator. Its Earth-like baseline runs automatically; optional disasters and experiments let you explore how the living planet responds.

## v1.4: survivors rebuild and learn
The world ends at year 100, but a small band always survives. The next world starts from those survivors, who keep half their knowledge and prepare earlier for whatever killed most people last time.

## v1.3: production chains and worker crews

Settlements now run a small economy. Worker crews of farmers, woodcutters, quarriers, miners, crafters and builders walk between town and nearby work sites. Fields feed people, forests become planks, stone and ore become tools, and builders turn materials into houses, granaries, workshops and smithies over several seasons. Winter burns firewood. A Production chains panel shows each settlement's stockpiles, needs, labour and current construction. The terrain is now drawn smoothly instead of as a blocky grid.

## v1.0: Earth-like world, visible villages and 2.5D terrain

New worlds begin with a temperate, fertile, well-watered ecological baseline. Hydrology, soil fertility and vegetation evolve automatically; players can trigger drought, rain, wildfire, cold and nutrient events without needing to manage water supplies. The map now uses terrain hill-shading, river paths, stronger settlement markers, visible moving people and readable village labels. The Gemini panel now has explicit save, show/hide, test-connection and clear-key controls. Its AI adviser receives a compact chronicle of remembered decisions, disasters, discoveries, settlements and population history; the full archive persists in the world save. A manual climate-slider panel has been removed.

The app continues to use native JavaScript ES modules and Canvas rendering. This keeps GitHub Pages hosting, offline caching and mobile loading simple; adding React plus a bundling pipeline would increase complexity without fixing the actual module-loading problem.


## v0.8: human civilization and AI leader\n\nHuman communities now appear on the map, gather food from local ecological conditions, grow or decline through births and deaths, build housing, develop cultures, found new settlements and unlock a simplified technology sequence. A Gemini-powered leader is optional: enter your own key in the browser to request one policy/action at a time. The key is kept in session storage and is never committed to the repository. Requests go directly from the browser to Google; a static public website cannot keep a browser-entered key secret from the device/browser owner, so use a key restricted to the Gemini API and never paste it into chat or commit it. The model is an educational abstraction, not a calibrated account of human history.\n\n## v0.7: multi-seed replicated experiments

The research lab can now repeat a matched baseline-versus-treatment comparison across 3–30 independent deterministic seeds. Within each seed, the treated and baseline worlds start identically; the reported effect is treatment minus baseline for that pair. ATLAS summarizes the average paired effect, sample spread, and an approximate 95% t interval for each of six ecosystem indices. Progress is shown between replicate runs so the mobile interface can remain responsive. Intervals summarize variation among generated model worlds under the selected parameters; they are not real-world ecological confidence intervals, and the normality assumption should be treated cautiously for small replicate counts.

## v0.6: living-world motion and seasonal atmosphere

The map now has a dedicated lightweight animation layer above its static illustrated terrain. Herbivore and predator silhouettes gently walk within occupied grid cells; their visual movement freezes when the simulation is paused. Seasonal tint transitions and small season-themed particles add atmosphere. The simulation clock advances one season every 900 ms at 1× (higher speeds remain selectable). These motions and particles are presentation-only; population changes and animal dispersal still come exclusively from the model rules in `src/world.js`.

## v0.5: illustrated world renderer

The surface scan now smoothly interpolates the simulation grid into a higher-resolution terrain image, with shaded elevation, shallow-water gradients, subtle contour lines, water highlights, clustered tree canopies, grass detail and small animal silhouettes. This is a presentation layer only: ecological calculations still run on the original spatial grid, so visual smoothing does not add scientific resolution.

## v0.4: reproducible paired experiment lab

The experiment lab runs two copies of the same seeded world: an untouched baseline and a treatment world receiving one intervention. Both advance for the same duration under the same environmental settings. It reports endpoint indices and treatment-minus-baseline differences for plants, grazers, predators, surface water, soil nutrients and detritus. The live world is not modified. Repeat across multiple seeds before drawing general conclusions; one seed is one replicate, not statistical proof.

## v0.3: a simplified soil nutrient cycle

The model now tracks two additional spatial pools:

- **Soil mineral nutrients:** plants take up nutrients as they grow; decomposition returns a fraction of organic matter to the mineral pool.
- **Detritus:** plant litter, unassimilated grazing and a fraction of animal mortality enter the dead-organic-matter pool.

Decomposition depends on local moisture and temperature. Plant growth is limited by the scarcest of water, thermal suitability and nutrient availability. Two interventions let you test a nutrient pulse and a simplified nutrient-runoff loss. Existing v0.2 saves are migrated by initializing the new pools; v0.3 saves preserve them.

## Features

- Procedural terrain and water distribution from a seeded random generator.\n- Human populations, settlements, food and housing pressures, cultural change and technology discoveries.\n- Optional Gemini AI leader that reads current world state and issues constrained in-game directives.
- Seasonal environmental forcing and grid-based plant growth.
- Herbivore grazing, reproduction and mortality; predator-prey interactions and local dispersal.
- Water, plant biomass, herbivore, predator, soil nutrient and detritus indicators.
- Drought, rainstorm, wildfire, cold snap, nutrient pulse and nutrient-runoff interventions.
- Population history chart, event log, local save/load and offline-capable service-worker shell.
- Single-seed paired experiments and multi-seed replicated studies with uncertainty summaries.
- Responsive mobile interface; no external runtime libraries, backend or paid key.

## Model limitations

This is a compact educational model, not a scientifically calibrated Earth-system model. All rates and pool conversion factors are illustrative teaching parameters. The nutrient cycle is intentionally simplified: it does not represent chemical species, microbial communities, soil horizons, leaching chemistry, nitrogen fixation, phosphorus weathering, plant functional types or measured stoichiometric ratios. Hydrology and trophic dynamics are also simplified. Population displays are relative model indices, not literal animal counts. Do not use it for environmental forecasting, conservation decisions or policy.

## Run and test

Host this folder on any static web host (GitHub Pages works). Opening index.html with file:// may block JavaScript modules.

- `npm test` runs the zero-dependency model smoke tests with Node.js 22 or later.
- GitHub Actions runs these tests before publishing the Pages site.

## Suggested controlled experiments

1. Run a baseline world for 30 simulated years and record vegetation and nutrient indices.
2. Reset with the same seed, trigger a nutrient pulse, and compare trajectories.
3. Repeat with nutrient runoff to test nutrient limitation.
4. Hold temperature constant and compare wet versus dry conditions.
5. Repeat each experiment across multiple seeds; do not infer a general effect from one stochastic run.

## Suggested controlled experiments

1. Compare a baseline with a nutrient pulse over 10–30 years.
2. Repeat the same treatment across at least 10 seeds and compare the spread of outcomes.
3. Change only one environmental parameter at a time; treat outputs as model indices, not measurements.

## Architecture

- `src/world.js` — state, seeded initialization, update rules, nutrient pools, interventions and persistence.\n- `src/civilization.js` — human population dynamics, settlements, discoveries and leader actions.
- `src/experiments.js` — reproducible paired and multi-seed experiment runners.
- `src/render.js` — illustrated terrain, animated wildlife and time-series plot.
- `src/ui.js` — DOM bindings and controls.
- `src/main.js` — lifecycle and animation loop.
- `sw.js` — static asset cache.
- `tests/model-smoke.mjs` — deterministic model, nutrient intervention and save-migration checks.

MIT License. See LICENSE.
