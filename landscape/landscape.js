/* Landscape: pick a place on the map, read its elevation, show it carved into wood.
   Elevation: AWS Terrain Tiles (Terrarium PNG, free, no key, CORS open).
   Map: Leaflet + OpenStreetMap tiles. Search: Nominatim (on submit only). */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const THICK = 23, BASE = 6, DEPTH = THICK - BASE;       // mm: 6 mm of wood stays under the deepest valley
const HEXK = 1 / Math.cos(Math.PI / 6);                  // hexagon: point to point / flat to flat
const N = 512;                                           // height samples across the area
const TERRAIN = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const store = {
  get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};

const PLACES = [
  ["Matterhorn, Switzerland", 45.9763, 7.6586, 11], ["Mount Fuji, Japan", 35.3606, 138.7274, 11],
  ["Grand Canyon, USA", 36.1069, -112.1129, 11], ["Etna, Sicily", 37.751, 14.9934, 11],
  ["Kilimanjaro, Tanzania", -3.0674, 37.3556, 11], ["Table Mountain, South Africa", -33.9628, 18.4098, 12],
  ["Yosemite Valley, USA", 37.7456, -119.5936, 12], ["Mount St. Helens, USA", 46.1912, -122.1944, 12],
  ["Tre Cime di Lavaredo, Italy", 46.6187, 12.3027, 13], ["Teide, Tenerife", 28.2724, -16.6425, 11],
  ["Vesuvius, Italy", 40.8213, 14.426, 12], ["Cuillin, Isle of Skye", 57.214, -6.24, 11],
  ["Santorini, Greece", 36.404, 25.396, 11], ["Mont Blanc, France", 45.8326, 6.8652, 11],
  ["Semois valley, Bouillon", 49.7934, 5.0675, 13], ["Moraine Lake, Canada", 51.3217, -116.186, 12]
];

const saved = store.get("landscape.last") || {};
const S = {
  shape: ["circle","square","hex"].includes(saved.shape) ? saved.shape : "circle",
  size: saved.size === 200 ? 200 : 300,
  accent: isFinite(saved.accent) ? Math.max(0, Math.min(100, saved.accent)) : 70,
  lat: isFinite(saved.lat) ? saved.lat : PLACES[0][1],
  lng: isFinite(saved.lng) ? saved.lng : PLACES[0][2],
  zoom: isFinite(saved.zoom) ? saved.zoom : PLACES[0][3],
  name: typeof saved.name === "string" ? saved.name : (saved.lat === undefined ? PLACES[0][0] : "")
};
const save = () => store.set("landscape.last", S);

/* ---------- shape geometry (mm, x right, y north) ---------- */
// distance from the centre to the board's edge at angle t
function edgeR(t, a){
  if (S.shape === "circle") return a;
  if (S.shape === "square") return a / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)));
  // hexagon: flat sides left and right, points up and down (as Woodwave)
  const d = (((t + Math.PI/6) % (Math.PI/3)) + Math.PI/3) % (Math.PI/3) - Math.PI/6;
  return a / Math.cos(d);
}
function outline(a){                 // corner points, for the map mask
  if (S.shape === "circle") return Array.from({length: 96}, (_, k) => { const t = k/96*2*Math.PI; return [a*Math.cos(t), a*Math.sin(t)]; });
  if (S.shape === "square") return [[a,a],[-a,a],[-a,-a],[a,-a]];
  return Array.from({length: 6}, (_, k) => { const t = Math.PI/6 + k*Math.PI/3, r = a*HEXK; return [r*Math.cos(t), r*Math.sin(t)]; });
}
const halfX = () => S.size/2, halfY = () => S.shape === "hex" ? S.size/2*HEXK : S.size/2;

/* ---------- map ---------- */
const map = L.map("map", { zoomControl: true, worldCopyJump: true, minZoom: 3, maxZoom: 15,
  maxBounds: [[-82, -720], [82, 720]], maxBoundsViscosity: 1 }).setView([S.lat, S.lng], S.zoom);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · terrain: <a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles</a>' }).addTo(map);
map.attributionControl.setPrefix(false);

// the selected area's width on screen, in px: the same for every shape, so only the hexagon's points reach further
function selPx(){ const s = map.getSize(); return Math.max(60, 0.8 * Math.min(s.x, s.y / HEXK)); }
function drawMask(){
  const svg = $("mask"), s = map.getSize(), w = selPx(), k = w / S.size, cx = s.x/2, cy = s.y/2;
  const pts = outline(S.size/2).map(([x,y]) => `${(cx + x*k).toFixed(1)},${(cy - y*k).toFixed(1)}`);
  const shape = `M${pts.join("L")}Z`;
  svg.setAttribute("viewBox", `0 0 ${s.x} ${s.y}`);
  svg.innerHTML = `<path d="M0,0H${s.x}V${s.y}H0Z ${shape}" fill="#EDE4D3" fill-opacity=".62" fill-rule="evenodd"/>` +
    `<path d="${shape}" fill="none" stroke="#1A1714" stroke-width="1.5"/>` +
    `<path d="M${cx-6},${cy}H${cx+6}M${cx},${cy-6}V${cy+6}" stroke="#E2622B" stroke-width="1.5"/>`;
}

/* ---------- elevation ---------- */
const tileCache = new Map();
function tile(z, x, y){
  const key = `${z}/${x}/${y}`;
  if (!tileCache.has(key)) {
    tileCache.set(key, new Promise((res, rej) => {
      const img = new Image(); img.crossOrigin = "anonymous";
      img.onload = () => res(img); img.onerror = () => { tileCache.delete(key); rej(new Error("tile")); };
      img.src = TERRAIN(z, x, y);
    }));
    if (tileCache.size > 200) tileCache.delete(tileCache.keys().next().value);
  }
  return tileCache.get(key);
}
// a square of side L px (at the map's zoom) around the map's centre, as an N x N grid of metres, row 0 north
async function readArea(){
  const z = map.getZoom(), Lpx = selPx() * HEXK;
  const zE = Math.max(0, Math.min(15, Math.round(z + Math.log2(720 / Lpx))));
  const f = Math.pow(2, zE - z), L = Lpx * f, c = map.project(map.getCenter(), zE);
  const x0 = c.x - L/2, y0 = c.y - L/2;
  const tx0 = Math.floor(x0/256), tx1 = Math.floor((x0+L)/256), ty0 = Math.floor(y0/256), ty1 = Math.floor((y0+L)/256);
  const n = 1 << zE, nx = tx1-tx0+1, ny = ty1-ty0+1;
  const jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++)
    jobs.push(ty < 0 || ty >= n ? Promise.resolve(null) : tile(zE, ((tx % n) + n) % n, ty).then(img => [img, tx-tx0, ty-ty0]));
  const imgs = await Promise.all(jobs);
  const cv = document.createElement("canvas"); cv.width = nx*256; cv.height = ny*256;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  for (const it of imgs) if (it) ctx.drawImage(it[0], it[1]*256, it[2]*256);
  const px = ctx.getImageData(0, 0, cv.width, cv.height).data, W = cv.width, Hh = cv.height;
  const elev = (i, j) => { i = Math.max(0, Math.min(W-1, i)); j = Math.max(0, Math.min(Hh-1, j)); const o = (j*W + i)*4;
    return px[o]*256 + px[o+1] + px[o+2]/256 - 32768; };
  const H = new Float32Array(N*N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const sx = x0 + L*i/(N-1) - tx0*256 - .5, sy = y0 + L*j/(N-1) - ty0*256 - .5;
    const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx-ix, fy = sy-iy;
    H[j*N+i] = (elev(ix,iy)*(1-fx) + elev(ix+1,iy)*fx)*(1-fy) + (elev(ix,iy+1)*(1-fx) + elev(ix+1,iy+1)*fx)*fy;
  }
  // metres across the board (flat to flat)
  const lat = map.getCenter().lat, mPerPx = 40075016.686 * Math.cos(lat*Math.PI/180) / (256 * Math.pow(2, z));
  const across = selPx() * mPerPx;
  // smooth away the steps of data finer than its source (~30 m)
  const step = across * HEXK / N, r = Math.max(0, Math.min(3, Math.floor(10 / step)));
  if (r) blur(H, r);
  // the sea: flat at sea level when there is land in view
  let top = -Infinity; for (let k = 0; k < H.length; k++) if (H[k] > top) top = H[k];
  const sea = new Uint8Array(H.length); if (top > 0) for (let k = 0; k < H.length; k++) if (H[k] <= 0) { sea[k] = 1; H[k] = 0; }
  // the broad shape of the land, to lift the ridges and deepen the valleys against
  const B = Float32Array.from(H), rb = Math.round(N/22); blur(B, rb); blur(B, rb); blur(B, rb);
  const F = Float32Array.from(H), rf = Math.round(N/110); blur(F, rf); blur(F, rf);
  // made-up detail: ridged noise, fixed to the ground (it moves with the map), only where the land is steep
  const D = new Float32Array(N*N), G = new Float32Array(N*N), sc = 48 / L;
  let gs = [];
  for (let j = 1; j < N-1; j++) for (let i = 1; i < N-1; i++) { const k = j*N+i; G[k] = Math.hypot(H[k+1]-H[k-1], H[k+N]-H[k-N]); if (!(k % 13)) gs.push(G[k]); }
  gs.sort((a, b) => a - b); const g90 = gs[Math.floor(gs.length*0.9)] || 1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = (x0 + L*i/(N-1)) * sc, wy = (y0 + L*j/(N-1)) * sc;
    let r = 0, f = 1, a = 1, n = 0;
    for (let o = 0; o < 4; o++) { const v = 1 - Math.abs(2*ridge(wx*f % 4096, wy*f % 4096) - 1); r += a*v*v; n += a; f *= 2.1; a *= 0.5; }
    const k = j*N+i, w = Math.min(1, G[k]/g90);
    D[k] = sea[k] ? 0 : (r/n - 0.35) * w;
  }
  return { H, B, F, D, sea, top, across };
}
const ridge = makeNoise(11);
function blur(H, r){
  const t = new Float32Array(H.length), w = 2*r+1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += H[j*N + Math.max(0, Math.min(N-1, i+k))]; t[j*N+i] = s/w; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += t[Math.max(0, Math.min(N-1, j+k))*N + i]; H[j*N+i] = s/w; }
}

/* ---------- three.js view (the same studio light as Woodwave) ---------- */
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
const hemi = new THREE.HemisphereLight(0xfff4e6, 0x2a2520, 0.3); scene.add(hemi);
function mkDir(){ const l = new THREE.DirectionalLight(0xffffff, 1); l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0003; l.shadow.normalBias = 0.4;
  l.shadow.camera.near = 1; l.shadow.camera.far = 1400; scene.add(l); scene.add(l.target); return l; }
const sun = mkDir(), fill = mkDir();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.32 }));
ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);
const viewSize = () => 2 * Math.max(halfX(), halfY());
function applyLight(){
  const half = viewSize()*0.8, D = 600;
  for (const [l, c, I, az0, el0, cast] of [[sun, 0xfff1dd, 3.0, 40, 20, true], [fill, 0xbcd4ff, 0.4, 220, 30, false]]) {
    const az = (az0 + 180)*Math.PI/180, el = el0*Math.PI/180;
    l.color.set(c); l.intensity = I; l.castShadow = cast;
    l.position.set(Math.cos(el)*Math.cos(az)*D, Math.sin(el)*D, Math.cos(el)*Math.sin(az)*D);
    const cam = l.shadow.camera; cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.updateProjectionMatrix();
  }
  ground.position.y = -THICK/2 - 0.3;
}
const orbit = { theta: -0.6, phi: 0.95, dist: 420, target: new THREE.Vector3() };
function placeCamera(){ const s = Math.sin(orbit.phi);
  camera.position.set(orbit.dist*s*Math.sin(orbit.theta), orbit.dist*Math.cos(orbit.phi), orbit.dist*s*Math.cos(orbit.theta)); camera.lookAt(orbit.target); }
let needsRender = true;
function render(){ if (needsRender) { placeCamera(); renderer.render(scene, camera); needsRender = false; } requestAnimationFrame(render); }
function resize(){ const r = canvas.parentElement.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); needsRender = true; }
new ResizeObserver(resize).observe(canvas.parentElement);
const pts = new Map(); let pinch0 = 0, dist0 = 0;
canvas.addEventListener("pointerdown", e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0]-b[0], a[1]-b[1]); dist0 = orbit.dist; } });
canvas.addEventListener("pointermove", e => {
  if (!pts.has(e.pointerId)) return;
  const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 1) { orbit.theta -= (e.clientX-prev[0])*0.008; orbit.phi = Math.min(1.45, Math.max(0.02, orbit.phi - (e.clientY-prev[1])*0.008)); }
  else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0]-b[0], a[1]-b[1]); if (pinch0 > 0) orbit.dist = Math.min(2000, Math.max(60, dist0*pinch0/d)); }
  needsRender = true; });
const up = e => { pts.delete(e.pointerId); pinch0 = 0; };
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
canvas.addEventListener("wheel", e => { e.preventDefault(); orbit.dist = Math.min(2000, Math.max(60, orbit.dist*Math.exp(e.deltaY*0.001))); needsRender = true; }, { passive: false });
$("frTop").onclick = () => { orbit.phi = 0.02; orbit.theta = 0; orbit.dist = viewSize()*2.3; needsRender = true; };
const fitDist = () => viewSize() * (S.shape === "circle" ? 2.1 : 2.5) * Math.max(1, 0.85 / camera.aspect);
$("frAngle").onclick = () => { orbit.phi = 0.95; orbit.theta = -0.6; orbit.dist = fitDist(); needsRender = true; };

// dimension label on the ground, as on Woodwave
const labels = new THREE.Group(); scene.add(labels);
function makeLabel(txt){
  const c = document.createElement("canvas"), ctx = c.getContext("2d"), fs = 64;
  ctx.font = `500 ${fs}px "JetBrains Mono", monospace`; const w = Math.ceil(ctx.measureText(txt).width) + 24;
  c.width = w; c.height = fs + 24; ctx.font = `500 ${fs}px "JetBrains Mono", monospace`; ctx.fillStyle = "#A79A88"; ctx.textBaseline = "middle"; ctx.fillText(txt, 12, c.height/2);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w/c.height*9, 9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI/2; return m;
}
function updateLabels(){
  for (const o of [...labels.children]) { labels.remove(o); o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); }
  const y = -THICK/2 - 0.15, rx = halfX(), ry = halfY(), w = S.size;
  const a = makeLabel(S.shape === "square" ? w+" mm" : S.shape === "hex" ? w+" mm flat to flat" : "Ø "+w+" mm"); a.position.set(0, y+0.05, ry+12); labels.add(a);
  if (S.shape !== "circle") { const b = makeLabel(S.shape === "hex" ? (2*ry).toFixed(1)+" mm point to point" : w+" mm");
    b.rotation.z = Math.PI/2; b.position.set(rx+12, y+0.05, 0); labels.add(b); }
}

// simple value noise for the grain
function makeNoise(seed){
  const p = new Uint8Array(512); let s = seed*9301 + 49297;
  const rnd = () => (s = (s*9301 + 49297) % 233280) / 233280;
  const perm = Array.from({length: 256}, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const v = (i, j) => p[(p[i & 255] + j) & 511] / 255, sm = t => t*t*(3-2*t);
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = sm(x-i), fy = sm(y-j);
    return (v(i,j)*(1-fx) + v(i+1,j)*fx)*(1-fy) + (v(i,j+1)*(1-fx) + v(i+1,j+1)*fx)*fy; };
}
const grain = makeNoise(5);
function woodColor(x, y, dim){
  const base = [0.36, 0.22, 0.13], dark = [0.24, 0.14, 0.08];
  // a quieter grain than Woodwave's: here the terrain carries the piece
  const t = 0.5 + 0.5*Math.sin(y*0.35 + grain(x*0.01, y*0.03)*6), w = 0.3 + 0.18*t*t;
  return base.map((b, k) => Math.pow((b + (dark[k]-b)*w)*dim, 2.2));
}

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
let group = null, area = null;
// the board: a radial mesh whose outer ring follows the shape exactly, so corners stay sharp
function buildBoard(fast){
  if (!area) return;
  const NR = fast ? 120 : 300, NS = fast ? 384 : 960, ac = S.accent/100;
  const { B, F, D, sea } = area, a = S.size/2, Lmm = S.size*HEXK;
  // accent: the land's detail against its broad shape made stronger, at two scales, plus made-up ridges on the slopes
  let gl = Infinity, gh = -Infinity; for (let k = 0; k < area.H.length; k++) { const h = area.H[k]; if (h < gl) gl = h; if (h > gh) gh = h; }
  const a1 = 2.2*ac, a2 = 2.5*ac, amp = 0.12*ac*Math.max(gh - gl, 20);
  const H = new Float32Array(N*N);
  for (let k = 0; k < H.length; k++) { const h = area.H[k];
    H[k] = sea[k] ? 0 : Math.max(area.top > 0 ? 0 : -1e9, h + a1*(h - B[k]) + a2*(h - F[k]) + amp*D[k]); }
  const gamma = 1 + 0.45*ac;    // pointier peaks
  const hAt = (x, y) => {
    const u = Math.max(0, Math.min(N-1.001, (x/Lmm + 0.5)*(N-1))), v = Math.max(0, Math.min(N-1.001, (0.5 - y/Lmm)*(N-1)));
    const i = Math.floor(u), j = Math.floor(v), fx = u-i, fy = v-j, o = j*N + i;
    return (H[o]*(1-fx) + H[o+1]*fx)*(1-fy) + (H[o+N]*(1-fx) + H[o+N+1]*fx)*fy;
  };
  const nV = 1 + NR*NS, X = new Float32Array(nV), Y = new Float32Array(nV), E = new Float32Array(nV);
  for (let s = 0; s < NS; s++) {
    const t = s/NS*2*Math.PI, R = edgeR(t, a), c = Math.cos(t), sn = Math.sin(t);
    for (let r = 1; r <= NR; r++) { const k = 1 + (r-1)*NS + s, rr = R*r/NR; X[k] = rr*c; Y[k] = rr*sn; }
  }
  let hi = -Infinity, lo = Infinity, rhi = -Infinity, rlo = Infinity;
  for (let k = 0; k < nV; k++) { E[k] = hAt(X[k], Y[k]); if (E[k] > hi) hi = E[k]; if (E[k] < lo) lo = E[k]; }
  // the real heights, for the text
  for (let k = 0; k < nV; k += 7) { const u = Math.round((X[k]/Lmm + 0.5)*(N-1)), v = Math.round((0.5 - Y[k]/Lmm)*(N-1)), h = area.H[v*N+u]; if (h > rhi) rhi = h; if (h < rlo) rlo = h; }
  const range = Math.max(hi - lo, 3);
  // more contrast: part of the depth is shared out by how much of the area lies at each height,
  // so one high peak no longer leaves the rest of the land flat
  const smp = []; for (let k = 0; k < nV; k += 5) smp.push(E[k]); smp.sort((p, q) => p - q);
  const cdf = e => { let l = 0, h = smp.length - 1; while (l < h) { const m = (l + h) >> 1; if (smp[m] < e) l = m + 1; else h = m; } return l / (smp.length - 1); };
  const eq = range > 3 ? 0.65*ac : 0;
  const zOf = e => { const n = (1 - eq)*Math.max(0, (e - lo)/range) + eq*cdf(e); return BASE + DEPTH*Math.pow(n, gamma); };
  area.hi = rhi; area.lo = rlo;

  // top surface
  const pos = new Float32Array(nV*3), col = new Float32Array(nV*3);
  for (let k = 0; k < nV; k++) { const z = zOf(E[k]); pos.set([X[k], z - THICK/2, -Y[k]], k*3); col.set(woodColor(X[k], Y[k], 1), k*3); }
  const idx = [];
  for (let s = 0; s < NS; s++) idx.push(0, 1 + s, 1 + (s+1)%NS);
  for (let r = 1; r < NR; r++) for (let s = 0; s < NS; s++) {
    const a0 = 1 + (r-1)*NS + s, a1 = 1 + (r-1)*NS + (s+1)%NS, b0 = a0 + NS, b1 = a1 + NS;
    idx.push(a0, b0, a1, a1, b0, b1);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute("position", new THREE.BufferAttribute(pos, 3)); top.setAttribute("color", new THREE.BufferAttribute(col, 3));
  top.setIndex(idx); top.computeVertexNormals();

  // walls (own vertices per face, so they shade flat and the corners stay crisp) and the bottom
  const wp = [], wc = [], bp = [0, -THICK/2, 0], bc = [...woodColor(0, 0, 0.7)], bi = [];
  for (let s = 0; s < NS; s++) {
    const k0 = 1 + (NR-1)*NS + s, k1 = 1 + (NR-1)*NS + (s+1)%NS;
    const z0 = zOf(E[k0]) - THICK/2, z1 = zOf(E[k1]) - THICK/2, yb = -THICK/2;
    for (const v of [[X[k0], z0, -Y[k0]], [X[k0], yb, -Y[k0]], [X[k1], z1, -Y[k1]], [X[k0], yb, -Y[k0]], [X[k1], yb, -Y[k1]], [X[k1], z1, -Y[k1]]]) {
      wp.push(...v); wc.push(...woodColor(v[0], -v[2], 0.8));
    }
    bp.push(X[k0], yb, -Y[k0]); bc.push(...woodColor(X[k0], Y[k0], 0.7));
    bi.push(0, 1 + (s+1)%NS, 1 + s);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3)); wall.setAttribute("color", new THREE.Float32BufferAttribute(wc, 3)); wall.computeVertexNormals();
  const bot = new THREE.BufferGeometry();
  bot.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3)); bot.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3)); bot.setIndex(bi); bot.computeVertexNormals();

  if (group) { scene.remove(group); for (const m of group.children) m.geometry.dispose(); }
  group = new THREE.Group();
  for (const g of [top, wall, bot]) { const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  scene.add(group); applyLight(); updateLabels(); syncText(); needsRender = true;
}

/* ---------- text ---------- */
const fmtM = m => Math.round(m).toLocaleString("en-US") + " m";
function syncText(){
  const c = map.getCenter(), lat = c.lat, lng = ((c.lng + 540) % 360) - 180;
  const sz = S.shape === "circle" ? "Ø "+S.size+" mm" : S.shape === "hex" ? S.size+" mm across" : S.size+" × "+S.size+" mm";
  $("goSpec").textContent = $("frSpec").textContent = sz + " · " + THICK + " mm thick";
  let where = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"} · ${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? "E" : "W"}`;
  if (area) { const km = area.across/1000; where += ` · <b>${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString("en-US")} km</b> across`; }
  $("where").innerHTML = where;
  $("goRange").textContent = area && isFinite(area.hi) ? `${fmtM(area.lo)} to ${fmtM(area.hi)}` : "–";
  $("found").hidden = !S.name; $("found").textContent = S.name ? "→ " + S.name : "";
}
function status(msg, busy){ const el = $("status"); el.hidden = !msg; el.innerHTML = msg ? (busy ? "<i></i>" : "") + msg : ""; }

/* ---------- update after the map settles ---------- */
let gen = 0, timer = 0;
function schedule(){ clearTimeout(timer); timer = setTimeout(update, 250); }
async function update(){
  const my = ++gen; const c = map.getCenter();
  S.lat = +c.lat.toFixed(5); S.lng = +c.lng.toFixed(5); S.zoom = map.getZoom(); save(); syncText();
  status("reading the terrain", true);
  try {
    const a = await readArea();
    if (my !== gen) return;
    area = a; buildBoard(); status("");
  } catch (e) {
    if (my !== gen) return;
    status("Couldn't read the terrain here. Check your connection, or move the map a little.");
  }
}
map.on("moveend", schedule);
map.on("dragstart", () => { if (S.name) { S.name = ""; syncText(); } });
map.on("resize", () => { drawMask(); schedule(); });

/* ---------- controls ---------- */
function syncSegs(){
  for (const b of $("goShape").children) b.setAttribute("aria-pressed", b.dataset.v === S.shape);
  for (const b of $("goSize").children) b.setAttribute("aria-pressed", +b.dataset.v === S.size);
}
$("goShape").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
  S.shape = b.dataset.v; save(); syncSegs(); drawMask(); orbit.dist = fitDist(); buildBoard(); });
$("goSize").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
  S.size = +b.dataset.v; save(); syncSegs(); drawMask(); buildBoard(); });
let pick = Math.floor(Math.random()*PLACES.length);
$("surprise").addEventListener("click", () => {
  let p; do { p = PLACES[pick = (pick + 1 + Math.floor(Math.random()*3)) % PLACES.length]; } while (p[0] === S.name);
  S.name = p[0]; map.setView([p[1], p[2]], p[3]); syncText();
});
$("find").addEventListener("submit", async e => {
  e.preventDefault(); const q = $("q").value.trim(); if (!q) return;
  const btn = e.submitter || $("find").querySelector("button"); btn.disabled = true;
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(q), { headers: { "Accept-Language": "en" } });
    const [hit] = await r.json();
    if (!hit) { S.name = ""; syncText(); $("found").hidden = false; $("found").textContent = "Nothing found for “" + q + "”."; return; }
    const [s, n, w, ea] = hit.boundingbox.map(Number);
    const z = Math.max(4, Math.min(13, map.getBoundsZoom([[s, w], [n, ea]]) - 1));
    S.name = hit.display_name.split(",").slice(0, 2).map(t => t.trim()).join(", ");
    map.setView([+hit.lat, +hit.lon], z); syncText();
  } catch (err) {
    $("found").hidden = false; $("found").textContent = "Search isn't available right now. Move the map by hand.";
  } finally { btn.disabled = false; }
});
// accent slider, as Woodwave's Funkiness: a quick preview while dragging, the full detail on release
{ const el = $("goAccent"), paint = () => { el.style.setProperty("--p", el.value + "%"); $("goAccent_o").textContent = el.value + " %"; };
  el.value = S.accent; paint();
  el.addEventListener("input", () => { S.accent = +el.value; paint(); buildBoard(true); });
  el.addEventListener("change", () => { S.accent = +el.value; save(); buildBoard(); }); }
$("buy").addEventListener("click", () => { $("buyNote").hidden = false; });

/* ---------- boot ---------- */
syncSegs(); drawMask(); syncText(); resize(); orbit.dist = fitDist(); applyLight(); render(); update();
})();
