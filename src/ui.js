import { getStats, seasonName } from "./world.js";
import { runPairedExperiment, runReplicatedExperiment } from "./experiments.js";
import { renderWorld, renderHistory, renderWildlife, renderCivilization } from "./render.js";
import { createScene3D } from "./render3d.js";
import { civilizationStats, applyLeaderDirective, leaderContext, technologies, kardashevLabel } from "./civilization.js";
import { economySummary, settlementNeeds, foodCapacity, ROLES } from "./economy.js";

const $ = id => document.getElementById(id);
const fmt = value => Math.round(value).toLocaleString("en-IN");

export function createUI(getWorld, actions) {
  const worldCanvas = $("world-canvas"), historyCanvas = $("history-canvas");
  const wildlifeCanvas = $("wildlife-canvas");
  const worldContext = worldCanvas.getContext("2d"), historyContext = historyCanvas.getContext("2d");
  const wildlifeContext = wildlifeCanvas.getContext("2d");
  // v1.6: real-time 3D view; the 2D map stays as a fallback when WebGL is unavailable.
  let scene3d = null;
  try { scene3d = createScene3D(worldCanvas.parentElement, getWorld); } catch (error) { console.warn("3D view unavailable", error); }
  if (scene3d) {
    worldCanvas.parentElement.classList.add("is-3d");
    const coord = $("coord-status"); if (coord) coord.textContent = "DRAG TO ORBIT · PINCH TO ZOOM";
  }
  let visualSeason = getWorld().season, previousSeason = visualSeason, seasonChangedAt = 0;

  function drawWildlife(now = performance.now(), animate = getWorld().running, progress = 1) {
    const world = getWorld();
    if (scene3d) { scene3d.setProgress(progress, animate); return; }
    if (world.season !== visualSeason) {
      previousSeason = visualSeason;
      visualSeason = world.season;
      seasonChangedAt = now;
    }
    const blend = seasonChangedAt ? Math.min(1, (now - seasonChangedAt) / 850) : 1;
    renderWildlife(wildlifeContext, world, now, animate, previousSeason, visualSeason, blend);
    renderCivilization(wildlifeContext, world, now, progress);
    if (blend >= 1) previousSeason = visualSeason;
  }

  function draw() {
    const world = getWorld(), stats = getStats(world);
    if (scene3d) scene3d.update(world); else renderWorld(worldContext, world);
    renderHistory(historyContext, world.history);
    drawWildlife();

    $("year-value").textContent = String(world.year).padStart(4, "0");
    const era=$("apocalypse-status");if(era)era.textContent=world.apocalypse?("YEAR 100 · "+world.apocalypse.stage.toUpperCase()+" · IMPACTS "+world.apocalypse.impactCount):("CYCLE "+(((world.civilization&&world.civilization.lessons&&world.civilization.lessons.cycles)||0)+1)+" · THE WORLD HAS NOT ENDED"+(world.civilization&&world.civilization.lessons?" · PREPARING FROM YEAR "+(100-world.civilization.lessons.prepYears):""));
    const memory=$("leader-memory");if(memory)memory.textContent=String(world.civilization.memory?.length||0)+" remembered events and decisions";
    const people = civilizationStats(world.civilization);
    $("human-population").textContent = people.population.toLocaleString("en-IN");
    $("human-settlements").textContent = String(people.settlements);
    $("human-tech").textContent = people.technology+"/"+technologies.length+" · "+kardashevLabel(people.technology);
    $("human-discoveries").textContent = world.civilization.discoveries.slice(-3).map(d => d.name).join(" · ") || "Awaiting discovery";
    $("leader-name").textContent = world.civilization.leader.name + " · " + world.civilization.leader.title;
    $("leader-mood").textContent = world.civilization.leader.mood;
    $("leader-decision").textContent = world.civilization.leader.lastDecision;
    $("season-value").textContent = seasonName[world.season] + " · YEAR " + world.year;
    $("plant-count").textContent = fmt(stats.plants * 1000);
    $("grazer-count").textContent = fmt(stats.grazers * 10000);
    $("predator-count").textContent = fmt(stats.predators * 10000);
    $("water-count").textContent = Math.round(stats.water * 100) + "%";
    $("nutrient-count").textContent = Math.round(stats.nutrients * 100).toString();
    $("detritus-count").textContent = fmt(stats.detritus * 1000);

    $("pressure-label").textContent = stats.pressure < .18 ? "BALANCED"
      : stats.pressure < .42 ? "UNDER PRESSURE" : "HIGH STRESS";
    $("pressure-bar").style.width = Math.max(4, stats.pressure * 100) + "%";
    $("run-state").textContent = world.running ? "SIMULATION RUNNING" : "SIMULATION PAUSED";
    const play = $("play-button"); if (play) { play.textContent = world.running ? "❚❚ Pause" : "▶ Start simulation"; play.setAttribute("aria-pressed", String(world.running)); }
    drawEconomy(world);
    $("world-status").textContent = stats.pressure < .18 ? "WORLD STABLE"
      : stats.pressure < .42 ? "ECOLOGICAL PRESSURE" : "HIGH STRESS";

    const log = $("event-log");
    log.replaceChildren();
    for (const event of world.events.slice(0, 12)) {
      const item = document.createElement("li");
      const year = document.createElement("span");
      const message = document.createElement("span");
      year.className = "event-year";
      year.textContent = "Y" + String(event.year).padStart(4, "0");
      message.textContent = event.message;
      item.append(year, message);
      log.append(item);
    }
  }

  $("play-button").addEventListener("click", () => actions.toggle());

  // v1.3 settlement economy panel.
  const ROLE_LABEL = { farmer: "Farmers", woodcutter: "Woodcutters", quarrier: "Quarriers", miner: "Miners", crafter: "Crafters", builder: "Builders" };
  const ROLE_DOT = { farmer: "#e2c46a", woodcutter: "#8a5a35", quarrier: "#b9b6ad", miner: "#7c4a48", crafter: "#5f8fb0", builder: "#d27a4a" };
  let economyChoice = null;
  const select = $("economy-settlement");
  select?.addEventListener("change", () => { economyChoice = Number(select.value); drawEconomy(getWorld()); });
  function chip(text, color) { const el = document.createElement("span"); el.className = "chip"; if (color) { const i = document.createElement("i"); i.style.background = color; el.append(i); } el.append(text); return el; }
  function drawEconomy(world) {
    const list = world.civilization?.settlements || [];
    if (!select || !list.length) return;
    const ids = list.map(s => s.id).join(",");
    if (select.dataset.ids !== ids || [...select.options].some((o, k) => o.textContent !== list[k].name + " · " + list[k].population)) {
      select.replaceChildren(...list.map(s => { const o = document.createElement("option"); o.value = s.id; o.textContent = s.name + " · " + s.population; return o; }));
      select.dataset.ids = ids;
    }
    let s = list.find(x => x.id === economyChoice) || list.slice().sort((a, b) => b.population - a.population)[0];
    economyChoice = s.id; select.value = String(s.id);
    if (!s.stock) return;
    const e = economySummary(s), needs = settlementNeeds(world, s);
    const targets = { food: Math.min(foodCapacity(s), s.population * 2.6), wood: s.population * .12 + 14, stone: 14, ore: 12, planks: 8, tools: s.population * .18 };
    const tiles = [["food", "FOOD"], ["wood", "WOOD"], ["stone", "STONE"], ["planks", "PLANKS"], ["tools", "TOOLS"], ["ore", "ORE"]].map(([k, label]) => {
      const d = document.createElement("div"), low = (needs[k] || 0) > .6 && (k !== "ore" || needs.ore > 0);
      d.className = "res" + (low ? " low" : "");
      const sm = document.createElement("small"); sm.textContent = label + (low ? " · NEEDED" : "");
      const st = document.createElement("strong"); st.textContent = fmt(e.stock[k]);
      const bar = document.createElement("div"); bar.className = "bar"; const fill = document.createElement("span");
      fill.style.width = Math.min(100, e.stock[k] / Math.max(1, targets[k]) * 100) + "%"; bar.append(fill);
      d.append(sm, st, bar); return d;
    });
    $("economy-stock").replaceChildren(...tiles);
    $("economy-labour").replaceChildren(...ROLES.filter(r => e.labour[r]).map(r => chip(e.labour[r] + " " + (e.labour[r] === 1 ? ROLE_LABEL[r].slice(0, -1) : ROLE_LABEL[r]), ROLE_DOT[r])));
    const b = e.buildings;
    $("economy-buildings").replaceChildren(chip(b.house + " houses · " + e.housing + " beds"), ...["granary", "workshop", "smithy"].filter(k => b[k]).map(k => chip(b[k] + " " + k + (b[k] > 1 ? (k === "smithy" ? "ies" : "s") : ""))));
    const p = e.project;
    $("economy-project").textContent = (p ? "Building: " + p.label + " — " + (p.supplied ? Math.round(p.progress * 100) + "% built" : "waiting for materials (planks and stone)") + ". " : "No construction under way. ")
      + (s.cold > .2 ? "Last winter ran short of firewood; people went cold. " : "")
      + (s.population > s.housing * 1.15 ? "Overcrowded: births slow until more houses are built." : "");
  }
  $("step-button").addEventListener("click", () => { actions.step(); draw(); });
  $("reset-button").addEventListener("click", () => {
    if (confirm("Create a new random world? Current unsaved progress will be lost.")) {
      actions.reset(); syncControls(); draw();
    }
  });
  $("save-button").addEventListener("click", () => {
    actions.save(); toast("World saved on this device.");
  });
  $("speed-select").addEventListener("change", event => actions.setSpeed(Number(event.target.value)));
  document.querySelectorAll("[data-event]").forEach(button => {
    button.addEventListener("click", () => { actions.event(button.dataset.event); draw(); });
  });
  $("clear-log").addEventListener("click", () => { actions.clearLog(); draw(); });

  const keyInput = $("gemini-key");
  const geminiStatus = $("gemini-status");
  const saveKeyButton = $("save-gemini-key");
  const testKeyButton = $("test-gemini-key");
  const askButton = $("ask-leader");
  const setKeyStatus = message => { geminiStatus.textContent = message; };

  function activeGeminiKey() {
    const typed = keyInput.value.trim();
    if (typed) return typed;
    try { return sessionStorage.getItem("atlas-gemini-key") || ""; }
    catch { return ""; }
  }

  function storeGeminiKey(key) {
    try {
      sessionStorage.setItem("atlas-gemini-key", key);
      keyInput.value = key;
      setKeyStatus("Key saved in this tab. The AI leader will make decisions automatically.");
      return true;
    } catch {
      setKeyStatus("This browser blocked session storage. Keep the key in the field and use Ask AI directly.");
      return false;
    }
  }

  // Use Google's explicitly recommended model directly. Listing models first can
  // return stale/limited catalogs and accidentally keep selecting retired Gemini 2.5.
  async function discoverGeminiModel() {
    return "models/gemini-3.5-flash-lite";
  }
  function geminiError(status, payload) {
    const detail = payload?.error?.message || "Google did not provide an error description.";
    if (status === 400) return new Error("Google rejected the request (400). " + detail);
    if (status === 401 || status === 403) return new Error("API key rejected or API access blocked (" + status + "). Check key validity, enable the Generative Language API, and allow this API in key restrictions. " + detail);
    if (status === 404) return new Error("Gemini 3.5 Flash-Lite was not found for this API key (404). Requested endpoint: v1beta/models/gemini-3.5-flash-lite:generateContent. " + detail);
    if (status === 429) return new Error("Gemini rate limit or free quota reached (429). Wait for quota to reset. " + detail);
    return new Error("Gemini request failed (HTTP " + status + "). " + detail);
  }
  async function geminiGenerate(key, prompt, maxOutputTokens = 160) {
    const model = await discoverGeminiModel();
    let response, payload;
    try {
      response = await fetch("https://generativelanguage.googleapis.com/v1beta/" + model + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens } })
      });
      payload = await response.json().catch(() => ({}));
    } catch (error) {
      throw new Error("Could not reach Google's Gemini generation service. Check your internet connection or browser network restrictions. " + (error?.message || ""));
    }
    if (!response.ok) throw geminiError(response.status, payload);
    const text = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!text) throw new Error(payload?.promptFeedback?.blockReason || payload?.candidates?.[0]?.finishReason || "Gemini returned no text.");
    return text;
  }

  try {
    const savedKey = sessionStorage.getItem("atlas-gemini-key");
    if (savedKey) {
      keyInput.value = savedKey;
      setKeyStatus("Gemini key restored. The AI leader can now act automatically.");
    }
  } catch {}

  saveKeyButton.addEventListener("click", () => {
    const key = keyInput.value.trim();
    if (!key) { setKeyStatus("Paste the API key into the field first."); keyInput.focus(); return; }
    if (storeGeminiKey(key)) toast("Gemini key saved. AI leader is enabled.");
  });

  $("toggle-gemini-key").addEventListener("click", event => {
    const visible = keyInput.type === "text";
    keyInput.type = visible ? "password" : "text";
    event.currentTarget.textContent = visible ? "Show key" : "Hide key";
  });

  $("clear-gemini-key").addEventListener("click", () => {
    try { sessionStorage.removeItem("atlas-gemini-key"); } catch {}
    keyInput.value = "";
    setKeyStatus("Gemini key cleared from this tab.");
  });

  testKeyButton.addEventListener("click", async () => {
    const key = activeGeminiKey();
    if (!key) { setKeyStatus("Paste your Gemini API key first."); keyInput.focus(); return; }
    storeGeminiKey(key);
    testKeyButton.disabled = true;
    testKeyButton.textContent = "Testing…";
    setKeyStatus("ATLAS v1.1.4 · Testing models/gemini-3.5-flash-lite directly…");
    try {
      const reply = await geminiGenerate(key, "Reply with exactly: ATLAS CONNECTED", 24);
      setKeyStatus("Connection successful. Your key can use Gemini. Test reply: " + reply.slice(0, 90));
    } catch (error) {
      setKeyStatus("Connection failed: " + (error?.message || "unknown error"));
    } finally {
      testKeyButton.disabled = false;
      testKeyButton.textContent = "Test connection";
    }
  });

  let aiRequestInFlight = false;
  async function runAutonomousAI({ manual = false } = {}) {
    const world = getWorld(), leader = world.civilization?.leader;
    if (aiRequestInFlight || !leader) return false;
    const key = activeGeminiKey();
    if (!key) { if (manual) setKeyStatus("Add your Gemini API key to enable the immortal AI. Built-in survival decisions remain active."); return false; }
    if (!manual && (world.year < 4 || world.year % 4 !== 0 || leader.lastGeminiYear === world.year)) return false;
    aiRequestInFlight = true; askButton.disabled = true; askButton.textContent = "AI is thinking…";
    setKeyStatus("Immortal AI is reviewing this world and its memories…");
    try {
      const context = leaderContext(world);
      const prompt = "You are the same immortal AI steward across every ATLAS world cycle. You live alongside humanity, make practical decisions for its survival, and remember previous worlds. Learn from earlier failures and successes; do not repeat recorded harmful decisions. After the year-100 catastrophe a small band of survivors always remains and rebuilds from year 1; your memory survives. Read lessonsFromPastWorlds and pastWorlds and avoid what killed people before. Goal: reach a Kardashev Type II civilization (Dyson swarm) before year 100 while keeping people alive. Choose exactly one action from plant_crops, build_housing, store_food, research, protect_forest, celebrate. Choose policy from balanced, food-first, growth, knowledge, conservation. Return ONLY JSON with keys action, policy, mood, reason. Keep reason under 160 characters. Current world and memory: " + JSON.stringify(context);
      const raw = await geminiGenerate(key, prompt, 220), match = raw.match(/\{[\s\S]*\}/);
      const directive = JSON.parse(match ? match[0] : raw);
      if (!applyLeaderDirective(getWorld(), directive)) throw new Error("Gemini replied, but its action was not supported by ATLAS.");
      getWorld().civilization.leader.lastGeminiYear = getWorld().year;
      setKeyStatus("Immortal AI decision applied in year " + getWorld().year + ": " + directive.action + " — " + String(directive.reason || "").slice(0, 150));
      draw(); return true;
    } catch (error) { setKeyStatus("AI connection/problem: " + (error?.message || "unknown error") + " Built-in leader remains active."); return false; }
    finally { aiRequestInFlight = false; askButton.disabled = false; askButton.textContent = "Run AI decision now"; }
  }
  askButton.addEventListener("click", () => runAutonomousAI({ manual: true }));

  $("run-experiment").addEventListener("click", () => {
    const world = getWorld();
    const result = runPairedExperiment({
      seed: world.seed, years: Number($("experiment-years").value),
      treatment: $("experiment-treatment").value, params: { ...world.params }
    });
    renderExperiment(result);
  });


  $("run-replicated-experiment").addEventListener("click", async () => {
    const button = $("run-replicated-experiment");
    const output = $("replication-results");
    const progress = document.createElement("p");
    progress.className = "experiment-summary";
    progress.textContent = "Preparing independent starting worlds…";
    output.replaceChildren(progress);
    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = "Running study…";
    try {
      const world = getWorld();
      const result = await runReplicatedExperiment({
        seed: world.seed,
        years: Number($("experiment-years").value),
        treatment: $("experiment-treatment").value,
        replicates: Number($("experiment-replicates").value),
        params: { ...world.params },
        onProgress(completed, total) {
          progress.textContent = "Completed " + completed + " of " + total
            + " paired replicates. Each replicate has its own matched baseline.";
        }
      });
      renderReplicatedExperiment(result);
    } catch (error) {
      progress.textContent = "Study failed: " + (error?.message || "unknown error");
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  });

  function renderReplicatedExperiment(result) {
    const output = $("replication-results");
    output.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "experiment-summary";
    intro.textContent = result.treatmentLabel + " · " + result.years
      + " years · " + result.replicates + " independent seeds"
      + " · base seed " + result.seed
      + ". Each treated run was compared with a baseline from the same starting seed.";
    output.append(intro);

    const wrap = document.createElement("div");
    wrap.className = "replication-table-wrap";
    const table = document.createElement("table");
    table.className = "comparison-table replication-table";
    const thead = document.createElement("thead");
    const heading = document.createElement("tr");
    ["Measure", "Baseline avg", "Treatment avg", "Mean effect", "Approx. 95% CI"]
      .forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        heading.append(th);
      });
    thead.append(heading);
    table.append(thead);

    const names = {
      plants:"Plant biomass", grazers:"Grazers", predators:"Predators",
      water:"Surface water", nutrients:"Soil nutrients", detritus:"Detritus"
    };
    const tbody = document.createElement("tbody");
    for (const [key, label] of Object.entries(names)) {
      const value = result.summary[key];
      const tr = document.createElement("tr");
      const effect = value.meanDifference.toFixed(4)
        + (value.percent === null ? "" : " (" + (value.percent > 0 ? "+" : "")
          + value.percent.toFixed(1) + "%)");
      const cells = [
        label, value.baselineMean.toFixed(4), value.treatedMean.toFixed(4),
        effect, "[" + value.ciLow.toFixed(4) + ", " + value.ciHigh.toFixed(4) + "]"
      ];
      cells.forEach((entry, index) => {
        const td = document.createElement("td");
        td.textContent = entry;
        if (index === 3) td.className = value.ciLow <= 0 && value.ciHigh >= 0
          ? "effect-uncertain" : "effect-directional";
        tr.append(td);
      });
      tbody.append(tr);
    }
    table.append(tbody);
    wrap.append(table);
    output.append(wrap);

    const note = document.createElement("p");
    note.className = "micro-note";
    note.textContent = "Mean effect = average of within-seed treatment-minus-baseline differences. "
      + "The approximate 95% t interval describes variation across these seeded model worlds "
      + "and assumes paired differences are roughly normally distributed. An interval spanning "
      + "zero means this set of runs does not give a clear direction. These are model indices, "
      + "not measurements or real-world ecological confidence intervals.";
    output.append(note);
  }

  function renderExperiment(result) {
    const output = $("experiment-results");
    output.replaceChildren();
    const intro = document.createElement("p");
    intro.className = "experiment-summary";
    intro.textContent = result.treatmentLabel + " vs baseline · " + result.years
      + " simulated years · seed " + result.seed
      + ". Both runs began from the same generated world and environmental settings.";
    output.append(intro);
    const table = document.createElement("table");
    table.className = "comparison-table";
    const thead = document.createElement("thead"), heading = document.createElement("tr");
    ["Measure","Baseline","Treatment","Difference"].forEach(label => {
      const th = document.createElement("th"); th.textContent = label; heading.append(th);
    });
    thead.append(heading); table.append(thead);
    const tbody = document.createElement("tbody");
    const names = {plants:"Plant biomass",grazers:"Grazers",predators:"Predators",water:"Surface water",nutrients:"Soil nutrients",detritus:"Detritus"};
    for (const [key,label] of Object.entries(names)) {
      const v = result.comparison[key], tr = document.createElement("tr");
      const cells = [label,v.baseline.toFixed(4),v.treated.toFixed(4),v.difference.toFixed(4)+(v.percent===null?"":" ("+(v.percent>0?"+":"")+v.percent.toFixed(1)+"%)")];
      cells.forEach(value => { const td = document.createElement("td"); td.textContent = value; tr.append(td); });
      tbody.append(tr);
    }
    table.append(tbody); output.append(table);
    const note = document.createElement("p"); note.className = "micro-note";
    note.textContent = "Difference = treatment minus baseline. Percentage is relative to the baseline endpoint. These are model indices, not measured ecological quantities; one seed is one replicate, not proof of a general effect.";
    output.append(note);
  }

  const dialog = $("about-dialog");
  $("help-button").addEventListener("click", () => dialog.showModal());
  $("close-help").addEventListener("click", () => dialog.close());
  $("close-help-bottom").addEventListener("click", () => dialog.close());

  function syncControls() { draw(); }

  function toast(message) {
    const previous = $("toast");
    if (previous) previous.remove();
    const element = document.createElement("div");
    element.id = "toast";
    element.textContent = message;
    document.body.append(element);
    setTimeout(() => element.remove(), 1900);
  }

  return { draw, drawWildlife, syncControls, runAutonomousAI };
}
