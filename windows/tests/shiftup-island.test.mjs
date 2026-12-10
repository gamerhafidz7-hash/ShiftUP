// ShiftUP 10-tab Dynamic Island DOM & interaction verification tests.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { calls, internals, sent } from "./tauri.mjs";
import { installFakeDom } from "./fakedom.mjs";
import { buildHeader } from "../src/views/views.ts";
import { buildHome } from "../src/views/home.ts";
import { buildClipboard } from "../src/views/clipboard.ts";
import {
  buildAgentsTab,
  buildCalendarTab,
  buildClockTab,
  buildMusicTab,
  buildNotesTab,
  buildPrayerTab,
  buildSettingsTab,
  buildWeatherTab,
} from "../src/views/shiftup-tabs.ts";
import { DEFAULT_SETTINGS, State } from "../src/core/state.ts";
import { setLanguage } from "../src/i18n/i18n.ts";

installFakeDom();

const SAMPLE_SNAPSHOT = {
  prayer: {
    dateLabel: "Thu, Dec 3",
    city: "Jakarta",
    method: "kemenag",
    times: [
      { key: "subuh", name: "Subuh", hhmm: "04:08", minutesFromMidnight: 248 },
      { key: "dzuhur", name: "Dzuhur", hhmm: "11:48", minutesFromMidnight: 708 },
      { key: "ashar", name: "Ashar", hhmm: "15:10", minutesFromMidnight: 910 },
      { key: "maghrib", name: "Maghrib", hhmm: "17:58", minutesFromMidnight: 1078 },
      { key: "isya", name: "Isya", hhmm: "19:12", minutesFromMidnight: 1152 },
    ],
    nextKey: "dzuhur",
    nextName: "Dzuhur",
    nextHhmm: "11:48",
    nextInSecs: 7200,
  },
  prayerConfig: {
    latitude: -6.2,
    longitude: 106.8,
    cityLabel: "Jakarta",
    method: "kemenag",
    tzOffsetMin: 420,
    ikhtiyatMin: 2,
    notifyBeforeMin: 10,
  },
  weather: {
    temperatureC: 29,
    humidityPct: 68,
    windKmh: 12,
    weatherCode: 2,
    conditionLabel: "Partly Cloudy",
    iconKey: "partly-cloudy",
    city: "Jakarta",
    fetchedAtMs: Date.now(),
  },
  pcStats: {
    cpuPct: 24,
    ramUsedGb: 8.4,
    ramTotalGb: 16,
    ramPct: 52,
    diskCFreeGb: 120,
    diskCTotalGb: 256,
  },
  ytmusic: {
    running: true,
    title: "Midnight City",
    artist: "M83",
    album: "Hurry Up",
    playing: true,
    position: 45,
    positionAt: Date.now(),
    duration: 240,
    sourceApp: "YouTube Music",
  },
  pinnedNotes: [],
  upcomingSchedule: [],
};

const handlers = new Map();
function respond(cmd, fn) { handlers.set(cmd, fn); }
const origInvoke = internals.invoke;
internals.invoke = async (cmd, args) => {
  const res = await origInvoke(cmd, args);
  const fn = handlers.get(cmd);
  return fn ? fn(args) : res;
};

function setupMockBridge() {
  respond("daily_snapshot", () => SAMPLE_SNAPSHOT);
  respond("daily_master_volume_get", () => 72);
  respond("daily_master_volume_set", () => true);
  respond("daily_brightness_get", () => 80);
  respond("daily_brightness_set", () => true);
  respond("daily_ytmusic_state", () => SAMPLE_SNAPSHOT.ytmusic);
  respond("daily_ytmusic_control", () => true);
  respond("daily_clipboard_list", () => [
    {
      id: "c1",
      contentHash: "h1",
      preview: "const x = 42;",
      fullText: "const x = 42;",
      contentType: "code",
      isPinned: true,
      sourceDevice: "windows",
      createdAtMs: Date.now() - 60_000,
    },
    {
      id: "c2",
      contentHash: "h2",
      preview: "https://shiftup.dev",
      fullText: "https://shiftup.dev",
      contentType: "link",
      isPinned: false,
      sourceDevice: "windows",
      createdAtMs: Date.now() - 120_000,
    },
  ]);
  respond("daily_clipboard_copy", () => true);
  respond("daily_clipboard_pin", () => true);
  respond("daily_notes_list", () => [
    {
      id: "n1",
      title: "Sprint Goals",
      body: "- [ ] Ship UI\n- [x] Fix brightness",
      isPinned: true,
      tag: "work",
      color: "",
      updatedAtMs: Date.now(),
      originDevice: "windows",
    },
  ]);
  respond("daily_schedule_list", () => []);
  respond("daily_schedule_upsert", ({ event }) => event);
  respond("chat_send", () => ({ text: "Hydrogen reply" }));
  respond("save_settings", () => undefined);
}

function makeActions() {
  const decided = [];
  let autoClose = 15;
  let openedSettings = false;
  const actions = {
    setView(v) { State.view = v; },
    cancelDrop() {},
    collapse() {},
    foldApproval() {},
    setFocus() {},
    openTerminal() {},
    openTarget() {},
    openUrl() {},
    decide(d) { decided.push(d); },
    answer() {},
    answerInTerminal() {},
    toggleSound() {},
    setVolume() {},
    setAutoClose(s) { autoClose = s; State.settings.autoCloseInterval = s; },
    openSettingsWindow() { openedSettings = true; },
    blip() {},
    chooseOutfit() {},
    previewOutfit() {},
    keyboard() {},
    holdOpen() {},
    launched() {},
    _meta: () => ({ decided, autoClose, openedSettings }),
  };
  return actions;
}

function findAll(root, pred) {
  const out = [];
  function walk(node) {
    if (pred(node)) out.push(node);
    for (const c of node.children ?? []) walk(c);
  }
  walk(root);
  return out;
}

beforeEach(() => {
  setLanguage("en");
  calls.length = 0;
  State.view = "home";
  State.tasks = [];
  State.pendingApproval = null;
  State.settings = { ...DEFAULT_SETTINGS };
  setupMockBridge();
});

test("all 10 ShiftUP views carry .view and .su-view and header switches strictly one .view.on", () => {
  const actions = makeActions();
  const header = buildHeader(actions);
  const views = {
    home: buildHome(actions),
    music: buildMusicTab(actions),
    clock: buildClockTab(actions),
    clipboard: buildClipboard(actions),
    notes: buildNotesTab(actions),
    calendar: buildCalendarTab(actions),
    prayer: buildPrayerTab(actions),
    weather: buildWeatherTab(actions),
    agents: buildAgentsTab(actions),
    settings: buildSettingsTab(actions),
  };

  for (const [name, host] of Object.entries(views)) {
    assert.ok(host.el.classList.contains("view"), `${name} must have .view`);
    assert.ok(host.el.classList.contains("su-view"), `${name} must have .su-view`);
  }

  function syncAll() {
    header.sync();
    for (const [name, host] of Object.entries(views)) {
      host.el.classList.toggle("on", State.view === name);
      host.sync();
    }
  }

  syncAll();
  const tabButtons = findAll(header.el, (n) => n.classList?.contains("su-tab-pill"));
  assert.equal(tabButtons.length, 10);

  for (const btn of tabButtons) {
    btn.fire("click");
    syncAll();
    const active = Object.entries(views).filter(([, h]) => h.el.classList.contains("on"));
    assert.equal(active.length, 1, `strictly 1 view active after clicking ${btn.getAttribute("data-tab")}`);
    assert.equal(active[0][0], btn.getAttribute("data-tab"));
  }
});

test("Home sliders, Focus toggle, and Quick Actions work without mid-click DOM loss", async () => {
  const actions = makeActions();
  const home = buildHome(actions);
  home.sync();
  await new Promise((r) => setTimeout(r, 10));

  const sliders = findAll(home.el, (n) => n.tagName === "INPUT" && n.getAttribute("type") === "range");
  assert.equal(sliders.length, 2, "Home has Volume and Brightness sliders");

  sliders[0].value = "44";
  for (const fn of sliders[0].listeners.get("input") ?? []) fn({ target: sliders[0] });
  sliders[1].value = "65";
  for (const fn of sliders[1].listeners.get("input") ?? []) fn({ target: sliders[1] });

  assert.ok(sent("daily_master_volume_set").some((a) => a.percent === 44));
  assert.ok(sent("daily_brightness_set").some((a) => a.percent === 65));

  const qaBtns = findAll(home.el, (n) => n.classList?.contains("su-qa-btn"));
  assert.equal(qaBtns.length, 4);
  qaBtns[2].fire("click"); // Focus toggle
  assert.ok(qaBtns[2].classList.contains("active-emerald"));
  qaBtns[3].fire("click"); // Clipboard switch
  assert.equal(State.view, "clipboard");
});

test("Clock sub-tabs, presets, Clipboard filters, Notes reader, Agents, and Settings are interactive", async () => {
  const actions = makeActions();

  const clock = buildClockTab(actions);
  clock.sync();
  const subTabs = findAll(clock.el, (n) => n.classList?.contains("su-sub-tab"));
  assert.equal(subTabs.length, 4);
  subTabs[1].fire("click");
  assert.ok(subTabs[1].classList.contains("on"));
  const presets = findAll(clock.el, (n) => n.classList?.contains("su-preset-chip"));
  presets[3].fire("click"); // 25m
  assert.ok(subTabs[0].classList.contains("on"), "preset switches back to timer");

  const clip = buildClipboard(actions);
  clip.sync();
  await new Promise((r) => setTimeout(r, 10));
  const copyBtns = findAll(clip.el, (n) => n.classList?.contains("su-copy-pill"));
  assert.equal(copyBtns.length, 2);
  copyBtns[0].fire("click");
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(sent("daily_clipboard_copy").length >= 1);

  const notes = buildNotesTab(actions);
  notes.sync();
  await new Promise((r) => setTimeout(r, 10));
  const pane = findAll(notes.el, (n) => n.classList?.contains("su-reader-pane"))[0];
  const readerBtn = findAll(notes.el, (n) => n.tagName === "BUTTON" && n.textContent === "Reader")[0];
  readerBtn.fire("click");
  assert.ok(pane.classList.contains("light-mode"));

  const agents = buildAgentsTab(actions);
  agents.sync();
  const modelChips = findAll(agents.el, (n) => n.classList?.contains("su-model-chip"));
  modelChips[1].fire("click");
  assert.ok(modelChips[1].classList.contains("on"));

  const settings = buildSettingsTab(actions);
  settings.sync();
  const catBtns = findAll(settings.el, (n) => n.classList?.contains("su-cat-btn"));
  assert.equal(catBtns.length, 4);
  catBtns[1].fire("click");
  assert.ok(catBtns[1].classList.contains("on"));
  const mochiSwitch = findAll(settings.el, (n) => n.classList?.contains("su-switch"))[0];
  const beforeMochi = State.settings.desktopMochi?.onDesktop ?? false;
  mochiSwitch.fire("click");
  assert.equal(State.settings.desktopMochi?.onDesktop, !beforeMochi);
});
