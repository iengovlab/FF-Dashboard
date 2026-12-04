# AGENTS.md: IEN Floods-Firms project context

Read this file first. It is the shared context and memory for anyone working on this dashboard, people and AI agents alike. Keep it current: when a decision is made, a rule changes or a new piece of work starts, update the matching section and add a line to the change log at the end.

## Project in brief
- **Who:** Inclusion Economics Nepal (IEN), Floods-Firms project.
- **What this folder is:** the single IEN Floods-Firms Dashboard (`00_dashboard\`, git repo https://github.com/iengovlab/FF-Dashboard). All project work goes into this one dashboard as tabs or sub-tabs.
- **Live site:** https://iengovlab.github.io/FF-Dashboard/ (GitHub Pages for now; Cloudflare Pages is the plan, see Hosting below).

## Working rules
- **AI agents: first read `AI ACCESS.txt` at the top of the Nepal_Floods folder, and work only inside the files and folders listed there.** Ask the project lead before adding to it; never remove entries.
- Use relative paths only, so everything runs on any device.
- The full way of working (folders, script naming, caching, documentation) is in `1_do\README.md`.
- Keep code and data apart as usual at IEN (`1_do\` scripts, `2_raw\` raw outputs, `4_clean\` clean outputs, `5_documentation\` notes). Exception: `data\nepal_map\` keeps its scripts next to the files they build, so it can be reused as is.
- Name each script exactly like the file it writes, and keep every data file reproducible from its script and saved raw inputs.
- Keep every file in the repo under 25 MB (Cloudflare Pages limit); split large files, as the wards are split by province.
- Leave no temporary or helper files behind.
- Do not push to GitHub without the project lead's OK; show the git commands first.

## 1_sampling: Kathmandu Valley sampling (current work, default tab)

Goal: build the sampling frame for the Kathmandu Valley. Study area (set on 2026-12-04): Kathmandu, Lalitpur and Bhaktapur districts, plus Banepa, Dhulikhel and Panauti municipalities in Kavrepalanchok (285 wards in 24 palikas, 1,160 km²).

Folders (relative to the Nepal_Floods folder):
- Scripts: `1_do\1_sampling\` (run in number order with `uv run <script>`)
- Raw outputs: `2_raw\1_sampling\`. Downloads are kept in `_source\` (on disk only) and every download is logged in `_source\download_log.csv` (time, file, size, MD5, URL, script); scripts stop if a saved download no longer matches its logged MD5.
- Clean outputs: `4_clean\1_sampling\`; dashboard copies in `00_dashboard\data\1_sampling\` (each script writes all three; the dashboard gets map images instead of GeoTIFFs)

| # | Script → output | Source | What it does |
|---|---|---|---|
| 00 | `00_study_area_ktm.py` → `00_study_area_ktm.gpkg` | `data\nepal_map\nepal_wards_2026_prov3.gpkg` | The study area, defined once: wards (with `area_group` = valley / banepa_panauti_dhulikhel), palikas and outline. Every later script and the tab read it. |
| 01 | `01_monitors_bipad_ktm.py` → `01_monitors_bipad_ktm.csv` | BIPAD API `/api/v1/river-stations/` | BIPAD river stations placed in study-area wards by point-in-polygon (nearest ward within 200 m otherwise). `active_2d` = 1 if the last reading is within 48 h of the snapshot. Snapshot 2026-12-04 14:49 (Nepal time): 18 stations, 14 active. |
| 02 | `02_flood_fathom_ktm.py` → `02_flood_fathom_ktm.csv` + `02_flood_fathom_ktm\*.tif` | METEOR Nepal flood hazard maps, modelled by Fathom (published 2019-03-06, ODbL; `npl-flood.zip` from maps.meteor-project.org) | 30 depth layers (3 arc-sec, ~90 m; depth 0.1 to 5 m): river with defences (FD), river without defences (FU), rainfall (P), each for 1-in-5 to 1-in-1000 years. Clipped to the area; per ward and layer: share of 90 m cells (by cell centre) with depth ≥ 0.1, ≥ 0.15, ≥ 0.5 m, mean depth where wet, max depth. |
| 03 | `03_flood_jrc_ktm.py` → `03_flood_jrc_ktm.csv` + `03_flood_jrc_ktm\*.tif` | JRC global river flood hazard maps v2.1.2 (Copernicus EMS / GloFAS; Baugh et al. 2024; CC BY 4.0), tile ID192 N30_E80 | River flood depth without defences, 1-in-10 to 1-in-500 years (~90 m), plus permanent water and JRC's "spurious depth" mask; same ward summary plus `perm_water_share`, `spurious_share`. Depths above 10 m in the valley sit mostly in spurious areas. |
| 04 | `04_flood_gfd_ktm.py` → `04_flood_gfd_ktm.csv` + `04_flood_gfd_ktm\*.tif` | Global Flood Database v1, 2000-2018 (Tellman et al. 2021, Nature; bucket `gfd_v1_4`) | Reads the extent of all 913 events, downloads the 70 that cover the area (about 2 GB, in `_source\gfd\`), and summarises the observed flooded share (MODIS, 250 m, permanent water excluded) per ward and event. 19 events show some flooding in the area. MODIS misses most short local floods, so "no observed flood" is not "no risk". |

Defining high flood risk: the usual threshold is the 1-in-100 year flood zone (1% chance a year; as in US FEMA zones and the Fathom and JRC literature), often with a minimum depth (for example 0.15 m or 0.5 m) to ignore very shallow water. To be checked against the papers we cite.

Dashboard tab: "Kathmandu Sampling" (`tabs\ktm_sampling.js`), first in `TABS` so it opens by default. It loads the study-area file, the monitors and the three flood summaries; a flood image loads only when it is picked. Controls: "Flood map" (Fathom river with/without defences, Fathom rainfall, JRC river, observed floods) and a second box (return period, or flood event). Hovering a ward shows its flood numbers; a table ranks the wards. The footer shows every download date. The River Monitors tab loads nothing until it is opened.

## 2026-10 scoping: station mapping

Goal: list BIPAD river and rain monitoring stations, then, for each river station, list the wards downstream along the river with the along-river distance and the markets in each ward.

Folders (relative to the Nepal_Floods folder):
- Documentation: `5_documentation\` (the dashboard and this file, `AGENTS.md`, in `00_dashboard\`; spot checks in `spotchecks\`)
- Scripts: `1_do\2026-10_scoping_ktm\` (each `.py` is named exactly like the file it writes; run in number order with `uv run <script>`)
- Outputs: `2_raw\2026-10_scoping_ktm\` (downloaded sources cached in `_source\`)
- Codes: `2_raw\00_crosswalk\master_crosswalk_prov_dist_mun.xlsx` (read only)

Every output carries `district_code` (3-digit), `muni_code` (5-digit = crosswalk `municipality_code`) and `ward_code` = muni_code × 100 + ward no. (for example 1010501).

### Pipeline

| # | Script → output | Source | What it does |
|---|---|---|---|
| 01 | `01_wards_nepal.py` → `01_wards_nepal.gpkg` (+ `_match.csv`, `_checks.csv`) | Survey Dept National Geoportal ward layer (`geonode:ward_nameupdated_wgs`) | 6,748 ward polygons plus 44 protected-area pieces (`is_ward=0`, no ward_code). Palikas matched to the crosswalk by normalized name within district (exact, then phonetic, then fuzzy); checks ward counts and areas against the crosswalk. |
| 02 | `02_rivers_hydrorivers.py` → `02_rivers_hydrorivers.gpkg` | [HydroRIVERS v1.0 Asia](https://www.hydrosheds.org/products/hydrorivers) | Reaches within Nepal + 10 km buffer. Keeps `HYRIV_ID`, `NEXT_DOWN`, `LENGTH_KM`, `MAIN_RIV`, `ORD_STRA`, `UPLAND_SKM`, `DIS_AV_CMS`, `in_nepal`. |
| 03 | `03_monitors_bipad.py` → `03_monitors_bipad.csv` | BIPAD API `/api/v1/river-stations/`, `/api/v1/rain-stations/` (behind [bipadportal.gov.np/realtime](https://bipadportal.gov.np/realtime/)); DHM station list ([hydrology.gov.np](https://hydrology.gov.np)) | 948 stations (284 river `RIV_###`, 664 rain `RAI_###`, ordered by BIPAD id). `active_2d` = 1 if the last reading is within 48 h of the BIPAD snapshot (`snapshot_at`, `last_reading_at`, `hours_since_reading`); 188 river stations are active. BIPAD-reported admin units plus point-in-polygon codes from 01; mismatch flags; distance to the nearest river; cross-check against DHM coordinates. |
| 04 | `04_markets_osm.py` → `04_markets_osm.csv` | OpenStreetMap via Overpass | 1,508 features: `amenity=marketplace`, `landuse=retail/commercial`, and anything named Bazar/Bazaar/Haat/Mandi/बजार/हाट. Codes by point-in-polygon on 01. |
| 05 | `05_downstream_wards.py` → `05_downstream_wards.csv` | 01–04 | Active river monitors only (`ACTIVE_WINDOW_H=48`), and wards within `MAX_RIVER_KM=25` along the river: one row per monitor × downstream ward (2,059 rows; 188 monitors; 1,293 wards; median 10 wards per monitor). The monitor is snapped to the nearest reach (if that reach drains less than 50 km², the smallest reach of at least 50 km² within 1 km is used instead; see `snap_method`), then the path follows `NEXT_DOWN` until 25 km or the Nepal border (`path_end`). A ward is included if the path crosses it. `river_km` = along-channel km from the snapped monitor to where the path first enters the ward. `markets` lists the 04 names in that ward (`;`-separated), with `n_markets` and `market_ids`. |

## Dashboard: how it is built, hosted and maintained

This section is the hand-over guide for the dashboard in `00_dashboard\` (this folder).

### Principles
1. **Hosting:** the dashboard is hosted on Cloudflare (Cloudflare Pages), which publishes it straight from the GitHub repository. Every push to the `main` branch updates the live site within a minute or two.
2. **Accounts:** both the Cloudflare account and the GitHub account that host the dashboard belong to IEN, not to any individual. The GitHub repository is https://github.com/iengovlab/FF-Dashboard.
3. **Access:** the IEN GitHub account gives our individual GitHub accounts access to the repository (Settings > Collaborators). People edit and push with their own accounts; nobody shares the IEN login.
4. **One dashboard:** we use a single dashboard for all project work. Each new piece of work is added as a tab (or a sub-tab under an existing tab), not as a new site. Each tab loads its data only when it is first opened, so adding tabs does not slow down the others.

### How the dashboard is built
- It is a static website: plain HTML, CSS and JavaScript, with no build step and no server code. The browser reads the data files directly (GeoPackage files with sql.js, CSV files with PapaParse) and draws the map with Leaflet. All three libraries load from cdnjs.
- All paths are relative, so the same folder works locally, on Cloudflare and on any device.
- Files in `00_dashboard\`:

| Path | Role |
|---|---|
| `index.html` | Page layout: header, tab bars and one `<main class="page" data-page="...">` block per tab or sub-tab. |
| `style.css` | IEN look (terracotta `#CE8769` from the logo, warm beige, Montserrat) with light and dark themes. |
| `theme.js` | Light/dark toggle in the header. It follows the computer's setting until someone picks a theme, and then remembers that choice in the browser. |
| `tabs.js` | The list of tabs and sub-tabs (`TABS`). It builds the tab bars and the Archived dropdown, shows the open page and keeps it in the address (`#river-monitors`). |
| `tabs\river_monitors.js` | Code for the River Monitors tab. |
| `gpkg.js` | Small reader for GeoPackage geometries. |
| `serve.js` | Local preview server only (not used online). |
| `assets\` | IEN logos and fonts, copied from `Nepal_IEN\0_admin\9_logos_letterhead` (see its README). |
| `data\nepal_map\` | Shared Nepal boundaries with IEN codes (ward, municipality, district, province, country) and the scripts that build them. See its README. |
| `data\<project folder>\` | Data for one piece of work, e.g. `data\2026-10_scoping_ktm\` for this scoping. Each has a README saying where its files are created. |

### Adding a new piece of work (a new tab)
1. Put its data in a new `data\<project folder>\` with a short README on where the files come from. Reuse `data\nepal_map\` for boundaries instead of copying them.
2. Add the tab to `TABS` at the top of `tabs.js` (with `subs` for sub-tabs).
3. Add its `<main class="page" data-page="<tab id>" hidden>` block in `index.html` (for a sub-tab: `data-page="<tab id>/<sub id>"`), and its script tag at the bottom.
4. Write `tabs\<tab id>.js`. Start loading data inside a `tabshown` listener for that page, as `tabs\river_monitors.js` does, so nothing downloads until someone opens the tab.
5. Check it locally, then commit and push (below).

### Archiving a tab
When a piece of work is finished, set `archived: true` on its entry in `TABS` (`tabs.js`). It leaves the tab bar and appears in the "Archived" dropdown at the right end of the tab bar, from where it still opens with its data. Nothing is deleted, so it can be brought back by removing the flag.

### Working on it locally
1. Get the code: either use this Dropbox folder (it is a git clone), or run `git clone https://github.com/iengovlab/FF-Dashboard.git`.
2. In `00_dashboard\`, run `node serve.js` and open http://127.0.0.1:8765. Browsers block a double-clicked `index.html` from reading `data\`, so the small server is needed.
3. Commit and push with your own GitHub account: `git add -A`, `git commit -m "..."`, `git push origin main`. Cloudflare publishes the new version automatically.

### Hosting
Today the site is served by GitHub Pages from the `main` branch: https://iengovlab.github.io/FF-Dashboard/. The plan is to move it to Cloudflare Pages on the IEN Cloudflare account, connected to the same repository.

#### Setting up Cloudflare Pages (one time, by whoever holds the IEN accounts)
1. In the IEN Cloudflare account: Workers & Pages > Create > Pages > Connect to Git, sign in with the IEN GitHub account, and pick `iengovlab/FF-Dashboard`.
2. Production branch `main`; framework preset None; build command empty; build output directory `/`.
3. Save and deploy. Cloudflare gives a `*.pages.dev` address; a custom domain can be added under the project's Custom domains.
4. Keep every file under 25 MB (Cloudflare Pages limit; GitHub also warns above 50 MB). This is why the ward boundaries are split into one file per province (`nepal_wards_2026_prov1.gpkg` to `_prov7.gpkg`, 6 to 9 MB each); the largest file today is `nepal_muni_2026.gpkg` at about 18 MB. Split any new large file the same way.
5. In the IEN GitHub account, add each team member under the repository's Settings > Collaborators.

## Files in `5_documentation\`

| File | Content |
|---|---|
| `00_dashboard\` | Interactive map dashboard of the outputs, and this file (`index.html`, with its own copy of the data: 01 as `00_dashboard\data\nepal_map\nepal_wards_2026_prov1.gpkg` to `_prov7.gpkg` (one per province), shared across dashboards and rebuilt by `nepal_wards_2026.py` next to them; 02–05 in `00_dashboard\data\2026-10_scoping_ktm\`). View it online through Cloudflare Pages (see the dashboard section above), or locally with `node serve.js`. The code is hosted in the IEN GitHub account at https://github.com/iengovlab/FF-Dashboard; accounts with access to that repo can push changes. |
| `spotchecks\` | Independent checks of the scoping outputs 01 to 05 (outside the repo). Start with `spotchecks\01_spotchecks_overview.md`. |

## Change log
Newest first. Add a line for every change that matters to the next person.
- 2026-12-04: Kathmandu Sampling study area changed to Kathmandu, Lalitpur, Bhaktapur + Banepa, Dhulikhel, Panauti (`00_study_area_ktm.py`); monitors rerun on the same BIPAD snapshot (18). Flood maps added from Fathom/METEOR (`02_`), JRC v2.1.2 (`03_`) and the Global Flood Database (`04_`), with a download log (`_source\download_log.csv`) and flood selectors on the tab.
- 2026-12-04: New work `1_sampling` (Kathmandu Valley): folders in `1_do\`, `2_raw\`, `4_clean\` and `data\`; script `01_monitors_bipad_ktm.py` (BIPAD river monitors in Kathmandu, Lalitpur, Bhaktapur and Kavrepalanchok: 21); new default tab "Kathmandu Sampling". Scoping folders renamed from `01_2026-10_scoping_ktm` to `2026-10_scoping_ktm` everywhere (scripts, data, docs). Way of working written up in `1_do\README.md`; `AI ACCESS.txt` rule added to the working rules.
- 2026-12-04: `00_dashboard\` and `spotchecks\` moved up from `5_documentation\01_2026-10_scoping_ktm\` to `5_documentation\`; paths in this file and in `spotchecks\02_spot_check_05.py` updated.
- 2026-11-18: Dashboard reorganised: folder renamed `00_dashboard\`; shared Nepal boundaries in `data\nepal_map\` (ward, municipality, district, province, country; wards split by province; scripts pinned and rebuild verified); scoping data in `data\2026-10_scoping_ktm\`; tabs with an Archived dropdown; IEN theme with logo, Montserrat and a dark mode; data loads only for open tabs. This file renamed from `01_workflow_overview.md` to `AGENTS.md`; spot checks documented separately in `..\spotchecks\01_spotchecks_overview.md`.
- 2026-10: Scoping pipeline 01 to 05 and the first dashboard.
