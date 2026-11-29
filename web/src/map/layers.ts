// Our data layers on top of the basemap: hill shading, today's 250 m forest squares,
// the 50 m shade squares close up, the rain replay and the closed nature reserves. (Shroomy Lite: today only.)
import type { ExpressionSpecification, Map as MlMap } from "maplibre-gl";
import type { Theme } from "./style";
import { T } from "../i18n";

/** The reserve's name in this build's language (the data file has the English spelling). */
const RESERVE_NAME: ExpressionSpecification = Object.keys(T.main.reserveNames).length
  ? ["match", ["get", "name"], ...Object.entries(T.main.reserveNames).flat(), ["get", "name"]] as unknown as ExpressionSpecification
  : ["get", "name"];

export type Mode = "conditions" | "replay" | "trees";

/** What the map shows: today's score (day = index in meta.days), one day of the rain replay, or (STAGING) the tree map. */
export interface View { day: number; mode: Mode; replayIndex: number; layer: ReplayLayer; tree?: TreeView; }

// ------------------------------------------------------------ STAGING: the Tree map (our own tree map, 250 m squares)
export type TreeGroup = "mix" | "p" | "o" | "x";
/** What the tree map shows: all groups blended, or one group alone; squares under minCover % tree cover hidden;
 *  opacity 0.2..1; forestOnly = only the squares the score colours. */
export interface TreeView { group: TreeGroup; minCover: number; opacity: number; forestOnly: boolean; }
/** Clear, distinct colours (also for colour-blind eyes): pine green, oak gold, other trees violet. */
export const TREE_COLOURS: Record<Exclude<TreeGroup, "mix">, [number, number, number]> = {
  p: [31, 122, 77], o: [227, 162, 26], x: [126, 87, 194],
};
export const treeHex = (g: Exclude<TreeGroup, "mix">) => `#${TREE_COLOURS[g].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const num = (k: string) => ["to-number", ["get", k], 0];
function treeColor(t: TreeView): ExpressionSpecification {
  if (t.group === "mix") {
    const ch = (i: number) => ["/", ["+", ["*", num("p"), TREE_COLOURS.p[i]], ["*", num("o"), TREE_COLOURS.o[i]], ["*", num("x"), TREE_COLOURS.x[i]]], 100];
    return ["rgb", ch(0), ch(1), ch(2)] as unknown as ExpressionSpecification;
  }
  return ramp(num(t.group) as unknown as ExpressionSpecification, treeStops(t.group));
}
/** One group alone: pale tint at 0%, the full colour from 30% (small shares still show), darker at 100%. */
export function treeStops(g: Exclude<TreeGroup, "mix">): [number, string][] {
  const c = TREE_COLOURS[g];
  const hex = (k: number, toWhite: boolean) => `#${c.map((v) => Math.round(toWhite ? v + (255 - v) * k : v * k).toString(16).padStart(2, "0")).join("")}`;
  return [[0, hex(0.7, true)], [30, treeHex(g)], [100, hex(0.6, false)]];
}
function treeOpacity(t: TreeView): ExpressionSpecification {
  // all groups: denser forest = more solid; one group: a bigger share of that group = more solid
  const e = t.group === "mix"
    ? ["interpolate", ["linear"], num("c"), 10, 0.35, 60, 0.95]
    : ["interpolate", ["linear"], num(t.group), 5, 0.55, 30, 0.95];
  return ["*", e, t.opacity] as unknown as ExpressionSpecification;
}
function treeFilter(t: TreeView): ExpressionSpecification {
  const f: unknown[] = ["all", [">=", num("c"), t.minCover]];
  if (t.forestOnly) f.push(["==", num("f"), 1]);
  if (t.group !== "mix") f.push([">=", num(t.group), 5]);
  return f as ExpressionSpecification;
}
export function setTreeView(map: MlMap, t: TreeView) {
  if (!map.getLayer("trees-fill")) return;
  map.setPaintProperty("trees-fill", "fill-color", treeColor(t));
  map.setPaintProperty("trees-fill", "fill-opacity", treeOpacity(t));
  map.setFilter("trees-fill", treeFilter(t));
}
/** What the replay shows, day by day, for each ~3 km weather square. */
export type ReplayLayer = "rain" | "temp" | "soil" | "year";   // STAGING: "year" = the score, every 2 weeks, 12 months

// Score colours: calm at the low end, warm glow at the top. Lite: brighter top than V5
// (V5: 70 #d9b44a, 85 #ee8e4a, 100 #ff6a4d), so "Good" and "Very good" stand out.
export const SCORE_STOPS: [number, string][] = [
  [0, "#23413f"], [30, "#3e6b57"], [50, "#7e9f55"], [65, "#e3c24a"], [80, "#ffa040"], [100, "#ff5a36"],
];
/** How solid a square is drawn: low scores let the map show through, the best ones glow. */
const cellOpacity = (v: View) => ["interpolate", ["linear"], ["to-number", ["get", `s${v.day}`], 0],
  0, 0.62, 50, 0.7, 65, 0.85, 80, 0.95] as unknown as ExpressionSpecification;
export const RAIN1_STOPS: [number, string][] = [[0, "rgba(217,232,242,0)"], [0.5, "#cfe3f0"], [3, "#9cc9e8"], [8, "#4f97d1"], [15, "#2a5fae"], [30, "#1b2f7a"]];

// Shade (50 m, close up): sunny = pale sand, deep shade = deep teal (same as V5).
export const SHADE_STOPS: [number, string][] = [[0, "#f1e3b5"], [35, "#b9c98f"], [55, "#5f9e86"], [75, "#2f6f78"], [100, "#183a5a"]];
/** From this zoom the 50 m shade squares cover the forest (they fade in from 11.5). */
export const SHADE_ZOOM = 12;

const WEATHER_CREDIT = "Weather: Open-Meteo.com (CC BY 4.0)";
const TREE_CREDIT = "Tree mix: our own tree map (Copernicus Sentinel-2 2025, CLMS 2024, Meta/WRI CHMv2, GBIF)";
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function ramp(prop: ExpressionSpecification, stops: [number, string][]): ExpressionSpecification {
  return ["interpolate", ["linear"], prop, ...stops.flat()] as unknown as ExpressionSpecification;
}

const cellColor = (v: View) => ramp(["to-number", ["get", `s${v.day}`], 0], SCORE_STOPS);
/** Daily mean air temperature (deg C): cold = blue, mild = pale, warm = orange-red. */
export const TEMP_STOPS: [number, string][] = [[0, "#2b4c9b"], [8, "#6fa8dc"], [13, "#f3ecd2"], [18, "#f6c177"], [23, "#e07b39"], [30, "#a3261a"]];
/** Water in the top 7 cm of soil (% of volume): dry = sand, wet = deep blue-green. */
export const SOIL_STOPS: [number, string][] = [[5, "#ead9b0"], [15, "#b9cf8f"], [25, "#58a593"], [35, "#2a6f97"], [45, "#173a6b"]];
const REPLAY: Record<Exclude<ReplayLayer, "year">, { prop: string; stops: [number, string][] }> = {
  rain: { prop: "d", stops: RAIN1_STOPS }, temp: { prop: "t", stops: TEMP_STOPS }, soil: { prop: "m", stops: SOIL_STOPS },
};
/** STAGING, the Year replay: frame k of history.pmtiles (y0 = 52 weeks ago .. y26 = today), the map's own colours. */
const yearVal = (k: number) => ["to-number", ["get", `y${k}`], 0] as unknown as ExpressionSpecification;
const yearColor = (k: number) => ramp(yearVal(k), SCORE_STOPS);
const yearOpacity = (k: number) => ["case", ["has", `y${k}`], ["interpolate", ["linear"], yearVal(k), 0, 0.62, 50, 0.7, 65, 0.85, 80, 0.95], 0] as unknown as ExpressionSpecification;
const rainColor = (v: View): ExpressionSpecification => {
  if (v.layer === "year") return ramp(0 as unknown as ExpressionSpecification, RAIN1_STOPS);
  const { prop, stops } = REPLAY[v.layer];
  const val = ["at", v.replayIndex, ["get", prop]] as unknown as ExpressionSpecification;
  if (v.layer === "rain") return ramp(["to-number", val, 0], stops);
  // a square with no value that day stays empty (never drawn as 0)
  return ["case", ["==", ["typeof", val], "number"], ramp(["to-number", val, 0], stops), "rgba(0,0,0,0)"] as unknown as ExpressionSpecification;
};

function hatch(theme: Theme): ImageData {
  const s = 16, c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.fillStyle = theme === "dark" ? "rgba(140,146,143,0.30)" : "rgba(120,126,123,0.25)";
  g.fillRect(0, 0, s, s);
  g.strokeStyle = theme === "dark" ? "rgba(214,219,216,0.85)" : "rgba(70,76,73,0.85)";
  g.lineWidth = 2;
  for (const o of [-s, 0, s]) { g.beginPath(); g.moveTo(o, s); g.lineTo(o + s, 0); g.stroke(); }
  return g.getImageData(0, 0, s, s);
}

export interface LayerUrls { terrain: string; reserves: string; cells: string; shade?: string; trees?: string; history?: string;
  heat?: string; }                     // Lab: the 50 m heat map picture (scripts/lab-heat50.py)

export function addOverlays(map: MlMap, theme: Theme, urls: LayerUrls, v: View) {
  const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  if (!map.hasImage("hatch")) map.addImage("hatch", hatch(theme));

  map.addSource("terrain", { type: "raster-dem", url: `pmtiles://${urls.terrain}`, encoding: "terrarium",
    tileSize: 256, attribution: "Copernicus DEM © DLR e.V., © Airbus" });
  map.addLayer({
    id: "hillshade", type: "hillshade", source: "terrain",
    paint: {
      "hillshade-exaggeration": theme === "dark" ? 0.55 : 0.45,
      "hillshade-shadow-color": theme === "dark" ? "#050a08" : "#5b5340",
      "hillshade-highlight-color": theme === "dark" ? "#3a4a41" : "#ffffff",
      "hillshade-accent-color": theme === "dark" ? "#0c1612" : "#8a8270",
    },
  }, firstSymbol);

  // Rain replay: the 30 days of rain load only when the replay is first opened (setRainData).
  map.addSource("rain", { type: "geojson", data: EMPTY, attribution: WEATHER_CREDIT });
  map.addLayer({
    id: "rain-fill", type: "fill", source: "rain",
    layout: { visibility: v.mode === "replay" ? "visible" : "none" },
    paint: { "fill-color": rainColor(v), "fill-opacity": 0.72, "fill-antialias": false },
  }, firstSymbol);

  // Today's 250 m forest squares. Closed reserves and forest with no partner tree are not drawn.
  const SEL_HALO = theme === "dark" ? "#0c1612" : "#ffffff";
  const SEL_CORE = theme === "dark" ? "#ffffff" : "#1b2620";
  const selW = (a: number, b: number) => ["interpolate", ["linear"], ["zoom"], 7, a, 12, b] as unknown as ExpressionSpecification;
  map.addSource("cells", { type: "vector", url: `pmtiles://${urls.cells}`,
    // STAGING: the score reads our own tree map and the weather, so both are credited here (the 2018 forest map
    // still decides which squares are forest). Same wording as the trees / rain sources, so they show once.
    attribution: `Forest squares: Copernicus Land Monitoring Service 2018 · EEA | ${TREE_CREDIT} | ${WEATHER_CREDIT}` });
  map.addLayer({
    id: "cells-fill", type: "fill", source: "cells", "source-layer": "cells",
    filter: ["all", ["==", ["get", "closed"], 0], ["==", ["get", "g"], 1]],
    layout: { visibility: v.mode === "conditions" ? "visible" : "none" },
    // Lab: with the 50 m heat map, the 250 m colour fades out close up (it stays there for taps).
    paint: { "fill-color": cellColor(v), "fill-antialias": false,
      "fill-opacity": urls.heat
        ? ["interpolate", ["linear"], ["zoom"], 11.5, cellOpacity(v), 12.3, 0] as unknown as ExpressionSpecification
        : cellOpacity(v) },
  }, firstSymbol);
  // STAGING: the Year replay (hidden until its button is chosen; its file loads only then)
  if (urls.history) {
    map.addSource("history", { type: "vector", url: `pmtiles://${urls.history}` });
    map.addLayer({
      id: "history-fill", type: "fill", source: "history", "source-layer": "history",
      layout: { visibility: "none" },
      paint: { "fill-color": yearColor(26), "fill-opacity": yearOpacity(26), "fill-antialias": false },
    }, firstSymbol);
  }
  // STAGING: the Tree map (hidden until its button is chosen)
  if (urls.trees) {
    map.addSource("trees", { type: "vector", url: `pmtiles://${urls.trees}`,
      attribution: TREE_CREDIT });
    const t0: TreeView = v.tree ?? { group: "mix", minCover: 10, opacity: 0.85, forestOnly: false };
    map.addLayer({
      id: "trees-fill", type: "fill", source: "trees", "source-layer": "trees",
      filter: treeFilter(t0),
      layout: { visibility: v.mode === "trees" ? "visible" : "none" },
      paint: { "fill-color": treeColor(t0), "fill-opacity": treeOpacity(t0), "fill-antialias": false },
    }, firstSymbol);
  }
  // Close up: the hills and valleys drawn again ON the 250 m colour, so the open spots between
  // the shade squares show the real ground (ridges, gullies) instead of one flat colour.
  map.addLayer({
    id: "terrain-detail", type: "hillshade", source: "terrain", minzoom: 12,
    // Lab: not drawn with the heat map, so a colour is never darkened into another number.
    layout: { visibility: v.mode === "conditions" && !urls.heat ? "visible" : "none" },
    paint: {
      "hillshade-exaggeration": 0.6,
      "hillshade-shadow-color": "rgba(10,14,12,0.55)",
      "hillshade-highlight-color": "rgba(255,250,235,0.35)",
      "hillshade-accent-color": "rgba(0,0,0,0)",
    },
  }, firstSymbol);
  // 50 m shade squares (island-wide, terrain only) when zoomed in: the double tap lands here.
  // Under the selection outline, so the tapped 250 m square still shows.
  const shadeOn = ["interpolate", ["linear"], ["zoom"], 11.5, 0, 12.3, 0.85] as unknown as ExpressionSpecification;
  // Lab: the 50 m heat map. One picture, the same colours as the 250 m squares, sharp patches.
  if (urls.heat) {
    map.addSource("heat50", { type: "raster", url: `pmtiles://${urls.heat}`, tileSize: 256 });
    map.addLayer({
      id: "heat50", type: "raster", source: "heat50", minzoom: 11.5,
      layout: { visibility: v.mode === "conditions" ? "visible" : "none" },
      paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 11.5, 0, 12.3, 1] as unknown as ExpressionSpecification,
        "raster-resampling": "nearest", "raster-fade-duration": 150 },
    }, firstSymbol);
  }
  if (urls.shade) {
    map.addSource("shade", { type: "vector", url: `pmtiles://${urls.shade}` });
    map.addLayer({
      id: "shade-fill", type: "fill", source: "shade", "source-layer": "hotspots", minzoom: 11.5,
      layout: { visibility: v.mode === "conditions" ? "visible" : "none" },
      // With the heat map the shade squares are invisible: they only tell a tap which patch it hit.
      paint: { "fill-color": ramp(["get", "sh"], SHADE_STOPS), "fill-opacity": urls.heat ? 0 : shadeOn, "fill-antialias": false },
    }, firstSymbol);
  }
  map.addLayer({ id: "cells-selected-halo", type: "line", source: "cells", "source-layer": "cells",
    filter: ["==", ["get", "i"], -1], paint: { "line-color": SEL_HALO, "line-width": selW(5, 8) } }, firstSymbol);
  map.addLayer({ id: "cells-selected", type: "line", source: "cells", "source-layer": "cells",
    filter: ["==", ["get", "i"], -1], paint: { "line-color": SEL_CORE, "line-width": selW(2, 3.5) } }, firstSymbol);

  // The tapped 50 m shade square (close up): one solid colour, outlined.
  map.addSource("picked", { type: "geojson", data: EMPTY });
  map.addLayer({ id: "picked-halo", type: "line", source: "picked", paint: { "line-color": SEL_HALO, "line-width": 5 } }, firstSymbol);
  map.addLayer({ id: "picked-core", type: "line", source: "picked", paint: { "line-color": SEL_CORE, "line-width": 2.5 } }, firstSymbol);

  map.addSource("reserves", { type: "geojson", data: urls.reserves,
    attribution: "Nature reserves: EEA NatDA (CC BY 4.0)" });
  map.addLayer({ id: "reserve-fill", type: "fill", source: "reserves", paint: { "fill-pattern": "hatch" } }, firstSymbol);
  map.addLayer({ id: "reserve-line", type: "line", source: "reserves",
    paint: { "line-color": theme === "dark" ? "#d6dbd8" : "#464c49", "line-width": 1.4 } }, firstSymbol);
  map.addLayer({
    id: "reserve-label", type: "symbol", source: "reserves", minzoom: 9.5,
    layout: { "text-field": ["concat", `${T.main.closedLabel}\n`, RESERVE_NAME], "text-font": ["Noto Sans Medium"],
      "text-size": 13, "text-max-width": 9, "symbol-placement": "point" },
    paint: { "text-color": theme === "dark" ? "#f2f4f3" : "#1b2620",
      "text-halo-color": theme === "dark" ? "#3a403d" : "#ffffff", "text-halo-width": 1.6 },
  });
}

/** Switch between today's scores and the rain replay. */
export function applyView(map: MlMap, v: View) {
  const replay = v.mode === "replay";
  const other = v.mode !== "conditions";                              // the replay or (STAGING) the tree map
  const year = replay && v.layer === "year" && !!map.getLayer("history-fill");
  if (map.getLayer("history-fill")) {
    map.setLayoutProperty("history-fill", "visibility", year ? "visible" : "none");
    if (year) { map.setPaintProperty("history-fill", "fill-color", yearColor(v.replayIndex)); map.setPaintProperty("history-fill", "fill-opacity", yearOpacity(v.replayIndex)); }
  }
  map.setLayoutProperty("rain-fill", "visibility", replay && !year ? "visible" : "none");
  map.setLayoutProperty("cells-fill", "visibility", other ? "none" : "visible");
  if (map.getLayer("trees-fill")) {
    map.setLayoutProperty("trees-fill", "visibility", v.mode === "trees" ? "visible" : "none");
    if (v.mode === "trees" && v.tree) setTreeView(map, v.tree);
  }
  const heat = !!map.getLayer("heat50");
  for (const id of ["shade-fill", "terrain-detail", "heat50"]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", other || (heat && id === "terrain-detail") ? "none" : "visible");
  }
  if (replay && !year) map.setPaintProperty("rain-fill", "fill-color", rainColor(v));
}

/** Fast path for the rain replay: only the colour changes. */
export function setReplayFrame(map: MlMap, v: View) {
  const year = v.layer === "year" && !!map.getLayer("history-fill");
  const shown = !!map.getLayer("history-fill") && map.getLayoutProperty("history-fill", "visibility") === "visible";
  if (year !== shown) { applyView(map, v); return; }                  // switched between Year and the weather squares
  if (year) { map.setPaintProperty("history-fill", "fill-color", yearColor(v.replayIndex)); map.setPaintProperty("history-fill", "fill-opacity", yearOpacity(v.replayIndex)); }
  else map.setPaintProperty("rain-fill", "fill-color", rainColor(v));
}

export function setRainData(map: MlMap, rain: GeoJSON.FeatureCollection) {
  (map.getSource("rain") as { setData?: (d: GeoJSON.FeatureCollection) => void } | undefined)?.setData?.(rain);
}

/** Outline what was tapped: the 50 m shade square close up (`small`), else the 250 m square
 *  (by cell index), or nothing. */
export function setSelection(map: MlMap, cellIndex: number | null, small: GeoJSON.Geometry | null = null) {
  for (const id of ["cells-selected", "cells-selected-halo"]) {
    if (map.getLayer(id)) map.setFilter(id, ["==", ["get", "i"], small ? -1 : cellIndex ?? -1]);
  }
  (map.getSource("picked") as { setData?: (d: GeoJSON.FeatureCollection) => void } | undefined)?.setData?.(
    small ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: small }] } : EMPTY);
}
