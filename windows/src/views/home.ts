// ShiftUP Home Tab — Google Stitch Tactile Dark Obsidian Bento Grid.
// Builds all interactive tiles & controls ONCE (never clears DOM on sync) so clicks & drags always land.

import { h, svgEls } from "./dom";
import { Bridge, onEvent } from "../core/bridge";
import { formatCountdown, type DailySnapshot, type PcStats, type YtMusicState } from "../core/daily";
import { Coucoudoro, formatClock, remainingSeconds } from "../core/coucoudoro";
import { State } from "../core/state";
import { tl } from "../i18n/i18n";
import type { ViewActions, ViewHost } from "./views";

type Shapes = readonly (readonly [string, Record<string, string>])[];
const svgMarkup = (shapes: Shapes, cls = "su-ico") => svgEls(shapes, 14, cls, "2");

function fmtTime(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function buildHome(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-home" });
  const row1 = h("div", { class: "su-row1" });
  const row2 = h("div", { class: "su-row2" });
  el.append(row1, row2);

  let snapshot: DailySnapshot | null = null;
  let loading = false;
  let vol = 60;
  let bright = 80;
  let clipCount = 0;
  let screenAskBusy = false;

  // ── Row 1: Music Mini-Card ──
  const trackTitleEl = h("div", { class: "su-tile-title", text: tl("Nothing playing") });
  const trackArtistEl = h("div", { class: "su-tile-sub", text: "YouTube Music" });
  const playBtn = h("button", {
    class: "su-circle-btn",
    title: tl("Play / Pause"),
    onclick: (e: Event) => {
      e.stopPropagation();
      actions.blip();
      void Bridge.dailyYtMusicControl("playPause");
    },
    text: "▶",
  });
  const nextBtn = h("button", {
    class: "su-circle-btn sm ghost",
    title: tl("Next"),
    onclick: (e: Event) => {
      e.stopPropagation();
      actions.blip();
      void Bridge.dailyYtMusicControl("next");
    },
    text: "⏭",
  });
  const musicElapsedEl = h("span", { class: "su-mono-xs", text: "00:00" });
  const musicTotalEl = h("span", { class: "su-mono-xs", text: "00:00" });
  const musicProgFill = h("div", { class: "su-hairline-fill", style: "width:0%" });

  const musicTile = h(
    "div",
    {
      class: "su-tile su-music-mini",
      onclick: (e: Event) => {
        if ((e.target as HTMLElement).closest("button")) return;
        actions.blip();
        actions.setView("music");
      },
    },
    h(
      "div",
      { class: "su-music-top" },
      h("div", { class: "su-art-mini" }, svgMarkup([["path", { d: "M9 18V5l12-2v13" }], ["circle", { cx: "6", cy: "18", r: "3" }], ["circle", { cx: "18", cy: "16", r: "3" }]], "su-ico-sm")),
      h("div", { class: "su-minw0" }, trackTitleEl, trackArtistEl),
      h("div", { class: "su-mini-ctrls" }, playBtn, nextBtn),
    ),
    h("div", { class: "su-hairline-wrap" }, musicElapsedEl, h("div", { class: "su-hairline" }, musicProgFill), musicTotalEl),
  );

  // ── Row 1: Next Prayer Tile ──
  const prayerNameEl = h("div", { class: "su-prayer-name", text: "—" });
  const prayerCdEl = h("div", { class: "su-prayer-cd tabular-nums", text: "--:--" });
  const prayerPctEl = h("span", { class: "su-ring-pct tabular-nums", text: "0%" });
  const ringSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ringSvg.setAttribute("viewBox", "0 0 44 44");
  ringSvg.setAttribute("class", "su-ring-svg");
  const c1 = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  c1.setAttribute("cx", "22"); c1.setAttribute("cy", "22"); c1.setAttribute("r", "17");
  c1.setAttribute("fill", "none"); c1.setAttribute("stroke", "rgba(255,255,255,0.08)"); c1.setAttribute("stroke-width", "3");
  const c2 = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  c2.setAttribute("cx", "22"); c2.setAttribute("cy", "22"); c2.setAttribute("r", "17");
  c2.setAttribute("fill", "none"); c2.setAttribute("stroke", "#34D399"); c2.setAttribute("stroke-width", "3");
  c2.setAttribute("stroke-linecap", "round");
  const circ = 106.81;
  c2.setAttribute("stroke-dasharray", String(circ));
  c2.setAttribute("stroke-dashoffset", String(circ));
  ringSvg.append(c1, c2);

  const prayerTile = h(
    "button",
    {
      class: "su-tile su-prayer-mini",
      onclick: () => { actions.blip(); actions.setView("prayer"); },
    },
    h(
      "div",
      { class: "su-prayer-col" },
      h("div", { class: "su-kicker emerald" }, svgMarkup([["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }]], "su-ico"), h("span", { text: tl("Next prayer") })),
      prayerNameEl,
      prayerCdEl,
    ),
    h("div", { class: "su-ring-box" }, ringSvg, prayerPctEl),
  );

  // ── Row 1: Weather Mini-Tile ──
  const tempEl = h("div", { class: "su-temp tabular-nums", text: "--°C" });
  const condEl = h("div", { class: "su-tile-sub", text: tl("Loading…") });
  const weatherCityEl = h("span", { text: "—" });
  const weatherHumEl = h("span", { class: "tabular-nums", text: "--%" });
  const weatherTile = h(
    "button",
    {
      class: "su-tile su-weather-mini",
      onclick: () => { actions.blip(); actions.setView("weather"); },
    },
    h(
      "div",
      { class: "su-weather-top" },
      h("div", { class: "su-minw0" }, tempEl, condEl),
      svgMarkup([["path", { d: "M12 2v2" }], ["path", { d: "m4.93 4.93 1.41 1.41" }], ["path", { d: "M20 12h2" }], ["path", { d: "M15.947 12.65a4 4 0 0 0-5.925-4.128" }], ["path", { d: "M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" }]], "su-ico-sun"),
    ),
    h(
      "div",
      { class: "su-weather-foot" },
      weatherCityEl,
      h("span", { class: "su-row-btns" }, svgMarkup([["path", { d: "M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" }]], "su-ico"), weatherHumEl),
    ),
  );

  row1.append(musicTile, prayerTile, weatherTile);

  // ── Row 2, Col 1: Tactile Volume & Brightness Sliders ──
  function makeSlider(
    label: string | ReturnType<typeof tl>,
    shapes: Shapes,
    fillClass: string,
    initial: number,
    onChange: (v: number) => void,
  ) {
    const fill = h("div", { class: `su-slider-fill ${fillClass}`, style: `width:${initial}%` });
    const valEl = h("span", { class: "su-slider-val tabular-nums", text: `${initial}%` });
    const input = h("input", {
      type: "range",
      min: "0",
      max: "100",
      value: String(initial),
      class: "su-range-overlay",
      oninput: (e: Event) => {
        const v = Number((e.target as HTMLInputElement).value);
        fill.style.width = `${v}%`;
        valEl.textContent = `${v}%`;
        onChange(v);
      },
    }) as HTMLInputElement;
    const track = h(
      "div",
      { class: "su-slider-track" },
      fill,
      h("div", { class: "su-slider-inner" }, svgMarkup(shapes, "su-ico"), h("span", { text: label }), valEl),
      input,
    );
    return {
      track,
      set(v: number) {
        const clamped = Math.max(0, Math.min(100, Math.round(v)));
        input.value = String(clamped);
        fill.style.width = `${clamped}%`;
        valEl.textContent = `${clamped}%`;
      },
    };
  }

  const volSlider = makeSlider(
    tl("Volume"),
    [["polygon", { points: "11 5 6 9 2 9 2 15 6 15 11 19 11 5" }], ["path", { d: "M15.54 8.46a5 5 0 0 1 0 7.07" }]],
    "cyan",
    vol,
    (v) => { vol = v; void Bridge.dailyMasterVolumeSet(v); },
  );
  const brightSlider = makeSlider(
    tl("Brightness"),
    [["circle", { cx: "12", cy: "12", r: "4" }], ["path", { d: "M12 2v2" }], ["path", { d: "M12 20v2" }], ["path", { d: "m4.93 4.93 1.41 1.41" }], ["path", { d: "m17.66 17.66 1.41 1.41" }], ["path", { d: "M2 12h2" }], ["path", { d: "M20 12h2" }], ["path", { d: "m6.34 17.66-1.41 1.41" }], ["path", { d: "m19.07 4.93-1.41 1.41" }]],
    "silver",
    bright,
    (v) => { bright = v; void Bridge.dailyBrightnessSet(v); },
  );

  const slidersCol = h("div", { class: "su-sliders-col" }, volSlider.track, brightSlider.track);

  // ── Row 2, Col 2: 2×2 Quick Actions ──
  const dictBtn = h(
    "button",
    {
      class: "su-qa-btn",
      onclick: () => { actions.blip(); actions.setView("agents"); },
    },
    h("div", { class: "su-qa-top" }, svgMarkup([["path", { d: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" }], ["path", { d: "M19 10v2a7 7 0 0 1-14 0v-2" }], ["line", { x1: "12", x2: "12", y1: "19", y2: "22" }]]), h("span", { class: "su-qa-sub", text: "Gemini" })),
    h("span", { class: "su-qa-lbl", text: tl("Dictation") }),
  );

  const screenAskSub = h("span", { class: "su-qa-sub" }, svgMarkup([["path", { d: "m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" }]], "su-ico"));
  const screenAskBtn = h(
    "button",
    {
      class: "su-qa-btn",
      onclick: async () => {
        if (screenAskBusy) return;
        screenAskBusy = true;
        actions.blip();
        actions.setView("agents");
        try {
          await Bridge.captureScreenAndAsk("Analyze what is on my screen briefly.");
        } catch {}
        screenAskBusy = false;
      },
    },
    h("div", { class: "su-qa-top" }, svgMarkup([["path", { d: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" }], ["circle", { cx: "12", cy: "13", r: "3" }]]), screenAskSub),
    h("span", { class: "su-qa-lbl", text: tl("Screen Ask") }),
  );

  const focusSubEl = h("span", { class: "su-qa-sub emerald tabular-nums", text: "25:00" });
  const focusBtn = h(
    "button",
    {
      class: "su-qa-btn",
      onclick: () => { actions.blip(); Coucoudoro.toggleStartPause(); syncFocus(); },
    },
    h("div", { class: "su-qa-top" }, svgMarkup([["circle", { cx: "12", cy: "13", r: "8" }], ["path", { d: "M12 9v4l2 2" }], ["path", { d: "M5 3 2 6" }], ["path", { d: "m22 6-3-3" }], ["path", { d: "M12 2v3" }]]), focusSubEl),
    h("span", { class: "su-qa-lbl", text: tl("Focus") }),
  );

  const clipBadgeEl = h("span", { class: "su-qa-sub tabular-nums", text: "0" });
  const clipBtn = h(
    "button",
    {
      class: "su-qa-btn",
      onclick: () => { actions.blip(); actions.setView("clipboard"); },
    },
    h("div", { class: "su-qa-top" }, svgMarkup([["rect", { width: "8", height: "4", x: "8", y: "2", rx: "1", ry: "1" }], ["path", { d: "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" }]]), clipBadgeEl),
    h("span", { class: "su-qa-lbl", text: tl("Clipboard") }),
  );

  const qaGrid = h("div", { class: "su-qa-grid" }, dictBtn, screenAskBtn, focusBtn, clipBtn);

  // ── Row 2, Col 3: PC Monitor + Antigravity Pill ──
  const cpuValEl = h("span", { class: "su-sys-val tabular-nums", text: "0%" });
  const cpuBarEl = h("div", { class: "su-bar-fill cyan", style: "width:0%" });
  const ramValEl = h("span", { class: "su-sys-val tabular-nums", text: "0%" });
  const ramBarEl = h("div", { class: "su-bar-fill silver", style: "width:0%" });
  const diskValEl = h("span", { class: "su-sys-val tabular-nums", text: "0/0G" });
  const diskBarEl = h("div", { class: "su-bar-fill grad", style: "width:0%" });

  const agyDotEl = h("span", { class: "su-dot ready" });
  const agyStatusEl = h("span", { class: "su-tile-sub", text: tl("Ready") });
  const agyPill = h(
    "button",
    {
      class: "su-agy-pill",
      onclick: () => { actions.blip(); actions.setView("agents"); },
    },
    h("span", { class: "su-row-btns" }, agyDotEl, h("span", { text: "Antigravity" })),
    agyStatusEl,
  );

  const sysTile = h(
    "div",
    { class: "su-tile su-sys-tile" },
    h(
      "div",
      { class: "su-sys-pair" },
      h("div", { class: "su-sys-stat" }, h("div", { class: "su-sys-row" }, h("span", { text: "CPU" }), cpuValEl), h("div", { class: "su-bar-track" }, cpuBarEl)),
      h("div", { class: "su-sys-stat" }, h("div", { class: "su-sys-row" }, h("span", { text: "RAM" }), ramValEl), h("div", { class: "su-bar-track" }, ramBarEl)),
    ),
    h("div", { class: "su-sys-stat" }, h("div", { class: "su-sys-row" }, h("span", { text: "Disk C:" }), diskValEl), h("div", { class: "su-bar-track" }, diskBarEl)),
  );
  const sysCol = h("div", { class: "su-sys-col" }, sysTile, agyPill);

  row2.append(slidersCol, qaGrid, sysCol);

  function syncFocus() {
    const snap = Coucoudoro.getSnapshot();
    const rem = remainingSeconds(snap, Date.now()) ?? 0;
    focusSubEl.textContent = formatClock(rem);
    focusBtn.classList.toggle("active-emerald", snap.phase !== "idle" && !snap.paused);
  }

  function applyPc(pc: PcStats) {
    const cpu = Math.round(pc.cpuPct);
    const ram = Math.round(pc.ramPct);
    const usedG = Math.max(0, Math.round(pc.diskCTotalGb - pc.diskCFreeGb));
    const totG = Math.max(1, Math.round(pc.diskCTotalGb));
    const diskPct = Math.min(100, Math.round((usedG / totG) * 100));
    cpuValEl.textContent = `${cpu}%`;
    cpuBarEl.style.width = `${cpu}%`;
    ramValEl.textContent = `${ram}%`;
    ramBarEl.style.width = `${ram}%`;
    diskValEl.textContent = `${usedG}/${totG}G`;
    diskBarEl.style.width = `${diskPct}%`;
  }

  function applyMusic(m: YtMusicState) {
    trackTitleEl.textContent = m.title || String(tl("Nothing playing"));
    trackArtistEl.textContent = m.artist || m.sourceApp || "YouTube Music";
    playBtn.textContent = m.playing ? "⏸" : "▶";
    const pct = m.duration > 0 ? Math.min(100, Math.round((m.position / m.duration) * 100)) : 0;
    musicProgFill.style.width = `${pct}%`;
    musicElapsedEl.textContent = fmtTime(m.position);
    musicTotalEl.textContent = fmtTime(m.duration);
  }

  function syncData() {
    if (!snapshot) return;
    applyMusic(snapshot.ytmusic);
    applyPc(snapshot.pcStats);
    const p = snapshot.prayer;
    prayerNameEl.textContent = `${p.nextName} · ${p.nextHhmm}`;
    prayerCdEl.textContent = formatCountdown(p.nextInSecs);
    const pct = Math.max(0, Math.min(100, Math.round(100 - (p.nextInSecs / 21600) * 100)));
    c2.setAttribute("stroke-dashoffset", String((circ * (1 - pct / 100)).toFixed(1)));
    prayerPctEl.textContent = `${pct}%`;

    const w = snapshot.weather;
    if (w) {
      tempEl.textContent = `${Math.round(w.temperatureC)}°C`;
      condEl.textContent = w.conditionLabel;
      weatherCityEl.textContent = w.city;
      weatherHumEl.textContent = `${Math.round(w.humidityPct)}%`;
    }
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const [snap, v, b, clips] = await Promise.all([
        Bridge.dailySnapshot(),
        Bridge.dailyMasterVolumeGet().catch(() => null),
        Bridge.dailyBrightnessGet().catch(() => null),
        Bridge.dailyClipboardList().catch(() => []),
      ]);
      snapshot = snap;
      if (v != null) { vol = Math.round(v); volSlider.set(vol); }
      if (b != null) { bright = Math.round(b); brightSlider.set(bright); }
      clipCount = Array.isArray(clips) ? clips.length : 0;
      clipBadgeEl.textContent = String(clipCount);
      syncData();
    } catch {
    } finally {
      loading = false;
    }
  }

  void onEvent<PcStats>("daily-pc-stats", (pc) => {
    if (snapshot) snapshot.pcStats = pc;
    applyPc(pc);
  });
  void onEvent<YtMusicState>("daily-ytmusic", (m) => {
    if (snapshot) snapshot.ytmusic = m;
    applyMusic(m);
  });

  if (typeof window !== "undefined") {
    const t = window.setInterval(() => {
      if (State.view === "home") syncFocus();
    }, 1000);
    (t as unknown as { unref?: () => void })?.unref?.();
  }

  return {
    el,
    sync() {
      if (!snapshot && !loading) void refresh();
      syncFocus();
      const tasks = State.tasks.length;
      agyDotEl.className = `su-dot ${tasks > 0 ? "busy" : "ready"}`;
      agyStatusEl.textContent = tasks > 0 ? `${tasks} ${String(tl("Active"))}` : String(tl("Ready"));
      syncData();
    },
  };
}
