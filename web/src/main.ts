// Shroomy (branch `lab`, the key version since 15 Nov 2026; grew out of Shroomy Lite). Today's growing conditions, phone first.
// Open the site: the whole island. Double tap: zoom in to the 250 m squares, centred on the
// tapped spot. Tap a square: its card. Same scores as V5 (made by the pipeline, not here).
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles/app.css";

import * as maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { fileUrl, pmtiles } from "./map/files";
import { addOverlays, applyView, setRainData, setReplayFrame, setSelection } from "./map/layers";
import { baseStyle } from "./map/style";
import { Panel } from "./ui/controls";
import { loadCellDetail, words, type CellsIndex, type Meta } from "./ui/card";
import { mountAgree, mountEmergency } from "./ui/safety";
import { applyTheme, systemTheme } from "./ui/theme";
import { hideMapTip as hideTip, mountTips, showAt } from "./ui/tips";
import { renderLegend } from "./ui/legend";
import { readPatch, type Heat50 } from "./map/heat50";
import { mountTuck } from "./ui/tuck";
import { mountSpecies } from "./ui/species";
import { FullMap, readUrlView, trackMapReady } from "./ui/fullmap";
import { countAction, countPage, mountCounter } from "./count";
import { T } from "./i18n";
import { mountLangSwitch } from "./ui/lang";

const abs = fileUrl;
declare const __BUILD_ID__: string;                   // set by vite.config.ts, new for every build

/** The double tap lands here: the 50 m shade squares show, each about 13 screen pixels wide,
 *  so one solid colour can be tapped (Real, 13 Nov), with ~1.5 km of forest around. */
const SQUARE_ZOOM = 14;
const DISTRICT_ZOOM = 10.5;                           // first double tap from the whole island stops here
/** Two taps closer than this (time, distance) are a double tap. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 40;
/** The "whole island" button: a small house (the start view). */
const HOME_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.2 2.5 11.1l1.3 1.5L5 11.6V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1v-8.4l1.2 1 1.3-1.5L12 3.2Z"/></svg>`;
const CYPRUS: [[number, number], [number, number]] = [[32.27, 34.56], [34.6, 35.7]];

function cyprusToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Nicosia" }).format(new Date());
}

async function main() {
  const urlView = readUrlView();                       // ?full=1 and ?theme=light|dark
  const theme = urlView.theme ?? systemTheme();
  applyTheme(theme);
  // Test copies say so in the header (VITE_PREVIEW_LABEL in web/.env.local, not in git).
  // The key version has no badge in the header (Real, 26 Nov 2026: the logo needs the room; "Beta" stays on the About page).
  const previewLabel = (import.meta.env.VITE_PREVIEW_LABEL as string | undefined) ?? "";
  if (previewLabel) {
    document.querySelector(".brand-text")?.insertAdjacentHTML("beforeend",
      ` <span class="ver-badge" data-tip="${T.main.betaTip}">${previewLabel.replace(/[&<>"]/g, "")}</span>`);
  }
  mountCounter();
  countPage("/");
  mountLangSwitch("");
  mountTips();
  mountEmergency([...document.querySelectorAll<HTMLElement>("[data-emergency]")]);
  mountAgree();                                        // first visit: the warning to agree to

  maplibregl.setWorkerUrl(abs("vendor/maplibre-gl-worker.mjs"));
  const protocol = new Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  const [meta, cellsIndex, heatFile] = await Promise.all([
    fetch(abs("data/meta.json"), { cache: "no-cache" }).then((r) => r.json() as Promise<Meta>),
    fetch(abs("data/cells_info.json"), { cache: "no-cache" }).then((r) => (r.ok ? r.json() as Promise<CellsIndex> : null)).catch(() => null),
    // Lab: the 50 m heat map, if it was made (scripts/lab-heat50.py).
    fetch(abs("data/heat50.json"), { cache: "no-cache" })
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").indexOf("html") < 0 ? r.json() as Promise<Heat50> : null)).catch(() => null),
  ]);
  // Only when it was made from this very weather update. STAGING: taps read the patch from this map itself
  // (heat50.ts readPatch), so the separate 50 m shade file is no longer published or loaded.
  const heat = heatFile && heatFile.weather_run === meta.weather_run ? heatFile : null;
  meta.cells = cellsIndex;                             // STAGING: the card reads the new score parts by name
  if (heat) meta.heat50 = heat;

  // Today only: the day in the data that is today in Cyprus (day 0 on a normal morning).
  const today = cyprusToday();
  const found = meta.days.findIndex((d) => d.date === today);
  const day = found >= 0 ? found : 0;
  if (meta.weather_run < today) {
    const d = document.getElementById("delayed")!;
    d.textContent = T.main.delayed(meta.weather_run);
    d.dataset.tip = T.main.delayedTip;
    d.hidden = false;
  }

  // Map files get the data version in their address, so after each daily update the browser
  // fetches fresh pieces instead of mixing in old cached copies (which breaks PMTiles reads).
  const ver = encodeURIComponent(`${meta.generated_utc}-${__BUILD_ID__}`);
  const v = (p: string) => `${abs(p)}?v=${ver}`;
  const urls = { terrain: v(pmtiles("tiles/terrain.pmtiles")), cells: v(pmtiles("data/cells.pmtiles")),
    reserves: abs("data/reserves.geojson"),
    heat: heat ? v(pmtiles("data/heat50.pmtiles")) : undefined,
    history: meta.history ? v(pmtiles("data/history.pmtiles")) : undefined };  // STAGING: the Year replay

  const map = new maplibregl.Map({
    container: "map",
    style: baseStyle(theme, v(pmtiles("tiles/basemap.pmtiles"))),
    bounds: CYPRUS,
    fitBoundsOptions: { padding: 20 },
    maxBounds: [[29.0, 32.0], [37.8, 38.2]],
    maxZoom: 16,
    maxPitch: 0,
    dragRotate: false,                                 // flat, north up: nothing to get lost in
    pitchWithRotate: false,
    doubleClickZoom: false,                            // our own double tap (below)
    // STAGING (Real, 29 Nov 2026): no ⓘ credits box. One small line instead (below), as the licences need a credit
    // on the map (OpenStreetMap: ODbL); the full list is on the About page.
    attributionControl: false,
  });
  map.touchZoomRotate.disableRotation();
  // STAGING (Real, 29 Nov 2026): the small credit line sits bottom right, under the location button.
  map.addControl({
    onAdd: () => {
      const a = document.createElement("a");
      a.className = "maplibregl-ctrl map-credit";
      a.href = "about.html#full-credits";
      a.textContent = T.main.creditLine;
      a.dataset.tip = T.main.creditTip;
      return a;
    },
    onRemove: () => {},
  }, "bottom-right");
  map.keyboard.disableRotation();
  if (import.meta.env.DEV) {
    (window as unknown as { map: unknown }).map = map;
    map.on("error", (e) => console.error("[map]", e.error?.message ?? e));
  }
  // If the server answers a "give me this piece" request with the whole file (it can, when the
  // browser holds pieces of an older upload), the map file cannot be read and the map stays empty.
  // Ask again under a fresh address, at most three times.
  let pieceRetries = 0, pieceTimer = 0;
  map.on("error", (e) => {
    if (!/content-length|Byte Serving|Wrong magic number/i.test(String(e.error?.message ?? "")) || pieceRetries >= 3 || pieceTimer) return;
    pieceTimer = window.setTimeout(() => {
      pieceTimer = 0;
      pieceRetries++;
      for (const [id, src] of Object.entries(map.getStyle().sources)) {
        const url = (src as { url?: string }).url;
        if (!url?.startsWith("pmtiles://")) continue;
        const fresh = `${url.replace(/&r=\d+$/, "")}&r=${pieceRetries}`;
        (map.getSource(id) as unknown as { setUrl?: (u: string) => void } | undefined)?.setUrl?.(fresh);
      }
    }, 800);
  });
  // STAGING (Real, 29 Nov 2026): the "show where I am" button at the bottom (above the panel on phones), not the top.
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), "bottom-right");
  // STAGING (Real, 29 Nov 2026): a button back to the whole island, for when you have zoomed in too far.
  map.addControl({
    onAdd: () => {
      const div = document.createElement("div");
      div.className = "maplibregl-ctrl maplibregl-ctrl-group";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ctrl-island";
      b.innerHTML = HOME_ICON;
      b.setAttribute("aria-label", T.main.islandLabel);
      b.dataset.tip = T.main.islandTip;
      b.addEventListener("click", () => goHome());
      div.append(b);
      return div;
    },
    onRemove: () => {},
  }, "bottom-left");
  const geo = document.querySelector<HTMLButtonElement>(".maplibregl-ctrl-geolocate");
  if (geo) { geo.removeAttribute("title"); geo.dataset.tip = T.main.geoTip; }

  const sheet = document.getElementById("sheet")!;
  const phone = matchMedia("(max-width: 899px)");
  // Fit Cyprus into the part of the map NOT covered by the panel.
  /** STAGING: the 🏠 button: back to exactly the view the site opened with (same centre and zoom). */
  let startView: { center: maplibregl.LngLat; zoom: number } | null = null;
  const goHome = () => {
    if (!startView || fullMap.on) { fitCyprus(true); return; }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.easeTo({ ...startView, bearing: 0, pitch: 0, padding: { top: 0, right: 0, bottom: 0, left: 0 }, duration: still ? 0 : 700 });
  };
  const fitCyprus = (animate = false) => {
    if (fullMap.on) { fullMap.frame(); return; }
    const pad = phone.matches
      ? { top: 4, right: 4, left: 4, bottom: sheet.offsetHeight + 4 }
      : { top: 24, right: 60, bottom: 24, left: sheet.offsetWidth + 40 };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.fitBounds(CYPRUS, { padding: pad, duration: animate && !still ? 700 : 0 });
  };
  // Phones: the replay panel is tall and would crop the island. Opening the replay glides the map
  // out so the whole island sits above the panel; going back glides it to where it was.
  let beforeReplay: { center: maplibregl.LngLat; zoom: number; bearing: number; pitch: number; padding: maplibregl.PaddingOptions } | null = null;
  const frameReplay = (on: boolean) => {
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900;
    if (on) {
      if (!phone.matches || fullMap.on || beforeReplay) return;
      beforeReplay = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding() };
      map.fitBounds(CYPRUS, { padding: { top: 8, right: 8, left: 8, bottom: sheet.offsetHeight + 8 }, bearing: 0, pitch: 0, duration });
    } else if (beforeReplay) {
      const was = beforeReplay;
      beforeReplay = null;
      if (!fullMap.on) map.easeTo({ ...was, duration });
    }
  };
  // Full map mode (whole island, flat, north up; for screenshots) and <html data-map-ready>.
  const mapBusy = trackMapReady(map, () => !!map.getLayer("cells-fill"));
  const fullMap = new FullMap(map, { before: () => hideTip(), after: () => fitCyprus(), busy: mapBusy });
  // STAGING (Real, 29 Nov 2026): no Full map button. Full map mode stays for screenshot links (?full=1).
  if (urlView.full) fullMap.set(true, false);

  // ------------------------------------------------------------ the panel and the tapped square
  let picked: { i: number; lngLat: maplibregl.LngLat; small: GeoJSON.Geometry | null } | null = null;
  /** Middle of a square (all its pieces: a square can be cut in two where map tiles meet). */
  const middle = (geoms: GeoJSON.Geometry[]): maplibregl.LngLat | null => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const walk = (c: unknown): void => {
      if (Array.isArray(c) && typeof c[0] === "number") {
        const [x, y] = c as number[];
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      } else if (Array.isArray(c)) c.forEach(walk);
    };
    for (const g of geoms) if ("coordinates" in g) walk(g.coordinates);
    return x0 <= x1 ? new maplibregl.LngLat((x0 + x1) / 2, (y0 + y1) / 2) : null;
  };
  const pinEl = document.createElement("div");
  pinEl.className = "pick-pin";
  pinEl.setAttribute("aria-hidden", "true");
  const pin = new maplibregl.Marker({ element: pinEl });
  const applySelection = () => {
    setSelection(map, picked?.i ?? null, picked?.small ?? null);
    // Close up the 50 m outline marks the spot; the ring would hide it.
    if (picked && !picked.small) pin.setLngLat(picked.lngLat).addTo(map); else pin.remove();
  };

  const legendEl = document.getElementById("map-legend")!;
  const openSpecies = mountSpecies(() => Number(meta.days[day].date.slice(5, 7)));
  const panel: Panel = new Panel(sheet, meta, day, {
    onMode: (p) => { mapBusy(); applyView(map, p.view); drawLegend(); frameReplay(p.view.mode !== "conditions"); },
    onFrame: (p) => { setReplayFrame(map, p.view); drawLegend(); },
    loadRain: async () => {
      const rain = await fetch(abs("data/rain.geojson"), { cache: "no-cache" }).then((r) => {
        if (!r.ok) throw new Error(`rain ${r.status}`);
        return r.json() as Promise<GeoJSON.FeatureCollection>;
      });
      setRainData(map, rain);
      // island average per day, for the timeline (temperature and soil: only if the file has them)
      const mean = (key: "d" | "t" | "m"): number[] | null => {
        const sum = new Array(30).fill(0), n = new Array(30).fill(0);
        for (const f of rain.features) {
          const a = (f.properties as Record<string, (number | null)[] | undefined>)[key];
          if (!a) continue;
          for (let k = 0; k < 30; k++) if (typeof a[k] === "number") { sum[k] += a[k] as number; n[k]++; }
        }
        return n.every((c) => c > 0) ? sum.map((x, k) => x / n[k]) : null;
      };
      return { rain: mean("d") ?? new Array(30).fill(0), temp: mean("t"), soil: mean("m"),
        year: meta.history ? meta.history.island.map((x) => x ?? NaN) : null };
    },
    onCardClosed: () => { picked = null; applySelection(); },
    openSpecies,
  });
  const drawLegend = () => renderLegend(legendEl, panel.view, map.getZoom(), !!heat);
  drawLegend();
  map.on("zoom", drawLegend);

  // Keep map buttons above the bottom panel on phones.
  new ResizeObserver(() => document.documentElement.style.setProperty("--sheet-h", `${sheet.offsetHeight + 8}px`))
    .observe(sheet);
  // UX (Real, 29 Nov 2026): zooming in tucks the panel away, step by step with the zoom (ui/tuck.ts).
  mountTuck(map, sheet, sheet.parentElement!, { firstZoom: () => startView?.zoom ?? null, enabled: () => !fullMap.on });
  // Dev server only (never in a build): the map for the recording script (data/ux/record.mjs).
  if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = map;

  // As soon as the map style is read (not after the whole base map has arrived), so the forest
  // colours load together with the base map and show on first open.
  let overlaysOn = false;
  const startOverlays = () => {
    if (overlaysOn) return;
    overlaysOn = true;
    addOverlays(map, theme, urls, panel.view);
    fitCyprus();
    startView = { center: map.getCenter(), zoom: map.getZoom() };   // the 🏠 button comes back to exactly this
  };
  // The credits start folded (the "i" button opens them), so they do not cover the map on a phone.
  const foldCredits = () => document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
  map.once("load", foldCredits);
  map.once("idle", foldCredits);
  map.once("style.load", startOverlays);
  map.once("load", startOverlays);

  // Loading message: hide once the map has drawn its layers for the first time.
  const loading = document.getElementById("loading")!;
  const slow = window.setTimeout(() => {
    document.getElementById("loading-text")!.textContent = T.main.slow;
  }, 12000);
  map.once("idle", () => {
    window.clearTimeout(slow);
    loading.classList.add("done");
    window.setTimeout(() => (loading.hidden = true), 400);
  });

  /** Open the card of the square under this point (or close the card if there is none). */
  const pick = (point: maplibregl.Point, lngLat: maplibregl.LngLat) => {
    if (panel.mode !== "conditions" || !map.getLayer("cells-fill")) return;
    const cover = phoneCover();                       // UX: measured before the card replaces the panel's content
    const f = map.queryRenderedFeatures(point, { layers: ["cells-fill"] })[0];
    if (!f) { panel.closeCard(); return; }
    const props = f.properties as Record<string, number>;
    const i = Number(props.i);
    // Close up (STAGING): the 50 m patch's number, read from the 50 m map under the finger.
    const closeUp = !!heat && !!urls.heat && map.getZoom() >= 11.5;
    // The dot and the view sit in the middle of the tapped square; close up, on the spot that was tapped.
    const cellParts = map.querySourceFeatures("cells", { sourceLayer: "cells", filter: ["==", ["get", "i"], i] });
    const centre = closeUp ? lngLat : middle([f.geometry, ...cellParts.map((p) => p.geometry)]) ?? lngLat;
    picked = { i, lngLat: centre, small: null };
    applySelection();
    countAction("square-card");                        // that a square was opened, never which one
    let detail: Awaited<ReturnType<typeof loadCellDetail>> | null = null, failed = false;
    let patch: number | null | undefined = closeUp ? undefined : null;
    const show = (same: boolean) => { if (picked?.i === i) panel.showCard({ props, closeUp, patch, detail, failed }, same); };
    show(false);
    if (closeUp) {
      readPatch(urls.heat!.replace(/^pmtiles:\/\//, ""), lngLat.lng, lngLat.lat)
        .then((v) => { patch = v; show(true); }).catch(() => { patch = null; show(true); });
    }
    if (cellsIndex) {
      loadCellDetail(abs("data/"), cellsIndex, i, day)
        .then((d) => { detail = d; show(true); })
        .catch(() => { failed = true; show(true); });
    } else { failed = true; show(true); }
    // Keep the tapped square in view, above the panel on phones / beside it on computers.
    const pad = phone.matches ? { bottom: cover ?? sheet.offsetHeight, top: 0, left: 0, right: 0 }
      : { left: sheet.offsetWidth + 32, top: 0, bottom: 0, right: 0 };
    map.easeTo({ center: centre, padding: pad, duration: 400 });
  };

  /** UX: phones, panel tucked away (ui/tuck.ts): how much of the map it still covers; null = the panel is up. */
  function phoneCover(): number | null {
    if (!sheet.classList.contains("tucked")) return null;
    return Math.max(0, map.getContainer().getBoundingClientRect().bottom - sheet.getBoundingClientRect().top);
  }

  /** Double tap: zoom in, centred on that exact spot. From the whole island it goes in two steps
   *  (district, then the 250 m squares): in one leap a finger a few pixels off lands kilometres away. */
  const zoomTo = (lngLat: maplibregl.LngLat) => {
    const z = map.getZoom();
    const target = z < DISTRICT_ZOOM - 0.25 ? DISTRICT_ZOOM
      : z < SQUARE_ZOOM - 0.25 ? SQUARE_ZOOM : Math.min(map.getMaxZoom(), z + 1);
    const pad = phone.matches ? { bottom: phoneCover() ?? sheet.offsetHeight, top: 0, left: 0, right: 0 }
      : { left: sheet.offsetWidth + 32, top: 0, bottom: 0, right: 0 };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.easeTo({ center: lngLat, zoom: target, padding: pad, duration: still ? 0 : 700 });
  };

  // One tap waits a moment: if a second tap follows, it was a double tap (zoom), not a pick.
  let pending: { t: number; x: number; y: number; lngLat: maplibregl.LngLat; timer: number } | null = null;
  map.on("click", (e) => {
    const now = performance.now();
    if (pending && now - pending.t < DOUBLE_TAP_MS && Math.hypot(e.point.x - pending.x, e.point.y - pending.y) < DOUBLE_TAP_PX) {
      window.clearTimeout(pending.timer);
      const aimed = pending.lngLat;                    // the first tap is the aimed one; the second drifts
      pending = null;
      zoomTo(aimed);
      return;
    }
    if (pending) window.clearTimeout(pending.timer);
    const { point, lngLat } = e;
    pending = { t: now, x: point.x, y: point.y, lngLat, timer: window.setTimeout(() => { pending = null; pick(point, lngLat); }, DOUBLE_TAP_MS) };
  });

  // Mouse only: a small tip with the score while hovering, so you can scan before clicking.
  map.on("mousemove", (e) => {
    if (panel.mode !== "conditions" || !map.getLayer("cells-fill")) return;
    const f = map.queryRenderedFeatures(e.point, { layers: ["cells-fill"] })[0];
    if (!f) { hideTip(); map.getCanvas().style.cursor = ""; return; }
    map.getCanvas().style.cursor = "pointer";
    const s = (f.properties as Record<string, number>)[`s${day}`];
    const r = map.getCanvas().getBoundingClientRect();
    showAt(e.originalEvent.clientX || r.left + e.point.x, (e.originalEvent.clientY || r.top + e.point.y) - 6,
      s === undefined || s === null ? T.main.notScored : T.main.hover(words(Number(s)), s));
  });
  map.on("mouseout", () => hideTip());
  map.on("movestart", () => hideTip());
}

main().catch((e) => {
  console.error(e);
  const t = document.getElementById("loading-text");
  if (t) t.textContent = T.main.failed;
  document.getElementById("loading")?.classList.add("failed");
});
