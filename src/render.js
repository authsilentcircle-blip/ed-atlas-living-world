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

export function renderWorld(ctx,w){
 const {width,height}=CONFIG,W=ctx.canvas.width,H=ctx.canvas.height,sx=W/width,sy=H/height,seed=Number(w.seed)||1;ctx.clearRect(0,0,W,H);
 const im=ctx.createImageData(width,height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x,p=i*4,e=w.elevation[i],v=w.water[i],pl=w.plants[i],shade=clamp(.94+(w.elevation[y*width+Math.max(0,x-1)]-w.elevation[y*width+Math.min(width-1,x+1)])*1.35+(w.elevation[Math.max(0,y-1)*width+x]-w.elevation[Math.min(height-1,y+1)*width+x])*1.1,.72,1.16);let c;
 if(e<.43||v>.48){c=color(C.shallows,C.deep,clamp((.54-e)*2.3+v*.65));if(e>.405)c=color(C.sand,C.shallows,clamp((.43-e)*32));}
 else{c=color(C.earth,C.meadow,clamp(pl*1.35+v*.12-clamp((.5-v)*1.5)*.22));c=mix(c,rgb(C.soil),clamp((e-.43)*1.8)*.38);if(pl>.48)c=mix(c,rgb(C.forest),clamp((pl-.48)*1.25));if(e>.84)c=mix(c,rgb("#d8d6c5"),clamp((e-.84)*4.5));}
 const g=(hash(x,y,seed)-.5)*5;im.data[p]=clamp(c[0]*shade+g,0,255);im.data[p+1]=clamp(c[1]*shade+g,0,255);im.data[p+2]=clamp(c[2]*shade+g,0,255);im.data[p+3]=255;}
 const layer=document.createElement("canvas");layer.width=width;layer.height=height;layer.getContext("2d").putImageData(im,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(layer,0,0,W,H);drawRiverNetworks(ctx,w,sx,sy);drawVegetation(ctx,w,sx,sy,seed);
 const shade=ctx.createLinearGradient(0,0,0,H);shade.addColorStop(0,"rgba(7,20,24,.01)");shade.addColorStop(1,"rgba(4,14,18,.18)");ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
}

function drawRiverNetworks(ctx, world, sx, sy) {
  const { width, height } = CONFIG;
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  let riverIndex = 0;
  for (let sourceX = 6; sourceX < width - 6; sourceX += 11) {
    let start = -1, best = .68;
    for (let y = 2; y < height - 2; y++) {
      const i = y * width + sourceX;
      if (world.elevation[i] > best && world.water[i] > .07) {
        best = world.elevation[i]; start = i;
      }
    }
    if (start < 0) continue;
    const route = [], visited = new Set();
    let current = start;
    for (let step = 0; step < 70 && current >= 0 && !visited.has(current); step++) {
      visited.add(current); route.push(current);
      const x = current % width, y = Math.floor(current / width);
      if (world.elevation[current] < .445) break;
      let next = -1, lowest = world.elevation[current];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (!dx && !dy || xx < 1 || xx >= width - 1 || yy < 1 || yy >= height - 1) continue;
        const j = yy * width + xx;
        if (!visited.has(j) && world.elevation[j] < lowest) { lowest = world.elevation[j]; next = j; }
      }
      if (next < 0) break;
      current = next;
    }
    if (route.length < 7) continue;
    ctx.beginPath();
    route.forEach((i, index) => {
      const x = (i % width + .5) * sx, y = (Math.floor(i / width) + .5) * sy;
      if (!index) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "rgba(34,116,143,.55)";
    ctx.lineWidth = Math.max(1.4, sx * (.11 + (riverIndex % 3) * .035));
    ctx.stroke();
    ctx.strokeStyle = "rgba(171,222,218,.48)";
    ctx.lineWidth = Math.max(.55, sx * .045); ctx.stroke();
    riverIndex++;
  }
  ctx.restore();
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

function drawVegetation(ctx,w,sx,sy,seed){
 const {width,height}=CONFIG;ctx.save();
 for(let y=1;y<height-1;y+=2)for(let x=1;x<width-1;x+=2){const i=y*width+x,p=w.plants[i];if(p<.24||w.elevation[i]<.43)continue;const r=hash(x,y,seed+91);if(r>clamp((p-.12)*.62))continue;const px=(x+.5)*sx,py=(y+.5)*sy;
 if(p>.58&&r<.48){const z=Math.max(1.1,sx*(.24+r*.16));ctx.fillStyle="rgba(13,39,29,.24)";ctx.beginPath();ctx.ellipse(px+z*.3,py+z*.55,z*1.4,z*.55,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=r>.28?"#477b50":"#356849";ctx.beginPath();ctx.arc(px,py,z,0,Math.PI*2);ctx.fill();ctx.fillStyle="rgba(199,219,153,.3)";ctx.beginPath();ctx.arc(px-z*.3,py-z*.28,z*.42,0,Math.PI*2);ctx.fill();}
 else{ctx.fillStyle="rgba(179,199,125,.42)";ctx.fillRect(px,py,Math.max(.7,sx*.09),Math.max(.7,sy*.1));}}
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

function drawMovingAnimals(ctx,w,field,sx,sy,fill,time,animate,predator){
 const {width,height}=CONFIG,seed=(Number(w.seed)||1)+(predator?701:401),budget=predator?34:190;let n=0;ctx.save();
 for(let y=1;y<height-1&&n<budget;y+=predator?1:2)for(let x=1;x<width-1&&n<budget;x+=predator?1:2){const i=y*width+x,a=field[i];if(a<(predator?.075:.10)||w.elevation[i]<.43||hash(x,y,seed)>clamp(a*(predator?1.9:1.15)))continue;const phase=hash(x*7,y*11,seed+29)*Math.PI*2,dx=animate?Math.sin(time*.0007+phase)*.16:0,dy=animate?Math.cos(time*.0006+phase)*.10:0;drawAnimal(ctx,(x+.5+dx)*sx,(y+.5+dy)*sy,sx,fill,phase,animate?Math.sin(time*.008+phase):0,predator,Math.max(1.1,sx*(predator?.72:.82)));n++;}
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

function isoHouse(c,x,y,s,roof="#b96f45"){
 c.fillStyle="rgba(12,20,17,.28)";c.beginPath();c.ellipse(x,y+s*.6,s*.95,s*.4,0,0,Math.PI*2);c.fill();c.fillStyle="#c7b58e";c.beginPath();c.moveTo(x-s*.7,y);c.lineTo(x,y-s*.5);c.lineTo(x+s*.7,y);c.lineTo(x,y+s*.7);c.closePath();c.fill();c.fillStyle="#9b886a";c.beginPath();c.moveTo(x-s*.7,y);c.lineTo(x,y+s*.7);c.lineTo(x,y+s*1.1);c.lineTo(x-s*.7,y+s*.5);c.closePath();c.fill();c.fillStyle=roof;c.beginPath();c.moveTo(x-s*.82,y);c.lineTo(x,y-s*.8);c.lineTo(x+s*.82,y);c.lineTo(x,y+s*.35);c.closePath();c.fill();c.fillStyle="#513b2d";c.fillRect(x-s*.1,y+s*.35,s*.2,s*.48);
}
function isoKeep(c,x,y,s){c.fillStyle="#c9b995";c.fillRect(x-s*.45,y-s*.7,s*.9,s*1.5);c.fillStyle="#a14f39";c.beginPath();c.moveTo(x-s*.58,y-s*.7);c.lineTo(x,y-s*1.5);c.lineTo(x+s*.58,y-s*.7);c.fill();c.fillStyle="#514b3b";c.fillRect(x-s*.09,y-s*.35,s*.18,s*.3);}
function namesRoof(k){return k%3===0?"#a85f43":k%3===1?"#c77c4d":"#8f6246";}
export function renderCivilization(ctx,w,time=0){
 const civ=w.civilization;if(!civ?.settlements?.length)return;const sx=ctx.canvas.width/CONFIG.width,sy=ctx.canvas.height/CONFIG.height;ctx.save();ctx.lineCap="round";
 if(civ.settlements.length>1){ctx.beginPath();civ.settlements.forEach((s,i)=>{const x=(s.x+.5)*sx,y=(s.y+.5)*sy;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.strokeStyle="#9c8058";ctx.lineWidth=Math.max(5,sx*.8);ctx.stroke();ctx.strokeStyle="#e0c18a";ctx.lineWidth=Math.max(2,sx*.3);ctx.stroke();}
 for(const s of civ.settlements){const x=(s.x+.5)*sx,y=(s.y+.5)*sy,z=Math.max(2.2,Math.min(4.4,1.7+Math.sqrt(s.population)*.14)),rx=z*12,hx=rx*1.65,hy=rx*.88;
 const glow=ctx.createRadialGradient(x,y,2,x,y,rx*2);glow.addColorStop(0,"rgba(246,214,160,.2)");glow.addColorStop(1,"rgba(246,214,160,0)");ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,rx*2,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle="#766b56";ctx.lineWidth=Math.max(3,z*1.2);ctx.beginPath();ctx.moveTo(x-hx,y);ctx.lineTo(x,y-hy);ctx.lineTo(x+hx,y);ctx.lineTo(x+hx*.4,y+hy*.8);ctx.moveTo(x-hx,y);ctx.lineTo(x-hx*.4,y+hy*.8);ctx.stroke();
 ctx.strokeStyle="#d0bd96";ctx.lineWidth=Math.max(1.5,z*.45);ctx.beginPath();ctx.moveTo(x-hx,y-2);ctx.lineTo(x,y-hy-2);ctx.lineTo(x+hx,y-2);ctx.stroke();
 for(const [tx,ty] of [[x-hx,y],[x,y-hy],[x+hx,y],[x-hx*.4,y+hy*.8],[x+hx*.4,y+hy*.8]]){ctx.fillStyle="#b7a27d";ctx.fillRect(tx-z*1.4,ty-z*2,z*2.8,z*3);ctx.fillStyle="#a14f39";ctx.beginPath();ctx.moveTo(tx-z*1.7,ty-z*2);ctx.lineTo(tx,ty-z*4.2);ctx.lineTo(tx+z*1.7,ty-z*2);ctx.fill();}
 isoKeep(ctx,x,y,z*2.2);ctx.fillStyle="#d1b27c";ctx.beginPath();ctx.moveTo(x-z*5,y);ctx.lineTo(x,y-z*2.5);ctx.lineTo(x+z*5,y);ctx.lineTo(x,y+z*2.5);ctx.fill();
 for(let k=0;k<10;k++){const col=k%4,row=Math.floor(k/4),xx=x+(col-1.5)*z*4+(row%2)*z,yy=y+(row-1)*z*4+(col%2)*z*.8;if(Math.abs(xx-x)<hx*.8&&Math.abs(yy-y)<hy*.8)isoHouse(ctx,xx,yy,z,namesRoof(k));}
 for(let f=0;f<3;f++){const fx=x+hx*.8,fy=y+hy*.35+f*z*2;ctx.fillStyle="#b79d5b";ctx.fillRect(fx,fy,z*3,z*1.5);ctx.strokeStyle="#667044";for(let r=0;r<3;r++){ctx.beginPath();ctx.moveTo(fx,fy+r*z*.5);ctx.lineTo(fx+z*3,fy+r*z*.5);ctx.stroke();}}
 const mx=x-hx*.85,my=y+hy*.5;ctx.strokeStyle="#e4d4b0";ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(mx,my-z*3.5);ctx.lineTo(mx,my+z*3.5);ctx.moveTo(mx-z*2.5,my);ctx.lineTo(mx+z*2.5,my);ctx.moveTo(mx-z*1.8,my-z*1.8);ctx.lineTo(mx+z*1.8,my+z*1.8);ctx.moveTo(mx-z*1.8,my+z*1.8);ctx.lineTo(mx+z*1.8,my-z*1.8);ctx.stroke();
 for(let n=0;n<Math.min(8,Math.max(4,Math.ceil(s.population/50)));n++){const a=n*2.4+s.id,px=x+Math.cos(a+time*.0004)*z*5,py=y+Math.sin(a+time*.00035)*z*2.5;ctx.fillStyle="#30271f";ctx.beginPath();ctx.arc(px,py,Math.max(1.2,z*.3),0,Math.PI*2);ctx.fill();ctx.fillStyle=n%2?"#b56f50":"#e5c98d";ctx.fillRect(px-z*.18,py+1,z*.36,z*.8);}
 const label=s.name+" · "+s.population;ctx.font="bold 11px system-ui";const lw=ctx.measureText(label).width+14,ly=y-hy-z*5;ctx.fillStyle="rgba(5,17,19,.9)";ctx.beginPath();ctx.roundRect(x-lw/2,ly-10,lw,18,5);ctx.fill();ctx.strokeStyle="#e7c994";ctx.stroke();ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff0cf";ctx.fillText(label,x,ly-1);
 }ctx.restore();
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
