/* Small SVG chart library for Campus Gravity.
 * Every chart is drawn at the real pixel width of its container (so text never
 * shrinks on a phone) and takes its colors from CSS variables (so it follows the
 * light and dark themes). Every chart has a title, axis titles and a tooltip.
 *
 * Item roles: "answer" (accent color + yellow label chip), "sel" (accent),
 * "ref" (reference color), anything else (quiet context color).
 */
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const CG = (window.CG = window.CG || {});

  /* ---------- tooltip ---------- */
  const tipEl = () => document.getElementById("tooltip");
  CG.tip = {
    show(html, evt) {
      const t = tipEl();
      t.innerHTML = html;
      t.hidden = false;
      const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
      let x = evt.clientX + pad, y = evt.clientY + pad;
      if (x + w > innerWidth - 8) x = evt.clientX - w - pad;
      if (y + h > innerHeight - 8) y = evt.clientY - h - pad;
      t.style.left = Math.max(8, x) + "px";
      t.style.top = Math.max(8, y) + "px";
    },
    hide() { tipEl().hidden = true; },
  };
  function hover(node, html) {
    node.addEventListener("mousemove", (e) => CG.tip.show(html, e));
    node.addEventListener("mouseleave", CG.tip.hide);
    node.addEventListener("focus", () => {
      const r = node.getBoundingClientRect();
      CG.tip.show(html, { clientX: r.right, clientY: r.top });
    });
    node.addEventListener("blur", CG.tip.hide);
    node.setAttribute("tabindex", "0");
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, str, attrs) {
    const t = el("text", attrs, parent);
    t.textContent = str;
    return t;
  }
  const roleColor = (role) => role === "answer" || role === "sel" ? "var(--accent)" : role === "ref" ? "var(--ref)" : "var(--context)";

  // Round a step to 1, 2, 2.5 or 5 times a power of ten
  function niceStep(span, target) {
    const raw = span / Math.max(1, target);
    const p = 10 ** Math.floor(Math.log10(raw));
    const m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function ticks(lo, hi, target) {
    const step = niceStep(hi - lo || 1, target);
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    const out = [];
    for (let v = a; v <= b + step / 2; v += step) out.push(+v.toFixed(10));
    return out;
  }

  // The chart title is HTML above the SVG, so long titles wrap on a phone
  function frame(box, title, height) {
    box.innerHTML = "";
    const h = document.createElement("p");
    h.className = "c-title";
    h.textContent = title;
    box.appendChild(h);
    const W = Math.max(280, Math.floor(box.clientWidth || box.parentElement.clientWidth || 800));
    height -= 14;
    const svg = el("svg", { width: W, height, viewBox: `0 14 ${W} ${height}`, role: "img", "aria-label": title }, box);
    return { svg, W };
  }

  // Label with an optional yellow chip behind it (for answers)
  function rowLabel(svg, x, y, label, role, cls) {
    const t = text(svg, label, { x, y, "text-anchor": "end", class: cls || "c-row" });
    if (role === "answer") {
      const bb = t.getBBox();
      svg.insertBefore(el("rect", { x: bb.x - 5, y: bb.y - 2, width: bb.width + 10, height: bb.height + 4, class: "c-chip" }), t);
      t.classList.add("on-chip");
    }
    return t;
  }

  /* ---------- horizontal bars (also negative values) ---------- */
  CG.bars = function (box, o) {
    const items = o.items;
    const rowH = o.rowH || 28, top = 34, bottom = 46;
    const H = top + bottom + items.length * rowH;
    const { svg, W } = frame(box, o.title, H);
    const labelW = Math.min(o.labelW || 160, W * 0.34);
    const valW = o.valW || 70;
    const minV = Math.min(0, ...items.map((d) => d.value));
    const maxV = Math.max(0, ...items.map((d) => d.value));
    const tk = ticks(minV, maxV, W < 500 ? 3 : 5);
    const lo = Math.min(tk[0], 0), hi = tk[tk.length - 1];
    const x0 = labelW + 12, x1 = W - valW;
    const x = (v) => x0 + ((v - lo) / (hi - lo || 1)) * (x1 - x0);
    const every = tk.length > 1 && x(tk[1]) - x(tk[0]) < 56 ? 2 : 1;   // thin out crowded labels on a phone
    tk.forEach((v, k) => {
      el("line", { x1: x(v), x2: x(v), y1: top, y2: H - bottom, class: v === 0 ? "c-base" : "c-grid" }, svg);
      if (k % every === 0) text(svg, o.axisFmt(v), { x: x(v), y: H - bottom + 16, "text-anchor": "middle", class: "c-tick" });
    });
    text(svg, o.xTitle, { x: (x0 + x1) / 2, y: H - 8, "text-anchor": "middle", class: "c-axis" });
    if (o.yTitle) text(svg, o.yTitle, { x: labelW, y: top - 6, "text-anchor": "end", class: "c-axis" });
    items.forEach((d, i) => {
      const cy = top + i * rowH + rowH / 2;
      rowLabel(svg, labelW, cy + 4, d.label, d.role, o.labelClass);
      const a = x(Math.min(0, d.value)), b = x(Math.max(0, d.value));
      if (o.lollipop) {
        el("line", { x1: x(0), x2: x(d.value), y1: cy, y2: cy, stroke: roleColor(d.role), "stroke-width": d.role ? 2 : 1.5 }, svg);
        el("circle", { cx: x(d.value), cy, r: d.role ? 6.5 : 5, fill: d.role ? roleColor(d.role) : "var(--paper)", stroke: d.role ? roleColor(d.role) : "var(--ink-2)", "stroke-width": 1.5 }, svg);
      } else {
        el("rect", { x: a, y: cy - (rowH - 10) / 2, width: Math.max(1.5, b - a), height: rowH - 10, rx: 2, fill: roleColor(d.role) }, svg);
      }
      const neg = d.value < 0;
      text(svg, o.fmt(d.value), { x: neg ? a - 6 : b + (o.lollipop ? 12 : 6), y: cy + 4, "text-anchor": neg ? "end" : "start", class: "c-val" });
      const hit = el("rect", { x: 0, y: cy - rowH / 2, width: W, height: rowH, class: "c-hit" }, svg);
      hover(hit, d.tip);
      if (o.onClick) hit.addEventListener("click", () => o.onClick(d));
    });
  };

  /* ---------- dumbbell: two values per row ---------- */
  CG.dumbbell = function (box, o) {
    const items = o.items, rowH = 28, top = 56, bottom = 46;
    const H = top + bottom + items.length * rowH;
    const { svg, W } = frame(box, o.title, H);
    const labelW = Math.min(160, W * 0.34), x0 = labelW + 12, x1 = W - 70;
    const all = items.flatMap((d) => [d.a, d.b]);
    const tk = ticks(Math.min(...all), Math.max(...all), W < 500 ? 3 : 5);
    const lo = tk[0], hi = tk[tk.length - 1];
    const x = (v) => x0 + ((v - lo) / (hi - lo)) * (x1 - x0);
    // legend
    el("circle", { cx: x0 + 6, cy: 36, r: 5, fill: "var(--paper)", stroke: "var(--ink-2)", "stroke-width": 1.5 }, svg);
    text(svg, o.aName, { x: x0 + 16, y: 40, class: "c-tick" });
    el("circle", { cx: x0 + 110, cy: 36, r: 5, fill: "var(--accent)" }, svg);
    text(svg, o.bName, { x: x0 + 120, y: 40, class: "c-tick" });
    const every = tk.length > 1 && x(tk[1]) - x(tk[0]) < 56 ? 2 : 1;
    tk.forEach((v, k) => {
      el("line", { x1: x(v), x2: x(v), y1: top, y2: H - bottom, class: "c-grid" }, svg);
      if (k % every === 0) text(svg, o.axisFmt(v), { x: x(v), y: H - bottom + 16, "text-anchor": "middle", class: "c-tick" });
    });
    text(svg, o.xTitle, { x: (x0 + x1) / 2, y: H - 8, "text-anchor": "middle", class: "c-axis" });
    items.forEach((d, i) => {
      const cy = top + i * rowH + rowH / 2;
      rowLabel(svg, labelW, cy + 4, d.label, d.role);
      el("line", { x1: x(d.a), x2: x(d.b), y1: cy, y2: cy, stroke: d.role ? "var(--accent)" : "var(--context)", "stroke-width": d.role ? 3 : 2 }, svg);
      el("circle", { cx: x(d.a), cy, r: 5, fill: "var(--paper)", stroke: "var(--ink-2)", "stroke-width": 1.5 }, svg);
      el("circle", { cx: x(d.b), cy, r: 5.5, fill: d.role ? "var(--accent)" : "var(--ink-2)" }, svg);
      if (o.endLabel) text(svg, o.endLabel(d), { x: Math.max(x(d.a), x(d.b)) + 10, y: cy + 4, class: "c-val" });
      hover(el("rect", { x: 0, y: cy - rowH / 2, width: W, height: rowH, class: "c-hit" }, svg), d.tip);
    });
  };

  /* ---------- slope chart: rank on the left vs rank on the right ---------- */
  CG.slope = function (box, o) {
    const items = o.items, n = items.length, rowH = 24, top = 60, bottom = 16;
    const H = top + bottom + n * rowH;
    const { svg, W } = frame(box, o.title, H);
    const narrow = W < 560;
    const lw = narrow ? (W - 56) / 2 : Math.min(170, W * 0.36), xL = lw + (narrow ? 8 : 30), xR = W - lw - (narrow ? 8 : 30);
    const nm = (d) => narrow && d.shortLabel ? d.shortLabel : d.label;
    const y = (r) => top + (r - 1) * rowH + rowH / 2;
    text(svg, o.leftTitle, { x: xL, y: 42, "text-anchor": narrow ? "end" : "middle", class: "c-axis" });
    text(svg, o.rightTitle, { x: xR, y: 42, "text-anchor": narrow ? "start" : "middle", class: "c-axis" });
    [...items].sort((a, b) => (a.role ? 1 : 0) - (b.role ? 1 : 0)).forEach((d) => {
      const c = d.role ? "var(--accent)" : "var(--context)";
      el("line", { x1: xL, x2: xR, y1: y(d.left), y2: y(d.right), stroke: c, "stroke-width": d.role ? 2.5 : 1.25 }, svg);
      el("circle", { cx: xL, cy: y(d.left), r: 4, fill: c }, svg);
      el("circle", { cx: xR, cy: y(d.right), r: 4, fill: c }, svg);
    });
    items.forEach((d) => {
      text(svg, `${d.left}. ${nm(d)}`, { x: xL - 10, y: y(d.left) + 4, "text-anchor": "end", class: d.role ? "c-row strong" : "c-row" });
      const t = text(svg, `${d.right}. ${nm(d)}${d.moveText ? "  " + d.moveText : ""}`, { x: xR + 10, y: y(d.right) + 4, class: d.role ? "c-row strong" : "c-row" });
      if (d.role === "answer") {
        const bb = t.getBBox();
        svg.insertBefore(el("rect", { x: bb.x - 4, y: bb.y - 2, width: bb.width + 8, height: bb.height + 4, class: "c-chip" }), t);
        t.classList.add("on-chip");
      }
      hover(el("rect", { x: 0, y: y(d.right) - rowH / 2, width: W, height: rowH, class: "c-hit" }, svg), d.tip);
    });
  };

  /* ---------- vertical columns (months, histogram bins) ---------- */
  CG.columns = function (box, o) {
    const items = o.items, top = 40, bottom = 56, H = o.height || 300;
    const { svg, W } = frame(box, o.title, H);
    const left = 56, right = 12, x0 = left, x1 = W - right;
    const maxV = Math.max(1, ...items.map((d) => d.value));
    const tk = ticks(0, maxV, 4);
    const hi = tk[tk.length - 1];
    const y = (v) => H - bottom - (v / hi) * (H - top - bottom);
    tk.forEach((v) => {
      el("line", { x1: x0, x2: x1, y1: y(v), y2: y(v), class: v === 0 ? "c-base" : "c-grid" }, svg);
      text(svg, o.axisFmt(v), { x: x0 - 8, y: y(v) + 4, "text-anchor": "end", class: "c-tick" });
    });
    text(svg, o.yTitle, { x: x0 - 8, y: top - 12, "text-anchor": "end", class: "c-axis" });
    text(svg, o.xTitle, { x: (x0 + x1) / 2, y: H - 8, "text-anchor": "middle", class: "c-axis" });
    const bw = (x1 - x0) / items.length;
    const skip = bw < 34 ? Math.ceil(34 / bw) : 1;
    items.forEach((d, i) => {
      const cx = x0 + i * bw + bw / 2;
      const w = Math.max(2, bw - (o.gap ?? 6));
      el("rect", { x: cx - w / 2, y: y(d.value), width: w, height: Math.max(0, y(0) - y(d.value)), rx: 2, fill: roleColor(d.role) }, svg);
      if (o.showValues !== false && bw >= 26) text(svg, o.fmt(d.value), { x: cx, y: y(d.value) - 6, "text-anchor": "middle", class: d.role === "answer" ? "c-val strong" : "c-val" });
      if (i % skip === 0) text(svg, d.label, { x: cx, y: H - bottom + 16, "text-anchor": "middle", class: "c-tick" });
      if (d.role === "answer") el("rect", { x: cx - w / 2, y: H - bottom + 24, width: w, height: 4, class: "c-chip" }, svg);
      hover(el("rect", { x: cx - bw / 2, y: top, width: bw, height: H - top - bottom, class: "c-hit" }, svg), d.tip);
    });
  };

  /* ---------- lines (gravity curve) ---------- */
  CG.lines = function (box, o) {
    const H = o.height || 380, top = 40, bottom = 50;
    const { svg, W } = frame(box, o.title, H);
    const left = 60, right = W < 500 ? 70 : 110, x0 = left, x1 = W - right;
    const allY = o.series.flatMap((s) => s.points.map((p) => p.y));
    const tk = ticks(0, Math.max(1, ...allY), 4);
    const hi = tk[tk.length - 1];
    const x = (v) => x0 + (v / o.xMax) * (x1 - x0);
    const y = (v) => H - bottom - (v / hi) * (H - top - bottom);
    tk.forEach((v) => {
      el("line", { x1: x0, x2: x1, y1: y(v), y2: y(v), class: v === 0 ? "c-base" : "c-grid" }, svg);
      text(svg, o.yFmt(v), { x: x0 - 8, y: y(v) + 4, "text-anchor": "end", class: "c-tick" });
    });
    ticks(0, o.xMax, W < 500 ? 4 : 8).filter((v) => v <= o.xMax).forEach((v) =>
      text(svg, v, { x: x(v), y: H - bottom + 18, "text-anchor": "middle", class: "c-tick" }));
    text(svg, o.yTitle, { x: x0 - 8, y: top - 12, "text-anchor": "end", class: "c-axis" });
    text(svg, o.xTitle, { x: (x0 + x1) / 2, y: H - 8, "text-anchor": "middle", class: "c-axis" });
    const order = [...o.series].sort((a, b) => (a.role ? 1 : 0) - (b.role ? 1 : 0) + (a.role === "sel" ? 1 : 0) - (b.role === "sel" ? 1 : 0));
    const marker = el("rect", { width: 8, height: 8, fill: "var(--hot)", transform: "translate(-99,-99)", "pointer-events": "none" });
    const labels = [];
    order.forEach((s) => {
      if (!s.points.length) return;
      const c = roleColor(s.role);
      const d = s.points.map((p, j) => (j ? "L" : "M") + x(p.x) + "," + y(p.y)).join("");
      el("path", { d, fill: "none", stroke: c, "stroke-width": s.role ? 2.5 : 1.25, "stroke-linejoin": "round" }, svg);
      const hit = el("path", { d, fill: "none", stroke: "transparent", "stroke-width": 12, style: "cursor:pointer" }, svg);
      hit.addEventListener("mousemove", (e) => CG.tip.show(`<b>${s.name}</b>${s.onClick ? "<br>click to select" : ""}`, e));
      hit.addEventListener("mouseleave", CG.tip.hide);
      if (s.onClick) hit.addEventListener("click", s.onClick);
      if (s.role) {
        s.points.forEach((p) => {
          el("circle", { cx: x(p.x), cy: y(p.y), r: 4.5, fill: "var(--paper)", stroke: c, "stroke-width": 2 }, svg);
          const h = el("circle", { cx: x(p.x), cy: y(p.y), r: 11, class: "c-hit" }, svg);
          hover(h, p.tip);
          h.addEventListener("mouseenter", () => marker.setAttribute("transform", `translate(${x(p.x) - 4},${y(p.y) - 4})`));
        });
        const last = s.points[s.points.length - 1];
        labels.push({ name: s.short || s.name, x: x(last.x) + 10, y: y(last.y) + 5, c });
      }
    });
    if (labels.length === 2 && Math.abs(labels[0].y - labels[1].y) < 16) {
      const [a, b] = labels[0].y < labels[1].y ? labels : [labels[1], labels[0]];
      a.y -= 8; b.y += 8;
    }
    svg.appendChild(marker);
    labels.forEach((l) => text(svg, l.name, { x: l.x, y: l.y, class: "c-direct", style: `fill:${l.c}` }));
  };

  /* ---------- sortable table ---------- */
  // cols: [{key, label, fmt, num}] ; rows: objects ; state: {key, dir}
  const ICON = {
    none: '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 1.5 9 4.5M3 7.5 6 10.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
    asc: '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    desc: '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  };
  CG.table = function (box, o) {
    const st = o.state;
    const rows = [...o.rows].sort((a, b) => {
      const va = a[st.key], vb = b[st.key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const c = typeof va === "string" ? va.localeCompare(vb) : va - vb;
      return st.dir === "asc" ? c : -c;
    });
    const head = o.cols.map((c) => {
      const on = c.key === st.key;
      const aria = on ? (st.dir === "asc" ? "ascending" : "descending") : "none";
      return `<th scope="col" aria-sort="${aria}" class="${c.num ? "num" : ""} ${c.hideSm ? "hide-sm" : ""}"><button type="button" data-key="${c.key}">${c.label}<span class="sort-ic ${on ? "on" : ""}">${ICON[on ? st.dir : "none"]}</span></button></th>`;
    }).join("");
    const body = rows.map((r) => `<tr class="${r._role ? "row-" + r._role : ""}">${o.cols.map((c) =>
      `<td class="${c.num ? "num" : ""} ${c.hideSm ? "hide-sm" : ""}">${r[c.key] == null ? "n/a" : c.fmt ? c.fmt(r[c.key], r) : r[c.key]}</td>`).join("")}</tr>`).join("");
    box.innerHTML = `<table class="sort-table"><caption class="sr-only">${o.caption}. Click a column header to sort.</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
    box.querySelectorAll("th button").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.key;
      if (st.key === k) st.dir = st.dir === "asc" ? "desc" : "asc";
      else { st.key = k; st.dir = o.cols.find((c) => c.key === k).num ? "desc" : "asc"; }
      CG.table(box, o);
      if (o.onSort) o.onSort();
      box.querySelector(`th button[data-key="${k}"]`).focus();
    }));
  };
})();
