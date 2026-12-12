"""Compute the Q1 to Q10 answers with pandas, as an independent check of the website.

Run from the repository root:

    python scripts/check_answers.py

The website computes the same answers in the browser (assets/app.js). If the two ever
disagree, the website is wrong. Q7 to Q10 are shown at a few example settings.
"""

from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
df = pd.read_csv(ROOT / "data" / "college_town_home_sales.csv",
                 dtype={"zipcode": str, "county_fips": str, "parcel_number": str})
df["city_state"] = df.city + ", " + df.state
df["dom"] = (pd.to_datetime(df.contract_date) - pd.to_datetime(df.list_date)).dt.days
df["year"] = df.sale_date.str[:4]
df["month"] = df.sale_date.str[5:7]
valid = df[df.sale_price.between(10_000, 5_000_000)]


def title(t):
    print("\n" + t)


title("Q1. Median sale price by city (valid prices)")
q1 = valid.groupby("city_state").sale_price.median().sort_values(ascending=False)
print(q1.round(0).to_string())

title("Q2. Mean vs median by city (all rows), gap = (mean - median) / median")
q2 = df.groupby("city_state").sale_price.agg(["mean", "median"])
q2["gap_pct"] = (q2["mean"] - q2["median"]) / q2["median"] * 100
print(q2.sort_values("gap_pct", ascending=False).round(1).to_string())
top = q2.gap_pct.idxmax()
print("Largest gap:", top, "| its highest sale:", df[df.city_state == top].sale_price.max())

title("Q3. Rank by mean, all rows vs valid prices (1 = highest)")
r_all = df.groupby("city_state").sale_price.mean().rank(ascending=False, method="min")
r_val = valid.groupby("city_state").sale_price.mean().rank(ascending=False, method="min")
q3 = pd.DataFrame({"rank_all": r_all, "rank_valid": r_val}).astype(int)
q3["moved"] = q3.rank_all - q3.rank_valid
print(q3.sort_values("rank_valid").to_string())

title("Q4. Median price change 2024 to 2025 by campus area (valid prices)")
m = valid.pivot_table(index="university", columns="year", values="sale_price", aggfunc="median")
q4 = ((m["2025"] - m["2024"]) / m["2024"] * 100).sort_values(ascending=False)
print(pd.DataFrame({"2024": m["2024"], "2025": m["2025"], "change_pct": q4}).sort_values("change_pct", ascending=False).round(1).to_string())

title("Q5. Median days on market by campus area (valid prices, both dates)")
print(valid.dropna(subset=["dom"]).groupby("university").dom.agg(["median", "count"]).sort_values("median").to_string())

title("Q6. Tax as % of total sale price by campus area")
t = valid[(valid.tax_annual_amount > 0) & (valid.tax_annual_amount < 0.1 * valid.sale_price)]
g = t.groupby("university")[["tax_annual_amount", "sale_price"]].sum()
print((g.tax_annual_amount / g.sale_price * 100).sort_values(ascending=False).round(3).to_string())

title("Q7. Lowest median price by city for exactly N bedrooms (valid prices)")
for beds in (2, 3, 4):
    s = valid[valid.beds == beds].groupby("city_state").sale_price.agg(["median", "count"]).sort_values("median")
    print(f"  {beds} beds: lowest = {s.index[0]} at {s['median'].iloc[0]:,.0f} ({s['count'].iloc[0]} sales)")

title("Q8. Shortest median days on market by city in a price range (valid prices)")
for lo, hi in ((200_000, 400_000), (400_000, 400_000), (100_000, 1_000_000)):
    s = valid[valid.sale_price.between(lo, hi)].dropna(subset=["dom"])
    s = s.groupby("city_state").dom.agg(["median", "count"]).sort_values("median")
    print(f"  ${lo:,} to ${hi:,}: shortest = {list(s[s['median'] == s['median'].min()].index)} at {s['median'].min()} days")

title("Q9. Sales per month for a city and year (all rows with a sale date)")
for city, year in (("Champaign, IL", "2025"), ("Madison, WI", "2024")):
    s = df[(df.city_state == city) & (df.year == year)].groupby("month").size()
    print(f"  {city} {year}: {s.to_dict()} | most = {list(s[s == s.max()].index)}")

title("Q10. Median miles to campus for a campus, max budget, min bedrooms (valid prices)")
for u, budget, beds in (("University of Illinois Urbana-Champaign", 400_000, 3),
                        ("University of Michigan", 600_000, 2)):
    s = valid[(valid.university == u) & (valid.sale_price <= budget) & (valid.beds >= beds)]
    print(f"  {u}, <= ${budget:,}, {beds}+ beds: {len(s)} sales, median {s.miles_to_campus.median()} miles")
