<p align="center">
  <a href="https://geowarning.cn/"><img src="assets/icon-192.png" width="120" alt="GeoWarning 3D shield logo"></a>
</p>

<h1 align="center">GeoWarning</h1>

<p align="center"><strong>See risk before it arrives.</strong><br>Global disaster monitoring, weather outlooks and emergency preparedness.</p>

<p align="center">
  <a href="https://geowarning.cn/"><strong>Open live site</strong></a> · <a href="README.zh.md">简体中文</a> · <a href="https://github.com/SamLi46267/Geowarning/issues">Report an issue</a> · <a href="backend/README.md">Deployment guide</a>
</p>

<p align="center">
  <a href="https://github.com/SamLi46267/Geowarning/actions/workflows/deploy.yml"><img alt="GitHub Pages deployment status" src="https://github.com/SamLi46267/Geowarning/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
</p>

<p align="center">
  <a href="https://geowarning.cn/"><img src="docs/screenshots/home-desktop.webp" width="72%" alt="GeoWarning dark-theme desktop homepage with the new disaster-globe logo, interactive Earth and alert shortcuts"></a>
  <a href="https://geowarning.cn/"><img src="docs/screenshots/home-mobile.webp" width="21%" alt="GeoWarning light-theme mobile homepage and bottom navigation with the new logo"></a>
</p>

GeoWarning brings official disaster reports, interactive maps, model-based weather outlooks, historical analytics and emergency resources together in one free-to-browse website. It supports desktop and mobile, light and dark themes, and six interface languages (Chinese, English, Spanish, French, Italian and Japanese).

> [!IMPORTANT]
> GeoWarning provides information and model estimates. Always consult current official warnings and local emergency services. Archived data, forecasts and an empty alert list cannot establish safety.

[Logo (PNG)](assets/icon-192.png) · [App icon](assets/icon-512.png) · [Social sharing card](assets/og-card.png)

## Explore GeoWarning

| [Global alerts](https://geowarning.cn/#/global) | [Model Explorer](https://geowarning.cn/#/predictions?explore=whatif) |
| :--- | :--- |
| [![GDACS and USGS hazard reports on the 3D globe](docs/screenshots/global-alerts.webp)](https://geowarning.cn/#/global) | [![Model inputs, calculation path and simulated result](docs/screenshots/model-explorer.webp)](https://geowarning.cn/#/predictions?explore=whatif) |
| Explore earthquakes, floods and other hazards on interactive 2D and 3D maps, filter reports, and follow source links. | Follow the steps behind weather estimates and experiment with What If scenarios. Model estimates are clearly distinguished from official warnings. |

| [Historical analytics](https://geowarning.cn/#/analytics) | [Preparedness mini-games](https://geowarning.cn/#/products) |
| :--- | :--- |
| [![Historical hazard analytics with filters and a time-series chart](docs/screenshots/analytics.webp)](https://geowarning.cn/#/analytics) | [![AquaSentry Water Rescue and PyroGuard Forest Patrol](docs/screenshots/products.webp)](https://geowarning.cn/#/products) |
| Filter collected records by date, place and hazard type, and compare historical trends. | Practise decision-making through water rescue and forest patrol challenges. |

*The homepage screenshots show the new branding in the review build. Other screenshots illustrate released features. Reports and statistics reflect the time of capture.*

- **Regional alerts** · [China](https://geowarning.cn/#/china), [United States](https://geowarning.cn/#/bulletins), [Europe and Japan](https://geowarning.cn/#/regional).
- **Forecasts and preparedness** · [Weather outlooks](https://geowarning.cn/#/predictions), [rescue contacts](https://geowarning.cn/#/rescue), [safety guide](https://geowarning.cn/#/guide), [emergency tools](https://geowarning.cn/#/tools).
- **Accessibility and offline support** · Adjustable text size, contrast, reduced motion, low-bandwidth mode and offline safety guidance.

<details>
<summary><strong>See the complete feature list</strong></summary>

| Page | Features |
| --- | --- |
| Main | Explore the 3D globe, regional alert shortcuts and featured tools. Open a summary card to view the related records. |
| China | Choose a province, city, or district. Tap a city dot on either China map to jump to that city's warnings. Use **Open larger map** for a bigger view. Warning details include affected areas, recommended actions, expiry countdown, copyable brief, optional read-aloud, local rescue links, and the original notice when available. Secondary hazards are described qualitatively. |
| Global Alerts | Explore earthquakes and GDACS reports on the 2D/3D world map. Open the **Live disaster list** dialog, use the **Major / Urgent only** filter, toggle **Tectonic plates** and **Watch radii** layers, and inspect shaking intensity (MMI), felt reports, tsunami flag advisory banners, copyable briefs, optional read-aloud, and local rescue links. The map panel and list show GDACS reports in update order. Earthquake magnitudes use an amber-to-red scale. |
| U.S. weather alerts | Read National Weather Service bulletins by state or territory with CAP 1.2 urgency/certainty/response chips, live expiry countdowns, **Major / Urgent only** filter, **Warning polygons** overlay, copyable briefs, optional read-aloud, and local rescue links. Open a bulletin for the issuing office, dates, affected area, and original instructions when supplied. |
| Regional official feeds | View Europe (MeteoAlarm across 30+ national agencies) and Japan (JMA seismic & tsunami advisories) with honest status indicators distinguishing awaiting, current, outdated, and unavailable states. |
| Predictions | Explore weather outlooks, local forecast estimates, Model Explorer, What If scenarios and other hazards. Model estimates are educational and separate from official alerts. |
| Analytics | Open the dedicated analytics page to explore collected historical disaster and alert statistics, coverage and source status. |
| Sources & coverage | Look up the coverage limits, collection schedule, source definitions, and official links for each feed. |
| Database and rescue contacts | Browse collected historical records and find relief organizations or official directories by country or region. |
| Guide, Tools, and Products | Read preparedness guides, use first-aid cards, checklists, a printable family emergency plan, the Quick Safety Check-In message generator, and AquaSentry Water Rescue and PyroGuard Forest Patrol, interactive preparedness mini-games with levels and local scores. |
| Settings | Change language, text size, contrast, motion, theme, Low-Bandwidth Crisis Mode, browser reminders (5-minute polling option, optional alert chime, overnight Quiet Hours with Red/Extreme override, per-place watch radius & hazard filters), Alert Inbox, Offline Readiness & JSON backup/restore, System Status & static Atom/GeoJSON feeds, keyboard shortcuts (`/` or `Ctrl/Cmd+K` search, `?` help), and PWA install/shortcuts. |

</details>

## Run locally

Clone the repository and serve the site over HTTP using Python 3.

```sh
git clone https://github.com/SamLi46267/Geowarning.git
cd Geowarning
python3 -m http.server 8000
```

Open `http://localhost:8000/`. The site uses the repository's published snapshots, which may be stale. No compilation or package install is needed.

Use Node.js 22 or newer and Python 3 to run the checks:

```sh
node --test backend/*.test.mjs
python3 -m unittest discover -s backend -p "test_*.py"
```

To exercise site preparation and generate the search catalog and four static syndication feeds without changing tracked files, stage a copy and serve that instead:

```sh
site="$(mktemp -d)"
cp -R index.html CNAME favicon.svg sw.js manifest.webmanifest robots.txt sitemap.xml css js assets public-data "$site/"
ALLOW_STALE_DATA=1 node backend/prepare-site.mjs "$site"
python3 -m http.server 8000 --directory "$site"
```

## How it works

- **Collection** — GitHub Actions periodically retrieves and validates source data, retaining source timestamps.
- **Publishing** — GitHub Pages serves the website and published snapshots. Everyday browsing needs no separate application server.
- **Browser** — HTML, CSS, JavaScript and Three.js power the map, predictions and mini-games. Where supported, the browser checks public APIs and falls back to published snapshots when needed.

See the [collection and deployment guide](backend/README.md), [map layers](docs/map-layers.md) and [weather model evaluation](docs/weather-evaluation.md) for technical details.

## Where the data comes from

GitHub Actions collects the China, GDACS, earthquake, Europe MeteoAlarm, and Japan JMA data. GitHub Pages serves the resulting snapshots. Normal browsing and local development require no API keys.

- **U.S. weather alerts:** The browser checks the NWS API on open and every 10 minutes while visible. When a direct request fails, GeoWarning shows the latest published NWS snapshot with its original collection time. The U.S. state map shows the highest reported severity for each state and lists bulletin counts using NWS zone codes. Snapshot collection runs on a recurring schedule, subject to GitHub Actions delays. [NWS API documentation](https://www.weather.gov/documentation/services-web-api)
- **China warnings:** WeatherCN, a data service authorized by the China Meteorological Administration. The provider reports at city level. District filtering uses place names in the official text. Broad city notices may apply to all districts. The scheduled collector rotates through 77 configured cities, normally four per 15-minute slot, with a rolling limit of 450 attempts in 24 hours. Separate weather readouts may use Open-Meteo.
- **Global hazards:** The live map and list check the official GDACS RSS and USGS earthquake feeds periodically while visible. **Update data** checks immediately. Published snapshots provide a fallback when either direct feed is unavailable. If a manual check still shows overdue data, **Request a published update** opens the GitHub collection request form.
- **Earthquake and GDACS snapshots:** Each collector is scheduled every five minutes, subject to GitHub Actions delays. Scheduled earthquake collection uses USGS. A manual earthquake workflow may use APIZERO when configured.
- **Regional official feeds (Europe & Japan):** Scheduled GitHub Actions workflows collect Europe MeteoAlarm CAP/Atom warnings (every 30 minutes) and Japan JMA open JSON seismic & tsunami advisories (every 20 minutes). No API keys are required.
- **Open syndication feeds (Atom 1.0 & GeoJSON):** Site preparation generates four static feeds from published snapshots (`public-data/feeds/global-major.xml`, `us-severe.xml`, `china-active.xml`, and `all-active.geojson`) for RSS/Atom readers and downstream tools with no external backend required.
- **History and rescue contacts:** The archive contains records collected by this project. The rescue directory covers listed organizations and public contact resources. It does not provide dispatch or verify current availability.

**Refresh published data** reloads the latest published snapshot. On the China page and expanded map, **Update data** opens a GitHub issue form. Sign in and submit it to request a collection run, subject to shared limits. See the [collection and deployment guide](backend/README.md) for setup, quota rules, and GitHub Actions secrets.

## How to read stale or missing data

China map dots retain the original time and result of the last successful check. Green means no alerts at that check, yellow means alerts were found, and red means at least one red alert was found. A dashed ring marks a historical result, including when a China result is more than six hours old. Gray means there is no prior result.

When GDACS updates are overdue, dashed markers show last-reported locations whose current status is unconfirmed. Europe and Japan regional feeds explicitly show awaiting, outdated, or unavailable states when no recent verified check exists—never implying safety. Neither archived records nor an empty list can establish that an area is safe. Follow current instructions from local authorities and call your local emergency number in an emergency.

After visiting online, the safety guide can be read offline in the same browser. Browser reminders and the Alert Inbox only check and record while the page is open and cannot replace official emergency notifications. The snapshot download counter in Settings records this browser's attempts, including failures.

## Repository layout

- [3D shield logo source](docs/branding/GeoWarning-Shield-3D.glb) (GLB).
- `index.html`, `css/`, `js/`, and `assets/` contain the static site.
- `public-data/` contains published warnings, disaster records, and directory data.
- `backend/` contains collectors, tests, and site preparation scripts.
- `.github/workflows/` contains collection and GitHub Pages publishing workflows.

## Contributing and license

Report bugs, suggest improvements or share reproducible examples through [GitHub Issues](https://github.com/SamLi46267/Geowarning/issues). Project code is distributed under the [MIT license](LICENSE). Third-party datasets and map imagery are subject to their respective terms.
