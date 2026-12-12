/* Campus Gravity, Explore tab: five cards that follow the filters. */
(() => {
  "use strict";
  const CG = window.CG;
  const A = CG.app;
  const { $, S, fmt$, fmtK, fmtN, fmt1, fmtPct, esc } = A;

  const CARDS = [
    { id: "map", label: "MAP", title: "The gravity field" },
    { id: "curve", label: "CURVE", title: "The gravity curve" },
    { id: "premium", label: "PREMIUM", title: "Who pulls hardest" },
    { id: "compare", label: "COMPARE", title: "Side by side" },
    { id: "table", label: "TABLE", title: "Every area, sortable" },
  ];
  const ids = CARDS.map((c) => c.id);
  const card = (id) => CARDS.find((c) => c.id === id);
  const labelFor = (id, short) => short ? "0" + (ids.indexOf(id) + 1) : card(id).label;
  const refIdx = () => A.CAMPUSES.findIndex((c) => c.short === A.REFERENCE);
  // Leaflet draws on a canvas, which cannot read CSS variables, so read them here
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const emptyMsg = `<div class="empty"><p class="mono">NO SALES MATCH THESE FILTERS</p><p>Widen the price or living area range, choose Any for basement or fireplace, or press Reset in the filters.</p></div>`;

  function campusStats(rows) {
    const g = A.groupBy(rows, (r) => r.campus);
    return A.CAMPUSES.map((c, i) => ({ i, rows: g.get(i) || [] }));
  }
  function binsFor(rows) {
    const out = [];
    for (let b = 0; b < A.BIN_EDGES.length - 1; b++) {
      const lo = A.BIN_EDGES[b], hi = A.BIN_EDGES[b + 1];
      const inBin = rows.filter((r) => r.ppsf && r.miles >= lo && r.miles < hi);
      if (inBin.length >= A.MIN_BIN_N) out.push({ lo, hi, n: inBin.length, x: A.median(inBin.map((r) => r.miles)), y: A.median(inBin.map((r) => r.ppsf)) });
    }
    return out;
  }

  /* ---------------- index ---------------- */
  function teasers() {
    const rows = A.filtered(), all = A.filtered({ ignoreArea: true });
    const a = A.areaInfo();
    const s = A.summarize(rows);
    const camp = a.campus ?? refIdx();
    const pr = A.premium(all.filter((r) => r.campus === camp));
    const ranked = campusStats(all).map((c) => ({ i: c.i, p: A.premium(c.rows).premium })).filter((d) => d.p != null).sort((x, y) => y.p - x.p);
    const top = ranked[0];
    const [ca, cb] = compareAreas();
    return {
      map: [rows.length ? fmtN(s.n) : "0", rows.length ? `sales in ${a.short}` : "no sales match"],
      curve: [pr.nearMed && pr.farMed ? `${fmt$(pr.nearMed)} → ${fmt$(pr.farMed)}` : "n/a", `${A.campusShort(camp)} $ / sq ft, within 1 mi vs 4+ mi`],
      premium: [top ? `<mark>${fmtPct(top.p, 0)}</mark>` : "n/a", top ? `${A.campusShort(top.i)} pulls hardest of ${ranked.length}` : "too few sales to rank"],
      compare: [`<span class="mincho">${esc(A.areaInfo(ca).short)}</span> vs <span class="mincho">${esc(A.areaInfo(cb).short)}</span>`, "median price and sales, side by side"],
      table: [S.tg === "city" ? "18 cities" : "11 campus areas", "click any column to sort"],
    };
  }

  function renderExploreIndex() {
    S.open = "";
    $("explore-viewer").hidden = true;
    $("explore-index").hidden = false;
    destroyMap();
    const t = teasers();
    $("explore-grid").innerHTML = CARDS.map((c, i) => `
      <button type="button" class="icard" data-id="${c.id}">
        <span class="open mono">OPEN</span>
        <span><span class="mono kicker">(0${i + 1}) ${c.label}</span><span class="icard-title">${c.title}</span></span>
        <span><span class="teaser">${t[c.id][0]}</span><span class="sub">${t[c.id][1]}</span></span>
      </button>`).join("");
    $("explore-grid").querySelectorAll(".icard").forEach((b) => b.addEventListener("click", () => openExplore(b.dataset.id)));
    A.writeUrl();
  }

  /* ---------------- panel ---------------- */
  const INTRO = {
    map: "Choose a location to filter everything on this tab. With all areas showing, each circle is a campus landmark sized by its number of sales; zoom in and each square is a city, placed at the median location of its sales. Choose one to zoom in: every dot is then one sale, shaded by its price per square foot (see the key). Rings mark 1, 2, 4 and 8 miles from the landmark.",
    curve: "Median price per square foot by straight-line distance from each campus landmark, for sales that pass the filters. The selected campus is in the accent color and Illinois in the reference color; the other campuses are gray. A distance band is plotted only when it has at least 15 sales. Click a gray line to select that campus.",
    premium: "Campus premium compares the median price per square foot within 1 mile of campus with homes 4 or more miles away, for sales that pass the filters. +50% means close-in homes cost half again as much per square foot. A campus needs at least 15 sales on each side to be ranked.",
    compare: "Choose any two campus areas or cities. Both columns use the same filters (everything except Area), so the numbers are directly comparable.",
    table: "Every campus area or city under the current filters (everything except Area). Click a column header to sort; click it again to reverse. The selected area is highlighted.",
  };

  // scroll = true when opened from a card; switching between panels keeps the page still
  function openExplore(id, scroll = true) {
    if (!card(id)) return renderExploreIndex();
    S.open = id;
    $("explore-index").hidden = true;
    const v = $("explore-viewer");
    const wasOpen = !v.hidden;
    v.hidden = false;
    const build = () => {
      v.innerHTML = "";
      const go = (n) => openExplore(n, false);
      v.appendChild(A.viewerBar(ids, id, labelFor, go, renderExploreIndex, "ALL CARDS"));
      const i = ids.indexOf(id);
      const panel = document.createElement("article");
      panel.className = "panel";
      panel.innerHTML = `<p class="mono kicker">(0${i + 1}) ${card(id).label}</p><h2>${card(id).title}</h2><p class="intro">${INTRO[id]}</p><div class="panel-body" id="ex-body"></div>`;
      v.appendChild(A.viewerStage(panel, ids, id, (x) => card(x).title, go));
      if (id !== "map") destroyMap();
      renderPanel();
    };
    if (wasOpen && !scroll) A.keepPlace(v, build); else build();
    A.writeUrl();
    if (scroll) A.scrollToMain();
  }

  function renderPanel() {
    const body = $("ex-body");
    if (!body) return;
    ({ map: renderMap, curve: renderCurve, premium: renderPremium, compare: renderCompare, table: renderTable })[S.open](body);
  }

  /* ---------------- 01 map ---------------- */
  let map, layer, tiles;
  function destroyMap() { if (map) { map.remove(); map = null; } }
  function tileUrl() {
    return A.ESRI + (CG.app.theme() === "dark" ? "Canvas/World_Dark_Gray_Base" : "Canvas/World_Light_Gray_Base") + "/MapServer/tile/{z}/{y}/{x}";
  }
  function colorFor(v) {
    const ramp = A.RAMP[CG.app.theme() === "dark" ? "dark" : "light"];
    let i = 0;
    while (i < CG.BREAKS.length && v >= CG.BREAKS[i]) i++;
    return ramp[i];
  }

  function renderMap(body) {
    const a = A.areaInfo();
    if (!map || !body.querySelector("#map")) {
      destroyMap();
      body.innerHTML = `<div class="map-layout">
          <div class="lens-map"><div id="map" role="application" aria-label="Map filter. Choose a campus or city."></div>
            <div class="zoom"><button type="button" id="zoom-in" aria-label="Zoom in">+</button><button type="button" id="zoom-out" aria-label="Zoom out">&minus;</button></div></div>
          <aside class="field-side"><div id="map-side"></div><div class="map-legend" id="map-legend"></div></aside>
        </div>`;
      map = L.map("map", { preferCanvas: true, zoomControl: false, scrollWheelZoom: false, attributionControl: false, zoomSnap: 0.25 });
      map.fitBounds(L.latLngBounds(A.CAMPUSES.map((c) => [c.lat, c.lon])).pad(0.15));
      tiles = L.tileLayer(tileUrl(), { maxZoom: 16 }).addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on("click", () => map.scrollWheelZoom.enable());
      $("zoom-in").addEventListener("click", () => map.zoomIn());
      $("zoom-out").addEventListener("click", () => map.zoomOut());
    }
    tiles.setUrl(tileUrl());
    layer.clearLayers();
    const side = $("map-side"), legend = $("map-legend");
    const rows = A.filtered();

    if (a.kind === "all") {
      const all = A.filtered({ ignoreArea: true });
      const byCampus = A.groupBy(all, (r) => r.campus), byCity = A.groupBy(all, (r) => r.city);
      const maxN = Math.max(1, ...A.CAMPUSES.map((c, i) => (byCampus.get(i) || []).length));
      // city squares appear once the map is zoomed in far enough to separate them
      const cityLayer = L.layerGroup();
      A.CITIES.forEach((c) => {
        const n = (byCity.get(c.i) || []).length;
        cityLayer.addLayer(L.marker([c.lat, c.lon], { icon: L.divIcon({ className: "city-pt", iconSize: [10, 10] }), keyboard: true, title: c.name })
          .bindTooltip(`<b>${esc(c.name)}</b><br>${fmtN(n)} sales<br>click to filter`, { direction: "top", className: "map-tip" })
          .on("click", () => A.setArea("t" + c.i)));
      });
      layer.addLayer(cityLayer);
      const toggleCities = () => { const el = map.getPane("markerPane"); if (el) el.classList.toggle("hide-cities", map.getZoom() < 6); };
      map.off("zoomend", map._cgCities);
      map._cgCities = toggleCities;
      map.on("zoomend", toggleCities);
      A.CAMPUSES.forEach((c, i) => {
        const n = (byCampus.get(i) || []).length;
        const s = A.summarize(byCampus.get(i) || []);
        const r = 5 + 9 * Math.sqrt(n / maxN);
        layer.addLayer(L.circleMarker([c.lat, c.lon], { radius: r, color: cssVar("--ink"), weight: 1.5, fillColor: cssVar("--accent"), fillOpacity: 0.8 })
          .bindTooltip(`<b>${esc(c.name)}</b><br>${fmtN(n)} sales \u00b7 median ${fmt$(s.medPrice)}<br>click to filter`, { direction: "top", className: "map-tip" })
          .on("click", () => A.setArea("c" + i)));
      });
      map.flyToBounds(L.latLngBounds(A.CAMPUSES.map((c) => [c.lat, c.lon])).pad(0.12), { duration: 0.8 });
      toggleCities();
      // the same choices as a list, which is easier on a crowded map and with a keyboard
      const order = A.CAMPUSES.map((c, i) => i).sort((x, y) => A.campusShort(x).localeCompare(A.campusShort(y)));
      side.innerHTML = `<p class="insight"><span class="tag">MAP FILTER</span>Choose a circle on the map, or a name below, to filter the whole Explore tab. Zoom in to see each city as a square.</p>
        <ul class="place-list">${order.map((i) => `<li><button type="button" class="place" data-a="c${i}"><span class="mincho">${esc(A.campusShort(i))}</span><span class="mono">${fmtN((byCampus.get(i) || []).length)}</span></button>
          <span class="place-cities">${A.CITIES.filter((c) => c.campus === i).map((c) => `<button type="button" class="place-city" data-a="t${c.i}">${esc(c.name.split(",")[0])}</button>`).join("")}</span></li>`).join("")}</ul>`;
      side.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => A.setArea(b.dataset.a)));
      legend.innerHTML = `<span class="mono">KEY</span> circle size = number of sales that pass the filters; numbers in the list are the same counts`;
      return;
    }

    // one area: every sale as a dot, rings around the campus landmark
    const camp = A.CAMPUSES[a.campus];
    if (!rows.length) {
      side.innerHTML = emptyMsg;
    } else {
      const sorted = rows.slice().sort((x, y) => (x.ppsf || 0) - (y.ppsf || 0));
      const renderer = L.canvas({ padding: 0.3 });
      sorted.forEach((r) => {
        layer.addLayer(L.circleMarker([r.lat, r.lon], { renderer, radius: 3.2, stroke: false, fillColor: r.ppsf ? colorFor(r.ppsf) : "#9B9A94", fillOpacity: r.ppsf ? 0.9 : 0.5 })
          .bindPopup(() => `<b>${fmt$(r.price)}</b><br>${esc(A.cityName(r.city))}<br>${r.ppsf ? fmt$(r.ppsf) + " per sq ft · " + fmtN(r.sqft) + " sq ft<br>" : ""}${r.beds ?? "?"} bd / ${r.baths ?? "?"} ba · built ${r.year_built ?? "?"}<br>${r.miles} mi to campus · sold ${r.date ?? "n/a"}${r.dom != null ? "<br>" + r.dom + " days on market" : ""}`));
      });
      const pr = A.premium(rows);
      const s = A.summarize(rows);
      const pull = pr.premium == null ? "Too few sales near or far from campus to measure its pull."
        : `Homes within a mile of campus cost <mark>${Math.round(Math.abs(pr.premium) * 100)}% ${pr.premium < 0 ? "less" : "more"}</mark> per square foot than homes 4+ miles out (${fmt$(pr.nearMed)} vs ${fmt$(pr.farMed)}).`;
      side.innerHTML = `<p class="insight"><span class="tag">${esc(a.short.toUpperCase())}</span>${fmtN(s.n)} sales, median ${fmt$(s.medPrice)}. ${pull}</p>
        <button type="button" class="ghost" id="map-all">&larr; ALL AREAS</button>`;
      $("map-all").addEventListener("click", () => A.setArea("all"));
    }
    A.RINGS.forEach((r) => {
      layer.addLayer(L.circle([camp.lat, camp.lon], { radius: r * A.MILE_M, color: cssVar("--accent"), weight: 1, opacity: 0.8, dashArray: "3 5", fill: false, interactive: false }));
      layer.addLayer(L.marker([camp.lat + (r * A.MILE_M) / 111320, camp.lon], { interactive: false, icon: L.divIcon({ className: "ring-label", html: `${r} MI`, iconSize: [44, 14], iconAnchor: [-4, 16] }) }));
    });
    layer.addLayer(L.marker([camp.lat, camp.lon], { interactive: false, icon: L.divIcon({ className: "campus-mark", html: `<span>${esc(camp.short.toUpperCase())}</span>`, iconSize: [22, 22], iconAnchor: [11, 11] }) }));
    const target = a.kind === "city" ? [A.CITIES[a.i].lat, A.CITIES[a.i].lon] : [camp.lat, camp.lon];
    map.flyToBounds(L.latLng(target[0], target[1]).toBounds(3.4 * A.MILE_M * 2), { duration: 0.9 });
    const ramp = A.RAMP[CG.app.theme() === "dark" ? "dark" : "light"];
    legend.innerHTML = `<span class="mono">KEY</span> price per square foot; each shade holds one sixth of all valid sales
      <div class="ramp">${ramp.map((c) => `<span style="background:${c}"></span>`).join("")}</div>
      <div class="ticks">${CG.BREAKS.map((b) => `<span>$${Math.round(b)}</span>`).join("")}</div>
      <div class="muted-note">gray = living area missing or outside 200 to 20,000 sq ft</div>`;
  }

  /* ---------------- 02 curve ---------------- */
  function renderCurve(body) {
    const all = A.filtered({ ignoreArea: true });
    if (!all.length) { body.innerHTML = emptyMsg; return; }
    const sel = A.areaInfo().campus, ref = refIdx();
    body.innerHTML = `<div class="legend-row">${sel != null ? `<span style="--c:var(--accent)">${esc(A.campusShort(sel))} (selected)</span>` : ""}${sel !== ref ? `<span style="--c:var(--ref)">${A.REFERENCE} (reference)</span>` : ""}<span style="--c:var(--context)">other campuses</span></div><div class="chart" id="curve-chart"></div>`;
    const series = campusStats(all).map((c) => ({
      name: A.campusName(c.i), short: A.campusShort(c.i), role: c.i === sel ? "sel" : c.i === ref ? "ref" : null,
      onClick: () => A.setArea("c" + c.i),
      points: binsFor(c.rows).map((b) => ({ x: b.x, y: b.y, tip: `<b>${esc(A.campusShort(c.i))}</b>, ${b.lo} to ${b.hi} mi<br>median ${fmt$(b.y)} per sq ft<br>${fmtN(b.n)} sales` })),
    }));
    CG.lines($("curve-chart"), { title: "Median price per square foot by distance from campus", series, xMax: 15, xTitle: "MILES FROM THE CAMPUS LANDMARK (STRAIGHT LINE)", yTitle: "$ / SQ FT", yFmt: (v) => "$" + v });
  }

  /* ---------------- 03 premium ---------------- */
  function renderPremium(body) {
    const all = A.filtered({ ignoreArea: true });
    if (!all.length) { body.innerHTML = emptyMsg; return; }
    const sel = A.areaInfo().campus, ref = refIdx();
    const stats = campusStats(all).map((c) => ({ i: c.i, ...A.premium(c.rows) }));
    const ranked = stats.filter((d) => d.premium != null).sort((a, b) => b.premium - a.premium);
    body.innerHTML = `<div class="chart" id="premium-chart"></div><p class="muted-note" id="premium-note"></p>`;
    CG.bars($("premium-chart"), {
      title: "Campus premium: price per sq ft within 1 mile vs 4 or more miles",
      lollipop: true, labelClass: "c-row mincho",
      items: ranked.map((d) => ({
        label: A.campusShort(d.i), value: d.premium, i: d.i, role: d.i === sel ? "answer" : d.i === ref ? "ref" : null,
        tip: `<b>${esc(A.campusName(d.i))}</b><br>within 1 mi: ${fmt$(d.nearMed)} per sq ft (${fmtN(d.nNear)} sales)<br>4+ mi: ${fmt$(d.farMed)} per sq ft (${fmtN(d.nFar)} sales)<br>click to select`,
      })),
      fmt: (v) => fmtPct(v, 0), axisFmt: (v) => Math.round(v * 100) + "%", xTitle: "CAMPUS PREMIUM (%)",
      onClick: (d) => A.setArea("c" + d.i),
    });
    const missing = stats.filter((d) => d.premium == null).map((d) => A.campusShort(d.i));
    $("premium-note").textContent = missing.length ? `Not ranked under these filters (fewer than ${A.MIN_BIN_N} sales within 1 mile or 4+ miles out): ${missing.join(", ")}.` : "";
  }

  /* ---------------- 04 compare ---------------- */
  function compareAreas() {
    const def = A.areaInfo().kind !== "all" ? S.area : "c" + refIdx();
    const ca = S.ca || def;
    const cb = S.cb || (ca === "c" + A.CAMPUSES.findIndex((c) => c.short === "Michigan") ? "c" + refIdx() : "c" + A.CAMPUSES.findIndex((c) => c.short === "Michigan"));
    return [ca, cb];
  }
  function renderCompare(body) {
    const [ca, cb] = compareAreas();
    const opts = (v) => `<optgroup label="Campus areas">${A.CAMPUSES.map((c, i) => `<option value="c${i}" ${v === "c" + i ? "selected" : ""}>${esc(c.short)}</option>`).join("")}</optgroup><optgroup label="Cities">${A.CITIES.map((c) => `<option value="t${c.i}" ${v === "t" + c.i ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</optgroup>`;
    const all = A.filtered({ ignoreArea: true });
    const col = (area) => {
      const rows = all.filter((r) => A.inArea(r, area));
      const s = A.summarize(rows), p = A.premium(rows);
      return { s, p, info: A.areaInfo(area) };
    };
    const L1 = col(ca), R1 = col(cb);
    const metric = (label, a, b, fmt) => `<tr><th scope="row" class="mono">${label}</th><td class="num">${fmt(a)}</td><td class="num">${fmt(b)}</td></tr>`;
    body.innerHTML = `<div class="compare-pick">
        <label class="field"><span class="mono">AREA A</span><select id="cmp-a">${opts(ca)}</select></label>
        <span class="vs mono">VS</span>
        <label class="field"><span class="mono">AREA B</span><select id="cmp-b">${opts(cb)}</select></label>
      </div>
      <div class="compare-cols">
        ${[L1, R1].map((c, k) => `<div class="cmp-card ${k ? "b" : "a"}"><p class="mono kicker">${k ? "B" : "A"}</p><h3 class="mincho">${esc(c.info.short)}</h3>
          <dl><div><dt class="mono">MEDIAN PRICE</dt><dd>${fmt$(c.s.medPrice)}</dd></div><div><dt class="mono">SALES</dt><dd>${fmtN(c.s.n)}</dd></div></dl></div>`).join("")}
      </div>
      <table class="cmp-table"><caption class="sr-only">More measures for the two areas</caption>
        <thead><tr><th></th><th scope="col" class="num mincho">${esc(L1.info.short)}</th><th scope="col" class="num mincho">${esc(R1.info.short)}</th></tr></thead>
        <tbody>
          ${metric("MEDIAN $ / SQ FT", L1.s.medPpsf, R1.s.medPpsf, fmt$)}
          ${metric("MEDIAN DAYS ON MARKET", L1.s.medDom, R1.s.medDom, fmt1)}
          ${metric("MEDIAN YEAR BUILT", L1.s.medYear, R1.s.medYear, (v) => v == null ? "n/a" : String(Math.round(v)))}
          ${metric("MEDIAN MILES TO CAMPUS", L1.s.medMiles, R1.s.medMiles, fmt1)}
          ${metric("CAMPUS PREMIUM", L1.p.premium, R1.p.premium, (v) => fmtPct(v, 0))}
        </tbody></table>
      <div class="chart" id="cmp-chart"></div>`;
    $("cmp-a").addEventListener("change", (e) => { S.ca = e.target.value; renderCompare(body); A.writeUrl(); });
    $("cmp-b").addEventListener("change", (e) => { S.cb = e.target.value; renderCompare(body); A.writeUrl(); });
    if (L1.s.n && R1.s.n) {
      CG.bars($("cmp-chart"), {
        title: "Median sale price, side by side", labelClass: "c-row mincho",
        items: [L1, R1].map((c, k) => ({ label: c.info.short, value: c.s.medPrice, role: k ? "ref" : "sel", tip: `<b>${esc(c.info.name)}</b><br>median ${fmt$(c.s.medPrice)}<br>${fmtN(c.s.n)} sales` })),
        fmt: fmt$, axisFmt: fmtK, xTitle: "MEDIAN SALE PRICE ($)", valW: 90, rowH: 34,
      });
    } else {
      $("cmp-chart").innerHTML = emptyMsg;
    }
  }

  /* ---------------- 05 table ---------------- */
  const tableState = { key: "n", dir: "desc" };
  function renderTable(body) {
    const all = A.filtered({ ignoreArea: true });
    const a = A.areaInfo();
    body.innerHTML = `<div class="seg-row" role="group" aria-label="Group rows by" id="tg">
        <button type="button" data-v="campus" aria-pressed="${S.tg !== "city"}">Campus areas</button>
        <button type="button" data-v="city" aria-pressed="${S.tg === "city"}">Cities</button></div>
      <div class="table-wrap" id="tbl"></div>`;
    $("tg").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { S.tg = b.dataset.v; renderTable(body); A.writeUrl(); }));
    if (!all.length) { $("tbl").innerHTML = emptyMsg; return; }
    const byCity = S.tg === "city";
    const groups = A.groupBy(all, (r) => byCity ? r.city : r.campus);
    const list = byCity ? A.CITIES.map((c) => c.i) : A.CAMPUSES.map((c, i) => i);
    const rows = list.map((k) => {
      const g = groups.get(k) || [];
      const s = A.summarize(g);
      const sel = byCity ? a.kind === "city" && a.i === k : a.kind === "campus" && a.i === k;
      return { name: byCity ? A.cityName(k) : A.campusShort(k), n: s.n, medPrice: s.medPrice, medPpsf: s.medPpsf, medDom: s.medDom, medMiles: s.medMiles, _role: sel ? "sel" : "" };
    });
    CG.table($("tbl"), {
      caption: `Results by ${byCity ? "city" : "campus area"}`, rows, state: tableState,
      cols: [
        { key: "name", label: byCity ? "City" : "Campus area" },
        { key: "n", label: "Sales", num: true, fmt: fmtN },
        { key: "medPrice", label: "Median price", num: true, fmt: fmt$ },
        { key: "medPpsf", label: "$ / sq ft", num: true, fmt: fmt$, hideSm: true },
        { key: "medDom", label: "Days on market", num: true, fmt: fmt1 },
        { key: "medMiles", label: "Miles to campus", num: true, fmt: fmt1, hideSm: true },
      ],
    });
  }

  /* ---------------- wiring ---------------- */
  function onFiltersChanged() {
    if (S.tab !== "explore") return;
    if (S.open) renderPanel(); else renderExploreIndex();
  }
  document.addEventListener("cg-theme", () => { if (S.tab === "explore" && S.open) renderPanel(); });
  document.addEventListener("cg-resize", () => { if (S.tab === "explore" && S.open && S.open !== "map") renderPanel(); });
  CG.register({ renderExploreIndex, openExplore, onFiltersChanged });
})();
