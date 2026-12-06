// BrimCam electronics walkthrough (brimcam.html, #bc-elec): the cap's electronics drawn in three.js,
// laid out flat and wired as built. Scrolling moves the camera from part to part; the part in focus
// gets corner brackets and a callout, and pulses run along the wires that carry power or signal.
// There is no external antenna in the build, so the Wi-Fi rings come from the board itself.
// The XIAO's shield lifts for the chip, and the Sense board drops away to show the stack.
// Units are millimetres; parts are to scale, wire lengths are not. Without WebGL the steps stay a list.

const V = "./vendor/three-0.170.0/";
const sec = document.getElementById("bc-elec");
const stage = sec?.querySelector(".et-stage");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

function hasWebGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}
if (sec && hasWebGL()) {
  // Load three.js only when the section is getting close.
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    start().catch((err) => { console.error("[brimcam-elec]", err); sec.classList.remove("et-live"); });
  }, { rootMargin: "150% 0px" });
  sec.classList.add("et-live");
  sec.style.setProperty("--n", sec.querySelectorAll(".et-steps li").length);
  io.observe(sec);
}

async function start() {
  const steps = [...sec.querySelectorAll(".et-steps li")];
  const rail = [...sec.querySelectorAll(".et-rail button")];
  const N = steps.length;
  steps[0].classList.add("on");
  rail[0]?.classList.add("on");

  const [THREE, { RoomEnvironment }] = await Promise.all([import(V + "three.module.min.js"), import(V + "RoomEnvironment.js")]);

  // ---------- renderer, scene, camera ----------
  const canvas = stage.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a3530, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-30, 60, 40);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe8d6, 0.6);
  rim.position.set(40, 20, -50);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 1200);

  // ---------- materials and helpers ----------
  const M = {
    xiao: new THREE.MeshStandardMaterial({ color: 0x1a1d2b, roughness: 0.5, metalness: 0.05 }),
    sense: new THREE.MeshStandardMaterial({ color: 0x1a1d2b, roughness: 0.5, metalness: 0.05 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8aa52, roughness: 0.28, metalness: 1 }),
    tin: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.3, metalness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xcfd3d7, roughness: 0.34, metalness: 1, transparent: true }),
    black: new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.55, metalness: 0.05 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.7 }),
    capTan: new THREE.MeshStandardMaterial({ color: 0x9c8466, roughness: 0.5 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.5 }),
    pouch: new THREE.MeshStandardMaterial({ color: 0xbfc4c8, roughness: 0.38, metalness: 0.85 }),
    kapton: new THREE.MeshStandardMaterial({ color: 0xc7861e, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.9 }),
    fpc: new THREE.MeshStandardMaterial({ color: 0xc98a2a, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }),
    ttp: new THREE.MeshStandardMaterial({ color: 0xa3232b, roughness: 0.5 }),
    lens: new THREE.MeshStandardMaterial({ color: 0x1b2a4a, roughness: 0.05, metalness: 0.9 }),
  };
  const wireMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.05 });
  const W_RED = wireMat(0xc8322b), W_BLACK = wireMat(0x1c1d20), W_YEL = wireMat(0xe0b52a);

  function box(w, h, d, mat, x, yb, z, parent = scene) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, yb + h / 2, z);
    parent.add(m);
    return m;
  }
  function tex(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  function chip(w, h, d, lines, parent, x, yb, z, opts = {}) {
    const ppm = 80;
    const map = tex(Math.round(w * ppm), Math.round(d * ppm), (g, W, H) => {
      g.fillStyle = opts.bg || "#1b1c1f"; g.fillRect(0, 0, W, H);
      g.fillStyle = opts.ink || "#9da2a8"; g.textAlign = "center"; g.textBaseline = "middle";
      const fs = Math.min(H / (lines.length + 1.6), W / 6.2);
      g.font = `600 ${fs}px Barlow, system-ui, sans-serif`;
      lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
      if (!opts.nodot) { g.beginPath(); g.arc(fs * 0.7, fs * 0.7, fs * 0.22, 0, 7); g.fill(); }
    });
    const side = opts.side || M.black;
    const top = new THREE.MeshStandardMaterial({ map, roughness: opts.rough ?? 0.55, metalness: opts.metal || 0.05 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, side, side, side]);
    m.position.set(x, yb + h / 2, z);
    parent.add(m);
    return m;
  }
  // A flat label plane lying on a surface.
  function decal(w, d, x, y, z, draw, parent = scene, ppm = 50) {
    const map = tex(Math.round(w * ppm), Math.round(d * ppm), draw);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function wire(pts, mat, r = 0.5, parent = scene) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => v3(...p)), false, "centripetal");
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, r, 10, false), mat));
    for (const end of [pts[0], pts[pts.length - 1]]) { // tinned ends / solder blobs
      const b = new THREE.Mesh(new THREE.SphereGeometry(r * 1.25, 14, 10), M.tin);
      b.position.set(...end); parent.add(b);
    }
    return curve;
  }

  // ---------- XIAO ESP32S3 (21 x 17.5 mm), top face at y = 7 ----------
  const XT = 7, XB = 6;
  const xiao = new THREE.Group();
  scene.add(xiao);
  {
    const s = new THREE.Shape(), Wx = 10.5, Dz = 8.75, r = 1.2;
    s.moveTo(-Wx + r, -Dz); s.lineTo(Wx - r, -Dz); s.quadraticCurveTo(Wx, -Dz, Wx, -Dz + r);
    s.lineTo(Wx, Dz - r); s.quadraticCurveTo(Wx, Dz, Wx - r, Dz); s.lineTo(-Wx + r, Dz);
    s.quadraticCurveTo(-Wx, Dz, -Wx, Dz - r); s.lineTo(-Wx, -Dz + r); s.quadraticCurveTo(-Wx, -Dz, -Wx + r, -Dz);
    // castellated half-holes along both long edges
    for (let i = 0; i < 7; i++) for (const sz of [-1, 1]) {
      const h = new THREE.Path(); h.absarc(-7.62 + i * 2.54, sz * Dz, 0.5, 0, Math.PI * 2, true); s.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 });
    g.rotateX(Math.PI / 2); g.translate(0, XT, 0);
    xiao.add(new THREE.Mesh(g, M.xiao));
    // gold castellations: a pad on top and bottom plus the plated half-barrel
    const n = 14;
    const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.04, 1.5), M.gold, n);
    const o = new THREE.Object3D();
    let k = 0;
    for (let i = 0; i < 7; i++) for (const sz of [-1, 1]) {
      o.position.set(-7.62 + i * 2.54, XB + 0.5, sz * (8.75 - 0.55)); o.updateMatrix(); pads.setMatrixAt(k++, o.matrix);
    }
    xiao.add(pads);
    // silkscreen: pin names inboard of each pad, B and R by the buttons
    const dRow = ["D0", "D1", "D2", "D3", "D4", "D5", "D6"], pRow = ["5V", "GND", "3V3", "D10", "D9", "D8", "D7"];
    decal(21, 17.5, 0, XT + 0.004, 0, (g2, W, H) => {
      const X = (x) => (x + 10.5) * 50, Z = (z) => (z + 8.75) * 50;
      g2.fillStyle = "#eef1ec"; g2.textAlign = "center"; g2.textBaseline = "middle";
      g2.font = `600 ${0.78 * 50}px Barlow, system-ui, sans-serif`;
      for (let i = 0; i < 7; i++) { g2.fillText(dRow[i], X(-7.62 + i * 2.54), Z(-7.0)); g2.fillText(pRow[i], X(-7.62 + i * 2.54), Z(7.0)); }
      g2.font = `700 ${1.0 * 50}px Barlow, system-ui, sans-serif`;
      g2.fillText("B", X(-7.2), Z(-4.6)); g2.fillText("R", X(-7.2), Z(4.6));
    }, xiao);
  }
  // USB-C receptacle on the -x end, overhanging a little.
  const usb = new THREE.Group(); xiao.add(usb);
  {
    // stadium profile (8.9 x 3.2 mm) extruded along x
    const stadium = (w, h, depth) => {
      const r = h / 2, s2 = new THREE.Shape();
      s2.moveTo(-w / 2 + r, -r); s2.lineTo(w / 2 - r, -r); s2.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
      s2.lineTo(-w / 2 + r, r); s2.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      const g = new THREE.ExtrudeGeometry(s2, { depth, bevelEnabled: false, curveSegments: 16 });
      g.rotateY(Math.PI / 2); // shape x -> -z, extrusion -> +x
      return g;
    };
    const shell = new THREE.Mesh(stadium(8.9, 3.2, 7.3), M.tin);
    shell.position.set(-11.5, XT + 1.6, 0); usb.add(shell);
    const mouth = new THREE.Mesh(stadium(8.1, 2.4, 0.2), M.black);
    mouth.position.set(-11.6, XT + 1.6, 0); usb.add(mouth);
    box(0.3, 0.6, 5.4, M.black, -11.75, XT + 1.3, 0, usb);
  }
  // Buttons B (BOOT) and R (RESET) beside the port.
  const btn = {};
  for (const [name, z] of [["b", -6.3], ["r", 6.3]]) {
    const g = new THREE.Group(); g.position.set(-7.2, 0, z); xiao.add(g);
    box(3, 0.8, 2, M.tin, 0, XT, 0, g);
    const cap = box(1.4, 0.5, 1.0, M.black, 0, XT + 0.8, 0, g);
    btn[name] = cap;
  }
  // LEDs: orange user LED and red charge LED.
  const led = {};
  for (const [name, z, color] of [["user", 5.4, 0xff8a1e], ["chg", -5.4, 0xff2a20]]) {
    const g = new THREE.Group(); g.position.set(-3.4, 0, z); xiao.add(g);
    box(1.0, 0.2, 0.6, M.white, 0, XT, 0, g);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.3, transparent: true, opacity: 0.92 });
    box(0.8, 0.35, 0.6, mat, 0, XT + 0.2, 0, g);
    const light = new THREE.PointLight(color, 0, 9, 2); light.position.set(0, XT + 1.4, 0); g.add(light);
    led[name] = { mat, light };
  }
  // Under the can: ESP32-S3R8, flash, crystal, passives.
  const soc = chip(7, 0.9, 7, ["ESP32-S3R8", "8MB PSRAM"], xiao, 1.4, XT, 0.6);
  chip(3.4, 0.75, 4.4, ["8MB"], xiao, 6.6, XT, -3.5);
  chip(2.0, 0.6, 1.6, ["40M"], xiao, 6.6, XT, 3.6, { bg: "#c9cdd1", ink: "#5d6368", side: M.tin, metal: 0.9, nodot: true });
  for (const [x, z] of [[-1.4, -4.6], [0.4, -4.6], [2.2, -4.6], [5.2, 0.6], [5.2, 2.0], [-1.6, 5.4], [4.4, 5.4]]) box(1.0, 0.5, 0.5, M.capTan, x, XT, z, xiao);
  // Charger IC and passives outside the can.
  chip(2, 0.6, 2, ["CHG"], xiao, -4.2, XT, -2.0);
  for (const [x, z] of [[-4.2, 0.4], [-4.2, 2.0], [-3.0, -7.4], [9.4, 4.0], [9.4, 2.4]]) box(1.0, 0.5, 0.5, M.capTan, x, XT, z, xiao);
  // U.FL antenna connector.
  const ufl = new THREE.Group(); ufl.position.set(9.4, 0, -6.9); xiao.add(ufl);
  {
    box(2.6, 0.3, 2.6, M.plastic, 0, XT, 0, ufl);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.95, 24, 1, true), M.gold);
    c.position.y = XT + 0.78; ufl.add(c);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.8, 10), M.gold);
    pin.position.y = XT + 0.6; ufl.add(pin);
  }
  // Shield can over the chip and memory.
  const shield = new THREE.Group(); xiao.add(shield);
  const SH = { x0: -2.4, x1: 8.6, z: 6.4, h: 1.7, t: 0.12 };
  {
    const w = SH.x1 - SH.x0, cx = (SH.x0 + SH.x1) / 2;
    const map = tex(Math.round(w * 60), Math.round(SH.z * 2 * 60), (g, W, H) => {
      const grd = g.createLinearGradient(0, 0, W, H);
      grd.addColorStop(0, "#dfe2e5"); grd.addColorStop(0.5, "#c5c9cd"); grd.addColorStop(1, "#d9dce0");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.06; g.fillStyle = "#000";
      for (let i = 0; i < 500; i++) g.fillRect(Math.random() * W, Math.random() * H, Math.random() * 40, 1);
      g.globalAlpha = 1; g.fillStyle = "#6f757b"; g.textAlign = "center"; g.textBaseline = "middle";
      g.save(); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2);
      g.font = `700 ${W * 0.13}px "Barlow Condensed", sans-serif`; g.fillText("XIAO", 0, -W * 0.1);
      g.font = `600 ${W * 0.1}px "Barlow Condensed", sans-serif`; g.fillText("ESP32S3", 0, W * 0.07);
      g.restore();
    });
    const topMat = new THREE.MeshStandardMaterial({ map, roughness: 0.3, metalness: 0.95, transparent: true });
    const S = M.steel;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w, SH.t, SH.z * 2), [S, S, topMat, S, S, S]);
    lid.position.set(cx, SH.h - SH.t / 2, 0); shield.add(lid);
    box(w, SH.h - SH.t, SH.t, S, cx, 0, -SH.z + SH.t / 2, shield);
    box(w, SH.h - SH.t, SH.t, S, cx, 0, SH.z - SH.t / 2, shield);
    box(SH.t, SH.h - SH.t, SH.z * 2, S, SH.x0 + SH.t / 2, 0, 0, shield);
    box(SH.t, SH.h - SH.t, SH.z * 2, S, SH.x1 - SH.t / 2, 0, 0, shield);
    shield.userData.mats = [S, topMat];
  }
  shield.position.y = XT;
  // Board-to-board plug on the underside.
  box(6, 1.2, 2.2, M.plastic, 1, XB - 1.2, 0, xiao);

  // ---------- Sense expansion board, under the XIAO ----------
  const ST = 3; // its top face
  const sense = new THREE.Group(); scene.add(sense);
  {
    const s = new THREE.Shape(), Wx = 10.5, Dz = 8.75, r = 1.2;
    s.moveTo(-Wx + r, -Dz); s.lineTo(Wx - r, -Dz); s.quadraticCurveTo(Wx, -Dz, Wx, -Dz + r);
    s.lineTo(Wx, Dz - r); s.quadraticCurveTo(Wx, Dz, Wx - r, Dz); s.lineTo(-Wx + r, Dz);
    s.quadraticCurveTo(-Wx, Dz, -Wx, Dz - r); s.lineTo(-Wx, -Dz + r); s.quadraticCurveTo(-Wx, -Dz, -Wx + r, -Dz);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 });
    g.rotateX(Math.PI / 2); g.translate(0, ST, 0);
    sense.add(new THREE.Mesh(g, M.sense));
    box(6.4, 1.6, 2.6, M.plastic, 1, ST, 0, sense); // B2B receptacle
    box(12, 1.6, 11, M.tin, -2.5, ST - 1 - 1.6, 0.5, sense); // microSD slot, underneath
    box(3.5, 1.0, 2.7, M.tin, 6.8, ST - 1 - 1.0, -5.6, sense); // PDM mic, underneath
    box(1.8, 1.0, 7.2, M.plastic, 8.8, ST, 0, sense); // camera FPC connector
    box(1.9, 0.3, 7.0, M.tin, 8.8, ST + 1.0, 0, sense);
    for (const [x, z] of [[-6, 5], [-6, -5], [-3, 5.6], [4.4, -5.6], [4.4, 5.6]]) box(1.0, 0.5, 0.5, M.capTan, x, ST, z, sense);
    decal(8, 3, -3.5, ST + 0.004, -5.4, (g2, W, H) => {
      g2.fillStyle = "#eef1ec"; g2.textAlign = "center"; g2.textBaseline = "middle";
      g2.font = `700 ${H * 0.62}px "Barlow Condensed", sans-serif`; g2.fillText("SENSE", W / 2, H / 2);
    }, sense);
  }
  // Flat camera flex, from the Sense connector out to the camera.
  const fpcCurve = new THREE.CatmullRomCurve3([v3(9.6, ST + 0.75, 0), v3(12.5, ST + 1.3, 0), v3(15.5, ST + 2.6, 0), v3(18.0, ST + 2.2, 0)]);
  {
    const n = 40, w = 5.6;
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = fpcCurve.getPoint(i / n);
      pos.push(p.x, p.y, -w / 2, p.x, p.y, w / 2);
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    sense.add(new THREE.Mesh(g, M.fpc));
  }
  // OV3660 camera module, aimed down 25 degrees like it is in the cap.
  const cam = new THREE.Group(); cam.position.set(18.6, ST + 2.2, 0); cam.rotation.z = -25 * Math.PI / 180; sense.add(cam);
  {
    box(0.8, 8.5, 8.5, M.xiao, 0, -4.25, 0, cam);
    box(3.4, 6.4, 6.4, M.plastic, 2.1, -3.2, 0, cam);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 2.4, 32), M.plastic);
    barrel.rotation.z = -Math.PI / 2; barrel.position.set(5.0, 0, 0); cam.add(barrel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.18, 10, 40), M.tin);
    ring.rotation.y = Math.PI / 2; ring.position.set(6.22, 0, 0); cam.add(ring);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1.7, 32, 16, 0, Math.PI * 2, 0, 0.7), M.lens);
    glass.rotation.z = -Math.PI / 2; glass.position.set(5.6, 0, 0); cam.add(glass);
  }
  // Field of view, shown for the camera step and the shot.
  const fov = new THREE.Mesh(new THREE.ConeGeometry(16, 44, 4, 1, true), new THREE.MeshBasicMaterial({ color: 0xe0965a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  fov.geometry.translate(0, -22, 0); fov.geometry.rotateZ(Math.PI / 2); fov.geometry.rotateX(Math.PI / 4);
  fov.position.set(6.3, 0, 0); fov.visible = false; cam.add(fov);

  // ---------- battery, switch, touch pad, antenna ----------
  // 500 mAh LiPo (403048: 4 x 30 x 48 mm) with its protection board under amber tape at the +x end.
  const bat = new THREE.Group(); bat.position.set(-55, 0, 0); scene.add(bat);
  {
    const sh2 = new THREE.Shape(), bw = 23.5, bd = 14.5, br = 2;
    sh2.moveTo(-bw + br, -bd); sh2.lineTo(bw - br, -bd); sh2.quadraticCurveTo(bw, -bd, bw, -bd + br);
    sh2.lineTo(bw, bd - br); sh2.quadraticCurveTo(bw, bd, bw - br, bd); sh2.lineTo(-bw + br, bd);
    sh2.quadraticCurveTo(-bw, bd, -bw, bd - br); sh2.lineTo(-bw, -bd + br); sh2.quadraticCurveTo(-bw, -bd, -bw + br, -bd);
    const bg = new THREE.ExtrudeGeometry(sh2, { depth: 3, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 4, curveSegments: 8 });
    bg.rotateX(Math.PI / 2); bg.translate(0, 3.5, 0); // 4 mm thick, y from 0 to 4
    bat.add(new THREE.Mesh(bg, M.pouch));
    box(4.5, 4.4, 26, M.kapton, 22.6, -0.2, 0, bat);
    decal(30, 18, -3, 4.02, 0, (g, W, H) => {
      g.fillStyle = "#1f3f73"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#e9edf2"; g.textAlign = "left"; g.textBaseline = "middle";
      g.font = `700 ${H * 0.2}px "Barlow Condensed", sans-serif`; g.fillText("LiPo 3.7 V", W * 0.08, H * 0.3);
      g.font = `600 ${H * 0.16}px Barlow, sans-serif`; g.fillText("500 mAh  1.85 Wh", W * 0.08, H * 0.56);
      g.font = `500 ${H * 0.11}px Barlow, sans-serif`; g.fillStyle = "#b7c3d6"; g.fillText("403048  protected", W * 0.08, H * 0.78);
    }, bat, 30);
  }
  // Mini SPDT slide switch.
  const sw = new THREE.Group(); sw.position.set(-20, 0, 16); scene.add(sw);
  let slider;
  {
    box(8.6, 3.6, 4, M.tin, 0, 0.6, 0, sw);
    box(4.4, 0.2, 2, M.black, 0, 4.2, 0, sw);
    slider = box(2, 1.6, 1.6, M.black, -1.2, 4.2, 0, sw);
    for (const x of [-2.5, 0, 2.5]) box(0.6, 1.2, 0.5, M.tin, x, -0.6, 0, sw);
  }
  // TTP223 touch module.
  const ttp = new THREE.Group(); ttp.position.set(27, 0, 22); scene.add(ttp);
  let ttpLed;
  {
    box(15, 1, 11, M.ttp, 0, 0, 0, ttp);
    chip(2.9, 1.1, 1.6, ["223"], ttp, 1.5, 1, -2.2);
    for (const [x, z] of [[4.4, -2.2], [1.5, 1.4], [4.4, 1.4]]) box(1.0, 0.5, 0.5, M.capTan, x, 1, z, ttp);
    ttpLed = new THREE.MeshStandardMaterial({ color: 0xff3a2a, emissive: 0xff3a2a, emissiveIntensity: 0, roughness: 0.3 });
    box(1.0, 0.4, 0.6, ttpLed, 4.4, 1, 3.6, ttp);
    for (const z of [-2.54, 0, 2.54]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.95, 20), M.gold);
      ring.rotation.x = -Math.PI / 2; ring.position.set(-6, 1.01, z); ttp.add(ring);
    }
    decal(15, 11, 0, 1.004, 0, (g, W, H) => {
      const X = (x) => (x + 7.5) * 50, Z = (z) => (z + 5.5) * 50;
      g.fillStyle = "#f1e9e6"; g.strokeStyle = "#f1e9e6"; g.textAlign = "left"; g.textBaseline = "middle";
      g.font = `600 ${0.85 * 50}px Barlow, sans-serif`;
      g.fillText("GND", X(-4.6), Z(-2.54)); g.fillText("I/O", X(-4.6), Z(0)); g.fillText("VCC", X(-4.6), Z(2.54));
      g.lineWidth = 6; g.beginPath(); g.arc(X(2.6), Z(0), 4.4 * 50, 0, 7); g.globalAlpha = 0.35; g.stroke();
    }, ttp);
  }
  // ---------- wires (30 AWG, drawn thicker so they read) ----------
  const D_PAD = (i) => [-7.62 + i * 2.54, XT + 0.3, -8.6];
  const P_PAD = (i) => [-7.62 + i * 2.54, XT + 0.3, 8.6];
  const C = {
    batSw: wire([[-31.5, 2.6, 3], [-27, 2.4, 8], [-22, 1.5, 15.4], [-20, -0.8, 16]], W_RED),
    swX: wire([[-17.5, -0.8, 16], [-14, 2.2, 13.5], [-9.5, 5.2, 4.5], [-6.5, XB - 0.3, 3]], W_RED),
    gnd: wire([[-31.5, 2.6, -3], [-24, 2.4, -7], [-12, 4.2, -5], [-6.5, XB - 0.3, -3]], W_BLACK),
    tVcc: wire([[21, 1.3, 24.54], [10, 6, 20], [0, 9, 13], [P_PAD(2)[0], XT + 0.3, 8.6]], W_RED, 0.42),
    tGnd: wire([[21, 1.3, 19.46], [10, 5.5, 16], [-3, 8.5, 11.5], [P_PAD(1)[0], XT + 0.3, 8.6]], W_BLACK, 0.42),
    tOut: wire([[21, 1.3, 22], [17, 4, 13], [13.5, 9.5, 2], [10, 9.5, -10.8], [2, 8.6, -11.2], [-5.08, 7.6, -9.6], [D_PAD(1)[0], XT + 0.3, -8.6]], W_YEL, 0.42),
  };

  // Soft contact shadow.
  {
    const map = tex(256, 256, (g, W, H) => {
      const r = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
      r.addColorStop(0, "rgba(0,0,0,0.5)"); r.addColorStop(0.6, "rgba(0,0,0,0.16)"); r.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = r; g.fillRect(0, 0, W, H);
    });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(190, 110), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.5 }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(-12, -4, 2); scene.add(sh);
  }

  // ---------- focus effects ----------
  const COPPER = 0xe0965a;
  function brackets(cx, cz, w, d, y, parent = scene) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: COPPER, transparent: true, opacity: 0, depthWrite: false });
    const L = Math.min(w, d) * 0.28, t = Math.max(0.16, Math.min(w, d) * 0.02);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, t), mat);
      a.position.set(sx * (w / 2 - L / 2), 0, sz * d / 2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(t, 0.05, L), mat);
      b.position.set(sx * w / 2, 0, sz * (d / 2 - L / 2));
      g.add(a, b);
    }
    g.position.set(cx, y, cz); g.visible = false;
    parent.add(g);
    return { g, mat };
  }
  // Per step: callout title/subtitle, anchor (in `in`'s space), bracket [cx, cz, w, d, y].
  const PARTS = [
    null,
    { t: "500 mAh LiPo", s: "3.7 V, protected", at: [-40, 4.2, -14], r: [-55, 0, 54, 35, 4.25] },
    { t: "Slide switch", s: "inline on battery +", at: [-20, 5.8, 16], r: [-20, 16, 12, 8, 0.65] },
    { t: "XIAO ESP32S3", s: "21 × 17.5 mm", at: [6, XT + 0.2, 8.75], r: [0, 0, 25, 21, XT + 0.05], in: xiao },
    { t: "ESP32-S3R8", s: "2 cores, 8 MB PSRAM", at: [1.4, XT + 0.9, 0.6], r: [3.1, 0, 12.6, 14, XT + 0.05], in: xiao },
    { t: "USB-C", s: "program + charge", at: [-11.4, XT + 3.2, 0], r: [-8.6, 0, 9.4, 10.6, XT + 0.05], in: xiao },
    { t: "B, R and LEDs", s: "boot, reset, status", at: [-7.2, XT + 1.3, 6.3], r: [-5.6, 0, 7.4, 16.4, XT + 0.05], in: xiao },
    { t: "Sense board", s: "camera, microSD, mic (off)", at: [-6, ST, 8.75], r: [0, 0, 25, 21, ST + 0.05], in: sense },
    { t: "OV3660 camera", s: "3 MP, aimed 25° down", at: [6.2, 2.6, 0], in: cam },
    { t: "U.FL connector", s: "left empty", at: [9.4, XT + 1.3, -6.9], r: [9.4, -6.9, 4.4, 4.4, XT + 0.05], in: xiao },
    { t: "TTP223 touch", s: "OUT to D1", at: [2.6, 1.1, 0], r: [0, 0, 18, 14, 1.06], in: ttp },
    null,
  ];
  PARTS.forEach((p) => { if (p && p.r) Object.assign(p, brackets(...p.r, p.in || scene)); });

  // Pulses along a curve.
  const glow = tex(64, 64, (g, W) => {
    const r = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    r.addColorStop(0, "rgba(255,240,215,1)"); r.addColorStop(0.25, "rgba(255,170,95,0.95)"); r.addColorStop(1, "rgba(224,150,90,0)");
    g.fillStyle = r; g.fillRect(0, 0, W, W);
  });
  function flow(curve, count, speed, { size = 2.2, reverse = false, parent = scene, lift = 0 } = {}) {
    const len = curve.getLength();
    const pos = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: glow, size, transparent: true, depthWrite: false, opacity: 0, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 2;
    parent.add(pts);
    const v = new THREE.Vector3();
    return (t, w) => {
      pts.visible = w > 0.01;
      if (!pts.visible) return;
      mat.opacity = w;
      for (let k = 0; k < count; k++) {
        let u = ((t * speed) / len + k / count) % 1;
        if (reverse) u = 1 - u;
        curve.getPointAt(u, v);
        pos[k * 3] = v.x; pos[k * 3 + 1] = v.y + lift; pos[k * 3 + 2] = v.z;
      }
      geo.attributes.position.needsUpdate = true;
    };
  }
  const usbIn = new THREE.LineCurve3(v3(-24, XT + 1.6, 0), v3(-11.8, XT + 1.6, 0));
  const F = {
    batSw: flow(C.batSw, 4, 10),
    swX: flow(C.swX, 5, 10),
    chgA: flow(C.swX, 5, 7, { reverse: true }),
    chgB: flow(C.batSw, 4, 7, { reverse: true }),
    usbIn: flow(usbIn, 4, 9),
    cam: flow(fpcCurve, 5, 8, { reverse: true, parent: sense, lift: 0.4, size: 1.8 }),
    touch: flow(C.tOut, 6, 14),
  };

  // Wi-Fi rings from the antenna, and a touch ripple on the pad.
  const ringGeo = new THREE.RingGeometry(0.985, 1, 180);
  const ringMat = () => new THREE.MeshBasicMaterial({ color: COPPER, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const waves = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(ringGeo, ringMat()); m.rotation.x = -Math.PI / 2; m.position.set(9.4, XT + 0.4, -6.9); m.visible = false;
    scene.add(m); waves.push(m);
  }
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), ringMat());
  ripple.rotation.x = -Math.PI / 2; ripple.position.set(2.6, 1.1, 0); ripple.visible = false; ttp.add(ripple);

  // ---------- camera stops: [look x, y, z, azimuth deg (0 = from +z), elevation deg, distance] ----------
  const CAM = [
    [-12, 3, 2, -24, 38, 200],
    [-52, 2, 0, -28, 42, 98],
    [-20, 1.5, 15, -22, 40, 44],
    [0, 7, 0, -28, 44, 66],
    [2.4, 8, 0, 14, 62, 54],
    [-8.5, 8, 0, -72, 24, 40],
    [-5.5, 7.5, 0.5, -42, 55, 40],
    [2, -1, 0, 30, 12, 82],
    [18, 2, 0, 72, 12, 46],
    [6, 7, -4, 20, 46, 70],
    [20, 2, 17, 6, 52, 72],
    [-8, 3, 0, -20, 34, 240],
  ];
  const D2R = Math.PI / 180;
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  const cur = { lx: CAM[0][0], ly: CAM[0][1], lz: CAM[0][2], az: CAM[0][3], el: CAM[0][4], d: CAM[0][5] };
  const tgt = { ...cur };
  const look = new THREE.Vector3(), anchor = new THREE.Vector3();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  let W = 1, H = 1;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    if (W > 760) camera.setViewOffset(W * 1.22, H, 0, 0, W, H);
    else camera.setViewOffset(W, H * 1.4, 0, H * 0.4, W, H);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  function progress() {
    const r = sec.getBoundingClientRect();
    const total = sec.offsetHeight - innerHeight;
    return total > 0 ? clamp01(-r.top / total) * (N - 1) : 0;
  }
  rail.forEach((b, k) => b.addEventListener("click", () => {
    const total = sec.offsetHeight - innerHeight;
    const top = sec.getBoundingClientRect().top + scrollY + (k / (N - 1)) * total + 2;
    scrollTo({ top, behavior: REDUCED ? "auto" : "smooth" });
  }));

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "200px" }).observe(sec);

  const labelEl = sec.querySelector(".et-label");
  const labelText = labelEl.querySelector("span");
  const hint = sec.querySelector(".et-hint");
  const prog = sec.querySelector(".et-prog b");
  let shown = 0, labelFor = -1;

  const clock = new THREE.Clock();
  let t = 0;
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;

    // Scroll -> eased step value: rest at each stop, glide between.
    const s = progress();
    const i = Math.min(Math.floor(s), N - 2), f = s - i;
    const g = ease(clamp01((f - 0.28) / 0.44));
    const se = i + g;

    const A = CAM[i], B = CAM[i + 1];
    tgt.lx = lerp(A[0], B[0], g); tgt.ly = lerp(A[1], B[1], g); tgt.lz = lerp(A[2], B[2], g);
    tgt.az = lerp(A[3], B[3], g); tgt.el = lerp(A[4], B[4], g); tgt.d = lerp(A[5], B[5], g);
    const k = REDUCED ? 1 : 1 - Math.exp(-dt * 5);
    for (const key in cur) cur[key] += (tgt[key] - cur[key]) * k;

    const aspectFit = camera.aspect < 1 ? lerp(1.55, 1, clamp01((camera.aspect - 0.45) / 0.55)) : 1;
    pointer.sx += (pointer.x - pointer.sx) * (REDUCED ? 1 : 0.05);
    pointer.sy += (pointer.y - pointer.sy) * (REDUCED ? 1 : 0.05);
    const az = (cur.az + (REDUCED ? 0 : Math.sin(t * 0.25) * 1.5) + pointer.sx * 6) * D2R;
    const el = (cur.el - pointer.sy * 4) * D2R;
    const d = cur.d * aspectFit;
    look.set(cur.lx, cur.ly, cur.lz);
    camera.position.set(look.x + d * Math.cos(el) * Math.sin(az), look.y + d * Math.sin(el), look.z + d * Math.cos(el) * Math.cos(az));
    camera.lookAt(look);

    const active = Math.round(se);
    if (active !== shown) {
      steps[shown]?.classList.remove("on"); rail[shown]?.classList.remove("on");
      steps[active]?.classList.add("on"); rail[active]?.classList.add("on");
      shown = active;
    }
    hint?.classList.toggle("off", s > 0.15);
    if (prog) prog.style.transform = `scaleX(${s / (N - 1)})`;

    const w = (n) => ease(clamp01(1 - Math.abs(se - n) * 3));

    // Shield lifts for the chip; the Sense board drops away for its own step.
    const L = smooth(3.35, 4.0, se) * (1 - smooth(4.35, 5.0, se));
    shield.position.set(-1 * L, XT + 9 * L, -4 * L);
    shield.rotation.set(-0.4 * L, 0, 0.1 * L);
    for (const m of shield.userData.mats) { m.opacity = 1 - 0.72 * L; m.depthWrite = L < 0.05; }
    soc.position.y = XT + 0.45 + 0.6 * w(4);
    const E = smooth(6.3, 7.0, se) * (1 - smooth(7.3, 8.0, se));
    sense.position.y = -8 * E;

    PARTS.forEach((p, n) => {
      if (!p || !p.g) return;
      const wn = w(n);
      p.g.visible = wn > 0.01;
      if (p.g.visible) { p.mat.opacity = wn * 0.95; p.g.scale.setScalar(1 + (1 - wn) * 0.22); }
    });
    const P0 = PARTS[active];
    const wa = P0 ? w(active) : 0;
    if (P0 && labelFor !== active) { labelText.innerHTML = `${P0.t}<small>${P0.s}</small>`; labelFor = active; }
    if (P0 && wa > 0.01) {
      anchor.set(...P0.at);
      if (P0.in) { P0.in.updateWorldMatrix(true, false); P0.in.localToWorld(anchor); }
      anchor.project(camera);
      const x = (anchor.x * 0.5 + 0.5) * W, y = (-anchor.y * 0.5 + 0.5) * H;
      labelEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      labelEl.style.opacity = wa.toFixed(3);
    } else labelEl.style.opacity = "0";

    // Switch slides on as the walkthrough reaches it, and stays on.
    slider.position.x = lerp(-1.2, 1.2, smooth(1.6, 2.0, se));

    // Buttons: B then R, pressed in turn on their step.
    const wb = w(6), ph = (t * 0.7) % 2;
    const press = (a) => smooth(a, a + 0.12, ph) * (1 - smooth(a + 0.45, a + 0.6, ph));
    btn.b.position.y = XT + 0.8 + 0.25 - 0.3 * press(0.2) * wb;
    btn.r.position.y = XT + 0.8 + 0.25 - 0.3 * press(1.2) * wb;

    // LEDs: red flashes while charging; orange blinks for its step and for the session at the end.
    const chg = w(5) * (Math.sin(t * 4) > 0 ? 1 : 0.1);
    led.chg.mat.emissiveIntensity = 2.4 * chg; led.chg.light.intensity = 3 * chg;
    const usr = Math.max(w(6) * (Math.sin(t * 5) > 0 ? 1 : 0.1), w(11));
    led.user.mat.emissiveIntensity = 2.4 * usr; led.user.light.intensity = 3 * usr;

    // Touch: a ripple on the pad, then the module's LED and a pulse down the OUT wire.
    const wt = w(10), tp = REDUCED ? 0.5 : (t * 0.6) % 1;
    ripple.visible = wt > 0.01;
    if (ripple.visible) { const r = 1 + tp * 6; ripple.scale.set(r, r, 1); ripple.material.opacity = wt * (1 - tp); }
    ttpLed.emissiveIntensity = 2.2 * Math.max(wt * (tp < 0.6 ? 1 : 0.15), w(11));

    // FOV cone for the camera and the shot.
    const wf = Math.max(w(8), w(11));
    fov.visible = wf > 0.01; fov.material.opacity = 0.14 * wf;

    const wEnd = w(11), tt = REDUCED ? 0 : t;
    F.batSw(tt, Math.max(w(1), w(2), wEnd));
    F.swX(tt, Math.max(w(2), w(3) * 0.5, wEnd));
    F.chgA(tt, w(5)); F.chgB(tt, w(5)); F.usbIn(tt, w(5));
    F.cam(tt, Math.max(w(8), wEnd));
    F.touch(tt, Math.max(wt, wEnd));

    const ww = Math.max(w(9), wEnd);
    const reach = lerp(26, 95, wEnd / Math.max(ww, 1e-3));
    waves.forEach((m, n) => {
      const p = REDUCED ? n / waves.length : (t * 0.35 + n / waves.length) % 1;
      m.visible = ww > 0.01;
      if (!m.visible) return;
      const r = 3 + p * reach;
      m.scale.set(r, r, 1);
      m.material.opacity = ww * Math.pow(1 - p, 1.6) * 0.9;
    });

    renderer.render(scene, camera);
  }

  try { await document.fonts.ready; } catch (e) {}
  frame();
  sec.classList.add("et-ready");
}
