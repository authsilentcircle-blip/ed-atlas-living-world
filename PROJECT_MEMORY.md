# ATLAS Project Memory

Last updated: 2026-12-18
Repository: https://github.com/authsilentcircle-blip/ed-atlas-living-world
Live site: https://authsilentcircle-blip.github.io/ed-atlas-living-world/

## Purpose
This is the durable handoff document for future ATLAS development sessions. Read it before changing code. Update it in the same pull request whenever architecture, behavior, release status, known bugs, or priorities change. Do not rely on chat history alone.

## Vision and non-negotiable goals
ATLAS is a free, mobile-first living-world and civilization simulator, hosted on GitHub Pages and usable from an Android phone without a PC, local setup, or paid backend.
- Start with a healthy, temperate, Earth-like habitat where humans can establish and thrive.
- Let the planet manage ordinary water/hydrology, fertility and ecological cycles automatically. Drought, rain, wildfire, cold and nutrient interventions remain optional player-triggered events.
- Ecology and civilization progress while the page is open and running.
- The AI steward is intended to persist across world cycles, learn from previous cycles and retain a durable chronicle through world rebirth.
- The design centers on a year-3000 end-of-cycle event and rebirth.
- Prefer static hosting, zero-dependency native JavaScript ES modules and Canvas unless measured needs justify a framework/backend.
- Prioritize Android performance, visible humans/settlements, reliable saves and clear status/error messages.
- Do not claim individual human-agent simulation or a continuously running cloud AI. Humans are currently aggregate population/settlement models; Gemini runs only while the app is open.

## Development and deployment rules
1. Read this file and inspect current source before changes.
2. Preserve save compatibility; add migrations/tests when save schema changes.
3. Never commit API keys, put them in docs/examples, or ask the user to paste them into chat. Browser-side keys are visible to the device/browser owner; session storage is temporary, not a secure vault.
4. Make focused feature branches and pull requests.
5. Run automated tests and fix failures before merging.
6. The user explicitly authorized automatic merge and deployment of ATLAS changes when tests pass. Do not ask for routine deployment confirmation.
7. Verify main-branch GitHub Pages deployment succeeds before claiming a release is live.
8. Update this file with release notes, limitations, current bugs and next steps.

## Architecture
- index.html: app structure and visible version label.
- styles.css: responsive visual design.
- src/main.js: world lifecycle, simulation loop, automatic AI cadence and world-cycle transition.
- src/world.js: procedural world, ecological rules, save/load, year progression and rebirth.
- src/civilization.js: aggregate human population, settlements, technology, discoveries, leader state, memory and constrained actions.
- src/render.js: Canvas terrain, ecology, wildlife and settlement/person visualizations.
- src/ui.js: UI, Gemini integration, leader controls and experiment display.
- src/experiments.js: paired and replicated ecological experiments.
- sw.js: offline cache and update behavior; bump cache name whenever deployed assets change.
- tests/model-smoke.mjs: deterministic model and save/migration smoke tests.
- package.json: release version and test script.
- PROJECT_MEMORY.md: durable project handoff and release history.

## Release history
- v0.2: initial ecosystem simulator, terrain, water, climate, vegetation, wildlife, save/load and PWA.
- v0.3: spatial soil nutrients, detritus and decomposition cycle.
- v0.4: paired controlled experiments.
- v0.5: illustrated terrain renderer.
- v0.6: animated wildlife and seasonal atmosphere.
- v0.7: replicated multi-seed experiments with uncertainty summaries.
- v0.7.1: PWA update/cache fix.
- v0.8: aggregate human civilization, settlements, discoveries and optional Gemini leader.
- v1.0: healthier Earth-like start, automatic hydrology, improved village visibility and Gemini key controls.
- v1.0.1: expanded persistent AI memory chronicle.
- v1.0.2: Android rendering/performance hotfix.
- v1.1.0: immortal AI concept, automatic Gemini decision attempts every four simulated years, memory carried into year-1 rebirth, Gemini model discovery/error handling.
- v1.1.1: corrected Gemini model resource path and API-key header handling; added durable project memory.
- v1.1.2 (in progress): prioritize Gemini 3.5 Flash-Lite, remove retired Gemini 2.x fallbacks, and align request settings with the 3.5 Flash-Lite API.

## Gemini behavior and security
- Gemini is optional. Built-in deterministic survival decisions remain active if no key is supplied or Gemini fails.
- User enters their key in the app; it is stored in sessionStorage for the current tab, not GitHub. Never ask for the key in chat.
- Gemini is attempted automatically every four simulated years while the page is open and the simulation advances. Manual decision is also available. It is not a cloud/background process and cannot run while the page is closed.
- Browser requests go directly to Google's Generative Language API. A browser-side key is not secret from the device/browser owner. Restrict it to the Generative Language API and monitor quota.
- Defect found during v1.1.1 work: model discovery returned a resource name such as models/gemini-..., but code stripped the required models/ prefix before calling generateContent. That can make valid keys fail. The fix preserves Google's full resource name and sends the key in the x-goog-api-key header rather than the URL query string.
- Test connection performs a real small generateContent request, not just a key-format check.
- Typical errors: 400 malformed request; 401/403 invalid key, API disabled or restrictions; 404 invalid model/resource path; 429 quota/rate limit; network TypeError indicates connectivity/browser restrictions.
- Never claim the user's key works until they successfully test it on their device.

## Save and model limitations
- Current world save format is v7; keep older saves readable.
- Simulation and AI run only while the browser page is active. Background browser throttling may slow or pause it.
- World-cycle memory is bounded; code carries up to 10,000 AI memory entries and up to 100 previous-cycle summaries.
- This is an educational illustrative model, not a scientifically calibrated Earth model.
- People are aggregate population and visual settlement groups, not individually tracked lives/families/jobs.

## Current work and next steps
- Gemini API key reported 404 because discovery prioritized retired gemini-2.5-flash. v1.1.2 changes priority to gemini-3.5-flash-lite and removes Gemini 2.x fallback; user must retest on-device.
- PR #12 fixed the stale header version label and was merged after its test passed; the combined v1.1.1 release aligns visible label, package version and service-worker cache.
- After deployment, user should reopen/reload the site, enter the key again if needed, and tap Test connection. If it still fails, request only the exact status/error text, never the key.
- Next priorities: add isolated tests for Gemini endpoint construction and error classification; keep mobile rendering responsive; evolve human simulation only when performance permits.
