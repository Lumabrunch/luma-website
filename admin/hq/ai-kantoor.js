// Luma AI-kantoor (proef): een kantoor van bovenaf, met een kamer per afdeling.
// Elke n8n-workflow van Luma en Hermes is een poppetje dat rondloopt:
//   typt aan het bureau als hij werkt, haalt koffie of kletst als hij rust,
//   loopt naar Hendriks kantoor als hij op een akkoord wacht, ijsbeert bij een fout, slaapt op de bank als hij uit staat.
// Alleen lezen. Bron: /api/n8n (workflows + recente runs) en /api/hermes (hartslag).
const Kantoor = (() => {
  const TZ = "Europe/Madrid";
  const MIN = 60_000;
  const WERKT_NA_RUN = 10 * MIN;   // zo lang "typt" een poppetje na de start van een run
  const ZICHTBAAR_DAGEN = 7;       // uitgeschakelde workflows met een run in deze periode blijven zichtbaar

  // ================= data → team =================
  const AFD = [
    { id: "receptie", naam: "Receptie", shirt: "#815437" },
    { id: "content", naam: "Content", shirt: "#ae7358" },
    { id: "admin", naam: "Administratie", shirt: "#6f8470" },
    { id: "fin", naam: "Financiën", shirt: "#4C6143" },
    { id: "inkoop", naam: "Inkoop", shirt: "#77758a" },
    { id: "pers", naam: "Personeel", shirt: "#8b6f9e" },
    { id: "tech", naam: "Techniek", shirt: "#5F6455" },
  ];
  function afdeling(naam) {
    if (/^(Agent\b|TikTok|Sorteerder|Monteur|Beeldbeheerder|IJskoffie|Cloudinary)/i.test(naam)) return "content";
    if (/^Administratie/i.test(naam)) return "admin";
    if (/^Inkoop/i.test(naam)) return "inkoop";
    if (/^Personal/i.test(naam)) return "pers";
    if (/financieel|maandrapport|maandafsluiting|kassa-export|dagrapport/i.test(naam)) return "fin";
    return "tech";
  }
  const kort = (naam) => naam.replace(/^(Administratie|Inkoop|Personal|TikTok):\s*/i, "").replace(/^Agent \d+:\s*/i, "");

  function statusVan(wf, runs, nu) {
    const lopend = runs.find((r) => r.status === "running" || r.status === "new");
    if (lopend) return { s: "werkt", sinds: lopend.start, tekst: "Is nu bezig" };
    const wacht = runs.find((r) => r.status === "waiting");
    if (wacht) return { s: "wacht", sinds: wacht.start, tekst: "Wacht op jouw akkoord (Telegram)" };
    const laatste = runs[0];
    if (laatste && (laatste.status === "error" || laatste.status === "crashed")) return { s: "fout", sinds: laatste.start, tekst: "Laatste run ging fout" };
    if (laatste && nu - Date.parse(laatste.start) < WERKT_NA_RUN) return { s: "werkt", sinds: laatste.start, tekst: "Was net aan het werk" };
    if (!wf.actief) return { s: "slaapt", tekst: "Staat uit in n8n" };
    return { s: "rust", sinds: laatste?.start, tekst: laatste ? "Wacht op de volgende klus" : "Nog geen runs gezien" };
  }

  function bouwTeam(n8n, hermes, { alles = false, nu = Date.now() } = {}) {
    const perWf = new Map();
    for (const r of n8n?.runs || []) { if (!perWf.has(r.wf)) perWf.set(r.wf, []); perWf.get(r.wf).push(r); }
    for (const l of perWf.values()) l.sort((a, b) => (b.start || "").localeCompare(a.start || ""));
    const leden = [];
    for (const wf of n8n?.workflows || []) {
      if (!/^LUMA\s+[–-]\s*/.test(wf.naam)) continue;          // alleen Luma
      const naam = wf.naam.replace(/^LUMA\s+[–-]\s*/, "");
      const runs = perWf.get(wf.id) || [];
      const recent = runs[0] && nu - Date.parse(runs[0].start) < ZICHTBAAR_DAGEN * 864e5;
      if (!alles && !wf.actief && (!recent || /staging|test|proef/i.test(naam))) continue;
      const st = statusVan(wf, runs, nu);
      const vandaag = new Date(nu).toLocaleDateString("en-CA", { timeZone: TZ });
      const runsVandaag = runs.filter((r) => r.start && new Date(r.start).toLocaleDateString("en-CA", { timeZone: TZ }) === vandaag).length;
      leden.push({ id: wf.id, soort: "n8n", naam, kort: kort(naam), afd: afdeling(naam), actief: wf.actief, runsVandaag,
        runs: runs.slice(0, 6), gelukt: runs.find((r) => r.status === "success"),
        fout: runs.find((r) => r.status === "error" || r.status === "crashed"), ...st });
    }
    if (hermes) {
      const oud = nu - Date.parse(hermes.hartslag);
      const laatsteItem = hermes.items?.[0];
      let st;
      if (hermes.status === "gestopt") st = { s: "slaapt", tekst: "Noodstop staat aan" };
      else if (oud > 15 * MIN) st = { s: "fout", sinds: hermes.hartslag, tekst: `Geen hartslag sinds ${Math.round(oud / MIN)} min` };
      else if (hermes.wachtrij > 0 || (laatsteItem && nu - Date.parse(laatsteItem.ts) < WERKT_NA_RUN)) st = { s: "werkt", sinds: laatsteItem?.ts, tekst: hermes.wachtrij > 0 ? `${hermes.wachtrij} in de wachtrij` : "Was net aan het werk" };
      else st = { s: "rust", sinds: hermes.hartslag, tekst: "Is wakker, niets te doen" };
      leden.unshift({ id: "hermes", soort: "hermes", naam: "Hermes (persoonlijke assistent)", kort: "Hermes", afd: "receptie", actief: true, hermes, ...st });
    }
    const kamers = AFD.map((a) => ({ ...a, leden: leden.filter((l) => l.afd === a.id) })).filter((k) => k.leden.length);
    return { kamers, leden };
  }

  // ================= plattegrond =================
  const T = 16; // één tegel = 16 pixels
  const GANG = 3; // gang is 3 tegels hoog

  function bouwPlattegrond(team) {
    const kamers = [{ id: "directie", naam: "Hendrik", soort: "directie", leden: [] }];
    for (const k of team.kamers) kamers.push({ ...k, soort: k.id === "receptie" ? "receptie" : "afd" });
    kamers.push({ id: "keuken", naam: "Koffiehoek", soort: "keuken", leden: [] });
    for (const k of kamers) {
      if (k.soort === "directie") { k.w = 7; k.h = 4; }
      else if (k.soort === "keuken") { k.w = 9; k.h = 4; }
      else {
        k.cols = Math.min(3, Math.max(1, k.leden.length)); k.rows = Math.ceil(k.leden.length / k.cols);
        k.w = Math.max(6, k.cols * 3 + 1); k.h = k.rows * 3 + 1;
      }
    }
    // verdelen over een rij boven en een rij onder de gang
    const boven = [kamers[0]], onder = [];
    const rec = kamers.find((k) => k.soort === "receptie"); if (rec) onder.push(rec);
    const som = (rij) => rij.reduce((s, k) => s + k.w + 1, 0);
    for (const k of kamers.filter((k) => k.soort === "afd").sort((a, b) => b.w - a.w)) (som(boven) <= som(onder) ? boven : onder).push(k);
    (som(boven) <= som(onder) ? boven : onder).push(kamers.at(-1));
    const W = Math.max(som(boven), som(onder)) + 1;
    const Hb = Math.max(...boven.map((k) => k.h)), Ho = Math.max(4, ...onder.map((k) => k.h));
    const gy = Hb + 2;                 // eerste gangrij
    const yo = gy + GANG + 1;          // eerste rij van de onderste kamers
    const H = yo + Ho + 1;

    const tegel = Array.from({ length: H }, () => Array(W).fill("muur"));
    const blok = Array.from({ length: H }, () => Array(W).fill(false));
    const kamerAt = Array.from({ length: H }, () => Array(W).fill(null));
    const meubels = [], bureaus = [], plekken = { koffie: [], bank: [], stoel: [], wacht: [] };
    const zet = (x, y, t) => { if (y >= 0 && y < H && x >= 0 && x < W) tegel[y][x] = t; };

    for (let y = gy; y < gy + GANG; y++) for (let x = 0; x < W - 1; x++) zet(x, y, "gang");
    for (const [rij, y0, h, deurBoven] of [[boven, 1, Hb, false], [onder, yo, Ho, true]]) {
      let x = 1;
      rij.forEach((k, i) => {
        if (i === rij.length - 1) k.w = W - 1 - x;   // laatste kamer vult de rij op
        k.x = x; k.y = y0; k.h = h; k.deurBoven = deurBoven;
        for (let yy = y0; yy < y0 + h; yy++) for (let xx = x; xx < x + k.w; xx++) { zet(xx, yy, k.soort === "keuken" ? "keuken" : k.soort === "directie" ? "tapijt" : "vloer"); kamerAt[yy][xx] = k; }
        const dx = x + Math.floor(k.w / 2) - 1, dy = deurBoven ? y0 - 1 : y0 + h;
        zet(dx, dy, "deur"); zet(dx + 1, dy, "deur");
        k.deur = { x: dx, y: dy };
        x += k.w + 1;
      });
    }
    zet(0, gy + 1, "deur"); // voordeur links

    const plant = (x, y) => { blok[y][x] = true; meubels.push({ t: "plant", x, y }); };
    for (const k of [...boven, ...onder]) {
      const { x: x0, y: y0, w, h } = k;
      if (k.soort === "afd" || k.soort === "receptie") {
        const ox = x0 + Math.floor((w - (k.cols * 3 - 1)) / 2);
        k.leden.forEach((lid, i) => {
          const dx = ox + (i % k.cols) * 3, dy = y0 + 1 + Math.floor(i / k.cols) * 3;
          blok[dy][dx] = blok[dy][dx + 1] = true;
          const b = { lid, x: dx, y: dy, balie: k.soort === "receptie", stoel: { tx: dx, ty: dy + 1, px: (dx + 1) * T, py: (dy + 1) * T + 14, dir: "up" } };
          bureaus.push(b); meubels.push({ t: "bureau", b });
        });
        plant(x0, deurBovenPlant(k) ? y0 + h - 1 : y0);
        if (w >= 8) { // kast: liefst rechtsboven, maar nooit voor het Luma-logo op de achterwand en niet voor een deur
          const voorLogo = (x, y) => y === 1 && Math.abs(x + 0.5 - W / 2) < 5;
          const naastDeur = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tegel[y + dy]?.[x + dx] === "deur");
          const opties = [[x0 + w - 1, y0], [x0 + w - 1, y0 + h - 1], [x0 + w - 1, y0 + h - 2], [x0 + 1, y0 + h - 1], [x0, y0 + 1]];
          const plek = opties.find(([x, y]) => y >= y0 && y < y0 + h && !blok[y][x] && !voorLogo(x, y) && !naastDeur(x, y));
          if (plek) { const [kx, ky] = plek; blok[ky][kx] = true; meubels.push({ t: "kast", x: kx, y: ky }); }
        }
      } else if (k.soort === "keuken") {
        for (let i = 0; i < 3; i++) { blok[y0][x0 + i] = true; meubels.push({ t: "aanrecht", x: x0 + i, y: y0, koffie: i === 1 }); }
        plekken.koffie.push({ tx: x0 + 1, ty: y0 + 1, dir: "up" });
        blok[y0][x0 + w - 1] = true; meubels.push({ t: "koelkast", x: x0 + w - 1, y: y0 });
        for (let i = 1; i <= 3; i++) plekken.bank.push({ tx: x0 + w - 1, ty: y0 + i, dir: "left", zit: true, bank: true });
        meubels.push({ t: "bank", x: x0 + w - 1, y: y0 + 1 });
        const tx = x0 + 4, ty = y0 + 2;
        blok[ty][tx] = true; meubels.push({ t: "tafel", x: tx, y: ty });
        plekken.stoel.push({ tx: tx - 1, ty, dir: "right", zit: true }, { tx: tx + 1, ty, dir: "left", zit: true });
        meubels.push({ t: "stoeltje", x: tx - 1, y: ty }, { t: "stoeltje", x: tx + 1, y: ty });
        plant(x0, y0 + h - 1);
      } else if (k.soort === "directie") {
        for (let i = 2; i <= 4; i++) blok[y0 + 1][x0 + i] = true;
        blok[y0][x0 + 3] = true;
        meubels.push({ t: "baasbureau", x: x0 + 2, y: y0 + 1 });
        for (let i = 1; i <= 5; i++) plekken.wacht.push({ tx: x0 + i, ty: y0 + 2, dir: "up" });
        plant(x0 + w - 1, y0); plant(x0, y0);
        k.baas = { x: x0 + 3, y: y0 };
      }
    }
    function deurBovenPlant(k) { return !k.deurBoven; } // plant uit de buurt van de deur

    // gangversiering
    for (let x = 6; x < W - 2; x += 11) { blok[gy][x] = true; meubels.push({ t: "plant", x, y: gy }); }
    blok[gy + GANG - 1][W - 2] = true; meubels.push({ t: "water", x: W - 2, y: gy + GANG - 1 });

    const loopbaar = (x, y) => x >= 0 && y >= 0 && x < W && y < H && tegel[y][x] !== "muur" && !blok[y][x];
    const vrijeTegels = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (loopbaar(x, y) && tegel[y][x] !== "deur") vrijeTegels.push({ x, y });

    return { W, H, gy, tegel, blok, kamerAt, meubels, bureaus, plekken, kamers: [...boven, ...onder], loopbaar, vrijeTegels, ingang: { tx: 0, ty: gy + 1 } };
  }

  // breadth-first route over de tegels
  function route(p, van, naar) {
    if (van.x === naar.x && van.y === naar.y) return [];
    const key = (x, y) => y * p.W + x;
    const vorige = new Map([[key(van.x, van.y), null]]);
    const rij = [van];
    for (let i = 0; i < rij.length; i++) {
      const c = rij[i];
      if (c.x === naar.x && c.y === naar.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = c.x + dx, y = c.y + dy;
        if (vorige.has(key(x, y)) || !(p.loopbaar(x, y) || (x === naar.x && y === naar.y))) continue;
        vorige.set(key(x, y), c); rij.push({ x, y });
      }
    }
    if (!vorige.has(key(naar.x, naar.y))) return null;
    const pad = [];
    for (let c = naar; c && !(c.x === van.x && c.y === van.y); c = vorige.get(key(c.x, c.y))) pad.unshift(c);
    return pad;
  }

  // ================= tekenen: palet en hulpjes =================
  const HUID = ["#f1c9a5", "#d9a37c", "#b8805c", "#8d5a3b", "#f3d2b8"];
  const HAAR = ["#3b2a20", "#6b4a2b", "#c99a5b", "#1f1b18", "#8a3b22", "#d8d0c4"];
  const BROEK = ["#394A32", "#3d3a4a", "#5b3f2b", "#2f3b45"];
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const R = (c, x, y, b, h, k) => { c.fillStyle = k; c.fillRect(x, y, b, h); };

  function tekenAchtergrond(p) {
    const can = document.createElement("canvas");
    can.width = p.W * T; can.height = p.H * T;
    const c = can.getContext("2d");
    const uur = Number(new Date().toLocaleString("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }));
    const dag = uur >= 8 && uur < 19;
    for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) {
      const t = p.tegel[y][x], px = x * T, py = y * T;
      if (t === "vloer") { // houten planken
        R(c, px, py, T, T, "#E4CDA7");
        for (let r = 0; r < 4; r++) { R(c, px, py + r * 4 + 3, T, 1, "#d6bb92"); R(c, px + ((x * 5 + r * 7 + y * 3) % 16), py + r * 4, 1, 3, "#d6bb92"); }
      } else if (t === "gang") {
        R(c, px, py, T, T, "#EFE6D2"); R(c, px, py, T, 1, "#e3d8c0"); R(c, px, py, 1, T, "#e3d8c0");
      } else if (t === "keuken") {
        R(c, px, py, T, T, (x + y) % 2 ? "#F1E8D4" : "#E7E9DA");
      } else if (t === "tapijt") {
        R(c, px, py, T, T, "#cdd5bb"); if ((x + y) % 2) R(c, px + 7, py + 7, 2, 2, "#c3cbb0");
      } else if (t === "deur") {
        R(c, px, py, T, T, "#EFE6D2"); R(c, px + 1, py + 4, T - 2, T - 8, "#c9a27a");
      } else { // muur, met zichtbare voorkant als eronder vloer ligt
        R(c, px, py, T, T, "#394A32"); R(c, px, py, T, 2, "#4C6143");
        const onder = y + 1 < p.H ? p.tegel[y + 1][x] : "muur";
        if (onder !== "muur") { R(c, px, py + 9, T, 7, "#E4D3B9"); R(c, px, py + 15, T, 1, "#c9b48f"); }
        // ramen in de buitenmuur
        if ((y === 0 || y === p.H - 1) && x % 5 === 2 && x > 0 && x < p.W - 1) {
          R(c, px + 2, py + 3, 12, 5, "#E4D3B9"); R(c, px + 3, py + 4, 10, 3, dag ? "#9fc7d6" : "#22304a");
          if (!dag) R(c, px + 6, py + 5, 1, 1, "#fff");
        }
      }
    }
    // loper in de gang
    R(c, T, (p.gy + 1) * T + 3, (p.W - 3) * T, T - 6, "#d8c3a0"); R(c, T, (p.gy + 1) * T + 5, (p.W - 3) * T, 1, "#c9a27a"); R(c, T, (p.gy + 1) * T + T - 6, (p.W - 3) * T, 1, "#c9a27a");
    // vaste meubels
    for (const m of p.meubels) {
      const px = (m.x ?? 0) * T, py = (m.y ?? 0) * T;
      if (m.t === "plant") { R(c, px + 4, py + 9, 8, 6, "#815437"); R(c, px + 3, py + 8, 10, 2, "#6e4c33"); R(c, px + 2, py + 2, 12, 7, "#6f8470"); R(c, px + 5, py, 6, 4, "#77815A"); R(c, px + 4, py + 4, 2, 2, "#8a9a6a"); }
      else if (m.t === "kast") { R(c, px + 1, py + 1, 14, 14, "#6e4c33"); for (let r = 0; r < 3; r++) { R(c, px + 2, py + 2 + r * 4, 12, 3, "#8a6040"); R(c, px + 3 + r * 3, py + 2 + r * 4, 2, 3, ["#ae7358", "#6f8470", "#E4D3B9"][r]); } }
      else if (m.t === "aanrecht") { R(c, px, py + 1, T, 14, "#C9CCB8"); R(c, px, py + 13, T, 2, "#9ea38d"); if (m.koffie) { R(c, px + 3, py + 2, 10, 9, "#394A32"); R(c, px + 5, py + 4, 6, 2, "#B9D59E"); R(c, px + 6, py + 8, 4, 3, "#FFFDF8"); } }
      else if (m.t === "koelkast") { R(c, px + 1, py, 14, 15, "#E7E9DA"); R(c, px + 1, py + 6, 14, 1, "#C9CCB8"); R(c, px + 11, py + 2, 2, 3, "#9ea38d"); }
      else if (m.t === "bank") { R(c, px + 2, py, 13, T * 3, "#6f8470"); R(c, px + 11, py, 4, T * 3, "#5c6e5d"); for (let i = 1; i < 3; i++) R(c, px + 2, py + i * T, 9, 1, "#5c6e5d"); }
      else if (m.t === "tafel") { R(c, px + 1, py + 2, 14, 12, "#a97c55"); R(c, px + 1, py + 12, 14, 2, "#8a6040"); R(c, px + 6, py + 5, 4, 4, "#FFFDF8"); }
      else if (m.t === "stoeltje") { R(c, px + 4, py + 5, 8, 8, "#6e4c33"); }
      else if (m.t === "water") { R(c, px + 4, py + 6, 8, 9, "#C9CCB8"); R(c, px + 5, py, 6, 7, "#9fc7d6"); }
      else if (m.t === "baasbureau") {
        R(c, px, py + 2, T * 3, 12, "#8a6040"); R(c, px, py + 12, T * 3, 2, "#6e4c33");
        R(c, px + 18, py + 3, 12, 7, "#2b3326"); R(c, px + 4, py + 5, 8, 6, "#FFFDF8"); R(c, px + 36, py + 4, 5, 5, "#FFFDF8");
        R(c, px + 18, py - 13, 12, 10, "#5b3f2b"); R(c, px + 19, py - 12, 10, 8, "#6e4c33"); // lege stoel van Hendrik
      }
    }
    return can;
  }

  // bureau met scherm (scherm licht op als er gewerkt wordt)
  function tekenBureau(c, b, frame, scherm) {
    const px = b.x * T, py = b.y * T;
    R(c, px + 1, py + 3, 2 * T - 2, 11, b.balie ? "#815437" : "#a97c55");
    R(c, px + 1, py + 12, 2 * T - 2, 2, b.balie ? "#6e4c33" : "#8a6040");
    R(c, px + 10, py + 1, 12, 8, "#2b3326");
    const kleur = scherm === "werkt" ? (frame % 6 < 3 ? "#B9D59E" : "#d9ecc4") : scherm === "fout" ? (frame % 10 < 5 ? "#B3261E" : "#7a1c16") : "#4C6143";
    R(c, px + 11, py + 2, 10, 5, kleur);
    if (scherm === "werkt") { R(c, px + 12, py + 3, 3 + (frame % 5), 1, "#394A32"); R(c, px + 12, py + 5, 6 - (frame % 4), 1, "#394A32"); }
    R(c, px + 12, py + 10, 8, 2, "#E7E9DA");
    if (hash(b.lid.id) % 3 === 0) R(c, px + 25, py + 5, 4, 4, "#FFFDF8"); else R(c, px + 3, py + 5, 5, 6, "#FFFDF8");
  }
  function stoelZitting(c, s) { R(c, s.px - 5, s.py - 9, 10, 8, "#6e4c33"); }
  function stoelLeuning(c, s) { R(c, s.px - 6, s.py - 3, 12, 3, "#5b3f2b"); }

  // ---------- poppetje (bovenaanzicht, chibi) ----------
  function persoon(c, a, frame) {
    const { x, y } = a;
    const h = hash(a.lid.id);
    const huid = HUID[h % HUID.length], haar = HAAR[(h >> 3) % HAAR.length], broek = BROEK[(h >> 5) % BROEK.length];
    const shirt = AFD.find((d) => d.id === a.lid.afd)?.shirt || "#5F6455";
    const zit = a.zit, dir = a.dir, loop = a.loopt ? Math.floor(a.afstand / 4) % 4 : 0;
    const ox = Math.round(x) - 5, oy = Math.round(y) - 16 + (zit ? 2 : 0) + (a.loopt && loop % 2 ? -1 : 0);
    const slaap = a.actie === "slaap";
    // schaduw
    c.fillStyle = "rgba(57,74,50,.18)"; c.fillRect(Math.round(x) - 5, Math.round(y) - 1, 10, 2);
    // benen
    if (!zit) {
      if (dir === "up" || dir === "down") {
        const l = loop === 1 ? 1 : 0, r = loop === 3 ? 1 : 0;
        R(c, ox + 2, oy + 13, 2, 3 - l, broek); R(c, ox + 6, oy + 13, 2, 3 - r, broek);
      } else {
        const wijd = loop % 2;
        R(c, ox + (wijd ? 3 : 4), oy + 13, 2, 3, broek); R(c, ox + (wijd ? 6 : 5), oy + 13, 2, 3, broek);
      }
    } else if (dir === "left" || dir === "right") {
      R(c, dir === "left" ? ox : ox + 6, oy + 12, 4, 2, broek); // benen vooruit op de bank
    }
    // lijf + armen
    if (dir === "up" || dir === "down") {
      R(c, ox + 1, oy + 8, 8, 5, shirt);
      if (a.actie === "typen") { const t = frame % 4; R(c, ox, oy + 6 - (t === 0 ? 1 : 0), 2, 3, shirt); R(c, ox + 8, oy + 6 - (t === 2 ? 1 : 0), 2, 3, shirt); R(c, ox, oy + 5 - (t === 0 ? 1 : 0), 2, 1, huid); R(c, ox + 8, oy + 5 - (t === 2 ? 1 : 0), 2, 1, huid); }
      else if (a.actie === "hand") { R(c, ox, oy + 8, 1, 4, shirt); R(c, ox + 9, oy + 2 - (frame % 16 < 8 ? 1 : 0), 1, 7, shirt); R(c, ox + 9, oy + 1 - (frame % 16 < 8 ? 1 : 0), 1, 2, huid); }
      else { const sw = a.loopt ? (loop === 1 ? 1 : loop === 3 ? -1 : 0) : 0; R(c, ox, oy + 8 + sw, 1, 4, shirt); R(c, ox + 9, oy + 8 - sw, 1, 4, shirt); R(c, ox, oy + 12 + sw, 1, 1, huid); R(c, ox + 9, oy + 12 - sw, 1, 1, huid); }
      if (a.actie === "koffie") { R(c, ox + 9, oy + 9, 3, 3, "#FFFDF8"); R(c, ox + 9, oy + 9, 3, 1, "#6e4c33"); }
    } else {
      R(c, ox + 2, oy + 8, 6, 5, shirt);
      const sw = a.loopt ? (loop === 1 ? 1 : loop === 3 ? -1 : 0) : 0;
      R(c, ox + 4 + sw, oy + 9, 2, 3, shirt); R(c, ox + 4 + sw, oy + 12, 2, 1, huid);
    }
    // hoofd
    const hy = oy + (slaap && !a.bank ? 2 : 0);
    if (dir === "up") { R(c, ox + 1, hy + 1, 8, 7, haar); R(c, ox + 2, hy, 6, 1, haar); }
    else if (dir === "down") {
      R(c, ox + 1, hy + 2, 8, 6, huid); R(c, ox + 1, hy, 8, 3, haar); R(c, ox + 2, hy - 1 + 1, 6, 1, haar); R(c, ox + 1, hy + 3, 1, 2, haar); R(c, ox + 8, hy + 3, 1, 2, haar);
      if (slaap || frame % 40 === h % 40) { R(c, ox + 3, hy + 5, 2, 1, "#3b2a20"); R(c, ox + 5, hy + 5, 2, 1, "#3b2a20"); }
      else { R(c, ox + 3, hy + 4, 1, 2, "#1f1b18"); R(c, ox + 6, hy + 4, 1, 2, "#1f1b18"); }
      if (a.lid.s === "fout") R(c, ox + 4, hy + 7, 2, 1, "#7a3b2b");
    } else {
      const L = dir === "left";
      R(c, ox + 2, hy + 2, 6, 6, huid); R(c, ox + 2, hy, 6, 3, haar);
      R(c, L ? ox + 6 : ox + 2, hy + 2, 2, 4, haar);
      if (slaap) R(c, L ? ox + 2 : ox + 6, hy + 5, 2, 1, "#3b2a20"); else R(c, L ? ox + 3 : ox + 6, hy + 4, 1, 2, "#1f1b18");
    }
    a.kop = { x: Math.round(x), y: hy };
  }

  function ballon(c, x, y, soort, frame) {
    y += frame % 16 < 8 ? 0 : -1;
    if (soort === "zz") { const f = frame % 24; c.fillStyle = "#5F6455"; const bx = x + 4 + (f >> 3), by = y + 4 - (f >> 2); c.fillRect(bx, by, 3, 1); c.fillRect(bx + 2, by - 1, 1, 1); c.fillRect(bx, by - 2, 3, 1); return; }
    const kleur = soort === "fout" ? "#B3261E" : soort === "wacht" ? "#815437" : "#FFFDF8";
    R(c, x - 5, y - 10, 11, 9, "#394A32"); R(c, x - 4, y - 9, 9, 7, kleur);
    R(c, x - 1, y - 1, 3, 1, "#394A32"); R(c, x, y, 1, 1, "#394A32");
    const ink = "#FFFDF8";
    if (soort === "fout") { R(c, x, y - 8, 1, 3, ink); R(c, x, y - 4, 1, 1, ink); }
    else if (soort === "wacht") { R(c, x - 1, y - 8, 3, 1, ink); R(c, x + 1, y - 7, 1, 1, ink); R(c, x, y - 6, 1, 1, ink); R(c, x, y - 4, 1, 1, ink); }
  }

  // ================= de wereld: plattegrond + lopende poppetjes =================
  function Wereld(doek, { onKies } = {}) {
    let p = null, achter = null, bron = null, agents = new Map(), sleutel = "", gekozen = null, hover = null;
    let frame = 0, laatst = 0, schaal = 1;
    const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bezet = new Map(); // plek-sleutel → agent-id

    const tegelVan = (a) => ({ x: Math.floor(a.x / T), y: Math.floor((a.y - 1) / T) });
    const plekPx = (s) => ({ px: s.px ?? s.tx * T + 8, py: s.py ?? s.ty * T + 13 });
    const sleutelVan = (s) => s.tx + "," + s.ty;
    const vrij = (lijst, a) => lijst.filter((s) => !bezet.has(sleutelVan(s)) || bezet.get(sleutelVan(s)) === a.lid.id);
    const kiesUit = (l) => l[Math.floor(Math.random() * l.length)];

    function gaNaar(a, s, actie, duur, direct) {
      if (a.plek) bezet.delete(a.plek);
      a.plek = s.exclusief === false ? null : sleutelVan(s);
      if (a.plek) bezet.set(a.plek, a.lid.id);
      a.doel = { ...s, ...plekPx(s), actie, duur };
      a.zit = false; a.actie = null; a.bank = !!s.bank;
      if (direct || rustig) { a.x = a.doel.px; a.y = a.doel.py; a.pad = []; aankomst(a); return; }
      const pad = route(p, tegelVan(a), { x: s.tx, y: s.ty });
      if (!pad) { a.x = a.doel.px; a.y = a.doel.py; a.pad = []; aankomst(a); return; }
      a.pad = pad.map((t) => ({ x: t.x * T + 8, y: t.y * T + 13 }));
      a.pad.push({ x: a.doel.px, y: a.doel.py });
    }
    function aankomst(a) {
      const d = a.doel;
      a.loopt = false; a.actie = d.actie; a.dir = d.dir || "down";
      a.zit = !!(d.zit || ["typen", "zit", "slaap"].includes(d.actie) && (d.stoel || d.zit));
      a.tot = performance.now() + (d.duur ?? Infinity);
    }

    function nieuwDoel(a, direct) {
      const b = a.bureau, s = a.lid.s, stoel = { ...b.stoel, stoel: true };
      if (s === "werkt") return gaNaar(a, stoel, "typen", Infinity, direct);
      if (s === "wacht") { const w = vrij(p.plekken.wacht, a)[0]; return w ? gaNaar(a, w, "hand", Infinity, direct) : gaNaar(a, stoel, "hand", Infinity, direct); }
      if (s === "slaapt") { const bank = vrij(p.plekken.bank, a)[0]; return bank ? gaNaar(a, { ...bank, zit: true }, "slaap", Infinity, direct) : gaNaar(a, stoel, "slaap", Infinity, direct); }
      if (s === "fout") { // ijsbeert rond het eigen bureau
        const rond = [b.stoel, { tx: b.x - 1, ty: b.y + 1 }, { tx: b.x + 2, ty: b.y + 1 }, { tx: b.x, ty: b.y + 2 }, { tx: b.x + 1, ty: b.y + 2 }].filter((t) => p.loopbaar(t.tx, t.ty));
        const t = kiesUit(rond);
        return gaNaar(a, { tx: t.tx, ty: t.ty, dir: "down", exclusief: false }, "paniek", 2500 + Math.random() * 3000, direct);
      }
      // rust: afwisselend bureau, koffie, kletsen aan tafel, bank of even rondlopen
      const r = Math.random(), hermes = a.lid.soort === "hermes";
      if (hermes || r < 0.42) return gaNaar(a, stoel, "zit", 7000 + Math.random() * 9000, direct);
      if (r < 0.62) { const k = vrij(p.plekken.koffie, a)[0]; if (k) return gaNaar(a, k, "koffie", 3500 + Math.random() * 3000, direct); }
      if (r < 0.76) { const st = vrij(p.plekken.stoel, a); if (st.length) return gaNaar(a, kiesUit(st), "zit", 6000 + Math.random() * 6000, direct); }
      if (r < 0.84) { const bk = vrij(p.plekken.bank, a); if (bk.length) return gaNaar(a, { ...kiesUit(bk), zit: true }, "zit", 6000 + Math.random() * 5000, direct); }
      const t = kiesUit(p.vrijeTegels);
      return gaNaar(a, { tx: t.x, ty: t.y, dir: kiesUit(["down", "left", "right", "up"]), exclusief: false }, "staan", 1500 + Math.random() * 2500, direct);
    }

    function zetTeam(team) {
      const nieuweSleutel = team.kamers.map((k) => k.id + ":" + k.leden.map((l) => l.id).join(",")).join("|");
      if (nieuweSleutel !== sleutel) { // nieuwe indeling: alles opnieuw opbouwen
        const eerste = !sleutel;
        sleutel = nieuweSleutel;
        p = bouwPlattegrond(team);
        achter = tekenAchtergrond(p);
        bron = document.createElement("canvas"); bron.width = p.W * T; bron.height = p.H * T;
        const oud = agents; agents = new Map(); bezet.clear();
        for (const b of p.bureaus) {
          const was = oud.get(b.lid.id);
          const a = { lid: b.lid, bureau: b, x: 0, y: 0, dir: "down", pad: [], afstand: 0 };
          agents.set(b.lid.id, a);
          if (was || eerste) { nieuwDoel(a, true); }
          else { const i = plekPx({ tx: p.ingang.tx, ty: p.ingang.ty }); a.x = i.px; a.y = i.py; nieuwDoel(a); } // nieuwkomer loopt binnen
        }
        maatVoeren();
      } else {
        for (const k of team.kamers) for (const lid of k.leden) {
          const a = agents.get(lid.id); if (!a) continue;
          const anders = a.lid.s !== lid.s;
          a.lid = lid; a.bureau.lid = lid;
          if (anders) nieuwDoel(a);
        }
      }
    }

    function maatVoeren() {
      if (!p) return;
      const dpr = window.devicePixelRatio || 1;
      // op een smal scherm niet kleiner dan 760 px: dan veeg je zijwaarts door het kantoor
      const breedte = Math.max(760, doek.parentElement.clientWidth - 24);
      schaal = Math.max(1, (breedte * dpr) / (p.W * T));
      doek.width = Math.round(p.W * T * schaal); doek.height = Math.round(p.H * T * schaal);
      doek.style.width = doek.width / dpr + "px";
    }

    function stap(dt) {
      const nu = performance.now();
      for (const a of agents.values()) {
        if (a.pad.length) {
          a.loopt = true;
          let reis = 42 * dt; // pixels per seconde
          while (reis > 0 && a.pad.length) {
            const d = a.pad[0], dx = d.x - a.x, dy = d.y - a.y, afst = Math.hypot(dx, dy);
            if (Math.abs(dx) > Math.abs(dy)) a.dir = dx > 0 ? "right" : "left"; else if (afst > 0.01) a.dir = dy > 0 ? "down" : "up";
            if (afst <= reis) { a.x = d.x; a.y = d.y; reis -= afst; a.afstand += afst; a.pad.shift(); }
            else { a.x += (dx / afst) * reis; a.y += (dy / afst) * reis; a.afstand += reis; reis = 0; }
          }
          if (!a.pad.length) aankomst(a);
        } else if (nu > a.tot) nieuwDoel(a);
      }
    }

    function render() {
      if (!p) return;
      const c = bron.getContext("2d");
      c.drawImage(achter, 0, 0);
      const zitters = new Map();
      for (const a of agents.values()) if (a.zit && a.doel?.stoel && !a.loopt) zitters.set(a.bureau.lid.id, a);
      for (const b of p.bureaus) {
        const a = agents.get(b.lid.id);
        const scherm = b.lid.s === "fout" ? "fout" : a?.actie === "typen" && !a.loopt ? "werkt" : "uit";
        tekenBureau(c, b, frame, scherm);
        stoelZitting(c, b.stoel);
        if (!zitters.has(b.lid.id)) stoelLeuning(c, b.stoel);
      }
      const lijst = [...agents.values()].sort((a, b) => a.y - b.y);
      for (const a of lijst) {
        if (gekozen === a.lid.id || hover === a.lid.id) { c.fillStyle = gekozen === a.lid.id ? "rgba(129,84,55,.45)" : "rgba(129,84,55,.25)"; c.fillRect(Math.round(a.x) - 7, Math.round(a.y) - 2, 14, 4); }
        persoon(c, a, frame);
        if (zitters.get(a.bureau.lid.id) === a) stoelLeuning(c, a.bureau.stoel);
      }
      for (const a of lijst) {
        const s = a.lid.s;
        if (s === "fout") ballon(c, a.kop.x + 6, a.kop.y - 1, "fout", frame);
        else if (s === "wacht" && !a.loopt) ballon(c, a.kop.x - 6, a.kop.y - 1, "wacht", frame);
        else if (a.actie === "slaap") ballon(c, a.kop.x, a.kop.y, "zz", frame);
      }
      const d = doek.getContext("2d");
      d.imageSmoothingEnabled = false;
      d.drawImage(bron, 0, 0, doek.width, doek.height);
      // teksten op volle resolutie
      const dpr = window.devicePixelRatio || 1;
      const pil = (tekst, cx, cy, bg, fg, px, gewicht = 600, links = false) => {
        d.font = `${gewicht} ${px * dpr}px Figtree, sans-serif`;
        const w = d.measureText(tekst).width + 8 * dpr, h = (px + 5) * dpr;
        const x = links ? cx : cx - w / 2;
        d.fillStyle = bg; d.beginPath(); d.roundRect(x, cy - h / 2, w, h, h / 2); d.fill();
        d.fillStyle = fg; d.textBaseline = "middle"; d.textAlign = "left"; d.fillText(tekst, x + 4 * dpr, cy + 0.5 * dpr);
      };
      for (const k of p.kamers) pil(k.naam, (k.x * T + 3) * schaal, ((k.deurBoven ? k.y + k.h : k.y) * T + (k.deurBoven ? -6 : 7)) * schaal, "rgba(247,243,232,.92)", "#394A32", 11, 700, true);
      const dir = p.kamers.find((k) => k.soort === "directie");
      if (dir) pil("jouw stoel", (dir.baas.x * T + 8) * schaal, (dir.baas.y * T + 1) * schaal, "rgba(57,74,50,.8)", "#F7F3E8", 9);
      for (const a of lijst) {
        const nadruk = gekozen === a.lid.id || hover === a.lid.id;
        const tekst = nadruk || a.lid.kort.length <= 16 ? a.lid.kort : a.lid.kort.slice(0, 15) + "…";
        pil(tekst, a.kop.x * schaal, (a.kop.y - (a.lid.s === "fout" || (a.lid.s === "wacht" && !a.loopt) ? 13 : 4)) * schaal,
          nadruk ? "#815437" : a.lid.s === "fout" ? "rgba(179,38,30,.88)" : "rgba(57,74,50,.78)", "#FFFDF8", nadruk ? 11 : 9.5);
      }
    }

    function lus(t) {
      const dt = Math.min(0.1, (t - (laatst || t)) / 1000); laatst = t;
      if (!document.hidden) {
        stap(dt);
        frame = Math.floor(t / 140);
        render();
      }
      requestAnimationFrame(lus);
    }
    requestAnimationFrame(lus);

    function raak(e) {
      const r = doek.getBoundingClientRect();
      const x = ((e.clientX - r.left) * (doek.width / r.width)) / schaal, y = ((e.clientY - r.top) * (doek.height / r.height)) / schaal;
      let beste = null;
      for (const a of agents.values()) if (x >= a.x - 7 && x <= a.x + 7 && y >= a.y - 20 && y <= a.y + 2 && (!beste || a.y > beste.y)) beste = a;
      if (!beste) for (const b of p?.bureaus || []) if (x >= b.x * T && x < (b.x + 2) * T && y >= b.y * T && y < (b.y + 1) * T) beste = agents.get(b.lid.id);
      return beste;
    }
    doek.addEventListener("click", (e) => { const a = raak(e); if (a) { gekozen = a.lid.id; onKies?.(a.lid.id); } });
    doek.addEventListener("mousemove", (e) => { const a = raak(e); hover = a?.lid.id || null; doek.style.cursor = a ? "pointer" : "default"; });
    doek.addEventListener("mouseleave", () => { hover = null; });
    addEventListener("resize", () => { clearTimeout(doek.__rs); doek.__rs = setTimeout(maatVoeren, 120); });

    return {
      zetTeam,
      kies(id) { gekozen = id; },
      // voor testen: zet één poppetje tijdelijk op een status
      testStatus(id, s) { const a = agents.get(id); if (a) { a.lid = { ...a.lid, s }; nieuwDoel(a); } },
      stand() { return [...agents.values()].map((a) => ({ naam: a.lid.kort, s: a.lid.s, actie: a.actie, loopt: !!a.pad.length, x: Math.round(a.x), y: Math.round(a.y) })); },
    };
  }

  return { bouwTeam, Wereld, AFD, bouwPlattegrond, route };
})();

window.Kantoor = Kantoor; // ook bereikbaar voor kantoor3d.js (module)
