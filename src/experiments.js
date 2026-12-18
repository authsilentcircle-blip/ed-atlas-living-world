// ATLAS v0.4+ — reproducible paired and replicated experiments.
import { createWorld, stepYear, getStats, triggerEvent } from "./world.js";

export const EXPERIMENTS = Object.freeze({
  drought:"Drought", rain:"Rainstorm", fire:"Wildfire", cold:"Cold snap",
  fertilize:"Nutrient pulse", runoff:"Nutrient runoff"
});

export const EXPERIMENT_METRICS = Object.freeze([
  "plants", "grazers", "predators", "water", "nutrients", "detritus"
]);

const metrics = EXPERIMENT_METRICS;

export function runPairedExperiment({seed=1234,years=20,treatment="fertilize",params={}}={}) {
  if (!Object.hasOwn(EXPERIMENTS, treatment)) {
    throw new RangeError("Unknown experiment treatment: " + treatment);
  }
  const duration = Math.max(1, Math.min(100, Math.floor(Number(years) || 1)));
  const baseline = createWorld(seed, params);
  const treated = createWorld(seed, params);
  triggerEvent(treated, treatment);

  const snapshot = world => {
    const stats = getStats(world);
    return Object.fromEntries(metrics.map(key => [key, stats[key]]));
  };

  const series = [{year:1, baseline:snapshot(baseline), treated:snapshot(treated)}];
  for (let year = 1; year <= duration; year++) {
    for (let season = 0; season < 4; season++) {
      stepYear(baseline);
      stepYear(treated);
    }
    series.push({year:year + 1, baseline:snapshot(baseline), treated:snapshot(treated)});
  }

  const baselineFinal = snapshot(baseline);
  const treatedFinal = snapshot(treated);
  const comparison = Object.fromEntries(metrics.map(key => {
    const difference = treatedFinal[key] - baselineFinal[key];
    return [key, {
      baseline:baselineFinal[key],
      treated:treatedFinal[key],
      difference,
      percent:Math.abs(baselineFinal[key]) > 1e-12
        ? difference / baselineFinal[key] * 100 : null
    }];
  }));

  return {
    seed, years:duration, treatment, treatmentLabel:EXPERIMENTS[treatment],
    params:{...baseline.params}, series, baselineFinal, treatedFinal, comparison
  };
}

const T_CRITICAL_95 = [
  0, 0, 0, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306,
  2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120,
  2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064,
  2.060, 2.056, 2.052, 2.048, 2.045
];

function tCritical95(sampleSize) {
  if (sampleSize <= 30) return T_CRITICAL_95[sampleSize] || 2.045;
  // Cornish-Fisher expansion around the normal 97.5th percentile.
  const df = sampleSize - 1, z = 1.959963984540054;
  return z + (z ** 3 + z) / (4 * df)
    + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2)
    + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sampleSD(values, average) {
  if (values.length < 2) return 0;
  const squared = values.reduce((sum, value) => sum + (value - average) ** 2, 0);
  return Math.sqrt(squared / (values.length - 1));
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Runs independent seeded worlds, pairing the treated and baseline run within
 * each replicate. Yields between replicates so browser UIs can update progress.
 */
export async function runReplicatedExperiment({
  seed=1234, years=20, treatment="fertilize", params={}, replicates=10,
  onProgress=()=>{}
}={}) {
  if (!Object.hasOwn(EXPERIMENTS, treatment)) {
    throw new RangeError("Unknown experiment treatment: " + treatment);
  }
  const duration = Math.max(1, Math.min(100, Math.floor(Number(years) || 1)));
  const count = Math.max(3, Math.min(30, Math.floor(Number(replicates) || 3)));
  const baseSeed = (Number(seed) >>> 0) || 1;
  const results = [];

  for (let index = 0; index < count; index++) {
    const replicateSeed = ((baseSeed + Math.imul(index + 1, 0x9e3779b9)) >>> 0) || (index + 1);
    const paired = runPairedExperiment({
      seed:replicateSeed, years:duration, treatment, params:{...params}
    });
    results.push({
      seed:replicateSeed,
      metrics:Object.fromEntries(metrics.map(key => [key, {
        baseline:paired.comparison[key].baseline,
        treated:paired.comparison[key].treated,
        difference:paired.comparison[key].difference
      }]))
    });
    onProgress(index + 1, count);
    if (index + 1 < count) await new Promise(resolve => setTimeout(resolve, 0));
  }

  const summary = Object.fromEntries(metrics.map(key => {
    const baselineValues = results.map(result => result.metrics[key].baseline);
    const treatedValues = results.map(result => result.metrics[key].treated);
    const differences = results.map(result => result.metrics[key].difference);
    const baselineMean = mean(baselineValues);
    const treatedMean = mean(treatedValues);
    const meanDifference = mean(differences);
    const sdDifference = sampleSD(differences, meanDifference);
    const margin = tCritical95(count) * sdDifference / Math.sqrt(count);
    return [key, {
      baselineMean, treatedMean, meanDifference, medianDifference:median(differences),
      sdDifference, ciLow:meanDifference - margin, ciHigh:meanDifference + margin,
      percent:Math.abs(baselineMean) > 1e-12
        ? meanDifference / baselineMean * 100 : null
    }];
  }));

  return {
    seed:baseSeed, years:duration, replicates:count, treatment,
    treatmentLabel:EXPERIMENTS[treatment], summary, results
  };
}
