// Run with: node tests/model-smoke.mjs
import assert from "node:assert/strict";
import {createWorld,stepYear,getStats,triggerEvent} from "../src/world.js";
const a=createWorld(1234),b=createWorld(1234);
assert.equal(a.plants.length,90*59);
assert.deepEqual(Array.from(a.plants),Array.from(b.plants),"same seed should reproduce initial plants");
const before=getStats(a);for(let i=0;i<12;i++)stepYear(a);const after=getStats(a);
assert.equal(a.year,4,"12 seasonal steps advance three years from year 1");
for(const key of ["plants","grazers","predators","water"])assert.ok(Number.isFinite(after[key])&&after[key]>=0, key+" remains finite and nonnegative");
triggerEvent(a,"drought");assert.ok(a.params.rainfall<=55);
console.log("ATLAS smoke tests passed",{before,after});