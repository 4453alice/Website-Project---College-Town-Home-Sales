/* Campus Gravity, Questions tab: Q1 to Q10.
 * Q1 to Q6 always use the full dataset (the Explore filters never touch them).
 * Q7 to Q10 have their own settings and recompute whenever a setting changes.
 * "Valid price" means a sale_price from $10,000 to $5,000,000, inclusive.
 */
(() => {
  "use strict";
  const CG = window.CG;
  const A = CG.app;
  const { $, S, fmt$, fmtK, fmtN, fmt1, fmtPct, fmtPctPlain, esc, listAnd, median, mean, groupBy, winners } = A;

  const mark = (s) => `<mark>${s}</mark>`;
  const cities = () => A.CITIES;
  const campuses = () => A.CAMPUSES;
  const answerRole = (isAnswer) => isAnswer ? "answer" : null;

  function tableHtml(caption, cols, rows) {
    return `<details class="table-toggle"><summary class="mono">SHOW AS TABLE</summary><div class="table-wrap"><table class="plain"><caption class="sr-only">${esc(caption)}</caption>
      <thead><tr>${cols.map((c, i) => `<th scope="col" class="${i ? "num" : ""}">${c}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v, i) => i ? `<td class="num">${v}</td>` : `<th scope="row">${v}</th>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
  }

  /* ---------------- computations ---------------- */
  function q1() {
    const g = groupBy(A.VALID, (r) => r.city);
    const items = cities().map((c) => ({ i: c.i, name: c.name, med: median((g.get(c.i) || []).map((r) => r.price)), n: (g.get(c.i) || []).length }));
    const win = winners(items, "med", "max");
    return { items: items.sort((a, b) => b.med - a.med), win };
  }

  function q2() {
    const g = groupBy(A.ROWS.filter((r) => r.price != null), (r) => r.city);
    const items = cities().map((c) => {
      const p = (g.get(c.i) || []).map((r) => r.price);
      const mn = mean(p), md = median(p);
      return { i: c.i, name: c.name, mean: mn, med: md, gap: (mn - md) / md, n: p.length, max: Math.max(...p), prices: p };
    }).sort((a, b) => b.gap - a.gap);
    const win = winners(items, "gap", "max");
    // what drives the top gap: recompute without the single highest sale
    const top = win[0];
    const sorted = top.prices.slice().sort((a, b) => b - a);
    const rest = sorted.slice(1);
    const meanNoTop = mean(rest), gapNoTop = (meanNoTop - median(rest)) / median(rest);
    const over5m = top.prices.filter((p) => p > A.PRICE_MAX).length;
    return { items, win, top, meanNoTop, gapNoTop, over5m };
  }

  function rankBy(items, key) {
    const vals = items.map((d) => d[key]);
    return items.map((d) => 1 + vals.filter((v) => v > d[key] + 1e-9).length);
  }
  function q3() {
    const gAll = groupBy(A.ROWS.filter((r) => r.price != null), (r) => r.city), gVal = groupBy(A.VALID, (r) => r.city);
    const items = cities().map((c) => ({ i: c.i, name: c.name, meanAll: mean((gAll.get(c.i) || []).map((r) => r.price)), meanVal: mean((gVal.get(c.i) || []).map((r) => r.price)) }));
    const rAll = rankBy(items, "meanAll"), rVal = rankBy(items, "meanVal");
    items.forEach((d, k) => { d.rankAll = rAll[k]; d.rankVal = rVal[k]; d.move = rAll[k] - rVal[k]; });
    const moved = items.filter((d) => d.move !== 0).sort((a, b) => a.rankVal - b.rankVal);
    return { items: items.sort((a, b) => a.rankVal - b.rankVal), moved };
  }

  function q4() {
    const items = campuses().map((c, i) => {
      const rows = A.VALID.filter((r) => r.campus === i);
      const m24 = median(rows.filter((r) => r.year === 2024).map((r) => r.price));
      const m25 = median(rows.filter((r) => r.year === 2025).map((r) => r.price));
      return { i, name: c.name, short: c.short, m24, m25, chg: (m25 - m24) / m24 };
    }).sort((a, b) => b.chg - a.chg);
    return { items, win: winners(items, "chg", "max"), down: items.filter((d) => d.chg < 0) };
  }

  function q5() {
    const items = campuses().map((c, i) => {
      const d = A.VALID.filter((r) => r.campus === i && r.dom != null).map((r) => r.dom);
      return { i, name: c.name, short: c.short, med: median(d), n: d.length };
    }).sort((a, b) => a.med - b.med || a.short.localeCompare(b.short));
    return { items, fast: winners(items, "med", "min"), slow: winners(items, "med", "max") };
  }

  function q6() {
    const items = campuses().map((c, i) => {
      const rows = A.VALID.filter((r) => r.campus === i && r.tax != null && r.tax > 0 && r.tax < 0.1 * r.price);
      const tax = rows.reduce((a, r) => a + r.tax, 0), price = rows.reduce((a, r) => a + r.price, 0);
      return { i, name: c.name, short: c.short, rate: tax / price, n: rows.length, tax, price };
    }).sort((a, b) => b.rate - a.rate);
    const excluded = A.VALID.filter((r) => !(r.tax != null && r.tax > 0 && r.tax < 0.1 * r.price)).length;
    return { items, high: winners(items, "rate", "max"), low: winners(items, "rate", "min"), excluded };
  }

  function q7(beds) {
    const g = groupBy(A.VALID.filter((r) => r.beds === beds), (r) => r.city);
    const items = cities().map((c) => { const p = (g.get(c.i) || []).map((r) => r.price); return { i: c.i, name: c.name, med: median(p), n: p.length }; });
    const withSales = items.filter((d) => d.n > 0).sort((a, b) => a.med - b.med);
    return { items: withSales, none: items.filter((d) => d.n === 0), win: winners(withSales, "med", "min") };
  }

  function q8(lo, hi) {
    const a = Math.max(A.PRICE_MIN, lo), b = Math.min(A.PRICE_MAX, hi);
    const rows = A.VALID.filter((r) => r.price >= a && r.price <= b && r.dom != null);
    const g = groupBy(rows, (r) => r.city);
    const items = cities().map((c) => { const d = (g.get(c.i) || []).map((r) => r.dom); return { i: c.i, name: c.name, med: median(d), n: d.length }; });
    const withSales = items.filter((d) => d.n > 0).sort((x, y) => x.med - y.med || x.name.localeCompare(y.name));
    return { items: withSales, none: items.filter((d) => d.n === 0), win: winners(withSales, "med", "min"), a, b, total: rows.length };
  }

  function q9(cityIdx, year) {
    const rows = A.ROWS.filter((r) => r.city === cityIdx && r.year === year && r.date);
    const counts = A.MONTHS.map((m, k) => ({ month: k + 1, label: m, n: rows.filter((r) => r.month === k + 1).length }));
    return { counts, total: rows.length, win: rows.length ? winners(counts, "n", "max") : [] };
  }

  function q10(campusIdx, budget, minBeds) {
    const rows = A.VALID.filter((r) => r.campus === campusIdx && r.price <= budget && r.beds != null && r.beds >= minBeds);
    const miles = rows.map((r) => r.miles);
    return { rows, n: rows.length, med: median(miles) };
  }

  /* ---------------- question definitions ---------------- */
  const cityIdx = (name) => A.CITIES.findIndex((c) => c.name === name);
  const campusIdx = (short) => A.CAMPUSES.findIndex((c) => c.short === short);

  const QUESTIONS = [
    {
      id: "q1", chart: "BAR CHART", title: "The most expensive city",
      text: "Which city has the highest median sale price? Show the median sale price of every city.",
      teaser() { const r = q1(); return [mark(esc(r.win.map((w) => w.name).join(", "))), `median ${fmt$(r.win[0].med)}`]; },
      render(body) {
        const r = q1();
        body.innerHTML = `<p class="answer"><b>${esc(listAnd(r.win.map((w) => w.name)))}</b> has the highest median sale price, ${mark(fmt$(r.win[0].med))}, among the 18 cities (sales with a valid price). The lowest is ${esc(r.items[r.items.length - 1].name)} at ${fmt$(r.items[r.items.length - 1].med)}.</p><div class="chart" id="qc"></div>` +
          tableHtml("Median sale price by city", ["City", "Median sale price", "Sales"], r.items.map((d) => [esc(d.name), fmt$(d.med), fmtN(d.n)]));
        CG.bars($("qc"), {
          title: "Median sale price by city (valid prices)", items: r.items.map((d) => ({ label: d.name, value: d.med, role: answerRole(r.win.includes(d)), tip: `<b>${esc(d.name)}</b><br>median ${fmt$(d.med)}<br>${fmtN(d.n)} sales` })),
          fmt: fmt$, axisFmt: fmtK, xTitle: "MEDIAN SALE PRICE ($)", valW: 84,
        });
      },
    },
    {
      id: "q2", chart: "DUMBBELL CHART", title: "Mean versus median",
      text: "Using all rows (no price rule), which city's mean sale price is furthest above its median, as a percent of the median? Show the mean and median of every city, and explain what causes the largest gap.",
      teaser() { const r = q2(); return [mark(esc(r.win.map((w) => w.name).join(", "))), `mean ${fmtPctPlain(r.win[0].gap)} above the median`]; },
      render(body) {
        const r = q2(), t = r.top;
        body.innerHTML = `<p class="answer"><b>${esc(listAnd(r.win.map((w) => w.name)))}</b>: its mean sale price, ${fmt$(t.mean)}, is ${mark(fmtPctPlain(t.gap))} above its median of ${fmt$(t.med)}, computed as (mean minus median) divided by the median, using all ${fmtN(t.n)} of its sales.</p>
          <p class="answer"><b>Why.</b> One sale does it: ${esc(t.name)}'s highest sale is ${fmt$(t.max)}${r.over5m > 1 ? `, one of ${r.over5m} sales there above $5,000,000` : ""}. A median ignores how big the top value is, but a mean does not. Leaving out that single sale drops the mean to ${fmt$(r.meanNoTop)} and the gap to ${fmtPctPlain(r.gapNoTop)}.</p>
          <div class="chart" id="qc"></div>` +
          tableHtml("Mean and median sale price by city, all rows", ["City", "Mean", "Median", "Gap"], r.items.map((d) => [esc(d.name), fmt$(d.mean), fmt$(d.med), fmtPctPlain(d.gap)]));
        CG.dumbbell($("qc"), {
          title: "Median and mean sale price by city (all rows, no price rule)", aName: "median", bName: "mean",
          items: r.items.map((d) => ({ label: d.name, a: d.med, b: d.mean, role: answerRole(r.win.includes(d)), tip: `<b>${esc(d.name)}</b><br>mean ${fmt$(d.mean)}<br>median ${fmt$(d.med)}<br>gap ${fmtPctPlain(d.gap)}` })),
          axisFmt: fmtK, xTitle: "SALE PRICE ($)", endLabel: (d) => "+" + fmtPctPlain((d.b - d.a) / d.a),
        });
      },
    },
    {
      id: "q3", chart: "SLOPE CHART", title: "Ranks with and without the price rule",
      text: "Rank the cities by mean sale price twice: once using all rows, and once using only sales from $10,000 to $5,000,000, inclusive. Which cities change rank, and by how many positions? Rank 1 is the highest mean.",
      teaser() { const r = q3(); return [mark(`${r.moved.length} cities`), "change rank"]; },
      render(body) {
        const r = q3();
        const desc = r.moved.map((d) => `${esc(d.name)} moves ${d.move > 0 ? "up" : "down"} ${Math.abs(d.move)} ${Math.abs(d.move) === 1 ? "position" : "positions"} (${d.rankAll} to ${d.rankVal})`);
        body.innerHTML = `<p class="answer">${mark(`${r.moved.length} cities`)} change rank: ${listAnd(desc)}. The other ${18 - r.moved.length} cities keep their rank.</p><div class="chart" id="qc"></div>` +
          tableHtml("City rank by mean sale price", ["City", "Rank, all rows", "Rank, valid prices", "Change"], r.items.map((d) => [esc(d.name), d.rankAll, d.rankVal, d.move === 0 ? "0" : (d.move > 0 ? "up " : "down ") + Math.abs(d.move)]));
        CG.slope($("qc"), {
          title: "City rank by mean sale price, all rows vs valid prices", leftTitle: "ALL ROWS", rightTitle: "VALID PRICES ONLY",
          items: r.items.map((d) => ({ label: d.name, shortLabel: d.name.split(",")[0], left: d.rankAll, right: d.rankVal, role: d.move !== 0 ? "answer" : null,
            moveText: d.move ? (d.move > 0 ? `▲${d.move}` : `▼${-d.move}`) : "",
            tip: `<b>${esc(d.name)}</b><br>all rows: rank ${d.rankAll}, mean ${fmt$(d.meanAll)}<br>valid prices: rank ${d.rankVal}, mean ${fmt$(d.meanVal)}` })),
        });
      },
    },
    {
      id: "q4", chart: "DIVERGING BAR CHART", title: "Price change, 2024 to 2025",
      text: "For each campus area, what was the percent change in median sale price from 2024 to 2025? Which campus area had the largest increase, and which campus areas had a decrease?",
      teaser() { const r = q4(); return [mark(`${esc(r.win.map((w) => w.short).join(", "))} ${fmtPct(r.win[0].chg)}`), "largest increase"]; },
      render(body) {
        const r = q4();
        body.innerHTML = `<p class="answer"><b>${esc(listAnd(r.win.map((w) => w.name)))}</b> had the largest increase, ${mark(fmtPct(r.win[0].chg))} (${fmt$(r.win[0].m24)} in 2024 to ${fmt$(r.win[0].m25)} in 2025). ${r.down.length ? `${r.down.length === 1 ? "One campus area" : r.down.length + " campus areas"} had a decrease: ${listAnd(r.down.map((d) => `${esc(d.name)} (${fmtPct(d.chg)})`))}.` : "No campus area had a decrease."}</p><div class="chart" id="qc"></div>` +
          tableHtml("Median sale price by campus area, 2024 and 2025", ["Campus area", "2024", "2025", "Change"], r.items.map((d) => [esc(d.name), fmt$(d.m24), fmt$(d.m25), fmtPct(d.chg)]));
        CG.bars($("qc"), {
          title: "Change in median sale price, 2024 to 2025, by campus area", labelClass: "c-row mincho",
          items: r.items.map((d) => ({ label: d.short, value: d.chg, role: r.win.includes(d) ? "answer" : d.chg < 0 ? "ref" : null, tip: `<b>${esc(d.name)}</b><br>2024 median ${fmt$(d.m24)}<br>2025 median ${fmt$(d.m25)}<br>change ${fmtPct(d.chg)}` })),
          fmt: (v) => fmtPct(v), axisFmt: (v) => (v * 100).toFixed(0) + "%", xTitle: "CHANGE IN MEDIAN SALE PRICE (%)", labelW: 110,
        });
      },
    },
    {
      id: "q5", chart: "LOLLIPOP CHART", title: "Days on market",
      text: "For each campus area, what is the median days on market? Which campus area is the slowest (highest median), and which is the fastest (lowest median)?",
      teaser() { const r = q5(); return [mark(`${fmt1(r.fast[0].med)} to ${fmt1(r.slow[0].med)} days`), "fastest to slowest"]; },
      render(body) {
        const r = q5();
        body.innerHTML = `<p class="answer">Fastest: <b>${esc(listAnd(r.fast.map((d) => d.name)))}</b>, tied at a median of ${mark(fmt1(r.fast[0].med) + " days")}. Slowest: <b>${esc(listAnd(r.slow.map((d) => d.name)))}</b> at ${mark(fmt1(r.slow[0].med) + " days")}. Days on market is contract date minus list date, for sales with a valid price and both dates.</p><div class="chart" id="qc"></div>` +
          tableHtml("Median days on market by campus area", ["Campus area", "Median days", "Sales with both dates"], r.items.map((d) => [esc(d.name), fmt1(d.med), fmtN(d.n)]));
        CG.bars($("qc"), {
          title: "Median days on market by campus area", lollipop: true, labelClass: "c-row mincho",
          items: r.items.map((d) => ({ label: d.short, value: d.med, role: answerRole(r.fast.includes(d) || r.slow.includes(d)), tip: `<b>${esc(d.name)}</b><br>median ${fmt1(d.med)} days<br>${fmtN(d.n)} sales with both dates` })),
          fmt: (v) => fmt1(v) + " days", axisFmt: (v) => v, xTitle: "MEDIAN DAYS FROM LISTING TO CONTRACT", labelW: 110, valW: 80,
        });
      },
    },
    {
      id: "q6", chart: "BAR CHART", title: "Property tax burden",
      text: "For each campus area, what is the total annual property tax as a percent of the total sale price? Which campus area has the highest tax burden, and which has the lowest?",
      teaser() { const r = q6(); return [mark(`${esc(r.high.map((d) => d.short).join(", "))} ${fmtPctPlain(r.high[0].rate, 2)}`), "highest tax burden"]; },
      render(body) {
        const r = q6();
        body.innerHTML = `<p class="answer">Highest: <b>${esc(listAnd(r.high.map((d) => d.name)))}</b>, where annual property tax adds up to ${mark(fmtPctPlain(r.high[0].rate, 2))} of total sale price. Lowest: <b>${esc(listAnd(r.low.map((d) => d.name)))}</b> at ${mark(fmtPctPlain(r.low[0].rate, 2))}. Each rate is the sum of tax_annual_amount divided by the sum of sale_price, for sales with a valid price and a tax amount above 0 and below 10% of the price (${fmtN(r.excluded)} valid-price sales are left out by that rule).</p><div class="chart" id="qc"></div>` +
          tableHtml("Property tax as a percent of sale price by campus area", ["Campus area", "Tax burden", "Sales used"], r.items.map((d) => [esc(d.name), fmtPctPlain(d.rate, 2), fmtN(d.n)]));
        CG.bars($("qc"), {
          title: "Total annual property tax as a percent of total sale price", labelClass: "c-row mincho",
          items: r.items.map((d) => ({ label: d.short, value: d.rate, role: answerRole(r.high.includes(d) || r.low.includes(d)), tip: `<b>${esc(d.name)}</b><br>${fmtPctPlain(d.rate, 2)} of sale price<br>${fmtN(d.n)} sales used` })),
          fmt: (v) => fmtPctPlain(v, 2), axisFmt: (v) => (v * 100).toFixed(1) + "%", xTitle: "TAX AS % OF SALE PRICE", labelW: 110,
        });
      },
    },
    {
      id: "q7", chart: "BAR CHART", title: "Cheapest city for N bedrooms", interactive: true,
      text: "For a selected number of bedrooms (exactly that number), which city has the lowest median sale price? Show every city's median sale price and number of sales for that bedroom count.",
      teaser() { const r = q7(S.q7); return [r.win.length ? mark(esc(r.win.map((w) => w.name).join(", "))) : "none", `lowest median for exactly ${S.q7} bedrooms`]; },
      controls: () => `<label class="field"><span class="mono">BEDROOMS (EXACTLY)</span><input type="number" id="q7-beds" min="0" max="40" step="1" value="${S.q7}"></label>`,
      bind(rerender) { $("q7-beds").addEventListener("input", (e) => { const v = Math.round(+e.target.value); if (Number.isFinite(v) && v >= 0) { S.q7 = v; rerender(); } }); },
      render(body) {
        const r = q7(S.q7);
        if (!r.items.length) { body.innerHTML = `<div class="empty"><p class="mono">NO SALES WITH EXACTLY ${S.q7} BEDROOMS</p><p>Try a number from 1 to 6, where most homes are.</p></div>`; return; }
        body.innerHTML = `<p class="answer">For homes with exactly ${S.q7} ${S.q7 === 1 ? "bedroom" : "bedrooms"}, <b>${esc(listAnd(r.win.map((w) => w.name)))}</b> ${r.win.length > 1 ? "tie for" : "has"} the lowest median sale price, ${mark(fmt$(r.win[0].med))} (${fmtN(r.win[0].n)} ${r.win[0].n === 1 ? "sale" : "sales"}). ${r.none.length ? `${r.none.length === 1 ? "One city has" : r.none.length + " cities have"} no such sales: ${esc(listAnd(r.none.map((d) => d.name)))}.` : ""}</p><div class="chart" id="qc"></div>` +
          tableHtml(`Median sale price by city, exactly ${S.q7} bedrooms`, ["City", "Median sale price", "Sales"], r.items.map((d) => [esc(d.name), fmt$(d.med), fmtN(d.n)]));
        CG.bars($("qc"), {
          title: `Median sale price by city, homes with exactly ${S.q7} ${S.q7 === 1 ? "bedroom" : "bedrooms"}`, valW: 150,
          items: r.items.map((d) => ({ label: d.name, value: d.med, role: answerRole(r.win.includes(d)), tip: `<b>${esc(d.name)}</b><br>median ${fmt$(d.med)}<br>${fmtN(d.n)} sales` })),
          fmt: (v) => fmt$(v), axisFmt: fmtK, xTitle: "MEDIAN SALE PRICE ($)",
        });
        // show the number of sales next to each value
        $("qc").querySelectorAll(".c-val").forEach((t, k) => { t.textContent += `  ·  ${fmtN(r.items[k].n)} sales`; });
      },
    },
    {
      id: "q8", chart: "BAR CHART", title: "Fastest city in a price range", interactive: true,
      text: "For a selected price range, which city has the shortest median days on market? Show every city's median days on market and the number of sales used.",
      teaser() { const r = q8(S.q8min, S.q8max); return [r.win.length ? mark(esc(r.win.map((w) => w.name).join(", "))) : "none", `fastest, ${fmtK(S.q8min)} to ${fmtK(S.q8max)}`]; },
      controls: () => `<label class="field"><span class="mono">MINIMUM PRICE ($)</span><input type="number" id="q8-min" min="0" step="1000" value="${S.q8min}"></label>
        <label class="field"><span class="mono">MAXIMUM PRICE ($)</span><input type="number" id="q8-max" min="0" step="1000" value="${S.q8max}"></label>`,
      bind(rerender) {
        $("q8-min").addEventListener("input", (e) => { const v = +e.target.value; if (e.target.value !== "" && Number.isFinite(v)) { S.q8min = v; rerender(); } });
        $("q8-max").addEventListener("input", (e) => { const v = +e.target.value; if (e.target.value !== "" && Number.isFinite(v)) { S.q8max = v; rerender(); } });
      },
      render(body) {
        if (S.q8min > S.q8max) { body.innerHTML = `<div class="empty"><p class="mono">THE MINIMUM IS ABOVE THE MAXIMUM</p><p>Set a minimum price that is at or below the maximum.</p></div>`; return; }
        const r = q8(S.q8min, S.q8max);
        if (!r.items.length) { body.innerHTML = `<div class="empty"><p class="mono">NO SALES IN THIS RANGE</p><p>No sale from ${fmt$(r.a)} to ${fmt$(r.b)} has both a list date and a contract date. Try a wider range.</p></div>`; return; }
        const clip = S.q8min < A.PRICE_MIN || S.q8max > A.PRICE_MAX ? ` The price rule still applies, so the range used is ${fmt$(r.a)} to ${fmt$(r.b)}.` : "";
        body.innerHTML = `<p class="answer">For sales from ${fmt$(S.q8min)} to ${fmt$(S.q8max)}, inclusive, <b>${esc(listAnd(r.win.map((w) => w.name)))}</b> ${r.win.length > 1 ? "tie for" : "has"} the shortest median days on market, ${mark(fmt1(r.win[0].med) + " days")}. ${fmtN(r.total)} sales with both dates are used.${clip}${r.none.length ? ` No sales in this range: ${esc(listAnd(r.none.map((d) => d.name)))}.` : ""}</p><div class="chart" id="qc"></div>` +
          tableHtml("Median days on market by city in the price range", ["City", "Median days", "Sales used"], r.items.map((d) => [esc(d.name), fmt1(d.med), fmtN(d.n)]));
        CG.bars($("qc"), {
          title: `Median days on market by city, ${fmt$(r.a)} to ${fmt$(r.b)}`, valW: 150,
          items: r.items.map((d) => ({ label: d.name, value: d.med, role: answerRole(r.win.includes(d)), tip: `<b>${esc(d.name)}</b><br>median ${fmt1(d.med)} days<br>${fmtN(d.n)} sales used` })),
          fmt: (v) => fmt1(v) + " days", axisFmt: (v) => v, xTitle: "MEDIAN DAYS FROM LISTING TO CONTRACT",
        });
        $("qc").querySelectorAll(".c-val").forEach((t, k) => { t.textContent += `  ·  ${fmtN(r.items[k].n)} sales`; });
      },
    },
    {
      id: "q9", chart: "COLUMN CHART", title: "Sales by month", interactive: true,
      text: "For a selected city and year, how many sales were recorded in each month, January to December? Use all rows with a sale date. Identify the month with the most sales.",
      teaser() { const ci = cityIdx(S.q9city); const r = q9(ci, S.q9year); return [r.win.length ? mark(r.win.map((w) => A.MONTHS[w.month - 1]).join(", ")) : "none", `busiest month, ${esc(S.q9city)} ${S.q9year}`]; },
      controls: () => `<label class="field"><span class="mono">CITY</span><select id="q9-city">${A.CITIES.map((c) => `<option ${c.name === S.q9city ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
        <label class="field"><span class="mono">YEAR</span><select id="q9-year">${A.YEARS.map((y) => `<option ${y === S.q9year ? "selected" : ""}>${y}</option>`).join("")}</select></label>`,
      bind(rerender) {
        $("q9-city").addEventListener("change", (e) => { S.q9city = e.target.value; rerender(); });
        $("q9-year").addEventListener("change", (e) => { S.q9year = +e.target.value; rerender(); });
      },
      render(body) {
        const ci = cityIdx(S.q9city);
        const r = q9(ci, S.q9year);
        if (!r.total) { body.innerHTML = `<div class="empty"><p class="mono">NO SALES RECORDED</p><p>${esc(S.q9city)} has no sales with a sale date in ${S.q9year}.</p></div>`; return; }
        const full = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const partial = S.q9year === Math.max(...A.YEARS) ? ` The data was collected in March 2026, so ${S.q9year} covers only the first months of the year.` : "";
        body.innerHTML = `<p class="answer">${esc(S.q9city)} recorded ${fmtN(r.total)} sales in ${S.q9year}. The month with the most sales is ${mark(listAnd(r.win.map((w) => full[w.month - 1])))}, with ${fmtN(r.win[0].n)} ${r.win[0].n === 1 ? "sale" : "sales"}${r.win.length > 1 ? " each" : ""}.${partial}</p><div class="chart" id="qc"></div>` +
          tableHtml(`Sales per month, ${S.q9city} ${S.q9year}`, ["Month", "Sales"], r.counts.map((d) => [full[d.month - 1], fmtN(d.n)]));
        CG.columns($("qc"), {
          title: `Sales per month in ${S.q9city}, ${S.q9year} (all rows with a sale date)`,
          items: r.counts.map((d) => ({ label: d.label, value: d.n, role: answerRole(r.win.includes(d)), tip: `<b>${full[d.month - 1]} ${S.q9year}</b><br>${fmtN(d.n)} sales` })),
          fmt: fmtN, axisFmt: fmtN, yTitle: "SALES", xTitle: "MONTH OF SALE",
        });
      },
    },
    {
      id: "q10", chart: "HISTOGRAM", title: "Distance to campus on a budget", interactive: true,
      text: "For a selected campus area, maximum budget, and minimum number of bedrooms, what is the median distance to campus (miles_to_campus), and how many sales meet the conditions?",
      teaser() { const r = q10(campusIdx(S.q10c), S.q10b, S.q10beds); return [r.n ? mark(fmt1(r.med) + " miles") : "none", `${esc(S.q10c)}, up to ${fmtK(S.q10b)}, ${S.q10beds}+ beds`]; },
      controls: () => `<label class="field"><span class="mono">CAMPUS AREA</span><select id="q10-c">${A.CAMPUSES.map((c) => `<option value="${esc(c.short)}" ${c.short === S.q10c ? "selected" : ""}>${esc(c.short)} (${esc(c.name)})</option>`).join("")}</select></label>
        <label class="field"><span class="mono">MAXIMUM BUDGET ($)</span><input type="number" id="q10-b" min="0" step="1000" value="${S.q10b}"></label>
        <label class="field"><span class="mono">MINIMUM BEDROOMS</span><input type="number" id="q10-beds" min="0" max="40" step="1" value="${S.q10beds}"></label>`,
      bind(rerender) {
        $("q10-c").addEventListener("change", (e) => { S.q10c = e.target.value; rerender(); });
        $("q10-b").addEventListener("input", (e) => { const v = +e.target.value; if (e.target.value !== "" && Number.isFinite(v)) { S.q10b = v; rerender(); } });
        $("q10-beds").addEventListener("input", (e) => { const v = Math.round(+e.target.value); if (e.target.value !== "" && Number.isFinite(v)) { S.q10beds = v; rerender(); } });
      },
      render(body) {
        const ci = campusIdx(S.q10c);
        const r = q10(ci, S.q10b, S.q10beds);
        if (!r.n) { body.innerHTML = `<div class="empty"><p class="mono">NO SALES MEET THESE CONDITIONS</p><p>No sale with a valid price in the ${esc(A.CAMPUSES[ci].name)} area costs ${fmt$(S.q10b)} or less with ${S.q10beds} or more bedrooms. Try a higher budget or fewer bedrooms.</p></div>`; return; }
        const cap = S.q10b > A.PRICE_MAX ? " The price rule still applies, so no sale above $5,000,000 is counted." : "";
        body.innerHTML = `<p class="answer">In the ${esc(A.CAMPUSES[ci].name)} area, ${mark(fmtN(r.n) + " sales")} cost ${fmt$(S.q10b)} or less and have ${S.q10beds} or more bedrooms. Their median distance to campus is ${mark(fmt1(r.med) + " miles")}.${cap}</p><div class="chart" id="qc"></div>`;
        const bins = Array.from({ length: 16 }, (_, k) => ({ lo: k, hi: k + 1, n: 0 }));
        r.rows.forEach((x) => { bins[Math.min(15, Math.floor(x.miles))].n++; });
        const shown = bins.slice(0, Math.max(...r.rows.map((x) => Math.floor(x.miles))) + 1);
        const medBin = Math.min(15, Math.floor(r.med));
        CG.columns($("qc"), {
          title: "How far the matching sales are from campus (1-mile bins)", gap: 3,
          items: shown.map((b) => ({ label: `${b.lo}`, value: b.n, role: b.lo === medBin ? "answer" : null, tip: `<b>${b.lo} to ${b.hi} miles</b><br>${fmtN(b.n)} sales${b.lo === medBin ? "<br>the median falls in this bin" : ""}` })),
          fmt: fmtN, axisFmt: fmtN, yTitle: "SALES", xTitle: "MILES FROM CAMPUS (BIN START; THE MEDIAN'S BIN IS HIGHLIGHTED)",
        });
      },
    },
  ];
  const qIds = QUESTIONS.map((q) => q.id);
  const qById = (id) => QUESTIONS.find((q) => q.id === id);

  /* ---------------- index and panels ---------------- */
  function renderQIndex() {
    S.q = "";
    $("q-viewer").hidden = true;
    $("q-index").hidden = false;
    $("q-grid").innerHTML = QUESTIONS.map((q, k) => {
      const [big, sub] = q.teaser();
      return `<button type="button" class="icard qcard" data-id="${q.id}">
        <span class="open mono">${q.interactive ? "INTERACTIVE" : "OPEN"}</span>
        <span><span class="mono kicker">Q${k + 1}</span><span class="icard-title">${q.title}</span></span>
        <span><span class="teaser">${big}</span><span class="sub">${sub}</span><span class="ctype mono">${q.chart}</span></span></button>`;
    }).join("");
    $("q-grid").querySelectorAll(".icard").forEach((b) => b.addEventListener("click", () => openQuestion(b.dataset.id)));
    A.writeUrl();
  }

  // scroll = true when opened from a card; switching between questions keeps the page still
  function openQuestion(id, scroll = true) {
    const q = qById(id);
    if (!q) return renderQIndex();
    S.q = id;
    $("q-index").hidden = true;
    const v = $("q-viewer");
    const wasOpen = !v.hidden;
    v.hidden = false;
    const build = () => {
      v.innerHTML = "";
      const go = (n) => openQuestion(n, false);
      const label = (x, short) => short ? "Q" + (qIds.indexOf(x) + 1) : qById(x).title.toUpperCase();
      v.appendChild(A.viewerBar(qIds, id, label, go, renderQIndex, "ALL QUESTIONS"));
      const n = qIds.indexOf(id) + 1;
      const panel = document.createElement("article");
      panel.className = "panel qpanel";
      panel.id = "Q" + n;
      panel.innerHTML = `<p class="mono kicker">Q${n}${q.interactive ? " \u00b7 INTERACTIVE" : " \u00b7 FULL DATASET"}</p><h2>Q${n}. ${q.title}</h2>
        <p class="question">${esc(q.text)}</p>${q.controls ? `<div class="controls q-controls">${q.controls()}</div>` : ""}<div class="panel-body" id="q-body"></div>`;
      v.appendChild(A.viewerStage(panel, qIds, id, (x) => "Q" + (qIds.indexOf(x) + 1) + ". " + qById(x).title, go));
      const rerender = () => { q.render($("q-body")); A.writeUrl(); };
      if (q.bind) q.bind(rerender);
      q.render($("q-body"));
    };
    if (wasOpen && !scroll) A.keepPlace(v, build); else build();
    A.writeUrl();
    if (scroll) A.scrollToMain();
  }

  document.addEventListener("cg-resize", () => { if (S.tab === "questions" && S.q) qById(S.q).render($("q-body")); });
  CG.register({ renderQIndex, openQuestion });
  CG.questions = { q1, q2, q3, q4, q5, q6, q7, q8, q9, q10 };
})();
