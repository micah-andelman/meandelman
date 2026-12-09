// Hippocampus in 3D: the brain the app draws, on this site.
//   #hippo-3d                      a tour: the stage pins while you scroll through seven stops.
//   .card3d[data-scene=hippocampus] the home page card: the same scene on a clock.
// The cerebrum is real data: models/brain.bin is FreeSurfer's fsaverage5 surface (the average of 40
// people's MRI scans), packed by the Hippocampus repo's tools/make_brain.py. Its licence and notice
// sit beside it in models/. The brain-building code and the shaders below are the app's own
// (github.com/micah-andelman/hippocampus: app.js and brain3d.js), with the app's interface left out.
// The memories are the app's demo data: a made-up person, not mine.
// three.js loads only when a scene is close. Without WebGL, or with reduced motion, the tour shows
// its chapters as a list and the card keeps its drawing.

// This file also runs as its own web worker (see buildBrain): there, it only builds the brain's arrays.
const WORKER = typeof document === "undefined";
const REDUCED = !WORKER && matchMedia("(prefers-reduced-motion: reduce)").matches;
const GL = !WORKER && (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch (e) { return false; } })();
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const ease = (t) => t * t * (3 - 2 * t);
const sm = (a, b, v) => ease(clamp((v - a) / (b - a)));
const breathe = () => new Promise((r) => setTimeout(r, 0));
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// A smooth curve through keys [[x, value], ...] (the same helper the other scenes use).
const track = (keys) => {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]), d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b;
    if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
};

// ---------------------------------------------------------------- the demo memories
// The app's demo folder (hippocampus/demo.py): a made-up marine biology student. Name, title,
// section, days since it was last dated, and the memories it links to.
const SECTIONS = ["Who Sam is", "How to work with Sam", "Tools and setup", "Learning", "Projects", "Balcony hackathon"];
const MEMORIES = [
  ["sam-background", "Background", 0, 12, ["career-direction", "weekly-rhythm"]],
  ["career-direction", "Career direction", 0, 20, ["tide-pool-logger", "sam-background"]],
  ["weekly-rhythm", "Weekly rhythm", 0, 9, ["field-season"]],
  ["field-season", "Field season", 0, 34, ["tide-pool-logger", "buoy-telemetry"]],
  ["budget-limits", "Budget limits", 0, 48, ["parts-drawer"]],
  ["parts-drawer", "Parts drawer", 0, 15, ["budget-limits"]],
  ["short-answers", "Short answers first", 1, 6, ["warn-before-risky"]],
  ["warn-before-risky", "Warn before anything risky", 1, 11, ["check-the-datasheet"]],
  ["check-the-datasheet", "Check the datasheet", 1, 27, ["parts-drawer"]],
  ["no-new-dependencies", "No surprise dependencies", 1, 19, ["lab-data-pipeline"]],
  ["plain-commit-messages", "Plain commit messages", 1, 41, ["lab-data-pipeline"]],
  ["explain-electronics", "Explain electronics from zero", 1, 23, ["learning-kicad", "warn-before-risky"]],
  ["units-always", "Always state units", 1, 8, ["salinity-calibration"]],
  ["laptop-setup", "Laptop setup", 2, 30, ["no-new-dependencies"]],
  ["flashing-boards", "Flashing the boards", 2, 16, ["tide-pool-logger"]],
  ["lab-server", "Lab server", 2, 95, ["lab-data-pipeline"]],
  ["plot-style", "Plot style", 2, 52, ["thesis-figures"]],
  ["backup-routine", "Backup routine", 2, 62, ["lab-server"]],
  ["learning-kicad", "Learning KiCad", 3, 13, ["tide-pool-logger", "explain-electronics"]],
  ["stats-refresher", "Statistics refresher", 3, 37, ["thesis-figures"]],
  ["scuba-cert", "Dive certification", 3, 71, ["field-season"]],
  ["reading-list", "Reading list", 3, 26, ["units-always"]],
  ["tide-pool-logger", "Tide pool logger", 4, 3, ["parts-drawer", "learning-kicad", "field-season", "salinity-calibration"]],
  ["salinity-calibration", "Salinity calibration", 4, 10, ["tide-pool-logger", "units-always"]],
  ["buoy-telemetry", "Buoy telemetry", 4, 22, ["tide-pool-logger", "budget-limits"]],
  ["lab-data-pipeline", "Lab data pipeline", 4, 5, ["lab-server", "no-new-dependencies", "plain-commit-messages"]],
  ["thesis-figures", "Thesis figures", 4, 17, ["plot-style", "stats-refresher", "lab-data-pipeline"]],
  ["aquarium-monitor", "Aquarium monitor", 4, 58, ["tide-pool-logger"]],
  ["lab-website", "Lab website refresh", 4, 44, ["field-season"]],
  ["seminar-talk", "Seminar talk", 4, 2, ["tide-pool-logger", "salinity-calibration"]],
  ["grant-budget", "Small grant budget", 4, 29, ["parts-drawer", "budget-limits"]],
  ["hackathon-plan", "Hackathon plan", 5, 120, ["hackathon-lessons"]],
  ["hackathon-lessons", "Hackathon lessons", 5, 118, ["tide-pool-logger", "seminar-talk"]],
  ["hackathon-teammates", "Hackathon teammates", 5, 121, ["hackathon-plan"]],
];
const COLORS = ["#d4a94f", "#d9514e", "#62b0a2", "#9f84c0", "#6c98c9", "#a9b86f"]; // the app's pigments: ochre, madder, verdigris, mauve, smalt, sage
const REGIONS = ["stem", "frontal", "cerebellum", "temporal", "parietal", "occipital"];
const REGION_NAME = { stem: "brain stem", frontal: "frontal lobe", cerebellum: "cerebellum", temporal: "temporal lobe", parietal: "parietal lobe", occipital: "occipital lobe" };

// ---------------------------------------------------------------- building the brain (from the app)
const B = {}; // brainMesh (the skin), brainCloud (the particles), brainCore (the hippocampus)
function hashOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise3(x, y, z) {                               // smooth noise in 0..1
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const h = (a, b, c) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(mix(mix(h(xi, yi, zi), h(xi + 1, yi, zi), u), mix(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
             mix(mix(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), mix(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}
const smooth = (lo, hi, v) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
/* How raised the modelled parts are at a point: 1 on a fold, 0 in the groove between two. */
function foldHeight(kind, x, y, z) {
  if (kind === 2) return 0.72 + 0.28 * Math.abs(Math.sin(Math.atan2(z, x + 0.22) * 7));          // stem: long fibres
  return smooth(0.0, 0.42, Math.abs(Math.sin(y * 64 + 2.6 * noise3(x * 3, y * 3, z * 3))));       // cerebellum: fine leaves
}
const ball = (x, y, z, cx, cy, cz, rx, ry, rz) => {    // roughly how far a point is outside (+) or inside (-) a rounded form
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  return (Math.sqrt(a * a + b * b + c * c) - 1) * (rx < ry ? (rx < rz ? rx : rz) : (ry < rz ? ry : rz));
};
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const MM = 0.0113, MID = -17, HIGH = 16, LIFT = 0.085;     // the scan is in millimetres: this turns them into the units used here
const hit = { kind: 1 };                                  // what the last call to under() found
function under(x, y, z) {                                 // the cerebellum (1) and the stem (2), worked out in millimetres
  const f = x / MM + MID, u = (y - LIFT) / MM + HIGH, s = z / MM;
  let d = ball(f, u, Math.abs(s), -57, -35, 19, 31, 20, 32);
  hit.kind = 1;
  const h = clamp(((f + 20) * -12 + (u + 14) * -44) / 2080, 0, 1);                  // stem: a short tapering column
  const px = f + 20 + 12 * h, py = u + 14 + 44 * h;
  let st = Math.sqrt(px * px + py * py + s * s) - (11.5 - 4 * h);
  st = blend(st, ball(f, u, s, -19, -32, 0, 13, 13, 15), 5);                        // with the bulge of the pons
  if (st < d) { d = st; hit.kind = 2; }
  return d * MM;
}
function lobeOf(x, y, z) {                                // which lobe of the cerebrum a point belongs to
  const f = x / MM + MID + 7 * (noise3(x * 5 + 5, y * 5, z * 5) - 0.5), u = (y - LIFT) / MM + HIGH, s = Math.abs(z / MM);
  const fissure = f > -45 ? -10 + (10 - f) * 0.6 : 23 + (f + 45) * 0.9;             // the long groove above the temporal lobe
  if (f > -68 && f < 32 && u < fissure && (f < 0 || s > 22) && (f < 10 || u < -12)) return 'temporal';
  if (f < -68 - 0.2 * u) return 'occipital';
  const central = u >= 20 ? -8 - 0.55 * (u - 20) : -8 + 0.4 * (20 - u);             // the groove between frontal and parietal
  return f > central ? 'frontal' : 'parietal';
}

/* The hippocampus, which the app is named after: a small curled form deep in each temporal lobe. It is modelled too,
   and it is the heart of the picture: the brain grows out of it and every memory is tied back to it. */
// its path in millimetres: how far forward, how far up, how far out to the side, and how thick. First the hippocampus
// itself (a broad head at the front, tapering to a tail that climbs at the back), then the fornix, the thin arch
// of fibres that leaves the tail, sweeps up and forward under the middle of the brain, and dives to its end.
const CORE_PATH = [[-8, -22, 24, 6.5], [-13, -20, 27, 8.5], [-19, -17, 29, 7.5], [-25, -14, 30, 6.0], [-31, -10, 29, 5.2], [-36, -5, 27, 4.4],
  [-40, 1, 23, 3.6], [-42, 8, 18, 2.8], [-41, 15, 12, 1.7], [-35, 22, 7, 1.4], [-25, 26, 4, 1.3], [-13, 25, 3, 1.3], [-3, 18, 3, 1.3],
  [1, 7, 3, 1.3], [-1, -4, 4, 1.3], [-5, -12, 5, 2.2]];
const CORE_BODY = 7 / 15;                                 // up to here along the path is the hippocampus proper
function coreAt(t, side) {                                // a point along the path (0 at the head) and the thickness there
  const n = CORE_PATH.length - 1, at = clamp(t, 0, 1) * n, k = Math.min(n - 1, Math.floor(at)), u = at - k;
  const P = (q) => CORE_PATH[clamp(q, 0, n)];
  const curve = (c) => {                                  // a smooth line through the path's points
    const a = P(k - 1)[c], b = P(k)[c], d = P(k + 1)[c], e = P(k + 2)[c];
    return 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u);
  };
  return { x: (curve(0) - MID) * MM, y: (curve(1) - HIGH) * MM + LIFT, z: (side ? -1 : 1) * curve(2) * MM, r: Math.max(0.8, curve(3)) * 1.1 * MM };
}
const CORE = [coreAt(0.2, 0), coreAt(0.2, 1)], CORE_COLOR = '#ffd49a';
let coreDots = [];
function makeCore(count) {
  const rnd = rng(23), pos = new Float32Array(count * 3), seed = new Float32Array(count), along = new Float32Array(count);
  coreDots = [];
  for (let i = 0; i < count; i++) {
    const t = rnd() < 0.8 ? rnd() * CORE_BODY : CORE_BODY + rnd() * (1 - CORE_BODY), c = coreAt(t, i % 2);
    const r = c.r * (t < 0.16 ? 1 + 0.18 * Math.sin(t * 150) : 1) * (0.45 + 0.55 * Math.sqrt(rnd()));   // the head is knuckled
    const a = rnd() * 6.2832, h = rnd() * 2 - 1, w = Math.sqrt(1 - h * h);
    pos[i * 3] = c.x + r * w * Math.cos(a); pos[i * 3 + 1] = c.y + 0.8 * r * h; pos[i * 3 + 2] = c.z + r * w * Math.sin(a);
    seed[i] = rnd(); along[i] = t;
    if (i % 14 === 0) coreDots.push({ x: pos[i * 3], y: pos[i * 3 + 1], z: pos[i * 3 + 2] });
  }
  B.brainCore = { count, pos, seed, along, at: CORE[0] };
}

/* The skin of the modelled parts: every small box the surface passes through gets one corner point; neighbours are joined up. */
function skinUnder() {
  const C = 0.02, X0 = -0.95, Y0 = -0.82, Z0 = -0.62, NX = 60, NY = 46, NZ = 63;
  const at = (i, j, k) => i + NX * (j + NY * k);
  const f = new Float32Array(NX * NY * NZ);
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) f[at(i, j, k)] = under(X0 + i * C, Y0 + j * C, Z0 + k * C);
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cell = new Int32Array(NX * NY * NZ).fill(-1), pos = [], corner = new Float32Array(8);
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) { corner[c] = f[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (corner[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      if ((corner[a] < 0) === (corner[b] < 0)) continue;
      const t = corner[a] / (corner[a] - corner[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    cell[at(i, j, k)] = pos.length / 3;
    pos.push(X0 + (i + sx / n) * C, Y0 + (j + sy / n) * C, Z0 + (k + sz / n) * C);
  }
  const index = [];
  const quad = (a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) index.push(a, b, c, a, c, d); };
  for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const here = f[at(i, j, k)] < 0;
    if (here !== (f[at(i + 1, j, k)] < 0)) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)]);
    if (here !== (f[at(i, j + 1, k)] < 0)) quad(cell[at(i - 1, j, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i - 1, j, k)]);
    if (here !== (f[at(i, j, k + 1)] < 0)) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)]);
  }
  return { pos, index };
}

/* The whole skin: the scanned cerebrum (if the file arrived) and the modelled parts, as one set of triangles. */
function makeBrainMesh(scan) {
  const low = skinUnder();
  let n0 = 0, t0 = 0, step = 0, sp = null, sd = null, si = null;
  if (scan && scan.byteLength > 16 && new Uint32Array(scan, 0, 1)[0] === 0x4E524248) {            // "HBRN"
    const view = new DataView(scan);
    n0 = view.getUint32(4, true); t0 = view.getUint32(8, true); step = view.getFloat32(12, true);
    sp = new Int16Array(scan, 16, n0 * 3); sd = new Int8Array(scan, 16 + n0 * 6, n0);
    si = new Uint16Array(scan, 16 + n0 * 7 + (n0 % 2), t0 * 3);
  }
  const count = n0 + low.pos.length / 3;
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), kind = new Float32Array(count), crease = new Float32Array(count);
  const w1 = new Float32Array(count * 3), w2 = new Float32Array(count * 3);    // how much of each region a point is
  const index = new Uint32Array(t0 * 3 + low.index.length);
  for (let v = 0; v < n0; v++) {                           // the scan lists right, forward, up
    pos[v * 3] = (sp[v * 3 + 1] * step - MID) * MM; pos[v * 3 + 1] = (sp[v * 3 + 2] * step - HIGH) * MM + LIFT; pos[v * 3 + 2] = sp[v * 3] * step * MM;
    crease[v] = 1 - smooth(-0.35, 0.85, sd[v] / 60);       // 1 on the crown of a fold, 0 deep in a groove
  }
  index.set(si || [], 0);
  pos.set(low.pos, n0 * 3);
  for (let i = 0; i < low.index.length; i++) index[t0 * 3 + i] = low.index[i] + n0;
  for (let t = 0; t < t0; t++) {                           // the scan brings no normals: each point takes its triangles' average
    const a = index[t * 3] * 3, b = index[t * 3 + 1] * 3, c = index[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { nrm[q] += cx; nrm[q + 1] += cy; nrm[q + 2] += cz; }
  }
  const E = 0.004;
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let name;
    if (v < n0) name = lobeOf(x, y, z);
    else {
      const d = under(x, y, z);
      kind[v] = hit.kind; crease[v] = 1; name = hit.kind === 1 ? 'cerebellum' : 'stem';
      nrm[v * 3] = under(x + E, y, z) - d; nrm[v * 3 + 1] = under(x, y + E, z) - d; nrm[v * 3 + 2] = under(x, y, z + E) - d;
    }
    const g = Math.sqrt(nrm[v * 3] ** 2 + nrm[v * 3 + 1] ** 2 + nrm[v * 3 + 2] ** 2) || 1;
    nrm[v * 3] /= g; nrm[v * 3 + 1] /= g; nrm[v * 3 + 2] /= g;
    const r = REGIONS.indexOf(name);
    (r < 3 ? w1 : w2)[v * 3 + (r % 3)] = 1;
  }
  B.brainMesh = { pos, nrm, kind, crease, w1, w2, index };
}

/* The particles: spread evenly over the skin, each one knowing its region, how raised its fold is and which way it faces. */
function makeBrain(count) {
  const { pos: P, nrm: N, kind: K, crease: H, index: I } = B.brainMesh, tris = I.length / 3;
  const rnd = rng(11);
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), bump = new Float32Array(count * 3);
  const region = new Float32Array(count), shade = new Float32Array(count), seed = new Float32Array(count);
  const area = new Float32Array(tris);
  let total = 0;
  for (let t = 0; t < tris; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    // what lies deep in a groove is hardly seen, so it gets few particles
    total += (area[t] = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2 * (0.12 + 0.88 * (H[a] + H[b] + H[c]) / 3));
  }
  // each triangle gets its fair share, and no two particles may sit closer than R: that is what makes the spread look combed
  const sample = [], every = Math.max(1, Math.floor(count / 9500)), share = 3 * count / total;
  const R = 0.8 * Math.sqrt(total / count), R2 = R * R, inv = 1 / R, MASK = (1 << 21) - 1;
  const head = new Int32Array(MASK + 1).fill(-1), next = new Int32Array(count);
  const slot = (i, j, k) => (Math.imul(i | (j << 10) | (k << 20), 0x9E3779B1) >>> 11) & MASK;
  // memories keep clear of the hippocampus, so that seen from the side nothing sits in front of it
  const clear = Array.from({ length: 12 }, (_, i) => coreAt(i / 11 * CORE_BODY, 0));
  const covers = (x, y) => clear.some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 < (c.r + 0.055) ** 2);
  let n = 0, owed = 0;
  for (let t = 0; t < tris; t++) {
    owed += area[t] * share;
    while (owed >= 1 && n < count) {
      owed -= 1;
      const ia = I[t * 3], ib = I[t * 3 + 1], ic = I[t * 3 + 2], a = ia * 3, b = ib * 3, c = ic * 3;
      let u = rnd(), v = rnd();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const w = 1 - u - v;
      let x = P[a] * w + P[b] * u + P[c] * v, y = P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, z = P[a + 2] * w + P[b + 2] * u + P[c + 2] * v;
      let nx = N[a] * w + N[b] * u + N[c] * v, ny = N[a + 1] * w + N[b + 1] * u + N[c + 1] * v, nz = N[a + 2] * w + N[b + 2] * u + N[c + 2] * v;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const kind = K[ia];
      let name, h, mx = nx, my = ny, mz = nz;
      if (kind === 0) {                                    // the scan: its folds are real, so nothing is added
        h = H[ia] * w + H[ib] * u + H[ic] * v;
        name = lobeOf(x, y, z);
      } else {                                             // the modelled parts: fold the surface and tilt the light to match
        const off = under(x, y, z);
        x -= nx * off; y -= ny * off; z -= nz * off;
        h = foldHeight(kind, x, y, z); name = kind === 1 ? 'cerebellum' : 'stem';
        const depth = kind === 1 ? 0.012 : 0.005;
        let ax = -nz, ay = 0, az = nx;
        const al = Math.sqrt(ax * ax + az * az);
        if (al < 0.05) { ax = 1; az = 0; } else { ax /= al; az /= al; }
        const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, e = 0.012;
        const da = (foldHeight(kind, x + ax * e, y + ay * e, z + az * e) - h) / e, db = (foldHeight(kind, x + bx * e, y + by * e, z + bz * e) - h) / e;
        mx = nx - depth * 2.2 * (da * ax + db * bx); my = ny - depth * 2.2 * (da * ay + db * by); mz = nz - depth * 2.2 * (da * az + db * bz);
        const ml = Math.sqrt(mx * mx + my * my + mz * mz) || 1; mx /= ml; my /= ml; mz /= ml;
        x += nx * depth * (h - 0.7); y += ny * depth * (h - 0.7); z += nz * depth * (h - 0.7);
      }
      const ci = Math.floor((x + 1.5) * inv), cj = Math.floor((y + 1.5) * inv), ck = Math.floor((z + 1.5) * inv);
      let crowded = false;
      for (let dk = -1; dk <= 1 && !crowded; dk++) for (let dj = -1; dj <= 1 && !crowded; dj++) for (let di = -1; di <= 1 && !crowded; di++)
        for (let q = head[slot(ci + di, cj + dj, ck + dk)]; q >= 0; q = next[q]) {
          const qx = pos[q * 3] - x, qy = pos[q * 3 + 1] - y, qz = pos[q * 3 + 2] - z;
          if (qx * qx + qy * qy + qz * qz < R2) { crowded = true; break; }
        }
      if (crowded) continue;
      const home = slot(ci, cj, ck);
      next[n] = head[home]; head[home] = n;
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
      nrm[n * 3] = nx; nrm[n * 3 + 1] = ny; nrm[n * 3 + 2] = nz;
      bump[n * 3] = mx; bump[n * 3 + 1] = my; bump[n * 3 + 2] = mz;
      region[n] = REGIONS.indexOf(name); shade[n] = h; seed[n] = rnd();
      // a place a memory can sit: on the crown of a fold, facing outward
      if (n % every === 0 && h > 0.7 && (kind !== 0 || Math.abs(z) > 0.12) && !covers(x, y)) sample.push({ x, y, z, region: name, t: 0.75 + 0.6 * seed[n] });
      n++;
    }
  }
  B.brainCloud = { count: n, pos, nrm, bump, region, shade, seed };
  return sample;
}

// ---------------------------------------------------------------- the shaders (from the app)
const SEGMENTS = 22;          // pieces per link
const PROJECT = /* glsl */`
  uniform vec4 uRot;          // cos/sin of the turn about the vertical axis, then of the tilt
  uniform float uUnit, uZoom, uDpr;
  uniform vec2 uCenter, uView;
  const float FOCAL = 3.4;
  vec3 turn(vec3 p) {
    float x1 = p.x * uRot.x + p.z * uRot.y, z1 = -p.x * uRot.y + p.z * uRot.x;
    return vec3(x1, p.y * uRot.z - z1 * uRot.w, p.y * uRot.w + z1 * uRot.z);
  }
  vec4 place(vec3 v, out float s) {
    s = FOCAL / (FOCAL + v.z);
    float k = s * uUnit * uZoom;
    vec2 px = vec2(uCenter.x + v.x * k, uCenter.y - v.y * k);
    return vec4(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0, clamp(v.z * 0.2, -0.9, 0.9), 1.0);
  }`;

const SURFACE_VERT = PROJECT + /* glsl */`
  attribute vec3 aNormal, aBump;
  attribute float aRegion, aShade, aSeed;
  uniform vec3 uColors[6];
  uniform float uDim[6], uLit[6];
  uniform float uTime, uGrow, uAlpha, uMotion;
  uniform vec3 uFocus;
  uniform float uFocusAge, uFocusOn;
  uniform vec3 uCore;            // the middle of the hippocampus (on the +z side)
  uniform vec4 uSwirl[2];        // where the particles are stirred up (under the pointer, around the open memory) and how strongly
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    // the entrance: every particle streams out of the hippocampus on its side and settles into its place
    float settle = clamp((uGrow - 0.3) * 0.85 - aSeed * 0.7, 0.0, 1.0);
    settle = 1.0 - pow(1.0 - settle, 3.0);
    vec3 from = vec3(uCore.xy, position.z < 0.0 ? -uCore.z : uCore.z) + 0.05 * vec3(sin(aSeed * 91.0), cos(aSeed * 67.0), sin(aSeed * 43.0));
    vec3 at = mix(from, position, settle);
    // not every particle keeps to the surface: some hang a little way off it, and all of them drift
    float loose = pow(fract(aSeed * 17.31), 5.0);
    at += aNormal * settle * (0.16 * loose + uMotion * (0.004 + 0.03 * loose) * sin(uTime * 0.7 + aSeed * 60.0));
    float stir = 0.0;
    for (int i = 0; i < 2; i++) {                                     // near the pointer and the open memory they burst outward
      vec3 rel = at - uSwirl[i].xyz;
      float w = uSwirl[i].w * settle * exp(-dot(rel, rel) / 0.013);
      float reach = fract(aSeed * 7.77);
      float breathe = 0.80 + 0.20 * uMotion * sin(uTime * 1.6 + aSeed * 50.0);
      at += (aNormal * (0.06 + 0.60 * reach * reach) + rel * 0.7) * w * breathe;
      stir = max(stir, w);
    }
    vec3 v = turn(at), n = turn(aNormal), b = turn(aBump);
    float s;
    gl_Position = place(v, s);
    gl_Position.z = clamp((v.z - 0.010) * 0.2, -0.9, 0.9);          // sit just in front of the skin drawn beneath
    int region = int(aRegion + 0.5);
    float facing = -n.z;
    float front = mix(1.0, smoothstep(0.0, 0.22, facing), settle);    // once settled, what faces away is hidden
    float key = max(dot(b, normalize(vec3(-0.40, 0.62, -0.68))), 0.0);
    float fill = 0.30 * max(dot(b, normalize(vec3(0.75, -0.10, -0.55))), 0.0);
    float ridge = smoothstep(0.18, 0.62, aShade);                     // particles thin out and darken into the grooves
    float even = mix(0.50, 1.0, clamp(facing, 0.0, 1.0));             // they bunch up at the edges; thin them there
    // slow waves of activity crossing the surface
    float wave = sin(dot(position, vec3(2.2, 1.3, 1.6)) * 2.4 - uTime * 0.55 + 2.0 * sin(position.y * 2.6 + uTime * 0.17));
    float activity = uMotion * pow(max(wave, 0.0), 10.0);
    float ring = distance(position, uFocus) - uFocusAge * 0.85;
    float ripple = uFocusOn * exp(-ring * ring * 60.0) * exp(-uFocusAge * 1.1);
    float lit = uLit[region];
    float light = 0.21 + 0.65 * key * key + 0.55 * key + fill;
    float near = mix(1.0, 0.58, smoothstep(-0.55, 0.45, v.z));        // what is further away is dimmer
    vAlpha = uAlpha * uDim[region] * front * even * mix(0.16, 1.0, ridge) * mix(1.0, 0.55, loose) * light * near * settle
           * (1.0 + 0.9 * activity + 0.7 * lit + 2.5 * ripple + 1.5 * stir);
    vec3 tissue = mix(vec3(0.82, 0.79, 0.72), uColors[region], clamp(mix(0.68, 0.94, lit) + 0.4 * stir, 0.0, 1.0));
    vColor = mix(tissue, vec3(1.0), clamp(0.12 * key + 0.35 * activity + 0.75 * ripple, 0.0, 0.9));
    gl_PointSize = (0.75 + 0.8 * ridge + 0.9 * fract(aSeed * 3.3) * fract(aSeed * 3.3)) * (1.0 + 0.5 * stir) * s * sqrt(uZoom) * uDpr * clamp(uUnit / 330.0, 0.75, 2.2);
  }`;
const SOFT_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.12, d));
  }`;

/* The surface as a real skin. The folds are not in the shape: they are worked out for every pixel, so they stay sharp up close. */
const SKIN_VERT = PROJECT + /* glsl */`
  attribute vec3 aNormal;
  attribute vec3 aW1, aW2;
  attribute float aKind, aCrease;
  varying vec3 vObj, vN, vW1, vW2;
  varying float vCrease;
  flat varying float vKind;
  void main() {
    float s;
    gl_Position = place(turn(position), s);
    vObj = position; vN = aNormal; vCrease = aCrease; vW1 = aW1; vW2 = aW2; vKind = aKind;
  }`;
const SKIN_FRAG = PROJECT + /* glsl */`
  uniform vec3 uColors[6];
  uniform float uDim[6], uLit[6];
  uniform float uAlpha;
  varying vec3 vObj, vN, vW1, vW2;
  varying float vCrease;
  flat varying float vKind;
  void main() {
    vec3 gv = turn(normalize(vN));
    float facing = clamp(-gv.z, 0.0, 1.0);
    float key = max(dot(gv, normalize(vec3(-0.40, 0.62, -0.68))), 0.0);
    float lit = dot(vW1, vec3(uLit[0], uLit[1], uLit[2])) + dot(vW2, vec3(uLit[3], uLit[4], uLit[5]));
    float dim = dot(vW1, vec3(uDim[0], uDim[1], uDim[2])) + dot(vW2, vec3(uDim[3], uDim[4], uDim[5]));
    vec3 tint = uColors[0] * vW1.x + uColors[1] * vW1.y + uColors[2] * vW1.z + uColors[3] * vW2.x + uColors[4] * vW2.y + uColors[5] * vW2.z;
    vec3 tissue = mix(vec3(0.62, 0.58, 0.52), tint, mix(0.35, 0.9, lit));
    // a faint body so the form reads as one solid thing, and a fine line of light along its edge
    float body = (0.004 + 0.014 * key) * mix(0.5, 1.0, vCrease);
    float edge = 0.05 * pow(1.0 - facing, 5.0);
    gl_FragColor = vec4(tissue * (body + edge) * (1.0 + 0.8 * lit) * uAlpha * dim, 1.0);
  }`;

/* The hippocampus: a warm knot of particles that shows through the shell around it. */
const CORE_VERT = PROJECT + /* glsl */`
  attribute float aSeed, aAlong;
  uniform float uTime, uMotion, uGrow, uAlpha, uBoost, uFlare;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 at = position + uMotion * 0.006 * vec3(sin(uTime * 0.9 + aSeed * 40.0), cos(uTime * 0.7 + aSeed * 63.0), sin(uTime * 0.8 + aSeed * 21.0));
    vec3 v = turn(at);
    float s;
    gl_Position = place(v, s);
    float wave = 0.5 + 0.5 * sin(aAlong * 9.0 - uTime * 1.8);        // a slow pulse running along it
    float near = mix(1.0, 0.45, smoothstep(-0.4, 0.4, v.z));
    vAlpha = uAlpha * clamp(uGrow * 3.0, 0.0, 1.0) * near * (0.35 + 0.65 * aSeed)
           * (0.46 + 0.26 * wave * uMotion + 0.16 * uBoost + 0.32 * uFlare + 0.9 * (1.0 - clamp(uGrow - 0.4, 0.0, 1.0)));
    vAlpha *= mix(1.0, 0.5, smoothstep(0.44, 0.50, aAlong));        // the fornix is fainter than the hippocampus itself
    vColor = mix(vec3(1.0, 0.72, 0.36), vec3(1.0), 0.12 + 0.5 * uFlare + 0.2 * wave);
    gl_PointSize = (1.3 + 1.5 * aSeed) * (1.0 + 0.15 * uBoost + 0.4 * uFlare) * s * sqrt(uZoom) * uDpr * clamp(uUnit / 330.0, 0.75, 2.2);
  }`;

const LINK_VERT = PROJECT + /* glsl */`
  attribute vec3 aColor;
  attribute float aAlong, aAlpha, aPhase;
  uniform float uTime, uMotion;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float s;
    gl_Position = place(turn(position), s);
    // a signal runs along each link, each at its own pace
    float at = fract(aAlong - uTime * (0.16 + 0.10 * fract(aPhase * 7.0)) + aPhase);
    float pulse = uMotion * smoothstep(0.10, 0.0, abs(at - 0.5));
    float ends = smoothstep(0.0, 0.08, aAlong) * smoothstep(1.0, 0.92, aAlong);
    vColor = mix(aColor, vec3(1.0), 0.6 * pulse);
    vAlpha = aAlpha * (0.55 + 2.4 * pulse * ends);
  }`;
const LINK_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() { gl_FragColor = vec4(vColor, vAlpha); }`;

// ---------------------------------------------------------------- building off the main thread
// Spreading a few hundred thousand particles over the surface takes most of a second, longer on a phone.
// A worker (this same file, loaded again) does it, so the page never freezes; if workers of this kind
// aren't available, it is done here in two steps instead.
const packBrain = (spots) => ({ spots, mesh: B.brainMesh, cloud: B.brainCloud, core: B.brainCore });
if (WORKER) self.onmessage = (e) => {
  const { scan, count, core } = e.data;
  makeBrainMesh(scan); const spots = makeBrain(count); makeCore(core);
  const out = packBrain(spots), buffers = new Set();
  for (const part of [out.mesh, out.cloud, out.core]) for (const v of Object.values(part)) if (v && v.buffer instanceof ArrayBuffer) buffers.add(v.buffer);
  self.postMessage(out, [...buffers]);
};
async function buildBrain(scan, count, core) {
  try {
    return await new Promise((resolve, reject) => {
      const w = new Worker(import.meta.url, { type: "module" });
      const stop = setTimeout(() => { w.terminate(); reject(new Error("brain worker timed out")); }, 20000);
      w.onmessage = (e) => { clearTimeout(stop); w.terminate(); resolve(e.data); };
      w.onerror = (e) => { clearTimeout(stop); w.terminate(); reject(new Error("brain worker: " + (e.message || "failed to start"))); };
      w.postMessage({ scan, count, core });
    });
  } catch (err) {
    console.warn("hippo3d: building on the main thread.", err);
    makeBrainMesh(scan); await breathe();
    const spots = makeBrain(count); await breathe();
    makeCore(core);
    return packBrain(spots);
  }
}

// ---------------------------------------------------------------- the scene
const MARK_VERT = PROJECT + /* glsl */`
  attribute vec3 aColor;
  attribute float aShow, aHot, aRing;
  varying vec3 vColor;
  varying float vAlpha, vRing;
  void main() {
    vec3 v = turn(position);
    float s;
    gl_Position = place(v, s);
    gl_Position.z = clamp((v.z - 0.035) * 0.2, -0.9, 0.9);          // just in front of the particles it sits among
    vColor = mix(aColor, vec3(1.0), 0.35 * aHot);
    vRing = aRing;
    vAlpha = aShow * mix(1.0, 0.3, smoothstep(-0.05, 0.35, v.z));            // on the far side: still there, fainter
    gl_PointSize = (19.0 + 8.0 * aHot + 7.0 * aRing) * (0.4 + 0.6 * aShow) * s * sqrt(uZoom) * uDpr * clamp(uUnit / 330.0, 0.75, 2.2);
  }`;
const MARK_FRAG = /* glsl */`
  uniform vec3 uAlarm;
  varying vec3 vColor;
  varying float vAlpha, vRing;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float disc = smoothstep(0.56, 0.50, d);                        // the memory: a plain disc of its section's pigment
    float edge = smoothstep(0.70, 0.64, d);                        // edged in the page colour so it reads against the particles
    float ring = vRing * smoothstep(0.09, 0.03, abs(d - 0.86));    // a red ring: this one may be out of date
    vec3 col = mix(mix(vec3(0.0), vColor, disc), uAlarm, ring);
    gl_FragColor = vec4(col, max(edge, ring) * vAlpha);
  }`;
const OUT_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const OUT_FRAG = /* glsl */`
  uniform sampler2D uMap;
  uniform vec3 uBg;
  varying vec2 vUv;
  void main() {
    vec3 c = clamp(texture2D(uMap, vUv).rgb, 0.0, 1.0);
    vec3 lo = c * 12.92, hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;        // the picture is worked out in linear light; this is the step to the screen
    gl_FragColor = vec4(uBg + mix(lo, hi, step(vec3(0.0031308), c)), 1.0);
  }`;

async function brainScene(sec, opts = {}) {
  const THREE = await import("./vendor/three-0.170.0/three.module.min.js");
  const stage = sec.querySelector(".o3-stage"), canvas = stage.querySelector("canvas"), tagsEl = stage.querySelector(".o3-tags");
  const steps = [...sec.querySelectorAll(".o3-steps li")], bar = [...sec.querySelectorAll(".o3-bar span")];
  const ask = stage.querySelector(".hb-ask"), hint = stage.querySelector(".hb-hint");
  const res = await fetch("models/brain.bin");
  if (!res.ok) throw new Error("brain.bin " + res.status);
  const scan = await res.arrayBuffer();
  const small = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
  const { spots, mesh, cloud, core: coreData } = await buildBrain(scan, opts.card ? 110000 : small ? 150000 : 280000, opts.card ? 5000 : 9000);

  // ---- the memories take their places: each in its section's lobe, spread out, the same way the app does it.
  // The four the search stop finds are kept on the side that faces you, so their names can be read.
  const FOUND = ["salinity-calibration", "tide-pool-logger", "units-always", "seminar-talk"], HUB = "tide-pool-logger";
  const STALE = ["hackathon-teammates", "hackathon-plan", "scuba-cert", "aquarium-monitor", "lab-website", "stats-refresher", "field-season"]; // what the app's health report flags in the demo folder
  const nodes = MEMORIES.map(([name, title, si, days, links]) => ({ name, title, si, days, links, region: REGIONS[si % REGIONS.length], color: COLORS[si % COLORS.length], show: 0, hot: 0, ring: 0 }));
  const byName = new Map(nodes.map((n) => [n.name, n]));
  {
    const pools = Object.create(null), taken = Object.create(null);
    for (const p of spots) (pools[p.region] ||= []).push(p);
    for (const node of [...nodes].sort((a, b) => (FOUND.includes(b.name) - FOUND.includes(a.name)) || a.name.localeCompare(b.name))) {
      let pool = pools[node.region] || spots;
      if (FOUND.includes(node.name)) { const near = pool.filter((p) => p.z > 0.3 && p.y > -0.1); if (near.length > 8) pool = near; }
      const used = (taken[node.region] ||= []), rnd = rng(hashOf(node.name));
      let best = pool[Math.floor(rnd() * pool.length)], bestGap = -1;
      for (let k = 0; k < 70; k++) {
        const cand = pool[Math.floor(rnd() * pool.length)];
        let gap = Infinity;
        for (const u of used) gap = Math.min(gap, Math.hypot(cand.x - u.x, cand.y - u.y, cand.z - u.z));
        if (gap > bestGap) { bestGap = gap; best = cand; }
        if (!used.length) break;
      }
      used.push(best);
      node.pos = { x: best.x, y: best.y, z: best.z };
    }
  }
  const pairs = [], seen = new Set();
  for (const a of nodes) for (const l of a.links) {
    const b = byName.get(l); if (!b) continue;
    const key = a.name < b.name ? a.name + "|" + b.name : b.name + "|" + a.name;
    if (!seen.has(key)) { seen.add(key); pairs.push([a, b]); }
  }
  const found = FOUND.map((n) => byName.get(n)), hub = byName.get(HUB), stale = STALE.map((n) => byName.get(n));
  const hubNear = new Set(pairs.filter(([a, b]) => a === hub || b === hub).map(([a, b]) => (a === hub ? b : a)));
  // where each lobe's name goes: the middle of the lobe's outer face
  const anchors = REGIONS.map((region) => {
    const own = spots.filter((p) => p.region === region), pts = own.filter((p) => p.z > 0.12);
    const use = pts.length > 6 ? pts : own, c = { x: 0, y: 0, z: 0 };
    for (const p of use) { c.x += p.x / use.length; c.y += p.y / use.length; c.z += p.z / use.length; }
    let best = use[0], gap = Infinity;
    for (const p of use) { const g = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (g < gap) { gap = g; best = p; } }
    return best;
  });

  // ---- drawing: the app's three layers (skin, particles, hippocampus) plus links and the memory discs
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 1);
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const shared = {
    uRot: { value: new THREE.Vector4(1, 0, 1, 0) }, uUnit: { value: 300 }, uZoom: { value: 1 }, uDpr: { value: 1 },
    uCenter: { value: new THREE.Vector2() }, uView: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uMotion: { value: 1 },
  };
  const attr = (g, name, array, size) => g.setAttribute(name, new THREE.BufferAttribute(array, size));
  const glow = (vertexShader, fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const colors = COLORS.map((c) => new THREE.Color(c));
  const surfaceU = {
    uColors: { value: colors }, uDim: { value: [1, 1, 1, 1, 1, 1] }, uLit: { value: [0, 0, 0, 0, 0, 0] },
    uGrow: { value: 0 }, uAlpha: { value: 1 }, uFocus: { value: new THREE.Vector3() }, uFocusAge: { value: 99 }, uFocusOn: { value: 0 },
    uSwirl: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uCore: { value: new THREE.Vector3(coreData.at.x, coreData.at.y, Math.abs(coreData.at.z)) },
  };
  {
    const g = new THREE.BufferGeometry();
    attr(g, "position", cloud.pos, 3); attr(g, "aNormal", cloud.nrm, 3); attr(g, "aRegion", cloud.region, 1);
    attr(g, "aShade", cloud.shade, 1); attr(g, "aBump", cloud.bump, 3); attr(g, "aSeed", cloud.seed, 1);
    g.setDrawRange(0, cloud.count);
    const m = glow(SURFACE_VERT, SOFT_FRAG, surfaceU); m.depthTest = true;
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  }
  const coreU = { uGrow: { value: 0 }, uAlpha: { value: 1 }, uBoost: { value: 0 }, uFlare: { value: 0 } };
  {
    const g = new THREE.BufferGeometry();
    attr(g, "position", coreData.pos, 3); attr(g, "aSeed", coreData.seed, 1); attr(g, "aAlong", coreData.along, 1);
    const pts = new THREE.Points(g, glow(CORE_VERT, SOFT_FRAG, coreU)); pts.frustumCulled = false; pts.renderOrder = 2; scene.add(pts);
  }
  const skinU = { ...surfaceU, uAlpha: { value: 1 } };
  let skin;
  {
    const g = new THREE.BufferGeometry();
    attr(g, "position", mesh.pos, 3); attr(g, "aNormal", mesh.nrm, 3); attr(g, "aW1", mesh.w1, 3); attr(g, "aW2", mesh.w2, 3);
    attr(g, "aKind", mesh.kind, 1); attr(g, "aCrease", mesh.crease, 1); g.setIndex(new THREE.BufferAttribute(mesh.index, 1));
    skin = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: SKIN_FRAG, uniforms: { ...shared, ...skinU }, side: THREE.DoubleSide, depthTest: true, depthWrite: true, blending: THREE.NoBlending }));
    skin.frustumCulled = false; skin.renderOrder = -1; scene.add(skin);
  }
  // links: an arc for every [[link]] between two memories, bent toward the middle of the brain, and a thread
  // from every memory to the hippocampus on its side. The shapes never change; only how bright each one is.
  const HEART = [0, 0.22, 0], CORE_AT = [coreAt(0.2, 0), coreAt(0.2, 1)], CORE_COLOR = new THREE.Color("#ffd49a"), PALE = new THREE.Color("#b9b2a4");
  const lines = pairs.map(([a, b]) => ({ a, b, pa: a.pos, pb: b.pos, ca: new THREE.Color(a.color), cb: new THREE.Color(b.color), thread: false }))
    .concat(nodes.map((n) => ({ a: n, b: null, pa: n.pos, pb: CORE_AT[n.pos.z >= 0 ? 0 : 1], ca: new THREE.Color(n.color), cb: CORE_COLOR, thread: true })));
  const LV = lines.length * SEGMENTS * 2;
  const lPos = new Float32Array(LV * 3), lCol = new Float32Array(LV * 3), lAlong = new Float32Array(LV), lAlpha = new Float32Array(LV), lPhase = new Float32Array(LV);
  const linkU = { uReveal: { value: 0 } };
  let lColAttr, lAlphaAttr;
  {
    let v = 0;
    lines.forEach((L, n) => {
      const { pa: a, pb: b } = L, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2;
      const cx = mx + (HEART[0] - mx) * 0.5, cy = my + (HEART[1] - my) * 0.5, cz = mz + (HEART[2] - mz) * 0.5, phase = (n * 0.6180339887) % 1;
      for (let k = 0; k < SEGMENTS; k++) for (const t of [k / SEGMENTS, (k + 1) / SEGMENTS]) {
        const u = 1 - t;
        lPos[v * 3] = u * u * a.x + 2 * u * t * cx + t * t * b.x; lPos[v * 3 + 1] = u * u * a.y + 2 * u * t * cy + t * t * b.y; lPos[v * 3 + 2] = u * u * a.z + 2 * u * t * cz + t * t * b.z;
        lAlong[v] = t; lPhase[v] = phase; v++;
      }
    });
    const g = new THREE.BufferGeometry();
    attr(g, "position", lPos, 3); attr(g, "aAlong", lAlong, 1); attr(g, "aPhase", lPhase, 1);
    lColAttr = new THREE.BufferAttribute(lCol, 3); lColAttr.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aColor", lColAttr);
    lAlphaAttr = new THREE.BufferAttribute(lAlpha, 1); lAlphaAttr.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aAlpha", lAlphaAttr);
    // the app's link shader, with one more input: how far along each link has been drawn so far
    const vert = LINK_VERT.replace("uniform float uTime, uMotion;", "uniform float uTime, uMotion, uReveal;").replace("vAlpha = aAlpha *", "vAlpha = smoothstep(0.0, 0.08, uReveal * 1.08 - aAlong) * aAlpha *");
    const seg = new THREE.LineSegments(g, glow(vert, LINK_FRAG, linkU)); seg.frustumCulled = false; scene.add(seg);
  }
  const mPos = new Float32Array(nodes.length * 3), mCol = new Float32Array(nodes.length * 3), mShow = new Float32Array(nodes.length), mHot = new Float32Array(nodes.length), mRing = new Float32Array(nodes.length);
  let mShowAttr, mHotAttr, mRingAttr;
  {
    nodes.forEach((n, i) => { const c = new THREE.Color(n.color); mPos.set([n.pos.x, n.pos.y, n.pos.z], i * 3); mCol.set([c.r, c.g, c.b], i * 3); });
    const g = new THREE.BufferGeometry();
    attr(g, "position", mPos, 3); attr(g, "aColor", mCol, 3);
    mShowAttr = new THREE.BufferAttribute(mShow, 1); mHotAttr = new THREE.BufferAttribute(mHot, 1); mRingAttr = new THREE.BufferAttribute(mRing, 1);
    for (const [name, a] of [["aShow", mShowAttr], ["aHot", mHotAttr], ["aRing", mRingAttr]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); }
    const m = new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, uniforms: { ...shared, uAlarm: { value: new THREE.Color("#e0604e") } }, transparent: true, depthTest: false, depthWrite: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
  }
  // The picture is drawn off screen in linear light, then put on the canvas over the page colour.
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true });
  const bg = new THREE.Color(), outScene = new THREE.Scene();
  const outMat = new THREE.ShaderMaterial({ vertexShader: OUT_VERT, fragmentShader: OUT_FRAG, uniforms: { uMap: { value: target.texture }, uBg: { value: new THREE.Vector3() } }, depthTest: false, depthWrite: false });
  outScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), outMat));
  const readBg = () => {
    const css = getComputedStyle(opts.card ? sec.closest(".card-art") || stage : document.body).backgroundColor, m = css.match(/[\d.]+/g);
    if (m && m.length >= 3) outMat.uniforms.uBg.value.set(m[0] / 255, m[1] / 255, m[2] / 255); else outMat.uniforms.uBg.value.set(0.063, 0.086, 0.078);
    if (opts.card) outMat.uniforms.uBg.value.set(0.078, 0.106, 0.094); // the card's artwork panel is a soft gradient around this colour
  };
  readBg();

  // ---- name tags: plain HTML over the canvas, moved to where their point lands each frame
  const tag = (html, cls = "") => { const e = document.createElement("span"); e.className = "o3-tag hb-tag " + cls; e.innerHTML = html; e.style.opacity = 0; tagsEl.append(e); return { e, o: -1, x: 0, y: 0, left: false }; };
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const dot = (c) => `<i style="background:${c}"></i>`;
  const tags = opts.card ? null : {
    core: tag(`${dot("#ffd49a")}The hippocampus`),
    lobes: SECTIONS.map((sn, i) => tag(`${dot(COLORS[i])}${esc(sn)} <small>${REGION_NAME[REGIONS[i]]}</small>`)),
    nodes: new Map(nodes.map((n) => [n, tag(`${dot(n.color)}${esc(n.title)}${STALE.includes(n.name) ? " <small class=\"old\">may be out of date</small>" : ""}`)])),
  };
  const put = (t, x, y, o, left = false) => {
    o = Math.round(clamp(o) * 20) / 20;
    if (o !== t.o) { t.o = o; t.e.style.opacity = o; }
    if (!o) return;
    if (!left && x + 16 + (t.w ||= t.e.offsetWidth) > W - 12) left = true;          // would run off the right edge
    if (left !== t.left) { t.left = left; t.e.classList.toggle("l", left); }
    t.e.style.transform = `translate(${(x + (left ? -12 : 12)).toFixed(1)}px, ${(y - 11).toFixed(1)}px)`;
  };

  // ---- camera: the app's own projection (turn about the vertical axis, tilt, then a simple perspective)
  const FOCAL = 3.4, cam = { rotY: Math.PI, rotX: 0.1, unit: 300, zoom: 1, cx: 0, cy: 0 };
  const project = (p) => {
    const cy = Math.cos(cam.rotY), sy = Math.sin(cam.rotY), cx = Math.cos(cam.rotX), sx = Math.sin(cam.rotX);
    const x1 = p.x * cy + p.z * sy, z1 = -p.x * sy + p.z * cy, y1 = p.y * cx - z1 * sx, z2 = p.y * sx + z1 * cx;
    const s = FOCAL / (FOCAL + z2), k = s * cam.unit * cam.zoom;
    return [cam.cx + x1 * k, cam.cy - y1 * k, z2];
  };
  const facing = (p) => Math.atan2(p.x, -p.z);               // the turn that brings a point straight toward you
  const core0 = CORE_AT[0], coreMid = coreAt(0.12, 0);
  const hubTurn = Math.PI + 0.55 * angDiff(Math.PI, facing(hub.pos)), foundTurn = Math.PI + 0.5 * angDiff(Math.PI, facing(found[0].pos));
  //             Hippocampus      Surface          Lobes                         Memories                     Links          Recall           Review
  const turnAt = track([[0, Math.PI - 0.38], [1, Math.PI - 0.3], [2, Math.PI - 0.12], [3, Math.PI + 0.3], [4, Math.PI + 0.95], [4.6, hubTurn], [5.5, foundTurn], [6.2, Math.PI + 0.25], [7, Math.PI + 0.7]]);
  const zoomAt = track([[0, 2.2], [0.7, 2.2], [1.7, 1], [4, 1], [4.6, 1.16], [5.9, 1.16], [6.4, 1], [7, 1]]);
  const N = 7;
  let W = 0, H = 0, dpr = 1, lastT = 0, cur = -1, p = 0, started = false;
  let userRot = 0, userVel = 0, dragging = null, lastTouch = -1e9, askOn = null, hintOn = null;
  const lit = [0, 0, 0, 0, 0, 0], dim = [1, 1, 1, 1, 1, 1];
  const swirl = { x: 0, y: 0, z: 0, on: 0 };
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(devicePixelRatio || 1, opts.card ? 1.25 : small ? 1.75 : 2);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    target.setSize(Math.max(1, Math.round(W * dpr)), Math.max(1, Math.round(H * dpr)));
  };
  new ResizeObserver(resize).observe(stage);

  // drag sideways to turn the brain yourself; up and down still scrolls the page
  if (!opts.card) {
    canvas.style.touchAction = "pan-y"; canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", (e) => { if (e.button) return; dragging = { x: e.clientX, id: e.pointerId }; userVel = 0; canvas.style.cursor = "grabbing"; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } });
    canvas.addEventListener("pointermove", (e) => { if (!dragging || e.pointerId !== dragging.id) return; const dx = e.clientX - dragging.x; dragging.x = e.clientX; userRot -= dx * 0.0062; userVel = -dx * 0.0062; lastTouch = performance.now(); });
    const up = (e) => { if (dragging && e.pointerId === dragging.id) { dragging = null; canvas.style.cursor = "grab"; } };
    canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  }

  const frame = (time) => {
    if (!W) return;
    const dt = lastT ? Math.min(0.1, (time - lastT) / 1000) : 0; lastT = time;
    const k = (tau) => (dt ? 1 - Math.exp(-dt / tau) : 1);
    let want;
    if (opts.clock) want = opts.clock(time);
    else { const r_ = sec.getBoundingClientRect(), travel = sec.offsetHeight - stage.offsetHeight; want = travel > 0 ? clamp(-r_.top / travel) : 0; }
    p += (want - p) * (started ? k(0.18) : 1); started = true;
    const s = p * (N - 0.001), ch = Math.floor(s);

    // -- what each stop shows
    const grow = 0.3 + 2.3 * ease(clamp((s - 0.72) / 1.2));                   // the brain streams out of the hippocampus
    const lobeOn = s > 2.06 && s < 2.96 ? Math.min(5, Math.floor((s - 2.06) / 0.15)) : -1;
    const linksIn = sm(4.02, 4.5, s), hubOn = sm(4.45, 4.7, s) * (1 - sm(5.0, 5.2, s));
    const askW = sm(5.12, 5.3, s) * (1 - sm(5.95, 6.1, s)), oldW = sm(6.15, 6.45, s);
    const wave = (time / 1000) % 3.2;                                           // the search stop repeats: found, signal, flare
    for (let i = 0; i < 6; i++) { lit[i] += ((i === lobeOn ? 1 : 0) - lit[i]) * k(0.16); dim[i] += ((lobeOn >= 0 && i !== lobeOn ? 0.32 : 1) - dim[i]) * k(0.16); }
    nodes.forEach((n, i) => {
      const order = n.si * 0.07 + (i % 7) * 0.012;
      n.show = opts.card ? sm(3.0, 3.5, s - order * 0.6) : sm(3.04 + order, 3.18 + order, s);
      const isFound = found.includes(n), isHub = n === hub, near = hubNear.has(n);
      n.hot += (Math.max(hubOn * (isHub ? 1 : near ? 0.45 : 0), askW * (isFound ? 1 : 0)) - n.hot) * k(0.14);
      n.ring += ((stale.includes(n) ? oldW : 0) - n.ring) * k(0.14);
      const hush = 1 - 0.72 * Math.max(hubOn * (isHub || near ? 0 : 1), askW * (isFound ? 0 : 1), oldW * (stale.includes(n) ? 0 : 0.6));
      mShow[i] = n.show * hush; mHot[i] = n.hot; mRing[i] = n.ring;
    });
    mShowAttr.needsUpdate = mHotAttr.needsUpdate = mRingAttr.needsUpdate = true;
    {
      let v = 0;
      for (const L of lines) {
        let a, hot = 0;
        if (L.thread) { hot = askW * (found.includes(L.a) ? 1 : 0); a = L.a.show * (0.035 + 0.8 * hot); }
        else {
          hot = Math.max(hubOn * (L.a === hub || L.b === hub ? 1 : 0), askW * (found.includes(L.a) && found.includes(L.b) ? 1 : 0));
          a = linksIn * (0.34 * (1 - 0.8 * Math.max(hubOn, askW, oldW * 0.5)) + 0.6 * hot);
        }
        const c0 = hot > 0.02 || L.thread ? L.ca : PALE, c1 = hot > 0.02 || L.thread ? L.cb : PALE;
        for (let q = 0; q < SEGMENTS * 2; q++, v++) {
          const t = lAlong[v];
          lAlpha[v] = a; lCol[v * 3] = c0.r + (c1.r - c0.r) * t; lCol[v * 3 + 1] = c0.g + (c1.g - c0.g) * t; lCol[v * 3 + 2] = c0.b + (c1.b - c0.b) * t;
        }
      }
      lAlphaAttr.needsUpdate = lColAttr.needsUpdate = true;
    }
    linkU.uReveal.value = Math.max(linksIn, sm(3.0, 3.6, s));

    // -- camera
    const wide = W >= 760 && !opts.card;
    cam.unit = opts.card ? Math.min(W * 0.34, H * 0.5) : wide ? Math.min(W * 0.27, H * 0.37) : Math.min(W * 0.46, H * 0.3);
    if (!dragging) { userRot += userVel * Math.min(1, dt * 60); userVel *= Math.exp(-dt / 0.4); if (time - lastTouch > 3500) userRot += -userRot * k(1.6); }
    const sway = (REDUCED ? 0 : 0.07 * Math.sin(time / 4300)) + (opts.card ? 0.3 * Math.sin(time / 6000) : 0);
    cam.rotY = turnAt(s) + sway + userRot; cam.rotX = 0.1 + 0.05 * sm(4.4, 4.8, s) * (1 - sm(6, 6.4, s));
    cam.zoom = zoomAt(s) * (opts.zoom || 1) * (opts.card && s < 1.7 ? 0.8 : 1);
    cam.cx = W * (wide ? 0.61 : 0.5); cam.cy = H * (opts.card ? 0.53 : wide ? 0.5 : 0.37);
    // keep the thing each stop is about near the middle: the hippocampus first, then the linked memory, then what the search found
    const aim = (pt, w) => { if (w < 0.002) return; const [x, y] = project(pt); cam.cx += (cam.cx - x) * w; cam.cy += (cam.cy - y) * w; };
    aim(coreMid, (1 - sm(0.75, 1.7, s)) * 0.95); aim(hub.pos, 0.55 * sm(4.45, 4.8, s) * (1 - sm(5.0, 5.3, s))); aim(found[0].pos, 0.5 * sm(5.1, 5.4, s) * (1 - sm(5.9, 6.3, s)));

    // -- hand it all to the shaders
    shared.uRot.value.set(Math.cos(cam.rotY), Math.sin(cam.rotY), Math.cos(cam.rotX), Math.sin(cam.rotX));
    shared.uUnit.value = cam.unit; shared.uZoom.value = cam.zoom; shared.uDpr.value = dpr;
    shared.uCenter.value.set(cam.cx, cam.cy); shared.uView.value.set(W, H);
    shared.uTime.value = time / 1000; shared.uMotion.value = REDUCED ? 0 : 1;
    surfaceU.uGrow.value = coreU.uGrow.value = grow; surfaceU.uAlpha.value = 0.62;
    skin.visible = grow > 1.4; skinU.uAlpha.value = Math.min(1, (grow - 1.4) / 0.8);
    for (let i = 0; i < 6; i++) { surfaceU.uLit.value[i] = lit[i]; surfaceU.uDim.value[i] = dim[i]; }
    const spot = askW > 0.02 ? found[0].pos : hub.pos, spotOn = Math.max(hubOn, askW);
    swirl.x += (spot.x - swirl.x) * k(0.2); swirl.y += (spot.y - swirl.y) * k(0.2); swirl.z += (spot.z - swirl.z) * k(0.2); swirl.on += (spotOn - swirl.on) * k(0.25);
    surfaceU.uSwirl.value[0].set(swirl.x, swirl.y, swirl.z, swirl.on * 0.8);
    surfaceU.uFocusOn.value = askW > 0.02 ? 1 : 0; surfaceU.uFocus.value.set(found[0].pos.x, found[0].pos.y, found[0].pos.z); surfaceU.uFocusAge.value = wave;
    coreU.uBoost.value = 1 - sm(0.8, 1.8, s);
    coreU.uFlare.value = askW * Math.min(1, Math.max(0, (wave - 0.25) / 0.3)) * Math.exp(-Math.max(wave - 0.55, 0) * 1.5);

    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(outScene, camera);

    // -- name tags
    if (tags) {
      const [hx, hy] = project(core0);
      put(tags.core, hx, hy - 4, (1 - sm(0.9, 1.25, s)) * sm(-0.2, 0.05, s));
      const lobesW = sm(2.0, 2.1, s) * (1 - sm(2.96, 3.06, s));
      tags.lobes.forEach((t, i) => { const [x, y, z] = project(anchors[i]); put(t, x - 12, y, lobesW * (i === lobeOn ? 1 : lobeOn < 0 ? 0.8 : 0.62) * (z < 0.35 ? 1 : 0)); t.e.classList.toggle("on", i === lobeOn); });
      const [fx] = project(hub.pos), shown = [];
      for (const [n, t] of tags.nodes) {
        const isFound = found.includes(n), isOld = stale.includes(n);
        const w = Math.max(hubOn * (n === hub ? 1 : hubNear.has(n) ? 0.9 : 0), askW * (isFound ? 1 : 0), oldW * (isOld ? 1 : 0));
        const [x, y, z] = w < 0.03 ? [0, 0, 9] : project(n.pos);
        if (w < 0.03 || z >= 0.25) { put(t, 0, 0, 0); continue; }
        if (isOld && (oldW > 0.5) !== t.old) { t.old = oldW > 0.5; t.e.classList.toggle("old-on", t.old); t.w = 0; }
        const tw = (t.w ||= t.e.offsetWidth);
        let left = n !== hub && x < fx - 4 && hubOn > askW && hubOn > oldW;
        if (!left && x + 16 + tw > W - 12) left = true;
        if (left && x - 12 - tw < 8) left = x + 16 + tw > W - 12 && x > W / 2;       // no room on that side either: whichever side has more
        const px = left ? Math.max(x, tw + 20) : Math.min(x, W - tw - 20);          // and never off the edge of the stage
        shown.push({ t, x: px, y, w, left, x0: left ? px - 12 - tw : px + 12, x1: left ? px - 12 : px + 12 + tw });
      }
      // two names that would land on top of each other: the lower one steps down
      shown.sort((a, b) => a.y - b.y);
      shown.forEach((a, i) => {
        for (let j = 0; j < i; j++) { const b = shown[j]; if (a.x0 < b.x1 + 6 && b.x0 < a.x1 + 6 && Math.abs(a.y - b.y) < 24) a.y = b.y + 24; }
        put(a.t, a.x, a.y, a.w, a.left);
      });
    }
    if (ask && (askW > 0.5) !== askOn) { askOn = askW > 0.5; ask.classList.toggle("on", askOn); }
    if (hint) { const h = s > 6.35; if (h !== hintOn) { hintOn = h; hint.classList.toggle("on", h); } }
    if (ch !== cur) { cur = ch; steps.forEach((li, j) => li.classList.toggle("on", j === ch)); bar.forEach((b, j) => b.classList.toggle("on", j === ch)); }
  };

  resize();
  sec.classList.add("o3-ready");
  (opts.loop || loopWhileVisible)(sec, frame);
}

// Render only while a section is on screen; one frame straight away so the shaders compile ahead of time.
function loopWhileVisible(sec, frame) {
  try { frame(performance.now()); } catch (e) { console.warn("hippo3d", e); }
  let visible = false, raf = 0;
  const loop = (t) => { raf = visible ? requestAnimationFrame(loop) : 0; frame(t); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(loop); }).observe(sec);
}
// Built a screen and a half early, in an idle moment, so the work doesn't land mid-scroll.
function lazy(sec, start, fail, margin = "150% 0px") {
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 200));
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    idle(() => start().catch((err) => { console.warn("hippo3d", err); fail(); }));
  }, { rootMargin: margin });
  io.observe(sec);
}

// ---------------------------------------------------------------- the project page
const tourSec = WORKER ? null : document.getElementById("hippo-3d");
if (tourSec) {
  if (!GL || REDUCED) tourSec.classList.add("o3-off");
  else {
    tourSec.classList.add("o3-live");
    dispatchEvent(new Event("resize"));
    lazy(tourSec, () => brainScene(tourSec), () => { tourSec.classList.remove("o3-live"); tourSec.classList.add("o3-off"); dispatchEvent(new Event("resize")); });
  }
}

// ---------------------------------------------------------------- the home page card
// The same scene on a clock: the brain grows, the lobes light in turn, the memories and links arrive,
// a search runs, then it starts over. It keeps its own small WebGL context (the other cards share one
// for their lit models; this scene is all its own shaders).
const cardSec = WORKER ? null : document.querySelector('.card3d[data-scene="hippocampus"]');
if (cardSec && GL && !REDUCED) {
  const card = cardSec.closest(".card");
  const clock = (() => { // forward through the stops, hold on the whole brain, then start again
    const PLAY = 26, HOLD = 3, T = PLAY + HOLD + 0.5; let t0 = 0;
    return (now) => { const t = ((now - (t0 ||= now)) / 1000) % T; return t < PLAY ? 0.02 + 0.98 * (t / PLAY) : t < PLAY + HOLD ? 1 : 0.02; };
  })();
  lazy(cardSec, async () => {
    await brainScene(cardSec, { card: true, clock });
    card?.classList.add("card-3d-on");
  }, () => card?.classList.add("card-3d-off"), "60% 0px");
}
