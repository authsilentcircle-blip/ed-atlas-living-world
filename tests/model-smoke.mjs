// Run with: npm test
import assert from "node:assert/strict";
import {
  createWorld, stepYear, getStats, triggerEvent, saveWorld, loadWorld, startNextWorld, MIN_SURVIVORS
} from "../src/world.js";
import { runPairedExperiment, runReplicatedExperiment } from "../src/experiments.js";
import { civilizationStats, applyLeaderDirective, leaderContext, technologies, kardashev } from "../src/civilization.js";

const first = createWorld(1234);
const second = createWorld(1234);
assert.equal(first.plants.length, 90 * 59);
assert.deepEqual(Array.from(first.plants), Array.from(second.plants),
  "same seed reproduces initial vegetation");
assert.deepEqual(Array.from(first.soilNutrients), Array.from(second.soilNutrients),
  "same seed reproduces initial nutrient stores");

const baseline = getStats(first);
assert.equal(first.params.rainfall, 72, "new worlds use Earth-like rainfall by default");
assert.equal(first.params.temperature, 16, "new worlds use a temperate baseline");
assert.equal(first.params.fertility, 82, "new worlds begin with fertile soils");
assert.ok(getStats(first).water > .1, "initial world has accessible natural surface water");
assert.ok(getStats(first).plants > .1, "initial world begins with abundant vegetation");
assert.ok(first.civilization && first.civilization.settlements.length >= 1, "new worlds initialize human settlements");
assert.ok(civilizationStats(first.civilization).population >= 65, "settlements begin with visible, established human populations");
assert.ok(civilizationStats(first.civilization).population > 0, "initial human population exists");
for (let i = 0; i < 12; i++) stepYear(first);
const after = getStats(first);
assert.equal(first.year, 4, "12 seasonal steps advance three years from year 1");
for (const key of ["plants", "grazers", "predators", "water", "nutrients", "detritus"]) {
  assert.ok(Number.isFinite(after[key]) && after[key] >= 0, key + " remains finite and nonnegative");
}
assert.ok(Number.isFinite(civilizationStats(first.civilization).population), "human population remains finite");
assert.notEqual(after.nutrients, baseline.nutrients,
  "soil nutrient pools change as uptake and decomposition occur");

const beforePulse = getStats(first).nutrients;
triggerEvent(first, "fertilize");
assert.ok(getStats(first).nutrients > beforePulse, "nutrient pulse raises soil nutrient index");
const beforeRunoff = getStats(first).nutrients;
triggerEvent(first, "runoff");
assert.ok(getStats(first).nutrients < beforeRunoff, "runoff lowers soil nutrient index");

// Persistence round-trip includes the two new pools.
let stored = null;
globalThis.localStorage = {
  setItem(_key, value) { stored = value; },
  getItem() { return stored; }
};
saveWorld(first);
const restored = loadWorld();
assert.ok(restored, "v0.3 save can be loaded");
assert.deepEqual(Array.from(restored.soilNutrients), Array.from(first.soilNutrients));
assert.deepEqual(Array.from(restored.detritus), Array.from(first.detritus));

// Legacy v0.2 saves remain loadable and receive initialized nutrient pools.
const legacy = JSON.parse(stored);
legacy.version = 2;
delete legacy.arrays.soilNutrients;
delete legacy.arrays.detritus;
stored = JSON.stringify(legacy);
const migrated = loadWorld();
assert.ok(migrated, "v0.2 save migrates");
assert.equal(migrated.soilNutrients.length, first.plants.length);
assert.equal(migrated.detritus.length, first.plants.length);
assert.ok(getStats(migrated).nutrients > 0);
assert.equal(migrated.params.rainfall, 72, "older saves migrate to the stable Earth-like climate");


// AI leader actions are constrained to explicit in-game interventions.
const context = leaderContext(first);
assert.equal(context.year, first.year);
assert.ok(context.memory.archiveEntries>=1,"AI context includes the persistent archive size");
assert.ok(context.memory.recentDecisions.length>=1,"AI context includes previous autonomous decisions");
assert.ok(Array.isArray(context.memory.majorEvents),"AI context includes remembered world events");
assert.equal(applyLeaderDirective(first, { action: "store_food", policy: "food-first", reason: "Prepare for winter." }), true);
assert.equal(first.civilization.leader.policy, "food-first");
assert.equal(applyLeaderDirective(first, { action: "arbitrary_code" }), false);

// Paired experiments use identical initial worlds and are reproducible.
const experimentA = runPairedExperiment({ seed: 9876, years: 8, treatment: "fertilize" });
const experimentB = runPairedExperiment({ seed: 9876, years: 8, treatment: "fertilize" });
assert.equal(experimentA.series.length, 9, "one initial point plus each simulated year");
assert.deepEqual(experimentA, experimentB, "same seed and treatment reproduce the same experiment");
assert.ok(experimentA.series[0].treated.nutrients > experimentA.series[0].baseline.nutrients,
  "treatment is applied only to the treatment arm at the start");
for (const key of ["plants", "grazers", "predators", "water", "nutrients", "detritus"]) {
  assert.ok(Number.isFinite(experimentA.comparison[key].difference), key + " comparison is finite");
}
assert.throws(() => runPairedExperiment({ treatment: "unknown" }), RangeError);
assert.equal(runPairedExperiment({ years: 0 }).years, 1, "duration is bounded to at least one year");
assert.equal(runPairedExperiment({ years: 500 }).years, 100, "duration is bounded to 100 years");




// Multi-seed paired studies use independent reproducible seeds and summarize
// within-seed treatment effects rather than comparing unrelated world means.
const progress = [];
const replicatedA = await runReplicatedExperiment({
  seed: 2468, years: 2, treatment: "fertilize", replicates: 5,
  onProgress(done, total) { progress.push([done, total]); }
});
const replicatedB = await runReplicatedExperiment({
  seed: 2468, years: 2, treatment: "fertilize", replicates: 5
});
assert.deepEqual(replicatedA, replicatedB,
  "multi-seed study is exactly reproducible from the same base seed and settings");
assert.equal(replicatedA.results.length, 5);
assert.equal(new Set(replicatedA.results.map(result => result.seed)).size, 5,
  "each replicate uses a distinct deterministic seed");
assert.deepEqual(progress, [[1,5],[2,5],[3,5],[4,5],[5,5]],
  "progress callback is invoked once per completed replicate");
for (const key of ["plants","grazers","predators","water","nutrients","detritus"]) {
  const summary = replicatedA.summary[key];
  for (const value of ["baselineMean","treatedMean","meanDifference","medianDifference",
    "sdDifference","ciLow","ciHigh"]) {
    assert.ok(Number.isFinite(summary[value]), key + " " + value + " is finite");
  }
  assert.ok(summary.sdDifference >= 0);
  assert.ok(summary.ciLow <= summary.meanDifference && summary.meanDifference <= summary.ciHigh,
    key + " interval contains its estimated mean effect");
  assert.ok(summary.ciLow <= summary.ciHigh);
}
await assert.rejects(
  runReplicatedExperiment({ treatment: "unknown", replicates: 3 }),
  RangeError,
  "unknown replicated treatment is rejected"
);
const boundedReplicates = await runReplicatedExperiment({
  seed: 9, years: 1, treatment: "rain", replicates: 2
});
assert.equal(boundedReplicates.replicates, 3,
  "replicate count is bounded to a minimum of three");

console.log("ATLAS model, paired-experiment and multi-seed replication tests passed", { baseline, after, replicates: replicatedA.replicates });

const apocalypse=createWorld(777);
apocalypse.year=99;apocalypse.season=3;
stepYear(apocalypse);
assert.equal(apocalypse.year,100,"world calendar reaches the year 100");
assert.ok(apocalypse.apocalypse?.active,"Great Flood begins at year 100");
assert.ok(apocalypse.civilization.memory.length>0,"civilization memory records the catastrophe");
for(let i=0;i<12;i++)stepYear(apocalypse);
assert.equal(apocalypse.year,100,"calendar never advances beyond 100");
assert.ok(apocalypse.apocalypse.turns>0,"post-end survival continues in turns");
assert.ok(Number.isFinite(apocalypse.civilization.population),"survivor population remains finite");
// v1.4: humanity is never wiped out, and the next cycle starts from the survivors with lessons.
for(let i=0;i<60;i++)stepYear(apocalypse);
assert.ok(apocalypse.civilization.population>=MIN_SURVIVORS,"a survivor band always remains after the disasters");
const rebornCycle=startNextWorld(apocalypse);
assert.equal(rebornCycle.civilization.settlements.length,1,"survivors rebuild from a single refuge");
assert.ok(rebornCycle.civilization.population>=MIN_SURVIVORS&&rebornCycle.civilization.population<=60,"next world starts with few people");
assert.ok(rebornCycle.civilization.lessons&&rebornCycle.civilization.lessons.prepYears>10,"leader prepares earlier after a catastrophe");
assert.ok(rebornCycle.civilization.lessons.notes.length===1,"lesson from the last world is recorded");
const reborn2=startNextWorld({...rebornCycle,apocalypse:{causes:{flood:1,impacts:0,starvation:50},turns:48}});
assert.ok(reborn2.civilization.lessons.foodBuffer>rebornCycle.civilization.lessons.foodBuffer,"starvation teaches bigger food stores");
assert.ok(reborn2.legacyArchive.length===2,"world archive keeps every past cycle");
const postSave=saveWorld(apocalypse);
assert.equal(JSON.parse(stored).version,7,"new saves use v1.1 persistence format");
const postLoad=loadWorld();
assert.ok(postLoad.apocalypse?.active,"apocalypse state survives save and reload");
assert.ok(postLoad.civilization.memory.length>0,"leader memory survives save and reload");

// A healthy starting habitat should sustain humans without manual irrigation controls.
const habitat = createWorld(5512);
for(let i=0;i<80;i++) stepYear(habitat);
assert.ok(habitat.civilization.population>0,"human communities survive the first 20 years in the default healthy habitat");
assert.ok(habitat.civilization.memory.length>=20,"the autonomous leader records yearly decisions");

const reborn=startNextWorld(apocalypse);
assert.equal(reborn.year,1,"completed world cycles restart at year one");
assert.ok(reborn.legacyArchive.length>=1,"archive records the previous world");
assert.ok(reborn.civilization.memory.length>=apocalypse.civilization.memory.length,"immortal AI carries prior memory");
assert.equal(reborn.civilization.leader.title,"Immortal Steward","AI steward persists across cycles");

// Gemini model policy regression: call the current model directly and never
// consult a model catalog that may return stale/retired model names.
const geminiUi = await (await import("node:fs/promises")).readFile(new URL("../src/ui.js", import.meta.url), "utf8");
assert.match(geminiUi, /return "models\/gemini-3\.5-flash-lite"/,
  "Gemini 3.5 Flash-Lite is called directly");
assert.doesNotMatch(geminiUi, /generativelanguage\.googleapis\.com\/v1beta\/models\?/,
  "model-list discovery is disabled");
assert.doesNotMatch(geminiUi, /gemini-2\.[05]-flash/,
  "retired Gemini 2.x models are not referenced");
assert.match(geminiUi, /generationConfig: \{ maxOutputTokens \}/,
  "3.5 Flash-Lite request omits unsupported sampling parameters");

// v1.3 settlement economy: crews gather, craft and build, and saves keep it.
{
  const { economySummary, ROLES } = await import("../src/economy.js");
  const eco = createWorld(4321);
  const s0 = eco.civilization.settlements[0];
  assert.ok(s0.stock && s0.agents.length >= 3 && s0.nodes.field && s0.nodes.forest, "settlements start with stockpiles, crews and work sites");
  const startHouses = s0.buildings.house;
  for (let i = 0; i < 160; i++) stepYear(eco);
  const s1 = eco.civilization.settlements[0];
  for (const key of ["food", "wood", "planks"]) assert.ok(s1.produced[key] > 0, key + " is produced through the economy");
  assert.ok(s1.buildings.house > startHouses, "builders complete new houses from planks and stone");
  assert.ok(s1.housing >= s1.buildings.house * 6 * .7, "housing follows constructed houses");
  for (const a of s1.agents) {
    assert.ok(ROLES.includes(a.role), "agent role is valid");
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && a.x >= 0 && a.x < 90 && a.y >= 0 && a.y < 59, "agent stays on the map");
  }
  const summary = economySummary(s1);
  for (const v of Object.values(summary.stock)) assert.ok(Number.isFinite(v) && v >= 0, "stockpiles stay finite and nonnegative");
  const again = createWorld(4321);
  for (let i = 0; i < 160; i++) stepYear(again);
  assert.deepEqual(economySummary(again.civilization.settlements[0]), summary, "economy is reproducible from the same seed");
  saveWorld(eco);
  const reloaded = loadWorld();
  assert.equal(reloaded.civilization.settlements[0].agents.length, s1.agents.length, "worker crews survive save and reload");
  stepYear(reloaded);
  console.log("ATLAS v1.3 economy tests passed", summary);
}

// v1.5: the tech tree reaches a Kardashev Type II civilization before the year-100 end.
{
  const race=createWorld(4242);
  while(race.year<100)stepYear(race);
  assert.equal(technologies.length,24,"tech tree runs to the Dyson swarm");
  assert.equal(race.civilization.technology,24,"civilization reaches Type II before year 100");
  assert.equal(kardashev(race.civilization.technology),2,"Kardashev rating reaches 2");
  assert.ok(race.civilization.population>=MIN_SURVIVORS,"people survive the end");
  console.log("ATLAS v1.5 Type II tests passed",{tech:race.civilization.technology,population:race.civilization.population});
}
