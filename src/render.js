import { CONFIG } from "./world.js";

const C = {
  deep: "#123b4c", water: "#246b7b", shallows: "#4d9b9b",
  sand: "#c9b783", earth: "#9b805f", soil: "#6f7253",
  meadow: "#8da86a", grass: "#668f5c", forest: "#315f4c",
  mint: "#b9d69a", gold: "#f1cf78", rust: "#dc8b68"
};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = hex => hex.match(/[a-f0-9]{2}/gi).map(v => parseInt(v, 16));
const color = (a, b, t) => mix(rgb(a), rgb(b), clamp(t));
const hash = (x, y, seed = 0) => {
  let n = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};

function sample(field, x, y) {
  const w = CONFIG.width, h = CONFIG.height;
  const px = clamp(x, 0, w - 1), py = clamp(y, 0, h - 1);
  const x0 = Math.floor(px), y0 = Math.floor(py);
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const tx = px - x0, ty = py - y0;
  const a = field[y0 * w + x0], b = field[y0 * w + x1];
  const c = field[y1 * w + x0], d = field[y1 * w + x1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

export function renderWorld(ctx, world) {
  const { width, height } = CONFIG;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const sx = W / width, sy = H / height;
  const seed = Number(world.seed) || 1;
  ctx.clearRect(0, 0, W, H);

  // Smoothly interpolate the simulation grid into a higher-resolution terrain field.
  const scale = 4, rw = width * scale, rh = height * scale;
  const image = ctx.createImageData(rw, rh);
  for (let py = 0; py < rh; py++) {
    const gy = py / scale;
    for (let px = 0; px < rw; px++) {
      const gx = px / scale, i = (py * rw + px) * 4;
      const e = sample(world.elevation, gx, gy);
      const water = sample(world.water, gx, gy);
      const plants = sample(world.plants, gx, gy);
      const moisture = sample(world.water, gx, gy);
      let c;
      if (e < .43 || water > .48) {
        const depth = clamp((.54 - e) * 2.3 + water * .65);
        c = color(C.shallows, C.deep, depth);
        if (e > .405) c = color(C.sand, C.shallows, clamp((.43 - e) * 32));
      } else {
        const altitude = clamp((e - .43) * 1.8);
        const dry = clamp((.5 - moisture) * 1.5);
        c = color(C.earth, C.meadow, clamp(plants * 1.35 + moisture * .12 - dry * .22));
        c = mix(c, rgb(C.soil), altitude * .45);
        if (plants > .48) c = mix(c, rgb(C.forest), clamp((plants - .48) * 1.35));
      }
      const grain = (hash(px, py, seed) - .5) * 7;
      image.data[i] = clamp(c[0] + grain, 0, 255);
      image.data[i + 1] = clamp(c[1] + grain, 0, 255);
      image.data[i + 2] = clamp(c[2] + grain, 0, 255);
      image.data[i + 3] = 255;
    }
  }
  const terrain = document.createElement("canvas");
  terrain.width = rw; terrain.height = rh;
  terrain.getContext("2d").putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrain, 0, 0, W, H);

  drawWaterDetails(ctx, world, sx, sy, seed);
  drawContours(ctx, world, sx, sy);
  drawVegetation(ctx, world, sx, sy, seed);

  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(7,20,24,.04)");
  shade.addColorStop(1, "rgba(4,14,18,.24)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * .15, W / 2, H / 2, W * .72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(2,10,14,.24)");
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
}

function drawWaterDetails(ctx, w, sx, sy, seed) {
  const { width, height } = CONFIG;
  ctx.save();
  for (let y = 2; y < height - 2; y += 3) for (let x = 2; x < width - 2; x += 4) {
    const i = y * width + x;
    if (w.water[i] < .36 || hash(x, y, seed + 17) < .58) continue;
    const px = (x + .5) * sx, py = (y + .5) * sy;
    const len = sx * (.35 + hash(x, y, seed + 18) * .8);
    ctx.strokeStyle = "rgba(190,231,211,.22)";
    ctx.lineWidth = Math.max(.7, sx * .07);
    ctx.beginPath(); ctx.moveTo(px - len, py);
    ctx.quadraticCurveTo(px, py - sy * .12, px + len, py - sy * .02);
    ctx.stroke();
  }
  ctx.restore();
}

function drawContours(ctx, w, sx, sy) {
  const { width, height } = CONFIG;
  ctx.save();
  ctx.strokeStyle = "rgba(238,224,183,.12)";
  ctx.lineWidth = Math.max(.6, sx * .045);
  for (let level = .48; level < .9; level += .085) {
    for (let y = 1; y < height - 1; y += 2) {
      ctx.beginPath(); let open = false;
      for (let x = 0; x < width; x++) {
        const v = w.elevation[y * width + x];
        if (Math.abs(v - level) < .012) {
          const px = (x + .5) * sx, py = (y + .5) * sy;
          if (!open) { ctx.moveTo(px, py); open = true; } else ctx.lineTo(px, py);
        } else open = false;
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawVegetation(ctx, w, sx, sy, seed) {
  const { width, height } = CONFIG;
  ctx.save();
  for (let y = 1; y < height - 1; y += 1) for (let x = 1; x < width - 1; x += 1) {
    const i = y * width + x, p = w.plants[i];
    if (p < .16 || w.elevation[i] < .43) continue;
    const r = hash(x, y, seed + 91), px = (x + .5) * sx, py = (y + .5) * sy;
    if (p > .42 && r < clamp((p - .35) * .95)) {
      const size = sx * (.18 + r * .18);
      ctx.fillStyle = "rgba(22,57,44,.36)";
      ctx.beginPath(); ctx.ellipse(px + size * .22, py + size * .42, size * 1.1, size * .5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = r > .55 ? "#477d55" : "#386d4d";
      ctx.beginPath(); ctx.arc(px, py, size, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(190,213,143,.28)";
      ctx.beginPath(); ctx.arc(px - size * .28, py - size * .28, size * .48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#705d42";
      ctx.fillRect(px - size * .09, py + size * .35, size * .18, size * .48);
    } else if (r < p * .72) {
      ctx.strokeStyle = "rgba(192,211,133,.55)";
      ctx.lineWidth = Math.max(.6, sx * .055);
      ctx.beginPath(); ctx.moveTo(px, py + sy * .12);
      ctx.quadraticCurveTo(px - sx * .1, py - sy * .15, px - sx * .16, py - sy * .25);
      ctx.moveTo(px, py + sy * .12);
      ctx.quadraticCurveTo(px + sx * .1, py - sy * .12, px + sx * .18, py - sy * .22);
      ctx.stroke();
    }
  }
  ctx.restore();
}


const SEASON_TINTS = [
  [174, 207, 160], // spring
  [237, 196, 126], // summer
  [203, 142, 91],  // autumn
  [142, 183, 205]  // winter
];

export function renderWildlife(ctx, world, time = 0, animate = true,
  seasonFrom = world.season, seasonTo = world.season, seasonBlend = 1) {
  const { width, height } = CONFIG;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const sx = W / width, sy = H / height;
  ctx.clearRect(0, 0, W, H);

  // Gentle, presentation-only seasonal tint. Ecology remains in world.js.
  const tint = mix(SEASON_TINTS[seasonFrom] || SEASON_TINTS[0],
    SEASON_TINTS[seasonTo] || SEASON_TINTS[0], clamp(seasonBlend));
  ctx.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},.045)`;
  ctx.fillRect(0, 0, W, H);

  drawMovingAnimals(ctx, world, world.grazers, sx, sy, C.gold, time, animate, false);
  drawMovingAnimals(ctx, world, world.predators, sx, sy, C.rust, time, animate, true);
  drawSeasonParticles(ctx, world, W, H, time);
}

function drawMovingAnimals(ctx, world, field, sx, sy, fill, time, animate, predator) {
  const { width, height } = CONFIG;
  const seed = (Number(world.seed) || 1) + (predator ? 701 : 401);
  ctx.save();
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x, amount = field[i];
    if (amount < .075 || world.elevation[i] < .43) continue;
    const baseChance = clamp(amount * (predator ? 1.9 : 2.7));
    if (hash(x, y, seed) > baseChance) continue;
    const count = Math.min(predator ? 2 : 3, 1 + Math.floor(amount * 1.15));
    for (let k = 0; k < count; k++) {
      const phase = hash(x * 7 + k * 13, y * 11 + k * 5, seed + 29) * Math.PI * 2;
      const driftX = animate ? Math.sin(time * .00115 + phase) * .22 : 0;
      const driftY = animate ? Math.cos(time * .00091 + phase) * .12 : 0;
      const px = (x + .5 + driftX) * sx;
      const py = (y + .5 + driftY) * sy;
      const stride = animate ? Math.sin(time * .012 + phase) : 0;
      drawAnimal(ctx, px, py, sx, fill, phase, stride, predator,
        Math.max(.8, sx * (predator ? .59 : .67)));
    }
  }
  ctx.restore();
}

function drawAnimal(ctx, x, y, cell, fill, phase, stride, predator, size) {
  const facing = Math.sin(phase * 1.7) > 0 ? 1 : -1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  const s = size;
  ctx.fillStyle = "rgba(8,22,23,.38)";
  ctx.beginPath();
  ctx.ellipse(s * .08, s * .48, s * 1.13, s * .32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body, shoulder and neck are deliberately stylized rather than species-specific.
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 1.05, s * .53, -.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * .48, -s * .14);
  ctx.quadraticCurveTo(s * .72, -s * .72, s * 1.03, -s * .47);
  ctx.lineTo(s * .91, s * .05);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s * 1.05, -s * .43, s * .34, 0, Math.PI * 2);
  ctx.fill();

  if (predator) {
    ctx.fillStyle = "rgba(79,45,38,.48)";
    ctx.beginPath();
    ctx.ellipse(-s * .12, -s * .13, s * .72, s * .2, -.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = Math.max(.8, s * .13);
    ctx.beginPath();
    ctx.moveTo(-s * .88, -s * .04);
    ctx.quadraticCurveTo(-s * 1.35, -s * .3, -s * 1.5, -s * .04);
    ctx.stroke();
    ctx.fillStyle = "#f2d5b4";
    ctx.beginPath(); ctx.moveTo(s * .88, -s * .69); ctx.lineTo(s * 1.0, -s * 1.02);
    ctx.lineTo(s * 1.13, -s * .67); ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(255,239,190,.84)";
    ctx.lineWidth = Math.max(.75, s * .085);
    ctx.beginPath();
    ctx.moveTo(s * .92, -s * .68); ctx.lineTo(s * .84, -s * .98);
    ctx.lineTo(s * .73, -s * 1.05);
    ctx.moveTo(s * 1.03, -s * .69); ctx.lineTo(s * 1.12, -s * .98);
    ctx.lineTo(s * 1.25, -s * 1.02);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(56,48,35,.9)";
  ctx.lineWidth = Math.max(.8, s * .13);
  ctx.lineCap = "round";
  for (const leg of [-.62, .48]) {
    const swing = stride * s * .2 * (leg < 0 ? -1 : 1);
    ctx.beginPath();
    ctx.moveTo(s * leg, s * .28);
    ctx.lineTo(s * (leg + swing / s), s * .76);
    ctx.lineTo(s * (leg - swing / s * .35), s * 1.0);
    ctx.stroke();
  }
  ctx.fillStyle = "#24332d";
  ctx.beginPath(); ctx.arc(s * 1.18, -s * .48, Math.max(.65, s * .065), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSeasonParticles(ctx, world, W, H, time) {
  const season = world.season;
  const total = season === 3 ? 48 : season === 2 ? 28 : season === 0 ? 20 : 12;
  const seed = Number(world.seed) || 1;
  ctx.save();
  for (let i = 0; i < total; i++) {
    const phase = hash(i, season, seed + 990) * Math.PI * 2;
    const baseX = hash(i, 4, seed + 1001) * W;
    const baseY = hash(i, 9, seed + 1002) * H;
    const drift = time * (season === 3 ? .012 : .018);
    const x = (baseX + Math.sin(drift + phase) * (season === 3 ? 22 : 15) + W) % W;
    const y = (baseY + drift * (season === 3 ? 1.0 : .72) + H) % H;
    ctx.globalAlpha = season === 3 ? .34 : .27;
    if (season === 2) {
      ctx.fillStyle = i % 2 ? "#d88a55" : "#e7b56c";
      ctx.save(); ctx.translate(x, y); ctx.rotate(phase + drift * .02);
      ctx.beginPath(); ctx.ellipse(0, 0, 3.2, 1.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (season === 3) {
      ctx.fillStyle = "#e8f4f5";
      ctx.beginPath(); ctx.arc(x, y, 1 + (i % 3) * .45, 0, Math.PI * 2); ctx.fill();
    } else if (season === 0) {
      ctx.fillStyle = i % 2 ? "#f3c6c9" : "#f1df9e";
      ctx.beginPath(); ctx.arc(x, y, 1.1 + (i % 2) * .5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = "#f4dfa9";
      ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function renderCivilization(ctx, world) {
  const c = world.civilization;
  if (!c) return;
  const sx = ctx.canvas.width / CONFIG.width, sy = ctx.canvas.height / CONFIG.height;
  ctx.save();
  for (const settlement of c.settlements) {
    const x = (settlement.x + .5) * sx, y = (settlement.y + .5) * sy;
    const scale = Math.max(.8, Math.min(2.5, .8 + Math.sqrt(settlement.population) * .055));
    // Settlement glow and clustered timber/stone buildings.
    ctx.fillStyle = "rgba(255,210,128,.13)";
    ctx.beginPath(); ctx.arc(x, y, 10 * scale, 0, Math.PI * 2); ctx.fill();
    for (let n = 0; n < Math.min(5, 1 + Math.floor(settlement.population / 35)); n++) {
      const ox = (n % 3 - 1) * 4.2 * scale, oy = (Math.floor(n / 3) - .5) * 4 * scale;
      ctx.fillStyle = "#6b4936"; ctx.fillRect(x + ox - 2.2 * scale, y + oy, 4.4 * scale, 4 * scale);
      ctx.fillStyle = "#c98a58"; ctx.beginPath();
      ctx.moveTo(x + ox - 3 * scale, y + oy); ctx.lineTo(x + ox, y + oy - 3 * scale);
      ctx.lineTo(x + ox + 3 * scale, y + oy); ctx.closePath(); ctx.fill();
    }
    // Tiny moving people: deterministic crowd dots, presentation only.
    for (let n = 0; n < Math.min(12, Math.ceil(settlement.population / 9)); n++) {
      const phase = n * 2.399 + settlement.id;
      const px = x + Math.cos(phase + world.tick * .09) * (5 + n % 3) * scale;
      const py = y + Math.sin(phase + world.tick * .07) * (4 + n % 2) * scale;
      ctx.fillStyle = n % 4 === 0 ? "#f2d18a" : "#d7e4d2";
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.1, scale * .8), 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = "bold 9px system-ui";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(5,16,18,.8)";
    ctx.fillText(settlement.name, x + 1, y - 10 * scale + 1);
    ctx.fillStyle = "#f4e6c5";
    ctx.fillText(settlement.name, x, y - 10 * scale);
  }
  ctx.restore();
}

export function renderHistory(ctx, history) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#102b32"); bg.addColorStop(1, "#091a22");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(174,207,194,.13)";
  for (let i = 1; i < 5; i++) {
    const y = i * H / 5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  if (history.length < 2) return;
  const max = Math.max(.08, ...history.flatMap(d => [d.plants, d.grazers, d.predators])) * 1.15;
  for (const [key, stroke, fill] of [
    ["plants", "#8fcf91", "rgba(143,207,145,.12)"],
    ["grazers", "#f1cf78", "rgba(241,207,120,.08)"],
    ["predators", "#dc8b68", "rgba(220,139,104,.07)"]
  ]) {
    const points = history.map((d, i) => ({
      x: i / (history.length - 1) * W,
      y: H - 12 - d[key] / max * (H - 25)
    }));
    ctx.beginPath();
    points.forEach((p, i) => {
      if (!i) ctx.moveTo(p.x, p.y);
      else {
        const prev = points[i - 1], mid = (prev.x + p.x) / 2;
        ctx.quadraticCurveTo(mid, prev.y, mid, (prev.y + p.y) / 2);
      }
    });
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y); ctx.strokeStyle = stroke; ctx.lineWidth = 3;
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }
}
