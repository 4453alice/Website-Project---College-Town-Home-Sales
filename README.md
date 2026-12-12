# Campus Gravity

An interactive website about 35,442 home sales around 11 US university campuses. It answers ten questions about prices, price changes, days on market and property tax across 18 college-town cities, and lets you explore one idea in depth: **how strongly does each campus pull on the price of the homes around it?**

**Live site:** https://4453alice.github.io/Website-Project---College-Town-Home-Sales/

## What the site answers

The site has four tabs.

- **Explore.** Filters for area (campus or city), year, bedrooms, price range, living area (slider and number inputs), basement and fireplace. Key numbers at the top follow the filters. Five cards: a map filter of every campus and city, the "gravity curve" of price per square foot by distance from campus, a campus premium ranking, a side-by-side comparison of any two areas, and a sortable results table. The filter settings are saved in the page address, so a copied link opens the same view.
- **Questions.** Q1 to Q10, each with a written answer and a chart. Q1 to Q6 use the full dataset; Q7 to Q10 have their own settings and recompute as you change them.
- **Insights.** P1 shows how impossible prices distort means and rankings. P2 compares working with a coding agent to working in a Jupyter notebook.
- **Data & methods.** Every rule, how missing values are handled, and the citation.

A few findings: Davis, CA has the highest median sale price ($889,000). Illinois had the largest median price increase from 2024 to 2025 (+7.6%) and the highest property tax burden (1.93% of sale price). Illinois is also the only campus where homes within a mile of campus cost *less* per square foot than homes 4 or more miles away, while Michigan has the strongest pull (+96%).

## How it was built

- **Coding agent:** Claude (Anthropic) in the Claude app, model Claude Opus 5.5. Each session is recorded in [`AGENT_LOG.md`](AGENT_LOG.md).
- **Site:** plain HTML, CSS and JavaScript with hand-built SVG charts. [Leaflet](https://leafletjs.com/) 1.9.4 for the map, with Esri map tiles and imagery.
- **Data preparation:** Python with pandas, NumPy and SciPy.
- **Fonts:** Hanken Grotesk, DM Mono and Sawarabi Mincho from Google Fonts.
- **Hosting:** GitHub Pages, published by `.github/workflows/pages.yml` on every push to `main`.

## Files

| Path | What it is |
|---|---|
| `index.html` | The page |
| `assets/app.js` | Data loading, rules, filters, page address, theme |
| `assets/explore.js`, `assets/questions.js`, `assets/insights.js` | The Explore, Questions, Insights and Data & methods tabs |
| `assets/charts.js` | Small SVG chart and sortable table library |
| `assets/style.css` | Styles for the light and dark themes |
| `assets/vendor/leaflet/` | Local copy of the Leaflet map library and its license |
| `content/p2.md` | The text of Insight P2 |
| `data/college_town_home_sales.*` | The original dataset in five formats, never edited |
| `data/derived/sales.json` | The file the site loads, made by the script below |
| `scripts/build_site_data.py` | Makes `data/derived/sales.json` from the CSV |
| `scripts/check_answers.py` | Recomputes Q1 to Q10 with pandas as an independent check |
| `docs/data_description_sheet.md` | What every column means, and five problems in the data |
| `AGENTS.md`, `AGENT_LOG.md` | Instructions for the coding agent, and the log of my sessions |

To rebuild the data file and check the answers, run from the repository root:

```
python scripts/build_site_data.py
python scripts/check_answers.py
```

## Data notes

- **Price rule.** Sales with a sale_price from $10,000 to $5,000,000, inclusive, count as valid: 35,371 of 35,442. This removes 40 sales under $10,000 (one at $0) and 31 over $5,000,000 (up to $81,510,000). Q2, Q3 and Q9 use all rows, as they ask.
- **Days on market** is contract_date minus list_date, only for sales with both dates. A blank date is never treated as zero.
- **Medians** are used unless a question asks for a mean, and ties are all reported.
- **Price per square foot** only when living area is between 200 and 20,000 sq ft (127 rows list 0 sq ft).
- **Property tax (Q6)** uses tax amounts above 0 and below 10% of the sale price, which removes obvious errors such as a $1,000,000,000 bill.
- **Missing values** are left out only of the measure that needs them. A blank basement or fireplace means Unknown, not No.
- **No deduplication by address.** listing_id is the key; condo units in one building share an address. home_type is not used because it is unreliable.
- **Locations.** The dataset has no campus coordinates, so each campus landmark is recovered as the point whose distance to every sale best matches miles_to_campus. Cities sit at the median latitude and longitude of their sales.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
