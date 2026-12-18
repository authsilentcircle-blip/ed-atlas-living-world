import { getStats, seasonName } from "./world.js";
import { runPairedExperiment } from "./experiments.js";
import { renderWorld, renderHistory, renderWildlife } from "./render.js";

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
    if (blend >= 1) previousSeason = visualSeason;
  }

  function draw() {
    const world = getWorld(), stats = getStats(world);
    renderWorld(worldContext, world);
    renderHistory(historyContext, world.history);
    drawWildlife();

    $("year-value").textContent = String(world.year).padStart(4, "0");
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
    $("rain-output").textContent = world.params.rainfall + "%";
    $("temperature-output").textContent = world.params.temperature + "°C";
    $("fertility-output").textContent = world.params.fertility + "%";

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
  $("rain-slider").addEventListener("input", event => {
    actions.setParam("rainfall", Number(event.target.value)); draw();
  });
  $("temperature-slider").addEventListener("input", event => {
    actions.setParam("temperature", Number(event.target.value)); draw();
  });
  $("fertility-slider").addEventListener("input", event => {
    actions.setParam("fertility", Number(event.target.value)); draw();
  });
  document.querySelectorAll("[data-event]").forEach(button => {
    button.addEventListener("click", () => { actions.event(button.dataset.event); draw(); });
  });
  $("clear-log").addEventListener("click", () => { actions.clearLog(); draw(); });


  $("run-experiment").addEventListener("click", () => {
    const world = getWorld();
    const result = runPairedExperiment({
      seed: world.seed, years: Number($("experiment-years").value),
      treatment: $("experiment-treatment").value, params: { ...world.params }
    });
    renderExperiment(result);
  });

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

  function syncControls() {
    const params = getWorld().params;
    $("rain-slider").value = params.rainfall;
    $("temperature-slider").value = params.temperature;
    $("fertility-slider").value = params.fertility;
  }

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
