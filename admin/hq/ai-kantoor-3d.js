// Luma AI-kantoor in 3D: isometrisch kantoor in blokjesstijl (Three.js).
// Gebruikt de plattegrond en het team uit kantoor.js (globale `Kantoor`), en tekent daar een 3D-wereld van:
// witte vloeren, glazen wanden met een gekleurde rand per afdeling, ramen, bureaus met schermen en blokpoppetjes
// die lopen, typen, koffie halen, wachten bij Hendrik, ijsberen bij een fout en slapen op de bank.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const { bouwPlattegrond, route, AFD } = window.Kantoor;
const TZ = "Europe/Madrid";
const GANG = 3;

// Luma-huisstijl (zelfde tokens als de kassa en Mission Control)
const LUMA = { bos: "#394A32", bos2: "#4C6143", creme: "#F7F3E8", papel: "#FFFDF8", olijf: "#77815A", zacht: "#E7E9DA", terra: "#815437", beige: "#E4D3B9", groen: "#B9D59E", rand: "#C9CCB8" };
// accentkleur per kamer (rand op de wanden en shirts), allemaal uit het Luma-palet
const KLEUR = { directie: LUMA.bos, receptie: LUMA.terra, content: "#B0704A", admin: LUMA.olijf, fin: LUMA.bos2, inkoop: "#A08A5C", pers: "#8FA66E", tech: "#8a8d7d", keuken: "#C9A27A" };
const HUID = ["#f1c9a5", "#d9a37c", "#b8805c", "#8d5a3b", "#f3d2b8"];
const HAAR = ["#3b2a20", "#6b4a2b", "#c99a5b", "#1f1b18", "#8a3b22", "#d8d0c4"];
const BROEK = ["#2f3b45", "#394A32", "#3d3a4a", "#5b3f2b"];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const STATUS_KLEUR = { fout: "#d64545", wacht: "#c98a3a", werkt: "#6f9a55", rust: "#9aa39a", slaapt: "#b8bba8" };

// ---------- materialen en vormen (gedeeld, zodat het licht blijft) ----------
const matCache = new Map();
function mat(kleur, extra = {}) {
  const key = kleur + JSON.stringify(extra);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color: kleur, ...extra }));
  return matCache.get(key);
}
const boxCache = new Map();
function box(b, h, d) {
  const key = b + "," + h + "," + d;
  if (!boxCache.has(key)) boxCache.set(key, new THREE.BoxGeometry(b, h, d));
  return boxCache.get(key);
}
// blok met onderkant op y (handig voor meubels)
function blok(parent, b, h, d, kleur, x, y, z, { schaduw = true, extra } = {}) {
  const m = new THREE.Mesh(box(b, h, d), typeof kleur === "string" ? mat(kleur, extra) : kleur);
  m.position.set(x, y + h / 2, z);
  m.castShadow = schaduw; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------- poppetje ----------
function maakPoppetje(lid) {
  const h = hash(lid.id);
  const huid = HUID[h % HUID.length], haar = HAAR[(h >> 3) % HAAR.length], broek = BROEK[(h >> 5) % BROEK.length];
  const shirt = KLEUR[lid.afd] || "#6b7280";
  const root = new THREE.Group();
  const deel = (b, hh, d, kleur, x, y, z, ouder = root) => { const m = new THREE.Mesh(box(b, hh, d), mat(kleur)); m.position.set(x, y, z); m.castShadow = true; ouder.add(m); return m; };
  const scharnier = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); root.add(g); return g; };
  const beenL = scharnier(-0.085, 0.32, 0), beenR = scharnier(0.085, 0.32, 0);
  deel(0.13, 0.32, 0.15, broek, 0, -0.16, 0, beenL); deel(0.13, 0.32, 0.15, broek, 0, -0.16, 0, beenR);
  deel(0.14, 0.05, 0.19, "#2b2b2b", 0, -0.3, 0.02, beenL); deel(0.14, 0.05, 0.19, "#2b2b2b", 0, -0.3, 0.02, beenR);
  deel(0.36, 0.34, 0.22, shirt, 0, 0.49, 0);
  deel(0.12, 0.06, 0.02, "#FFFDF8", 0, 0.63, 0.115); // kraagje
  const armL = scharnier(-0.24, 0.64, 0), armR = scharnier(0.24, 0.64, 0);
  deel(0.11, 0.3, 0.13, shirt, 0, -0.15, 0, armL); deel(0.11, 0.3, 0.13, shirt, 0, -0.15, 0, armR);
  deel(0.1, 0.07, 0.11, huid, 0, -0.33, 0, armL); deel(0.1, 0.07, 0.11, huid, 0, -0.33, 0, armR);
  const kopje = deel(0.1, 0.12, 0.1, "#FFFDF8", 0, -0.4, 0.07, armR); kopje.visible = false;
  const hoofd = scharnier(0, 0.66, 0);
  deel(0.3, 0.3, 0.28, huid, 0, 0.15, 0, hoofd);
  deel(0.32, 0.09, 0.3, haar, 0, 0.32, -0.005, hoofd);
  deel(0.32, 0.22, 0.07, haar, 0, 0.2, -0.13, hoofd);
  deel(0.045, 0.05, 0.02, "#1f1b18", -0.07, 0.17, 0.142, hoofd); deel(0.045, 0.05, 0.02, "#1f1b18", 0.07, 0.17, 0.142, hoofd);
  root.traverse((o) => { o.userData.agentId = lid.id; });
  return { root, beenL, beenR, armL, armR, hoofd, kopje };
}

function poseer(p, a, t) {
  const { beenL, beenR, armL, armR, hoofd, kopje, root } = p;
  let y = 0;
  beenL.rotation.set(0, 0, 0); beenR.rotation.set(0, 0, 0); armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); hoofd.rotation.set(0, 0, 0);
  kopje.visible = false;
  if (a.loopt) {
    const f = a.afstand * 7.5;
    beenL.rotation.x = Math.sin(f) * 0.6; beenR.rotation.x = -Math.sin(f) * 0.6;
    armL.rotation.x = -Math.sin(f) * 0.5; armR.rotation.x = Math.sin(f) * 0.5;
    y = Math.abs(Math.sin(f)) * 0.03;
  } else if (a.zit) {
    beenL.rotation.x = beenR.rotation.x = -Math.PI / 2;
    y = 0.05; // op de zitting
    if (a.actie === "typen") {
      armL.rotation.x = -1.15 + Math.sin(t * 22) * 0.12; armR.rotation.x = -1.15 + Math.sin(t * 22 + 2) * 0.12;
      hoofd.rotation.x = 0.12;
    } else if (a.actie === "slaap") { hoofd.rotation.x = 0.55; armL.rotation.x = armR.rotation.x = -0.3; }
    else { armL.rotation.x = -0.5; armR.rotation.x = -0.5 + Math.sin(t * 1.3 + a.fase) * 0.15; hoofd.rotation.y = Math.sin(t * 0.7 + a.fase) * 0.3; }
  } else if (a.actie === "hand") {
    armR.rotation.x = Math.PI - 0.25; armR.rotation.z = Math.sin(t * 6) * 0.25;
  } else if (a.actie === "koffie") {
    armR.rotation.x = -1.3; kopje.visible = true; hoofd.rotation.y = Math.sin(t * 0.8 + a.fase) * 0.4;
  } else if (a.actie === "paniek") {
    armL.rotation.x = armR.rotation.x = Math.PI - 0.6; armL.rotation.z = -0.4; armR.rotation.z = 0.4; // handen naar het hoofd
  } else {
    hoofd.rotation.y = Math.sin(t * 0.9 + a.fase) * 0.35;
  }
  root.position.set(a.x, y, a.z);
  const doelRot = { down: 0, up: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 }[a.dir] ?? 0;
  let d = doelRot - root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
  root.rotation.y += d * Math.min(1, 0.25);
}

// =====================================================================
export function maakKantoor3D(houder, { onKies } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  houder.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block"; renderer.domElement.style.borderRadius = "14px";
  const labels = document.createElement("div"); labels.className = "k3-labels"; houder.appendChild(labels);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.45; controls.maxPolarAngle = 1.15; controls.minZoom = 0.7; controls.maxZoom = 4;
  controls.screenSpacePanning = true;

  const hemi = new THREE.HemisphereLight("#ffffff", "#d9cbb0", 1.15); scene.add(hemi);
  const zon = new THREE.DirectionalLight("#fff6e5", 1.6); zon.castShadow = true;
  zon.shadow.mapSize.set(2048, 2048); zon.shadow.bias = -0.0005; zon.shadow.normalBias = 0.02;
  scene.add(zon); scene.add(zon.target);

  let wereld = null, p = null, sleutel = "", agents = new Map(), bezet = new Map(), gekozen = null, hover = null;
  let schermen = new Map(), labelEls = new Map(), kamerLabels = [], holo = null, overlegLabel = null;
  const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- wereld opbouwen ----------
  function bouw(team) {
    if (wereld) { scene.remove(wereld); }
    wereld = new THREE.Group(); scene.add(wereld);
    labels.replaceChildren(); labelEls.clear(); kamerLabels = []; schermen.clear();
    p = bouwPlattegrond(team);
    const { W, H } = p;
    const uur = Number(new Date().toLocaleString("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }));
    const nacht = uur < 8 || uur >= 19;
    // binnen blijft het licht (lampen aan); 's avonds alleen warmer licht en donkere ramen
    hemi.intensity = nacht ? 2.3 : 2.6; zon.intensity = nacht ? 1.3 : 2.2; zon.color.set(nacht ? "#ffe2bd" : "#fff6e5");

    // sokkel en vloeren
    blok(wereld, W + 0.6, 0.35, H + 0.6, LUMA.beige, W / 2, -0.45, H / 2, { schaduw: false });
    const VLOER = { vloer: LUMA.papel, gang: LUMA.creme, keuken: LUMA.zacht, tapijt: "#dfe4cf", deur: LUMA.creme };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = p.tegel[y][x];
      if (t === "muur") continue;
      const kleur = t === "keuken" ? ((x + y) % 2 ? LUMA.zacht : "#dfe2d0") : VLOER[t];
      blok(wereld, 1, 0.1, 1, kleur, x + 0.5, -0.1, y + 0.5, { schaduw: false });
    }
    // loper in de gang met terracotta biesjes
    blok(wereld, W - 3, 0.012, 0.8, LUMA.beige, W / 2 - 0.5, 0, p.gy + 1.5, { schaduw: false });
    blok(wereld, W - 3, 0.016, 0.05, LUMA.terra, W / 2 - 0.5, 0, p.gy + 1.12, { schaduw: false });
    blok(wereld, W - 3, 0.016, 0.05, LUMA.terra, W / 2 - 0.5, 0, p.gy + 1.88, { schaduw: false });

    // wanden
    const glas = new THREE.MeshPhysicalMaterial({ color: "#d9eef2", transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0, depthWrite: false });
    const raamGlas = new THREE.MeshLambertMaterial({ color: nacht ? "#394A32" : "#4C6143", emissive: nacht ? "#263321" : "#394A32", emissiveIntensity: nacht ? 0.6 : 0.35 }); // Luma-bosgroen
    const kamerVanMuur = (x, y) => {
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const k = p.kamerAt[y + dy]?.[x + dx]; if (k) return k; }
      return null;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (p.tegel[y][x] !== "muur") continue;
      const achter = y === 0, rechts = x === W - 1, voor = y === H - 1, links = x === 0;
      const logoMuur = achter && Math.abs(x + 0.5 - W / 2) < 4.5;              // dicht stuk achterwand voor het logo
      const zijLogo = rechts && y >= p.gy - 1 && y <= p.gy + GANG;            // dicht stuk zijwand aan het eind van de gang
      if (logoMuur || zijLogo) {
        blok(wereld, 1, 2.5, 1, LUMA.creme, x + 0.5, 0, y + 0.5);
        blok(wereld, 1, 0.12, 1, LUMA.terra, x + 0.5, 0.25, y + 0.5);
      } else if (achter || rechts) { // hoge buitenmuur met ramen
        blok(wereld, 1, 0.55, 1, LUMA.creme, x + 0.5, 0, y + 0.5);
        blok(wereld, 1, 0.35, 1, LUMA.creme, x + 0.5, 2.15, y + 0.5);
        const r = blok(wereld, achter ? 0.96 : 0.25, 1.6, achter ? 0.25 : 0.96, raamGlas, x + 0.5, 0.55, y + 0.5, { schaduw: false });
        r.castShadow = false;
        blok(wereld, achter ? 0.06 : 0.3, 1.6, achter ? 0.3 : 0.06, LUMA.bos, achter ? x + 0.03 : x + 0.5, 0.55, achter ? y + 0.5 : y + 0.03);
        blok(wereld, achter ? 1 : 0.3, 0.05, achter ? 0.3 : 1, LUMA.bos, x + 0.5, 1.33, y + 0.5);
      } else if (voor || links) { // lage glazen balustrade
        const g = new THREE.Mesh(box(1, 0.75, 0.06), glas);
        g.position.set(x + 0.5, 0.375, y + 0.5); if (links) g.rotation.y = Math.PI / 2; wereld.add(g);
        blok(wereld, links ? 0.08 : 1, 0.06, links ? 1 : 0.08, LUMA.bos, x + 0.5, 0.75, y + 0.5);
        if ((x + y) % 2 === 0) blok(wereld, 0.06, 0.8, 0.06, LUMA.bos, x + 0.5, 0, y + 0.5);
      } else { // tussenwand: half glas, gekleurde bovenrand
        const k = kamerVanMuur(x, y);
        const accent = KLEUR[k?.id] || KLEUR[k?.soort] || LUMA.rand;
        // dunne wand: vanuit het midden een halve tegel naar elke buur die ook muur is
        const muur = (xx, yy) => (p.tegel[yy]?.[xx] ?? "muur") === "muur";
        const D = 0.16;
        blok(wereld, D, 0.35, D, LUMA.papel, x + 0.5, 0, y + 0.5); blok(wereld, D + 0.02, 0.07, D + 0.02, accent, x + 0.5, 0.9, y + 0.5);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!muur(x + dx, y + dy)) continue;
          const b = dx ? 0.5 : D, d = dy ? 0.5 : D, cx = x + 0.5 + dx * 0.25, cz = y + 0.5 + dy * 0.25;
          blok(wereld, b, 0.35, d, LUMA.papel, cx, 0, cz);
          const g = new THREE.Mesh(box(b, 0.55, d), glas); g.position.set(cx, 0.625, cz); wereld.add(g);
          blok(wereld, b + (dx ? 0.02 : 0.02), 0.07, d + 0.02, accent, cx, 0.9, cz);
        }
      }
    }

    // meubels
    for (const m of p.meubels) {
      const cx = (m.x ?? 0) + 0.5, cz = (m.y ?? 0) + 0.5;
      if (m.t === "plant") plant(cx, cz);
      else if (m.t === "kast") { const r = p.tegel[m.y - 1]?.[m.x] === "muur" ? -1 : 1; /* tegen de muur erachter of eronder */ blok(wereld, 0.8, 1.5, 0.45, "#8a6040", cx, 0, cz + 0.2 * r); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) blok(wereld, 0.16, 0.3, 0.32, ["#815437", "#77815A", "#4C6143", "#E4D3B9", "#B0704A"][(i * 3 + j + m.x) % 5], cx - 0.25 + j * 0.24, 0.12 + i * 0.45, cz + 0.15 * r); }
      else if (m.t === "aanrecht") { blok(wereld, 1, 0.8, 0.8, "#f2f0ea", cx, 0, cz - 0.05); blok(wereld, 1, 0.05, 0.84, "#b9bdb0", cx, 0.8, cz - 0.05); if (m.koffie) { blok(wereld, 0.4, 0.5, 0.35, "#2c3a27", cx, 0.85, cz - 0.2); blok(wereld, 0.12, 0.05, 0.02, "#9be29b", cx, 1.2, cz - 0.02, { extra: { emissive: "#6fdc6f" } }); } }
      else if (m.t === "koelkast") { blok(wereld, 0.8, 1.7, 0.7, "#e9ebe4", cx, 0, cz - 0.1); blok(wereld, 0.05, 0.4, 0.04, "#9ea38d", cx + 0.3, 1.0, cz + 0.27); }
      else if (m.t === "bank") { blok(wereld, 0.75, 0.35, 2.9, "#6f8470", cx + 0.05, 0, cz + 1); blok(wereld, 0.22, 0.75, 2.9, "#5c6e5d", cx + 0.33, 0, cz + 1); blok(wereld, 0.75, 0.55, 0.15, "#5c6e5d", cx + 0.05, 0, cz - 0.42); blok(wereld, 0.75, 0.55, 0.15, "#5c6e5d", cx + 0.05, 0, cz + 2.42); }
      else if (m.t === "tafel") { blok(wereld, 0.9, 0.06, 0.9, "#c9a27a", cx, 0.68, cz); blok(wereld, 0.12, 0.68, 0.12, "#8a6040", cx, 0, cz); blok(wereld, 0.18, 0.08, 0.14, "#FFFDF8", cx, 0.74, cz); }
      else if (m.t === "stoeltje") { blok(wereld, 0.4, 0.06, 0.4, "#2c3a27", cx, 0.36, cz); blok(wereld, 0.06, 0.36, 0.06, "#2c3a27", cx, 0, cz); }
      else if (m.t === "water") { blok(wereld, 0.4, 0.8, 0.4, "#e9ebe4", cx, 0, cz); blok(wereld, 0.3, 0.4, 0.3, "#9fd3e6", cx, 0.8, cz, { extra: { transparent: true, opacity: 0.8 } }); }
      else if (m.t === "baasbureau") {
        blok(wereld, 2.8, 0.08, 0.95, "#8a6040", cx + 1, 0.68, cz); blok(wereld, 2.7, 0.66, 0.08, "#6e4c33", cx + 1, 0, cz + 0.4);
        scherm(cx + 1, cz - 0.2, "baas"); blok(wereld, 0.35, 0.05, 0.25, "#FFFDF8", cx - 0.1, 0.76, cz);
        stoel(cx + 1, cz - 1.05, true);
      } else if (m.t === "bureau") bureau(m.b);
    }

    // Luma-logo: bloem + woordmerk op de achterwand, bloem op de zijwand, grote bloem op de gangvloer
    const laad = (bestand) => { const t = new THREE.TextureLoader().load(new URL("./assets/" + bestand, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const bloemTex = laad("luma-flower.png"), woordTex = laad("luma-wordmark.png");
    const logo = (tex, b, h, x, y, z, rotY = 0, opacity = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));
      m.position.set(x, y, z); m.rotation.y = rotY; wereld.add(m); return m;
    };
    logo(bloemTex, 1.45, 1.2, W / 2 - 2.1, 1.35, 1.012);
    logo(woordTex, 2.9, 1.48, W / 2 + 0.9, 1.35, 1.012);
    logo(bloemTex, 1.6, 1.32, W - 1.012, 1.35, p.gy + 1.5, -Math.PI / 2);
    const vloerLogo = logo(bloemTex, 2.2, 1.82, W / 2 - 0.5, 0.02, p.gy + 1.5, 0, 0.28);
    vloerLogo.rotation.x = -Math.PI / 2;

    // Hermes-hologram boven de receptie
    const rec = p.kamers.find((k) => k.soort === "receptie");
    holo = null;
    if (rec) {
      const g = new THREE.Group();
      const geo = new THREE.IcosahedronGeometry(0.55, 2);
      const lijn = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: "#B9D59E", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      const punten = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#F7F3E8", size: 0.06, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      const kern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: "#77815A", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(lijn, punten, kern);
      g.position.set(rec.x + rec.w - 1.4, 1.9, rec.y + 1.2);
      const voet = blok(wereld, 0.5, 0.12, 0.5, "#2c3a27", g.position.x, 0, g.position.z);
      const straal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.22, 1.4, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#B9D59E", transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      straal.position.set(g.position.x, 0.82, g.position.z);
      wereld.add(g, straal); voet.castShadow = false;
      holo = { g, lijn, punten, kern };
    }

    // labels per kamer
    for (const k of p.kamers) {
      const el = document.createElement("div"); el.className = "k3-kamer";
      labels.appendChild(el);
      const sub = document.createElement("div"); sub.className = "k3-sub"; labels.appendChild(sub);
      el.addEventListener("mouseenter", () => sub.classList.add("toon")); el.addEventListener("mouseleave", () => sub.classList.remove("toon"));
      kamerLabels.push({ k, el, sub, pos: new THREE.Vector3(k.x + 0.3, 1.1, k.deurBoven ? k.y + 0.4 : k.y + k.h - 0.4), subPos: new THREE.Vector3(k.x + 0.3, 1.1, k.deurBoven ? k.y + 0.4 : k.y + k.h - 0.4) });
    }
    overlegLabel = document.createElement("div"); overlegLabel.className = "k3-overleg"; overlegLabel.textContent = "Overleg"; labels.appendChild(overlegLabel);

    // schaduw en camera passend maken
    const midden = new THREE.Vector3(W / 2, 0, H / 2);
    zon.position.set(midden.x - 14, 26, midden.z + 18); zon.target.position.copy(midden);
    const s = Math.max(W, H) * 0.75;
    Object.assign(zon.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 }); zon.shadow.camera.updateProjectionMatrix();
    controls.target.copy(midden);
    camera.position.copy(midden).add(new THREE.Vector3(-0.42, 1.45, 1).normalize().multiplyScalar(80));
    camera.zoom = 1; camera.updateProjectionMatrix();
    passen(true);
    controls.update(); controls.saveState();
  }

  function plant(cx, cz) {
    blok(wereld, 0.34, 0.3, 0.34, "#c9a27a", cx, 0, cz);
    const groen = ["#5c8a4e", "#6f9a55", "#4e7a43"];
    blok(wereld, 0.5, 0.35, 0.5, groen[0], cx, 0.3, cz); blok(wereld, 0.36, 0.3, 0.36, groen[1], cx + 0.05, 0.62, cz - 0.03); blok(wereld, 0.2, 0.22, 0.2, groen[2], cx - 0.06, 0.9, cz + 0.04);
  }
  function stoel(cx, cz, naarVoren) {
    const d = naarVoren ? -1 : 1; // leuning aan de kant van de rug
    blok(wereld, 0.44, 0.07, 0.42, "#2c3a27", cx, 0.3, cz); blok(wereld, 0.07, 0.3, 0.07, "#2c3a27", cx, 0, cz);
    blok(wereld, 0.44, 0.42, 0.07, "#2c3a27", cx, 0.36, cz + d * 0.2);
  }
  function scherm(cx, cz, id) {
    blok(wereld, 0.07, 0.22, 0.07, "#2c3a27", cx, 0.72, cz);
    blok(wereld, 0.66, 0.4, 0.05, "#2c3a27", cx, 0.88, cz);
    const sm = new THREE.MeshLambertMaterial({ color: "#1d2a24", emissive: "#000000" });
    const vlak = new THREE.Mesh(box(0.58, 0.32, 0.01), sm); vlak.position.set(cx, 1.08, cz + 0.03); wereld.add(vlak);
    schermen.set(id, sm);
  }
  function bureau(b) {
    const cx = b.x + 1, cz = b.y + 0.5, start = wereld.children.length;
    if (b.balie) {
      blok(wereld, 1.9, 0.9, 0.7, "#815437", cx, 0, cz + 0.05); blok(wereld, 2, 0.06, 0.8, "#e4d3b9", cx, 0.9, cz + 0.05);
    } else {
      blok(wereld, 1.85, 0.06, 0.8, "#d9b98f", cx, 0.66, cz); blok(wereld, 0.06, 0.66, 0.7, "#c7c9c2", cx - 0.85, 0, cz); blok(wereld, 0.06, 0.66, 0.7, "#c7c9c2", cx + 0.85, 0, cz);
      blok(wereld, 0.5, 0.03, 0.16, "#e7e9da", cx, 0.72, cz + 0.2);
      if (hash(b.lid.id) % 2) blok(wereld, 0.12, 0.14, 0.12, "#FFFDF8", cx + 0.6, 0.72, cz + 0.1); else blok(wereld, 0.3, 0.03, 0.22, "#FFFDF8", cx - 0.55, 0.72, cz + 0.05);
    }
    scherm(cx, cz - 0.2, b.lid.id);
    stoel(cx, b.y + 1.5, false);
    wereld.children.slice(start).forEach((o) => { o.userData.agentId = b.lid.id; }); // klik op bureau = klik op poppetje
  }

  // ---------- simulatie (zelfde gedrag als de 2D-versie, in tegel-eenheden) ----------
  const plekXZ = (s) => ({ x: s.px ?? s.tx + 0.5, z: s.pz ?? s.ty + 0.5 });
  const sleutelVan = (s) => s.tx + "," + s.ty;
  const vrij = (lijst, a) => lijst.filter((s) => !bezet.has(sleutelVan(s)) || bezet.get(sleutelVan(s)) === a.lid.id);
  const kiesUit = (l) => l[Math.floor(Math.random() * l.length)];
  const stoelVan = (b) => ({ tx: b.x, ty: b.y + 1, px: b.x + 1, pz: b.y + 1.42, dir: "up", stoel: true });

  function gaNaar(a, s, actie, duur, direct) {
    if (a.plek) bezet.delete(a.plek);
    a.plek = s.exclusief === false ? null : sleutelVan(s);
    if (a.plek) bezet.set(a.plek, a.lid.id);
    a.doel = { ...s, ...plekXZ(s), actie, duur };
    a.zit = false; a.actie = null; a.bank = !!s.bank;
    const klaar = () => { a.x = a.doel.x; a.z = a.doel.z; a.pad = []; aankomst(a); };
    if (direct || rustig) return klaar();
    const pad = route(p, { x: Math.floor(a.x), y: Math.floor(a.z) }, { x: s.tx, y: s.ty });
    if (!pad) return klaar();
    a.pad = pad.map((t) => ({ x: t.x + 0.5, z: t.y + 0.5 }));
    a.pad.push({ x: a.doel.x, z: a.doel.z });
  }
  function aankomst(a) {
    const d = a.doel;
    a.loopt = false; a.actie = d.actie; a.dir = d.dir || "down";
    a.zit = !!(d.zit || (d.stoel && ["typen", "zit", "slaap"].includes(d.actie)));
    a.tot = performance.now() + (d.duur ?? Infinity);
  }
  function nieuwDoel(a, direct) {
    const b = a.bureau, s = a.lid.s, stoel = stoelVan(b);
    if (s === "werkt") return gaNaar(a, stoel, "typen", Infinity, direct);
    if (s === "wacht") { const w = vrij(p.plekken.wacht, a)[0]; return gaNaar(a, w || stoel, "hand", Infinity, direct); }
    if (s === "slaapt") { const bank = vrij(p.plekken.bank, a)[0]; return bank ? gaNaar(a, { ...bank, zit: true }, "slaap", Infinity, direct) : gaNaar(a, stoel, "slaap", Infinity, direct); }
    if (s === "fout") {
      const rond = [{ tx: b.x, ty: b.y + 1 }, { tx: b.x - 1, ty: b.y + 1 }, { tx: b.x + 2, ty: b.y + 1 }, { tx: b.x, ty: b.y + 2 }, { tx: b.x + 1, ty: b.y + 2 }].filter((t) => p.loopbaar(t.tx, t.ty));
      const t = kiesUit(rond);
      return gaNaar(a, { tx: t.tx, ty: t.ty, dir: kiesUit(["down", "left", "right"]), exclusief: false }, "paniek", 2200 + Math.random() * 2600, direct);
    }
    const r = Math.random(), hermes = a.lid.soort === "hermes";
    if (hermes || r < 0.42) return gaNaar(a, stoel, "zit", 7000 + Math.random() * 9000, direct);
    if (r < 0.62) { const k = vrij(p.plekken.koffie, a)[0]; if (k) return gaNaar(a, k, "koffie", 3500 + Math.random() * 3000, direct); }
    if (r < 0.78) { const st = vrij(p.plekken.stoel, a); if (st.length) return gaNaar(a, kiesUit(st), "zit", 6000 + Math.random() * 7000, direct); }
    if (r < 0.86) { const bk = vrij(p.plekken.bank, a); if (bk.length) return gaNaar(a, { ...kiesUit(bk), zit: true }, "zit", 6000 + Math.random() * 5000, direct); }
    const t = kiesUit(p.vrijeTegels);
    return gaNaar(a, { tx: t.x, ty: t.y, dir: kiesUit(["down", "left", "right", "up"]), exclusief: false }, "staan", 1500 + Math.random() * 2500, direct);
  }

  function zetTeam(team) {
    const nieuw = team.kamers.map((k) => k.id + ":" + k.leden.map((l) => l.id).join(",")).join("|");
    if (nieuw !== sleutel) {
      const eerste = !sleutel; sleutel = nieuw;
      const oud = agents; agents = new Map(); bezet.clear();
      bouw(team);
      for (const b of p.bureaus) {
        const pop = maakPoppetje(b.lid); wereld.add(pop.root);
        const a = { lid: b.lid, bureau: b, pop, x: 0, z: 0, dir: "down", pad: [], afstand: 0, fase: Math.random() * 6 };
        agents.set(b.lid.id, a);
        const lab = document.createElement("div"); lab.className = "k3-pop"; labels.appendChild(lab); labelEls.set(b.lid.id, lab);
        if (oud.has(b.lid.id) || eerste) nieuwDoel(a, true);
        else { a.x = p.ingang.tx + 0.5; a.z = p.ingang.ty + 0.5; nieuwDoel(a); } // nieuwkomer loopt via de voordeur binnen
      }
    } else {
      for (const k of team.kamers) for (const lid of k.leden) {
        const a = agents.get(lid.id); if (!a) continue;
        const anders = a.lid.s !== lid.s; a.lid = lid; a.bureau.lid = lid;
        if (anders) nieuwDoel(a);
      }
    }
    // kamerlabels vullen
    for (const kl of kamerLabels) {
      const leden = kl.k.leden || [];
      const ergste = ["fout", "wacht", "werkt", "rust", "slaapt"].find((s) => leden.some((l) => l.s === s));
      const kleur = kl.k.soort === "keuken" || kl.k.soort === "directie" ? KLEUR[kl.k.id] : STATUS_KLEUR[ergste] || "#9aa39a";
      kl.el.innerHTML = `<i style="background:${kleur}"></i>${kl.k.naam.toUpperCase()}${leden.length ? `<b>${leden.length}</b>` : ""}`;
      const runs = leden.reduce((s, l) => s + (l.runsVandaag || 0), 0), fout = leden.filter((l) => l.s === "fout").length, wacht = leden.filter((l) => l.s === "wacht").length;
      const delen = [runs ? `${runs} runs vandaag` : "", fout ? `${fout} fout` : "", wacht ? `${wacht} wacht op jou` : ""].filter(Boolean);
      kl.sub.innerHTML = delen.length ? `<i style="background:${fout ? STATUS_KLEUR.fout : wacht ? STATUS_KLEUR.wacht : STATUS_KLEUR.werkt}"></i>${delen.join(" · ")}` : "";
      kl.sub.hidden = !delen.length;
    }
  }

  // ---------- maat en camera ----------
  function passen(opnieuwKader) {
    const b = houder.clientWidth || 800;
    const h = Math.max(440, Math.min(820, Math.round(b * 0.66)));
    renderer.setSize(b, h);
    houder.style.setProperty("--k3s", Math.max(0.8, Math.min(1.1, b / 1100)).toFixed(3)); // labels kleiner in een smal venster
    const aspect = b / h;
    if (opnieuwKader && p) {
      camera.left = -1; camera.right = 1; camera.top = 1; camera.bottom = -1; camera.updateProjectionMatrix();
      camera.lookAt(controls.target); camera.updateMatrixWorld();
      // hoeken van het kantoor in camera-ruimte → kader zo kiezen dat alles past
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const x of [0, p.W]) for (const y of [-0.5, 2.5]) for (const z of [0, p.H]) {
        const v = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      const bx = Math.max(-minX, maxX) * 1.02, by = Math.max(-minY, maxY) * 1.04; // kader rond het midden van de camera
      camera.userData.kader = { cx: (maxX + minX) / 2, cy: (maxY + minY) / 2, bx, by };
    }
    const k = camera.userData.kader;
    if (k) {
      const half = Math.max(k.by, k.bx / aspect);
      camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half;
      camera.updateProjectionMatrix();
    }
  }
  new ResizeObserver(() => passen(false)).observe(houder);
  // gewoon scrollen = pagina scrollen; zoomen met knijpen (trackpad) of ⌘/Ctrl + scrollen
  houder.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) e.stopImmediatePropagation(); }, { capture: true });

  // ---------- klikken / aanwijzen ----------
  const ray = new THREE.Raycaster(), muis = new THREE.Vector2();
  function raak(e) {
    if (!wereld) return null;
    const r = renderer.domElement.getBoundingClientRect();
    muis.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(muis, camera);
    for (const hit of ray.intersectObjects(wereld.children, true)) { const id = hit.object.userData.agentId; if (id && agents.has(id)) return id; }
    return null;
  }
  let neer = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { neer = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!neer || Math.hypot(e.clientX - neer.x, e.clientY - neer.y) > 5) return; // slepen = draaien, geen klik
    const id = raak(e); if (id) { gekozen = id; onKies?.(id); }
  });
  renderer.domElement.addEventListener("pointermove", (e) => { if (e.buttons) return; hover = raak(e); renderer.domElement.style.cursor = hover ? "pointer" : "grab"; });
  renderer.domElement.addEventListener("pointerleave", () => { hover = null; });

  // ---------- elke frame ----------
  const v = new THREE.Vector3();
  function opScherm(pos, el, dy = 0) {
    v.copy(pos).project(camera);
    const r = renderer.domElement;
    el.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * r.clientWidth}px,${((1 - v.y) / 2) * r.clientHeight + dy}px)`;
  }
  let laatst = 0;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 32), new THREE.MeshBasicMaterial({ color: "#815437", transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.015; scene.add(ring);

  function frame(tms) {
    requestAnimationFrame(frame);
    if (document.hidden || !p) return;
    const t = tms / 1000, dt = Math.min(0.1, (tms - (laatst || tms)) / 1000); laatst = tms;
    const nu = performance.now();
    let aanTafel = 0;
    for (const a of agents.values()) {
      if (a.pad.length) {
        a.loopt = true;
        let reis = 2.4 * dt;
        while (reis > 0 && a.pad.length) {
          const d = a.pad[0], dx = d.x - a.x, dz = d.z - a.z, af = Math.hypot(dx, dz);
          if (Math.abs(dx) > Math.abs(dz)) a.dir = dx > 0 ? "right" : "left"; else if (af > 0.001) a.dir = dz > 0 ? "down" : "up";
          if (af <= reis) { a.x = d.x; a.z = d.z; reis -= af; a.afstand += af; a.pad.shift(); }
          else { a.x += (dx / af) * reis; a.z += (dz / af) * reis; a.afstand += reis; reis = 0; }
        }
        if (!a.pad.length) aankomst(a);
      } else if (nu > a.tot) nieuwDoel(a);
      poseer(a.pop, a, t);
      if (a.zit && p.plekken.stoel.some((s) => s.tx + 0.5 === a.doel.x && s.ty + 0.5 === a.doel.z)) aanTafel++;

      // scherm
      const sm = schermen.get(a.lid.id);
      if (sm) {
        if (a.lid.s === "fout") { sm.emissive.set("#d64545"); sm.emissiveIntensity = 0.5 + 0.5 * (Math.sin(t * 6) > 0 ? 1 : 0); }
        else if (a.actie === "typen" && !a.loopt) { sm.emissive.set("#9fd36f"); sm.emissiveIntensity = 0.75 + Math.sin(t * 9) * 0.2; }
        else if (a.zit && a.doel?.stoel && a.actie !== "slaap") { sm.emissive.set("#d9c9a3"); sm.emissiveIntensity = 0.5; }
        else { sm.emissive.set("#000000"); sm.emissiveIntensity = 0; }
      }
      // label boven het hoofd
      const el = labelEls.get(a.lid.id);
      const s = a.lid.s, nadruk = gekozen === a.lid.id || hover === a.lid.id;
      let html = "";
      if (s === "fout") html = `<span class="b fout">!</span>`;
      else if (s === "wacht" && !a.loopt) html = `<span class="b wacht">✋ akkoord?</span>`;
      else if (a.actie === "slaap") html = `<span class="b zz">zZ</span>`;
      if (nadruk) html += `<span class="naam">${a.lid.kort.replace(/[<>&]/g, "")}</span>`;
      if (el.__html !== html) { el.innerHTML = html; el.__html = html; }
      el.hidden = !html;
      if (html) opScherm(v.set(a.x, a.zit ? 1.25 : 1.4, a.z), el);
    }
    const kies = agents.get(gekozen) || agents.get(hover);
    ring.visible = !!kies; if (kies) ring.position.set(kies.x, 0.015, kies.z);
    // hologram
    if (holo) {
      const her = agents.get("hermes")?.lid.s;
      holo.g.rotation.y = t * (her === "werkt" ? 1.2 : 0.35); holo.g.rotation.x = Math.sin(t * 0.4) * 0.15;
      const puls = 1 + Math.sin(t * (her === "werkt" ? 5 : 1.6)) * 0.05; holo.g.scale.setScalar(puls);
      const kl = her === "fout" ? "#ff7a7a" : her === "slaapt" ? "#9aa39a" : "#B9D59E";
      holo.lijn.material.color.set(kl); holo.kern.material.color.set(her === "fout" ? "#d64545" : "#77815A");
    }
    for (const kl of kamerLabels) { opScherm(kl.pos, kl.el); if (!kl.sub.hidden) opScherm(kl.subPos, kl.sub, 30); }
    const tafel = p.meubels.find((m) => m.t === "tafel");
    overlegLabel.hidden = aanTafel < 2 || !tafel;
    if (!overlegLabel.hidden) opScherm(v.set(tafel.x + 0.5, 1.6, tafel.y + 0.5), overlegLabel);
    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return {
    zetTeam,
    kies(id) { gekozen = id; },
    testStatus(id, s) { const a = agents.get(id); if (a) { a.lid = { ...a.lid, s }; nieuwDoel(a); } },
    stand() { return [...agents.values()].map((a) => ({ naam: a.lid.kort, s: a.lid.s, actie: a.actie, loopt: !!a.pad.length, x: +a.x.toFixed(1), z: +a.z.toFixed(1) })); },
    beginstand() { controls.reset?.(); passen(true); },
  };
}
