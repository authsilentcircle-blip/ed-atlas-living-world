// ATLAS v1.3 — settlement economy: resource gathering, crafting, construction
// and individual worker agents. Each agent represents a work crew drawn from the
// settlement's population; what crews physically carry home is what the
// settlement can eat, burn, craft and build with. Rates are illustrative.
const W = 90, H = 59;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export const ROLES = ["farmer", "woodcutter", "quarrier", "miner", "crafter", "builder"];
export const RESOURCES = ["food", "wood", "stone", "ore", "planks", "tools"];
export const BUILDINGS = {
  house:    { label: "House",    planks: 4,  stone: 2,  work: 6,  note: "+6 housing" },
  granary:  { label: "Granary",  planks: 10, stone: 8,  work: 14, note: "+400 food storage, less spoilage" },
  workshop: { label: "Workshop", planks: 8,  stone: 6,  work: 12, note: "faster crafting" },
  smithy:   { label: "Smithy",   planks: 6,  stone: 12, work: 16, note: "ore → iron tools", tech: 10 }
};
const NODE_ROLE = { farmer: "field", woodcutter: "forest", quarrier: "quarry", miner: "mine" };
const CARRY = { farmer: "food", woodcutter: "wood", quarrier: "stone", miner: "ore" };
const SPEED = 4.2; // grid cells per season step

function seeded(seed) { let x = (seed >>> 0) || 1; return () => { x += 0x6D2B79F5; let t = x; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const isLand = (w, i) => w.elevation[i] >= .43 && w.water[i] <= .62;

export const hasStoneTools = c => (c.technology || 0) >= 1;
export const hasMetallurgy = c => (c.technology || 0) >= 10;

function findNodes(world, s) {
  const pick = (score, avoid = []) => {
    let best = null, bestScore = -Infinity;
    for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
      const d = Math.hypot(dx, dy); if (d < 7 || d > 11) continue;
      const x = s.x + dx, y = s.y + dy; if (x < 1 || y < 1 || x > W - 2 || y > H - 2) continue;
      const i = y * W + x; if (!isLand(world, i)) continue;
      if (avoid.some(n => n && Math.hypot(n.x - x, n.y - y) < 4)) continue;
      const v = score(i, d); if (v > bestScore) { bestScore = v; best = { x, y }; }
    }
    return best || { x: Math.max(1, Math.min(W - 2, s.x + 7)), y: s.y };
  };
  const field = pick((i, d) => world.fertility[i] + world.water[i] * .6 - d * .03);
  const forest = pick((i, d) => world.plants[i] * 1.4 - d * .02, [field]);
  const quarry = pick((i, d) => world.elevation[i] - d * .01, [field, forest]);
  const mine = pick((i, d) => world.elevation[i] * 1.2 - d * .008, [field, forest, quarry]);
  return { field, forest, quarry, mine,
    workshop: { x: s.x - 1.3, y: s.y + .9 }, site: { x: s.x + 1.6, y: s.y - .7 }, home: { x: s.x, y: s.y } };
}

export function ensureEconomy(world, s) {
  if (s.stock && s.agents && s.nodes && s.buildings) return s;
  const pop = s.population || 0;
  s.stock = s.stock || { wood: 30 + pop * .3, stone: 16 + pop * .1, ore: 0, planks: 10, tools: Math.round(pop * .08) };
  s.buildings = s.buildings || { house: Math.ceil((s.housing || pop) / 6), granary: 0, workshop: 0, smithy: 0 };
  s.housing = Math.max(s.housing || 0, s.buildings.house * 6);
  s.nodes = s.nodes || findNodes(world, s);
  s.labour = s.labour || {};
  s.project = s.project || null;
  s.cold = s.cold || 0;
  s.produced = s.produced || { food: 0, wood: 0, stone: 0, ore: 0, planks: 0, tools: 0 };
  if (!s.agents) {
    s.agents = [];
    const n = agentCount(s);
    for (let k = 0; k < n; k++) s.agents.push(newAgent(s, k));
  }
  return s;
}

const agentCount = s => s.population <= 0 ? 0 : Math.max(3, Math.min(12, Math.round(s.population / 12)));
function newAgent(s, k) {
  const a = (k * 2.399) % (Math.PI * 2), x = s.x + Math.cos(a) * .6, y = s.y + Math.sin(a) * .4;
  return { id: k + 1, role: "farmer", state: "idle", x, y, px: x, py: y, tx: x, ty: y, carry: null, amount: 0, timer: 0 };
}

export function settlementNeeds(world, s) {
  const c = world.civilization, pop = Math.max(1, s.population), st = s.stock;
  const workers = pop * .6;
  const foodCap = foodCapacity(s);
  const winterWood = pop * .06;
  const project = s.project ? BUILDINGS[s.project.type] : null;
  const plankDemand = project && !s.project.supplied ? project.planks : 4;
  const stoneDemand = project && !s.project.supplied ? project.stone : 2;
  return {
    food: clamp(1 - s.food / Math.min(foodCap, pop * 2.6)),
    wood: clamp(1 - st.wood / (winterWood * 2 + plankDemand * 2 + 6)),
    stone: clamp(1 - st.stone / (stoneDemand + (hasStoneTools(c) ? 6 : 2))),
    ore: hasMetallurgy(c) && s.buildings.smithy > 0 ? clamp(1 - st.ore / 12) : 0,
    tools: hasStoneTools(c) ? clamp(1 - st.tools / (workers * .3)) : 0,
    planks: clamp(1 - st.planks / (plankDemand + 2)),
    housing: clamp((pop - s.housing * .92) / Math.max(6, s.housing * .25)),
    build: s.project ? 1 : 0
  };
}

export const foodCapacity = s => 900 + (s.buildings?.granary || 0) * 400;
export const toolMultiplier = s => 1 + .6 * clamp((s.stock?.tools || 0) / Math.max(1, s.population * .6 * .3));

function allocate(world, s, needs) {
  const c = world.civilization, policy = c.leader?.policy;
  const w = {
    farmer: .34 + needs.food * .6 + (policy === "food-first" ? .25 : 0),
    woodcutter: .12 + needs.wood * .35 + needs.planks * .1 + (world.season === 2 ? .08 : 0),
    quarrier: (needs.stone > 0 ? .03 : .005) + needs.stone * .3,
    miner: needs.ore * .25,
    crafter: .04 + (needs.tools + needs.planks) * .18 + (policy === "knowledge" ? .05 : 0),
    builder: needs.build * (.1 + needs.housing * .25 + (policy === "growth" ? .12 : 0))
  };
  const sum = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  for (const r of ROLES) w[r] /= sum;
  return w;
}

function chooseProject(world, s, needs) {
  if (s.project) return;
  const c = world.civilization, pop = s.population;
  let type = null;
  if (s.housing < pop * 1.05) type = "house";
  else if (s.food > foodCapacity(s) * .65 && s.buildings.granary < 3) type = "granary";
  else if (!s.buildings.workshop && pop > 50) type = "workshop";
  else if (hasMetallurgy(c) && !s.buildings.smithy) type = "smithy";
  else if (needs.housing > 0 || s.housing < pop * 1.25) type = "house";
  if (type) s.project = { type, progress: 0, supplied: false };
}

function assignRoles(s, weights) {
  // Largest-remainder apportionment keeps crew roles in proportion to needs,
  // but only re-assigns agents that are idle at home.
  const n = s.agents.length, target = {}, rem = [];
  let used = 0;
  for (const r of ROLES) { const q = weights[r] * n; target[r] = Math.floor(q); used += target[r]; rem.push([q - target[r], r]); }
  rem.sort((a, b) => b[0] - a[0]);
  for (let k = 0; used < n; k++, used++) target[rem[k % rem.length][1]]++;
  const current = {}; for (const r of ROLES) current[r] = 0;
  for (const a of s.agents) current[a.role]++;
  for (const a of s.agents) {
    if (a.state !== "idle") continue;
    if (current[a.role] > target[a.role]) {
      const need = ROLES.find(r => current[r] < target[r]);
      if (need) { current[a.role]--; current[need]++; a.role = need; }
    }
  }
  s.labour = target;
}

function moveToward(a, tx, ty) {
  const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
  if (d <= SPEED) { a.x = tx; a.y = ty; return true; }
  a.x += dx / d * SPEED; a.y += dy / d * SPEED; return false;
}

function gatherYield(world, s, role, crew, rng) {
  // Land near a settlement is finite: very large crews show diminishing returns.
  crew = 45 * (1 - Math.exp(-crew / 45));
  const c = world.civilization, n = s.nodes[NODE_ROLE[role]], i = n.y * W + n.x, tm = toolMultiplier(s);
  const p = world.params || { fertility: 82, rainfall: 72 };
  if (role === "farmer") {
    const seasonal = [1.0, 1.25, 1.1, .35][world.season] ?? 1;
    const ground = clamp(world.fertility[i] * .7 + world.water[i] * .5 + world.plants[i] * .3, .15, 1.4);
    return crew * 1.45 * seasonal * ground * tm * (p.fertility / 82) * clamp(p.rainfall / 72, .4, 1.3);
  }
  if (role === "woodcutter") {
    const trees = world.plants[i];
    const amount = crew * 1.4 * clamp(trees * 1.6, .15, 1.3) * tm;
    world.plants[i] = Math.max(.04, trees - Math.min(.06, amount * .0006)); // cutting thins the local forest
    if (world.plants[i] < .18) s.nodes.forest = findNodes(world, s).forest; // crews move on to a new stand
    return amount;
  }
  if (role === "quarrier") return crew * .22 * (hasStoneTools(c) ? 1.5 : 1) * tm * (.7 + world.elevation[i] * .5);
  if (role === "miner") return hasMetallurgy(c) ? crew * .3 * tm * (.6 + world.elevation[i] * .6) : 0;
  return 0;
}

function craft(world, s, crew) {
  const c = world.civilization, st = s.stock, rate = crew * (1 + s.buildings.workshop * .6), needs = settlementNeeds(world, s);
  const made = [], reserve = s.population * .06; // keep winter firewood
  const spare = () => Math.max(0, st.wood - reserve);
  if (hasMetallurgy(c) && s.buildings.smithy && st.ore >= 1 && needs.tools > .1) {
    const k = Math.min(st.ore / 2, spare(), rate * .4); st.ore -= k * 2; st.wood -= k; st.tools += k * 2; s.produced.tools += k * 2; made.push("iron tools");
  } else if (hasStoneTools(c) && needs.tools > needs.planks && spare() >= 1 && st.stone >= 1) {
    const k = Math.min(spare(), st.stone, rate * .25); st.wood -= k; st.stone -= k; st.tools += k; s.produced.tools += k; made.push("stone tools");
  }
  if (needs.planks > 0 && spare() >= 2) {
    const k = Math.min(spare() / 2, rate * .5); st.wood -= k * 2; st.planks += k; s.produced.planks += k; made.push("planks");
  }
  return made;
}

function build(world, s, crew) {
  const p = s.project; if (!p) return;
  const spec = BUILDINGS[p.type], st = s.stock;
  if (!p.supplied) {
    if (st.planks < spec.planks || st.stone < spec.stone) return;
    st.planks -= spec.planks; st.stone -= spec.stone; p.supplied = true;
  }
  p.progress += crew * .5 * toolMultiplier(s);
  if (p.progress >= spec.work) {
    s.buildings[p.type]++;
    if (p.type === "house") s.housing += 6;
    s.project = null;
    if (p.type !== "house" || s.buildings.house % 10 === 0) {
      const msg = p.type === "house" ? s.name + " has grown to " + s.buildings.house + " houses." : s.name + " completed a " + spec.label.toLowerCase() + " (" + spec.note + ").";
      world.events.unshift({ year: world.year, message: msg });
    }
  }
}

// One season of settlement life. Called for every simulated season.
export function stepSettlementLife(world) {
  const c = world.civilization; if (!c?.settlements) return;
  const rng = seeded((world.seed ^ (world.tick * 2654435761)) >>> 0);
  for (const s of c.settlements) {
    ensureEconomy(world, s);
    const st = s.stock;
    // Grow or shrink the visible crews with the population.
    const want = agentCount(s);
    while (s.agents.length < want) s.agents.push(newAgent(s, s.agents.length));
    while (s.agents.length > want) s.agents.pop();
    if (!s.agents.length) continue;
    const needs = settlementNeeds(world, s);
    chooseProject(world, s, needs);
    assignRoles(s, allocate(world, s, needs));
    const crew = s.population * .6 / s.agents.length;

    for (const a of s.agents) {
      a.px = a.x; a.py = a.y;
      const home = s.nodes.home;
      if (a.state === "idle") {
        if (a.role === "builder" && !s.project) continue;
        const t = NODE_ROLE[a.role] ? s.nodes[NODE_ROLE[a.role]] : a.role === "crafter" ? s.nodes.workshop : s.nodes.site;
        if (a.role === "miner" && !hasMetallurgy(c)) continue;
        a.tx = t.x + (rng() - .5) * .8; a.ty = t.y + (rng() - .5) * .6; a.state = "out";
      }
      if (a.state === "out") { if (moveToward(a, a.tx, a.ty)) { a.state = "work"; a.timer = 1; } continue; }
      if (a.state === "work") {
        if (CARRY[a.role]) { a.carry = CARRY[a.role]; a.amount = gatherYield(world, s, a.role, crew, rng); }
        else if (a.role === "crafter") { const made = craft(world, s, crew); a.carry = made[0] ? "goods" : null; a.amount = 0; }
        else if (a.role === "builder") build(world, s, crew);
        a.x += (rng() - .5) * .3; a.y += (rng() - .5) * .2;
        if (--a.timer <= 0) { a.state = "back"; a.tx = home.x + (rng() - .5) * 1.2; a.ty = home.y + (rng() - .5) * .8; }
        continue;
      }
      if (a.state === "back" && moveToward(a, a.tx, a.ty)) {
        if (a.carry && a.amount > 0) {
          if (a.carry === "food") s.food = Math.min(foodCapacity(s), s.food + a.amount);
          else st[a.carry] = (st[a.carry] || 0) + a.amount;
          s.produced[a.carry] = (s.produced[a.carry] || 0) + a.amount;
        }
        a.carry = null; a.amount = 0; a.state = "idle";
      }
    }

    // Seasonal upkeep: tools wear out, stored food spoils (less with granaries),
    // and winter firewood is burned. A firewood shortage leaves people cold.
    st.tools = Math.max(0, st.tools * .965);
    s.food = Math.max(0, s.food * (1 - .02 / (1 + s.buildings.granary)));
    if (world.season === 3) {
      const need = s.population * .06, burned = Math.min(st.wood, need);
      st.wood -= burned; s.cold = need > 0 ? clamp(1 - burned / need) : 0;
    } else s.cold = Math.max(0, s.cold - .34);
    for (const k of ["wood", "stone", "ore", "planks"]) st[k] = Math.min(600, Math.max(0, st[k]));
  }
}

export function economySummary(s) {
  const r = v => Math.round(v || 0);
  return {
    name: s.name, population: s.population, housing: r(s.housing),
    stock: { food: r(s.food), wood: r(s.stock?.wood), stone: r(s.stock?.stone), ore: r(s.stock?.ore), planks: r(s.stock?.planks), tools: r(s.stock?.tools) },
    buildings: { ...(s.buildings || {}) }, labour: { ...(s.labour || {}) },
    project: s.project ? { type: s.project.type, label: BUILDINGS[s.project.type].label, supplied: s.project.supplied, progress: Math.min(1, s.project.progress / BUILDINGS[s.project.type].work) } : null,
    cold: s.cold || 0
  };
}
