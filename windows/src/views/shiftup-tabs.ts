// ShiftUP 8 Stitch Tabs: Music, Clock, Notes, Calendar, Prayer, Weather, Agents & AI, Settings.
// Every view root has `class="view su-view ..."` and builds interactive DOM once (never clears controls in sync()).

import { h, clear, svgEls } from "./dom";
import { Bridge, onEvent } from "../core/bridge";
import { Coucoudoro, formatClock, remainingSeconds } from "../core/coucoudoro";
import { formatCountdown, type PrayerSchedule, type ScheduleEvent, type UserNote, type WeatherInfo, type YtMusicState } from "../core/daily";
import { State } from "../core/state";

function patchSettings(patch: Partial<typeof State.settings>) {
  Object.assign(State.settings, patch);
  void Bridge.saveSettings(State.settings);
  State.notify();
}
import { tl } from "../i18n/i18n";
import type { ViewActions, ViewHost } from "./views";

function fmtTime(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

type Shapes = readonly (readonly [string, Record<string, string>])[];
const svgIcon = (shapes: Shapes, size = 14, cls = "") => svgEls(shapes, size, cls, "2");

// ── 1. Music Tab (Full-Width Equalizer + Seek + Lyrics + Vol Popover) ────────
export function buildMusicTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-music-tab" });
  let music: YtMusicState | null = null;
  let vol = 72;
  let loaded = false;

  const titleEl = h("div", { class: "su-music-title", text: tl("Nothing playing") });
  const artistEl = h("div", { class: "su-music-artist", text: "YouTube Music" });
  const playBtn = h("button", {
    class: "su-circle-btn primary",
    title: tl("Play / Pause"),
    text: "▶",
    onclick: () => { actions.blip(); void Bridge.dailyYtMusicControl("playPause"); },
  });
  const prevBtn = h("button", {
    class: "su-circle-btn ghost",
    title: tl("Previous"),
    text: "⏮",
    onclick: () => { actions.blip(); void Bridge.dailyYtMusicControl("previous"); },
  });
  const nextBtn = h("button", {
    class: "su-circle-btn ghost",
    title: tl("Next"),
    text: "⏭",
    onclick: () => { actions.blip(); void Bridge.dailyYtMusicControl("next"); },
  });

  const volPctEl = h("span", { class: "tabular-nums", text: `${vol}%` });
  const volRange = h("input", {
    type: "range",
    min: "0",
    max: "100",
    value: String(vol),
    class: "su-mini-range",
    oninput: (e: Event) => {
      vol = Number((e.target as HTMLInputElement).value);
      volPctEl.textContent = `${vol}%`;
      void Bridge.dailyMasterVolumeSet(vol);
    },
  }) as HTMLInputElement;
  const volPopover = h("div", { id: "vol-popover", class: "su-vol-popover" }, volRange);
  const volBtn = h(
    "button",
    {
      class: "su-vol-pill",
      onclick: (e: Event) => {
        e.stopPropagation();
        actions.blip();
        volPopover.classList.toggle("open");
      },
    },
    svgIcon([["polygon", { points: "11 5 6 9 2 9 2 15 6 15 11 19 11 5" }], ["path", { d: "M15.54 8.46a5 5 0 0 1 0 7.07" }]], 12),
    volPctEl,
  );

  // 48-bar live pitch equalizer
  const eqEl = h("div", { class: "su-eq paused" });
  for (let i = 0; i < 48; i++) {
    const delay = ((i * 73) % 700) / 1000;
    const dur = 0.55 + ((i * 37) % 45) / 100;
    eqEl.append(h("div", { class: "su-eq-bar", style: `animation-delay:${delay}s;animation-duration:${dur}s` }));
  }

  const elapsedEl = h("span", { class: "tabular-nums", text: "00:00" });
  const totalEl = h("span", { class: "tabular-nums", text: "00:00" });
  const seekFill = h("div", { class: "su-seek-fill", style: "width:0%" });
  const seekTrack = h(
    "div",
    {
      class: "su-seek-track",
      onclick: (e: Event) => {
        const me = e as MouseEvent;
        if (!music || !music.duration) return;
        const rect = (me.currentTarget as HTMLElement).getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (me.clientX - rect.left) / Math.max(1, rect.width)));
        void Bridge.dailyYtMusicControl("seek", Math.round(ratio * music.duration));
      },
    },
    seekFill,
  );

  const lyricPrev = h("div", { class: "su-lyric-dim", text: "YouTube Music · SMTC" });
  const lyricNow = h("div", { class: "su-lyric-now", text: tl("Ready to play") });
  const lyricNext = h("div", { class: "su-lyric-dim", text: tl("Click Play to resume") });

  el.append(
    h(
      "div",
      { class: "su-music-head" },
      h(
        "div",
        { class: "su-music-id" },
        h(
          "div",
          { class: "su-art-lg" },
          svgIcon([["path", { d: "M9 18V5l12-2v13" }], ["circle", { cx: "6", cy: "18", r: "3" }], ["circle", { cx: "18", cy: "16", r: "3" }]], 22),
          h("span", { class: "su-ytm-badge", text: "▶" }),
        ),
        h("div", { class: "su-minw0" }, titleEl, artistEl),
      ),
      h("div", { class: "su-music-ctrls" }, prevBtn, playBtn, nextBtn, volBtn, volPopover),
    ),
    h("div", { class: "su-eq-wrap" }, eqEl, h("div", { class: "su-seek-row" }, elapsedEl, seekTrack, totalEl)),
    h("div", { class: "su-lyric-mask" }, lyricPrev, lyricNow, lyricNext),
  );

  function render() {
    if (!music) return;
    titleEl.textContent = music.title || String(tl("Nothing playing"));
    artistEl.textContent = [music.artist, music.album].filter(Boolean).join(" · ") || music.sourceApp || "YouTube Music";
    playBtn.textContent = music.playing ? "⏸" : "▶";
    eqEl.classList.toggle("paused", !music.playing);
    const pct = music.duration > 0 ? Math.min(100, Math.round((music.position / music.duration) * 100)) : 0;
    seekFill.style.width = `${pct}%`;
    elapsedEl.textContent = fmtTime(music.position);
    totalEl.textContent = fmtTime(music.duration);
    lyricPrev.textContent = music.album || music.sourceApp || "YouTube Music";
    lyricNow.textContent = music.title || String(tl("Nothing playing"));
    lyricNext.textContent = music.playing ? (music.artist || String(tl("Playing"))) : String(tl("Paused"));
  }

  async function refresh() {
    loaded = true;
    try {
      const [m, v] = await Promise.all([
        Bridge.dailyYtMusicState(),
        Bridge.dailyMasterVolumeGet().catch(() => null),
      ]);
      music = m;
      if (v != null) {
        vol = Math.round(v);
        volRange.value = String(vol);
        volPctEl.textContent = `${vol}%`;
      }
      render();
    } catch {}
  }

  void onEvent<YtMusicState>("daily-ytmusic", (m) => {
    music = m;
    render();
  });

  return { el, sync() { if (!loaded) void refresh(); else render(); }, focus() { void refresh(); } };
}

// ── 2. Clock Tab (Dot-Matrix + Scrubbable 0–60m Ruler + Alarms) ──────────────
export function buildClockTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-dot-matrix su-clock-tab" });
  type Mode = "timer" | "pomodoro" | "stopwatch" | "alarms";
  let mode: Mode = "timer";
  let timerMins = 15;
  let timerRem = 15 * 60;
  let timerRunning = false;
  let swMs = 0;
  let swRunning = false;
  let swLast = 0;

  interface AlarmItem { id: string; time: string; label: string; enabled: boolean; }
  const alarms: AlarmItem[] = [
    { id: "a1", time: "05:00", label: "Fajr Wakeup · Daily", enabled: true },
    { id: "a2", time: "08:30", label: "Team Standup · Mon–Fri", enabled: true },
  ];

  const modeBtns = new Map<Mode, HTMLElement>();
  const subTabsEl = h("div", { class: "su-sub-tabs" });
  for (const [m, lbl] of [
    ["timer", tl("Timer")],
    ["pomodoro", "Pomodoro"],
    ["stopwatch", tl("Stopwatch")],
    ["alarms", tl("Alarms")],
  ] as [Mode, string][]) {
    const b = h("button", {
      class: `su-sub-tab${m === mode ? " on" : ""}`,
      "data-mode": m,
      text: lbl,
      onclick: () => { actions.blip(); mode = m; syncUi(); },
    });
    modeBtns.set(m, b);
    subTabsEl.append(b);
  }

  const endsPill = h("span", { class: "su-ends-pill tabular-nums", text: "15:00" });
  const resetBtn = h("button", {
    class: "su-circle-btn sm ghost",
    title: tl("Reset"),
    text: "↺",
    onclick: () => {
      actions.blip();
      if (mode === "timer") { timerRunning = false; timerRem = timerMins * 60; }
      else if (mode === "pomodoro") { Coucoudoro.stop(); }
      else if (mode === "stopwatch") { swRunning = false; swMs = 0; }
      syncUi();
    },
  });
  const startBtn = h("button", {
    class: "su-btn-accent",
    text: tl("Start"),
    onclick: () => {
      actions.blip();
      if (mode === "timer") {
        if (timerRem <= 0) timerRem = timerMins * 60;
        timerRunning = !timerRunning;
      } else if (mode === "pomodoro") {
        Coucoudoro.toggleStartPause();
      } else if (mode === "stopwatch") {
        swRunning = !swRunning;
        swLast = performance.now();
      }
      syncUi();
    },
  });

  // 61-tick interactive ruler
  const rulerTicks = h("div", { class: "su-ruler-ticks" });
  for (let i = 0; i <= 60; i++) {
    rulerTicks.append(h("div", { class: `su-tick${i % 15 === 0 ? " major" : ""}` }));
  }
  const rulerPtr = h("div", { class: "su-ruler-ptr", style: "left:25%" });
  let draggingRuler = false;
  function setMinutesFromClientX(clientX: number, target: HTMLElement) {
    const rect = target.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const mins = Math.max(1, Math.min(60, Math.round(ratio * 60)));
    timerMins = mins;
    if (mode === "timer" && !timerRunning) timerRem = mins * 60;
    syncUi();
  }
  const rulerWrap = h(
    "div",
    {
      class: "su-ruler-wrap",
      onpointerdown: (e: Event) => { const pe = e as PointerEvent; draggingRuler = true; setMinutesFromClientX(pe.clientX, pe.currentTarget as HTMLElement); },
      onpointermove: (e: Event) => { const pe = e as PointerEvent; if (draggingRuler) setMinutesFromClientX(pe.clientX, pe.currentTarget as HTMLElement); },
      onpointerup: () => { draggingRuler = false; },
      onpointerleave: () => { draggingRuler = false; },
    },
    rulerPtr,
    rulerTicks,
    h("div", { class: "su-ruler-nums" }, h("span", { text: "0" }), h("span", { text: "15" }), h("span", { text: "30" }), h("span", { text: "45" }), h("span", { text: "60" })),
  );

  const stepDown = h("button", {
    class: "su-step-btn",
    text: "‹",
    onclick: () => { actions.blip(); timerMins = Math.max(1, timerMins - 1); if (!timerRunning) timerRem = timerMins * 60; syncUi(); },
  });
  const stepUp = h("button", {
    class: "su-step-btn",
    text: "›",
    onclick: () => { actions.blip(); timerMins = Math.min(60, timerMins + 1); if (!timerRunning) timerRem = timerMins * 60; syncUi(); },
  });

  const heroTimeEl = h("div", { class: "su-hero-time tabular-nums", text: "15:00" });
  const heroSubEl = h("div", { class: "su-hero-sub", text: "TIMER · 15 MIN" });
  const dialStage = h(
    "div",
    { class: "su-clock-stage" },
    h("div", { class: "su-ruler-box" }, stepDown, rulerWrap, stepUp),
    h("div", { class: "su-clock-readout" }, heroTimeEl, heroSubEl),
  );

  const alarmsStage = h("div", { class: "su-alarms-grid", style: "display:none" });
  function renderAlarms() {
    clear(alarmsStage);
    for (const a of alarms) {
      const sw = h("button", {
        class: `su-switch${a.enabled ? " on" : ""}`,
        onclick: () => { actions.blip(); a.enabled = !a.enabled; sw.classList.toggle("on", a.enabled); },
      });
      alarmsStage.append(
        h(
          "div",
          { class: "su-alarm-card" },
          h("div", {}, h("div", { class: "su-alarm-time tabular-nums", text: a.time }), h("div", { class: "su-tile-sub", text: a.label })),
          sw,
        ),
      );
    }
  }
  renderAlarms();

  // Bottom preset strip
  const presetBtns = new Map<number, HTMLElement>();
  const presetsRow = h("div", { class: "su-row-btns" });
  for (const m of [5, 10, 15, 25, 45]) {
    const b = h("button", {
      class: `su-preset-chip${m === timerMins ? " on" : ""}`,
      text: `${m}m`,
      onclick: () => {
        actions.blip();
        mode = "timer";
        timerMins = m;
        timerRunning = false;
        timerRem = m * 60;
        syncUi();
      },
    });
    presetBtns.set(m, b);
    presetsRow.append(b);
  }
  const nextAlarmPill = h("button", {
    class: "su-preset-chip",
    text: "⏰ 05:00 Fajr",
    onclick: () => { actions.blip(); mode = "alarms"; syncUi(); },
  });

  el.append(
    h("div", { class: "su-clock-top" }, subTabsEl, h("div", { class: "su-clock-actions" }, endsPill, resetBtn, startBtn)),
    dialStage,
    alarmsStage,
    h("div", { class: "su-clock-foot" }, presetsRow, nextAlarmPill),
  );

  function syncUi() {
    for (const [m, b] of modeBtns) b.classList.toggle("on", m === mode);
    const isAlarms = mode === "alarms";
    dialStage.style.display = isAlarms ? "none" : "flex";
    alarmsStage.style.display = isAlarms ? "grid" : "none";
    startBtn.style.display = isAlarms ? "none" : "";
    resetBtn.style.display = isAlarms ? "none" : "";

    startBtn.className = `su-btn-accent${mode === "pomodoro" ? " emerald" : mode === "stopwatch" ? " cyan" : ""}`;
    rulerPtr.style.left = `${(timerMins / 60) * 100}%`;
    for (const [m, b] of presetBtns) b.classList.toggle("on", m === timerMins && mode === "timer");

    if (mode === "timer") {
      heroTimeEl.textContent = formatClock(timerRem);
      heroSubEl.textContent = `TIMER · ${timerMins} MIN`;
      heroSubEl.style.color = "#F59E0B";
      startBtn.textContent = String(timerRunning ? tl("Pause") : tl("Start"));
      const end = new Date(Date.now() + timerRem * 1000);
      endsPill.textContent = `${String(tl("Ends"))} ${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
    } else if (mode === "pomodoro") {
      const snap = Coucoudoro.getSnapshot();
      heroTimeEl.textContent = formatClock(remainingSeconds(snap, Date.now()) ?? 0);
      heroSubEl.textContent = snap.phase === "rest" ? "BREAK · 5 MIN" : "FOCUS · 25 MIN";
      heroSubEl.style.color = "#34D399";
      const running = snap.phase !== "idle" && !snap.paused;
      startBtn.textContent = String(running ? tl("Pause") : tl("Start"));
      endsPill.textContent = String(running ? tl("Running") : tl("Ready"));
    } else if (mode === "stopwatch") {
      const totalSec = Math.floor(swMs / 1000);
      const cs = Math.floor((swMs % 1000) / 10);
      heroTimeEl.textContent = `${formatClock(totalSec)}.${String(cs).padStart(2, "0")}`;
      heroSubEl.textContent = "STOPWATCH";
      heroSubEl.style.color = "#38BDF8";
      startBtn.textContent = String(swRunning ? tl("Pause") : tl("Start"));
      endsPill.textContent = String(swRunning ? tl("Running") : tl("Ready"));
    } else {
      endsPill.textContent = `${alarms.filter((a) => a.enabled).length} ${String(tl("Active"))}`;
    }
  }

  if (typeof window !== "undefined") {
    const t = window.setInterval(() => {
      if (timerRunning) {
        if (timerRem > 0) timerRem -= 1;
        else timerRunning = false;
      }
      if (swRunning) {
        const now = performance.now();
        swMs += Math.max(0, now - swLast);
        swLast = now;
      }
      if (State.view === "clock") syncUi();
    }, 1000);
    (t as unknown as { unref?: () => void })?.unref?.();
  }

  return { el, sync: syncUi };
}

// ── 3. Notes & To-Do Tab (FTS5 Search + Checklist Reader + Light/Dark) ───────
export function buildNotesTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-notes-split" });
  let notes: UserNote[] = [];
  let activeId: string | null = null;
  let editMode = false;
  let lightReader = false;
  let loaded = false;
  let lastListSig = "";

  const searchIn = h("input", {
    class: "su-input",
    placeholder: "FTS5 search…",
    onfocus: () => actions.keyboard(true),
    onblur: () => actions.keyboard(false),
    oninput: async (e: Event) => {
      const q = (e.target as HTMLInputElement).value.trim();
      notes = (q ? await Bridge.dailyNotesSearch(q) : await Bridge.dailyNotesList()) ?? [];
      renderList();
    },
  }) as HTMLInputElement;

  const newBtn = h("button", {
    class: "su-btn primary",
    text: `+ ${tl("New")}`,
    onclick: () => {
      actions.blip();
      activeId = null;
      titleIn.value = "";
      bodyArea.value = "- [ ] ";
      editMode = true;
      renderReader();
    },
  });

  const listEl = h("div", { class: "su-scroll-list" });
  const titleIn = h("input", {
    class: "su-reader-title",
    placeholder: tl("Note title…"),
    onfocus: () => actions.keyboard(true),
    onblur: () => actions.keyboard(false),
  }) as HTMLInputElement;

  const modeBtn = h("button", {
    class: "su-btn",
    text: tl("Edit"),
    onclick: () => { actions.blip(); editMode = !editMode; renderReader(); },
  });
  const themeBtn = h("button", {
    class: "su-btn",
    text: tl("Reader"),
    onclick: () => { actions.blip(); lightReader = !lightReader; readerPane.classList.toggle("light-mode", lightReader); },
  });
  const saveBtn = h("button", {
    class: "su-btn primary",
    text: tl("Save"),
    onclick: async () => {
      actions.blip();
      const existing = notes.find((n) => n.id === activeId);
      const note: UserNote = {
        id: existing?.id ?? `note-${Date.now()}`,
        title: titleIn.value.trim() || String(tl("Untitled")),
        body: bodyArea.value,
        isPinned: existing?.isPinned ?? false,
        tag: existing?.tag ?? "",
        color: existing?.color ?? "",
        updatedAtMs: Date.now(),
        originDevice: "windows",
      };
      const saved = await Bridge.dailyNotesUpsert(note);
      if (saved) activeId = saved.id;
      editMode = false;
      await refresh(true);
    },
  });

  const readerBody = h("div", { class: "su-reader-body" });
  const bodyArea = h("textarea", {
    class: "su-textarea",
    placeholder: tl("Write markdown or - [ ] checklist…"),
    onfocus: () => actions.keyboard(true),
    onblur: () => actions.keyboard(false),
  }) as HTMLTextAreaElement;
  const readerCount = h("span", { class: "tabular-nums", text: "0 / 0 done" });

  const readerPane = h(
    "div",
    { class: "su-reader-pane" },
    h("div", { class: "su-reader-head" }, h("span", { class: "su-kicker cyan", text: "##" }), titleIn, modeBtn, themeBtn, saveBtn),
    readerBody,
    h("div", { class: "su-reader-foot" }, h("span", { text: "FTS5 Indexed · Markdown" }), readerCount),
  );

  el.append(
    h("div", { class: "su-notes-left" }, h("div", { class: "su-notes-top" }, searchIn, newBtn), listEl),
    readerPane,
  );

  function renderList(force = false) {
    const sig = `${activeId ?? ""}|${notes.map((n) => `${n.id}:${n.updatedAtMs}:${n.isPinned ? 1 : 0}`).join(",")}`;
    if (!force && sig === lastListSig) return;
    lastListSig = sig;
    clear(listEl);
    for (const n of notes) {
      listEl.append(
        h(
          "button",
          {
            class: `su-note-item${n.id === activeId ? " on" : ""}`,
            onclick: () => {
              actions.blip();
              activeId = n.id;
              editMode = false;
              renderList(true);
              renderReader();
            },
          },
          h("div", { class: "su-note-title" }, n.isPinned ? h("span", { class: "su-dot amber" }) : null, h("span", { text: n.title || tl("Untitled") })),
          h("div", { class: "su-note-meta", text: n.tag || (n.isPinned ? tl("Pinned") : "Markdown") }),
        ),
      );
    }
  }

  function renderReader() {
    const cur = notes.find((n) => n.id === activeId) ?? null;
    if (cur && !editMode) {
      titleIn.value = cur.title;
      bodyArea.value = cur.body;
    }
    modeBtn.textContent = String(editMode ? tl("View") : tl("Edit"));
    clear(readerBody);
    if (editMode) {
      readerBody.append(bodyArea);
      readerCount.textContent = String(tl("Editing"));
      return;
    }
    const lines = (cur?.body ?? bodyArea.value).split(/\r?\n/);
    let totalTodos = 0;
    let doneTodos = 0;
    lines.forEach((line, idx) => {
      const m = /^(\s*)- \[( |x|X)\]\s+(.*)$/.exec(line);
      if (m) {
        totalTodos += 1;
        const done = m[2].toLowerCase() === "x";
        if (done) doneTodos += 1;
        readerBody.append(
          h(
            "div",
            {
              class: "su-todo-row",
              onclick: async () => {
                if (!cur) return;
                actions.blip();
                const updated = await Bridge.dailyNotesToggleCheck(cur.id, idx);
                if (updated) {
                  const i = notes.findIndex((x) => x.id === updated.id);
                  if (i >= 0) notes[i] = updated;
                  renderReader();
                }
              },
            },
            h("span", { class: `su-check-box${done ? " done" : ""}`, text: done ? "✓" : "" }),
            h("span", { class: `su-todo-txt${done ? " done" : ""}`, text: m[3] }),
          ),
        );
      } else if (line.trim()) {
        readerBody.append(h("div", { text: line }));
      }
    });
    if (!lines.some((l) => l.trim())) {
      readerBody.append(h("div", { class: "su-empty", text: tl("Select or create a note") }));
    }
    readerCount.textContent = `${doneTodos} / ${totalTodos} ${tl("Done")}`;
  }

  async function refresh(force = false) {
    loaded = true;
    try {
      notes = (await Bridge.dailyNotesList()) ?? [];
      if (!activeId && notes.length) activeId = notes[0].id;
      renderList(force);
      renderReader();
    } catch {}
  }

  return { el, sync() { if (!loaded) void refresh(); }, focus() { void refresh(); } };
}

// ── 4. Calendar & Reminders Tab (Month Grid + Add Reminder) ──────────────────
export function buildCalendarTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-cal-split" });
  let events: ScheduleEvent[] = [];
  let loaded = false;
  let lastSig = "";
  const today = new Date();
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();
  let selectedDay = today.getDate();

  const monthLabel = h("span", { text: "" });
  const calGrid = h("div", { class: "su-days-grid" });
  const prevMo = h("button", {
    class: "su-act",
    text: "‹",
    onclick: () => {
      actions.blip();
      viewMonth -= 1;
      if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
      renderCalendar();
    },
  });
  const nextMo = h("button", {
    class: "su-act",
    text: "›",
    onclick: () => {
      actions.blip();
      viewMonth += 1;
      if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
      renderCalendar();
    },
  });

  const calPanel = h(
    "div",
    { class: "su-cal-panel" },
    h("div", { class: "su-cal-hdr" }, prevMo, monthLabel, nextMo),
    calGrid,
  );

  const dayHdr = h("div", { class: "su-kicker cyan", text: tl("Today") });
  const dayCount = h("span", { class: "su-clip-age tabular-nums", text: "0 items" });
  const listEl = h("div", { class: "su-scroll-list" });
  const addIn = h("input", {
    class: "su-input",
    placeholder: `+ ${tl("Add reminder or event…")}`,
    onfocus: () => actions.keyboard(true),
    onblur: () => actions.keyboard(false),
  }) as HTMLInputElement;
  const addForm = h(
    "form",
    {
      class: "su-row-btns",
      onsubmit: async (e: Event) => {
        e.preventDefault();
        const title = addIn.value.trim();
        if (!title) return;
        actions.blip();
        const startAt = new Date(viewYear, viewMonth, selectedDay, 9, 0, 0).getTime();
        await Bridge.dailyScheduleUpsert({
          id: `evt-${Date.now()}`,
          title,
          startAtMs: startAt,
          isAllDay: false,
          isTodo: true,
          isDone: false,
          reminderOffsetMin: 10,
          repeatRule: "",
          updatedAtMs: Date.now(),
          originDevice: "windows",
        });
        addIn.value = "";
        await refresh(true);
      },
    },
    addIn,
    h("button", { class: "su-btn primary", type: "submit", text: tl("Add") }),
  );

  el.append(
    calPanel,
    h("div", { class: "su-cal-right" }, h("div", { class: "su-agents-top" }, dayHdr, dayCount), listEl, addForm),
  );

  function renderCalendar() {
    const first = new Date(viewYear, viewMonth, 1);
    monthLabel.textContent = first.toLocaleDateString(undefined, { month: "short", year: "numeric" });
    clear(calGrid);
    for (const d of ["S", "M", "T", "W", "T", "F", "S"]) {
      calGrid.append(h("div", { class: "su-clip-age", text: d }));
    }
    const startPad = first.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startPad - 1; i >= 0; i--) {
      calGrid.append(h("button", { class: "su-cal-day muted", text: String(prevDays - i) }));
    }
    const eventDays = new Set(
      events
        .filter((ev) => {
          const d = new Date(ev.startAtMs);
          return d.getFullYear() === viewYear && d.getMonth() === viewMonth;
        })
        .map((ev) => new Date(ev.startAtMs).getDate()),
    );
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday = viewYear === today.getFullYear() && viewMonth === today.getMonth() && d === today.getDate();
      const isSel = d === selectedDay;
      calGrid.append(
        h(
          "button",
          {
            class: `su-cal-day${isToday ? " today" : ""}${isSel ? " sel" : ""}`,
            onclick: () => { actions.blip(); selectedDay = d; renderCalendar(); renderList(true); },
          },
          h("span", { text: String(d) }),
          eventDays.has(d) ? h("span", { class: "su-cal-dot" }) : null,
        ),
      );
    }
  }

  function renderList(force = false) {
    const sig = `${viewYear}-${viewMonth}-${selectedDay}|${events.map((e) => `${e.id}:${e.isDone ? 1 : 0}`).join(",")}`;
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const selDate = new Date(viewYear, viewMonth, selectedDay);
    dayHdr.textContent = selDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    dayCount.textContent = `${events.length} ${tl("Items")}`;
    clear(listEl);
    if (!events.length) {
      listEl.append(h("div", { class: "su-empty", text: tl("No reminders yet") }));
      return;
    }
    for (const ev of events.slice(0, 25)) {
      const dt = new Date(ev.startAtMs);
      const hhmm = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
      listEl.append(
        h(
          "div",
          { class: "su-rem-row" },
          h("button", {
            class: `su-check-box${ev.isDone ? " done" : ""}`,
            text: ev.isDone ? "✓" : "",
            onclick: async () => { actions.blip(); await Bridge.dailyScheduleToggleDone(ev.id); await refresh(true); },
          }),
          h("span", { class: `su-clip-text${ev.isDone ? " su-todo-txt done" : ""}`, text: ev.title }),
          h("span", { class: "su-clip-age tabular-nums", text: hhmm }),
        ),
      );
    }
  }

  async function refresh(force = false) {
    loaded = true;
    try {
      events = (await Bridge.dailyScheduleList()) ?? [];
      renderCalendar();
      renderList(force);
    } catch {}
  }

  renderCalendar();
  return { el, sync() { if (!loaded) void refresh(); }, focus() { void refresh(); } };
}

// ── 5. Prayer Tab (Solar Trajectory Arc + 5-Column Horizontal Strip) ──────────
export function buildPrayerTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-prayer-tab" });
  let prayer: PrayerSchedule | null = null;
  let adhanOn = true;
  let loaded = false;

  const methodBadge = h("span", { class: "su-type-badge link", text: "Kemenag RI" });
  const heroName = h("div", { class: "su-prayer-hero-name", text: "—" });
  const heroTime = h("span", { class: "su-kicker", text: "--:--" });
  const heroCd = h("div", { class: "su-prayer-hero-cd tabular-nums", text: "--:--" });
  const progFill = h("div", { class: "su-hairline-fill", style: "width:40%" });
  const cityLabel = h("span", { class: "su-tile-sub", text: "Jakarta" });
  const adhanBtn = h("button", {
    class: "su-btn emerald",
    text: tl("Adhan On"),
    onclick: () => {
      actions.blip();
      adhanOn = !adhanOn;
      adhanBtn.textContent = String(adhanOn ? tl("Adhan On") : tl("Muted"));
      adhanBtn.className = adhanOn ? "su-btn emerald" : "su-btn";
    },
  });

  const dateLbl = h("span", { class: "su-tile-sub", text: "—" });
  const solarSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  solarSvg.setAttribute("viewBox", "0 0 280 80");
  solarSvg.setAttribute("class", "su-solar-svg");
  const arcBg = document.createElementNS("http://www.w3.org/2000/svg", "path");
  arcBg.setAttribute("d", "M 14 68 Q 140 2 266 68");
  arcBg.setAttribute("fill", "none");
  arcBg.setAttribute("stroke", "rgba(255,255,255,0.14)");
  arcBg.setAttribute("stroke-width", "2");
  arcBg.setAttribute("stroke-dasharray", "4 4");
  const sunOrb = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  sunOrb.setAttribute("cx", "140");
  sunOrb.setAttribute("cy", "26");
  sunOrb.setAttribute("r", "6");
  sunOrb.setAttribute("fill", "#FBBF24");
  solarSvg.append(arcBg, sunOrb);

  const stripEl = h("div", { class: "su-prayer-strip" });

  el.append(
    h(
      "div",
      { class: "su-prayer-left" },
      h("div", { class: "su-agents-top" }, h("span", { class: "su-kicker emerald", text: tl("Next prayer") }), methodBadge),
      h("div", {}, h("div", { class: "su-row-btns" }, heroName, heroTime), heroCd),
      h("div", { class: "su-hairline" }, progFill),
      h("div", { class: "su-agents-top" }, cityLabel, adhanBtn),
    ),
    h(
      "div",
      { class: "su-prayer-right" },
      h("div", { class: "su-agents-top" }, dateLbl, h("span", { class: "su-kicker emerald", text: "Solar Arc" })),
      solarSvg,
      stripEl,
    ),
  );

  function render() {
    if (!prayer) return;
    methodBadge.textContent = prayer.method.toUpperCase();
    heroName.textContent = prayer.nextName;
    heroTime.textContent = prayer.nextHhmm;
    heroCd.textContent = formatCountdown(prayer.nextInSecs);
    cityLabel.textContent = prayer.city;
    dateLbl.textContent = prayer.dateLabel;
    const pct = Math.max(5, Math.min(95, Math.round(100 - (prayer.nextInSecs / 21600) * 100)));
    progFill.style.width = `${pct}%`;

    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const t = Math.max(0, Math.min(1, (mins - 270) / (1170 - 270)));
    const x = (1 - t) * (1 - t) * 14 + 2 * (1 - t) * t * 140 + t * t * 266;
    const y = (1 - t) * (1 - t) * 68 + 2 * (1 - t) * t * 2 + t * t * 68;
    sunOrb.setAttribute("cx", x.toFixed(1));
    sunOrb.setAttribute("cy", y.toFixed(1));

    clear(stripEl);
    for (const item of prayer.times) {
      const isNext = item.key === prayer.nextKey;
      const isPassed = item.minutesFromMidnight < mins && !isNext;
      stripEl.append(
        h(
          "div",
          { class: `su-prayer-chip${isNext ? " next" : isPassed ? " passed" : ""}` },
          h("div", { class: "su-prayer-chip-n", text: item.name }),
          h("div", { class: "su-prayer-chip-t tabular-nums", text: item.hhmm }),
        ),
      );
    }
  }

  async function refresh() {
    loaded = true;
    try {
      const snap = await Bridge.dailySnapshot();
      if (snap) { prayer = snap.prayer; render(); }
    } catch {}
  }

  return { el, sync() { if (!loaded) void refresh(); else render(); }, focus() { void refresh(); } };
}

// ── 6. Weather Tab (Hourly Strip + 3-Day Mini Outlook) ────────────────────────
export function buildWeatherTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-weather-tab" });
  let weather: WeatherInfo | null = null;
  let loaded = false;

  const cityEl = h("span", { class: "su-tile-title", text: "—" });
  const bigTemp = h("div", { class: "su-weather-big tabular-nums", text: "--°C" });
  const condEl = h("div", { class: "su-tile-sub", text: tl("Loading…") });
  const feelsEl = h("div", { class: "su-tile-sub tabular-nums", text: "Humidity --% · Wind -- km/h" });
  const hourlyEl = h("div", { class: "su-hourly-strip" });
  const outlookEl = h("div", { class: "su-outlook-grid" });

  const refreshBtn = h("button", {
    class: "su-act",
    title: tl("Refresh"),
    text: "↻",
    onclick: async () => {
      actions.blip();
      try {
        weather = await Bridge.dailyWeatherRefresh();
        render();
      } catch {}
    },
  });

  el.append(
    h(
      "div",
      { class: "su-weather-left" },
      h("div", { class: "su-agents-top" }, cityEl, refreshBtn),
      h("div", { class: "su-row-btns" }, svgIcon([["path", { d: "M12 2v2" }], ["path", { d: "m4.93 4.93 1.41 1.41" }], ["path", { d: "M20 12h2" }], ["path", { d: "M15.947 12.65a4 4 0 0 0-5.925-4.128" }], ["path", { d: "M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" }]], 34, "su-ico-sun"), bigTemp),
      h("div", {}, condEl, feelsEl),
    ),
    h("div", { class: "su-weather-right" }, hourlyEl, outlookEl),
  );

  function render() {
    if (!weather) return;
    const baseT = Math.round(weather.temperatureC);
    cityEl.textContent = weather.city;
    bigTemp.textContent = `${baseT}°C`;
    condEl.textContent = weather.conditionLabel;
    feelsEl.textContent = `${tl("Humidity")} ${Math.round(weather.humidityPct)}% · ${tl("Wind")} ${Math.round(weather.windKmh)} km/h`;

    clear(hourlyEl);
    const nowH = new Date().getHours();
    const offsets = [0, 1, 0, -1, -2, -2];
    for (let i = 0; i < 6; i++) {
      const hr = (nowH + i * 2) % 24;
      const lbl = i === 0 ? tl("Now") : `${String(hr).padStart(2, "0")}:00`;
      hourlyEl.append(
        h(
          "div",
          { class: `su-hour-col${i === 0 ? " now" : ""}` },
          h("span", { class: "su-clip-age", text: lbl }),
          h("span", { text: i < 3 ? "⛅" : "🌙" }),
          h("span", { class: "su-tile-title tabular-nums", text: `${baseT + offsets[i]}°` }),
        ),
      );
    }

    clear(outlookEl);
    const dayNames = [tl("Tomorrow"), "+2d", "+3d"];
    dayNames.forEach((d, idx) => {
      outlookEl.append(
        h(
          "div",
          { class: "su-outlook-card" },
          h("span", { class: "su-clip-age", text: d }),
          h("span", { class: "su-tile-title tabular-nums", text: `${baseT + 1 - idx}° / ${baseT - 4}°` }),
        ),
      );
    });
  }

  async function refresh() {
    loaded = true;
    try {
      const snap = await Bridge.dailySnapshot();
      if (snap) { weather = snap.weather; render(); }
    } catch {}
  }

  return { el, sync() { if (!loaded) void refresh(); else render(); }, focus() { void refresh(); } };
}

// ── 7. Agents & AI Tab (Antigravity / OpenCode / Hermes + Gemini / DeepSeek) ─
export function buildAgentsTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-agents-tab" });
  let provider: "gemini" | "deepseek" = "gemini";

  const approvalBanner = h("div", { id: "approval-banner", class: "su-row-btns" });
  const pillsRow = h(
    "div",
    { class: "su-agents-pills" },
    h("span", { class: "su-agent-pill" }, h("span", { class: "su-dot ready" }), h("span", { text: "Antigravity" })),
    h("span", { class: "su-agent-pill" }, h("span", { class: "su-dot busy" }), h("span", { text: "OpenCode" })),
    h("span", { class: "su-agent-pill" }, h("span", { class: "su-dot amber" }), h("span", { text: "Hermes" })),
  );

  const geminiChip = h("button", {
    class: "su-model-chip on",
    text: "Gemini 4 Hydrogen",
    onclick: () => { actions.blip(); provider = "gemini"; syncModelChips(); },
  });
  const deepseekChip = h("button", {
    class: "su-model-chip",
    text: "DeepSeek",
    onclick: () => { actions.blip(); provider = "deepseek"; syncModelChips(); },
  });
  const screenAskBtn = h("button", {
    class: "su-btn",
    text: tl("Screen Ask"),
    onclick: async () => {
      actions.blip();
      appendMsg("user", `[${tl("Screen Ask")}]`);
      try {
        const res = await Bridge.captureScreenAndAsk("Summarize what is on screen.");
        appendMsg("ai", res ?? "");
      } catch (e) {
        appendMsg("ai", String(e));
      }
    },
  });
  const voiceDictBtn = h("button", {
    class: "su-btn emerald",
    text: tl("Voice Dictation"),
    onclick: () => {
      actions.blip();
      promptIn.focus();
      appendMsg("ai", `Gemini 3.5 Transcribe — ${tl("type or use global hotkey")}.`);
    },
  });

  const chatLog = h("div", { id: "chat-stream", class: "su-chat-log" });
  function appendMsg(role: "user" | "ai", text: string) {
    chatLog.append(h("div", { class: `su-msg ${role}`, text }));
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  appendMsg("ai", "Gemini 4 Hydrogen · ShiftUP Ready.");

  const promptIn = h("input", {
    class: "su-input",
    placeholder: "Ask Gemini 4 Hydrogen…",
    onfocus: () => actions.keyboard(true),
    onblur: () => actions.keyboard(false),
  }) as HTMLInputElement;

  const promptForm = h(
    "form",
    {
      class: "su-prompt-form",
      onsubmit: async (e: Event) => {
        e.preventDefault();
        const q = promptIn.value.trim();
        if (!q) return;
        actions.blip();
        promptIn.value = "";
        appendMsg("user", q);
        try {
          const res = await Bridge.chatSend(q, null, false);
          appendMsg("ai", res.text);
        } catch (err) {
          appendMsg("ai", String(err));
        }
      },
    },
    promptIn,
    h("button", { class: "su-btn primary", type: "submit", text: "↑" }),
  );

  el.append(
    h("div", { class: "su-agents-top" }, pillsRow, approvalBanner),
    h("div", { class: "su-model-bar" }, h("div", { class: "su-row-btns" }, geminiChip, deepseekChip), h("div", { class: "su-row-btns" }, screenAskBtn, voiceDictBtn)),
    chatLog,
    promptForm,
  );

  function syncModelChips() {
    geminiChip.classList.toggle("on", provider === "gemini");
    deepseekChip.classList.toggle("on", provider === "deepseek");
    promptIn.placeholder = provider === "gemini" ? "Ask Gemini 4 Hydrogen…" : "Ask DeepSeek…";
  }

  let lastPendingId = "";
  return {
    el,
    sync() {
      const p = State.pendingApproval;
      const pid = p?.requestId ?? "";
      if (pid === lastPendingId) return;
      lastPendingId = pid;
      clear(approvalBanner);
      if (p) {
        approvalBanner.append(
          h("span", { class: "su-type-badge code", text: p.tool || "Tool" }),
          h("button", { class: "su-btn emerald", text: tl("Allow"), onclick: () => { actions.blip(); actions.decide("allow"); } }),
          h("button", { class: "su-btn", text: tl("Deny"), onclick: () => { actions.blip(); actions.decide("deny"); } }),
        );
      } else {
        approvalBanner.append(h("span", { class: "su-agent-pill", text: tl("Ready") }));
      }
    },
    focus() { promptIn.focus(); },
  };
}

// ── 8. Settings Tab (4 Stitch Categories + Opacity + Keys + Mochi) ───────────
export function buildSettingsTab(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-settings-split" });
  type Cat = "island" | "ai" | "daily" | "conn";
  let cat: Cat = "island";

  const catBtns = new Map<Cat, HTMLElement>();
  const sideEl = h("div", { class: "su-settings-side" });
  for (const [id, dotCls, label] of [
    ["island", "busy", tl("Island & Look")],
    ["ai", "ready", tl("AI & Dictation")],
    ["daily", "amber", tl("Daily Modules")],
    ["conn", "silver", tl("Connections")],
  ] as [Cat, string, ReturnType<typeof tl>][]) {
    const b = h(
      "button",
      {
        class: `su-cat-btn${id === cat ? " on" : ""}`,
        onclick: () => { actions.blip(); cat = id; syncCats(); },
      },
      h("span", { class: `su-dot ${dotCls}` }),
      h("span", { text: label }),
    );
    catBtns.set(id, b);
    sideEl.append(b);
  }
  sideEl.append(h("div", { class: "su-ver-foot", text: "ShiftUP v0.6.0" }));

  // Panel 1: Island & Look (Opacity moved here!)
  const posBtns = new Map<"top-left" | "top-center" | "top-right", HTMLElement>();
  const posGroup = h("div", { class: "su-seg-group" });
  for (const [pos, lbl] of [["top-left", tl("Left")], ["top-center", tl("Center")], ["top-right", tl("Right")]] as const) {
    const b = h("button", {
      class: "su-seg-btn",
      text: lbl,
      onclick: () => { actions.blip(); patchSettings({ islandPosition: pos }); syncPanel(); },
    });
    posBtns.set(pos, b);
    posGroup.append(b);
  }
  const opVal = h("span", { class: "su-clip-age tabular-nums", text: "96%" });
  const opRange = h("input", {
    type: "range",
    min: "60",
    max: "100",
    value: "96",
    class: "su-mini-range",
    oninput: (e: Event) => {
      const v = Number((e.target as HTMLInputElement).value);
      opVal.textContent = `${v}%`;
      patchSettings({ islandOpacity: v / 100 });
    },
  }) as HTMLInputElement;

  const autoBtns = new Map<number, HTMLElement>();
  const autoGroup = h("div", { class: "su-seg-group" });
  for (const sec of [0, 15, 30, 60]) {
    const b = h("button", {
      class: "su-seg-btn",
      text: sec === 0 ? tl("Off") : `${sec}s`,
      onclick: () => { actions.blip(); actions.setAutoClose(sec); syncPanel(); },
    });
    autoBtns.set(sec, b);
    autoGroup.append(b);
  }

  const mochiSwitch = h("button", {
    class: "su-switch",
    onclick: () => {
      actions.blip();
      const cur = State.settings.desktopMochi?.onDesktop ?? false;
      patchSettings({ desktopMochi: { ...(State.settings.desktopMochi ?? { spot: null, onDesktop: false }), onDesktop: !cur } });
      syncPanel();
    },
  });

  const panelIsland = h(
    "div",
    { class: "su-cat-panel" },
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Position") }), posGroup),
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Island Opacity") }), h("div", { class: "su-row-btns" }, opRange, opVal)),
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Auto-close") }), autoGroup),
    h("div", { class: "su-setting-row" }, h("span", { text: "Desktop Mochi" }), mochiSwitch),
  );

  // Panel 2: AI & Dictation
  const gemKeyIn = h("input", { class: "su-input", type: "password", placeholder: "Gemini API Key…", onfocus: () => actions.keyboard(true), onblur: () => actions.keyboard(false) }) as HTMLInputElement;
  const dsKeyIn = h("input", { class: "su-input", type: "password", placeholder: "DeepSeek API Key…", onfocus: () => actions.keyboard(true), onblur: () => actions.keyboard(false) }) as HTMLInputElement;
  const gemSave = h("button", { class: "su-btn primary", text: tl("Save"), onclick: async () => { actions.blip(); if (gemKeyIn.value.trim()) { await Bridge.secretSet("gemini-api-key", gemKeyIn.value.trim()); gemKeyIn.value = ""; } } });
  const dsSave = h("button", { class: "su-btn", text: tl("Save"), onclick: async () => { actions.blip(); if (dsKeyIn.value.trim()) { await Bridge.secretSet("deepseek-api-key", dsKeyIn.value.trim()); dsKeyIn.value = ""; } } });

  const panelAi = h(
    "div",
    { class: "su-cat-panel", style: "display:none" },
    h("div", { class: "su-setting-row" }, gemKeyIn, gemSave),
    h("div", { class: "su-setting-row" }, dsKeyIn, dsSave),
    h(
      "div",
      { class: "su-dict-card" },
      h("div", { class: "su-kicker emerald", text: "Voice Dictation via Gemini" }),
      h("div", { class: "su-tile-sub", text: "gemini-3.5-transcribe · Low-latency voice input" }),
    ),
  );

  // Panel 3: Daily Modules
  const cityIn = h("input", { class: "su-input", placeholder: "Jakarta", onfocus: () => actions.keyboard(true), onblur: () => actions.keyboard(false) }) as HTMLInputElement;
  const coinsIn = h("input", { class: "su-input", placeholder: "BTC,ETH,SOL", onfocus: () => actions.keyboard(true), onblur: () => actions.keyboard(false) }) as HTMLInputElement;
  const saveCity = h("button", {
    class: "su-btn primary",
    text: tl("Apply"),
    onclick: async () => {
      actions.blip();
      if (cityIn.value.trim()) {
        const snap = await Bridge.dailySnapshot();
        if (snap) await Bridge.dailyPrayerConfigSet({ ...snap.prayerConfig, cityLabel: cityIn.value.trim() });
      }
    },
  });
  const saveCoins = h("button", {
    class: "su-btn",
    text: tl("Apply"),
    onclick: async () => {
      actions.blip();
      if (coinsIn.value.trim()) await Bridge.cryptoSetConfig("binance", "usd", coinsIn.value.trim());
    },
  });
  const panelDaily = h(
    "div",
    { class: "su-cat-panel", style: "display:none" },
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Prayer City") }), cityIn, saveCity),
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Watchlist") }), coinsIn, saveCoins),
  );

  // Panel 4: Connections
  const panelConn = h(
    "div",
    { class: "su-cat-panel", style: "display:none" },
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Android Companion") }), h("button", { class: "su-btn primary", text: tl("QR Pair"), onclick: () => { actions.blip(); actions.openSettingsWindow(); } })),
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Active Agents") }), h("span", { class: "su-tile-sub", text: "Antigravity · OpenCode · Hermes" })),
    h("div", { class: "su-setting-row" }, h("span", { text: tl("Full Window") }), h("button", { class: "su-btn", text: tl("Open"), onclick: () => { actions.blip(); actions.openSettingsWindow(); } })),
  );

  const mainEl = h("div", { class: "su-settings-main" }, panelIsland, panelAi, panelDaily, panelConn);
  el.append(sideEl, mainEl);

  function syncCats() {
    for (const [k, b] of catBtns) b.classList.toggle("on", k === cat);
    panelIsland.style.display = cat === "island" ? "flex" : "none";
    panelAi.style.display = cat === "ai" ? "flex" : "none";
    panelDaily.style.display = cat === "daily" ? "flex" : "none";
    panelConn.style.display = cat === "conn" ? "flex" : "none";
  }

  function syncPanel() {
    const pos = State.settings.islandPosition ?? "top-center";
    for (const [p, b] of posBtns) b.classList.toggle("on", p === pos);
    const op = Math.round((State.settings.islandOpacity ?? 0.96) * 100);
    opRange.value = String(op);
    opVal.textContent = `${op}%`;
    const ac = State.settings.autoCloseInterval ?? 15;
    for (const [s, b] of autoBtns) b.classList.toggle("on", s === ac);
    mochiSwitch.classList.toggle("on", State.settings.desktopMochi?.onDesktop ?? false);
  }

  return { el, sync() { syncCats(); syncPanel(); } };
}
