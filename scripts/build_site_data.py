"""Build the data file the Campus Gravity site loads.

Reads:  data/college_town_home_sales.csv   (never modified)
Writes: data/derived/sales.json            (all 35,442 rows, only the columns the site uses)

Run from the repository root:

    python scripts/build_site_data.py

Every row is kept, because some questions use all rows (Q2, Q3, Q9). The site applies the
rules itself, in assets/app.js:

  * Valid price: sale_price from $10,000 to $5,000,000, inclusive.
  * Days on market: contract_date minus list_date, only when both dates exist.
  * Price per sq ft: only when living_area_sqft is between 200 and 20,000.
  * Medians unless a question asks for a mean. listing_id is the key; nothing is
    deduplicated by street address. home_type is not used.

Blanks stay blank (null in the JSON). A blank basement or fireplace value means "unknown",
not "no".

Campus landmarks: the dataset gives miles_to_campus but not the landmark coordinates. The
script recovers each landmark by least squares: the point whose straight-line distance to
every sale best matches that sale's miles_to_campus. City points are the median latitude and
longitude of the city's sales.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "college_town_home_sales.csv"
OUT = ROOT / "data" / "derived" / "sales.json"

SHORT_NAMES = {
    "University of Illinois Urbana-Champaign": "Illinois",
    "Purdue University": "Purdue",
    "The University of Iowa": "Iowa",
    "University of Florida": "Florida",
    "University of Georgia": "Georgia",
    "The Pennsylvania State University": "Penn State",
    "University of Wisconsin-Madison": "Wisconsin",
    "University of Michigan": "Michigan",
    "University of Virginia": "Virginia",
    "The University of North Carolina at Chapel Hill": "UNC",
    "University of California, Davis": "UC Davis",
}
EARTH_MILES = 3958.8


def haversine_miles(lat1, lon1, lat2, lon2):
    p1, p2 = np.radians(lat1), np.radians(lat2)
    a = np.sin((p2 - p1) / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(np.radians(lon2 - lon1) / 2) ** 2
    return 2 * EARTH_MILES * np.arcsin(np.sqrt(a))


def fit_center(g):
    lat, lon, miles = g.latitude.values, g.longitude.values, g.miles_to_campus.values
    start = [lat[miles.argmin()], lon[miles.argmin()]]
    res = least_squares(lambda c: haversine_miles(lat, lon, c[0], c[1]) - miles, start)
    err = np.abs(haversine_miles(lat, lon, res.x[0], res.x[1]) - miles).max()
    return float(res.x[0]), float(res.x[1]), float(err)


def num(v, digits=None):
    if pd.isna(v):
        return None
    return round(float(v), digits) if digits is not None else int(v)


def main():
    df = pd.read_csv(SRC, dtype={"zipcode": str, "county_fips": str, "parcel_number": str})

    universities = sorted(df.university.unique(), key=lambda u: SHORT_NAMES[u])
    campuses = []
    for u in universities:
        lat, lon, err = fit_center(df[df.university == u])
        campuses.append({"name": u, "short": SHORT_NAMES[u], "lat": round(lat, 5),
                         "lon": round(lon, 5), "fit_max_error_miles": round(err, 3)})
    u_index = {u: i for i, u in enumerate(universities)}

    df["city_state"] = df.city + ", " + df.state
    city_names = sorted(df.city_state.unique())
    c_index = {c: i for i, c in enumerate(city_names)}
    cities = []
    for c in city_names:
        g = df[df.city_state == c]
        cities.append({"name": c, "campus": u_index[g.university.mode()[0]],
                       "lat": round(float(g.latitude.median()), 5),
                       "lon": round(float(g.longitude.median()), 5)})

    dom = (pd.to_datetime(df.contract_date) - pd.to_datetime(df.list_date)).dt.days

    rows = []
    for r, d in zip(df.itertuples(index=False), dom):
        rows.append([
            round(r.latitude, 5), round(r.longitude, 5),
            num(r.sale_price), num(r.living_area_sqft), num(r.beds), num(r.baths, 1),
            num(r.year_built), num(d), round(r.miles_to_campus, 2),
            u_index[r.university], c_index[r.city_state],
            r.sale_date if isinstance(r.sale_date, str) else None,
            num(r.tax_annual_amount, 2), num(r.has_basement), num(r.has_fireplace),
        ])

    out = {
        "source": "College-town home sales dataset, version 1.0 (2026). University of "
                  "Illinois-Deloitte Foundation Center for Business Emerging Technologies. "
                  "Data collected March 2026.",
        "columns": ["lat", "lon", "price", "sqft", "beds", "baths", "year_built",
                    "dom", "miles", "campus", "city", "sale_date", "tax", "basement",
                    "fireplace"],
        "campuses": campuses,
        "cities": cities,
        "rows": rows,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(rows):,} rows, {OUT.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
