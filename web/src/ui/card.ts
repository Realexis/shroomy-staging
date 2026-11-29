// The card for one tapped 250 m forest square, in Real's order (LITE-BRIEF.md):
// 1 rating word (tap: the score breakdown), 2 mushrooms in season here, 3 place facts,
// 4 Google Maps link, 5 the mushroom clock. Today only. Growing conditions only.
import { SCORE_STOPS } from "../map/layers";
import { served } from "../map/files";
import { inSeasonHere, nameLines } from "./species";
import type { Heat50 } from "../map/heat50";
import { T } from "../i18n";

export interface DayInfo { offset: number; date: string; confidence: "high" | "medium" | "low"; }
export interface Meta {
  weather_run: string; generated_utc: string; model: string; days: DayInfo[];
  credits: { name: string; credit: string; licence: string; status: string; use: string }[];
  rain_days: string[];
  clock: { opens: number; closes: number; soak_mm: number; later_opens?: number | null;
    /** First day of rain the clock can see, when later than 1 September. */
    counted_from?: string | null };
  weights: Record<string, number>;
  /** Score x (biggest 3-day rain in the last `days` days / full_at_mm, never above 1). */
  water_gate?: { enabled: boolean; full_at_mm: number; days: number };
  /** Lab: the 50 m heat map is on (set by main.ts when data/heat50.json fits this update). */
  heat50?: Heat50;
  /** STAGING: the forest x weather score (pipeline/shroomy/staging/build.py). */
  score?: { name: string; where_parts: string[]; when_parts: string[] };
  /** STAGING: the season's first soaking rain (15 mm+ in 3 days since 1 September). */
  first_rain?: { mm: number; troodos: { date: string | null } };
  /** STAGING: the Year replay (history.py): 27 dates 2 weeks apart (last = today), island average score per date. */
  history?: { dates: string[]; island: (number | null)[]; step_days: number };
  /** STAGING: the Tree map (build.py / trees.py); absent = no Tree map button. */
  tree_map?: { squares: number; min_cover_pct: number; name: string };
  /** STAGING: the details file's index (set by main.ts), so the card can read inputs by name. */
  cells?: CellsIndex | null;
}

const C = T.card;
const TREES = C.trees, BANDS = C.bands;
export const RAKES_TIP = C.rakesTip;

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(T.locale, { ...opts, timeZone: "Asia/Nicosia" });

/** The map's colour for a score: the same smooth scale the map draws (Lab: was the nearest step
 *  below, so the card's colour chip did not match the patch that was tapped). */
export function scoreColour(v: number) {
  const x = Math.max(SCORE_STOPS[0][0], Math.min(SCORE_STOPS[SCORE_STOPS.length - 1][0], v));
  let k = 0;
  while (k < SCORE_STOPS.length - 2 && x > SCORE_STOPS[k + 1][0]) k++;
  const [a, ca] = SCORE_STOPS[k], [b, cb] = SCORE_STOPS[k + 1];
  const t = (x - a) / (b - a);
  const ch = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(ch(ca, i) + (ch(cb, i) - ch(ca, i)) * t)).join(", ")})`;
}

/** The four rating words (Real's choice for Lite, 13 Nov 2026: four words, same cut-offs as V5). */
export function words(v: number) {
  if (v >= 80) return C.words.veryGood;
  if (v >= 65) return C.words.good;
  if (v >= 45) return C.words.fair;
  return C.words.poor;
}

// ---------------------------------------------------------------- square details (read on tap)
// cells_info.bin holds every square's score parts for every day (~10 MB). Lite reads only the
// tapped square's bytes (a "range request", about 0.2 kB) instead of the whole file.
export interface CellsIndex { factors: string[]; inputs: string[]; days: number; }
export interface CellDetail {
  factors: number[] | null;            // 0..1, in meta weight order; null = no parts stored
  inputs: number[];                    // rain_30d_mm, pulse_mm, t7_mean_c, soil_percentile, frost_days, rain3_max_mm, gate_pct, rain3_age_d
  road: [number, number];              // metres to the nearest forest track, road (-1 = none)
  access: { lat: number; lon: number } | null;   // the square's middle; null = in or by a reserve
}

async function readBytes(url: string, start: number, length: number): Promise<ArrayBuffer> {
  const r = await fetch(url, { headers: { Range: `bytes=${start}-${start + length - 1}` } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const buf = await r.arrayBuffer();
  // 206 = just our bytes. 200 = the server sent the whole file: cut our part out.
  return r.status === 206 ? buf : buf.slice(start, start + length);
}

export async function loadCellDetail(base: string, ix: CellsIndex, i: number, day: number): Promise<CellDetail> {
  const nf = ix.factors.length, ni = ix.inputs.length;
  const stride = ix.days * (nf + ni) + 2;               // int16 values per square
  const [a, ra] = await Promise.all([
    readBytes(served(`${base}cells_info.bin`), i * stride * 2, stride * 2).then((b) => new Int16Array(b)),
    readBytes(served(`${base}cells_road.bin`), i * 8, 8).then((b) => new Float32Array(b)).catch(() => null),
  ]);
  const o = day * (nf + ni);
  const f = [...a.subarray(o, o + nf)];
  const lat = ra?.[0], lon = ra?.[1];
  return {
    factors: f.some((x) => x < 0) ? null : f.map((x) => x / 100),
    inputs: [...a.subarray(o + nf, o + nf + ni)].map((x) => x / 10),
    road: [a[stride - 2], a[stride - 1]],
    access: lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null,
  };
}

// ---------------------------------------------------------------- the score breakdown (forest x weather)
/** STAGING: the forest x weather breakdown. Two groups (where, when), one bar per part, then the rain and
 *  soil that are no longer in the score, as information. Inputs are read by name (cells_info.json). */
function breakdownFxW(d: CellDetail, meta: Meta, day: number, ix: CellsIndex): string {
  const date = meta.days[day].date;
  const parts = Object.keys(meta.weights);
  const val = (name: string) => d.inputs[ix.inputs.indexOf(name)];
  const row = (n: string) => {
    const f = d.factors![parts.indexOf(n)];
    const pct = Math.round(Math.max(0, Math.min(1, f)) * 100);
    let text = "";
    if (n === "forest") text = C.forestVal(Math.round(val("tree_cover_pct")), Math.round(val("not_pine_pct")));
    else if (n === "temperature") {
      const t7 = val("t7_mean_c"), frost = val("frost_days");
      text = `${C.tempAvg(T.num(t7))}${frost >= 1 ? C.frost(Math.round(frost)) : ""}`;
    }
    else if (n === "season_altitude") text = T.monthLong[Number(date.slice(5, 7)) - 1];
    else if (n === "first_rain") {
      const age = Math.round(val("first_rain_age_d"));
      text = age < 0 ? C.firstNone : C.firstVal(fmtDay(addDays(date, -age), { day: "numeric", month: "short" }), age);
    }
    return `<li class="why-row" data-tip="${esc(C.partTip[n])}">
      <div class="why-top"><span>${C.partLabel[n]}</span></div>
      <div class="why-bar" role="img" aria-label="${C.barLabel(C.partLabel[n], pct)}"><i style="width:${pct}%;background:${scoreColour(pct)}"></i></div>
      <div class="why-val">${esc(text)}</div></li>`;
  };
  const group = (head: string, names: string[]) => `<li class="why-head"><b>${head}</b></li>${names.map(row).join("")}`;
  const r30 = val("rain_30d_mm"), soil = val("soil_percentile");
  const info = r30 >= 0 && soil >= 0 ? `<p class="muted small">${esc(C.alsoInfo(Math.round(r30), Math.round(soil)))}</p>` : "";
  return `<ul class="why-list">${group(C.whereHead, meta.score!.where_parts)}${group(C.whenHead, meta.score!.when_parts)}</ul>${info}`;
}

const addDays = (iso: string, n: number) => {
  const t = new Date(`${iso}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

function breakdown(d: CellDetail | null, meta: Meta, day: number, ix?: CellsIndex | null): string {
  if (!d) return `<p class="muted small">${C.loadingParts}</p>`;
  if (!d.factors || !meta.score || !ix) return `<p class="muted small">${C.noParts}</p>`;
  return breakdownFxW(d, meta, day, ix);
}

// ---------------------------------------------------------------- the card
const ll = (lat: number, lon: number) => `${lat.toFixed(5)},${lon.toFixed(5)}`;
const mapsDirectionsUrl = (lat: number, lon: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${ll(lat, lon)}&travelmode=driving`;
const mapsPinUrl = (lat: number, lon: number) =>
  `https://www.google.com/maps/search/?api=1&query=${ll(lat, lon)}`;
const dist = (x: number) => (x < 0 ? "–" : x < 1000 ? `${Math.round(x / 10) * 10} m` : `${(x / 1000).toFixed(1)} km`);

export interface CardInput {
  props: Record<string, number>;       // the square's map properties (tree, band, elev, s<day>, p<day>, o<day>)
  closeUp?: boolean;                   // STAGING: tapped close up, on the 50 m map
  patch?: number | null;               // STAGING: the 50 m patch's number read from the map (undefined = still reading)
  detail: CellDetail | null;           // null while loading
  failed?: boolean;                    // the details could not load
  open: boolean;                       // score breakdown shown?
}

export function cardHTML(c: CardInput, meta: Meta, day: number): string {
  const p = c.props;
  const raw = p[`s${day}`];
  const square = raw === undefined || raw === null ? null : Number(raw);     // the 250 m square's score
  const d = c.detail;
  // Lab, the 50 m heat map: a tapped 50 m patch has its own number (the square's score, moved by how much shadier
  // the patch is than its square). STAGING: read straight from the 50 m map under the finger (heat50.ts readPatch).
  const fine = !!meta.heat50 && !!c.closeUp && square !== null;
  const patch = fine && typeof c.patch === "number" ? c.patch : null;
  const waiting = fine && c.patch === undefined && !c.failed;
  const v = patch ?? square;
  const month = Number(meta.days[day].date.slice(5, 7));
  
  // 1. Rating word. Tap it for the score breakdown.
  const fineNote = patch !== null
    ? `<p class="muted small fine-note" data-tip="${C.fineTip}">${C.fineNote(patch, square!)}</p>`
    : fine && !waiting ? `<p class="muted small fine-note">${C.fineFail}</p>` : "";
  const rating = v === null
    ? `<p class="rating-none"><b>${C.notScored}</b></p>`
    : waiting ? `<p class="rating-none"><b>${C.working}</b></p>`
    : `<button type="button" class="rating" id="rating" aria-expanded="${c.open}" aria-controls="why"
        data-tip="${C.ratingTip}">
        <i class="rating-swatch" style="background:${scoreColour(v)}" aria-hidden="true"></i>
        <span class="rating-text"><span class="rating-word">${words(v)}</span>
          <span class="rating-sub">${C.ratingSub(v)}</span></span>
        <span class="rating-more" aria-hidden="true">${c.open ? "▴" : "▾"}</span></button>
      <div class="why" id="why" ${c.open ? "" : "hidden"}>
        <p class="muted small">${C.whyFxW}${patch !== null ? C.whyWhole : ""}</p>
        ${breakdown(d, meta, day, meta.cells)}</div>${fineNote}`;

  // 2. Mushrooms in season here (this square's trees and altitude, this month): photo and name.
  const sp = inSeasonHere(Number(p.tree), Number(p.band), month);
  const season = `<h3 class="card-h">${C.inSeasonHere(month)}</h3>
    ${sp.length ? `<ul class="sp-list">${sp.map((s) => `<li><button type="button" class="sp-open" data-open-card="${s.code}"
        data-tip="${C.openCardTip}">
        ${s.photos[0] ? `<img class="sp-thumb" src="${esc(s.photos[0].url)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : `<span class="sp-thumb"></span>`}
        <span class="sp-name">${nameLines(s)[0]}<span class="sp-common">${nameLines(s)[1]}</span></span>
        <span class="sp-open-go" aria-hidden="true">›</span></button></li>`).join("")}</ul>
      <p class="muted small">${C.fitNote}</p>`
      : `<p class="muted small">${C.noneInSeason(month)}</p>`}`;

  // 3. Place facts.
  const road = d ? C.road(dist(d.road[0]), dist(d.road[1])) : c.failed ? "–" : C.loading;
  const facts = `<ul class="facts">
    <li data-tip="${C.treesTip}"><span aria-hidden="true">🌲</span> <b>${C.treesLabel}</b> ${TREES[Number(p.tree)] ?? C.forest}</li>
    <li data-tip="${C.altTip}"><span aria-hidden="true">⛰</span> <b>${C.altLabel}</b> ${Number(p.elev).toLocaleString(T.locale)} m · ${C.band(BANDS[Number(p.band)] ?? "")}</li>
    <li data-tip="${C.nearTip}"><span aria-hidden="true">🚙</span> <b>${C.nearLabel}</b> ${road}</li>
    </ul>`;

  // 4. Google Maps link (free, no key). None for squares in or by a nature reserve.
  // Lab (Real, 14 Nov 2026): the two buttons V5 had, side by side: drive there + share the location.
  const maps = d?.access ? `<div class="maps-link">
      <div class="maps-btns">
        <a class="maps-btn primary" href="${mapsDirectionsUrl(d.access.lat, d.access.lon)}" target="_blank" rel="noopener"
          data-tip="${C.driveTip}">
          <span class="maps-main"><span aria-hidden="true">🚗</span> ${C.drive}</span>
          <span class="maps-warn"><span aria-hidden="true">⚠</span> ${C.rough}</span></a>
        <button type="button" class="maps-btn" data-share-url="${mapsPinUrl(d.access.lat, d.access.lon)}"
          data-share-text="${C.shareText}"
          data-tip="${C.shareTip}"><span aria-hidden="true">📍</span> <span class="maps-btn-label">${C.share}</span></button>
      </div>
      <p class="muted small maps-note">${C.mapsNote}</p>
    </div>`
    : d ? `<p class="muted small">${C.noDirections}</p>` : "";

  // 5. Mushroom clock, last: the date of the season's first good rain here (a<day> = days since it, -1 = none yet).
  const fr = meta.first_rain;
  const age = Number(p[`a${day}`] ?? -1);
  const clockText = !fr ? "" : age < 0 ? C.firstRainNone(fr.mm)
    : C.firstRainHere(fmtDay(addDays(meta.days[day].date, -age), { day: "numeric", month: "long" }));
  const clock = fr ? `<p class="clock ${age >= 7 ? "open" : ""}" data-tip="${esc(C.firstRainTip(fr.mm))}"><span aria-hidden="true">⏱</span>
    <b>${C.clockLabel}</b> ${esc(clockText)}</p>` : "";
  const what = c.closeUp && meta.heat50 ? C.whatPatch : C.whatSquare;
  return `<div class="card-bar"><span class="muted small">${what}</span>
      <button type="button" class="card-x" data-card-close aria-label="${C.closeCard}" data-tip="${C.closeCardTip}">✕</button></div>
    ${rating}${season}${facts}${maps}${clock}
    ${c.failed ? `<p class="muted small">${C.failed}</p>` : ""}
    <p class="no-rakes" data-tip="${RAKES_TIP}">${C.noRakes}</p>`;
}

// ---------------------------------------------------------------- "Share location" (as in V5)
// Phones: the system share sheet (WhatsApp, Messages…). Computers: copy the link.
async function shareLink(btn: HTMLElement) {
  const url = btn.dataset.shareUrl!;
  const label = btn.querySelector<HTMLElement>(".maps-btn-label");
  const say = (t: string) => {
    if (!label) return;
    label.textContent = t;
    window.setTimeout(() => (label.textContent = C.share), 2500);
  };
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: C.shareTitle, text: btn.dataset.shareText ?? "", url }); return; }
    catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url); say(C.copied); return; }
  catch { /* clipboard blocked: show the link so it can be copied by hand */ }
  const box = btn.closest(".maps-link");
  let input = box?.querySelector<HTMLInputElement>(".maps-copy");
  if (box && !input) {
    input = document.createElement("input");
    input.className = "maps-copy";
    input.readOnly = true;
    input.setAttribute("aria-label", C.mapsLink);
    box.querySelector(".maps-btns")?.after(input);
  }
  if (!input) return;
  input.value = url;
  input.focus();
  input.select();
  say(document.execCommand?.("copy") ? C.copied : C.copyBelow);
}

document.addEventListener("click", (e) => {
  const b = (e.target as Element | null)?.closest?.<HTMLElement>("[data-share-url]");
  if (!b) return;
  e.preventDefault();
  void shareLink(b);
});
