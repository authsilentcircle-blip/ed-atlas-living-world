import { getStats, seasonName } from "./world.js";
import { renderWorld, renderHistory } from "./render.js";

const $ = id => document.getElementById(id);
const fmt = value => Math.round(value).toLocaleString("en-IN");

export function createUI(getWorld, actions) {
  const worldCanvas = $("world-canvas"), historyCanvas = $("history-canvas");
  const worldContext = worldCanvas.getContext("2d"), historyContext = historyCanvas.getContext("2d");

  function draw() {
    const world = getWorld(), stats = getStats(world);
    renderWorld(worldContext, world);
    renderHistory(historyContext, world.history);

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

  return { draw, syncControls };
}
