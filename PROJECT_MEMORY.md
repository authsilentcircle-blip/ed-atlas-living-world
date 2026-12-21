# ATLAS Project Memory

Last updated: 2026-12-18
Repository: https://github.com/authsilentcircle-blip/ed-atlas-living-world
Live site: https://authsilentcircle-blip.github.io/ed-atlas-living-world/


## v1.6.0 — 3D simulator view
- New `src/render3d.js` renders the world in real-time 3D with Three.js r170 (vendored in `src/vendor/`, MIT licence, works offline).
- Heightfield terrain (smoothed display copy of elevation) textured with the shaded-relief map and rivers; diorama base; translucent water volume that rises during the Great Flood.
- Instanced trees (seasonal colours, snow), grazers, predators and worker agents; settlements with walls, keep, houses, granaries, workshops, fields, quarries, mines, scaffolding and roads.
- Architecture evolves with tech tiers: huts → medieval → industrial → modern towers → futuristic glowing towers. Spaceflight adds a launch pad with repeating rocket launches; renewable grid adds wind turbines; fusion adds a glowing dome; orbital habitats float above the world; the Dyson swarm orbits the sun.
- Disasters: flood rain, meteor strikes with impact flashes, ash and dark skies; winter snow.
- Camera: drag to orbit, pinch/scroll to zoom, buttons for View reset, Orbit, Capital and Ground. Falls back to the 2D map if WebGL is unavailable.

## Purpose
Durable handoff for every future ATLAS session. Read before coding and update whenever work, decisions, release status, bugs, or next steps change. Never rely on chat history alone.

## Vision and constraints
ATLAS is a free, mobile-first living-world and civilization simulator hosted on GitHub Pages. The user works from Android only and does not want PC/local setup or paid backend services.
- Begin with a healthy Earth-like planet suitable for human life.
- Planet handles ordinary water/hydrology and ecological cycles automatically; drought, rain, wildfire, cold and nutrient interventions are optional player controls.
- Simulation advances while the page is open and running.
- AI steward should persist its chronicle across world cycles; year 100 triggers cycle end/rebirth.
- Prioritize visible humans/settlements, a useful 2D/3D map, mobile performance, reliable saves and working AI controls.
- Be honest about limits: humans are currently aggregate population/settlement models, not individually simulated agents; browser AI is not a cloud process and stops when the page is closed.

## User's standing development instructions
- Take initiative; do not ask for routine approval or repeatedly ask what to do next.
- User explicitly says: do not hold merges/deployments for test runs or test-gating. Merge and deploy directly when the requested change is ready.
- Automatically deploy changes; always provide the direct access link in ATLAS replies.
- Keep this memory file updated every time work state, architecture, release, known issues or next steps change.
- Verify the GitHub Actions deployment status where possible; never describe a queued deployment as already live.
- Never commit API keys or ask the user to paste them into chat. Keys entered in the browser are visible to the device/browser owner; sessionStorage is temporary, not a secure vault.
- Preserve save compatibility and add migrations when save schema changes.

## Architecture
- index.html: app shell and visible version.
- styles.css: responsive styling.
- src/main.js: simulation loop, world lifecycle, AI cadence and rebirth.
- src/world.js: planet/ecology, save/load, year progression and cycle transition.
- src/civilization.js: aggregate population, settlements, discoveries, leader and memory.
- src/render.js: Canvas terrain, ecology, wildlife, settlements and people.
- src/ui.js: controls, Gemini integration and experiment UI.
- src/experiments.js: replicated ecological experiments.
- sw.js: service-worker cache; update cache key when assets change.
- tests/model-smoke.mjs: existing smoke tests (do not make test execution a deployment prerequisite per user's latest instruction).
- package.json: app version/scripts.
- PROJECT_MEMORY.md: durable project handoff.

## Release history
- v1.5.0 (2026-12-21): tech tree extended from 14 to 24 (combustion engines, computing, nuclear power, spaceflight, global renewable grid, artificial intelligence, fusion power = Type I, orbital habitats, asteroid mining, dyson swarm = Type II). Kardashev rating shown in the UI. techReadyYear paces discoveries (~3.7 years each) so Type II lands around year 85 in a fresh world and sooner after a rebirth (kept knowledge shortens the schedule). Orbital habitats and the Dyson swarm cut flood deaths; asteroid mining halves meteor deaths. Tested: seeds 4242/77/1234/9 reach 24 techs before year 100 in every cycle.
- v1.4.0 (2026-12-21): world ends at year 100 (END_YEAR). Disasters never wipe out humanity: at least MIN_SURVIVORS=12 always survive in a refuge. Preparation (food per person, housing) reduces flood and meteor losses. Deaths are tracked by cause (flood/impacts/starvation). startNextWorld starts the next cycle with the survivors (12–60) in one "Survivors' Refuge", keeps half the technologies, and stores civilization.lessons (prepYears grows +5 per cycle up to 40; foodBuffer/shelterBuffer rise for the worst cause). The autonomous leader and the Gemini prompt use those lessons. Tech tree still caps at 14 (electricity); extending it is a possible next step. The Lovable AI backend (project ATLAS Immortal Steward) is unfinished because credits ran out; client wiring for it is not in the repo.
- v0.2: ecosystem simulator, terrain, water, climate, vegetation, wildlife, save/load and PWA.
- v0.3: spatial soil nutrients, detritus and decomposition.
- v0.4: paired controlled experiments.
- v0.5: illustrated terrain renderer.
- v0.6: animated wildlife and seasonal atmosphere.
- v0.7: replicated multi-seed experiments and uncertainty summaries.
- v0.7.1: PWA cache/update fix.
- v0.8: aggregate human civilization, settlements, discoveries and optional Gemini leader.
- v1.0: healthier Earth-like start, automatic hydrology, improved village visibility and Gemini key controls.
- v1.0.1: expanded persistent AI memory chronicle.
- v1.0.2: Android rendering/performance hotfix.
- v1.1.0: immortal AI concept, automatic Gemini attempts every four simulated years, memory carried into year-1 rebirth, model discovery/error handling.
- v1.1.1: fixed Gemini model resource path and API-key header handling; added durable project memory.
- v1.1.2: merged PR #14; prioritized Gemini 3.5 Flash-Lite, removed retired Gemini 2.x fallbacks, removed unsupported sampling config.
- v1.1.3: bypass model-list discovery entirely and call models/gemini-3.5-flash-lite directly; bump app version and service-worker cache to force stale mobile clients to refresh.

## Gemini behavior and security
- Gemini is optional; built-in deterministic leader remains active if no key is supplied or Gemini fails.
- User-entered key is stored in sessionStorage for the current tab, never in Git. Never ask for the key in chat.
- Gemini is attempted automatically every four simulated years while the page is open and advancing; manual decision remains available. Not a background/cloud agent.
- Browser calls go directly to Google's Generative Language API. Restrict the key to that API and monitor quota.
- v1.1.1 fix: preserve full models/... resource path and send key through x-goog-api-key header, not URL query.
- v1.1.2: prefer models/gemini-3.5-flash-lite; Gemini 2.x fallbacks removed; sampling temperature omitted because 3.5 Flash-Lite ignores sampling parameters. GenerateContent retained for compatibility with AI Studio express-mode keys; Interactions API requires a standard project-bound key with the relevant role.
- Test connection sends a real small generateContent request.
- Typical errors: 400 malformed request; 401/403 invalid key, API disabled/restrictions; 404 model/resource unavailable; 429 quota/rate limit; network TypeError connectivity/browser restrictions.
- Never claim the user's key works until user confirms on-device success.

## Save format and limitations
- Current world save format v7; keep older saves readable.
- Simulation and AI run only while the browser page is active; browser throttling may slow/pause it.
- AI memory archive bounded to 10,000 entries and 100 previous-cycle summaries.
- Educational illustrative model, not a scientifically calibrated Earth model.
- Humans are aggregate population and visual settlement groups, not individually tracked people/families/jobs.

## Current state — 2026-12-18
- PR #14 / ATLAS v1.1.2 merged into main as commit 2ac54d12705faff6b7e1845ece7dfdf9df98bef3. PR workflow passed; initial push deployment was cancelled by a newer main-branch run.
- User still received an error naming models/gemini-2.5-flash after v1.1.2. Source inspection showed the app still performed a model-list discovery request before generation; this path could continue returning a stale catalog or the old model through a stale client.
- v1.1.3 fix committed directly to main: remove model-list discovery and call models/gemini-3.5-flash-lite directly; bump index/package version and service-worker cache to atlas-v113 to force refresh.
- First v1.1.3 workflow run failed only because tests/model-smoke.mjs still asserted the removed model-preference array. The ecological/model checks passed; the stale assertion failed before deployment.
- Follow-up commit 1a4290ebc78dd0586283412c816f63e708e61eeb updates the regression test to verify direct Gemini 3.5 Flash-Lite selection, no model-list discovery, no retired Gemini 2.x references, and supported generation config.
- v1.1.3 deployment succeeded in Actions run 50357779622, including both test and deploy jobs. User still reported the same old Gemini 2.5 message after that deployment, indicating the phone may still be executing stale cached JavaScript or another stale tab/PWA client.
- v1.1.4 changes are committed directly to main: SW cache atlas-v114, network-first/no-store JavaScript module fetches, service-worker registration with updateViaCache:none plus reg.update(), visible v1.1.4 label, and clearer error text naming the exact 3.5 Flash-Lite endpoint.
- Verify the newest v1.1.4 Actions deployment before asking the user to reopen. If exact 2.5 error persists after the visible app label says v1.1.4, investigate whether another source/app tab is producing the error; current src/ui.js contains no Gemini 2.5 request path.
- After deployment user should fully close old ATLAS tab and reopen the live URL; enter key again if needed and test. If 404 persists, capture exact new error; never request the key.
- Next: verify v1.1.3 deployment, then continue proactive ATLAS development.


## ATLAS v1.2.0 — medieval settlements and mobile rendering
- User supplied a medieval walled-village reference and asked for visible development plus less lag.
- Terrain raster now renders once at native 90x59 simulation resolution and is upscaled once, replacing repeated 2x interpolation work.
- Vegetation marks are sparse and clustered; wildlife visuals capped at 190 grazer and 34 predator sprites.
- Civilization overlay redesigned with larger walled medieval towns, gates, corner towers, central keep, isometric houses, crop plots, windmill and small animated groups of people; roads connect settlements.
- This is a rendering/visual improvement. The underlying civilization remains an aggregate model; deeper construction, production chains and individual agents are future work.
- v1.2.0 source pushed directly to main; verify Actions deployment before calling it live.
- Deployment of v1.2.0 later confirmed successful in GitHub Actions.

## ATLAS v1.3.0 — production chains, worker crews, terrain fix (2026-12-18)
- New module src/economy.js: per-settlement stockpiles (food, wood, stone, ore, planks, tools) and production chains. Fields -> food -> people; forest -> wood -> planks -> buildings; quarry -> stone -> tools/buildings; mine -> ore -> iron tools (needs metallurgy + smithy); winter burns firewood.
- Buildings are constructed by builders from planks/stone over several seasons: house (+6 beds), granary (food cap), workshop (planks/tools output), smithy. Housing now follows built houses; tools multiply gathering yield.
- Agent-level simulation: each settlement has a capped set of worker-crew agents (farmers, woodcutters, quarriers, miners, crafters, builders). Labour is reassigned from settlement needs each season; agents walk between home and work-site nodes on the map; forest nodes deplete and move.
- Economy runs every seasonal step (also during apocalypse survival). Old saves initialize economy lazily via ensureEconomy; save version unchanged.
- UI: new "Production chains" panel with settlement selector, stock bars with needs, crew counts, buildings and current construction project. Map shows fields, forest, quarry, mine, scaffolding and moving workers (interpolated between steps).
- Live-build fixes: (1) the most visible rendering problem was the blocky 90x59 terrain mosaic from v1.2.0; terrain is now bilinearly sampled at 2x with smooth coastlines, using an optimized numeric loop (~3.7 ms per redraw in headless Chromium, cached per simulation tick). (2) Play button label/aria state now matches whether the simulation is running (it previously said "Start simulation" while running). The remaining console 404 is just /favicon.ico.
- Tests: tests/model-smoke.mjs now checks production, construction, agent bounds, determinism and save/reload of crews.
- Known limitations / next: economy balance still rough in some seeds (populations grow somewhat larger than v1.2); trade between settlements along roads, per-agent needs/age, and AI leader awareness of stockpiles are natural next steps.

