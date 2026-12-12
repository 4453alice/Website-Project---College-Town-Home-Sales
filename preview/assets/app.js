/* Campus Gravity: every number on this page is computed here, in the browser, from
 * data/derived/sales.json (built by scripts/build_site_data.py from the original CSV).
 * scripts/check_answers.py computes Q1 to Q10 with pandas as an independent check.
 */
(() => {
  "use strict";
  const CG = window.CG;

  /* =====================================================================
   * 1. Rules and helpers
   * ===================================================================== */
  const DATA_URL = "../data/derived/sales.json";
  const PRICE_MIN = 10000, PRICE_MAX = 5000000;      // valid price scope, inclusive
  const SQFT_MIN = 200, SQFT_MAX = 20000;            // usable living area for $ / sq ft
  const AREA_SLIDER_MAX = 6000;                      // slider top = "6,000 or more"
  const MILE_M = 1609.344;
  const RINGS = [1, 2, 4, 8];
  const BIN_EDGES = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 16];
  const MIN_BIN_N = 15;
  const REFERENCE = "Illinois";
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  const AERIAL = ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const RAMP = {
    light: ["#c3d0da", "#97adbd", "#6f8ba0", "#4f6c83", "#36506a", "#1e3242"],
    dark: ["#33414d", "#4a6175", "#6a879e", "#8fabc0", "#b8cddc", "#e4eef6"],
  };

  const $ = (id) => document.getElementById(id);
  const fmt$ = (v) => v == null ? "n/a" : "$" + Math.round(v).toLocaleString("en-US");
  const fmtK = (v) => v == null ? "n/a" : v >= 1e6 ? "$" + (v / 1e6).toFixed(2) + "M" : "$" + Math.round(v / 1000) + "K";
  const fmtN = (v) => v == null ? "n/a" : Math.round(v).toLocaleString("en-US");
  const fmt1 = (v) => v == null ? "n/a" : (Math.round(v * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmtPct = (v, d = 1) => v == null ? "n/a" : (v > 0 ? "+" : "") + (v * 100).toFixed(d) + "%";
  const fmtPctPlain = (v, d = 1) => v == null ? "n/a" : (v * 100).toFixed(d) + "%";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const listAnd = (a) => a.length <= 1 ? a.join("") : a.length === 2 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

  function median(arr) {
    if (!arr.length) return null;
    const s = Float64Array.from(arr).sort();
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  const mean = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  function quantile(sorted, q) {
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  function groupBy(rows, keyFn) {
    const m = new Map();
    for (const r of rows) {
      const k = keyFn(r);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  }
  // All items whose value equals the best value (ties are all reported)
  function winners(items, key, best) {
    const vals = items.map((d) => d[key]).filter((v) => v != null);
    if (!vals.length) return [];
    const target = best === "max" ? Math.max(...vals) : Math.min(...vals);
    return items.filter((d) => d[key] != null && Math.abs(d[key] - target) < 1e-9);
  }

  /* =====================================================================
   * 2. Data
   * ===================================================================== */
  let ROWS, VALID, CAMPUSES, CITIES, YEARS;

  function prepare(raw) {
    const c = raw.columns.reduce((o, k, i) => (o[k] = i, o), {});
    CAMPUSES = raw.campuses;
    CITIES = raw.cities.map((x, i) => ({ ...x, i }));
    ROWS = raw.rows.map((r) => {
      const price = r[c.price], sqft = r[c.sqft], date = r[c.sale_date];
      return {
        lat: r[c.lat], lon: r[c.lon], price, sqft, beds: r[c.beds], baths: r[c.baths],
        year_built: r[c.year_built], dom: r[c.dom], miles: r[c.miles],
        campus: r[c.campus], city: r[c.city], date,
        year: date ? +date.slice(0, 4) : null, month: date ? +date.slice(5, 7) : null,
        tax: r[c.tax], basement: r[c.basement], fireplace: r[c.fireplace],
        valid: price != null && price >= PRICE_MIN && price <= PRICE_MAX,
        ppsf: sqft != null && sqft >= SQFT_MIN && sqft <= SQFT_MAX && price ? price / sqft : null,
      };
    });
    VALID = ROWS.filter((r) => r.valid);
    YEARS = [...new Set(ROWS.map((r) => r.year).filter(Boolean))].sort();
    const pp = VALID.filter((r) => r.ppsf).map((r) => r.ppsf).sort((a, b) => a - b);
    CG.BREAKS = [1, 2, 3, 4, 5].map((i) => quantile(pp, i / 6));
  }
  const campusName = (i) => CAMPUSES[i].name;
  const campusShort = (i) => CAMPUSES[i].short;
  const cityName = (i) => CITIES[i].name;

  /* =====================================================================
   * 3. State and the page address
   * ===================================================================== */
  const DEFAULTS = {
    tab: "explore", area: "all", year: "all", beds: "all",
    pmin: PRICE_MIN, pmax: PRICE_MAX, amin: 0, amax: AREA_SLIDER_MAX, bsmt: "any", fp: "any",
    open: "", q: "",
    q7: 3, q8min: 200000, q8max: 400000, q9city: "Champaign, IL", q9year: 2025,
    q10c: "Illinois", q10b: 400000, q10beds: 3, ca: "", cb: "", tg: "campus",
  };
  const S = { ...DEFAULTS };
  const NUMERIC = ["pmin", "pmax", "amin", "amax", "q7", "q8min", "q8max", "q9year", "q10b", "q10beds"];

  function readUrl() {
    const p = new URLSearchParams(location.search);
    for (const k of Object.keys(DEFAULTS)) {
      if (!p.has(k)) continue;
      const v = p.get(k);
      S[k] = NUMERIC.includes(k) ? (Number.isFinite(+v) ? +v : DEFAULTS[k]) : v;
    }
  }
  function writeUrl() {
    const p = new URLSearchParams();
    for (const k of Object.keys(DEFAULTS)) if (S[k] !== DEFAULTS[k] && S[k] !== "") p.set(k, S[k]);
    const qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
    // a real, specific title in the browser tab for every view
    const names = { explore: "Explore", questions: "Questions", insights: "Insights", methods: "Data & methods" };
    let view = names[S.tab] || "Explore";
    if (S.tab === "questions" && S.q) view = S.q.toUpperCase() + " \u00b7 Questions";
    if (S.tab === "explore" && S.open) view = S.open[0].toUpperCase() + S.open.slice(1) + " \u00b7 Explore";
    document.title = `${view} | Campus Gravity, college-town home prices`;
  }

  // area: "all", "c<campus index>" or "t<city index>"
  function areaInfo(area = S.area) {
    if (area && area[0] === "c") { const i = +area.slice(1); return { kind: "campus", i, name: campusName(i), short: campusShort(i), campus: i }; }
    if (area && area[0] === "t") { const i = +area.slice(1); return { kind: "city", i, name: cityName(i), short: cityName(i), campus: CITIES[i].campus }; }
    return { kind: "all", name: "All 11 campus areas", short: "All areas", campus: null };
  }
  const inArea = (r, area) => {
    const a = areaInfo(area);
    return a.kind === "all" || (a.kind === "campus" ? r.campus === a.i : r.city === a.i);
  };
  const featureMatch = (v, want) => want === "any" || (want === "unknown" ? v == null : want === "yes" ? v === 1 : v === 0);
  const areaFilterOn = () => S.amin > 0 || S.amax < AREA_SLIDER_MAX;

  // Valid-price rows that pass every filter (optionally ignoring the area filter)
  function filtered({ ignoreArea = false } = {}) {
    const lo = Math.max(PRICE_MIN, S.pmin), hi = Math.min(PRICE_MAX, S.pmax);
    const yr = S.year === "all" ? null : +S.year;
    const beds = S.beds === "all" ? null : S.beds;
    const aOn = areaFilterOn();
    return VALID.filter((r) =>
      (ignoreArea || inArea(r, S.area)) &&
      r.price >= lo && r.price <= hi &&
      (yr == null || r.year === yr) &&
      (beds == null || (beds === "6+" ? r.beds >= 6 : r.beds === +beds)) &&
      (!aOn || (r.sqft != null && r.sqft >= S.amin && (S.amax >= AREA_SLIDER_MAX || r.sqft <= S.amax))) &&
      featureMatch(r.basement, S.bsmt) && featureMatch(r.fireplace, S.fp));
  }

  function summarize(rows) {
    const pp = rows.filter((r) => r.ppsf).map((r) => r.ppsf);
    const doms = rows.filter((r) => r.dom != null).map((r) => r.dom);
    return {
      n: rows.length, medPrice: median(rows.map((r) => r.price)), medPpsf: median(pp),
      medDom: median(doms), nDom: doms.length,
      medYear: median(rows.filter((r) => r.year_built).map((r) => r.year_built)),
      medMiles: median(rows.map((r) => r.miles)),
    };
  }
  function premium(rows) {
    const near = rows.filter((r) => r.ppsf && r.miles <= 1).map((r) => r.ppsf);
    const far = rows.filter((r) => r.ppsf && r.miles >= 4).map((r) => r.ppsf);
    const nearMed = near.length >= MIN_BIN_N ? median(near) : null;
    const farMed = far.length >= MIN_BIN_N ? median(far) : null;
    return { nearMed, farMed, nNear: near.length, nFar: far.length, premium: nearMed && farMed ? nearMed / farMed - 1 : null };
  }

  /* =====================================================================
   * 4. Background: pixel noise, aerial crops, bottom pixel band
   * ===================================================================== */
  function pixelNoise() {
    const N = 96, cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = 150 + Math.floor(Math.random() * 105);
      img.data.set([v, v, v - 2, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    const layer = $("pixel-noise");
    if (layer) layer.style.backgroundImage = `url(${cv.toDataURL()})`;
  }

  function tileXY(lat, lon, z) {
    const n = 2 ** z, latR = (lat * Math.PI) / 180;
    return [((lon + 180) / 360) * n * 256, ((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2) * n * 256];
  }
  // Circle of aerial imagery; px > 1 turns it into px-by-px pixel blocks
  function aerial(elm, lat, lon, size, px = 1) {
    elm.querySelectorAll("img").forEach((i) => i.remove());
    const z = 15 - Math.log2(px);
    const [gx, gy] = tileXY(lat, lon, z);
    const span = size / px, x0 = gx - span / 2, y0 = gy - span / 2;
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + span) / 256); tx++) {
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + span) / 256); ty++) {
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        img.onerror = () => img.remove();
        img.src = AERIAL.replace("{z}", z).replace("{x}", tx).replace("{y}", ty);
        Object.assign(img.style, { width: 256 * px + "px", height: 256 * px + "px", left: (tx * 256 - x0) * px + "px", top: (ty * 256 - y0) * px + "px" });
        elm.prepend(img);
      }
    }
    elm.classList.toggle("px", px > 1);
  }
  const selectedCampus = () => areaInfo().campus;
  const paintLens = (elm, ci, size) => aerial(elm, CAMPUSES[ci].lat, CAMPUSES[ci].lon, size, ci === selectedCampus() ? 1 : 4);

  function drawBand() {
    const cv = $("band");
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    const CELL = 8, z = 15, cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
    cv.width = cols * CELL; cv.height = rows * CELL;
    const ci = selectedCampus() ?? CAMPUSES.findIndex((c) => c.short === REFERENCE);
    const [gx, gy] = tileXY(CAMPUSES[ci].lat, CAMPUSES[ci].lon, z);
    const spanX = cols * 4, spanY = rows * 4, x0 = gx - spanX / 2, y0 = gy - spanY / 2;
    const small = document.createElement("canvas");
    small.width = cols; small.height = rows;
    const sctx = small.getContext("2d"), jobs = [];
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + spanX) / 256); tx++) {
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + spanY) / 256); ty++) {
        jobs.push(new Promise((res) => {
          const img = new Image();
          img.onload = () => { const k = cols / spanX; sctx.drawImage(img, (tx * 256 - x0) * k, (ty * 256 - y0) * k, 256 * k + 1, 256 * k + 1); res(); };
          img.onerror = res;
          img.src = AERIAL.replace("{z}", z).replace("{x}", tx).replace("{y}", ty);
        }));
      }
    }
    const token = (drawBand.token = (drawBand.token || 0) + 1);
    Promise.all(jobs).then(() => {
      if (token !== drawBand.token) return;
      const ctx = cv.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(small, 0, 0, cv.width, cv.height);
      let seed = 7;
      const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      const mask = new Uint8Array(cols * rows);   // 1 = cell still shows the photo
      for (let r = 0; r < rows; r++) {
        const keep = Math.min(1, Math.max(0, (r / rows) * 1.5 - 0.15));
        for (let c = 0; c < cols; c++) {
          if (rnd() > keep) ctx.clearRect(c * CELL, r * CELL, CELL, CELL);
          else mask[r * cols + c] = 1;
        }
      }
      CG.bandMask = { cols, rows, cell: CELL, mask };   // used by the flicker in motion.js
    });
  }

  /* ---------- collage of campus circles ---------- */
  const SLOTS = [[50, 46], [36, 36], [63, 34], [41, 63], [60, 62], [49, 19], [26, 56], [74, 50], [11, 26], [89, 24], [86, 80]];
  let lenses = [], annot;
  function buildCollage() {
    const box = $("collage");
    const counts = CAMPUSES.map((c, i) => VALID.filter((r) => r.campus === i).length);
    const maxN = Math.max(...counts);
    const order = CAMPUSES.map((c, i) => i).sort((a, b) => counts[b] - counts[a]);
    lenses = order.map((ci, k) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lens";
      btn.setAttribute("aria-label", `Show ${campusName(ci)}`);
      btn.addEventListener("click", () => setArea("c" + ci));
      btn.addEventListener("mousemove", (e) => CG.tip.show(`<b>${campusName(ci)}</b><br>${fmtN(counts[ci])} sales with a valid price<br>click to filter`, e));
      btn.addEventListener("mouseleave", CG.tip.hide);
      box.appendChild(btn);
      return { ci, btn, base: 48 + 62 * Math.sqrt(counts[ci] / maxN), slot: SLOTS[k] };
    });
    annot = document.createElement("div");
    annot.className = "annot";
    annot.innerHTML = "<span></span>";
    box.appendChild(annot);
  }
  function layoutCollage() {
    const box = $("collage");
    const W = box.clientWidth, H = box.clientHeight;
    if (!W) return;
    const scale = Math.min(1, W / 760);
    const items = lenses.map((l) => ({ l, d: l.base * scale, x: (l.slot[0] / 100) * W, y: (l.slot[1] / 100) * H }));
    for (let it = 0; it < 300; it++) {
      for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
        const A = items[a], B = items[b];
        const dx = B.x - A.x, dy = B.y - A.y, dist = Math.hypot(dx, dy) || 1, min = (A.d + B.d) / 2 + 12;
        if (dist < min) { const p = (min - dist) / 2, ux = dx / dist, uy = dy / dist; A.x -= ux * p; A.y -= uy * p; B.x += ux * p; B.y += uy * p; }
      }
      items.forEach((i) => { i.x = Math.max(i.d / 2 + 4, Math.min(W - i.d / 2 - 4, i.x)); i.y = Math.max(i.d / 2 + 26, Math.min(H - i.d / 2 - 4, i.y)); });
    }
    items.forEach(({ l, d, x, y }) => {
      Object.assign(l.btn.style, { width: d + "px", height: d + "px", left: x - d / 2 + "px", top: y - d / 2 + "px" });
      l.d = d; l.x = x; l.y = y;
      const key = Math.round(d) + ":" + (l.ci === selectedCampus());
      if (l.drawn !== key) { paintLens(l.btn, l.ci, d); l.drawn = key; }
      l.btn.setAttribute("aria-pressed", String(l.ci === selectedCampus()));
    });
    const sel = lenses.find((l) => l.ci === selectedCampus());
    annot.hidden = !sel;
    if (sel) {
      const pad = 9;
      Object.assign(annot.style, { left: sel.x - sel.d / 2 - pad + "px", top: sel.y - sel.d / 2 - pad + "px", width: sel.d + pad * 2 + "px", height: sel.d + pad * 2 + "px" });
      annot.querySelector("span").textContent = `SELECTED · ${areaInfo().short.toUpperCase()}`;
    }
  }

  /* =====================================================================
   * 5. Tabs and the card viewer (index of cards that open into panels)
   * ===================================================================== */
  function showTab(tab, { scroll = false } = {}) {
    S.tab = tab;
    document.querySelectorAll(".tab-page").forEach((p) => { p.hidden = p.dataset.page !== tab; });
    document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-current", String(b.dataset.tab === tab)));
    if (tab === "explore") { layoutCollage(); S.open ? openExplore(S.open, false) : renderExploreIndex(); }
    if (tab === "questions") { S.q ? openQuestion(S.q, false) : renderQIndex(); }
    if (tab === "insights") renderInsights();
    if (tab === "methods") renderMethods();
    writeUrl();
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Shared viewer bar: back, numbered tabs, previous and next
  function viewerBar(list, current, labelFor, onOpen, onBack, backLabel) {
    const i = list.indexOf(current);
    const bar = document.createElement("div");
    bar.className = "viewer-bar";
    bar.innerHTML = `<button type="button" class="back">&larr; ${backLabel}</button>
      <div class="dots">${list.map((id, k) => `<button type="button" data-id="${id}" title="${esc(labelFor(id))}" aria-current="${id === current}">${labelFor(id, true)}</button>`).join("")}<span class="dot-title mono">${esc(labelFor(current))}</span></div>`;
    bar.querySelector(".back").addEventListener("click", onBack);
    bar.querySelectorAll(".dots button").forEach((b) => b.addEventListener("click", () => onOpen(b.dataset.id)));
    return bar;
  }

  // The panel with a previous arrow on its left and a next arrow on its right.
  // The arrows stay in the middle of the screen while the panel scrolls.
  function viewerStage(panel, list, current, labelFor, onOpen) {
    const i = list.indexOf(current);
    const prevId = list[(i + list.length - 1) % list.length], nextId = list[(i + 1) % list.length];
    const stage = document.createElement("div");
    stage.className = "stage";
    stage.innerHTML = `<div class="side"><button type="button" class="side-arrow prev" aria-label="Previous: ${esc(labelFor(prevId))}" title="${esc(labelFor(prevId))}">&larr;</button></div>
      <div class="stage-main"></div>
      <div class="side"><button type="button" class="side-arrow next" aria-label="Next: ${esc(labelFor(nextId))}" title="${esc(labelFor(nextId))}">&rarr;</button></div>`;
    stage.querySelector(".stage-main").appendChild(panel);
    stage.querySelector(".prev").addEventListener("click", () => onOpen(prevId));
    stage.querySelector(".next").addEventListener("click", () => onOpen(nextId));
    return stage;
  }

  // Rebuild a viewer without moving the page: hold its height while the new
  // panel is drawn, then put the scroll position back where it was.
  function keepPlace(viewer, build) {
    const y = scrollY;
    viewer.style.minHeight = viewer.offsetHeight + "px";
    build();
    window.scrollTo({ top: y, behavior: "instant" });
    requestAnimationFrame(() => { viewer.style.minHeight = ""; });
  }
  function scrollToMain() {
    const top = $("main").getBoundingClientRect().top + scrollY - document.querySelector(".topbar").offsetHeight - 8;
    if (scrollY > top) window.scrollTo({ top, behavior: "smooth" });
  }
  addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const viewer = S.tab === "explore" && S.open ? $("explore-viewer") : S.tab === "questions" && S.q ? $("q-viewer") : null;
    if (!viewer) return;
    if (e.key === "ArrowRight") viewer.querySelector(".next")?.click();
    if (e.key === "ArrowLeft") viewer.querySelector(".prev")?.click();
    if (e.key === "Escape") viewer.querySelector(".back")?.click();
  });

  CG.app = { viewerStage, keepPlace, S, $, fmt$, fmtK, fmtN, fmt1, fmtPct, fmtPctPlain, esc, listAnd, median, mean, groupBy, winners,
    filtered, summarize, premium, areaInfo, inArea, campusName, campusShort, cityName, viewerBar, scrollToMain,
    writeUrl, showTab, get ROWS() { return ROWS; }, get VALID() { return VALID; }, get CAMPUSES() { return CAMPUSES; },
    get CITIES() { return CITIES; }, get YEARS() { return YEARS; }, PRICE_MIN, PRICE_MAX, SQFT_MIN, SQFT_MAX,
    AREA_SLIDER_MAX, MILE_M, RINGS, BIN_EDGES, MIN_BIN_N, REFERENCE, ESRI, RAMP, MONTHS };

  /* ---------- placeholders filled by the parts below ---------- */
  let renderExploreIndex, openExplore, renderQIndex, openQuestion, renderInsights, renderMethods, onFiltersChanged;
  CG.register = (o) => {
    ({ renderExploreIndex = renderExploreIndex, openExplore = openExplore, renderQIndex = renderQIndex,
      openQuestion = openQuestion, renderInsights = renderInsights, renderMethods = renderMethods,
      onFiltersChanged = onFiltersChanged } = o);
  };

  /* =====================================================================
   * 6. Filters and key numbers
   * ===================================================================== */
  function setArea(area) {
    S.area = area;
    syncFilterControls();
    filtersChanged();
  }
  CG.app.setArea = setArea;

  function segmented(id, key) {
    const box = $(id);
    box.innerHTML = ["any", "yes", "no", "unknown"].map((v) =>
      `<button type="button" data-v="${v}" aria-pressed="false">${v === "any" ? "Any" : v[0].toUpperCase() + v.slice(1)}</button>`).join("");
    box.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { S[key] = b.dataset.v; syncFilterControls(); filtersChanged(); }));
  }

  function buildFilters() {
    const area = $("f-area");
    area.innerHTML = `<option value="all">All 11 campus areas</option>
      <optgroup label="Campus areas">${CAMPUSES.map((c, i) => `<option value="c${i}">${esc(c.short)} (${esc(c.name)})</option>`).join("")}</optgroup>
      <optgroup label="Cities">${CITIES.map((c) => `<option value="t${c.i}">${esc(c.name)}</option>`).join("")}</optgroup>`;
    area.addEventListener("change", () => setArea(area.value));
    $("f-year").innerHTML = `<option value="all">All years</option>` + YEARS.map((y) => `<option value="${y}">${y}</option>`).join("");
    $("f-year").addEventListener("change", (e) => { S.year = e.target.value; filtersChanged(); });
    $("f-beds").innerHTML = `<option value="all">Any number</option>` + [1, 2, 3, 4, 5].map((b) => `<option value="${b}">Exactly ${b}</option>`).join("") + `<option value="6+">6 or more</option>`;
    $("f-beds").addEventListener("change", (e) => { S.beds = e.target.value; filtersChanged(); });

    const clampPrice = (v, d) => Number.isFinite(v) ? Math.min(PRICE_MAX, Math.max(PRICE_MIN, v)) : d;
    $("f-pmin").addEventListener("change", (e) => { S.pmin = clampPrice(+e.target.value, PRICE_MIN); syncFilterControls(); filtersChanged(); });
    $("f-pmax").addEventListener("change", (e) => { S.pmax = clampPrice(+e.target.value, PRICE_MAX); syncFilterControls(); filtersChanged(); });

    // living area: two range sliders and two number inputs kept in sync
    const setAreaRange = (lo, hi, from) => {
      lo = Math.max(0, Math.min(AREA_SLIDER_MAX, Math.round(lo / 50) * 50 || 0));
      hi = Math.max(0, Math.min(AREA_SLIDER_MAX, Math.round(hi / 50) * 50 || 0));
      if (lo > hi) { if (from === "min") hi = lo; else lo = hi; }
      S.amin = lo; S.amax = hi;
      syncFilterControls();
      filtersChanged();
    };
    $("f-amin-r").addEventListener("input", (e) => setAreaRange(+e.target.value, S.amax, "min"));
    $("f-amax-r").addEventListener("input", (e) => setAreaRange(S.amin, +e.target.value, "max"));
    $("f-amin").addEventListener("change", (e) => setAreaRange(+e.target.value, S.amax, "min"));
    $("f-amax").addEventListener("change", (e) => setAreaRange(S.amin, +e.target.value, "max"));

    segmented("f-basement", "bsmt");
    segmented("f-fireplace", "fp");

    $("campus-chips").innerHTML = `<button type="button" data-a="all">All areas</button>` +
      CAMPUSES.map((c, i) => `<button type="button" data-a="c${i}" title="${esc(c.name)}">${esc(c.short)}</button>`).join("");
    $("campus-chips").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => setArea(b.dataset.a)));

    $("reset-filters").addEventListener("click", () => {
      Object.assign(S, { area: "all", year: "all", beds: "all", pmin: PRICE_MIN, pmax: PRICE_MAX, amin: 0, amax: AREA_SLIDER_MAX, bsmt: "any", fp: "any" });
      syncFilterControls();
      filtersChanged();
    });
    $("copy-link").addEventListener("click", async () => {
      writeUrl();
      let ok = false;
      try { await navigator.clipboard.writeText(location.href); ok = true; } catch (e) { ok = false; }
      $("copy-label").textContent = ok ? "LINK COPIED" : "COPY THE ADDRESS BAR";
      setTimeout(() => { $("copy-label").textContent = "COPY LINK"; }, 2200);
    });
  }

  function syncFilterControls() {
    $("f-area").value = S.area;
    $("f-year").value = S.year;
    $("f-beds").value = S.beds;
    $("f-pmin").value = S.pmin;
    $("f-pmax").value = S.pmax;
    $("f-amin-r").value = S.amin; $("f-amax-r").value = S.amax;
    $("f-amin").value = S.amin; $("f-amax").value = S.amax;
    const pct = (v) => (v / AREA_SLIDER_MAX) * 100;
    Object.assign($("area-fill").style, { left: pct(S.amin) + "%", width: pct(S.amax) - pct(S.amin) + "%" });
    for (const [id, key] of [["f-basement", "bsmt"], ["f-fireplace", "fp"]])
      $(id).querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S[key])));
    $("campus-chips").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.a === S.area)));
    const notes = [];
    if (S.pmin > S.pmax) notes.push("The minimum price is above the maximum, so no sale can match.");
    if (areaFilterOn()) notes.push(`Living area: ${fmtN(S.amin)} to ${S.amax >= AREA_SLIDER_MAX ? "6,000 or more" : fmtN(S.amax)} sq ft. Sales with no recorded living area are left out while this filter is set.`);
    if (S.bsmt === "unknown" || S.fp === "unknown") notes.push("Unknown means the source left the field blank; it is not counted as No.");
    $("filter-note").textContent = notes.join(" ");
  }

  function renderKeyNumbers() {
    const rows = filtered();
    const s = summarize(rows);
    const a = areaInfo();
    const k = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    if (!rows.length) {
      $("key-numbers").innerHTML = `<div class="empty-key"><dt>NO SALES MATCH THESE FILTERS</dt><dd>Try a wider price or living area range, or press Reset.</dd></div>`;
      return;
    }
    $("key-numbers").innerHTML =
      k("SHOWING", `<span class="mincho">${esc(a.short)}</span>`) +
      k("SALES", fmtN(s.n)) + k("MEDIAN PRICE", fmt$(s.medPrice)) +
      k("MEDIAN $ / SQ FT", fmt$(s.medPpsf)) + k("MEDIAN DAYS ON MARKET", s.medDom == null ? "n/a" : fmt1(s.medDom));
    $("explore-showing").textContent = "SHOWING · " + a.name.toUpperCase();
  }

  let ftimer;
  function filtersChanged() {
    renderKeyNumbers();
    layoutCollage();
    clearTimeout(ftimer);
    ftimer = setTimeout(() => {
      drawBand();
      if (onFiltersChanged) onFiltersChanged();
      writeUrl();
    }, 60);
  }

  /* =====================================================================
   * 7. Theme
   * ===================================================================== */
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    $("theme-label").textContent = t === "dark" ? "LIGHT" : "DARK";
    $("theme-toggle").setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode");
    try { localStorage.setItem("cg-theme", t); } catch (e) { /* storage can be unavailable */ }
    document.dispatchEvent(new CustomEvent("cg-theme", { detail: t }));
  }
  CG.app.theme = () => document.documentElement.dataset.theme;

  function measureTop() {
    const bar = document.querySelector(".topbar");
    if (bar) document.documentElement.style.setProperty("--top-h", bar.offsetHeight + "px");
  }

  /* =====================================================================
   * 8. Boot
   * ===================================================================== */
  pixelNoise();
  let saved = null;
  try { saved = localStorage.getItem("cg-theme"); } catch (e) { saved = null; }
  applyTheme(saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  $("theme-toggle").addEventListener("click", () => applyTheme(CG.app.theme() === "dark" ? "light" : "dark"));
  measureTop();
  addEventListener("resize", () => {
    measureTop();
    layoutCollage();
    clearTimeout(drawBand.r);
    drawBand.r = setTimeout(() => { drawBand(); document.dispatchEvent(new Event("cg-resize")); }, 200);
  });

  // Start downloading at once, but wait until every script on the page has run
  // (explore.js, questions.js and insights.js register their parts after this file).
  const domReady = new Promise((res) => document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", res, { once: true }) : res());
  Promise.all([fetch(DATA_URL).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }), domReady])
    .then(([raw]) => {
      prepare(raw);
      readUrl();
      buildFilters();
      syncFilterControls();
      buildCollage();
      document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => {
        S.open = ""; S.q = "";
        showTab(b.dataset.tab, { scroll: true });
      }));
      $("home-link").addEventListener("click", (e) => { e.preventDefault(); S.open = ""; S.q = ""; showTab("explore", { scroll: true }); });
      document.dispatchEvent(new Event("cg-ready"));
      renderKeyNumbers();
      showTab(S.tab);
      drawBand();
      measureTop();
      $("loading").classList.add("done");
    })
    .catch((err) => {
      $("loading").innerHTML = `<span class="mono">COULD NOT LOAD THE DATA (${esc(err.message)}). PLEASE RELOAD THE PAGE.</span>`;
    });
})();
