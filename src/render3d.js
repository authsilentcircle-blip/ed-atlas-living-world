// ATLAS v1.6 — real-time 3D simulator view (Three.js, vendored for offline use).
// Presentation only: reads the world state, never changes it.
import * as THREE from "./vendor/three.module.min.js";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { CONFIG } from "./world.js";
import { BUILDINGS } from "./economy.js";
import { terrainLayer, drawRiverNetworks } from "./render.js";

const W = CONFIG.width, H = CONFIG.height, SEA = .43;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (x, y, seed = 0) => {
  let n = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const hOf = e => e >= SEA ? (e - SEA) * 10 : (e - SEA) * 22;
// Display elevation: the simulation grid has per-cell noise, so the 3D surface uses a gently smoothed copy.
let ES = new Float32Array(W * H);
function smoothElevation(E) {
  let a = Float32Array.from(E), b = new Float32Array(E.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H) { const w = dx || dy ? 1 : 2; sum += a[yy * W + xx] * w; n += w; } }
      const v = sum / n, o = E[y * W + x];
      // Keep land as land and sea as sea so coastlines match the simulation.
      b[y * W + x] = o >= SEA ? Math.max(SEA + .004, v) : Math.min(SEA - .004, v);
    }
    [a, b] = [b, a];
  }
  return a;
}
const toX = gx => gx + .5 - W / 2, toZ = gy => gy + .5 - H / 2;
function sampleE(E, x, y) {
  const px = clamp(x, 0, W - 1), py = clamp(y, 0, H - 1), x0 = px | 0, y0 = py | 0;
  const x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), tx = px - x0, ty = py - y0;
  return (E[y0 * W + x0] * (1 - tx) + E[y0 * W + x1] * tx) * (1 - ty) + (E[y1 * W + x0] * (1 - tx) + E[y1 * W + x1] * tx) * ty;
}
const ROLE_COLOR = { farmer: 0xe2c46a, woodcutter: 0x8a5a35, quarrier: 0xb9b6ad, miner: 0x7c4a48, crafter: 0x5f8fb0, builder: 0xd27a4a };
const CARRY_COLOR = { food: 0xf0d36b, wood: 0x7a4c2a, stone: 0xc9c5bb, ore: 0x8d4b45, goods: 0x9fc3d8 };
const treeC = new THREE.Color(), SNOWC = new THREE.Color(.86, .9, .92);
const SKY = [0x9cc8d8, 0x8fc3e0, 0xc9b38f, 0xa9b6bf];
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpC = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

// Instanced batch: one draw call for many similar objects.
function batch(scene, geo, mat, cap, { cast = true, receive = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.count = 0; mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, tmpC.set(0xffffff));
  scene.add(mesh);
  const b = {
    mesh, n: 0,
    reset() { b.n = 0; },
    add(x, y, z, sx, sy, sz, rot = 0, color = 0xffffff) {
      if (b.n >= cap) return;
      tmpQ.setFromAxisAngle(UP, rot); tmpP.set(x, y, z); tmpS.set(sx, sy, sz);
      mesh.setMatrixAt(b.n, tmpM.compose(tmpP, tmpQ, tmpS));
      mesh.setColorAt(b.n, typeof color === "number" ? tmpC.set(color) : color);
      b.n++;
    },
    done() { mesh.count = b.n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
  };
  return b;
}

export function createScene3D(wrap, getWorld) {
  let renderer;
  try {
    const probe = document.createElement("canvas");
    if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return null;
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch { return null; }
  const mobile = Math.min(screen.width, screen.height) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const el = renderer.domElement; el.id = "world-3d"; el.setAttribute("aria-label", "Interactive 3D world: drag to orbit, pinch or scroll to zoom");
  wrap.prepend(el);
  const labels = document.createElement("div"); labels.className = "labels-3d"; wrap.appendChild(labels);
  const hud = document.createElement("div"); hud.className = "view-controls";
  hud.innerHTML = '<button type="button" data-v="reset" title="Reset camera">⟲ View</button><button type="button" data-v="orbit" title="Slowly orbit the world">⟳ Orbit</button><button type="button" data-v="capital" title="Fly to the capital">◎ Capital</button><button type="button" data-v="ground" title="Low ground-level view">⛰ Ground</button>';
  wrap.appendChild(hud);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY[0]); scene.fog = new THREE.Fog(SKY[0], 110, 260);
  const camera = new THREE.PerspectiveCamera(42, 1.5, .1, 900);
  const controls = new OrbitControls(camera, el);
  controls.enableDamping = true; controls.dampingFactor = .08; controls.minDistance = 8; controls.maxDistance = 190;
  controls.maxPolarAngle = 1.42; controls.screenSpacePanning = false; controls.autoRotateSpeed = .5;
  const HOME = { pos: new THREE.Vector3(0, 80, 56), target: new THREE.Vector3(0, 0, 3) };
  camera.position.copy(HOME.pos); controls.target.copy(HOME.target);
  let fly = null, touched = false;
  controls.addEventListener("start", () => { touched = true; fly = null; });
  const flyTo = (pos, target) => { touched = true; fly = { fromP: camera.position.clone(), fromT: controls.target.clone(), pos, target, t: 0 }; };

  // Lighting
  const hemi = new THREE.HemisphereLight(0xdfefff, 0x3d4a2c, .9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2); sun.position.set(-55, 85, 35); sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 240;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); sun.shadow.bias = -.0008; sun.shadow.normalBias = .04;
  scene.add(sun); scene.add(sun.target);
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false }));
  sunDisc.position.set(-120, 62, -170); scene.add(sunDisc);

  // Terrain: heightfield mesh textured with the shaded-relief map and rivers.
  const SX = W * 2, SY = H * 2;
  const tGeo = new THREE.PlaneGeometry(W, H, SX, SY); tGeo.rotateX(-Math.PI / 2);
  const texCanvas = document.createElement("canvas"); texCanvas.width = W * 10; texCanvas.height = H * 10;
  const texCtx = texCanvas.getContext("2d");
  const tex = new THREE.CanvasTexture(texCanvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const terrainMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .93, metalness: 0 });
  const terrain = new THREE.Mesh(tGeo, terrainMat); terrain.receiveShadow = true; scene.add(terrain);
  // Diorama base and water volume.
  const BASE = -8;
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 1 });
  const skirt = new THREE.Mesh(new THREE.BufferGeometry(), skirtMat); scene.add(skirt);
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(W, .4, H), skirtMat); bottom.position.y = BASE - .2; scene.add(bottom);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2f8aa3, transparent: true, opacity: .8, roughness: .12, metalness: .1, depthWrite: false });
  const water = new THREE.Mesh(new THREE.BoxGeometry(W - .02, 1, H - .02).translate(0, .5, 0), waterMat); water.renderOrder = 2; scene.add(water);
  let waterLevel = 0;

  function buildTerrain(world) {
    const E = ES, pos = tGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const gx = pos.getX(i) + W / 2 - .5, gy = pos.getZ(i) + H / 2 - .5;
      pos.setY(i, hOf(sampleE(E, gx, gy)));
    }
    pos.needsUpdate = true; tGeo.computeVertexNormals(); tGeo.computeBoundingSphere();
    // Skirt along the four edges, from the surface down to the base.
    const v = [];
    const vert = (ix, iy) => { const k = iy * (SX + 1) + ix; return [pos.getX(k), pos.getY(k), pos.getZ(k)]; };
    const edges = [[...Array(SX + 1).keys()].map(i => vert(i, 0)), [...Array(SY + 1).keys()].map(i => vert(SX, i)),
      [...Array(SX + 1).keys()].map(i => vert(SX - i, SY)), [...Array(SY + 1).keys()].map(i => vert(0, SY - i))];
    for (const e of edges) for (let i = 0; i < e.length - 1; i++) {
      const a = e[i], b = e[i + 1];
      v.push(a[0], a[1], a[2], a[0], BASE, a[2], b[0], b[1], b[2], b[0], b[1], b[2], a[0], BASE, a[2], b[0], BASE, b[2]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    skirt.geometry.dispose(); skirt.geometry = g; skirtMat.side = THREE.DoubleSide;
  }

  // Shared geometry.
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
  const roof4 = new THREE.ConeGeometry(.74, 1, 4); roof4.rotateY(Math.PI / 4); roof4.translate(0, .5, 0);
  const cyl = new THREE.CylinderGeometry(.5, .5, 1, 12); cyl.translate(0, .5, 0);
  const cone = new THREE.ConeGeometry(.5, 1, 10); cone.translate(0, .5, 0);
  const std = (o = {}) => new THREE.MeshStandardMaterial({ roughness: .82, metalness: .02, ...o });

  const B = {
    trunk: batch(scene, cyl, std(), 2200),
    canopy: batch(scene, cone, std({ roughness: .9 }), 2200),
    round: batch(scene, new THREE.IcosahedronGeometry(.5, 1).translate(0, .5, 0), std({ roughness: .9, flatShading: true }), 1200),
    body: batch(scene, box, std(), 1400, { receive: true }),
    roof: batch(scene, roof4, std(), 900),
    tower: batch(scene, cyl, std(), 300),
    spire: batch(scene, cone, std(), 300),
    flat: batch(scene, box, std({ roughness: 1 }), 600, { cast: false, receive: true }),
    glow: batch(scene, box, new THREE.MeshBasicMaterial(), 600, { cast: false }),
    road: batch(scene, box, std({ roughness: 1 }), 1400, { cast: false, receive: true }),
    grazer: batch(scene, box, std(), 220),
    predator: batch(scene, box, std(), 60),
    agent: batch(scene, new THREE.CapsuleGeometry(.11, .26, 3, 6).translate(0, .24, 0), std(), 700),
    head: batch(scene, new THREE.SphereGeometry(.09, 8, 6), std({ color: 0xe9c9a0 }), 700),
    carry: batch(scene, new THREE.SphereGeometry(.12, 8, 6), std(), 700),
  };

  // Special set pieces.
  const fx = new THREE.Group(); scene.add(fx);
  const fusionDome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x3fb8ff, emissiveIntensity: .9, transparent: true, opacity: .6 }));
  fusionDome.visible = false; fx.add(fusionDome);
  const rocket = new THREE.Group();
  { const body = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, 1.8, 12), std({ color: 0xeeeeee, metalness: .4 })); body.position.y = .9; body.castShadow = true;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(.22, .6, 12), std({ color: 0xc8463a })); nose.position.y = 2.1;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.2, .9, 10), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: .9 })); flame.rotation.x = Math.PI; flame.position.y = -.45; flame.name = "flame";
    rocket.add(body, nose, flame); }
  rocket.visible = false; fx.add(rocket);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1, .2, 16), std({ color: 0x555b60 })); pad.visible = false; fx.add(pad);
  const turbines = [];
  for (let i = 0; i < 9; i++) {
    const t = new THREE.Group(), mast = new THREE.Mesh(new THREE.CylinderGeometry(.04, .07, 2.4, 6), std({ color: 0xf2f2f2 })); mast.position.y = 1.2; mast.castShadow = true;
    const rotor = new THREE.Group(); rotor.position.set(0, 2.4, .08);
    for (let k = 0; k < 3; k++) { const blade = new THREE.Mesh(new THREE.BoxGeometry(.06, .9, .02), std({ color: 0xffffff })); blade.position.y = .45; const arm = new THREE.Group(); arm.rotation.z = k * Math.PI * 2 / 3; arm.add(blade); rotor.add(arm); }
    t.add(mast, rotor); t.userData.rotor = rotor; t.visible = false; fx.add(t); turbines.push(t);
  }
  // Space: orbital habitats and the Dyson swarm around the sun.
  const habitats = new THREE.Group(); habitats.visible = false; scene.add(habitats);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4 + i * 1.2, .35, 8, 40), new THREE.MeshStandardMaterial({ color: 0xd8e3ea, metalness: .6, roughness: .3, emissive: 0x2a6a8a, emissiveIntensity: .4, fog: false }));
    ring.position.set(-28 + i * 28, 20 + i * 3, -14 + i * 9); ring.rotation.x = 1.25; habitats.add(ring);
  }
  const SWARM = 260;
  const swarm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ color: 0x9bd8ff, side: THREE.DoubleSide, fog: false, transparent: true, opacity: .85 }), SWARM);
  swarm.visible = false; swarm.frustumCulled = false; scene.add(swarm);
  const swarmData = [...Array(SWARM)].map((_, i) => ({ r: 11 + (i % 5) * 2.2, a: i * 2.399, tilt: (i % 7) / 7 * Math.PI, sp: .18 + (i % 9) * .02 }));

  // Meteors, impact flashes and weather particles.
  const meteors = [];
  const meteorGeo = new THREE.SphereGeometry(.6, 10, 8), meteorMat = new THREE.MeshBasicMaterial({ color: 0xffa24a });
  const trailGeo = new THREE.CylinderGeometry(.05, .5, 8, 8); trailGeo.translate(0, 4, 0);
  const trailMat = new THREE.MeshBasicMaterial({ color: 0xff7b2e, transparent: true, opacity: .55 });
  const flashGeo = new THREE.SphereGeometry(1, 16, 10);
  const impactLight = new THREE.PointLight(0xff8a3c, 0, 40); scene.add(impactLight);
  const P = 1800, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(P * 3);
  for (let i = 0; i < P; i++) { pPos[i * 3] = (Math.random() - .5) * W; pPos[i * 3 + 1] = Math.random() * 40; pPos[i * 3 + 2] = (Math.random() - .5) * H; }
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0xffffff, size: .25, transparent: true, opacity: .8, depthWrite: false });
  const particles = new THREE.Points(pGeo, pMat); particles.visible = false; scene.add(particles);

  // State caches.
  let lastWorld = null, lastTick = -1, lastTexKey = "", setKey = "", grazers = [], predators = [], capital = null, techLvl = 0;
  let progress = 1, animate = true, autoOrbit = false, visible = true, lastMeteor = 0, seasonNow = 0;
  const labelEls = new Map();

  function updateTexture(world) {
    const seed = Number(world.seed) || 1, key = seed + ":" + world.tick + ":" + world.season;
    if (key === lastTexKey) return; lastTexKey = key;
    const layer = terrainLayer(world, seed), cw = texCanvas.width, ch = texCanvas.height;
    texCtx.imageSmoothingEnabled = true; texCtx.imageSmoothingQuality = "high";
    texCtx.drawImage(layer, 0, 0, cw, ch);
    drawRiverNetworks(texCtx, world, cw / W, ch / H);
    if (world.season === 3) { texCtx.fillStyle = "rgba(235,242,245,.22)"; texCtx.fillRect(0, 0, cw, ch); }
    tex.needsUpdate = true;
  }

  function buildVegetation(world) {
    const seed = (Number(world.seed) || 1) + 11, season = world.season;
    B.trunk.reset(); B.canopy.reset(); B.round.reset();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, e = world.elevation[i], pl = world.plants[i];
      if (e < SEA + .005 || pl < .16) continue;
      const n = pl > .55 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        if (hash(x * 3 + k, y * 5, seed) > clamp(pl * .95 - .08)) continue;
        const gx = x + hash(x, y * 7 + k, seed) - .5, gy = y + hash(x * 9 + k, y, seed) - .5, gyH = hOf(sampleE(ES, gx, gy));
        if (gyH < waterLevel + .05) continue;
        const s = .55 + pl * .7 + hash(x + k, y, seed + 3) * .3, px = toX(gx), pz = toZ(gy), conifer = e > .62 || hash(x, y, seed + 5) < .35;
        let col = treeC;
        if (season === 3) col.setRGB(.24, .36, .3).lerp(SNOWC, conifer ? .35 : .6);
        else if (season === 2 && !conifer) col.setHSL(.06 + hash(x, y, seed + 8) * .07, .62, .42);
        else col.setHSL(.26 + hash(x, y, seed + 9) * .08, .42, conifer ? .24 : .3 + pl * .08);
        B.trunk.add(px, gyH, pz, .1 * s, .45 * s, .1 * s, 0, 0x5a3e27);
        if (conifer) B.canopy.add(px, gyH + .3 * s, pz, .75 * s, 1.25 * s, .75 * s, 0, col);
        else B.round.add(px, gyH + .32 * s, pz, .8 * s, .72 * s, .8 * s, 0, col);
      }
    }
    B.trunk.done(); B.canopy.done(); B.round.done();
  }

  function pickAnimals(world) {
    const out = (field, pred) => {
      const seed = (Number(world.seed) || 1) + (pred ? 701 : 401), budget = pred ? 50 : 210, list = [];
      for (let y = 1; y < H - 1 && list.length < budget; y += pred ? 1 : 2) for (let x = 1; x < W - 1 && list.length < budget; x += pred ? 1 : 2) {
        const i = y * W + x, a = field[i];
        if (a < (pred ? .075 : .1) || world.elevation[i] < SEA + .01 || hash(x, y, seed) > clamp(a * (pred ? 1.9 : 1.15))) continue;
        list.push({ x, y, phase: hash(x * 7, y * 11, seed + 29) * Math.PI * 2 });
      }
      return list;
    };
    grazers = out(world.grazers, false); predators = out(world.predators, true);
  }

  const tier = t => t < 9 ? 0 : t < 15 ? 1 : t < 19 ? 2 : t < 22 ? 3 : 4;
  function buildSettlements(world) {
    const civ = world.civilization, tech = civ?.technology || 0, T = tier(tech);
    const list = civ?.settlements || [];
    const key = T + "|" + tech + "|" + list.map(s => [s.id, s.x, s.y, s.population > 0 ? 1 : 0, s.buildings?.house, s.buildings?.granary, s.buildings?.workshop, s.buildings?.smithy, s.project ? s.project.type + Math.round((s.project.progress || 0) * 10) : ""].join(",")).join(";") + "|" + waterLevel.toFixed(1);
    techLvl = tech; capital = list[0] || null;
    if (key === setKey) return; setKey = key;
    for (const b of ["body", "roof", "tower", "spire", "flat", "glow", "road"]) B[b].reset();
    const gY = (gx, gy) => hOf(sampleE(ES, gx, gy));
    // Roads between settlements, laid as short segments that follow the ground.
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i], steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2.5);
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps, x0 = a.x + (b.x - a.x) * t0, y0 = a.y + (b.y - a.y) * t0, x1 = a.x + (b.x - a.x) * t1, y1 = a.y + (b.y - a.y) * t1;
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, gy = gY(mx, my); if (gy < waterLevel - .1) continue;
        const len = Math.hypot(x1 - x0, y1 - y0) + .05;
        B.road.add(toX(mx), gy - .02, toZ(my), T >= 2 ? .42 : .3, .07, len, -Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2, T >= 2 ? 0x3b3f44 : 0xb89a68);
      }
    }
    const R = T === 0 ? [0xb08a4e, 0x9d7b45] : T === 1 ? [0xa85f43, 0xc77c4d, 0x8f6246] : T === 2 ? [0x6e3b2e, 0x5a5048] : [0xdfe8ee, 0xc4d4de];
    for (const s of list) {
      if (!(s.population > 0)) continue;
      const cx = toX(s.x), cz = toZ(s.y), cy = gY(s.x, s.y), r = clamp(1.6 + Math.sqrt(s.population) * .09, 1.8, 4.2);
      // Plaza and wall ring.
      B.flat.add(cx, cy - .05, cz, 1.6, .08, 1.6, .3, T >= 3 ? 0xd9dcd6 : 0xd1b27c);
      const segs = 16;
      for (let k = 0; k < segs; k++) {
        const a0 = k / segs * Math.PI * 2, a1 = (k + 1) / segs * Math.PI * 2, gx = s.x + Math.cos((a0 + a1) / 2) * r, gyy = s.y + Math.sin((a0 + a1) / 2) * r * .8;
        const y = gY(gx, gyy), len = Math.hypot(Math.cos(a1) - Math.cos(a0), (Math.sin(a1) - Math.sin(a0)) * .8) * r + .05, rot = -Math.atan2((Math.sin(a1) - Math.sin(a0)) * .8, Math.cos(a1) - Math.cos(a0)) + Math.PI / 2;
        if (T <= 2) { B.body.add(toX(gx), y - .1, toZ(gyy), .16, T === 0 ? .32 : .55, len, rot, T === 0 ? 0x7a5a36 : 0x9c937f); if (k % 4 === 0 && T > 0) { B.tower.add(toX(gx), y - .1, toZ(gyy), .42, .95, .42, 0, 0xb7a27d); B.spire.add(toX(gx), y + .85, toZ(gyy), .5, .45, .5, 0, 0xa14f39); } }
        else if (k % 2 === 0) B.glow.add(toX(gx), y + .05, toZ(gyy), .08, .08, .08, 0, T >= 4 ? 0x7fe9ff : 0xffe08a);
      }
      // Keep / civic centre.
      if (T <= 1) { B.tower.add(cx, cy, cz, .9, 1.9, .9, 0, 0xc9b995); B.spire.add(cx, cy + 1.9, cz, 1.1, .9, 1.1, 0, 0xa14f39); }
      else if (T === 2) { B.body.add(cx, cy, cz, 1.1, 1.6, 1.1, 0, 0x8a4c3c); B.tower.add(cx + .35, cy + 1.6, cz + .3, .2, 1, .2, 0, 0x444444); }
      else { const ht = T === 4 ? 6.5 : 4.2; B.tower.add(cx, cy, cz, .9, ht, .9, 0, 0xe8eef2); B.glow.add(cx, cy + ht, cz, .35, .35, .35, 0, T >= 4 ? 0x7fe9ff : 0xff5a4a); }
      // Houses.
      const houses = Math.min(40, Math.max(3, s.buildings?.house || Math.ceil((s.housing || 12) / 6)));
      for (let k = 0; k < houses; k++) {
        const a = k * 2.399 + s.id, d = .95 + Math.sqrt(k / houses) * (r - 1.35), gx = s.x + Math.cos(a) * d, gyy = s.y + Math.sin(a) * d * .8, y = gY(gx, gyy);
        if (y < waterLevel) continue;
        const rot = a + Math.PI / 2, rnd = hash(k, s.id, 77);
        if (T === 0) { B.tower.add(toX(gx), y, toZ(gyy), .5, .32, .5, 0, 0x8d6b44); B.spire.add(toX(gx), y + .32, toZ(gyy), .66, .42, .66, 0, R[k % 2]); }
        else if (T === 1) { B.body.add(toX(gx), y, toZ(gyy), .5, .36, .42, rot, 0xc7b58e); B.roof.add(toX(gx), y + .36, toZ(gyy), .55, .32, .48, rot, R[k % 3]); }
        else if (T === 2) { const h = .5 + rnd * .5; B.body.add(toX(gx), y, toZ(gyy), .5, h, .5, rot, k % 2 ? 0x9a4f3b : 0x7f6a5a); if (k % 5 === 0) B.tower.add(toX(gx) + .1, y + h, toZ(gyy), .1, .4, .1, 0, 0x333333); }
        else { const h = (T === 4 ? 1.2 : .8) + rnd * (T === 4 ? 3.4 : 2) * (1 - d / r); B.body.add(toX(gx), y, toZ(gyy), .48, h, .48, rot, R[k % 2]); B.glow.add(toX(gx), y + h * .55, toZ(gyy), .5, h * .4, .2, rot, T === 4 ? 0x6fd9ff : 0xffe7a8); }
      }
      // Production buildings and work sites.
      const n = s.nodes || {};
      if ((s.buildings?.granary || 0) > 0) for (let g = 0; g < Math.min(3, s.buildings.granary); g++) { const gx = s.x - .6 + g * .45, gyy = s.y + r * .55, y = gY(gx, gyy); B.tower.add(toX(gx), y, toZ(gyy), .38, .7, .38, 0, 0xc8a46a); B.spire.add(toX(gx), y + .7, toZ(gyy), .44, .3, .44, 0, 0x7d5a3a); }
      if (n.workshop && s.buildings?.workshop) { const y = gY(n.workshop.x, n.workshop.y); B.body.add(toX(n.workshop.x), y, toZ(n.workshop.y), .7, .45, .55, .4, 0xb8ad97); B.roof.add(toX(n.workshop.x), y + .45, toZ(n.workshop.y), .75, .35, .6, .4, 0x5b7f96); }
      if (n.field) for (let row = 0; row < 3; row++) for (let q = 0; q < 2; q++) { const gx = n.field.x + (q - .5) * 1.05, gyy = n.field.y + (row - 1) * .55, y = gY(gx, gyy); if (y > waterLevel) B.flat.add(toX(gx), y - .03, toZ(gyy), 1, .1, .5, 0, row % 2 ? 0xc8ab5a : 0xa99447); }
      if (n.quarry) { const y = gY(n.quarry.x, n.quarry.y); B.flat.add(toX(n.quarry.x), y - .06, toZ(n.quarry.y), 1.5, .12, 1, .2, 0x7d7768); for (let k = 0; k < 4; k++) B.body.add(toX(n.quarry.x) + (k - 1.5) * .3, y, toZ(n.quarry.y) + (k % 2) * .2, .22, .2, .22, k, 0xb3ad9f); }
      if (n.mine && s.buildings?.smithy) { const y = gY(n.mine.x, n.mine.y); B.spire.add(toX(n.mine.x), y, toZ(n.mine.y), 1.6, .9, 1.6, 0, 0x5c5446); B.body.add(toX(n.mine.x), y, toZ(n.mine.y) + .55, .35, .3, .1, 0, 0x1d1a16); }
      const site = n.site, p = s.project;
      if (site && p) {
        const y = gY(site.x, site.y), big = p.type !== "house", k = big ? 1 : .7, done = clamp(p.progress / (BUILDINGS[p.type]?.work || 10)), px = toX(site.x), pz = toZ(site.y);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.body.add(px + dx * .35 * k, y, pz + dz * .3 * k, .05, 1.1 * k, .05, 0, 0x8b6a43);
        B.body.add(px, y + .55 * k, pz, .8 * k, .04, .7 * k, 0, 0x8b6a43);
        if (done > 0) B.body.add(px, y, pz, .62 * k, Math.max(.02, done * k), .52 * k, 0, p.supplied ? 0xd9c49a : 0x8a7a62);
      }
    }
    for (const b of ["body", "roof", "tower", "spire", "flat", "glow", "road"]) B[b].done();

    // Tech set pieces at the capital.
    fusionDome.visible = pad.visible = false; turbines.forEach(t => t.visible = false);
    if (capital && capital.population > 0) {
      if (tech >= 21) { fusionDome.visible = true; fusionDome.position.set(toX(capital.x - 2.4), gY(capital.x - 2.4, capital.y + 1.8), toZ(capital.y + 1.8)); fusionDome.scale.setScalar(.9); }
      if (tech >= 18) { const gx = capital.x + 3.4, gyy = capital.y - 1.6; pad.visible = true; pad.position.set(toX(gx), gY(gx, gyy) + .05, toZ(gyy)); }
      if (tech >= 19) {
        let t = 0;
        for (const s of list.slice(0, 3)) for (let k = 0; k < 3 && t < turbines.length; k++, t++) {
          const a = k * 2.1 + s.id, gx = s.x + Math.cos(a) * 5, gyy = s.y + Math.sin(a) * 4, y = gY(gx, gyy);
          if (y < waterLevel) continue; turbines[t].visible = true; turbines[t].position.set(toX(gx), y, toZ(gyy)); turbines[t].rotation.y = a;
        }
      }
    }
    habitats.visible = tech >= 22; swarm.visible = tech >= 24;
  }

  function updateLabels(world) {
    const list = world.civilization?.settlements || [], seen = new Set(), w = el.clientWidth, h = el.clientHeight;
    for (const s of list) {
      if (!(s.population > 0)) continue;
      let d = labelEls.get(s.id); if (!d) { d = document.createElement("span"); labelEls.set(s.id, d); labels.appendChild(d); }
      seen.add(s.id);
      tmpP.set(toX(s.x), hOf(sampleE(ES, s.x, s.y)) + (tier(techLvl) >= 3 ? 7.5 : 3.4), toZ(s.y)).project(camera);
      const txt = s.name + " · " + s.population; if (d.textContent !== txt) d.textContent = txt;
      const far = camera.position.distanceTo(controls.target) > 75 && s.population < 40;
      const show = !far && tmpP.z < 1 && Math.abs(tmpP.x) < 1.1 && Math.abs(tmpP.y) < 1.1;
      d.style.display = show ? "" : "none";
      if (show) d.style.transform = `translate(${(tmpP.x * .5 + .5) * w}px,${(-tmpP.y * .5 + .5) * h}px) translate(-50%,-100%)`;
    }
    for (const [id, d] of labelEls) if (!seen.has(id)) { d.remove(); labelEls.delete(id); }
  }

  function syncTick(world) {
    if (world !== lastWorld) { ES = smoothElevation(world.elevation); buildTerrain(world); lastWorld = world; lastTick = -1; setKey = ""; }
    if (world.tick === lastTick) return; lastTick = world.tick;
    updateTexture(world); buildVegetation(world); pickAnimals(world); buildSettlements(world);
  }

  // Per-frame animation.
  let prev = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { prev = now; return; }
    const dt = Math.min(.1, (now - prev) / 1000); prev = now;
    const world = getWorld(); if (!world) return;
    syncTick(world);
    const ap = world.apocalypse, stage = ap?.stage || "";
    // Water level: the great flood raises the sea, then it slowly recedes.
    const target = !ap ? 0 : stage === "the great flood" ? 3.2 : stage === "humanity lost" ? 2 : Math.max(.4, 3.2 - (ap.turns || 0) * .08);
    waterLevel += (target - waterLevel) * Math.min(1, dt * .8);
    water.scale.y = waterLevel - BASE; water.position.y = BASE; waterMat.opacity = .78 + Math.sin(now * .0012) * .04;
    // Sky, light and season.
    const season = world.season ?? 0; seasonNow = season;
    const dark = stage === "meteor winter" ? .55 : stage === "the great flood" ? .35 : 0;
    const sky = tmpC.set(SKY[season]).lerp(new THREE.Color(0x2a2522), dark);
    scene.background.lerp(sky, Math.min(1, dt * 2)); scene.fog.color.copy(scene.background);
    sun.intensity = 2.2 * (1 - dark * .7) * (season === 3 ? .8 : 1); hemi.intensity = .9 * (1 - dark * .4);
    sunDisc.material.color.set(swarm.visible ? 0xffd27a : 0xfff0b8);
    // Particles: rain in the flood, snow in winter, ash during meteor winter.
    const mode = stage === "the great flood" ? "rain" : stage === "meteor winter" ? "ash" : season === 3 ? "snow" : "";
    particles.visible = !!mode;
    if (mode) {
      pMat.color.set(mode === "rain" ? 0x9fc4d8 : mode === "ash" ? 0x6b625c : 0xffffff); pMat.size = mode === "rain" ? .18 : .3;
      const fall = mode === "rain" ? 30 : mode === "ash" ? 2.5 : 4;
      for (let i = 0; i < P; i++) { const k = i * 3; pPos[k + 1] -= fall * dt; pPos[k] += Math.sin(now * .001 + i) * dt * (mode === "rain" ? 0 : .6); if (pPos[k + 1] < waterLevel) pPos[k + 1] += 40; }
      pGeo.attributes.position.needsUpdate = true;
    }
    // Animals wander.
    const t = now * .001, anim = animate ? 1 : 0;
    B.grazer.reset(); B.predator.reset();
    for (const [list, b, pred] of [[grazers, B.grazer, false], [predators, B.predator, true]]) for (const a of list) {
      const dx = Math.sin(t * .7 + a.phase) * .35 * anim, dz = Math.cos(t * .6 + a.phase) * .25 * anim, gx = a.x + dx, gy = a.y + dz, y = hOf(sampleE(ES, gx, gy));
      if (y < waterLevel) continue;
      const heading = Math.atan2(Math.cos(t * .7 + a.phase) * .7, -Math.sin(t * .6 + a.phase) * .6), bob = Math.abs(Math.sin(t * 8 + a.phase)) * .05 * anim;
      if (pred) b.add(toX(gx), y + bob, toZ(gy), .26, .22, .55, heading, 0xb8553f); else b.add(toX(gx), y + bob, toZ(gy), .22, .24, .42, heading, 0xd9b45a);
    }
    B.grazer.done(); B.predator.done();
    // Workers walk between home and work sites.
    B.agent.reset(); B.head.reset(); B.carry.reset();
    const pr = clamp(progress);
    for (const s of world.civilization?.settlements || []) for (const a of s.agents || []) {
      const gx = (a.px ?? a.x) + (a.x - (a.px ?? a.x)) * pr, gy = (a.py ?? a.y) + (a.y - (a.py ?? a.y)) * pr, y = hOf(sampleE(ES, gx, gy));
      if (y < waterLevel - .1) continue;
      const moving = a.state === "out" || a.state === "back", bob = moving ? Math.abs(Math.sin(t * 9 + a.id)) * .06 * anim : a.state === "work" ? Math.abs(Math.sin(t * 6 + a.id * 2)) * .05 * anim : 0;
      const X = toX(gx), Z = toZ(gy), sc = 1.2;
      B.agent.add(X, y + bob, Z, sc, sc, sc, 0, ROLE_COLOR[a.role] || 0xdddddd);
      B.head.add(X, y + .62 * sc + bob, Z, sc, sc, sc, 0);
      if (a.carry && a.state === "back") B.carry.add(X, y + .86 * sc + bob, Z, sc, sc, sc, 0, CARRY_COLOR[a.carry] || 0xffffff);
    }
    B.agent.done(); B.head.done(); B.carry.done();
    // Tech animation.
    for (const tb of turbines) if (tb.visible) tb.userData.rotor.rotation.z += dt * 2.5;
    if (fusionDome.visible) fusionDome.material.emissiveIntensity = .7 + Math.sin(t * 2) * .3;
    if (pad.visible) {
      const cyc = (t % 14) / 14; rocket.visible = true;
      const lift = cyc < .25 ? 0 : Math.pow((cyc - .25) / .75, 2) * 90;
      rocket.position.set(pad.position.x, pad.position.y + .1 + lift, pad.position.z);
      const fl = rocket.getObjectByName("flame"); fl.visible = cyc > .18; fl.scale.y = 1 + Math.sin(t * 40) * .25;
    } else rocket.visible = false;
    if (habitats.visible) habitats.children.forEach((r, i) => { r.rotation.z += dt * (.15 + i * .05); });
    if (swarm.visible) {
      swarmData.forEach((d, i) => {
        d.a += dt * d.sp;
        tmpP.set(Math.cos(d.a) * d.r, Math.sin(d.a) * d.r * Math.cos(d.tilt), Math.sin(d.a) * d.r * Math.sin(d.tilt)).add(sunDisc.position);
        tmpM.lookAt(tmpP, sunDisc.position, UP); tmpQ.setFromRotationMatrix(tmpM);
        swarm.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS.set(1, 1, 1)));
      });
      swarm.instanceMatrix.needsUpdate = true;
    }
    // Meteors during the meteor winter.
    if (stage === "meteor winter" && now - lastMeteor > 1400 + Math.random() * 1600) {
      lastMeteor = now;
      const gx = 4 + Math.random() * (W - 8), gy = 4 + Math.random() * (H - 8), end = new THREE.Vector3(toX(gx), hOf(sampleE(ES, gx, gy)), toZ(gy));
      const start = end.clone().add(new THREE.Vector3(26, 70, -18));
      const m = new THREE.Mesh(meteorGeo, meteorMat), tr = new THREE.Mesh(trailGeo, trailMat);
      tr.quaternion.setFromUnitVectors(UP, start.clone().sub(end).normalize()); m.add(tr); fx.add(m);
      meteors.push({ m, start, end, t: 0, flash: null });
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const mt = meteors[i]; mt.t += dt;
      if (!mt.flash) {
        const k = Math.min(1, mt.t / 1.6); mt.m.position.lerpVectors(mt.start, mt.end, k);
        if (k >= 1) { fx.remove(mt.m); mt.flash = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 1 })); mt.flash.position.copy(mt.end); fx.add(mt.flash); mt.t = 0; impactLight.position.copy(mt.end).add(new THREE.Vector3(0, 3, 0)); impactLight.intensity = 300; }
      } else {
        const k = mt.t / .9; mt.flash.scale.setScalar(1 + k * 6); mt.flash.material.opacity = Math.max(0, 1 - k);
        if (k >= 1) { fx.remove(mt.flash); mt.flash.material.dispose(); meteors.splice(i, 1); }
      }
    }
    impactLight.intensity *= Math.pow(.02, dt);
    // Camera.
    if (fly) {
      fly.t = Math.min(1, fly.t + dt * .9); const e = fly.t < .5 ? 2 * fly.t * fly.t : 1 - Math.pow(-2 * fly.t + 2, 2) / 2;
      camera.position.lerpVectors(fly.fromP, fly.pos, e); controls.target.lerpVectors(fly.fromT, fly.target, e);
      if (fly.t >= 1) fly = null;
    }
    controls.autoRotate = autoOrbit; controls.update();
    renderer.render(scene, camera);
    updateLabels(world);
  }

  function resize() {
    const w = wrap.clientWidth || 600, h = Math.round(Math.max(280, Math.min(w * (w < 640 ? 1.1 : .62), innerHeight * .78)));
    renderer.setSize(w, h, false); el.style.width = w + "px"; el.style.height = h + "px";
    camera.aspect = w / h; camera.updateProjectionMatrix();
    // Frame the whole world for this screen shape until the player moves the camera.
    const d = clamp(50 / (Math.tan(21 * Math.PI / 180) * Math.min(1.6, camera.aspect)), 70, 160);
    HOME.pos.set(0, d * .78, d * .62);
    if (!touched) { camera.position.copy(HOME.pos); controls.target.copy(HOME.target); }
  }
  new ResizeObserver(resize).observe(wrap); resize();
  if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(el);

  hud.addEventListener("click", e => {
    const v = e.target.closest("button")?.dataset.v; if (!v) return;
    const world = getWorld();
    if (v === "reset") flyTo(HOME.pos.clone(), HOME.target.clone());
    if (v === "orbit") { autoOrbit = !autoOrbit; e.target.classList.toggle("on", autoOrbit); }
    if ((v === "capital" || v === "ground") && world) {
      const c = capital && capital.population > 0 ? capital : null, gx = c ? c.x : W / 2, gy = c ? c.y : H / 2, y = hOf(sampleE(ES, gx, gy));
      const target = new THREE.Vector3(toX(gx), y + 1, toZ(gy));
      flyTo(v === "capital" ? target.clone().add(new THREE.Vector3(10, 13, 14)) : target.clone().add(new THREE.Vector3(7, 2.2, 8)), target);
    }
  });
  requestAnimationFrame(frame);

  return {
    update(world) { syncTick(world); },
    setProgress(p, isAnimating) { progress = p; animate = isAnimating; },
    get season() { return seasonNow; }
  };
}
