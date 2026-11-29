// The bottom panel (phones) / side panel (computers). It shows one of three things:
// the start bar (today's date, how to use, rain replay), the card of a tapped square,
// or the rain replay.
import { treeHex, type Mode, type ReplayLayer, type TreeGroup, type TreeView, type View } from "../map/layers";
import { cardHTML, fmtDay, RAKES_TIP, type CardInput, type Meta } from "./card";
import { T } from "../i18n";

const P = T.panel;

const REPLAY_DAYS = 30;
/** Island average per day for each thing the replay can show (null = not in the data). */
export type ReplayData = Record<ReplayLayer, number[] | null>;
const LAYERS: { id: ReplayLayer; label: string; icon: string; color: string; fromZero: boolean; avg: (v: number) => string; tip: string; iconOnly?: boolean }[] = [
  // STAGING: the growing-conditions score every 2 weeks over the last 12 months (meta.history). First, icon only (Real).
  { id: "year", icon: "🍄", color: "#e3a24a", fromZero: true, iconOnly: true, ...P.layers.year },
  { id: "rain", icon: "🌧", color: "#4f97d1", fromZero: true, ...P.layers.rain },
  { id: "temp", icon: "🌡", color: "#e08a3c", fromZero: false, ...P.layers.temp },
  { id: "soil", icon: "💧", color: "#58a593", fromZero: false, ...P.layers.soil },
];

export interface PanelHooks {
  onMode: (p: Panel) => void;              // conditions <-> replay
  onFrame: (p: Panel) => void;             // a new replay day, or another replay layer
  loadRain: () => Promise<ReplayData>;     // island averages per day (loads the replay file once)
  onCardClosed: () => void;
  onTrees: (p: Panel) => void;             // STAGING: the tree map's settings changed
  openSpecies: (code?: string) => void;    // the mushroom cards (lookalikes first)
}

export class Panel {
  mode: Mode = "conditions";
  replayIndex = REPLAY_DAYS - 1;
  layer: ReplayLayer = "rain";
  private playing = false;
  private scrubbing = false;               // a finger or the mouse is dragging the rain timeline
  private resume = false;                  // it was playing when the drag began
  private timer = 0;
  private card: CardInput | null = null;
  private data: ReplayData | null = null;
  private get rain(): number[] | null { return this.data?.[this.layer] ?? null; }
  /** Bars on the timeline: 30 days for the weather, 27 two-week steps for Year. */
  private get n(): number { return this.layer === "year" && this.meta.history ? this.meta.history.dates.length : REPLAY_DAYS; }
  private dateAt(i: number): string { return this.layer === "year" && this.meta.history ? this.meta.history.dates[i] : this.meta.rain_days[i]; }
  private rainFailed = false;
  /** STAGING: the Tree map's settings, and the square tapped in it (null = none yet). */
  tree: TreeView = { group: "mix", minCover: 10, opacity: 0.85, forestOnly: false };
  private treeInfo: Record<string, number> | null = null;

  constructor(private el: HTMLElement, private meta: Meta, readonly day: number, private hooks: PanelHooks) {
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (this.card) this.closeCard();
      else if (this.mode !== "conditions") this.setMode("conditions");
    });
    this.el.addEventListener("click", (e) => {
      const t = e.target as Element;
      const sp = t.closest<HTMLElement>("[data-open-card]");
      if (sp) this.hooks.openSpecies(sp.dataset.openCard || undefined);
      else if (t.closest("[data-card-close]")) this.closeCard();
      else if (t.closest("#rating") && this.card) { this.card.open = !this.card.open; this.render(); }
      else if (t.closest("#replay-btn")) this.setMode("replay");
      else if (t.closest("#trees-btn")) this.setMode("trees");
      else if (t.closest("[data-tgroup]")) {                          // Tree map: all groups / one group alone
        this.tree = { ...this.tree, group: t.closest<HTMLElement>("[data-tgroup]")!.dataset.tgroup as TreeGroup };
        this.render();
        this.hooks.onTrees(this);
      }
      else if (t.closest("#replay-back")) this.setMode("conditions");
      else if (t.closest("#play")) { if (this.playing) this.stop(); else this.play(); }
      else if (t.closest("[data-layer]")) {                          // rain / temperature / soil: same day, keeps playing
        const id = t.closest<HTMLElement>("[data-layer]")!.dataset.layer as ReplayLayer;
        if (id === this.layer || !this.data?.[id]) return;
        // the timelines differ (30 days / 12 months): keep the date if it is on both, else go to today
        const date = this.dateAt(this.replayIndex);
        this.layer = id;
        let k = this.n - 1;
        for (let j = 0; j < this.n; j++) if (this.dateAt(j) === date) k = j;
        this.replayIndex = k;
        const wasPlaying = this.playing;
        this.stop();
        this.render();
        if (wasPlaying) this.play();
        this.hooks.onFrame(this);
      }
    });
    // The rain timeline is one big slider: press anywhere on it and drag (mouse or finger).
    // Dragging holds the replay; letting go carries on playing from that day if it was playing.
    this.el.addEventListener("pointerdown", (e) => {
      const s = (e.target as Element).closest<HTMLElement>("#scrub");
      if (!s || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();                                             // no text selection, no page drag
      s.focus({ preventScroll: true });
      try { s.setPointerCapture(e.pointerId); } catch { /* an old browser: taps still work */ }
      this.resume = this.playing;
      this.stop();
      this.scrubbing = true;
      s.classList.add("drag");
      this.seek(e.clientX, s);
    });
    this.el.addEventListener("pointermove", (e) => {
      if (!this.scrubbing) return;
      const s = this.el.querySelector<HTMLElement>("#scrub");
      if (s) this.seek(e.clientX, s);
    });
    const release = () => {
      if (!this.scrubbing) return;
      this.scrubbing = false;
      this.el.querySelector("#scrub")?.classList.remove("drag");
      if (this.resume && this.mode === "replay" && this.replayIndex < this.n - 1) this.play();
      this.resume = false;
    };
    // Tree map sliders and switch: update the map at once, keep the panel as it is (the slider keeps its focus)
    this.el.addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === "t-cover") this.tree = { ...this.tree, minCover: Number(t.value) };
      else if (t.id === "t-op") this.tree = { ...this.tree, opacity: Number(t.value) / 100 };
      else if (t.id === "t-forest") this.tree = { ...this.tree, forestOnly: t.checked };
      else return;
      const out = this.el.querySelector(`output[for="${t.id}"]`);
      if (out) out.textContent = t.id === "t-cover" ? P.trees.coverVal(Number(t.value)) : t.id === "t-op" ? `${t.value}%` : "";
      this.hooks.onTrees(this);
    });
    this.el.addEventListener("pointerup", release);
    this.el.addEventListener("pointercancel", release);
    this.el.addEventListener("keydown", (e) => {
      if (!(e.target as Element).closest("#scrub")) return;
      const step: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7,
        Home: -this.n, End: this.n };
      if (!(e.key in step)) return;
      e.preventDefault();
      this.stop();
      this.setIndex(this.replayIndex + step[e.key]);
    });
    this.render();
  }

  get view(): View { return { day: this.day, mode: this.mode, replayIndex: this.replayIndex, layer: this.layer, tree: this.tree }; }

  /** STAGING: a square tapped on the tree map (its tree cover and shares), or null. */
  showTrees(props: Record<string, number> | null) {
    this.treeInfo = props;
    const box = this.el.querySelector("#tree-info");
    if (box) box.innerHTML = this.treeInfoHTML(); else this.render();
  }
  get cardOpen() { return !!this.card; }

  /** Show (or update) the card of a tapped square. Keeps the breakdown open/closed as it was. */
  showCard(c: Omit<CardInput, "open"> | null, sameSquare = false) {
    this.card = c ? { ...c, open: sameSquare ? !!this.card?.open : false } : null;
    this.render();
    if (c && !sameSquare) this.el.scrollTo({ top: 0 });
  }

  closeCard() {
    if (!this.card) return;
    this.card = null;
    this.render();
    this.hooks.onCardClosed();
  }

  private async setMode(m: Mode) {
    this.stop();
    this.mode = m;
    if (m === "trees") {
      this.card = null;
      this.hooks.onCardClosed();
      this.treeInfo = null;
      this.render();
      this.hooks.onMode(this);
      return;
    }
    if (m === "replay") {
      this.card = null;
      this.hooks.onCardClosed();
      this.replayIndex = this.n - 1;                                  // opens still, on today; Play starts from the first bar
      this.render();                                                  // shows "Loading the rain…"
      if (!this.data) {
        try { this.data = await this.hooks.loadRain(); this.rainFailed = false; }
        catch { this.rainFailed = true; }
        if (this.mode !== "replay") return;
      }
      if (!this.rain) this.layer = "rain";
      this.replayIndex = this.n - 1;
      this.render();
      this.hooks.onMode(this);
      return;
    }
    this.render();
    this.hooks.onMode(this);
  }

  // ------------------------------------------------------------ rain replay
  private play() {
    if (this.replayIndex >= this.n - 1) this.replayIndex = 0;
    this.playing = true;
    this.timer = window.setInterval(() => {
      if (this.replayIndex >= this.n - 1) { this.stop(); return; }
      this.replayIndex++; this.updateReplay(); this.hooks.onFrame(this);
    }, this.layer === "year" ? 800 : 550);
    this.updateReplay();
    this.hooks.onFrame(this);
  }

  /** Show one day of the replay (does nothing if it is already showing). */
  private setIndex(i: number) {
    i = Math.max(0, Math.min(this.n - 1, i));
    if (i === this.replayIndex) return;
    this.replayIndex = i;
    this.updateReplay();
    this.hooks.onFrame(this);
  }

  /** The day under the pointer, read off the bars. */
  private seek(clientX: number, scrub: HTMLElement) {
    const r = (scrub.querySelector(".tl") ?? scrub).getBoundingClientRect();
    if (r.width > 0) this.setIndex(Math.floor(((clientX - r.left) / r.width) * this.n));
  }

  private stop() {
    window.clearInterval(this.timer);
    this.playing = false;
    if (this.el.querySelector("#replay")) this.updateReplay();
  }

  private updateReplay() {
    const i = this.replayIndex;
    const d = this.dateAt(i);
    const btn = this.el.querySelector<HTMLButtonElement>("#play");
    if (btn) {
      btn.textContent = this.playing ? P.pause : P.play;
      btn.setAttribute("aria-label", this.playing ? P.pauseLabel : P.playLabel);
    }
    const date = this.el.querySelector("#replay-date");
    const ago = this.n - 1 - i;
    const year = this.layer === "year";
    if (date && this.rain) date.innerHTML = `<b>${fmtDay(d, year ? { day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" })}</b>
      ${ago === 0 ? P.today : year ? P.weeksAgo(ago * 2) : P.daysAgo(ago)}
      ${Number.isFinite(this.rain[i]) ? `<span class="muted replay-avg">${P.islandAvg(LAYERS.find((l) => l.id === this.layer)!.avg(this.rain[i]))}</span>` : ""}`;
    const sc = this.el.querySelector<HTMLElement>("#scrub");
    if (sc) {
      sc.setAttribute("aria-valuenow", String(i));
      sc.setAttribute("aria-valuetext", fmtDay(d, { day: "numeric", month: "long" }));
      sc.style.setProperty("--at", `${((i + 0.5) / this.n) * 100}%`);
    }
    this.el.querySelectorAll<HTMLElement>(".tl i").forEach((b, k) => b.classList.toggle("now", k === i));
  }

  /** The chosen layer: mark its button, and size and colour the 30 bars for it. */
  private drawLayer() {
    const days = this.rain;
    if (!days) return;
    const L = LAYERS.find((l) => l.id === this.layer)!;
    this.el.querySelectorAll<HTMLElement>("[data-layer]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layer === this.layer)));
    const d = days.slice(0, this.n).map((x) => (Number.isFinite(x) ? x : 0));
    // rain is counted from zero; temperature and soil show their ups and downs within the 30 days
    const lo = L.fromZero ? 0 : Math.min(...d), hi = L.fromZero ? Math.max(1, ...d) : Math.max(...d);
    const span = hi - lo || 1;
    this.el.querySelectorAll<HTMLElement>(".tl i").forEach((b, k) => {
      const share = (d[k] - lo) / span;
      b.style.height = `${L.fromZero ? Math.max(2, share * 46) : 8 + share * 38}px`;
      b.style.background = L.color;
    });
  }

  private replayHTML() {
    const back = `<button type="button" class="back-btn" id="replay-back" data-tip="${P.backTip}"><span class="back-arrow" aria-hidden="true">←</span> ${P.back}</button>`;
    if (this.rainFailed) return `${back}<p>${P.replayFailed}</p>`;
    if (!this.data || !this.rain) return `${back}<p class="muted">${P.replayLoading}</p>`;
    const tabs = LAYERS.filter((l) => this.data![l.id]);
    const year = this.layer === "year" && !!this.meta.history;
    const n = this.n;
    const seg = tabs.length < 2 ? "" : `<div class="seg" role="group" aria-label="${P.segLabel}">${tabs.map((l) =>
      `<button type="button" data-layer="${l.id}" data-tip="${l.tip}"${l.iconOnly ? ` class="icon-only" aria-label="${l.label}"` : ""}><span aria-hidden="true">${l.icon}</span>${l.iconOnly ? "" : ` ${l.label}`}</button>`).join("")}</div>`;
    return `${back}
      <div class="replay" id="replay">
        <h2 class="panel-h">${year ? P.yearTitle : P.replayTitle}</h2>
        ${seg}
        <div class="replay-row"><button id="play" class="primary-btn" type="button"></button>
          <span id="replay-date" aria-live="polite"></span></div>
        <div class="scrub" id="scrub" role="slider" tabindex="0" aria-label="${P.scrubLabel}"
          aria-valuemin="0" aria-valuemax="${n - 1}" aria-orientation="horizontal"
          data-tip="${P.scrubTip}">
          <div class="tl" aria-hidden="true">${"<i></i>".repeat(n)}</div>
          <div class="scrub-track" aria-hidden="true"><span class="scrub-fill"></span><span class="scrub-knob"></span></div>
          <div class="scrub-ends" aria-hidden="true"><span>${year ? P.yearStart : P.endAgo(n - 1)}</span><span>${P.drag}</span><span>${P.endToday}</span></div>
        </div>
        <p class="muted small">${year ? P.yearNote : P.replayNote}</p>
      </div>`;
  }

  // ------------------------------------------------------------ render
  /** STAGING: "First good autumn rain in Troodos: 1 October. Mushrooms usually follow 1–3 weeks later." */
  private troodosLine(): string {
    const fr = this.meta.first_rain;
    if (!fr) return "";
    const day = fr.troodos.date;
    const text = day ? P.troodos(fmtDay(day, { day: "numeric", month: "long" })) : P.troodosNone(fr.mm);
    return `<p class="clock troodos" data-tip="${P.troodosTip(fr.mm)}"><span aria-hidden="true">⏱</span> ${text}</p>`;
  }

  // ------------------------------------------------------------ STAGING: the Tree map
  private treeInfoHTML(): string {
    const t = this.treeInfo, T2 = P.trees;
    if (!t) return `<p class="muted small">${T2.tapHint}</p>`;
    const seg = (k: "p" | "o" | "x") => `<i style="width:${Number(t[k])}%;background:${treeHex(k)}"></i>`;
    return `<div class="tree-bar" role="img" aria-label="${T2.infoAria(t.p, t.o, t.x)}">${seg("p")}${seg("o")}${seg("x")}</div>
      <p class="small"><b>${T2.cover(t.c)}</b> · ${T2.shares(t.p, t.o, t.x)}</p>
      ${Number(t.f) === 1 ? "" : `<p class="muted small">${T2.notForest}</p>`}`;
  }

  private treesHTML(): string {
    const T2 = P.trees, tr = this.tree;
    const back = `<button type="button" class="back-btn" id="replay-back" data-tip="${P.backTip}"><span class="back-arrow" aria-hidden="true">←</span> ${P.back}</button>`;
    const groups: [TreeGroup, string, string][] = [["mix", T2.all, ""], ["p", T2.pine, treeHex("p")], ["o", T2.oak, treeHex("o")], ["x", T2.other, treeHex("x")]];
    const seg = `<div class="seg tree-seg" role="group" aria-label="${T2.segLabel}">${groups.map(([g, label, col]) =>
      `<button type="button" data-tgroup="${g}" aria-pressed="${tr.group === g}" data-tip="${T2.groupTip[g]}">${col
        ? `<span class="tree-dot" style="background:${col}" aria-hidden="true"></span>` : `<span class="tree-dot mix" aria-hidden="true"></span>`}${label}</button>`).join("")}</div>`;
    return `${back}
      <div class="trees" id="trees">
        <h2 class="panel-h">${T2.title}</h2>
        <p class="small">${T2.intro}</p>
        ${seg}
        <label class="tree-ctl" for="t-cover"><span>${T2.coverLabel}</span>
          <output for="t-cover">${T2.coverVal(tr.minCover)}</output></label>
        <input type="range" id="t-cover" min="10" max="80" step="5" value="${tr.minCover}" data-tip="${T2.coverTip}" />
        <label class="tree-ctl" for="t-op"><span>${T2.opLabel}</span><output for="t-op">${Math.round(tr.opacity * 100)}%</output></label>
        <input type="range" id="t-op" min="20" max="100" step="5" value="${Math.round(tr.opacity * 100)}" data-tip="${T2.opTip}" />
        <label class="tree-check" data-tip="${T2.forestTip}"><input type="checkbox" id="t-forest" ${tr.forestOnly ? "checked" : ""} /> ${T2.forestOnly}</label>
        <div class="tree-info" id="tree-info" aria-live="polite">${this.treeInfoHTML()}</div>
        <p class="muted small">${T2.note}</p>
      </div>`;
  }

  private render() {
    if (this.mode === "trees") {
      this.el.dataset.view = "replay";                                // same panel size and place as the replay
      this.el.innerHTML = this.treesHTML();
      return;
    }
    this.el.dataset.view = this.mode === "replay" ? "replay" : this.card ? "card" : "start";
    if (this.mode === "replay") {
      this.el.innerHTML = this.replayHTML();
      this.drawLayer();
      this.updateReplay();
      return;
    }
    if (this.card) {
      this.el.innerHTML = cardHTML(this.card, this.meta, this.day);
      return;
    }
    const d = this.meta.days[this.day];
    this.el.innerHTML = `
      <div class="start-row">
        <p class="today"><b>${P.todayB}</b> · ${fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" })}</p>
      </div>
      <div class="start-btns">
        <button type="button" class="chip-btn" id="replay-btn" data-tip="${P.replayBtnTip}">🌧 ${P.replayBtn}</button>
        ${this.meta.tree_map ? `<button type="button" class="chip-btn" id="trees-btn" data-tip="${P.trees.btnTip}">🌲 ${P.trees.btn}</button>` : ""}
        <button type="button" class="chip-btn" data-open-card="" data-tip="${P.cardsBtnTip}">🍄 ${P.cardsBtn}</button>
      </div>
      ${this.troodosLine()}
      <p class="hint">${P.hint}</p>
      <p class="no-rakes" data-tip="${RAKES_TIP}">${T.card.noRakes}</p>`;
  }
}
