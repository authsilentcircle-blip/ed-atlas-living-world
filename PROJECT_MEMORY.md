# ATLAS Project Memory

Last updated: 2026-12-18
Repository: https://github.com/authsilentcircle-blip/ed-atlas-living-world
Live site: https://authsilentcircle-blip.github.io/ed-atlas-living-world/

## Purpose
Durable handoff for every future ATLAS session. Read before coding and update whenever work, decisions, release status, bugs, or next steps change. Never rely on chat history alone.

## Vision and constraints
ATLAS is a free, mobile-first living-world and civilization simulator hosted on GitHub Pages. The user works from Android only and does not want PC/local setup or paid backend services.
- Begin with a healthy Earth-like planet suitable for human life.
- Planet handles ordinary water/hydrology and ecological cycles automatically; drought, rain, wildfire, cold and nutrient interventions are optional player controls.
- Simulation advances while the page is open and running.
- AI steward should persist its chronicle across world cycles; year 3000 triggers cycle end/rebirth.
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
- v1.1.2: merged PR #14; prioritize Gemini 3.5 Flash-Lite, remove retired Gemini 2.x fallbacks, remove unsupported sampling config, bump visible/package version and PWA cache.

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
- PR #14 (ATLAS 1.1.2 — Prefer Gemini 3.5 Flash-Lite) merged successfully into main.
- Merge commit: 2ac54d12705faff6b7e1845ece7dfdf9df98bef3.
- GitHub Actions deployment run: 50356520120, triggered by push to main, currently queued at last check. Do not claim live until this run completes successfully.
- PR workflow run 50356335636 completed successfully, but user does not want test gating; deployment is independent.
- After deployment: user should reopen/reload the site on Android; re-enter API key if sessionStorage was cleared; tap Test connection. If it still fails, ask for exact error text only, never the key.
- Current reported issue addressed: 404 from retired gemini-2.5-flash. User must retest the new model on-device.
- Next: verify deployment run 50356520120, then continue improving ATLAS proactively. Keep this file current with each meaningful change.
