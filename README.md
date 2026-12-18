# ATLAS — Living World Lab

Version 0.2.0 · Static mobile-first browser application · No dependencies or API keys.

ATLAS is an experimental spatial ecosystem simulator. Change rainfall, temperature or soil fertility, run the world, and compare population trajectories.

## Features
- Procedural terrain and water distribution from a seeded random generator.
- Seasonal environmental forcing and grid-based plant growth.
- Herbivore grazing, reproduction and mortality; predator-prey interactions and local dispersal.
- Drought, rainstorm, wildfire and cold-snap interventions.
- Population history chart, event log, local save/load and offline-capable service-worker shell.
- Responsive mobile interface; no external libraries, backend, build step or paid key.

## Model limitations
This is a compact educational model, not a scientifically calibrated Earth-system model. Values are dimensionless or illustrative. Hydrology and trophic dynamics are simplified. It does not resolve fluid dynamics, nutrient cycles, genetics, species-specific life histories, real climate fields or landscape-scale fire physics. Population displays are relative model indices, not literal animal counts. Do not use it for environmental forecasting, conservation decisions or policy.

## Run
Host this folder on any static web host (GitHub Pages works). Opening index.html with file:// may block JavaScript modules.

## Experiments
1. Run a baseline world for 30 simulated years and save the population history.
2. Reset, lower rainfall, and compare plant and grazer trajectories.
3. Hold rainfall constant and vary temperature only.
4. Trigger wildfire in a mature vegetation state.
5. Repeat with multiple seeds to understand stochastic variation.

## Architecture
- src/world.js — state, seeded initialization, update rules, interventions and persistence.
- src/render.js — canvas rendering and time-series plot.
- src/ui.js — DOM bindings and controls.
- src/main.js — lifecycle and animation loop.
- sw.js — static asset cache.

MIT License. See LICENSE.