# 1_sampling

Data for the Kathmandu Valley sampling work (tab "Kathmandu Sampling"). Copies of script outputs; do not edit here.
Study area: Kathmandu, Lalitpur and Bhaktapur districts, plus Banepa, Dhulikhel and Panauti municipalities (Kavrepalanchok).

| File | Created by | Content |
|---|---|---|
| `00_study_area_ktm.gpkg` | `00_study_area_ktm.py` | Study-area wards, palikas and outline (IEN codes) |
| `01_monitors_bipad_ktm.csv` | `01_monitors_bipad_ktm.py` | BIPAD river monitors in the area |
| `02_flood_fathom_ktm.csv`, `02_flood_fathom_ktm/` | `02_flood_fathom_ktm.py` | METEOR/Fathom modelled flood depth: summary per ward and layer; map images (`layers.json` lists them) |
| `03_flood_jrc_ktm.csv`, `03_flood_jrc_ktm/` | `03_flood_jrc_ktm.py` | JRC modelled river flood depth, same layout |
| `04_flood_gfd_ktm.csv`, `04_flood_gfd_ktm/` | `04_flood_gfd_ktm.py` | Global Flood Database observed floods 2000-2018, same layout |

Scripts are in `1_do/1_sampling/` in the Nepal_Floods Dropbox, run in number order with `uv run <script>`. Each writes its output to `2_raw/1_sampling/`, and the same file to `4_clean/1_sampling/` and here (the dashboard gets map images; the clipped GeoTIFFs are in `2_raw` and `4_clean`).
Downloaded sources stay in `2_raw/1_sampling/_source/` (on disk only, not on GitHub). Every download is listed in `_source/download_log.csv` with its time, size, MD5 and URL; the scripts refuse to run if a saved source no longer matches its logged MD5.
Full method: `AGENTS.md` at the top of this dashboard folder.
