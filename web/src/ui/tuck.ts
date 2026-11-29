// UX (Real, 29 Nov 2026): the panel tucks away while you zoom in.
//
// - First view (the whole island): the panel is exactly as before.
// - Zooming in pushes it down WITH the zoom, step by step, until only its top row shows (the date and the
//   "Weather replay" / "Mushroom cards" buttons). The map buttons go down with it.
// - When the gesture ends it settles with a soft spring: tucked, or back up when you are (nearly) back at the
//   first view. It can be interrupted at any moment: everything runs through one spring that always heads
//   for the latest target.
// - A handle (and a drag or flick on the tucked panel) brings it back up. Opened on purpose, it stays up while
//   you keep zooming, until you close it or go back to the first view.
// - Only transforms move (60 fps, no layout). "Reduce motion": a short fade instead of the slide.
// - A square's card (250 m or 50 m) follows the same rule (Real, 29 Nov 2026): zoomed in, it stays down with only its
//   top two boxes in view (the "250 m forest square" bar and the rating); tapped while the panel is down, it slides in
//   from below into that place and does not pop up. At the whole island it opens in full. The replay never tucks.
import type { Map as MapLibreMap } from "maplibre-gl";
import { T } from "../i18n";

/** Zoom levels above the first view where the panel starts to move / is fully tucked. */
const FOLLOW_FROM = 0.15, FOLLOW_TO = 1.4;
/** A gesture that ends within this many zoom levels of the first view (or of the zoom a card opened at) counts as
 *  "back home": the panel comes up. */
const HOME_ZONE = 0.5;
const FLICK = 0.35;                                  // px per ms: a flick finishes the move
const DRAG_START = 7;                                // px of movement before a press becomes a drag

interface Spring { response: number; damping: number }
const FOLLOW: Spring = { response: 0.13, damping: 1 };     // during a zoom: tight, close to the hand
const SETTLE: Spring = { response: 0.42, damping: 0.86 };  // after it: soft, no cheap bounce

const CHEVRON = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor"
  stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M6 14.5 12 8.5l6 6"/></svg>`;

export interface TuckOptions {
  /** The zoom of the first view (null until the map has set it). */
  firstZoom: () => number | null;
  /** False switches tucking off (e.g. the screenshot "full map" mode). */
  enabled: () => boolean;
}

export function mountTuck(map: MapLibreMap, sheet: HTMLElement, stage: HTMLElement, opt: TuckOptions) {
  const phone = matchMedia("(max-width: 899px)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = "sheet-handle";
  handle.innerHTML = CHEVRON;
  stage.append(handle);

  /** Things that ride along with the panel on phones: the map buttons and the "data delayed" note. */
  let riderList: HTMLElement[] = [];
  const findRiders = () => {
    for (const r of riderList) r.style.transform = "";
    riderList = phone.matches
      ? [...stage.querySelectorAll<HTMLElement>(".maplibregl-ctrl-bottom-left, .maplibregl-ctrl-bottom-right, .delayed")]
      : [];
  };
  const riders = () => riderList;

  // ------------------------------------------------------------ state
  let x = 0, v = 0;                  // where the panel is (px moved down) and how fast it moves (px/s)
  let goal = 0;                      // where it is heading (0 = open .. 1 = tucked)
  let spring = SETTLE;
  let pinned: "open" | "closed" | null = null;      // the person opened / closed it on purpose
  let zooming = false;
  let away = false;                  // zoomed away from the first view since the panel last came back up
  let overflows = false;             // the content is taller than the panel (then it scrolls when open)
  let view = "";                     // "start" | "card" | "replay"
  let shown = 0;                     // how much of the panel stays in view when tucked (px), for the slide-in
  let dragging = false;
  let raf = 0, last = 0;
  let dist = 0, distDirty = true;   // how far the panel moves when fully tucked (px)

  const startView = () => sheet.dataset.view === "start";
  const cardView = () => sheet.dataset.view === "card";
  const active = () => opt.enabled() && (startView() || cardView());

  /** How far to move so only the top row stays in view. Read only when something changed (no layout per frame). */
  const distance = () => {
    if (!distDirty) return dist;
    distDirty = false;
    // What stays in view: the start view's buttons, or a card's top bar and rating.
    const btns = sheet.querySelector<HTMLElement>(cardView() ? "#rating, .rating-none" : ".start-btns");
    if (!btns) return (dist = 0);
    const btnsBottom = btns.offsetTop + btns.offsetHeight;
    // Phones: the panel sits at the bottom, so it moves down by everything under the top row (the bottom padding,
    // which holds the phone's home-bar space, stays in view).
    // Computers: the side panel hangs 16 px from the top; it slides down until its buttons sit 8 px above the bottom.
    const pad = phone.matches ? parseFloat(getComputedStyle(sheet).paddingBottom) || 12 : 8;
    shown = btnsBottom + pad;
    dist = phone.matches ? sheet.offsetHeight - shown : stage.clientHeight - 16 - shown;
    return (dist = Math.max(0, Math.round(dist)));
  };

  /** Zoom levels in from the first view (the whole island). */
  const off = () => {
    const h = opt.firstZoom();
    return h === null ? 0 : map.getZoom() - h;
  };
  /** 0..1: how far the zoom alone pushes the panel down. */
  const zoomShare = () => Math.max(0, Math.min(1, (off() - FOLLOW_FROM) / (FOLLOW_TO - FOLLOW_FROM)));
  const nearHome = () => off() <= HOME_ZONE;

  /** Where the panel should be right now (0..1). */
  const target = () => {
    if (!active()) return 0;
    if (pinned === "open") return 0;
    if (pinned === "closed") return 1;
    if (zooming) return zoomShare();
    return nearHome() ? 0 : 1;
  };

  // ------------------------------------------------------------ drawing (transform only)
  const paint = () => {
    const y = Math.round(x * 10) / 10;
    sheet.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
    for (const r of riders()) r.style.transform = r.classList.contains("delayed")
      ? `translate(-50%, ${y}px)` : y ? `translate3d(0, ${y}px, 0)` : "";
    handle.style.transform = `translate3d(-50%, ${y}px, 0)`;
    const d = distance();
    const tucked = d > 0 && x > d * 0.5;
    const show = active() && d > 0 && (x > 1 || !nearHome() || pinned !== null || dragging);
    handle.classList.toggle("on", show);
    handle.classList.toggle("up", !tucked);           // chevron points down when the panel is up
    handle.setAttribute("aria-expanded", String(!tucked));
    handle.setAttribute("aria-label", tucked ? T.main.panelOpen : T.main.panelSmaller);
    handle.tabIndex = show ? 0 : -1;
    sheet.classList.toggle("tucked", tucked);
    // A tucked panel is moved by the finger, not scrolled. Open, it scrolls as before.
    sheet.classList.toggle("drag-only", active() && d > 0 && (x > 1 || (!overflows && !nearHome())));
  };

  // ------------------------------------------------------------ the spring
  const step = (now: number) => {
    raf = 0;
    const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000 || 1 / 60));
    last = now;
    if (dragging) return;
    const to = goal * distance();
    const w = (2 * Math.PI) / spring.response;
    // semi-implicit Euler, in small slices so a stiff spring stays stable
    const n = Math.ceil(dt / (1 / 240));
    for (let k = 0; k < n; k++) {
      const h = dt / n;
      v += (-w * w * (x - to) - 2 * spring.damping * w * v) * h;
      x += v * h;
    }
    if (Math.abs(x - to) < 0.3 && Math.abs(v) < 8) { x = to; v = 0; paint(); return; }
    paint();
    raf = requestAnimationFrame(step);
  };
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };

  /** Head for the current target. Reduce motion: no slide, a short fade to the new place instead. */
  const fade = { on: false, timer: 0 };
  const update = (s: Spring) => {
    goal = target();
    spring = s;
    if (goal > 0 && sheet.scrollTop > 0) sheet.scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" });
    if (!still.matches) { run(); return; }
    if (zooming) return;                                   // reduce motion: no following the hand
    const to = goal * distance();
    if (Math.abs(x - to) < 1 || fade.on) return;
    fade.on = true;
    const els = [sheet, handle, ...riders()];
    els.forEach((e) => (e.style.opacity = "0"));
    fade.timer = window.setTimeout(() => {
      x = goal * distance(); v = 0; paint();
      els.forEach((e) => (e.style.opacity = ""));
      fade.on = false;
    }, 160);
  };

  // ------------------------------------------------------------ the map
  map.on("zoom", () => {
    if (!nearHome()) away = true;
    if (!active() || dragging) return;
    zooming = true;
    update(FOLLOW);
  });
  map.on("moveend", () => {
    if (dragging) return;
    zooming = false;
    if (away && nearHome()) { pinned = null; away = false; }   // back at the first view: start afresh
    update(SETTLE);
  });

  // ------------------------------------------------------------ the panel's own changes
  const changed = () => {
    distDirty = true;
    overflows = sheet.scrollHeight > sheet.clientHeight + 1;
    const was = view, now = sheet.dataset.view ?? "";
    view = now;
    if (now === "replay") pinned = null;                  // the replay is always in full; afterwards, by the zoom
    if (dragging) return;
    const g = target();
    // Down, and the panel switches between the start view and a card: the new one slides in from below into the
    // tucked place (it never pops up first).
    if (was !== now && was !== "replay" && now !== "replay" && g === 1 && x > 1 && !still.matches) {
      x = distance() + shown; v = 0; paint();
      update(SETTLE);
      return;
    }
    // At rest and the same target (new text, a font that arrived): stay exactly there, no glide.
    if (!raf && !fade.on && g === goal) { x = g * distance(); v = 0; paint(); return; }
    update(SETTLE);
  };
  new MutationObserver(changed).observe(sheet, { attributes: true, attributeFilter: ["data-view"], childList: true });
  new ResizeObserver(changed).observe(sheet);
  new ResizeObserver(() => { distDirty = true; if (!dragging) changed(); }).observe(stage);
  phone.addEventListener("change", () => { findRiders(); changed(); });

  // ------------------------------------------------------------ drag and flick (finger or mouse)
  let press: { id: number; y0: number; x0: number; at: number; samples: [number, number][]; moved: boolean } | null = null;
  let swallowClick = false;
  const canDrag = () => active() && distance() > 0 && (x > 1 || !nearHome());

  const down = (e: PointerEvent, fromHandle: boolean) => {
    if (press || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (!fromHandle && (!canDrag() || !sheet.classList.contains("drag-only"))) return;
    press = { id: e.pointerId, y0: e.clientY, x0: x, at: performance.now(), samples: [[performance.now(), e.clientY]], moved: false };
  };
  const move = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const dy = e.clientY - press.y0;
    if (!press.moved) {
      if (Math.abs(dy) < DRAG_START) return;
      press.moved = true;
      dragging = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (fade.on) { window.clearTimeout(fade.timer); fade.on = false; [sheet, handle, ...riders()].forEach((el) => (el.style.opacity = "")); }
      press.x0 = x;                                      // from where it is now (it may have been gliding)
      try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* old browser: still follows */ }
    }
    const d = distance();
    let nx = press.x0 + (e.clientY - press.y0);
    // past either end it gives a little, like a rubber band
    if (nx < 0) nx = -Math.min(40, (-nx) * 0.3);
    else if (nx > d) nx = d + Math.min(40, (nx - d) * 0.3);
    x = nx;
    const now = performance.now();
    press.samples.push([now, e.clientY]);
    while (press.samples.length > 2 && now - press.samples[0][0] > 90) press.samples.shift();
    paint();
  };
  const up = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    if (!p.moved) return;                                  // a tap: the click does the rest
    swallowClick = true;
    window.setTimeout(() => (swallowClick = false), 0);
    dragging = false;
    const [t0, y0] = p.samples[0], [t1, y1] = p.samples[p.samples.length - 1];
    const vel = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;      // px per ms, + = down
    const d = distance();
    const down = Math.abs(vel) > FLICK ? vel > 0 : x > d / 2;
    pinned = down ? "closed" : "open";
    v = vel * 1000;
    if (down) sheet.scrollTo({ top: 0 });
    update(SETTLE);
  };
  const cancel = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const was = press.moved;
    press = null;
    if (!was) return;
    dragging = false;
    update(SETTLE);
  };
  sheet.addEventListener("pointerdown", (e) => down(e, false));
  handle.addEventListener("pointerdown", (e) => { e.preventDefault(); down(e, true); });
  // On the window: a mouse that leaves the panel mid-drag still moves it (fingers stay with their element anyway).
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  // A drag that started on a button must not also press it.
  sheet.addEventListener("click", (e) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); swallowClick = false; } }, true);
  // Tapping a tucked panel's empty space (the date row, the card's top bar) or a tucked card's rating brings it up.
  sheet.addEventListener("click", (e) => {
    if (!sheet.classList.contains("tucked")) return;
    const t = e.target as Element;
    const rating = !!t.closest("#rating");
    if (!rating && t.closest("button, a, [role=slider]")) return;
    if (rating) { e.stopPropagation(); e.preventDefault(); }       // not the score details: just bring the card up
    pinned = "open";
    update(SETTLE);
  }, true);
  handle.addEventListener("click", (e) => {
    if (swallowClick) { swallowClick = false; return; }
    e.stopPropagation();
    const tucked = x > distance() / 2;
    pinned = tucked ? "open" : "closed";
    if (!tucked) sheet.scrollTo({ top: 0 });
    update(SETTLE);
  });

  findRiders();
  changed();
}
