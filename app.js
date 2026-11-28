/* Componi concept MVP (claude_mvp).
 * Everything here is a front-end simulation: the machine connection, brewing,
 * AI suggestions, voice interpretation, prices and orders are mocked locally.
 * State is kept in localStorage. The only network traffic is optional,
 * anonymous usage analytics sent to Supabase by tracking.js (see README). */
(() => {
  "use strict";

  // ---------------------------------------------------------------- constants
  const KEY = "componi-claude-mvp-v1";
  const MAX_FLAVOUR = 20;      // mL per flavour per cup
  const MAX_TOTAL = 30;        // mL total syrup per cup
  const CASSETTE_ML = 60;      // mL per compartment when new
  const TANK_ML = 1200;        // water tank
  const SHOT_ML = 6;           // default flavour "shot" from quick-brew chips
  const COUNTDOWN_S = 3;       // one-tap undo window

  const FLAVOURS = {
    vanilla:   { name: "Vanilla",   color: "#e5bd78", note: "Soft & rounded" },
    caramel:   { name: "Caramel",   color: "#d47a3a", note: "Buttery & warm" },
    hazelnut:  { name: "Hazelnut",  color: "#a06a49", note: "Roasted & mellow" },
    cardamom:  { name: "Cardamom",  color: "#9db17f", note: "Aromatic & bright" },
    cinnamon:  { name: "Cinnamon",  color: "#c06b4a", note: "Spiced & sweet" },
    rose:      { name: "Rose",      color: "#cf7a9c", note: "Floral & delicate" },
    chocolate: { name: "Chocolate", color: "#7a5140", note: "Deep & rich" },
    coconut:   { name: "Coconut",   color: "#dccdb0", note: "Creamy & light" }
  };
  const ASSORTMENTS = {
    classics:   { name: "Café Classics",   sub: "Everyday favourites",     flavours: ["vanilla", "caramel", "hazelnut"], price: 18 },
    botanicals: { name: "Botanical Notes", sub: "A more adventurous cup",  flavours: ["cardamom", "cinnamon", "rose"],   price: 20 },
    dessert:    { name: "Dessert Studio",  sub: "For sweeter rituals",     flavours: ["chocolate", "coconut", "vanilla"], price: 19 }
  };
  const PODS = {
    crema:   { name: "Crema e Gusto", note: "Bold · full-bodied", short: "CG", color: "#c0392b", pack: 16, price: 5.5 },
    qualita: { name: "Qualità Rossa", note: "Smooth · rounded",   short: "QR", color: "#8e2a3a", pack: 16, price: 5.5 }
  };
  // Base drinks. Volumes in mL at Medium size. cup = illustration shape.
  const DRINKS = {
    espresso:   { name: "Espresso",    desc: "Short & intense",        coffee: 40,  water: 0,   milk: 0,   foam: 0,  cup: "demi" },
    lungo:      { name: "Lungo",       desc: "Longer, gentler shot",   coffee: 110, water: 0,   milk: 0,   foam: 0,  cup: "cup" },
    americano:  { name: "Americano",   desc: "Espresso + hot water",   coffee: 40,  water: 120, milk: 0,   foam: 0,  cup: "cup" },
    cappuccino: { name: "Cappuccino",  desc: "Equal milk & foam",      coffee: 40,  water: 0,   milk: 70,  foam: 60, cup: "cup" },
    latte:      { name: "Latte",       desc: "Silky & milky",          coffee: 40,  water: 0,   milk: 170, foam: 20, cup: "glass" },
    flatwhite:  { name: "Flat White",  desc: "Velvety, coffee-forward", coffee: 60, water: 0,   milk: 100, foam: 10, cup: "cup" },
    macchiato:  { name: "Macchiato",   desc: "Espresso, dash of foam", coffee: 40,  water: 0,   milk: 0,   foam: 25, cup: "demi" },
    iced:       { name: "Iced Latte",  desc: "Over ice, chilled milk", coffee: 40,  water: 0,   milk: 150, foam: 0,  cup: "glass", ice: true }
  };
  const ALIASES = [ // longest first so "iced latte" wins over "latte"
    ["iced latte", "iced"], ["ice latte", "iced"], ["iced coffee", "iced"], ["flat white", "flatwhite"],
    ["cappuccino", "cappuccino"], ["cappucino", "cappuccino"], ["capuccino", "cappuccino"], ["cappachino", "cappuccino"], ["cappuccino", "cappuccino"],
    ["americano", "americano"], ["macchiato", "macchiato"], ["espresso", "espresso"], ["lungo", "lungo"], ["latte", "latte"], ["iced", "iced"]
  ];
  const SIZES = { S: { label: "Small", mult: 0.75 }, M: { label: "Medium", mult: 1 }, L: { label: "Large", mult: 1.3 } };
  const STRENGTH = ["Mild", "Soft", "Balanced", "Bold", "Intense"];
  const CUP_CAP = { demi: 90, cup: 240, glass: 340 };
  const COLORS = { coffee: "#3b1f12", crema: "#b9773f", milk: "#efe3d2", latte: "#c9a07a", foam: "#fbf6ef", water: "#5a321e" };

  // Curated "backend" recipe collection (simulated). Some need flavours that are not fitted.
  const CURATED = [
    { id: "R-011", name: "Golden Hour Latte",   drink: "latte",      pod: "crema",   size: "M", strength: 3, doses: { vanilla: 8, caramel: 4 },    desc: "Vanilla with a warm caramel finish", tags: ["sweet", "cosy"] },
    { id: "R-014", name: "Roasted Silk",        drink: "flatwhite",  pod: "qualita", size: "M", strength: 4, doses: { hazelnut: 7, vanilla: 2 },   desc: "Nutty, soft and coffee-led", tags: ["nutty"] },
    { id: "R-019", name: "Light Vanilla Cappuccino", drink: "cappuccino", pod: "qualita", size: "M", strength: 3, doses: { vanilla: 4 }, desc: "Just a hint of sweetness", tags: ["light"] },
    { id: "R-023", name: "Salted Caramel Iced", drink: "iced",       pod: "crema",   size: "L", strength: 4, doses: { caramel: 10, vanilla: 2 },   desc: "Chilled, sweet, summery", tags: ["cold", "sweet"] },
    { id: "R-031", name: "Cardamom Morning",    drink: "latte",      pod: "crema",   size: "M", strength: 4, doses: { cardamom: 5, cinnamon: 3 },  desc: "Aromatic, gently spiced", tags: ["spiced"] },
    { id: "R-036", name: "Rose Cortado",        drink: "flatwhite",  pod: "qualita", size: "S", strength: 4, doses: { rose: 4 },                   desc: "Floral and delicate", tags: ["floral"] },
    { id: "R-042", name: "Mocha Coco",          drink: "latte",      pod: "crema",   size: "L", strength: 3, doses: { chocolate: 9, coconut: 4 },  desc: "Dessert in a glass", tags: ["dessert", "sweet"] },
    { id: "R-001", name: "Pure Espresso",       drink: "espresso",   pod: "crema",   size: "M", strength: 5, doses: {},                            desc: "Coffee, exactly as it is", tags: ["strong"] }
  ];

  // ------------------------------------------------------------------ helpers
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const total = (doses) => Object.values(doses || {}).reduce((s, n) => s + Number(n || 0), 0);
  const money = (n) => `£${n.toFixed(2)}`;
  const dateIn = (days) => { const d = new Date(); d.setDate(d.getDate() + Math.round(days)); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
  const cleanDoses = (doses) => Object.fromEntries(Object.entries(doses || {}).filter(([, v]) => Number(v) > 0));

  const I = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
    create: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    recipes: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/>',
    supplies: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    tune: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
    nowifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M3 3l18 18"/><circle cx="12" cy="19" r="1"/>',
    power: '<path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    therm: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/>',
    pod: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    cass: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.3 4v16M14.7 4v16"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M4 4v4h4M20 20v-4h-4"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7z"/>'
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n] || ""}</svg>`;

  // -------------------------------------------------------------------- state
  function seed() {
    const now = Date.now();
    return {
      machine: { connected: true, power: "ready", water: 820, descaleIn: 14, name: "Componi · Kitchen", lastSync: now },
      cassette: "classics",
      inventory: { vanilla: 34, caramel: 22, hazelnut: 51 },
      pods: { crema: 9, qualita: 14 },
      oneTap: true,
      recipes: [
        { id: "u-1", name: "Weekday Vanilla Latte", drink: "latte", pod: "crema", size: "M", strength: 3, doses: { vanilla: 8 }, created: now - 864e6 },
        { id: "u-2", name: "Caramel Flat White", drink: "flatwhite", pod: "qualita", size: "M", strength: 4, doses: { caramel: 6, vanilla: 2 }, created: now - 432e6 }
      ],
      history: [],
      last: { name: "Weekday Vanilla Latte", drink: "latte", pod: "crema", size: "M", strength: 3, doses: { vanilla: 8 }, recipeId: "u-1" },
      draft: { drink: "latte", pod: "crema", size: "M", strength: 3, doses: { vanilla: 6 } },
      subscription: null,
      orders: [],
      profile: { feedback: [] }
    };
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (!d || !ASSORTMENTS[d.cassette]) return seed();
      const base = seed();
      return { ...base, ...d, machine: { ...base.machine, ...d.machine }, draft: { ...base.draft, ...d.draft } };
    } catch { return seed(); }
  }
  let S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage unavailable */ } };

  // ---------------------------------------------------------------- tracking
  // Thin wrapper around tracking.js; analytics must never break the app.
  const track = (name, props = {}) => { try { window.ComponiTrack?.(name, props); } catch { /* ignore */ } };
  const trackText = (s) => window.ComponiTrack?.text?.(s);
  function specProps(s) {
    const v = volumes(s), d = cleanDoses(s.doses);
    return { drink: s.drink, size: s.size, strength: s.strength, pod: s.pod, total_ml: v.total, syrup_ml: total(d), flavours: d, flavour_count: Object.keys(d).length, recipe_id: s.recipeId || s.curatedId || null, recipe_name: s.name || null };
  }
  function specChanges(a, b) {
    const out = {};
    for (const k of ["drink", "size", "strength", "pod"]) if (a[k] !== b[k]) out[k] = [a[k], b[k]];
    const fl = new Set([...Object.keys(cleanDoses(a.doses)), ...Object.keys(cleanDoses(b.doses))]);
    fl.forEach((f) => { const x = a.doses?.[f] || 0, y = b.doses?.[f] || 0; if (x !== y) out[f] = [x, y]; });
    return out;
  }

  let route = "home";
  let layer = null;            // { kind, ...data }
  let brewing = null;          // active brew session
  let countdown = null;        // pending one-tap brew
  let recipeTab = "For you";
  let recipeQuery = "";
  let aiCandidates = null;     // prompt-to-recipe results
  let aiPrompt = "";
  let orderPod = "crema";
  let orderPacks = 2;
  let subCadence = 4;
  let voice = { status: "idle", text: "", intent: null, reply: "" };
  let recognizer = null;
  let toastT = null;

  // ------------------------------------------------------------- domain logic
  const fitted = () => ASSORTMENTS[S.cassette].flavours;
  function volumes(spec) {
    const d = DRINKS[spec.drink] || DRINKS.espresso;
    const m = SIZES[spec.size]?.mult || 1;
    const milky = d.milk + d.foam > 0;
    const coffee = Math.round(d.coffee * (milky ? 1 : m));
    const v = { coffee, water: Math.round(d.water * m), milk: Math.round(d.milk * m), foam: Math.round(d.foam * m), syrup: total(spec.doses) };
    v.total = v.coffee + v.water + v.milk + v.foam + v.syrup;
    return v;
  }
  function specName(spec) {
    if (spec.name) return spec.name;
    const fl = Object.keys(cleanDoses(spec.doses)).map((f) => FLAVOURS[f]?.name).filter(Boolean);
    return `${fl.length ? fl.join(" & ") + " " : ""}${DRINKS[spec.drink].name}`;
  }
  // Returns a list of blocking problems for a recipe/spec. Machine state included when asked.
  function problems(spec, { machine = true } = {}) {
    const out = [];
    for (const [f, ml] of Object.entries(cleanDoses(spec.doses))) {
      if (!FLAVOURS[f]) continue;
      if (!fitted().includes(f)) {
        const where = Object.values(ASSORTMENTS).find((a) => a.flavours.includes(f));
        out.push({ code: "missing", f, text: `${FLAVOURS[f].name} isn't in your fitted cassette${where ? ` (it comes in ${where.name})` : ""}.` });
      } else if ((S.inventory[f] || 0) < ml) out.push({ code: "low", f, text: `${FLAVOURS[f].name} needs ${ml} mL; only ${S.inventory[f] || 0} mL left.` });
      if (ml > MAX_FLAVOUR) out.push({ code: "dose", text: `${FLAVOURS[f].name} is above the ${MAX_FLAVOUR} mL limit.` });
    }
    if (total(spec.doses) > MAX_TOTAL) out.push({ code: "dose", text: `Total syrup is above ${MAX_TOTAL} mL.` });
    if (machine) {
      if (!S.machine.connected) out.push({ code: "offline", text: "Your machine is offline." });
      if ((S.pods[spec.pod] || 0) < 1) out.push({ code: "pods", text: `No ${PODS[spec.pod].name} pods left.` });
      const need = volumes(spec).water + volumes(spec).coffee;
      if (S.machine.water < need) out.push({ code: "water", text: "Not enough water in the tank." });
    }
    return out;
  }
  // Simple usage forecast: recent history if enough data, otherwise a labelled baseline.
  function usageRates() {
    const since = Date.now() - 14 * 864e5;
    const recent = S.history.filter((h) => h.t > since);
    const baseline = { vanilla: 5.5, caramel: 3.2, hazelnut: 1.1, cardamom: 2.5, cinnamon: 2, rose: 1, chocolate: 4, coconut: 2 };
    if (recent.length < 5) return { rates: baseline, pods: 1.6, lowData: true, n: recent.length };
    const days = Math.max(1, (Date.now() - Math.min(...recent.map((h) => h.t))) / 864e5);
    const rates = {};
    for (const f of Object.keys(FLAVOURS)) rates[f] = recent.reduce((s, h) => s + (h.doses[f] || 0), 0) / days || 0.3;
    return { rates, pods: recent.length / days, lowData: false, n: recent.length };
  }
  function forecast(f) {
    const { rates } = usageRates();
    const r = rates[f] || 0.3;
    const d = (S.inventory[f] || 0) / r;
    return { days: d, lo: Math.max(0, Math.floor(d * 0.75)), hi: Math.ceil(d * 1.3) };
  }

  // -------------------------------------------------------------- illustration
  let clipN = 0;
  // Tall glass (latte, iced): layers are visible through the glass.
  function cupSVG(spec, { fill = 1, steam = false, cls = "art" } = {}) {
    const d = DRINKS[spec.drink] || DRINKS.latte;
    const v = volumes(spec);
    const id = `c${++clipN}`;
    const body = "M30 10 L90 10 L85 126 Q84 133 77 133 L43 133 Q36 133 35 126 Z";
    const top = 10, bottom = 133, H = bottom - top;
    const layers = [];
    if (v.syrup) layers.push([v.syrup, mixColor(spec.doses)]);
    if (v.milk) layers.push([v.milk, d.ice ? COLORS.milk : COLORS.latte]);
    if (v.water) layers.push([v.water, COLORS.water]);
    layers.push([v.coffee, COLORS.coffee]);
    if (v.foam) layers.push([v.foam, COLORS.foam]);
    const level = Math.min(1, v.total / CUP_CAP.glass) * clamp(fill, 0, 1);
    const scale = (H * level) / Math.max(1, layers.reduce((s, l) => s + l[0], 0));
    let y = bottom;
    const rects = layers.map(([ml, c]) => { const h = ml * scale; y -= h; return `<rect x="0" y="${y.toFixed(1)}" width="140" height="${(h + 0.6).toFixed(1)}" fill="${c}"/>`; }).join("");
    const surf = bottom - H * level;
    const ice = d.ice && fill > 0.2 ? `<g opacity=".55" fill="#fff"><rect x="44" y="${(surf + 6).toFixed(0)}" width="16" height="16" rx="3" transform="rotate(12 52 ${surf + 14})"/><rect x="64" y="${(surf + 16).toFixed(0)}" width="14" height="14" rx="3" transform="rotate(-10 71 ${surf + 23})"/></g>` : "";
    const steamG = steam && !d.ice ? `<g class="steam" fill="none" stroke="rgba(120,90,70,.35)" stroke-width="2.5" stroke-linecap="round"><path d="M48 ${top + 4} q-6 -8 0 -16"/><path d="M60 ${top + 6} q-6 -8 0 -16"/><path d="M72 ${top + 4} q-6 -8 0 -16"/></g>` : "";
    return `<svg class="${cls}" viewBox="0 0 120 140" role="img" aria-label="${esc(specName(spec))} illustration">
      <defs><clipPath id="${id}"><path d="${body}"/></clipPath>
      <linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient></defs>
      <path d="${body}" fill="rgba(60,40,30,.04)"/>
      <g clip-path="url(#${id})">${rects}${ice}</g>
      <path d="${body}" fill="url(#${id}g)" stroke="rgba(60,40,30,.28)" stroke-width="1.3"/>${steamG}
    </svg>`;
  }
  // For opaque cups we only show the surface, so draw an ellipse "top" with the top layer colour.
  function cupTopSVG(spec, opts = {}) {
    const d = DRINKS[spec.drink] || DRINKS.espresso;
    if (d.cup === "glass") return cupSVG(spec, opts);
    const v = volumes(spec);
    const fill = clamp(opts.fill ?? 1, 0, 1);
    const id = `t${++clipN}`;
    const g = d.cup === "demi"
      ? { body: "M36 70 L84 70 L80 112 Q78 122 68 122 L52 122 Q42 122 40 112 Z", cx: 60, cy: 72, rx: 23, handle: "M83 80 Q98 80 96 94 Q94 104 80 104", saucer: [60, 126, 40, 6] }
      : { body: "M18 46 L102 46 L96 112 Q93 126 80 126 L40 126 Q27 126 24 112 Z", cx: 60, cy: 48, rx: 41, handle: "M100 60 Q118 60 116 80 Q114 98 96 98", saucer: [60, 130, 54, 7] };
    const surface = v.foam ? COLORS.foam : v.milk ? COLORS.latte : COLORS.crema;
    const depth = (1 - fill) * 30;
    const syr = mixColor(spec.doses);
    const art = v.foam && fill > 0.95 ? `<path d="M${g.cx - 10} ${g.cy + 1} q10 -8 20 0 q-10 8 -20 0z" fill="${COLORS.latte}" opacity=".8"/><circle cx="${g.cx}" cy="${g.cy + 1}" r="2.5" fill="${COLORS.latte}"/>` : "";
    const ring = v.syrup && fill > 0.4 ? `<ellipse cx="${g.cx}" cy="${g.cy + 2 + depth * 0.4}" rx="${g.rx * 0.98}" ry="4" fill="none" stroke="${syr}" stroke-width="2" opacity=".9"/>` : "";
    const steamG = opts.steam ? `<g class="steam" fill="none" stroke="rgba(120,90,70,.35)" stroke-width="2.5" stroke-linecap="round"><path d="M48 ${g.cy - 10} q-6 -8 0 -16 q6 -8 0 -16"/><path d="M60 ${g.cy - 8} q-6 -8 0 -16 q6 -8 0 -16"/><path d="M72 ${g.cy - 10} q-6 -8 0 -16 q6 -8 0 -16"/></g>` : "";
    return `<svg class="${opts.cls || "art"}" viewBox="0 0 120 140" role="img" aria-label="${esc(specName(spec))} illustration">
      <defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="#fffaf5"/><stop offset=".55" stop-color="#efe6dd"/><stop offset="1" stop-color="#cdbfb2"/></linearGradient></defs>
      ${steamG}
      <ellipse cx="${g.saucer[0]}" cy="${g.saucer[1]}" rx="${g.saucer[2]}" ry="${g.saucer[3]}" fill="#e6ddd3" stroke="rgba(60,40,30,.1)"/>
      <ellipse cx="${g.saucer[0]}" cy="${g.saucer[1] - 1}" rx="${g.saucer[2] * 0.55}" ry="${g.saucer[3] * 0.5}" fill="#cfc3b7"/>
      <path d="${g.handle}" fill="none" stroke="#ddd2c7" stroke-width="7" stroke-linecap="round"/>
      <path d="${g.body}" fill="url(#${id})" stroke="rgba(60,40,30,.14)" stroke-width="1"/>
      <ellipse cx="${g.cx}" cy="${g.cy}" rx="${g.rx + 1}" ry="6" fill="#fbf7f2"/>
      <ellipse cx="${g.cx}" cy="${g.cy + 1}" rx="${g.rx - 2}" ry="4.6" fill="#3a2418"/>
      ${fill > 0.05 ? `<ellipse cx="${g.cx}" cy="${g.cy + 1 + depth * 0.12}" rx="${(g.rx - 2) * (0.75 + 0.25 * fill)}" ry="${4.2 * (0.75 + 0.25 * fill)}" fill="${surface}"/>` : ""}
      ${ring}${art}
    </svg>`;
  }
  const drinkArt = (spec, opts) => cupTopSVG(spec, opts);
  function mixColor(doses) {
    const e = Object.entries(cleanDoses(doses));
    if (!e.length) return COLORS.crema;
    const t = total(doses);
    const rgb = e.reduce((acc, [f, ml]) => { const h = FLAVOURS[f]?.color || "#999"; const n = parseInt(h.slice(1), 16); const w = ml / t; acc[0] += (n >> 16) * w; acc[1] += ((n >> 8) & 255) * w; acc[2] += (n & 255) * w; return acc; }, [0, 0, 0]);
    return `rgb(${rgb.map(Math.round).join(",")})`;
  }
  function machineArt(on) {
    return `<svg class="m-art" viewBox="0 0 64 72" aria-hidden="true">
      <rect x="10" y="4" width="44" height="58" rx="10" fill="#2a2522"/>
      <rect x="14" y="8" width="36" height="10" rx="4" fill="#3a2a22"/>
      <rect x="18" y="10" width="28" height="6" rx="2" fill="${on ? "#d9a066" : "#5b4f49"}" opacity=".9"/>
      <rect x="22" y="22" width="20" height="8" rx="3" fill="#1a110d"/>
      <circle cx="32" cy="26" r="2" fill="${on ? "#3fae6a" : "#d4553f"}"/>
      <rect x="24" y="40" width="16" height="14" rx="3" fill="#f3ece5"/>
      <rect x="6" y="62" width="52" height="6" rx="3" fill="#1c1917"/>
    </svg>`;
  }

  // ------------------------------------------------------------------ screens
  function greeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }
  function topBar() {
    return `<div class="top"><div class="brand"><small>Lavazza</small><strong>Componi</strong></div><span class="demo-pill" title="All machine, AI and order actions are simulated">Concept MVP · simulated</span></div>`;
  }

  function machineCard() {
    const m = S.machine;
    const waterPct = Math.round((m.water / TANK_ML) * 100);
    const connecting = layer?.kind === "connect";
    let statusTxt, dotCls;
    if (!m.connected) { statusTxt = connecting ? "Connecting…" : "Offline"; dotCls = connecting ? "warn" : "bad"; }
    else if (m.power === "standby") { statusTxt = "Connected · Standby"; dotCls = "warn"; }
    else if (m.power === "heating") { statusTxt = "Connected · Heating…"; dotCls = "warn"; }
    else if (brewing && !brewing.done) { statusTxt = "Brewing…"; dotCls = "warn"; }
    else { statusTxt = "Connected · Ready to brew"; dotCls = ""; }
    const totalPods = S.pods.crema + S.pods.qualita;
    const lowFl = fitted().filter((f) => (S.inventory[f] || 0) < 15);
    const alerts = [];
    if (!m.connected) alerts.push(`<div class="m-alert"><span>Can't reach your Componi. Brewing is paused.</span><button class="btn small light" data-action="connect">Reconnect</button></div>`);
    else {
      if (waterPct < 20) alerts.push(`<div class="m-alert"><span>Water tank is low (${waterPct}%).</span><button class="btn small light" data-action="refill">I've refilled it</button></div>`);
      if (lowFl.length) alerts.push(`<div class="m-alert info"><span>${lowFl.map((f) => FLAVOURS[f].name).join(", ")} running low.</span><button class="btn small" data-action="nav" data-route="supplies">View</button></div>`);
    }
    return `<section class="glass machine ${m.connected ? "" : "off"}" aria-label="Machine status">
      <div class="m-row">
        ${machineArt(m.connected && m.power !== "standby")}
        <div class="m-title"><h2>${esc(m.name)}</h2><div class="status"><span class="dot ${dotCls}"></span>${statusTxt}</div>
          <div class="dim" style="margin-top:2px">${m.connected ? `Wi-Fi · synced ${syncAgo()}` : "Last seen " + syncAgo()}</div></div>
        <button class="icon-btn ${m.connected && m.power === "ready" ? "on" : ""}" data-action="power" aria-label="${m.power === "standby" ? "Wake machine" : "Put machine in standby"}" ${m.connected ? "" : "disabled"}>${ic("power")}</button>
      </div>
      <div class="stats">
        <div class="stat"><small>${ic("drop")}Water</small><b>${waterPct}% · ${m.water} mL</b><div class="bar ${waterPct < 20 ? "low" : ""}"><i style="width:${waterPct}%"></i></div></div>
        <div class="stat"><small>${ic("therm")}Boiler</small><b>${!m.connected ? "—" : m.power === "ready" ? "92 °C · ready" : m.power === "heating" ? "Heating…" : "Standby"}</b></div>
        <div class="stat"><small>${ic("cass")}Cassette</small><b>${ASSORTMENTS[S.cassette].name}</b></div>
        <div class="stat"><small>${ic("pod")}Pods</small><b>${totalPods} left</b></div>
      </div>
      ${alerts.join("")}
      <div class="m-actions">
        <button class="btn small ghost" data-action="toggle-conn">${ic(m.connected ? "nowifi" : "wifi")}${m.connected ? "Simulate disconnect" : "Connect"}</button>
        <span class="dim" style="align-self:center">Descale in ${m.descaleIn} days</span>
      </div>
    </section>`;
  }
  function syncAgo() { const s = Math.round((Date.now() - S.machine.lastSync) / 1000); return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; }

  function drinkTile(key) {
    const d = DRINKS[key];
    const spec = { drink: key, pod: "crema", size: "M", strength: 3, doses: {} };
    const v = volumes(spec);
    return `<div class="tile-wrap"><button class="tile" data-action="quick" data-drink="${key}" aria-label="${S.machine.connected ? (S.oneTap ? "Brew" : "Open") : "Machine offline — reconnect to brew"} ${d.name}, ${v.total} mL">
        <span class="glow"></span>${S.oneTap ? `<span class="bolt">${ic("bolt")}1-TAP</span>` : ""}${drinkArt(spec)}
        <h3>${d.name}</h3><p>${d.desc}</p><p class="vol">${v.total} mL</p></button>
      <button class="tune" data-action="customise" data-drink="${key}" aria-label="Customise ${d.name}">${ic("tune")}</button></div>`;
  }

  function homeScreen() {
    const last = S.last;
    const lastProblems = last ? problems(last, { machine: false }) : [];
    const hour = new Date().getHours();
    const sug = suggestion(hour);
    return `${topBar()}
      <h1>${greeting()}</h1><p class="lead">What are we brewing?</p>
      <div class="sec">${machineCard()}</div>
      ${last ? `<div class="sec"><div class="hero">${drinkArt(last, { steam: true })}<div class="txt"><div class="kicker">${ic("refresh")}Brew again</div><h2>${esc(specName(last))}</h2>
        <p>${specName(last) === DRINKS[last.drink].name ? "" : DRINKS[last.drink].name + " · "}${SIZES[last.size].label} · ${STRENGTH[last.strength - 1]}${total(last.doses) ? ` · ${total(last.doses)} mL syrup` : ""}</p>
        ${lastProblems.length ? `<p style="color:var(--bad)">${esc(lastProblems[0].text)}</p>` : `<button class="btn primary" data-action="brew-last">${ic("bolt")}Brew now</button>`}</div></div></div>` : ""}
      <div class="sec"><div class="sec-head"><h2>Instant drinks</h2>
        <div class="mode"><span id="otl">One-tap</span><button class="switch" role="switch" aria-checked="${S.oneTap}" aria-labelledby="otl" data-action="toggle-onetap"></button></div></div>
        <p class="dim" style="margin:-4px 0 12px">${S.oneTap ? `Tap to brew with defaults — you get ${COUNTDOWN_S} s to undo. Use the sliders icon to customise.` : "Tap a drink to review it before brewing."}</p>
        <div class="grid drinks">${Object.keys(DRINKS).map(drinkTile).join("")}</div></div>
      <div class="sec"><div class="sec-head"><h2>Your favourites</h2><button class="link" data-action="nav" data-route="recipes">See all</button></div>
        <div class="fav-row">${S.recipes.length ? S.recipes.map(favCard).join("") : `<p class="dim">Save a drink from Create to see it here.</p>`}
        <button class="fav" data-action="nav" data-route="create" style="display:grid;place-items:center;text-align:center;border-style:dashed"><div><div style="font-size:28px">+</div><h3>New recipe</h3></div></button></div></div>
      <div class="sec"><div class="suggest plum">${`<div class="ai-badge">${ic("spark")}</div>`}<div class="grow" style="flex:1">
        <div class="kicker">Suggested for you · simulated AI</div><h3 style="margin-top:4px">${esc(sug.title)}</h3><p>${esc(sug.why)}</p>
        <div class="row"><button class="btn small light" data-action="brew-spec" data-spec='${esc(JSON.stringify(sug.spec))}'>Brew it</button><button class="btn small" data-action="edit-spec" data-spec='${esc(JSON.stringify(sug.spec))}'>Tweak</button></div></div></div></div>
      <div class="sec"><div class="sec-head"><h2>Supplies</h2><button class="link" data-action="nav" data-route="supplies">Manage</button></div>
        <div class="snap"><div class="card" style="padding:14px"><div class="dim">Flavour cassette</div><div class="mini-gauge" style="margin-top:8px">${fitted().map((f) => `<span title="${FLAVOURS[f].name}"><i style="height:${(S.inventory[f] / CASSETTE_ML) * 100}%;background:${FLAVOURS[f].color}"></i></span>`).join("")}</div>
          <div class="dim" style="margin-top:6px">${fitted().map((f) => `${FLAVOURS[f].name.slice(0, 4)} ${S.inventory[f]}`).join(" · ")} mL</div></div>
          <div class="card" style="padding:14px"><div class="dim">Coffee pods</div><b style="font-size:26px;display:block;margin-top:6px">${S.pods.crema + S.pods.qualita}</b><div class="dim">≈ ${Math.round((S.pods.crema + S.pods.qualita) / usageRates().pods)} days at your pace</div>
          ${S.subscription ? `<div class="tag ok" style="margin-top:8px">${ic("truck")}Next box ${S.subscription.next}</div>` : `<button class="btn small" style="margin-top:8px" data-action="nav" data-route="supplies">Reorder</button>`}</div></div></div>`;
  }
  function favCard(r) {
    const p = problems(r, { machine: false });
    return `<div class="fav">${drinkArt(r)}<h3>${esc(r.name)}</h3><p>${DRINKS[r.drink].name} · ${total(r.doses)} mL syrup</p>
      ${p.length ? `<span class="tag miss">${esc(p[0].code === "missing" ? FLAVOURS[p[0].f].name + " not fitted" : "Low syrup")}</span>` : `<button class="btn small primary" data-action="brew-recipe" data-id="${r.id}">${ic("bolt")}Brew</button>`}</div>`;
  }
  function suggestion(hour) {
    const ready = CURATED.filter((c) => !problems(c, { machine: false }).length && c.drink !== "espresso");
    if (hour >= 14 && hour < 18) { const c = ready.find((x) => x.drink === "iced") || ready[0]; return { title: c.name, why: `An afternoon pick using flavours you already have fitted. Based on curated recipe ${c.id}.`, spec: c }; }
    if (hour < 11) return { title: "Your usual weekday latte — a touch lighter", why: "You've rated recent lattes “too sweet” twice in this demo profile, so this uses 6 mL vanilla instead of 8 mL.", spec: { name: "Lighter Vanilla Latte", drink: "latte", pod: "crema", size: "M", strength: 3, doses: { vanilla: 6 } } };
    const c = ready.find((x) => x.drink === "flatwhite") || ready[0];
    return { title: c.name, why: `Matches flavours left in your cassette and uses ${Object.keys(c.doses).map((f) => FLAVOURS[f].name).join(" & ")} before they go stale.`, spec: c };
  }

  // ---- Create
  function createScreen() {
    const d = S.draft;
    const v = volumes(d);
    const probs = problems(d, { machine: false });
    return `${topBar()}<h1>Create</h1><p class="lead">Build your cup — every flavour is independent.</p>
      <div class="sec ask plum"><div class="kicker">${ic("spark")}Ask Componi · simulated AI</div>
        <p class="muted" style="font-size:14px;margin-top:6px">Describe a drink and get a recipe that fits your fitted cassette.</p>
        <form class="ask-input" data-form="ai"><input class="input" name="q" placeholder="e.g. cosy and sweet, but not too sweet" value="${esc(aiPrompt)}" aria-label="Describe your drink"><button class="btn primary" type="submit" aria-label="Generate">${ic("send")}</button></form>
        <div class="chips" style="margin-top:10px">${["Something cosy", "Iced & sweet", "Nutty, not sweet", "Spiced chai-like", "Strong wake-up"].map((t) => `<button class="chip" data-action="ai-example" data-t="${t}">${t}</button>`).join("")}</div>
        ${aiCandidates ? `<div class="candidates">${aiCandidates.map((c, i) => `<div class="cand">${drinkArt(c.spec)}<div class="txt"><h3>${esc(c.spec.name)}</h3><p>${esc(c.why)}</p>
          <div class="tags" style="margin:6px 0 0">${doseTags(c.spec)}${c.blocked ? `<span class="tag miss">${esc(c.blocked)}</span>` : ""}</div></div>
          ${c.blocked ? "" : `<button class="btn small light" data-action="ai-use" data-i="${i}">Use</button>`}</div>`).join("")}</div>` : ""}
      </div>
      <div class="sec preview">${drinkArt(d, { steam: true })}<div class="sum"><b>${esc(specName(d))}</b><span class="dim">${v.total} mL · ${SIZES[d.size].label} · ${STRENGTH[d.strength - 1]}</span>
        <div class="legend" id="legend">${legend(d)}</div></div></div>
      <div class="field-label"><span>Base drink</span><span>${DRINKS[d.drink].desc}</span></div>
      <div class="chips">${Object.entries(DRINKS).map(([k, x]) => `<button class="chip" aria-pressed="${d.drink === k}" data-action="c-drink" data-v="${k}">${x.name}</button>`).join("")}</div>
      <div class="field-label"><span>Coffee pod</span><span>Lavazza A Modo Mio</span></div>
      <div class="seg">${Object.entries(PODS).map(([k, p]) => `<button aria-pressed="${d.pod === k}" data-action="c-pod" data-v="${k}">${p.name}<small>${p.note} · ${S.pods[k]} left</small></button>`).join("")}</div>
      <div class="field-label"><span>Size</span><span>${v.total} mL</span></div>
      <div class="seg">${Object.entries(SIZES).map(([k, s]) => `<button aria-pressed="${d.size === k}" data-action="c-size" data-v="${k}">${s.label}</button>`).join("")}</div>
      <div class="field-label"><span>Strength</span><span>${STRENGTH[d.strength - 1]}</span></div>
      <div class="strength" role="group" aria-label="Strength">${STRENGTH.map((s, i) => `<button class="${i < d.strength ? "on" : ""}" data-action="c-strength" data-v="${i + 1}" aria-label="${s}" aria-pressed="${d.strength === i + 1}"></button>`).join("")}</div>
      <div class="field-label"><span>Flavours · ${ASSORTMENTS[S.cassette].name}</span><span id="ttl">${total(d.doses)} / ${MAX_TOTAL} mL</span></div>
      ${fitted().map((f) => slider(f, d.doses[f] || 0)).join("")}
      <div id="cprobs">${probsHTML(probs)}</div>
      <div class="sticky-cta"><button class="btn" data-action="c-save">${ic("star")}Save</button><button class="btn primary" data-action="c-brew" ${probs.length ? "disabled" : ""}>${ic("bolt")}Brew</button></div>
      <p class="dim" style="text-align:center;margin-top:12px">Set all flavours to 0 mL for a plain coffee. <button class="link" style="color:var(--amber)" data-action="c-reset">Reset</button></p>`;
  }
  function legend(d) {
    const v = volumes(d);
    const items = [["Coffee", v.coffee + v.water, COLORS.coffee], ["Milk", v.milk, COLORS.latte], ["Foam", v.foam, COLORS.foam]]
      .concat(Object.entries(cleanDoses(d.doses)).map(([f, ml]) => [FLAVOURS[f].name, ml, FLAVOURS[f].color]));
    return items.filter((x) => x[1] > 0).map(([n, ml, c]) => `<span><i style="background:${c}"></i>${n} ${ml} mL</span>`).join("");
  }
  function slider(f, ml) {
    const F = FLAVOURS[f];
    const left = S.inventory[f] || 0;
    return `<div class="slider"><div class="slider-head"><div class="nm"><span class="sw" style="background:${F.color}"></span><div><h3>${F.name}</h3><small>${F.note} · ${left} mL in cassette</small></div></div>
      <div class="ml"><input type="number" inputmode="numeric" min="0" max="${MAX_FLAVOUR}" value="${ml}" data-dose="${f}" aria-label="${F.name} millilitres"><span>mL</span></div></div>
      <div class="track"><button class="step" data-action="c-step" data-f="${f}" data-d="-1" aria-label="Less ${F.name}">−</button>
        <div class="range" style="--c:${F.color}"><div class="fill" id="fill-${f}" style="width:${(ml / MAX_FLAVOUR) * 100}%"></div><div class="ticks">${"<i></i>".repeat(5)}</div>
        <input type="range" min="0" max="${MAX_FLAVOUR}" step="1" value="${ml}" data-dose="${f}" aria-label="${F.name} dose"></div>
        <button class="step" data-action="c-step" data-f="${f}" data-d="1" aria-label="More ${F.name}">+</button></div></div>`;
  }
  const probsHTML = (p) => p.map((x) => `<div class="notice bad">${esc(x.text)}</div>`).join("");
  function doseTags(spec) {
    const e = Object.entries(cleanDoses(spec.doses));
    return e.length ? e.map(([f, ml]) => `<span class="tag"><i style="background:${FLAVOURS[f].color}"></i>${FLAVOURS[f].name} ${ml} mL</span>`).join("") : `<span class="tag">No syrup</span>`;
  }
  function setDose(f, ml, { live = false } = {}) {
    const d = S.draft;
    let n = clamp(Math.round(Number(ml) || 0), 0, MAX_FLAVOUR);
    const others = total(d.doses) - (d.doses[f] || 0);
    if (others + n > MAX_TOTAL) { n = Math.max(0, MAX_TOTAL - others); toast(`Total syrup is capped at ${MAX_TOTAL} mL per cup.`); }
    d.doses[f] = n;
    save();
    if (!live) return render();
    // Partial update keeps slider focus while dragging.
    const fill = $(`#fill-${f}`); if (fill) fill.style.width = `${(n / MAX_FLAVOUR) * 100}%`;
    document.querySelectorAll(`[data-dose="${f}"]`).forEach((el) => { if (el !== document.activeElement) el.value = n; });
    const pv = $(".preview"); if (pv) { const v = volumes(d); pv.innerHTML = `${drinkArt(d, { steam: true })}<div class="sum"><b>${esc(specName(d))}</b><span class="dim">${v.total} mL · ${SIZES[d.size].label} · ${STRENGTH[d.strength - 1]}</span><div class="legend">${legend(d)}</div></div>`; }
    const ttl = $("#ttl"); if (ttl) ttl.textContent = `${total(d.doses)} / ${MAX_TOTAL} mL`;
    const pr = problems(d, { machine: false });
    const cp = $("#cprobs"); if (cp) cp.innerHTML = probsHTML(pr);
    const b = $('[data-action="c-brew"]'); if (b) b.disabled = pr.length > 0;
  }

  // ---- AI (simulated) prompt-to-recipe
  function generate(q) {
    const t = q.toLowerCase();
    const rules = [
      [/cosy|cozy|warm|winter|comfort|autumn/, { name: "Fireside Latte", drink: "latte", size: "M", strength: 3, doses: { caramel: 6, vanilla: 3 } }, "Caramel-led warmth with vanilla to round it."],
      [/nut|hazel/, { name: "Roasted Silk", drink: "flatwhite", size: "M", strength: 4, doses: { hazelnut: 7 } }, "Hazelnut in a coffee-forward flat white."],
      [/not (too )?sweet|less sweet|light|subtle|hint/, { name: "Whisper Vanilla Cappuccino", drink: "cappuccino", size: "M", strength: 3, doses: { vanilla: 3 } }, "Only 3 mL so sweetness stays in the background."],
      [/ice|cold|summer|chill/, { name: "Salted Caramel Iced", drink: "iced", size: "L", strength: 4, doses: { caramel: 10, vanilla: 2 } }, "Over ice; a bigger dose survives the dilution."],
      [/spice|chai|cardamom|cinnamon/, { name: "Cardamom Morning", drink: "latte", size: "M", strength: 4, doses: { cardamom: 5, cinnamon: 3 } }, "Aromatic cardamom with a cinnamon edge."],
      [/choc|dessert|treat|mocha/, { name: "Mocha Coco", drink: "latte", size: "L", strength: 3, doses: { chocolate: 9, coconut: 4 } }, "Chocolate and coconut, dessert-style."],
      [/strong|wake|energy|intense|kick/, { name: "Wake-up Americano", drink: "americano", size: "M", strength: 5, doses: {} }, "Intense pod, no syrup — maximum coffee."]
    ];
    const hits = rules.filter(([re]) => re.test(t));
    const pick = (hits.length ? hits : [rules[0]]).slice(0, 2);
    const out = pick.map(([, spec, why]) => {
      const s = { pod: "crema", ...copy(spec) };
      const p = problems(s, { machine: false }).find((x) => x.code === "missing");
      return { spec: s, why, blocked: p ? `Needs ${FLAVOURS[p.f].name} — not fitted` : null };
    });
    // If the best match isn't brewable, add the closest alternative that uses fitted flavours.
    if (out.every((c) => c.blocked)) {
      const fl = fitted().filter((f) => (S.inventory[f] || 0) >= 4).slice(0, 2);
      const alt = { name: `${fl.map((f) => FLAVOURS[f].name).join(" & ")} Latte`, drink: "latte", pod: "crema", size: "M", strength: 3, doses: Object.fromEntries(fl.map((f, i) => [f, i ? 3 : 6])) };
      out.push({ spec: alt, why: "Closest match with flavours you have fitted right now. We never swap flavours silently.", blocked: null });
    }
    return out;
  }

  function trackPrompt(via) {
    track("ai_recipe_prompt", { via, prompt: trackText(aiPrompt), results: (aiCandidates || []).map((c) => c.spec.name), blocked: (aiCandidates || []).filter((c) => c.blocked).length });
  }

  // ---- Recipes
  function recipesScreen() {
    const q = recipeQuery.toLowerCase();
    let list;
    if (recipeTab === "Saved") list = S.recipes.map((r) => ({ ...r, saved: true }));
    else if (recipeTab === "Discover") list = CURATED.filter((c) => problems(c, { machine: false }).some((p) => p.code === "missing"));
    else list = CURATED.filter((c) => !problems(c, { machine: false }).some((p) => p.code === "missing"));
    list = list.filter((r) => !q || `${r.name} ${r.desc || ""} ${DRINKS[r.drink].name} ${Object.keys(r.doses).join(" ")}`.toLowerCase().includes(q));
    return `${topBar()}<h1>Recipes</h1><p class="lead">Curated for your cassette, plus your own.</p>
      <div class="sec seg" role="tablist">${["For you", "Saved", "Discover"].map((t) => `<button role="tab" aria-pressed="${recipeTab === t}" aria-selected="${recipeTab === t}" data-action="r-tab" data-v="${t}">${t}</button>`).join("")}</div>
      <div class="search" style="margin-top:12px">${ic("search")}<input class="input" id="rsearch" placeholder="Search recipes or flavours" value="${esc(recipeQuery)}" aria-label="Search recipes"></div>
      ${recipeTab === "Discover" ? `<div class="notice info" style="margin-bottom:12px">These need flavours from another cassette. Switch assortment in Supplies to brew them.</div>` : ""}
      ${list.length ? list.map(recipeCard).join("") : `<div class="empty">${recipeTab === "Saved" ? "No saved recipes yet. Build one in Create." : "Nothing matches that search."}</div>`}`;
  }
  function recipeCard(r) {
    const p = problems(r, { machine: false });
    return `<article class="recipe">${drinkArt(r)}<div class="txt"><h3>${esc(r.name)}</h3><p>${esc(r.desc || `${DRINKS[r.drink].name} · ${SIZES[r.size].label} · ${STRENGTH[r.strength - 1]}`)}</p>
      <div class="tags">${doseTags(r)}${p.map((x) => `<span class="tag miss">${esc(x.code === "missing" ? FLAVOURS[x.f].name + " not fitted" : x.text)}</span>`).join("")}${!r.saved && !p.length ? `<span class="tag ok">Ready</span>` : ""}</div>
      <div class="row wrap"><button class="btn small primary" data-action="brew-recipe" data-id="${r.id}" ${p.length ? "disabled" : ""}>${ic("bolt")}Brew</button>
        <button class="btn small" data-action="r-edit" data-id="${r.id}">Edit</button>
        ${r.saved ? `<button class="btn small ghost" data-action="r-del" data-id="${r.id}" aria-label="Delete ${esc(r.name)}">${ic("trash")}</button>` : ""}</div></div></article>`;
  }
  const findRecipe = (id) => S.recipes.find((r) => r.id === id) || CURATED.find((r) => r.id === id);

  // ---- Supplies
  function suppliesScreen() {
    const A = ASSORTMENTS[S.cassette];
    const u = usageRates();
    const fc = fitted().map((f) => ({ f, ...forecast(f) }));
    const first = fc.slice().sort((a, b) => a.days - b.days)[0];
    const unused = fc.filter((x) => x.f !== first.f).map((x) => ({ f: x.f, ml: Math.max(0, Math.round((S.inventory[x.f] || 0) - (u.rates[x.f] || 0.3) * first.days)) })).filter((x) => x.ml > 0);
    const podDays = (S.pods.crema + S.pods.qualita) / u.pods;
    return `${topBar()}<h1>Supplies</h1><p class="lead">Cassette, pods and deliveries.</p>
      <section class="sec card"><div class="sec-head" style="margin-bottom:0"><div><h2>${A.name}</h2><span class="dim">${A.sub} · ${CASSETTE_ML} mL per flavour</span></div><span class="tag">Fitted</span></div>
        <div class="cassette" role="img" aria-label="Cassette levels: ${fitted().map((f) => `${FLAVOURS[f].name} ${S.inventory[f]} millilitres`).join(", ")}">
        ${fc.map((x) => `<div class="comp"><div class="tube"><div class="liq" style="height:${((S.inventory[x.f] || 0) / CASSETTE_ML) * 100}%;background:linear-gradient(180deg,${FLAVOURS[x.f].color},color-mix(in srgb,${FLAVOURS[x.f].color} 70%,black))"></div></div>
          <b>${FLAVOURS[x.f].name}</b><small>${S.inventory[x.f]} / ${CASSETTE_ML} mL</small><div class="eta ${x.hi < 10 ? "soon" : ""}">${x.days > 90 ? "90+ days" : `${x.lo}–${x.hi} days`}</div></div>`).join("")}</div>
        <p class="dim" style="text-align:center">${u.lowData ? `Forecast uses a typical-use baseline (only ${u.n} brew${u.n === 1 ? "" : "s"} recorded) — treat as a rough range.` : `Based on your last ${u.n} brews.`}</p>
      </section>
      <section class="sec suggest plum" style="display:block"><div class="kicker">${ic("spark")}Cassette recommendation · simulated AI</div>
        <h3 style="margin:6px 0 4px">Order ${A.name} for around ${dateIn(Math.max(1, first.lo - 2))}</h3>
        <p>${FLAVOURS[first.f].name} is likely to run out first (${first.lo}–${first.hi} days).${unused.length ? ` At that point about ${unused.map((x) => `${x.ml} mL ${FLAVOURS[x.f].name}`).join(" and ")} may still be left — cassettes are replaced whole.` : ""}</p>
        <div class="assort">${Object.entries(ASSORTMENTS).map(([k, a]) => `<button aria-pressed="${S.cassette === k}" data-action="assort" data-v="${k}"><span class="sws">${a.flavours.map((f) => `<i style="background:${FLAVOURS[f].color}"></i>`).join("")}</span><span class="grow" style="flex:1"><b>${a.name}</b><small>${a.flavours.map((f) => FLAVOURS[f].name).join(" · ")}</small></span><span>${money(a.price)}</span></button>`).join("")}</div>
        <div class="row" style="margin-top:12px"><button class="btn small light" data-action="fit-cassette">Simulate fitting a new cassette</button></div>
      </section>
      <section class="sec card"><div class="sec-head"><div><h2>Coffee pods</h2><span class="dim">≈ ${Math.round(podDays)} days left at ${u.pods.toFixed(1)} pods/day</span></div></div>
        <div class="pods">${Object.entries(PODS).map(([k, p]) => `<div class="pod"><span class="ic" style="background:${p.color}">${p.short}</span><div class="grow" style="flex:1"><b>${p.name}</b><div class="dim">${p.note} · ${S.pods[k]} in stock</div></div>
          <button class="btn small ${orderPod === k ? "primary" : ""}" data-action="o-pod" data-v="${k}" aria-pressed="${orderPod === k}">${orderPod === k ? "Selected" : "Select"}</button></div>`).join("")}</div>
        <div class="row" style="margin-top:14px"><div class="grow"><b>${orderPacks} × ${PODS[orderPod].pack} pods</b><div class="dim">${money(PODS[orderPod].price)} per pack · illustrative price</div></div>
          <div class="stepper"><button data-action="o-qty" data-d="-1" aria-label="Fewer packs">−</button><b>${orderPacks}</b><button data-action="o-qty" data-d="1" aria-label="More packs">+</button></div></div>
        <button class="btn big primary" style="margin-top:14px" data-action="o-review">Review order · ${money(orderPacks * PODS[orderPod].price)}</button>
      </section>
      <section class="sec card">${S.subscription ? subActive() : subOffer()}</section>
      ${S.orders.length ? `<section class="sec card"><h2 style="margin-bottom:8px">Orders</h2>${S.orders.slice().reverse().map((o) => `<div class="order"><div><b>${esc(o.what)}</b><div class="dim">${o.date} · ${o.status}</div></div><b>${money(o.price)}</b></div>`).join("")}</section>` : ""}
      <p class="dim" style="text-align:center;margin-top:24px">Demo data only. <button style="color:var(--amber)" data-action="reset">Reset demo</button></p>`;
  }
  function subPrice(c) { return ASSORTMENTS[S.cassette].price * (c === 2 ? 0.5 : 1) + 2 * PODS.crema.price; }
  function subOffer() {
    return `<h2>Componi Box subscription</h2><p class="dim" style="margin-top:4px">A ${ASSORTMENTS[S.cassette].name} cassette + 2 packs of pods, delivered on your schedule. Skip or cancel any time.</p>
      <div class="field-label"><span>Delivery every</span></div>
      <div class="seg">${[2, 4, 6].map((c) => `<button aria-pressed="${subCadence === c}" data-action="s-cad" data-v="${c}">${c} weeks</button>`).join("")}</div>
      <div class="terms"><div><span>Recurring price</span><b>${money(subPrice(subCadence))} / delivery</b></div><div><span>First delivery</span><b>${dateIn(5)}</b></div><div><span>Cancel</span><b>Any time before dispatch</b></div></div>
      <button class="btn big" data-action="s-review">Review subscription</button>`;
  }
  function subActive() {
    const s = S.subscription;
    return `<div class="sec-head"><h2>Componi Box</h2><span class="tag ok">Active</span></div>
      <div class="terms"><div><span>Contents</span><b>${esc(s.what)}</b></div><div><span>Every</span><b>${s.cadence} weeks</b></div><div><span>Next delivery</span><b>${s.next}</b></div><div><span>Price</span><b>${money(s.price)} / delivery</b></div></div>
      <div class="field-label"><span>Change cadence</span></div>
      <div class="seg">${[2, 4, 6].map((c) => `<button aria-pressed="${s.cadence === c}" data-action="s-change" data-v="${c}">${c} weeks</button>`).join("")}</div>
      <button class="btn big danger" style="margin-top:14px" data-action="s-cancel">Cancel subscription</button>`;
  }

  // ------------------------------------------------------------------- layers
  function renderLayer() {
    const el = $("#layer");
    if (!layer) { el.innerHTML = ""; el.dataset.kind = ""; return; }
    const k = layer.kind;
    const close = `<button class="icon-btn" data-action="close" aria-label="Close">${ic("close")}</button>`;
    let body = "", cls = "";
    if (k === "quick") body = quickSheet(close);
    else if (k === "connect") body = connectSheet(close);
    else if (k === "blocked") body = `<div class="sheet-head"><h2>Can't brew yet</h2>${close}</div>${layer.list.map((p) => `<div class="notice bad">${esc(p.text)}</div>`).join("")}
      <div class="row" style="margin-top:16px">${layer.list.some((p) => p.code === "offline") ? `<button class="btn primary grow" data-action="connect">Reconnect machine</button>` : ""}
      ${layer.list.some((p) => p.code === "water") ? `<button class="btn primary grow" data-action="refill">I've refilled the tank</button>` : ""}
      ${layer.list.some((p) => ["missing", "low", "pods"].includes(p.code)) ? `<button class="btn grow" data-action="nav" data-route="supplies">Go to Supplies</button>` : ""}</div>`;
    else if (k === "ai") { cls = "plum"; body = aiSheet(close); }
    else if (k === "save") body = `<div class="sheet-head"><h2>Save recipe</h2>${close}</div><form data-form="save"><input class="input" style="width:100%" name="n" value="${esc(layer.spec.name || specName(layer.spec))}" aria-label="Recipe name" maxlength="40" required>
      <div class="tags" style="margin-top:12px">${doseTags(layer.spec)}</div><button class="btn big primary" style="margin-top:10px" type="submit">Save to favourites</button></form>`;
    else if (k === "order") {
      const p = PODS[orderPod];
      body = `<div class="sheet-head"><h2>Confirm pod order</h2>${close}</div><div class="terms"><div><span>Item</span><b>${orderPacks} × ${p.name} (${p.pack} pods)</b></div><div><span>Delivery</span><b>${dateIn(3)} · standard</b></div><div><span>Delivery address</span><b>Demo address</b></div><div><span>Total</span><b>${money(orderPacks * p.price)}</b></div></div>
        <div class="notice info">This is a one-off order. Simulated — no payment is taken.</div><button class="btn big primary" style="margin-top:14px" data-action="o-confirm">Place order</button>`;
    } else if (k === "sub") {
      body = `<div class="sheet-head"><h2>Confirm subscription</h2>${close}</div><div class="terms"><div><span>Contents</span><b>${ASSORTMENTS[S.cassette].name} + 2 × ${PODS.crema.name}</b></div><div><span>Every</span><b>${subCadence} weeks</b></div><div><span>Recurring price</span><b>${money(subPrice(subCadence))}</b></div><div><span>First delivery</span><b>${dateIn(5)}</b></div><div><span>Cancellation</span><b>Any time; takes effect before next dispatch</b></div></div>
        <div class="notice info">Componi may suggest timing changes, but nothing is ordered without your confirmation. Simulated — no payment is taken.</div><button class="btn big primary" style="margin-top:14px" data-action="s-confirm">Subscribe · ${money(subPrice(subCadence))} every ${subCadence} weeks</button>`;
    } else if (k === "cancel") {
      body = `<div class="sheet-head"><h2>Cancel subscription?</h2>${close}</div><p class="muted">Your delivery scheduled for <b>${S.subscription.next}</b> will not be sent. You can still order pods and cassettes one-off.</p>
        <div class="row" style="margin-top:16px"><button class="btn grow" data-action="close">Keep it</button><button class="btn danger grow" data-action="s-cancel-confirm">Cancel subscription</button></div>`;
    } else if (k === "voice") return renderVoice(el);
    const keepFocus = el.querySelector(".sheet") && layer.kind === el.dataset.kind;
    el.dataset.kind = k;
    el.innerHTML = `<div class="scrim" data-action="close"></div><div class="sheet ${cls}" role="dialog" aria-modal="true" tabindex="-1"><div class="grab"></div>${body}</div>`;
    if (!keepFocus) setTimeout(() => (el.querySelector('[data-form="save"] input') || el.querySelector(".sheet"))?.focus({ preventScroll: true }), 50);
  }
  function quickSheet(close) {
    const s = layer.spec;
    const v = volumes(s);
    const p = problems(s);
    return `<div class="sheet-head"><div><div class="kicker">${ic("bolt")}Quick brew</div><h2 style="margin-top:4px">${esc(specName(s))}</h2><span class="dim">${DRINKS[s.drink].desc}</span></div>${close}</div>
      <div class="hero-art">${drinkArt(s, { steam: true, cls: "hero-art" })}</div>
      <div class="field-label"><span>Size</span><span>${v.total} mL</span></div>
      <div class="seg">${Object.entries(SIZES).map(([k, z]) => `<button aria-pressed="${s.size === k}" data-action="q-size" data-v="${k}">${z.label}</button>`).join("")}</div>
      <div class="field-label"><span>Strength</span><span>${STRENGTH[s.strength - 1]}</span></div>
      <div class="strength">${STRENGTH.map((x, i) => `<button class="${i < s.strength ? "on" : ""}" data-action="q-strength" data-v="${i + 1}" aria-label="${x}" aria-pressed="${s.strength === i + 1}"></button>`).join("")}</div>
      <div class="field-label"><span>Pod</span></div>
      <div class="seg">${Object.entries(PODS).map(([k, x]) => `<button aria-pressed="${s.pod === k}" data-action="q-pod" data-v="${k}">${x.name}</button>`).join("")}</div>
      <div class="field-label"><span>Add a flavour shot</span><span>${SHOT_ML} mL each</span></div>
      <div class="chips wrap">${fitted().map((f) => `<button class="chip" aria-pressed="${(s.doses[f] || 0) > 0}" data-action="q-flavour" data-v="${f}"><span class="sw" style="background:${FLAVOURS[f].color}"></span>${FLAVOURS[f].name}</button>`).join("")}</div>
      ${p.map((x) => `<div class="notice bad">${esc(x.text)}</div>`).join("")}
      <div class="row" style="margin-top:18px"><button class="btn" data-action="q-more">Fine-tune</button><button class="btn primary grow big" style="width:auto" data-action="q-brew" ${p.length && !p.every((x) => x.code === "offline") ? "disabled" : ""}>${ic("bolt")}Brew ${v.total} mL</button></div>`;
  }
  function connectSheet(close) {
    const st = layer.step;
    const steps = ["Searching nearby", "Found Componi · Kitchen", "Pairing securely", "Syncing machine status"];
    return `<div class="sheet-head"><h2>Connect your machine</h2>${close}</div><p class="muted">Keep your phone near the Componi and make sure it's switched on.</p>
      <div class="steps-v">${steps.map((t, i) => `<div class="sv ${i < st ? "done" : i === st ? "now" : ""}"><span class="b">${i < st ? ic("check") : ""}</span>${t}</div>`).join("")}</div>
      ${st >= steps.length ? `<div class="notice ok">Connected. Your machine is ready.</div><button class="btn big primary" style="margin-top:12px" data-action="close">Done</button>` : `<p class="dim">Simulated Wi-Fi / Bluetooth pairing.</p>`}`;
  }
  function aiSheet(close) {
    const { before, after, reason, fb } = layer;
    const rows = [["Strength", STRENGTH[before.strength - 1], STRENGTH[after.strength - 1]], ["Size", SIZES[before.size].label, SIZES[after.size].label]];
    const fl = [...new Set([...Object.keys(cleanDoses(before.doses)), ...Object.keys(cleanDoses(after.doses))])];
    fl.forEach((f) => rows.push([FLAVOURS[f].name, `${before.doses[f] || 0} mL`, `${after.doses[f] || 0} mL`]));
    const p = problems(after, { machine: false });
    return `<div class="sheet-head"><div><div class="kicker">${ic("spark")}Next-cup adjustment · simulated AI</div><h2 style="margin-top:4px">You said: “${esc(fb)}”</h2></div>${close}</div>
      <p class="muted">${esc(reason)}</p>
      <div class="compare"><div class="crow"><span>Setting</span><span>Before</span><span></span><span>Next cup</span></div>
        ${rows.map(([n, a, b]) => `<div class="crow"><span>${n}</span><span>${a}</span><span style="text-align:center;color:var(--dim)">→</span><span class="${a !== b ? "chg" : ""}">${b}</span></div>`).join("")}</div>
      <div class="checks"><div>${ic("check")}Within ${MAX_FLAVOUR} mL per flavour and ${MAX_TOTAL} mL total</div><div>${ic("check")}Uses only flavours in ${ASSORTMENTS[S.cassette].name}</div>
        ${p.length ? `<div style="color:var(--bad)">${esc(p[0].text)}</div>` : `<div>${ic("check")}Enough syrup left in the cassette</div>`}<div>${ic("check")}Small, bounded change — one variable at a time</div></div>
      <div class="row"><button class="btn ghost" data-action="ai-discard">Discard</button><button class="btn" data-action="ai-edit">Edit</button><button class="btn light grow" data-action="ai-accept">Accept</button></div>`;
  }

  // ---- Voice
  function renderVoice(el) {
    const listening = voice.status === "listening";
    const it = voice.intent;
    el.innerHTML = `<div class="voice" role="dialog" aria-modal="true" aria-label="Voice command">
      <div class="row" style="justify-content:space-between"><div class="kicker">${ic("mic")}Voice · ${speechAvailable() ? "browser speech" : "type to simulate"}</div><button class="icon-btn" data-action="close" aria-label="Close">${ic("close")}</button></div>
      <button class="orb ${listening ? "listening" : ""}" data-action="voice-listen" aria-label="${listening ? "Listening" : "Start listening"}"><span class="wave">${"<i></i>".repeat(5)}</span></button>
      <p class="status-t" aria-live="polite">${listening ? "Listening…" : voice.status === "thinking" ? "Understanding…" : voice.reply ? esc(voice.reply) : speechAvailable() ? "Tap the orb and speak, or type below" : "Type a command below"}</p>
      <form class="ask-input" data-form="voice"><input class="input" name="t" value="${esc(voice.text)}" placeholder="“Make me a large vanilla latte”" aria-label="Command text"><button class="btn primary" type="submit" aria-label="Send">${ic("send")}</button></form>
      <div class="chips wrap" style="margin-top:12px">${["Make me a cappuccino", "Large caramel iced latte, strong", "Brew my usual", "That was too sweet", "Order two packs of pods", "Is the machine ready?"].map((t) => `<button class="chip" data-action="voice-ex" data-t="${t}">${t}</button>`).join("")}</div>
      ${it ? intentCard(it) : ""}
      <p class="dim" style="margin-top:auto;padding-top:20px;text-align:center">Commands are interpreted locally and always shown for confirmation. Audio isn't stored.</p></div>`;
  }
  function intentCard(it) {
    if (it.type === "brew") {
      const p = problems(it.spec);
      return `<div class="glass intent"><div class="kicker">I understood</div><div class="row" style="margin-top:8px">${drinkArt(it.spec, { cls: "art" }).replace('class="art"', 'class="art" style="width:60px;height:68px;flex:none"')}
        <div class="grow"><h3>${esc(specName(it.spec))}</h3><div class="dim">${SIZES[it.spec.size].label} · ${STRENGTH[it.spec.strength - 1]} · ${PODS[it.spec.pod].name}</div><div class="tags" style="margin:6px 0 0">${doseTags(it.spec)}</div></div></div>
        ${it.note ? `<div class="notice info">${esc(it.note)}</div>` : ""}${p.map((x) => `<div class="notice bad">${esc(x.text)}</div>`).join("")}
        <div class="row" style="margin-top:12px"><button class="btn" data-action="voice-edit">Edit</button><button class="btn primary grow" data-action="voice-confirm" ${p.some((x) => x.code !== "offline") ? "disabled" : ""}>${ic("bolt")}Confirm & brew</button></div></div>`;
    }
    if (it.type === "order") return `<div class="glass intent"><div class="kicker">I understood</div><h3 style="margin-top:6px">Order ${it.qty} pack${it.qty > 1 ? "s" : ""} of ${PODS[it.pod].name}</h3><div class="dim">${money(it.qty * PODS[it.pod].price)} · illustrative</div>
      <div class="row" style="margin-top:12px"><button class="btn" data-action="close">Cancel</button><button class="btn primary grow" data-action="voice-order">Review order</button></div></div>`;
    if (it.type === "feedback") return `<div class="glass intent"><div class="kicker">I understood</div><h3 style="margin-top:6px">Feedback on your last cup: “${esc(it.label)}”</h3>
      <div class="row" style="margin-top:12px"><button class="btn" data-action="close">Cancel</button><button class="btn primary grow" data-action="voice-feedback">See suggested change</button></div></div>`;
    return "";
  }
  const speechAvailable = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  function interpret(text) {
    const t = ` ${text.toLowerCase()} `;
    if (/\b(order|buy|reorder)\b/.test(t) && /pod|capsule|coffee/.test(t)) {
      const words = { one: 1, a: 1, two: 2, three: 3, four: 4, five: 5 };
      const m = t.match(/\b(\d+|one|two|three|four|five)\b/);
      const qty = clamp(m ? Number(m[1]) || words[m[1]] : 1, 1, 10);
      return { type: "order", qty, pod: /qualit|rossa/.test(t) ? "qualita" : "crema" };
    }
    if (/\b(ready|status|water|connected|machine)\b/.test(t) && !/make|brew/.test(t)) {
      const m = S.machine;
      return { type: "reply", reply: m.connected ? `Yes — ${m.name} is ${m.power === "ready" ? "hot and ready" : m.power}. Water ${Math.round((m.water / TANK_ML) * 100)}%, ${S.pods.crema + S.pods.qualita} pods left.` : "Your machine is offline. Tap Reconnect on Home." };
    }
    const fbMap = [[/too sweet|less sweet/, "sweet", "Too sweet"], [/not sweet|more sweet|sweeter/, "notsweet", "Not sweet enough"], [/too strong|too bitter/, "strong", "Too strong"], [/too weak|stronger|watery/, "weak", "Too weak"]];
    let drink = ALIASES.find(([a]) => t.includes(a))?.[1];
    if (!drink) { const fb = fbMap.find(([re]) => re.test(t)); if (fb && S.last) return { type: "feedback", fb: fb[1], label: fb[2] }; }
    if (!drink && /\b(usual|again|same)\b/.test(t) && S.last) return { type: "brew", spec: copy(S.last), note: "Your last drink." };
    if (!drink && Object.values(FLAVOURS).some((f) => t.includes(f.name.toLowerCase()))) drink = "latte";
    if (!drink) return { type: "reply", reply: "Sorry, I didn't catch a drink. Try “make me a latte”." };
    const spec = { drink, pod: /qualit|rossa|smooth/.test(t) ? "qualita" : "crema", size: /\b(large|big|tall)\b/.test(t) ? "L" : /\b(small|short|little)\b/.test(t) ? "S" : "M", strength: /extra strong|intense/.test(t) ? 5 : /\bstrong|bold\b/.test(t) ? 4 : /\b(mild|light|weak)\b/.test(t) ? 2 : 3, doses: {} };
    let note = "";
    for (const [f, F] of Object.entries(FLAVOURS)) if (t.includes(F.name.toLowerCase())) {
      if (fitted().includes(f)) spec.doses[f] = /\b(extra|lots|double)\b/.test(t) ? 10 : /\b(hint|little|bit)\b/.test(t) ? 3 : SHOT_ML;
      else note = `${F.name} isn't fitted, so I left it out. It comes in ${Object.values(ASSORTMENTS).find((a) => a.flavours.includes(f)).name}.`;
    }
    return { type: "brew", spec, note };
  }
  function handleVoice(text, method = "speech") {
    voice.text = text; voice.status = "thinking"; voice.intent = null; voice.reply = ""; renderLayer();
    setTimeout(() => {
      const it = interpret(text);
      const intent = it.type === "reply" && /didn't catch/.test(it.reply) ? "unrecognised" : it.type === "reply" ? "status_question" : it.type;
      track("voice_command", { method, text: trackText(text), intent, drink: it.spec?.drink, note: it.note || undefined });
      voice.status = "idle";
      if (it.type === "reply") voice.reply = it.reply; else voice.intent = it;
      if (layer?.kind === "voice") renderLayer();
    }, 450);
  }
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast("Speech isn't available in this browser — type the command instead."); $(".voice input")?.focus(); return; }
    try {
      recognizer?.abort();
      recognizer = new SR(); recognizer.lang = "en-GB"; recognizer.interimResults = false;
      recognizer.onresult = (e) => handleVoice(e.results[0][0].transcript);
      recognizer.onerror = () => { voice.status = "idle"; voice.reply = "I couldn't hear that — try again or type it."; renderLayer(); };
      recognizer.onend = () => { if (voice.status === "listening") { voice.status = "idle"; renderLayer(); } };
      voice.status = "listening"; voice.intent = null; voice.reply = ""; renderLayer(); recognizer.start();
    } catch { voice.status = "idle"; toast("Couldn't start the microphone."); renderLayer(); }
  }

  // -------------------------------------------------------------------- brew
  function requestBrew(spec, { instant = false, source = "other" } = {}) {
    spec = { ...copy(spec), doses: cleanDoses(spec.doses) };
    const p = problems(spec);
    track("brew_requested", { source, instant, ...specProps(spec) });
    if (p.length) {
      track("brew_blocked", { source, reasons: p.map((x) => x.code), ...specProps(spec) });
      layer = p.length === 1 && p[0].code === "offline" ? { kind: "connect", step: 0, then: spec, src: source } : { kind: "blocked", list: p };
      renderLayer(); if (layer.kind === "connect") { track("connect_started", { reason: "brew" }); runConnect(); } return;
    }
    if (instant) return startCountdown(spec, source);
    startBrew(spec, source);
  }
  function startCountdown(spec, source) {
    cancelCountdown(true);
    let n = COUNTDOWN_S;
    const el = $("#countdown");
    const draw = () => { el.innerHTML = `<span class="cd-n">${n}</span><span class="cd-t">Brewing ${esc(specName(spec))}<small>${volumes(spec).total} mL · ${PODS[spec.pod].name}</small></span><button class="btn small light" data-action="undo">Undo</button><span class="cd-bar" style="width:${((COUNTDOWN_S - n) / COUNTDOWN_S) * 100}%;transition:width 1s linear"></span>`; };
    draw(); el.classList.add("show");
    requestAnimationFrame(() => { const b = el.querySelector(".cd-bar"); if (b) b.style.width = `${(1 / COUNTDOWN_S) * 100}%`; });
    countdown = { spec, source, timer: setInterval(() => {
      n -= 1;
      if (n <= 0) { cancelCountdown(true); startBrew(spec, source); return; }
      draw(); requestAnimationFrame(() => { const b = el.querySelector(".cd-bar"); if (b) b.style.width = `${((COUNTDOWN_S - n + 1) / COUNTDOWN_S) * 100}%`; });
    }, 1000) };
  }
  function cancelCountdown(silent) {
    if (!countdown) return;
    if (!silent) track("brew_undone", { source: countdown.source, ...specProps(countdown.spec) });
    clearInterval(countdown.timer); countdown = null;
    $("#countdown").classList.remove("show");
    if (!silent) toast("Cancelled — nothing was brewed.");
  }
  function startBrew(spec, source = "other") {
    layer = null; renderLayer();
    const v = volumes(spec);
    track("brew_started", { source, warm_up: S.machine.power !== "ready", ...specProps(spec) });
    const steps = [];
    if (S.machine.power !== "ready") steps.push(["Waking & heating to 92 °C", 2200]);
    steps.push([`Recognising ${PODS[spec.pod].name} pod`, 900]);
    if (v.syrup) steps.push([`Dispensing ${v.syrup} mL syrup`, 1100]);
    steps.push([`Extracting ${v.coffee} mL ${STRENGTH[spec.strength - 1].toLowerCase()} coffee`, 2600]);
    if (v.water) steps.push([`Adding ${v.water} mL hot water`, 900]);
    if (v.milk || v.foam) steps.push([DRINKS[spec.drink].ice ? `Pouring ${v.milk} mL cold milk over ice` : `Steaming ${v.milk + v.foam} mL milk`, 1700]);
    const dur = steps.reduce((s, x) => s + x[1], 0);
    brewing = { spec, source, steps, dur, t0: performance.now(), p: 0, done: false };
    S.machine.power = "ready";
    const tick = () => {
      if (!brewing || brewing.done) return;
      brewing.p = Math.min(1, (performance.now() - brewing.t0) / brewing.dur);
      if (brewing.p >= 1) return finishBrew();
      renderBrew(); brewing.raf = setTimeout(tick, 120);
    };
    renderBrew(); tick();
  }
  function stepIndex() { let acc = 0; const t = brewing.p * brewing.dur; for (let i = 0; i < brewing.steps.length; i++) { acc += brewing.steps[i][1]; if (t < acc) return i; } return brewing.steps.length; }
  function renderBrew() {
    const el = $("#brew");
    if (!brewing) { el.innerHTML = ""; return; }
    const b = brewing;
    const s = b.spec;
    if (!b.done) {
      const si = stepIndex();
      const left = Math.ceil((1 - b.p) * b.dur / 1000);
      // Liquid fills during extraction / milk steps only.
      setBrewHTML(el, "Brewing", `
        <div class="kicker" style="justify-content:center">${ic("bolt")}Brewing · simulated</div>
        ${drinkArt(s, { fill: b.p, steam: b.p > 0.4 })}
        <h1>${esc(specName(s))}</h1><p class="sub">${SIZES[s.size].label} · ${volumes(s).total} mL · about ${left}s left</p>
        <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(b.p * 100)}"><i style="width:${b.p * 100}%"></i></div>
        <div class="steps-v">${b.steps.map(([t], i) => `<div class="sv ${i < si ? "done" : i === si ? "now" : ""}"><span class="b">${i < si ? ic("check") : ""}</span>${esc(t)}</div>`).join("")}</div>
        <button class="btn" style="margin-top:auto" data-action="brew-cancel">Stop brew</button>`);
      return;
    }
    const v = volumes(s);
    setBrewHTML(el, "Brew complete", `
      <div class="kicker" style="justify-content:center;color:var(--ok)">${ic("check")}Ready</div>
      ${drinkArt(s, { steam: true })}
      <h1>Enjoy your ${esc(specName(s))}</h1><p class="sub">Brewed in ${Math.round(b.dur / 1000)} s</p>
      <div class="used">${[["Coffee", `${v.coffee} mL · ${PODS[s.pod].name}`], v.water && ["Hot water", `${v.water} mL`], (v.milk || v.foam) && ["Milk", `${v.milk + v.foam} mL`], ...Object.entries(cleanDoses(s.doses)).map(([f, ml]) => [FLAVOURS[f].name, `${ml} mL used · ${S.inventory[f]} mL left`])].filter(Boolean).map(([a, c]) => `<div><span class="muted">${a}</span><b>${c}</b></div>`).join("")}</div>
      <h2 style="margin-top:22px;text-align:center">How was it?</h2>
      <div class="fb"><button class="wide" data-action="fb" data-v="right">Just right</button><button data-action="fb" data-v="sweet">Too sweet</button><button data-action="fb" data-v="notsweet">Not sweet enough</button><button data-action="fb" data-v="strong">Too strong</button><button data-action="fb" data-v="weak">Too weak</button></div>
      <div class="row"><button class="btn grow" data-action="brew-save">${ic("star")}Save recipe</button><button class="btn primary grow" data-action="brew-close">Done</button></div>`);
  }
  // Keep the overlay element between ticks so its entrance animation runs once.
  function setBrewHTML(el, label, html) {
    let box = el.querySelector(".brew");
    if (!box) { el.innerHTML = `<div class="brew" role="dialog" aria-modal="true"></div>`; box = el.querySelector(".brew"); }
    box.setAttribute("aria-label", label);
    box.innerHTML = html;
  }
  function finishBrew() {
    const b = brewing; b.done = true; b.p = 1;
    const s = b.spec, v = volumes(s);
    for (const [f, ml] of Object.entries(cleanDoses(s.doses))) S.inventory[f] = Math.max(0, (S.inventory[f] || 0) - ml);
    S.pods[s.pod] = Math.max(0, S.pods[s.pod] - 1);
    S.machine.water = Math.max(0, S.machine.water - v.coffee - v.water);
    S.machine.lastSync = Date.now();
    S.history.push({ t: Date.now(), drink: s.drink, pod: s.pod, doses: cleanDoses(s.doses) });
    S.last = copy(s);
    save(); renderBrew(); render();
    track("brew_completed", { source: b.source, duration_s: Math.round(b.dur / 1000), ...specProps(s), pods_left: { ...S.pods }, syrup_left: { ...S.inventory }, water_left_ml: S.machine.water, brews_total: S.history.length });
  }
  function cancelBrew() {
    if (!brewing) return;
    track("brew_stopped", { source: brewing.source, progress_pct: Math.round(brewing.p * 100), ...specProps(brewing.spec) });
    clearTimeout(brewing.raf); brewing = null; renderBrew(); render();
    toast("Brew stopped. In this simulation nothing was used.");
  }
  function adjust(spec, fb) {
    const n = copy(spec); n.doses = cleanDoses(n.doses);
    const fl = Object.keys(n.doses);
    const milky = volumes(n).milk + volumes(n).foam > 0;
    let reason = "";
    if (fb === "sweet") {
      if (fl.length) { fl.forEach((f) => { n.doses[f] = Math.max(1, Math.round(n.doses[f] * 0.7)); }); reason = "Reduce each syrup by about 30% so the flavour balance stays the same but sweetness drops."; }
      else { n.strength = clamp(n.strength + 1, 1, 5); reason = "There's no syrup in this cup — milk sweetness may be the cause, so try a bolder coffee to balance it."; }
    } else if (fb === "notsweet") {
      const main = fl.sort((a, b) => n.doses[b] - n.doses[a])[0] || fitted().find((f) => (S.inventory[f] || 0) >= SHOT_ML);
      if (main) { const add = fl.length ? 3 : 4; n.doses[main] = clamp((n.doses[main] || 0) + add, 0, MAX_FLAVOUR); if (total(n.doses) > MAX_TOTAL) n.doses[main] -= total(n.doses) - MAX_TOTAL; reason = `Add ${add} mL ${FLAVOURS[main].name} — your main flavour — and keep everything else the same.`; }
      else reason = "No fitted flavour has enough syrup left to add.";
    } else if (fb === "strong") {
      if (milky && n.size !== "L") { n.size = n.size === "S" ? "M" : "L"; reason = "Go one size up — more milk softens the coffee without changing the pod."; }
      else { n.strength = clamp(n.strength - 1, 1, 5); reason = "Lower the strength by one step for a gentler extraction."; }
    } else if (fb === "weak") {
      if (n.strength < 5) { n.strength += 1; reason = "Raise the strength by one step."; }
      else if (milky && n.size !== "S") { n.size = n.size === "L" ? "M" : "S"; reason = "Already at maximum strength — a smaller size means less milk and more coffee character."; }
      else { n.pod = n.pod === "crema" ? "qualita" : "crema"; reason = "Try the other pod for a different coffee profile."; }
    }
    return { after: n, reason };
  }

  // ------------------------------------------------------------------ toasts
  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 3200); }

  // ----------------------------------------------------------------- connect
  function runConnect() {
    let st = 0;
    const iv = setInterval(() => {
      if (layer?.kind !== "connect") return clearInterval(iv);
      st += 1; layer.step = st;
      if (st >= 4) {
        clearInterval(iv);
        S.machine.connected = true; S.machine.lastSync = Date.now(); save();
        const then = layer.then, src = layer.src;
        track("connect_completed", { resumed_brew: !!then });
        render();
        if (then) { layer = null; renderLayer(); toast("Machine connected."); return requestBrew(then, { source: src }); }
      }
      renderLayer(); render();
    }, 700);
  }

  // ------------------------------------------------------------------ render
  function render() {
    const scr = $("#screen");
    const y = scr.scrollTop;
    scr.innerHTML = route === "home" ? homeScreen() : route === "create" ? createScreen() : route === "recipes" ? recipesScreen() : suppliesScreen();
    scr.scrollTop = y;
    const tabs = [["home", "Home"], ["create", "Create"], null, ["recipes", "Recipes"], ["supplies", "Supplies"]];
    $("#tabbar").innerHTML = tabs.map((t) => t ? `<button data-action="nav" data-route="${t[0]}" ${route === t[0] ? 'aria-current="page"' : ""}>${ic(t[0])}${t[1]}</button>` : "<span></span>").join("");
    $("#micFab").innerHTML = ic("mic");
  }
  function go(r) { if (r !== route) track("screen_view", { screen: r, from: route }); cancelCountdown(true); route = r; layer = null; renderLayer(); render(); $("#screen").scrollTop = 0; }

  // ------------------------------------------------------------------ events
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-action]");
    if (!t) return;
    const a = t.dataset.action, v = t.dataset.v;
    switch (a) {
      case "nav": go(t.dataset.route); break;
      case "close": if (layer?.kind === "voice") recognizer?.abort(); layer = null; renderLayer(); render(); break;
      // Home
      case "toggle-onetap": S.oneTap = !S.oneTap; save(); render(); track("onetap_toggled", { on: S.oneTap }); break;
      case "quick": {
        const spec = { drink: t.dataset.drink, pod: "crema", size: "M", strength: 3, doses: {} };
        if (S.oneTap) requestBrew(spec, { instant: true, source: "preset_onetap" }); else { track("quick_sheet_opened", { drink: spec.drink, via: "tap" }); layer = { kind: "quick", spec }; renderLayer(); }
        break;
      }
      case "customise": track("quick_sheet_opened", { drink: t.dataset.drink, via: "tune" }); layer = { kind: "quick", spec: { drink: t.dataset.drink, pod: "crema", size: "M", strength: 3, doses: {} } }; renderLayer(); break;
      case "undo": cancelCountdown(false); break;
      case "brew-last": requestBrew(S.last, { instant: S.oneTap, source: "brew_again" }); break;
      case "brew-recipe": { const r = findRecipe(t.dataset.id); if (r) { const own = S.recipes.some((x) => x.id === r.id); requestBrew({ ...r, recipeId: own ? r.id : undefined, curatedId: own ? undefined : r.id }, { instant: S.oneTap, source: own ? "saved_recipe" : "curated_recipe" }); } break; }
      case "brew-spec": requestBrew(JSON.parse(t.dataset.spec), { instant: S.oneTap, source: "home_suggestion" }); break;
      case "edit-spec": track("suggestion_tweaked", {}); S.draft = { ...JSON.parse(t.dataset.spec) }; save(); go("create"); break;
      case "toggle-conn":
        if (S.machine.connected) { S.machine.connected = false; save(); render(); toast("Simulated: machine went offline."); track("machine_disconnected", { simulated: true }); }
        else { track("connect_started", { reason: "manual" }); layer = { kind: "connect", step: 0 }; renderLayer(); render(); runConnect(); }
        break;
      case "connect": track("connect_started", { reason: layer?.then ? "brew" : "manual" }); layer = { kind: "connect", step: 0, then: layer?.then, src: layer?.src }; renderLayer(); render(); runConnect(); break;
      case "power":
        track("power_toggled", { to: S.machine.power === "standby" ? "on" : "standby" });
        if (S.machine.power === "standby") {
          S.machine.power = "heating"; render();
          setTimeout(() => { if (S.machine.power === "heating") { S.machine.power = "ready"; save(); render(); toast("Machine is hot and ready."); } }, 2500);
        } else { S.machine.power = "standby"; save(); render(); toast("Machine is in standby."); }
        break;
      case "refill": track("water_refilled", { level_before_ml: S.machine.water }); S.machine.water = TANK_ML; save(); layer = null; renderLayer(); render(); toast("Water tank marked as full."); break;
      // Quick sheet
      case "q-size": layer.spec.size = v; renderLayer(); break;
      case "q-strength": layer.spec.strength = Number(v); renderLayer(); break;
      case "q-pod": layer.spec.pod = v; renderLayer(); break;
      case "q-flavour": layer.spec.doses[v] = (layer.spec.doses[v] || 0) > 0 ? 0 : SHOT_ML; layer.spec.doses = cleanDoses(layer.spec.doses); renderLayer(); break;
      case "q-more": track("quick_fine_tune", { drink: layer.spec.drink }); S.draft = copy(layer.spec); delete S.draft.name; save(); go("create"); break;
      case "q-brew": requestBrew(layer.spec, { source: "quick_sheet" }); break;
      // Create
      case "c-drink": S.draft.drink = v; delete S.draft.name; save(); render(); break;
      case "c-pod": S.draft.pod = v; save(); render(); break;
      case "c-size": S.draft.size = v; save(); render(); break;
      case "c-strength": S.draft.strength = Number(v); save(); render(); break;
      case "c-step": setDose(t.dataset.f, (S.draft.doses[t.dataset.f] || 0) + Number(t.dataset.d)); break;
      case "c-reset": S.draft = { drink: "latte", pod: "crema", size: "M", strength: 3, doses: {} }; aiCandidates = null; save(); render(); break;
      case "c-save": layer = { kind: "save", spec: copy(S.draft), from: "create" }; renderLayer(); break;
      case "c-brew": requestBrew(S.draft, { source: "create" }); break;
      case "ai-example": aiPrompt = t.dataset.t; aiCandidates = generate(aiPrompt); render(); trackPrompt("example"); break;
      case "ai-use": { const c = aiCandidates[Number(t.dataset.i)]; track("ai_recipe_used", { rank: Number(t.dataset.i) + 1, name: c.spec.name, ...specProps(c.spec) }); S.draft = copy(c.spec); aiCandidates = null; save(); render(); toast("Recipe loaded — adjust anything before brewing."); $(".preview")?.scrollIntoView({ behavior: "smooth" }); break; }
      // Recipes
      case "r-tab": recipeTab = v; render(); track("recipes_tab_viewed", { tab: v }); break;
      case "r-edit": { const r = findRecipe(t.dataset.id); track("recipe_edit_opened", { recipe_id: r.id, recipe_name: r.name }); S.draft = { name: r.name, drink: r.drink, pod: r.pod, size: r.size, strength: r.strength, doses: { ...r.doses } }; save(); go("create"); break; }
      case "r-del": { const r = S.recipes.find((x) => x.id === t.dataset.id); track("recipe_deleted", { recipe_id: r?.id, recipe_name: r?.name }); S.recipes = S.recipes.filter((x) => x.id !== t.dataset.id); save(); render(); toast(`Deleted “${r?.name}”.`); break; }
      // Supplies
      case "assort": if (v !== S.cassette) { track("cassette_changed", { from: S.cassette, to: v, syrup_left_before: { ...S.inventory } }); layer = null; S.cassette = v; S.inventory = Object.fromEntries(ASSORTMENTS[v].flavours.map((f) => [f, CASSETTE_ML])); save(); render(); toast(`Simulated: ${ASSORTMENTS[v].name} fitted (full).`); } break;
      case "fit-cassette": track("cassette_refitted", { assortment: S.cassette, syrup_left_before: { ...S.inventory } }); S.inventory = Object.fromEntries(fitted().map((f) => [f, CASSETTE_ML])); save(); render(); toast("Simulated: fresh cassette fitted."); break;
      case "o-pod": orderPod = v; render(); break;
      case "o-qty": orderPacks = clamp(orderPacks + Number(t.dataset.d), 1, 10); render(); break;
      case "o-review": track("order_review_opened", { pod: orderPod, packs: orderPacks, via: "supplies" }); layer = { kind: "order" }; renderLayer(); break;
      case "o-confirm": {
        const p = PODS[orderPod];
        S.orders.push({ id: uid(), what: `${orderPacks} × ${p.name}`, price: orderPacks * p.price, date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" }), status: `Arrives ${dateIn(3)}`, pod: orderPod, packs: orderPacks });
        track("order_placed", { pod: orderPod, packs: orderPacks, price: orderPacks * p.price, pods_before: S.pods[orderPod], subscribed: !!S.subscription });
        S.pods[orderPod] += orderPacks * p.pack; // simulate instant arrival for the demo
        save(); layer = null; renderLayer(); render(); toast("Order placed (simulated). Pods added to stock for the demo.");
        break;
      }
      case "s-cad": subCadence = Number(v); render(); break;
      case "s-review": track("subscription_review_opened", { cadence_weeks: subCadence }); layer = { kind: "sub" }; renderLayer(); break;
      case "s-confirm": track("subscription_started", { cadence_weeks: subCadence, price: subPrice(subCadence), assortment: S.cassette }); S.subscription = { started: Date.now(), cadence: subCadence, price: subPrice(subCadence), next: dateIn(5), what: `${ASSORTMENTS[S.cassette].name} + 2 × ${PODS.crema.name}` }; S.orders.push({ id: uid(), what: "Componi Box subscription", price: subPrice(subCadence), date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" }), status: `First delivery ${dateIn(5)}` }); save(); layer = null; renderLayer(); render(); toast("Subscribed (simulated)."); break;
      case "s-change": if (S.subscription) { track("subscription_changed", { from_weeks: S.subscription.cadence, to_weeks: Number(v) }); S.subscription.cadence = Number(v); S.subscription.price = subPrice(Number(v)); save(); render(); toast(`Deliveries every ${v} weeks from the next box.`); } break;
      case "s-cancel": track("subscription_cancel_opened", { cadence_weeks: S.subscription?.cadence }); layer = { kind: "cancel" }; renderLayer(); break;
      case "s-cancel-confirm": track("subscription_cancelled", { cadence_weeks: S.subscription?.cadence, days_active: S.subscription?.started ? Math.round((Date.now() - S.subscription.started) / 864e5) : null }); S.subscription = null; save(); layer = null; renderLayer(); render(); toast("Subscription cancelled."); break;
      case "reset": track("demo_reset", { brews_total: S.history.length }); localStorage.removeItem(KEY); S = seed(); aiCandidates = null; go("home"); toast("Demo data reset."); break;
      // Brew overlay
      case "brew-cancel": cancelBrew(); break;
      case "brew-close": brewing = null; renderBrew(); render(); break;
      case "brew-save": layer = { kind: "save", spec: copy(brewing.spec), from: "brew" }; brewing = null; renderBrew(); renderLayer(); break;
      case "fb": {
        const labels = { right: "Just right", sweet: "Too sweet", notsweet: "Not sweet enough", strong: "Too strong", weak: "Too weak" };
        S.profile.feedback.push({ t: Date.now(), fb: v, drink: brewing.spec.drink });
        track("feedback_given", { value: v, via: "brew", source: brewing.source, ...specProps(brewing.spec) });
        save();
        if (v === "right") { toast("Noted — Componi will favour this balance."); brewing = null; renderBrew(); render(); break; }
        const before = copy(brewing.spec);
        const { after, reason } = adjust(before, v);
        brewing = null; renderBrew();
        layer = { kind: "ai", before, after, reason, fb: labels[v], code: v, via: "brew" }; renderLayer();
        track("ai_adjust_shown", { feedback: v, via: "brew", changes: specChanges(before, after) });
        break;
      }
      case "ai-accept": {
        const { after, before } = layer;
        track("ai_adjust_decision", { decision: "accept", feedback: layer.code, via: layer.via, changes: specChanges(before, after) });
        S.last = copy(after);
        const rec = before.recipeId && S.recipes.find((r) => r.id === before.recipeId);
        if (rec) Object.assign(rec, { drink: after.drink, pod: after.pod, size: after.size, strength: after.strength, doses: cleanDoses(after.doses) });
        save(); layer = null; renderLayer(); render(); toast(rec ? `Updated “${rec.name}” for next time.` : "Saved as your next cup — see “Brew again” on Home.");
        break;
      }
      case "ai-edit": track("ai_adjust_decision", { decision: "edit", feedback: layer.code, via: layer.via, changes: specChanges(layer.before, layer.after) }); S.draft = copy(layer.after); save(); go("create"); break;
      case "ai-discard": track("ai_adjust_decision", { decision: "discard", feedback: layer.code, via: layer.via, changes: specChanges(layer.before, layer.after) }); layer = null; renderLayer(); toast("Kept your recipe unchanged."); break;
      // Voice
      case "voice-open": track("voice_opened", { speech_available: speechAvailable() }); cancelCountdown(true); voice = { status: "idle", text: "", intent: null, reply: "" }; layer = { kind: "voice" }; renderLayer(); break;
      case "voice-listen": listen(); break;
      case "voice-ex": handleVoice(t.dataset.t, "example"); break;
      case "voice-confirm": { const s = voice.intent.spec; layer = null; renderLayer(); requestBrew(s, { source: "voice" }); break; }
      case "voice-edit": track("voice_edit", { ...specProps(voice.intent.spec) }); S.draft = copy(voice.intent.spec); delete S.draft.recipeId; save(); go("create"); break;
      case "voice-order": track("order_review_opened", { pod: voice.intent.pod, packs: voice.intent.qty, via: "voice" }); orderPod = voice.intent.pod; orderPacks = voice.intent.qty; route = "supplies"; render(); layer = { kind: "order" }; renderLayer(); break;
      case "voice-feedback": {
        const before = copy(S.last); const { after, reason } = adjust(before, voice.intent.fb);
        track("feedback_given", { value: voice.intent.fb, via: "voice", ...specProps(before) });
        layer = { kind: "ai", before, after, reason, fb: voice.intent.label, code: voice.intent.fb, via: "voice" }; renderLayer();
        track("ai_adjust_shown", { feedback: voice.intent.fb, via: "voice", changes: specChanges(before, after) }); break;
      }
    }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-form]");
    if (!f) return;
    e.preventDefault();
    const kind = f.dataset.form;
    if (kind === "ai") { aiPrompt = f.q.value.trim(); if (!aiPrompt) return; aiCandidates = generate(aiPrompt); render(); trackPrompt("typed"); }
    if (kind === "voice") { const t = f.t.value.trim(); if (t) handleVoice(t, "typed"); }
    if (kind === "save") {
      const name = f.n.value.trim() || specName(layer.spec);
      const r = { id: uid(), name, drink: layer.spec.drink, pod: layer.spec.pod, size: layer.spec.size, strength: layer.spec.strength, doses: cleanDoses(layer.spec.doses), created: Date.now() };
      S.recipes.unshift(r);
      if (layer.from === "brew") S.last = { ...copy(r), recipeId: r.id };
      track("recipe_saved", { from: layer.from, named: !!f.n.value.trim(), ...specProps({ ...r, recipeId: r.id }) });
      save(); layer = null; renderLayer(); render(); toast(`Saved “${name}” to favourites.`);
    }
  });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.dose) setDose(el.dataset.dose, el.value === "" ? 0 : el.value, { live: true });
    if (el.id === "rsearch") {
      recipeQuery = el.value;
      const pos = el.selectionStart; render();
      const n = $("#rsearch"); n.focus(); n.setSelectionRange(pos, pos);
    }
  });
  document.addEventListener("change", (e) => { if (e.target.dataset.dose && e.target.type === "number") render(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (countdown) return cancelCountdown(false);
      if (layer) { recognizer?.abort(); layer = null; renderLayer(); render(); }
    }
  });

  render();
})();
