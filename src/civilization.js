// ATLAS v0.8 — human population and emergent civilization layer.
// v1.3: settlements run a resource economy with individual worker crews (see economy.js).
import {ensureEconomy,economySummary,BUILDINGS} from "./economy.js";
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const pick=(a,r)=>a[Math.floor(r()*a.length)];
function seeded(seed){let x=(seed>>>0)||1;return()=>{x+=0x6D2B79F5;let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
const names=["Aru","Mira","Kelan","Sena","Tarin","Nima","Oren","Luma","Eren","Suri","Kael","Amaya","Ilan","Rhea","Dara","Kiro","Mina","Tarek","Nuri","Asha"];
// v1.5: the tree continues past electricity to a Kardashev Type II civilization (a Dyson swarm).
export const technologies=["stone tools","controlled fire","shelter building","fishing","crop cultivation","animal domestication","pottery","irrigation","writing","metallurgy","medicine","navigation","mechanics","electricity",
 "combustion engines","computing","nuclear power","spaceflight","global renewable grid","artificial intelligence","fusion power","orbital habitats","asteroid mining","dyson swarm"];
export const TYPE_ONE_TECH=technologies.indexOf("fusion power")+1, TYPE_TWO_TECH=technologies.length;
// Kardashev rating: 0 → 1 across the pre-space tree, 1 → 2 from fusion power to the Dyson swarm.
export function kardashev(tech){tech=Math.max(0,Math.min(TYPE_TWO_TECH,tech||0));return tech<=TYPE_ONE_TECH?tech/TYPE_ONE_TECH:1+(tech-TYPE_ONE_TECH)/(TYPE_TWO_TECH-TYPE_ONE_TECH);}
export const kardashevLabel=tech=>{const k=kardashev(tech);return "Type "+(k>=2?"II":k>=1?"I":"0")+" ("+k.toFixed(2)+")";};
// Pace: each technology has an earliest year so the full tree lands around year 85, just before
// the year-100 end. Knowledge remembered from a previous world shortens the schedule.
export const techReadyYear=(i,kept=0)=>Math.floor(i*3.7*(1-Math.min(12,kept)/48));
const discover=(world,c)=>{if(c.technology>=technologies.length)return null;if(world.year<techReadyYear(c.technology,c.keptTechnology||0))return null;const name=technologies[c.technology++];c.discoveries.push({year:world.year,name});
 if(c.technology===TYPE_ONE_TECH)world.events.unshift({year:world.year,message:"TYPE I CIVILIZATION: humanity now commands the energy of its whole planet."});
 if(c.technology===TYPE_TWO_TECH)world.events.unshift({year:world.year,message:"TYPE II CIVILIZATION: a Dyson swarm now harvests the energy of the Sun."});
 return name;};
export function createCivilization(world){
 const r=seeded(world.seed^0xA71A5),sites=[];
 for(let y=5;y<54;y++)for(let x=5;x<85;x++){const i=y*90+x;if(world.elevation[i]>.46&&world.elevation[i]<.82&&world.fertility[i]>.48)sites.push({x,y,score:world.water[i]*.8+world.fertility[i]+(1-world.elevation[i])*.2});}
 if(!sites.length){for(let y=5;y<54;y++)for(let x=5;x<85;x++){const i=y*90+x;if(world.elevation[i]>.44)sites.push({x,y,score:world.fertility[i]+world.water[i]});}}
 sites.sort((a,b)=>b.score-a.score);const chosen=[];
 for(const p of sites){if(chosen.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>13)){chosen.push(p);if(chosen.length===3)break;}}
 const settlements=chosen.map((p,i)=>({id:i+1,name:pick(names,r)+" "+["Valley","Hearth","River"][i],x:p.x,y:p.y,population:65+Math.floor(r()*30),food:130+r()*50,housing:70,prosperity:.35,faith:pick(["ancestral customs","river tradition","sky watchers"],r),culture:pick(["weavers","storytellers","builders"],r)}));
 for(const s of settlements)ensureEconomy(world,s);
 return {population:settlements.reduce((n,s)=>n+s.population,0),settlements,technology:0,discoveries:[],history:[],memory:[],leader:{name:"Aru",title:"First Steward",mood:"curious",lastDecision:"The first settlement has been founded.",policy:"balanced"},lastYear:world.year};
}
export function civilizationStats(c){return {population:c.settlements.reduce((n,s)=>n+s.population,0),settlements:c.settlements.length,food:Math.round(c.settlements.reduce((n,s)=>n+s.food,0)),technology:c.technology,discoveries:c.discoveries.length};}
export function stepCivilization(world){
 const c=world.civilization;if(!c)return;const r=seeded((world.seed+world.year*7919+c.population*13)>>>0);
 for(const s of c.settlements){
  let land=0,water=0,count=0;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   const x=Math.max(0,Math.min(89,s.x+dx)),y=Math.max(0,Math.min(58,s.y+dy)),j=y*90+x;
   land+=world.plants[j]||0;water+=world.water[j]||0;count++;
  }
  land/=count;water/=count;
  const harvest=Math.max(.2,Math.min(2.2,(land*1.35+water*.32)*(world.params.fertility/65)*(world.params.rainfall/70)));
  // Commons foraging by non-workers; most food now arrives through farm crews (economy.js).
  s.food=Math.min(900+((s.buildings&&s.buildings.granary)||0)*400,Math.max(0,s.food+harvest*s.population*.14-s.population*(.22+(world.season===3?.04:0))));
  const health=clamp(s.food/Math.max(1,s.population*1.8))*clamp(.45+water);
  const crowded=s.population>s.housing*1.15?.4:1,births=Math.floor(s.population*(.018+.015*health)*crowded),deaths=Math.max(0,Math.floor(s.population*(.006+.025*(1-health)+.02*(s.cold||0))));
  s.population=Math.max(0,s.population+births-deaths);
  s.prosperity=clamp(s.prosperity+(s.food/Math.max(1,s.population)>.8?.025:-.035)+(s.housing<s.population*.45?-.02:.01));
  if(s.food>45&&s.population>55&&r()<.24)s.culture=pick(["builders","farmers","healers","traders","astronomers","craft guild"],r);
 }
 c.population=c.settlements.reduce((n,s)=>n+s.population,0);
 if(c.population>70&&c.settlements.some(s=>s.food>25)&&c.technology<technologies.length&&r()<(.12+c.settlements.length*.025)){
  const name=discover(world,c);if(name){remember(c,{year:world.year,type:"discovery",name});world.events.unshift({year:world.year,message:"Human discovery: "+name+"."});}
 }
 if(c.population>110&&c.settlements.length<6&&r()<.18){
  const p=c.settlements.slice().sort((a,b)=>b.population-a.population)[0],x=Math.max(4,Math.min(85,p.x+Math.floor(r()*19)-9)),y=Math.max(4,Math.min(54,p.y+Math.floor(r()*17)-8));
  if(world.elevation[y*90+x]>.44){c.settlements.push({id:Math.max(...c.settlements.map(s=>s.id))+1,name:pick(names,r)+" Camp",x,y,population:12,food:30,housing:12,prosperity:.3,faith:p.faith,culture:"pioneers"});remember(c,{year:world.year,type:"settlement_founded",name:c.settlements[c.settlements.length-1].name,population:12});world.events.unshift({year:world.year,message:"A new human settlement has formed beyond "+p.name+"."});}
 }
 c.population=c.settlements.reduce((n,s)=>n+s.population,0);c.history.push({year:world.year,population:c.population,settlements:c.settlements.length,technology:c.technology});if(c.history.length>180)c.history.shift();c.lastYear=world.year;
 autonomousLeader(world);
}
export function applyLeaderDirective(world,d){
 const c=world.civilization;if(!c||!d)return false;
 if(["balanced","food-first","growth","knowledge","conservation"].includes(d.policy))c.leader.policy=d.policy;
 if(d.action==="plant_crops"){for(const s of c.settlements){const i=s.y*90+s.x;world.plants[i]=Math.min(1,world.plants[i]+.18);s.food+=8;}}
 else if(d.action==="build_housing"){for(const s of c.settlements){ensureEconomy(world,s);s.stock.planks+=6;s.stock.stone+=3;if(!s.project)s.project={type:"house",progress:0,supplied:false};s.project.progress+=2;s.food=Math.max(0,s.food-4);}}
 else if(d.action==="store_food"){for(const s of c.settlements)s.food+=12;}
 else if(d.action==="research"){const name=discover(world,c);if(name)remember(c,{year:world.year,type:"discovery",name});}
 else if(d.action==="protect_forest"){for(const s of c.settlements){const i=s.y*90+s.x;world.plants[i]=Math.min(1,world.plants[i]+.08);}}
 else if(d.action==="celebrate"){for(const s of c.settlements)s.prosperity=clamp(s.prosperity+.08);}
 else return false;
 c.leader.lastDecision=String(d.reason||"The leader issued a new directive.").slice(0,220);c.leader.mood=String(d.mood||"focused").slice(0,40);
 world.events.unshift({year:world.year,message:"Leader "+c.leader.name+": "+c.leader.lastDecision});
 remember(c,{year:world.year,type:"leader_decision",action:d.action,reason:c.leader.lastDecision,population:c.population,apocalypse:!!world.apocalypse?.active});return true;
}
export function leaderContext(world){
 const c=world.civilization,archive=c.memory||[];
 const recentDecisions=archive.filter(entry=>entry.type==="leader_decision").slice(-24);
 const majorEvents=archive.filter(entry=>["world_event","civilization_memory","discovery","settlement_founded"].includes(entry.type)).slice(-100);
 const actionCounts={};
 for(const entry of archive)if(entry.type==="leader_decision"&&entry.action)actionCounts[entry.action]=(actionCounts[entry.action]||0)+1;
 return {
  year:world.year,
  season:["Spring","Summer","Autumn","Winter"][world.season],
  ecology:{
   plants:+(world.plants.reduce((a,b)=>a+b,0)/world.plants.length).toFixed(3),
   water:+(world.water.reduce((a,b)=>a+b,0)/world.water.length).toFixed(3),
   temperature:world.params.temperature,
   rainfall:world.params.rainfall
  },
  civilization:{population:c.population,settlements:c.settlements.length,technology:c.technology,maxTechnology:technologies.length,kardashev:+kardashev(c.technology).toFixed(2),goal:"Reach Type II (Dyson swarm) before year 100"},
  settlements:c.settlements.map(settlement=>({name:settlement.name,population:settlement.population,food:Math.round(settlement.food),housing:Math.round(settlement.housing),culture:settlement.culture,economy:settlement.stock?economySummary(settlement):null})),
  discoveries:c.discoveries.map(discovery=>discovery.name),
  policy:c.leader.policy,
  lessonsFromPastWorlds:c.lessons?{cycle:(c.lessons.cycles||0)+1,prepareFromYear:100-c.lessons.prepYears,notes:c.lessons.notes}:null,
  pastWorlds:(world.legacyArchive||[]).slice(-5),
  apocalypse:world.apocalypse?{active:!!world.apocalypse.active,stage:world.apocalypse.stage,turns:world.apocalypse.turns,impacts:world.apocalypse.impactCount}:null,
  memory:{
   archiveEntries:archive.length,
   firstRememberedYear:archive[0]?.year??world.year,
   latestRememberedYear:archive[archive.length-1]?.year??world.year,
   decisionsByAction:actionCounts,
   recentDecisions:recentDecisions.map(entry=>({year:entry.year,action:entry.action,reason:entry.reason,population:entry.population,apocalypse:entry.apocalypse})),
   majorEvents:majorEvents.map(entry=>({year:entry.year,type:entry.type,message:entry.message})),
   populationHistory:(c.history||[]).slice(-20)
  }
 };
}

const remember=(c,entry)=>{c.memory=c.memory||[];c.memory.push({...entry,sequence:c.memory.length+1});if(c.memory.length>10000)c.memory.splice(0,c.memory.length-10000);};
export function autonomousLeader(world){
 const c=world.civilization;if(!c||!c.settlements.length)return;
 const totalFood=c.settlements.reduce((n,s)=>n+s.food,0),pop=c.population;
 const water=world.water.reduce((a,b)=>a+b,0)/world.water.length;
 let action="research",policy="knowledge",reason="Invest in knowledge while resources allow.";
 const L={prepYears:10,foodBuffer:0,shelterBuffer:0,...(c.lessons||{})};
 if(world.apocalypse?.active){
   const survivors=c.settlements.filter(s=>s.population>0);
   if(totalFood<Math.max(20,pop*.7)){action="store_food";policy="food-first";reason="Ration and secure every remaining food reserve.";}
   else if(survivors.some(s=>s.housing<s.population*.7)){action="build_housing";policy="conservation";reason="Shelter survivors against the continuing catastrophe.";}
   else if(water<.12){action="protect_forest";policy="conservation";reason="Protect watersheds and the last living land.";}
   else {action="plant_crops";policy="food-first";reason="Restart cultivation on the safest surviving ground.";}
 }else if(world.year>=100-L.prepYears){
   // Preparation window grows each cycle; targets rise for whatever killed people last time.
   const needFood=totalFood<pop*(1.4+L.foodBuffer),needShelter=c.settlements.some(s=>s.housing<s.population*(.8+L.shelterBuffer));
   action=needFood?"store_food":needShelter?"build_housing":"store_food";policy="conservation";
   reason=L.latest?("Remembering the last world: "+L.latest).slice(0,200):"Prepare food stores and protected shelters for the prophesied year 100.";
 }else if(totalFood<pop*(1.1+L.foodBuffer*.4)){action="plant_crops";policy="food-first";reason="Food reserves are low; expand cultivation.";}
 else if(c.settlements.some(s=>s.housing<s.population*(.55+L.shelterBuffer*.5))){action="build_housing";policy="growth";reason="Expand shelter before population pressure rises.";}
 else if(c.technology<technologies.length){action="research";policy="knowledge";reason="Advance practical knowledge for future generations.";}
 else {action="protect_forest";policy="conservation";reason="Maintain the living systems that sustain the settlements.";}
 applyLeaderDirective(world,{action,policy,mood:world.apocalypse?.active?"determined":"focused",reason});
 remember(c,{year:world.year,type:"leader_decision",action,reason,population:c.population,apocalypse:!!world.apocalypse?.active});
}
export function rememberWorldEvent(world,message){
 const c=world.civilization;if(!c)return;remember(c,{year:world.year,type:"world_event",message:String(message).slice(0,300)});
}
