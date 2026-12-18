import { getStats, seasonName } from "./world.js";
import { runPairedExperiment, runReplicatedExperiment } from "./experiments.js";
import { renderWorld, renderHistory, renderWildlife, renderCivilization } from "./render.js";
import { civilizationStats, applyLeaderDirective, leaderContext } from "./civilization.js";

const $ = id => document.getElementById(id);
const fmt = value => Math.round(value).toLocaleString("en-IN");

export function createUI(getWorld, actions) {
  const worldCanvas = $("world-canvas"), historyCanvas = $("history-canvas");
  const wildlifeCanvas = $("wildlife-canvas");
  const worldContext = worldCanvas.getContext("2d"), historyContext = historyCanvas.getContext("2d");
  const wildlifeContext = wildlifeCanvas.getContext("2d");
  let visualSeason = getWorld().season, previousSeason = visualSeason, seasonChangedAt = 0;

  function drawWildlife(now = performance.now(), animate = getWorld().running) {
    const world = getWorld();
    if (world.season !== visualSeason) {
      previousSeason = visualSeason;
      visualSeason = world.season;
      seasonChangedAt = now;
    }
    const blend = seasonChangedAt ? Math.min(1, (now - seasonChangedAt) / 850) : 1;
    renderWildlife(wildlifeContext, world, now, animate, previousSeason, visualSeason, blend);
    renderCivilization(wildlifeContext, world, now);
    if (blend >= 1) previousSeason = visualSeason;
  }

  function draw() {
    const world = getWorld(), stats = getStats(world);
    renderWorld(worldContext, world);
    renderHistory(historyContext, world.history);
    drawWildlife();

    $("year-value").textContent = String(world.year).padStart(4, "0");
    const era=$("apocalypse-status");if(era)era.textContent=world.apocalypse?("YEAR 3000 · "+world.apocalypse.stage.toUpperCase()+" · IMPACTS "+world.apocalypse.impactCount):"THE WORLD HAS NOT ENDED";
    const memory=$("leader-memory");if(memory)memory.textContent=String(world.civilization.memory?.length||0)+" remembered events and decisions";
    const people = civilizationStats(world.civilization);
    $("human-population").textContent = people.population.toLocaleString("en-IN");
    $("human-settlements").textContent = String(people.settlements);
    $("human-tech").textContent = String(people.technology);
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
      setKeyStatus("Key is active in this tab. Test the connection before asking the leader.");
      return true;
    } catch {
      setKeyStatus("This browser blocked session storage. Keep the key in the field and use Ask AI directly.");
      return false;
    }
  }

  async function geminiGenerate(key, prompt, maxOutputTokens = 160) {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens }
      })
    });
    const body = await response.text();
    let payload = {};
    try { payload = body ? JSON.parse(body) : {}; }
    catch { throw new Error("Google returned a non-JSON response (HTTP " + response.status + "). Check API access and key restrictions."); }
    if (!response.ok) {
      const detail = payload?.error?.message || "Request failed";
      throw new Error("Gemini HTTP " + response.status + ": " + detail);
    }
    const text = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!text) throw new Error(payload?.promptFeedback?.blockReason || "Gemini returned no text. Try again.");
    return text;
  }

  try {
    const savedKey = sessionStorage.getItem("atlas-gemini-key");
    if (savedKey) {
      keyInput.value = savedKey;
      setKeyStatus("Gemini key restored for this browser tab session.");
    }
  } catch {}

  saveKeyButton.addEventListener("click", () => {
    const key = keyInput.value.trim();
    if (!key) { setKeyStatus("Paste the API key into the field first."); keyInput.focus(); return; }
    if (storeGeminiKey(key)) toast("Gemini key is ready for this tab.");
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
    setKeyStatus("Testing Gemini 3.8 Flash connection…");
    try {
      const reply = await geminiGenerate(key, "Reply with exactly: ATLAS CONNECTED", 24);
      setKeyStatus("Connection successful. Gemini replied: " + reply.slice(0, 90));
    } catch (error) {
      setKeyStatus("Connection failed: " + (error?.message || "unknown error"));
    } finally {
      testKeyButton.disabled = false;
      testKeyButton.textContent = "Test connection";
    }
  });

  askButton.addEventListener("click", async () => {
    const key = activeGeminiKey();
    if (!key) { setKeyStatus("Paste your Gemini API key first."); keyInput.focus(); return; }
    storeGeminiKey(key);
    askButton.disabled = true;
    askButton.textContent = "Leader is thinking…";
    setKeyStatus("Sending the leader a report about food, water, settlements and the current era…");
    try {
      const context = leaderContext(getWorld());
      const prompt = "You are the long-term AI adviser to a human civilization in ATLAS. Study the memory chronicle, earlier decisions, remembered disasters and population history in this report. Avoid repeating choices that the recorded outcomes show were harmful. If the apocalypse has begun, prioritize immediate human survival and rebuilding. Current report: " + JSON.stringify(context) +
        ". Choose exactly one action from plant_crops, build_housing, store_food, research, protect_forest, celebrate. Choose policy from balanced, food-first, growth, knowledge, conservation. Return ONLY JSON with keys action, policy, mood, reason. Keep reason under 160 characters.";
      const raw = await geminiGenerate(key, prompt, 220);
      const match = raw.match(/\{[\s\S]*\}/);
      const directive = JSON.parse(match ? match[0] : raw);
      if (!applyLeaderDirective(getWorld(), directive)) throw new Error("The AI reply did not contain a supported action. Try again.");
      setKeyStatus("AI decision applied: " + directive.action + " — " + String(directive.reason || "").slice(0, 160));
      draw();
    } catch (error) {
      setKeyStatus("AI leader error: " + (error?.message || "unknown error"));
    } finally {
      askButton.disabled = false;
      askButton.textContent = "Ask AI leader";
    }
  });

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

  return { draw, drawWildlife, syncControls };
}
