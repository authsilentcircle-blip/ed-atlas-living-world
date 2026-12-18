// Run with: npm test
import assert from "node:assert/strict";
import {
  createWorld, stepYear, getStats, triggerEvent, saveWorld, loadWorld
} from "../src/world.js";
import { runPairedExperiment } from "../src/experiments.js";

const first = createWorld(1234);
const second = createWorld(1234);
assert.equal(first.plants.length, 90 * 59);
assert.deepEqual(Array.from(first.plants), Array.from(second.plants),
  "same seed reproduces initial vegetation");
assert.deepEqual(Array.from(first.soilNutrients), Array.from(second.soilNutrients),
  "same seed reproduces initial nutrient stores");

const baseline = getStats(first);
for (let i = 0; i < 12; i++) stepYear(first);
const after = getStats(first);
assert.equal(first.year, 4, "12 seasonal steps advance three years from year 1");
for (const key of ["plants", "grazers", "predators", "water", "nutrients", "detritus"]) {
  assert.ok(Number.isFinite(after[key]) && after[key] >= 0, key + " remains finite and nonnegative");
}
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

console.log("ATLAS v0.4 model and paired-experiment tests passed", { baseline, after });
