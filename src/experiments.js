// ATLAS v0.4 — reproducible paired experiments.
import { createWorld, stepYear, getStats, triggerEvent } from "./world.js";
export const EXPERIMENTS = Object.freeze({drought:"Drought",rain:"Rainstorm",fire:"Wildfire",cold:"Cold snap",fertilize:"Nutrient pulse",runoff:"Nutrient runoff"});
const metrics=["plants","grazers","predators","water","nutrients","detritus"];
export function runPairedExperiment({seed=1234,years=20,treatment="fertilize",params={}}={}) {
  if(!Object.hasOwn(EXPERIMENTS,treatment)) throw new RangeError("Unknown experiment treatment: "+treatment);
  const duration=Math.max(1,Math.min(100,Math.floor(Number(years)||1)));
  const baseline=createWorld(seed,params), treated=createWorld(seed,params);
  triggerEvent(treated,treatment);
  const snapshot=world=>{const s=getStats(world);return Object.fromEntries(metrics.map(k=>[k,s[k]]));};
  const series=[{year:1,baseline:snapshot(baseline),treated:snapshot(treated)}];
  for(let y=1;y<=duration;y++){
    for(let season=0;season<4;season++){stepYear(baseline);stepYear(treated);}
    series.push({year:y+1,baseline:snapshot(baseline),treated:snapshot(treated)});
  }
  const baselineFinal=snapshot(baseline),treatedFinal=snapshot(treated);
  const comparison=Object.fromEntries(metrics.map(k=>{
    const difference=treatedFinal[k]-baselineFinal[k];
    return [k,{baseline:baselineFinal[k],treated:treatedFinal[k],difference,percent:Math.abs(baselineFinal[k])>1e-12?difference/baselineFinal[k]*100:null}];
  }));
  return {seed,years:duration,treatment,treatmentLabel:EXPERIMENTS[treatment],params:{...baseline.params},series,baselineFinal,treatedFinal,comparison};
}
