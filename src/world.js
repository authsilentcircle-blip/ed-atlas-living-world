import { createCivilization, stepCivilization, rememberWorldEvent, autonomousLeader } from "./civilization.js";
import { stepSettlementLife } from "./economy.js";
// ATLAS v0.8 — spatial ecosystem + human civilization model with an explicit, simplified soil nutrient cycle.
// All rates are illustrative teaching parameters, not calibrated Earth-system constants.
export const CONFIG = Object.freeze({
  width: 90, height: 59, historyLimit: 180,
  initialPlants: 0.66, initialGrazers: 0.052, initialPredators: 0.013
});
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
// v1.4: the world ends at END_YEAR, but humanity is never wiped out — a refuge band always survives.
export const END_YEAR = 100, MIN_SURVIVORS = 12;
function protectSurvivors(world){
 const c=world.civilization,a=world.apocalypse;if(!c||!c.settlements.length)return;
 let total=c.settlements.reduce((n,s)=>n+s.population,0);
 if(total>=MIN_SURVIVORS)return;
 const refuge=c.settlements.slice().sort((x,y)=>(y.housing+y.food)-(x.housing+x.food))[0];
 const saved=MIN_SURVIVORS-total;refuge.population+=saved;refuge.food=Math.max(refuge.food,MIN_SURVIVORS*1.5);
 if(a){a.casualties=Math.max(0,a.casualties-saved);if(!a.refugeLogged){a.refugeLogged=true;const msg="A small band of survivors endures in "+refuge.name+". Humanity will rebuild.";logEvent(world,msg);rememberWorldEvent(world,msg);}}
 c.population=c.settlements.reduce((n,s)=>n+s.population,0);
}

function mulberry32(seed) {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function createWorld(seed = (Date.now() >>> 0), params = {}) {
  const rng = mulberry32(seed), w = CONFIG.width, h = CONFIG.height, n = w * h;
  const elevation = new Float32Array(n), water = new Float32Array(n);
  const fertility = new Float32Array(n), soilNutrients = new Float32Array(n);
  const detritus = new Float32Array(n), plants = new Float32Array(n);
  const grazers = new Float32Array(n), predators = new Float32Array(n);

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, nx = x / w, ny = y / h;
    const ridge = Math.sin(nx * 8.1 + Math.cos(ny * 5)) * .12
      + Math.cos(ny * 9 + nx * 3) * .1;
    const coast = Math.min(nx, 1 - nx, ny, 1 - ny);
    elevation[i] = clamp(.34 + coast * .85 + ridge + rng() * .18);
    water[i] = elevation[i] < .43 ? clamp(.78 + rng() * .18) : clamp((.64 - elevation[i]) * 1.6 + .08 + rng() * .08);
    fertility[i] = clamp(.45 + rng() * .35 + (1 - elevation[i]) * .1);
    soilNutrients[i] = elevation[i] < .43 ? 0 : .62 + rng() * .48;
    detritus[i] = elevation[i] < .43 ? 0 : .035 + rng() * .045;
    plants[i] = elevation[i] < .43 ? 0
      : CONFIG.initialPlants * (.72 + rng() * .42) * fertility[i];
  }

  const world = {
    seed, year: 1, season: 0, tick: 0,
    params: { rainfall: 72, temperature: 16, fertility: 82, ...params },
    elevation, water, fertility, soilNutrients, detritus, plants, grazers, predators,
    rng, history: [], events: [], running: false, pressure: 0, civilization: null, apocalypse: null, legacyArchive: []
  };
  scatter(world, grazers, Math.floor(n * CONFIG.initialGrazers), .75);
  scatter(world, predators, Math.floor(n * CONFIG.initialPredators), .55);
  world.civilization = createCivilization(world);
  recordHistory(world);
  return world;
}

function scatter(world, field, count, amount) {
  for (let k = 0; k < count; k++) {
    const i = Math.floor(world.rng() * field.length);
    if (world.elevation[i] > .43) field[i] += amount * (.5 + world.rng());
  }
}

function neighbours(i, width, height) {
  const x = i % width, y = (i / width) | 0, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const xx = x + dx, yy = y + dy;
    if ((dx || dy) && xx >= 0 && xx < width && yy >= 0 && yy < height) {
      out.push(yy * width + xx);
    }
  }
  return out;
}

const seasonalFactor = season => [1.12, 1, .78, .55][season];

export function stepYear(world) {
  if(world.year>=END_YEAR){stepApocalypse(world);return getStats(world);}
  const { width, height } = CONFIG, n = width * height, p = world.params;
  const season = world.season, rain = clamp(p.rainfall / 100);
  const temp = p.temperature, landFertility = clamp(p.fertility / 100);
  const seasonal = seasonalFactor(season);
  const nextWater = new Float32Array(n);
  const nextPlants = new Float32Array(n);
  const nextGrazers = new Float32Array(n);
  const nextPredators = new Float32Array(n);
  const nextNutrients = new Float32Array(n);
  const nextDetritus = new Float32Array(n);

  // Water balance: seasonal rainfall, evaporation and a small downhill-loss term.
  for (let i = 0; i < n; i++) {
    const evaporation = .012 + Math.max(0, temp - 10) * .0018;
    let water = world.water[i] + rain * .055 * seasonal - evaporation;
    if (world.elevation[i] < .40) water += .08;
    let flow = 0;
    for (const j of neighbours(i, width, height)) {
      if (world.elevation[j] < world.elevation[i] - .08) flow += world.water[i] * .012;
    }
    nextWater[i] = clamp(water - flow);
  }

  // Decomposition returns mineral nutrients to soil; rate depends on moisture and warmth.
  // Plant litter and unassimilated grazing enter detritus rather than disappearing.
  for (let i = 0; i < n; i++) {
    if (world.elevation[i] < .43) continue;
    const moisture = clamp(.18 + nextWater[i] * .9);
    const thermal = clamp(1 - Math.abs(temp - 19) / 38, .08, 1);
    const decompositionRate = .035 * moisture * thermal;
    const decomposed = world.detritus[i] * decompositionRate;
    const nutrientReturn = decomposed * .72;
    const nutrientLoss = world.soilNutrients[i] * (.0015 + nextWater[i] * .001);
    nextDetritus[i] = Math.max(0, world.detritus[i] - decomposed);
    nextNutrients[i] = clamp(world.soilNutrients[i] + nutrientReturn - nutrientLoss, 0, 1.5);
  }

  // Plant growth is limited by the scarcest of water, temperature and mineral nutrients.
  // The nutrient uptake coefficient is a teaching parameter (not a measured stoichiometric ratio).
  for (let i = 0; i < n; i++) {
    if (world.elevation[i] < .43) continue;
    const moisture = clamp(.18 + nextWater[i] * .9);
    const thermal = clamp(1 - Math.abs(temp - 19) / 38, .08, 1);
    const nutrientAvailability = clamp(nextNutrients[i] / .42);
    const nutrientLimitedGrowth = .42 * seasonal * moisture * thermal
      * landFertility * world.plants[i]
      * (1 - world.plants[i] / Math.max(.08, .85 * moisture * thermal * landFertility))
      * nutrientAvailability;
    const potentialGrowth = Math.max(0, nutrientLimitedGrowth);
    const senescence = world.plants[i] * (.012 + (season === 3 ? .035 : 0));
    const grazingDemand = world.grazers[i] * .22;
    const grazed = Math.min(world.plants[i] + potentialGrowth, grazingDemand);
    const litter = senescence;
    const uneatenGrazing = grazed * .38;
    nextPlants[i] = clamp(world.plants[i] + potentialGrowth - senescence - grazed);
    nextDetritus[i] += litter + uneatenGrazing;
    const uptake = potentialGrowth * .16;
    nextNutrients[i] = Math.max(0, nextNutrients[i] - uptake);
  }

  // Herbivores: local food availability controls reproduction and mortality.
  for (let i = 0; i < n; i++) {
    if (world.elevation[i] < .43) continue;
    const food = nextPlants[i], crowd = world.grazers[i];
    const energy = clamp(food * 1.5);
    const births = crowd * .24 * energy;
    const deaths = crowd * (.075 + .19 * (1 - energy));
    const mortality = Math.min(crowd, deaths);
    nextGrazers[i] = Math.max(0, crowd + births - deaths);
    nextDetritus[i] += mortality * .12;
  }

  // Limited local dispersal smooths spatial concentrations without long-range migration.
  for (let i = 0; i < n; i++) {
    if (world.elevation[i] < .43) continue;
    let grazers = nextGrazers[i], predators = world.predators[i];
    for (const j of neighbours(i, width, height)) {
      if (world.elevation[j] > .43) {
        grazers += nextGrazers[j] * .012;
        predators += world.predators[j] * .009;
      }
    }
    nextGrazers[i] = Math.min(3, grazers);
    nextPredators[i] = Math.min(2, predators);
  }

  // Predation transfers some prey biomass to predator biomass; the remainder is detritus.
  for (let i = 0; i < n; i++) {
    const prey = nextGrazers[i], predator = nextPredators[i];
    const kills = Math.min(prey, predator * .18);
    const predatorDeaths = predator * (.105 + .13 * (prey < .025 ? 1 : 0));
    nextGrazers[i] = Math.max(0, prey - kills);
    nextPredators[i] = Math.max(0, predator + kills * .34 - predatorDeaths);
    nextDetritus[i] += kills * .22 + predatorDeaths * .12;
  }

  world.water = nextWater;
  world.plants = nextPlants;
  world.grazers = nextGrazers;
  world.predators = nextPredators;
  world.soilNutrients = nextNutrients;
  world.detritus = nextDetritus;

  const stats = getStats(world);
  world.tick++;
  world.season = (world.season + 1) % 4;
  if (world.season === 0) { world.year=Math.min(END_YEAR,world.year+1); stepCivilization(world); if(world.year===END_YEAR&&!world.apocalypse)beginApocalypse(world); }
  if(!world.apocalypse)stepSettlementLife(world);
  stats.year = world.year;
  world.pressure = clamp(
    Math.abs(stats.grazers * .8 - stats.plants * .18)
    + Math.abs(stats.predators * .8 - stats.grazers * .12)
    + Math.max(0, .25 - stats.nutrients) * .35
  );
  if (world.tick % 4 === 0) recordHistory(world, stats);
  if (world.tick % 8 === 0) worldEventCheck(world, stats);
  return stats;
}

function recordHistory(world, stats) {
  const s = stats || getStats(world);
  world.history.push({
    year: world.year, plants: s.plants, grazers: s.grazers,
    predators: s.predators, nutrients: s.nutrients, detritus: s.detritus
  });
  if (world.history.length > CONFIG.historyLimit) world.history.shift();
}

function worldEventCheck(world, stats) {
  if (stats.grazers < .004) logEvent(world, "Grazer population is critically low.");
  if (stats.predators < .001) logEvent(world, "Predator population is critically low.");
  if (stats.plants < .12) logEvent(world, "Vegetation biomass has fallen sharply.");
  if (stats.water < .12) logEvent(world, "Surface water is scarce across the grid.");
  if (stats.nutrients < .12) logEvent(world, "Soil nutrient availability is critically low.");
  if (stats.detritus > .65) logEvent(world, "Detritus is accumulating faster than it decomposes.");
}

export function logEvent(world, message) {
  world.events.unshift({ year: world.year, message });
  world.events = world.events.slice(0, 40);
}

export function triggerEvent(world, type) {
  const n = world.plants.length;
  if (type === "drought") {
    world.params.rainfall = Math.max(0, world.params.rainfall - 35);
    for (let i = 0; i < n; i++) world.water[i] *= .68;
    logEvent(world, "Drought intervention: rainfall reduced and surface water depleted.");
  } else if (type === "rain") {
    world.params.rainfall = Math.min(100, world.params.rainfall + 30);
    for (let i = 0; i < n; i++) world.water[i] = clamp(world.water[i] + .24);
    logEvent(world, "Rainstorm intervention: rainfall and surface water increased.");
  } else if (type === "fire") {
    for (let i = 0; i < n; i++) if (world.plants[i] > .2 && world.rng() < .19) {
      const burned = world.plants[i] * .88;
      world.plants[i] -= burned;
      world.detritus[i] += burned * .18;
    }
    logEvent(world, "Wildfire intervention: some vegetation burned; a small fraction entered detritus.");
  } else if (type === "cold") {
    world.params.temperature = Math.max(-10, world.params.temperature - 12);
    logEvent(world, "Cold-snap intervention: temperature lowered by 12°C.");
  } else if (type === "fertilize") {
    for (let i = 0; i < n; i++) if (world.elevation[i] >= .43) {
      world.soilNutrients[i] = Math.min(1.5, world.soilNutrients[i] + .22);
    }
    logEvent(world, "Nutrient pulse: mineral nutrient availability increased across land cells.");
  } else if (type === "runoff") {
    for (let i = 0; i < n; i++) world.soilNutrients[i] *= .72;
    logEvent(world, "Nutrient runoff: a simplified loss event reduced soil nutrient stores.");
  }
}

export function getStats(world) {
  let plants = 0, grazers = 0, predators = 0, water = 0, nutrients = 0, detritus = 0;
  for (let i = 0; i < world.plants.length; i++) {
    plants += world.plants[i];
    grazers += world.grazers[i];
    predators += world.predators[i];
    water += world.water[i];
    nutrients += world.soilNutrients[i] || 0;
    detritus += world.detritus[i] || 0;
  }
  const n = world.plants.length;
  return {
    plants: plants / n, grazers: grazers / n, predators: predators / n,
    water: water / n, nutrients: nutrients / n, detritus: detritus / n,
    pressure: world.pressure || 0
  };
}

export function saveWorld(world) {
  const data = {
    version: 7, apocalypse: world.apocalypse, legacyArchive: world.legacyArchive || [], civilization: world.civilization, seed: world.seed, year: world.year, season: world.season,
    tick: world.tick, params: world.params, history: world.history, events: world.events,
    arrays: {
      elevation: Array.from(world.elevation), water: Array.from(world.water),
      fertility: Array.from(world.fertility), soilNutrients: Array.from(world.soilNutrients),
      detritus: Array.from(world.detritus), plants: Array.from(world.plants),
      grazers: Array.from(world.grazers), predators: Array.from(world.predators)
    }
  };
  localStorage.setItem("atlas-world-save", JSON.stringify(data));
  return true;
}

export function loadWorld() {
  const raw = localStorage.getItem("atlas-world-save");
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (![2, 3, 4, 5, 6, 7].includes(data.version) || !data.arrays) return null;
    const world = createWorld(data.seed, data.params);
    for (const key of Object.keys(data.arrays)) {
      world[key] = Float32Array.from(data.arrays[key]);
    }
    // v0.2 saves predate nutrient pools. Preserve their world and seed the new pools.
    if (!world.soilNutrients || !data.arrays.soilNutrients) {
      world.soilNutrients = Float32Array.from(world.fertility, (v, i) =>
        world.elevation[i] < .43 ? 0 : .32 + v * .35
      );
    }
    if (!world.detritus || !data.arrays.detritus) {
      world.detritus = Float32Array.from(world.plants, (v, i) =>
        world.elevation[i] < .43 ? 0 : .025 + v * .06
      );
    }
    world.year = data.year;
    world.season = data.season;
    world.tick = data.tick;
    world.history = data.history || [];
    world.events = data.events || [];
    world.civilization = data.civilization || createCivilization(world);
    if(data.version<6){
      world.params={rainfall:72,temperature:16,fertility:82};
      for(let i=0;i<world.elevation.length;i++)if(world.elevation[i]>=.43){
        world.water[i]=clamp(world.water[i]+.09);
        world.fertility[i]=clamp(world.fertility[i]+.1);
        world.soilNutrients[i]=Math.min(1.5,world.soilNutrients[i]+.12);
        world.plants[i]=clamp(world.plants[i]+.10);
      }
      world.civilization.memory=world.civilization.memory||[];
      const savedPopulation=(world.civilization.settlements||[]).reduce((sum,settlement)=>sum+(settlement.population||0),0);
      if(!world.apocalypse?.active&&(!world.civilization.settlements?.length||savedPopulation<20)){
        const archive=world.civilization.memory.slice();
        world.civilization=createCivilization(world);
        world.civilization.memory=archive;
      }
    }
    world.apocalypse = data.apocalypse || null;
    world.legacyArchive = data.legacyArchive || [];
    return world;
  } catch {
    return null;
  }
}

export const seasonName = ["SPRING", "SUMMER", "AUTUMN", "WINTER"];

// v1.4: the next cycle begins with the survivors of the last one, who keep part of their
// knowledge and carry concrete lessons that change how the leader prepares next time.
export function learnLessons(previous){
 const old=previous.civilization||{},prev=old.lessons||{prepYears:10,foodBuffer:0,shelterBuffer:0,cycles:0,notes:[]};
 const causes=previous.apocalypse?.causes||{flood:0,impacts:0,starvation:0};
 const worst=Object.entries(causes).sort((a,b)=>b[1]-a[1])[0]||["flood",0];
 const l={prepYears:Math.min(40,prev.prepYears+5),foodBuffer:prev.foodBuffer,shelterBuffer:prev.shelterBuffer,cycles:(prev.cycles||0)+1,notes:(prev.notes||[]).slice(-9),worstCause:worst[0]};
 let note;
 if(worst[0]==="starvation"){l.foodBuffer=Math.min(2.5,l.foodBuffer+.5);note="Hunger killed most survivors: store much more food before the end.";}
 else if(worst[0]==="impacts"){l.shelterBuffer=Math.min(.6,l.shelterBuffer+.15);note="Meteor impacts killed most people: build stronger shelter earlier.";}
 else {l.foodBuffer=Math.min(2.5,l.foodBuffer+.25);l.shelterBuffer=Math.min(.6,l.shelterBuffer+.1);note="The flood took most lives: prepare food and shelter earlier.";}
 l.notes.push("Cycle "+l.cycles+": "+note);l.latest=note;
 return l;
}
export function startNextWorld(previous) {
  const old = previous.civilization || {}, archive = (previous.legacyArchive || []).slice();
  const survivors=Math.max(MIN_SURVIVORS,Math.min(60,old.population||0));
  const lessons=learnLessons(previous);
  archive.push({cycle:archive.length+1,endedAtYear:previous.year,apocalypseTurns:previous.apocalypse?.turns||0,finalPopulation:old.population||0,survivorsCarried:survivors,settlements:(old.settlements||[]).length,technology:old.technology||0,causes:previous.apocalypse?.causes||null,lesson:lessons.latest});
  const next=createWorld(); next.legacyArchive=archive.slice(-100);
  const c=next.civilization;
  // A single refuge of survivors rebuilds; the other founding sites are left empty.
  c.settlements=c.settlements.slice(0,1);
  const home=c.settlements[0];
  if(home){home.name="Survivors' Refuge";home.population=survivors;home.food=Math.max(60,survivors*3);home.housing=Math.max(20,Math.ceil(survivors*1.2));home.culture="rebuilders";}
  c.population=survivors;
  const keptTech=Math.floor((old.technology||0)/2);
  c.technology=keptTech;c.keptTechnology=keptTech;c.discoveries=(old.discoveries||[]).slice(0,keptTech).map(d=>({year:1,name:d.name,remembered:true}));
  c.lessons=lessons;
  c.memory=(old.memory||[]).slice(-10000);
  c.leader={...(old.leader||c.leader),title:"Immortal Steward",lastDecision:"The survivors begin again. Lesson remembered: "+lessons.latest};
  c.leader.lastGeminiYear=0;
  next.events.unshift({year:1,message:"WORLD REBIRTH: "+survivors+" survivors rebuild, remembering "+keptTech+" technologies. Lesson: "+lessons.latest});
  rememberWorldEvent(next,"Cycle "+(lessons.cycles+1)+" began with "+survivors+" survivors. Lesson: "+lessons.latest);
  return next;
}

function beginApocalypse(world){
 const c=world.civilization;world.apocalypse={active:true,stage:"the great flood",turns:0,impactCount:0,startedAt:END_YEAR,casualties:0,causes:{flood:0,impacts:0,starvation:0},records:[]};
 const before=c.population;let survivors=0;
 // Settlements that stockpiled food and built shelter beforehand lose far fewer people.
 for(const s of c.settlements){const tech=c.technology||0;const prep=.18*clamp(s.food/Math.max(1,s.population*2))+.14*clamp(s.housing/Math.max(1,s.population))+(tech>=22?.12:0)+(tech>=24?.1:0);s.population=Math.max(0,Math.floor(s.population*(.2+prep)));s.food*=.45;s.housing*=.7;survivors+=s.population;}
 c.population=survivors;world.apocalypse.casualties=before-survivors;world.apocalypse.causes.flood=before-survivors;
 protectSurvivors(world);
 for(let i=0;i<world.water.length;i++){if(world.elevation[i]<.66)world.water[i]=Math.min(1,world.water[i]+.72);if(world.elevation[i]>.78)world.water[i]=Math.max(0,world.water[i]-.08);world.plants[i]*=.48;world.grazers[i]*=.4;world.predators[i]*=.5;}
 const msg="YEAR "+END_YEAR+": THE GREAT FLOOD. The old world is broken. Humanity must survive with what remains.";
 logEvent(world,msg);rememberWorldEvent(world,msg);c.memory=c.memory||[];c.memory.push({year:END_YEAR,type:"civilization_memory",message:"The Great Flood began. The leader remembers the lost world and must rebuild."});
}
function stepApocalypse(world){
 const a=world.apocalypse;if(!a){beginApocalypse(world);return;}
 a.turns++;const c=world.civilization;
 if(a.turns===1||a.turns%3===0){
  a.stage="meteor winter";a.impactCount++;
  const rng=mulberry32((world.seed+a.turns*104729)>>>0);let destroyed=0;
  for(let i=0;i<world.plants.length;i++)if(world.elevation[i]>.43&&rng()<.13){world.plants[i]*=.08;world.water[i]*=.72;world.soilNutrients[i]*=.8;destroyed++;}
  for(const s of c.settlements){if(rng()<.38){const shelter=clamp(s.housing/Math.max(1,s.population));const defense=(c.technology||0)>=23?.5:1;const loss=Math.floor(s.population*(.22-.12*shelter)*defense);s.population-=loss;a.casualties+=loss;a.causes=a.causes||{flood:0,impacts:0,starvation:0};a.causes.impacts+=loss;s.food*=.72;}}
  const msg="Meteor impact "+a.impactCount+": fire, dust and crop failure devastate the remaining land.";
  logEvent(world,msg);rememberWorldEvent(world,msg);
 }
 // Slow post-impact recovery: surviving settlements must feed, shelter and rebuild.
 const globalWater=world.water.reduce((x,y)=>x+y,0)/world.water.length;
 for(const s of c.settlements){
  const cell=s.y*90+s.x,localFood=world.plants[cell]||0;
  s.food=Math.max(0,s.food+(localFood*.7+globalWater*.15)*5-s.population*.19);
  if(s.food<Math.max(4,s.population*.35)){const loss=Math.max(0,Math.ceil(s.population*.035));s.population=Math.max(0,s.population-loss);a.casualties+=loss;a.causes=a.causes||{flood:0,impacts:0,starvation:0};a.causes.starvation+=loss;}
  else if(s.food>s.population*.9&&s.housing>s.population*.5)s.population+=Math.max(0,Math.floor(s.population*.008));
  s.housing=Math.min(100,s.housing+1.2);
 }
 c.population=c.settlements.reduce((n,s)=>n+s.population,0);
 if(c.population===0){a.stage="humanity lost";logEvent(world,"The last human settlement has fallen. The archive remembers what happened.");}
 else if(c.population>0&&a.turns%4===0){a.stage="survival and rebuilding";logEvent(world,"Survivors adapt: the leader orders food, shelter and recovery.");}
 if(a.turns%4===0){c.history.push({year:END_YEAR,population:c.population,settlements:c.settlements.length,technology:c.technology,era:"after the end"});autonomousLeader(world);}
 stepSettlementLife(world);
 world.year=END_YEAR;world.season=(world.season+1)%4;
}
