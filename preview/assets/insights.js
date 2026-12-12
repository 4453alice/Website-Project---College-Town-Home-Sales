/* Campus Gravity, Insights (P1, P2) and Data & methods. */
(() => {
  "use strict";
  const CG = window.CG;
  const A = CG.app;
  const { $, fmt$, fmtK, fmtN, fmt1, fmtPctPlain, esc, median, mean, groupBy } = A;

  /* ---------------- P1: data quality, impossible prices ---------------- */
  function p1Numbers() {
    const all = A.ROWS.filter((r) => r.price != null);
    const valid = A.VALID;
    const below = all.filter((r) => r.price < A.PRICE_MIN), above = all.filter((r) => r.price > A.PRICE_MAX);
    const gAll = groupBy(all, (r) => r.city), gVal = groupBy(valid, (r) => r.city);
    const cities = A.CITIES.map((c) => {
      const a = (gAll.get(c.i) || []).map((r) => r.price), v = (gVal.get(c.i) || []).map((r) => r.price);
      return { name: c.name, meanAll: mean(a), meanVal: mean(v), medAll: median(a), medVal: median(v), removed: a.length - v.length };
    }).map((d) => ({ ...d, meanChg: d.meanVal / d.meanAll - 1, medChg: d.medVal / d.medAll - 1 }));
    return {
      n: all.length, nValid: valid.length, below: below.length, above: above.length,
      zero: all.filter((r) => r.price === 0).length, max: Math.max(...above.map((r) => r.price)),
      meanAll: mean(all.map((r) => r.price)), meanVal: mean(valid.map((r) => r.price)),
      medAll: median(all.map((r) => r.price)), medVal: median(valid.map((r) => r.price)),
      cities: cities.sort((a, b) => a.meanChg - b.meanChg),
      ranks: CG.questions.q3(),
    };
  }

  function renderP1() {
    const p = p1Numbers();
    const top = p.cities[0];
    const maxMed = p.cities.reduce((m, d) => Math.max(m, Math.abs(d.medChg)), 0);
    const moved = p.ranks.moved.map((d) => `${esc(d.name)} ${d.move > 0 ? "up" : "down"} ${Math.abs(d.move)}`);
    $("p1").innerHTML = `<p class="mono kicker">P1 · DATA QUALITY</p><h2>Some prices are impossible</h2>
      <p>The data description warns that some prices cannot be real: ${fmtN(p.below)} sales are under $10,000, including ${p.zero === 1 ? "one" : fmtN(p.zero)} at $0, and ${fmtN(p.above)} are over $5,000,000, up to ${fmt$(p.max)}. I handled this with one scope rule, applied everywhere except Q2, Q3 and Q9, which ask for all rows. Only sales from $10,000 to $5,000,000, inclusive, count. That keeps ${fmtN(p.nValid)} of ${fmtN(p.n)} sales and removes ${fmtN(p.n - p.nValid)}, or ${fmtPctPlain((p.n - p.nValid) / p.n, 2)}.</p>
      <p>The rule barely touches medians but changes means a lot. Across all sales ${Math.round(p.medAll) === Math.round(p.medVal) ? `the median stays at ${fmt$(p.medVal)}` : `the median moves from ${fmt$(p.medAll)} to ${fmt$(p.medVal)}`}, while the mean falls from ${fmt$(p.meanAll)} to ${fmt$(p.meanVal)}. No city's median moves by more than ${fmtPctPlain(maxMed, 1)}. The effect on means is concentrated: ${esc(top.name)}'s mean drops ${fmtPctPlain(-top.meanChg, 1)}, from ${fmt$(top.meanAll)} to ${fmt$(top.meanVal)}, because a single sale there was recorded at ${fmt$(p.max)}. That one row is enough to reorder the city ranking by mean price: ${listOr(moved)} (Q3).</p>
      <p>This is why every summary on this site is a median, and why the rule is stated in Data &amp; methods. A mean without a price rule describes a handful of outliers, not the typical home.</p>
      <div class="chart" id="p1-chart"></div>
      <div class="table-wrap"><table class="plain"><caption>Before and after the price rule, all cities</caption>
        <thead><tr><th scope="col"></th><th scope="col" class="num">All rows</th><th scope="col" class="num">Valid prices</th><th scope="col" class="num">Change</th></tr></thead>
        <tbody>
          <tr><th scope="row">Sales</th><td class="num">${fmtN(p.n)}</td><td class="num">${fmtN(p.nValid)}</td><td class="num">${fmtN(p.nValid - p.n)}</td></tr>
          <tr><th scope="row">Median price</th><td class="num">${fmt$(p.medAll)}</td><td class="num">${fmt$(p.medVal)}</td><td class="num">${fmtPctPlain(p.medVal / p.medAll - 1, 1)}</td></tr>
          <tr><th scope="row">Mean price</th><td class="num">${fmt$(p.meanAll)}</td><td class="num">${fmt$(p.meanVal)}</td><td class="num">${fmtPctPlain(p.meanVal / p.meanAll - 1, 1)}</td></tr>
          <tr><th scope="row">${esc(top.name)} mean</th><td class="num">${fmt$(top.meanAll)}</td><td class="num">${fmt$(top.meanVal)}</td><td class="num">${fmtPctPlain(top.meanChg, 1)}</td></tr>
        </tbody></table></div>`;
    CG.bars($("p1-chart"), {
      title: "How much each city's mean price changes under the price rule",
      items: p.cities.map((d) => ({ label: d.name, value: d.meanChg, role: d === top ? "answer" : null,
        tip: `<b>${esc(d.name)}</b><br>mean, all rows ${fmt$(d.meanAll)}<br>mean, valid prices ${fmt$(d.meanVal)}<br>${fmtN(d.removed)} sales removed` })),
      fmt: (v) => fmtPctPlain(v, 1), axisFmt: (v) => (v * 100).toFixed(0) + "%", xTitle: "CHANGE IN MEAN SALE PRICE AFTER THE RULE (%)",
    });
  }
  const listOr = (a) => a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

  /* ---------------- P2: working with a coding agent (text in content/p2.md) ---------------- */
  let p2Text = null;
  function renderP2() {
    const box = $("p2");
    const draw = () => {
      box.innerHTML = `<p class="mono kicker">P2 · WORKING WITH A CODING AGENT</p><h2>An agent instead of a notebook</h2>` +
        p2Text.split(/\n\s*\n/).map((para) => `<p>${esc(para.trim())}</p>`).join("");
    };
    if (p2Text) return draw();
    box.innerHTML = `<p class="mono">LOADING&hellip;</p>`;
    fetch("../content/p2.md").then((r) => r.ok ? r.text() : Promise.reject(r.status))
      .then((t) => { p2Text = t; draw(); })
      .catch(() => { box.innerHTML = `<p>This section could not be loaded. Please reload the page.</p>`; });
  }

  function renderInsights() {
    renderP1();
    renderP2();
  }

  /* ---------------- Data & methods ---------------- */
  function renderMethods() {
    const rows = A.ROWS, v = A.VALID;
    const noDate = rows.filter((r) => !r.date).length;
    const domN = v.filter((r) => r.dom != null).length;
    const ppsfN = v.filter((r) => r.ppsf).length;
    const bsmtU = rows.filter((r) => r.basement == null).length, fpU = rows.filter((r) => r.fireplace == null).length;
    const bedsU = rows.filter((r) => r.beds == null).length;
    const sqftU = rows.filter((r) => r.sqft == null).length;
    const years = rows.filter((r) => r.date).map((r) => r.date).sort();
    $("methods").innerHTML = `
      <h3>The rules</h3>
      <ol>
        <li><strong>Price scope.</strong> Analyses use sales with a sale_price from $10,000 to $5,000,000, inclusive (a "valid price"): ${fmtN(v.length)} of ${fmtN(rows.length)} sales. This removes clear errors such as a $0 sale and a few very high sales. Q2, Q3 and Q9 use all rows, as they ask.</li>
        <li><strong>Campus area and city.</strong> Campus area is the university column (11 values). City is city and state together, for example Champaign, IL (18 values).</li>
        <li><strong>Days on market</strong> is contract_date minus list_date, in days, only for sales that have both dates (${fmtN(domN)} valid-price sales). A blank date is never treated as zero, and closing time is not included.</li>
        <li><strong>Year and month</strong> come from sale_date. Sales run from ${years[0]} to ${years[years.length - 1]}; 2026 is a partial year.</li>
        <li><strong>Medians</strong> are used unless a question asks for a mean. Ties are all reported.</li>
        <li><strong>Price per square foot</strong> is shown only when living_area_sqft is between 200 and 20,000 (${fmtN(ppsfN)} valid-price sales); ${fmtN(rows.filter((r) => r.sqft === 0).length)} rows list 0 sq ft.</li>
        <li><strong>Tax burden (Q6)</strong> uses valid-price sales with tax_annual_amount above 0 and below 10% of the sale price, so obvious errors such as a $1,000,000,000 bill cannot distort the sums.</li>
        <li><strong>No deduplication.</strong> listing_id is the key. Rows are never removed because they share a street address; condo units in the same building do. home_type is not used because it is unreliable.</li>
      </ol>
      <h3>Missing values</h3>
      <ul>
        <li>${fmtN(noDate)} rows have no sale_date. They are left out of anything by year or month, including Q4 and Q9.</li>
        <li>Rows with a blank list_date or contract_date are left out of days on market only; they still count everywhere else.</li>
        <li>${fmtN(bedsU)} rows have no bedroom count. They are left out of bedroom filters and of Q7 and Q10.</li>
        <li>${fmtN(sqftU)} rows have no living area. They are left out of price per square foot, and of the living area filter whenever it is narrowed.</li>
        <li>Basement is blank on ${fmtN(bsmtU)} rows and fireplace on ${fmtN(fpU)}. Blank means Unknown, not No, and the filters offer Any, Yes, No and Unknown. Garage has no blanks.</li>
        <li>Blank or out-of-range tax amounts are left out of Q6 only.</li>
      </ul>
      <h3>Locations</h3>
      <p>The dataset gives each sale's straight-line miles to its campus landmark but not where the landmark is. The landmark is recovered as the point whose distance to every sale best matches miles_to_campus (largest mismatch about 0.05 miles, the rounding in the data). Each city is placed at the median latitude and longitude of its sales. The circular aerial photos and the pixel band are Esri World Imagery and are decorative only.</p>
      <h3>Charts used for the questions</h3>
      <p>Horizontal bar charts (Q1, Q4, Q6, Q7, Q8), a dumbbell chart (Q2), a slope chart (Q3), a lollipop chart (Q5) and column charts (Q9, and a histogram in Q10).</p>
      <h3>Reproducing the numbers</h3>
      <p>scripts/build_site_data.py turns data/college_town_home_sales.csv into data/derived/sales.json, the file this page loads; the five original dataset files are never edited. Every number is then computed in the browser. scripts/check_answers.py recomputes Q1 to Q10 with pandas as an independent check.</p>
      <h3>Citation</h3>
      <p class="cite">College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.</p>`;
  }

  CG.register({ renderInsights, renderMethods });
})();
