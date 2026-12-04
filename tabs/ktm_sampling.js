/* Tab "Kathmandu Sampling": Kathmandu, Lalitpur and Bhaktapur districts plus Banepa, Dhulikhel and Panauti (Kavre).
   Reads data/1_sampling (made by the scripts in 1_do/1_sampling):
     00_study_area_ktm.gpkg       study-area wards, palikas and outline
     01_monitors_bipad_ktm.csv    BIPAD river monitors in the area
     02_flood_fathom_ktm/ + .csv  METEOR/Fathom modelled flood depth (images listed in layers.json) and summary per ward and layer
     03_flood_jrc_ktm/ + .csv     JRC modelled river flood depth, same layout
     04_flood_gfd_ktm/ + .csv     Global Flood Database observed flood events, same layout
   Nothing is downloaded until this tab is first shown; a flood image is fetched only when it is selected. */
(function () {
  "use strict";
  const PAGE = "ktm-sampling";
  const PROJECT = "data/1_sampling/";
  const AREA = PROJECT + "00_study_area_ktm.gpkg";
  const MONITORS = PROJECT + "01_monitors_bipad_ktm.csv";
  // flood sources: modelled depth maps (by return period) and observed events
  const SOURCES = {
    fathom: { dir: PROJECT + "02_flood_fathom_ktm/", csv: PROJECT + "02_flood_fathom_ktm.csv", label: "Fathom (METEOR)" },
    jrc: { dir: PROJECT + "03_flood_jrc_ktm/", csv: PROJECT + "03_flood_jrc_ktm.csv", label: "JRC" },
    gfd: { dir: PROJECT + "04_flood_gfd_ktm/", csv: PROJECT + "04_flood_gfd_ktm.csv", label: "Global Flood Database" },
  };
  const H_DEF = 48; // a monitor counts as active if its last reading is within this many hours of the BIPAD snapshot
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const num = (v) => (v === "" || v == null ? null : Number(v));
  const pct = (v) => (v == null || isNaN(v) ? "n/a" : (100 * v).toFixed(0) + "%");
  const status = (s) => { $("ksStatus").textContent = s; };
  const BIPAD = "https://bipadportal.gov.np";
  const bipadRec = (bid) => `${BIPAD}/api/v1/river-stations/${parseInt(bid)}/?format=json`;
  const gmaps = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

  let started = false, SQL = null;
  document.addEventListener("tabshown", (e) => { if (e.detail === PAGE && !started) { started = true; loadAll(); } });

  // polygon rings as Leaflet [lat, lon]
  function rings(g) {
    const ring = (r) => r.map(([x, y]) => [y, x]);
    if (g.type === "Polygon") return [g.coordinates.map(ring)];
    if (g.type === "MultiPolygon") return g.coordinates.map((p) => p.map(ring));
    return [];
  }
  async function getText(f) { const r = await fetch(f); if (!r.ok) throw new Error(f + " not found (HTTP " + r.status + ")"); return r.text(); }
  const csv = (t) => Papa.parse(t, { header: true, skipEmptyLines: true }).data;

  async function loadAll() {
    try {
      status("Reading river monitors and flood summaries…");
      const keys = Object.keys(SOURCES);
      const texts = await Promise.all([getText(MONITORS), ...keys.flatMap((k) => [getText(SOURCES[k].csv), getText(SOURCES[k].dir + "layers.json")])]);
      const mon = texts[0], flood = {};
      keys.forEach((k, i) => { flood[k] = { rows: csv(texts[1 + 2 * i]), meta: JSON.parse(texts[2 + 2 * i]) }; });
      status("Loading GeoPackage reader…");
      SQL = await initSqlJs({ locateFile: (f) => "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/" + f });
      status("Reading study-area boundaries…");
      const r = await fetch(AREA);
      if (!r.ok) throw new Error(AREA + " not found (HTTP " + r.status + ")");
      const db = new SQL.Database(new Uint8Array(await r.arrayBuffer()));
      const read = (sql) => { const q = db.prepare(sql), out = []; while (q.step()) out.push(q.get()); q.free(); return out; };
      const wards = read("SELECT ward_code, ward_no, muni_name, district_name, area_group, geom FROM wards")
        .map(([c, w, m, d, g, geom]) => ({ code: c, ward: w, muni: m, dist: d, group: g, poly: rings(GPKG.parse(geom)) }));
      const munis = read("SELECT muni_name, area_group, geom FROM munis").map(([m, g, geom]) => ({ muni: m, group: g, poly: rings(GPKG.parse(geom)) }));
      const area = read("SELECT geom FROM area").map(([geom]) => rings(GPKG.parse(geom)));
      db.close();
      status("");
      start({ mons: csv(mon), flood, wards, munis, area });
    } catch (err) { console.error(err); status("Could not load the data: " + err.message + ". If you opened this file directly, run it through a web server (see README)."); }
  }

  function start(D) {
    const mons = D.mons.filter((r) => r.lat).map((r) => ({ id: r.monitor_id, bid: r.bipad_id, name: r.name, basin: r.basin, lat: +r.lat, lon: +r.lon,
      dist: r.district_name, muni: r.muni_name, ward: r.ward_no, hrs: num(r.hours_since_reading), last: r.last_reading_at,
      warn: r.warning_level, danger: r.danger_level }));
    const snapshot = D.mons.find((r) => r.snapshot_at)?.snapshot_at || "n/a";
    const isActive = (m) => m.hrs != null && m.hrs <= H_DEF;
    // flood summaries: "<source>:<layer>" -> ward_code -> row, with one share/depth shape for every source
    const fl = {};
    for (const [k, F] of Object.entries(D.flood)) for (const r of F.rows) {
      const lay = k + ":" + (r.layer || r.event);
      (fl[lay] ||= {})[r.ward_code] = k === "gfd" ? { ...r, wet_share: r.flooded_share, wet_share_05: "", mean_depth_wet: "", max_depth: "" } : r;
    }
    const FM = D.flood.fathom.meta, JM = D.flood.jrc.meta, GM = D.flood.gfd.meta;
    const cap = (s) => s[0].toUpperCase() + s.slice(1);

    // ---- selectors: map (source + flood type), then return period or event
    const MAPS = [["", "No flood layer"]];
    for (const [t, v] of Object.entries(FM.types)) MAPS.push(["fathom:" + t, "Fathom: " + v]);
    MAPS.push(["jrc:R", "JRC: river flooding, no flood defences"]);
    MAPS.push(["gfd:obs", `Observed floods 2000-2018 (Global Flood Database, ${GM.layers.length} events here)`]);
    for (const [v, t] of MAPS) $("ksFType").insertAdjacentHTML("beforeend", `<option value="${v}">${esc(t)}</option>`);
    function fillSecond() {
      const [src] = $("ksFType").value.split(":"), prev = $("ksFRp").value, sel = $("ksFRp");
      sel.innerHTML = "";
      if (src === "gfd") {
        $("ksFRpLbl").textContent = "Flood event";
        for (const e of GM.layers) sel.insertAdjacentHTML("beforeend", `<option value="${esc(e.layer)}">${esc(e.start)} to ${esc(e.end)} (DFO ${e.dfo_id})</option>`);
        if (!GM.layers.length) sel.insertAdjacentHTML("beforeend", `<option value="">none in the study area</option>`);
      } else {
        $("ksFRpLbl").textContent = "How rare a flood";
        const rps = src === "jrc" ? JM.return_periods : FM.return_periods;
        for (const rp of rps) sel.insertAdjacentHTML("beforeend", `<option value="${rp}">1-in-${rp} year flood (${+(100 / rp).toFixed(1)}% chance a year)</option>`);
        sel.value = [...sel.options].some((o) => o.value === prev) ? prev : "100";
      }
    }
    $("ksFType").value = "fathom:FU"; fillSecond();
    // current layer as "<source>:<layer id>", e.g. fathom:FU_1in100, jrc:R_1in100, gfd:DFO_4459_From_...
    const layerId = () => { const v = $("ksFType").value; if (!v) return ""; const [src, t] = v.split(":");
      return src === "gfd" ? ($("ksFRp").value ? "gfd:" + $("ksFRp").value : "") : `${src}:${t}_1in${$("ksFRp").value}`; };
    const layerMeta = (lay) => { const [src, id] = lay.split(":"); return { src, M: D.flood[src].meta, L: D.flood[src].meta.layers.find((x) => x.layer === id) }; };
    const layerName = (lay) => { if (!lay) return ""; const { src, L } = layerMeta(lay);
      if (src === "gfd") return L ? `observed flood ${L.start} to ${L.end}` : "observed flood";
      const [t, rp] = lay.split(":")[1].split("_1in"); return `${src === "jrc" ? "JRC river flooding" : "Fathom " + FM.types[t]}, 1-in-${rp} year`; };

    $("ksLoader").hidden = true; $("ksApp").hidden = false;
    const map = L.map("ksMap", { preferCanvas: true }).setView([27.65, 85.4], 11);
    document.addEventListener("tabshown", (e) => { if (e.detail === PAGE) map.invalidateSize(); });
    const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
    const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery &copy; Esri" });
    L.control.layers({ "OpenStreetMap": osm, "Satellite (Esri)": sat }, null, { collapsed: true }).addTo(map);
    map.createPane("flood"); map.getPane("flood").style.zIndex = 350;

    // legends
    const legend = L.control({ position: "bottomleft" });
    legend.onAdd = () => { const d = L.DomUtil.create("div", "legend"); d.innerHTML =
      `<div><i style="background:${css("--active")};border-radius:1px"></i>active river monitor (≤ ${H_DEF} h)</div>` +
      `<div><i style="background:${css("--inactive")};border-radius:1px"></i>inactive river monitor</div>` +
      `<div><i style="background:transparent;border:2px solid ${css("--brand-dark")};border-radius:2px"></i>study area</div>`; return d; };
    legend.addTo(map);
    const floodLegend = L.control({ position: "bottomleft" });
    floodLegend.onAdd = () => L.DomUtil.create("div", "legend floodleg");
    const legendHtml = (src) => src === "gfd"
      ? `<div class="ft">Observed flood</div><div><i style="background:${GM.colour};border-radius:1px"></i>water seen by satellite (250 m)</div>`
      : `<div class="ft">Flood depth (m)</div>` + FM.classes.map(([lo, c], i) => {
          const hi = FM.classes[i + 1] ? FM.classes[i + 1][0] : null;
          return `<div><i style="background:${c};border-radius:1px"></i>${hi ? lo + " – " + hi : "≥ " + lo}</div>`; }).join("");

    // study area outline and palikas
    const b = L.latLngBounds([]);
    for (const p of D.area) b.extend(L.polygon(p, { color: css("--brand-dark"), weight: 2.6, fill: false, interactive: false }).addTo(map).getBounds());
    for (const m of D.munis) L.polygon(m.poly, { color: css("--admin-line"), weight: 1.2, dashArray: "4 4", fill: false, interactive: false }).addTo(map);
    setTimeout(() => { map.invalidateSize(); if (b.isValid()) map.fitBounds(b.pad(0.02), { animate: false }); }, 100);

    // wards: thin outlines, hover shows the flood numbers for the selected layer
    const gWards = L.layerGroup();
    const wardInfo = (w) => { const lay = layerId(), r = lay && fl[lay] ? fl[lay][w.code] : null;
      if (!r) return `<b>${esc(w.muni)} - ${esc(w.ward)}</b><br>${esc(w.dist)}`;
      return `<b>${esc(w.muni)} - ${esc(w.ward)}</b><br>${esc(w.dist)}<br>${esc(layerName(lay))}:` + (lay.startsWith("gfd:")
        ? `<br>${pct(+r.wet_share)} of the ward seen flooded`
        : `<br>${pct(+r.wet_share)} of the ward flooded (≥ 0.1 m)<br>mean depth where flooded ${(+r.mean_depth_wet).toFixed(2)} m · max ${(+r.max_depth).toFixed(2)} m` +
          (+r.spurious_share > 0 ? `<br><i>JRC warns depths here may be unrealistic (${pct(+r.spurious_share)} of ward)</i>` : "")); };
    for (const w of D.wards) {
      if (!w.code) continue;
      L.polygon(w.poly, { color: css("--ward-line"), weight: 0.6, opacity: 0.7, fill: true, fillOpacity: 0 })
        .bindTooltip(() => wardInfo(w), { sticky: true }).addTo(gWards);
    }
    const syncWards = () => { if ($("ksWards").checked) map.addLayer(gWards); else map.removeLayer(gWards); };
    $("ksWards").addEventListener("change", syncWards); syncWards();

    // flood image (one PNG per layer, already masked to the study area)
    let floodImg = null;
    function syncFlood() {
      const lay = layerId();
      if (floodImg) { map.removeLayer(floodImg); floodImg = null; }
      $("ksFRp").disabled = !$("ksFType").value;
      const { src, L: L0 } = lay ? layerMeta(lay) : {};
      if (!L0) { if (floodLegend._map) floodLegend.remove(); renderWards(); return; }
      floodImg = L.imageOverlay(SOURCES[src].dir + L0.png, L0.bounds, { pane: "flood", className: "floodimg", opacity: +$("ksFOp").value, interactive: false }).addTo(map);
      if (!floodLegend._map) floodLegend.addTo(map);
      floodLegend.getContainer().innerHTML = legendHtml(src);
      renderWards();
    }
    $("ksFType").addEventListener("change", () => { fillSecond(); syncFlood(); });
    $("ksFRp").addEventListener("change", syncFlood);
    $("ksFOp").addEventListener("input", () => { if (floodImg) floodImg.setOpacity(+$("ksFOp").value); });

    // monitors
    const gMon = L.layerGroup().addTo(map);
    function popup(m) {
      return `<b>${esc(m.name)}</b><br>${esc(m.basin || "")} basin · ${esc(m.muni || "")}${m.ward ? " - " + esc(m.ward) : ""}, ${esc(m.dist || "")}` +
        `<br>last reading: ${esc(m.last || "n/a")} (${m.hrs == null ? "n/a" : m.hrs.toFixed(1) + " h before snapshot"})` +
        (m.warn || m.danger ? `<br>warning level ${esc(m.warn || "n/a")} m · danger level ${esc(m.danger || "n/a")} m` : "") +
        `<br><a href="${BIPAD}/realtime/" target="_blank" rel="noopener">BIPAD realtime</a> · <a href="${bipadRec(m.bid)}" target="_blank" rel="noopener">station record</a>` +
        ` · <a href="${gmaps(m.lat, m.lon)}" target="_blank" rel="noopener">Google Maps</a>`;
    }
    function renderMonitors() {
      gMon.clearLayers();
      const vis = mons.filter((m) => $("ksInactive").checked || isActive(m));
      for (const m of vis) {
        const a = isActive(m);
        L.marker([m.lat, m.lon], { icon: L.divIcon({ className: "monsq" + (a ? "" : " off"), iconSize: [12, 12], popupAnchor: [0, -6] }), zIndexOffset: a ? 1000 : 0 })
          .bindTooltip(`<b>${esc(m.name)}</b><br>${esc(m.muni)}, ${esc(m.dist)} · ${a ? "active" : "inactive"}`).bindPopup(popup(m)).addTo(gMon);
      }
      $("ksCount").textContent = `(${vis.length})`;
      $("ksTbl").querySelector("tbody").innerHTML = vis.map((m) => `<tr><td>${esc(m.id)}</td><td><a href="${bipadRec(m.bid)}" target="_blank" rel="noopener">${esc(m.name)}</a></td>` +
        `<td>${esc(m.basin || "")}</td><td>${esc(m.dist)}</td><td>${esc(m.muni || "")}</td><td class="num">${esc(m.ward || "")}</td>` +
        `<td>${isActive(m) ? "active" : "inactive"}</td><td>${esc((m.last || "").slice(0, 16).replace("T", " "))}</td>` +
        `<td><a href="${gmaps(m.lat, m.lon)}" target="_blank" rel="noopener">Google Maps</a></td></tr>`).join("")
        || `<tr><td colspan="9" class="muted">No monitors for these settings.</td></tr>`;
      renderTiles();
    }
    $("ksInactive").addEventListener("change", renderMonitors);

    // ward table for the selected flood layer, most flooded first
    const wardRows = () => { const lay = layerId(); return lay && fl[lay] ? Object.values(fl[lay]).filter((r) => r.ward_code) : []; };
    function renderWards() {
      const lay = layerId(), rows = wardRows();
      rows.sort((a, b) => b.wet_share - a.wet_share || b.mean_depth_wet - a.mean_depth_wet);
      $("ksWCount").textContent = lay ? `(${layerName(lay)}: ${rows.filter((r) => +r.wet_share > 0).length} of ${rows.length} wards have some flooding)` : "(pick a flood layer)";
      const d2 = (v) => (v === "" || v == null ? "–" : (+v).toFixed(2)), p2 = (v) => (v === "" || v == null ? "–" : pct(+v));
      $("ksWTbl").querySelector("tbody").innerHTML = rows.filter((r) => +r.wet_share > 0).map((r) => `<tr><td>${esc(r.district_name)}</td><td>${esc(r.muni_name)}</td><td class="num">${esc(r.ward_no)}</td>` +
        `<td class="num">${pct(+r.wet_share)}</td><td class="num">${p2(r.wet_share_05)}</td><td class="num">${d2(r.mean_depth_wet)}</td><td class="num">${d2(r.max_depth)}</td></tr>`).join("")
        || `<tr><td colspan="7" class="muted">${lay ? "No ward has flooding in this layer." : "No flood layer selected."}</td></tr>`;
      renderTiles();
    }
    function renderTiles() {
      const lay = layerId(), rows = wardRows();
      $("ksTiles").innerHTML = `<b>${mons.length}</b> river monitors, <b>${mons.filter(isActive).length}</b> active · <b>${D.wards.filter((w) => w.code).length}</b> wards in ` +
        `<b>${D.munis.length}</b> palikas` + (lay ? ` · <b>${rows.filter((r) => +r.wet_share >= 0.1).length}</b> wards with at least 10% of their area flooded (${esc(layerName(lay))})` : "");
    }

    $("ksFoot").innerHTML = `Downloaded: BIPAD snapshot <b>${esc(snapshot)}</b> · Fathom/METEOR maps (published ${esc(FM.published)}) <b>${esc(FM.downloaded_at)}</b>` +
      ` · JRC v${esc(JM.version)} <b>${esc(JM.downloaded_at)}</b> · Global Flood Database <b>${esc(GM.downloaded_at || GM.index_built)}</b>` +
      ` (${GM.events_covering_area} of ${GM.events_checked} events cover the area, ${GM.layers.length} show flooding in it). Full log: <code>2_raw/1_sampling/_source/download_log.csv</code>.`;
    renderMonitors(); syncFlood();
  }
})();
