// Mochi's Room — live companion workspace in the Hub window.
// Port of NotchBuddy/Sources/App/MochiRoom.swift / FlowHubRoom.swift.

import { h, clear } from "../../views/dom";
import { Bridge } from "../../core/bridge";
import { formatCountdown, type DailySnapshot } from "../../core/daily";
import { Coucoudoro, formatClock, remainingSeconds } from "../../core/coucoudoro";
import { t } from "../../i18n/i18n";
import { liveMochi } from "../hero";
import { button, card, label } from "../ui";
import type { FlowPageRenderer } from "../shell";

export const roomPage: FlowPageRenderer = async (container, ctx) => {
  container.append(
    ctx.hero("room", t("Mochi's room"), t("Live companion status, weather, prayer countdown, and focus timer.")),
  );

  const stage = h("div", { class: "room-grid" });
  const mochiCanvas = h("canvas", { class: "room-mochi-canvas" }) as HTMLCanvasElement;
  const mochiStateEl = h("div", { class: "room-badge", text: t("Resting") });
  const mochiCard = card(
    h("div", { class: "room-stage" }, mochiCanvas, mochiStateEl),
  );

  const windowBox = h("div", { class: "room-telemetry tabular-nums" });
  const pomoBox = h("div", { class: "room-pomo tabular-nums" });
  const sideCol = h("div", { class: "room-col" }, card(label(t("Window")), windowBox), card(label(t("Focus timer")), pomoBox));

  stage.append(mochiCard, sideCol);
  container.append(stage);

  let snap: DailySnapshot | null = null;
  let active = true;

  function renderTelemetry() {
    clear(windowBox);
    if (!snap) {
      windowBox.append(h("div", { class: "detail", text: t("Loading…") }));
      return;
    }
    const weatherText = snap.weather
      ? `${Math.round(snap.weather.temperatureC)}°C · ${snap.weather.conditionLabel}`
      : "—";
    const prayerText = snap.prayer
      ? `${snap.prayer.nextName} (${formatCountdown(snap.prayer.nextInSecs)})`
      : "—";
    const pcText = snap.pcStats
      ? `CPU ${Math.round(snap.pcStats.cpuPct)}% · RAM ${Math.round(snap.pcStats.ramPct)}% · C: ${Math.round(snap.pcStats.diskCFreeGb)}/${Math.round(snap.pcStats.diskCTotalGb)} GB`
      : "—";

    windowBox.append(
      h("div", { class: "room-stat" }, h("span", { class: "k", text: t("Weather") }), h("span", { class: "v", text: weatherText })),
      h("div", { class: "room-stat" }, h("span", { class: "k", text: t("Prayer") }), h("span", { class: "v", text: prayerText })),
      h("div", { class: "room-stat" }, h("span", { class: "k", text: "PC" }), h("span", { class: "v", text: pcText })),
    );
  }

  function renderPomo() {
    const p = Coucoudoro.getSnapshot();
    const cfg = Coucoudoro.getConfig();
    const left = remainingSeconds(p, Date.now());
    const clock = formatClock(left !== null ? left : cfg.workSec);
    const phaseLabel =
      p.phase === "work" ? t("Focusing") : p.phase === "rest" ? t("Break") : t("Idle");

    mochiStateEl.textContent = p.phase === "work" && !p.paused ? t("Focusing") : p.phase === "rest" ? t("Break") : t("Resting");
    liveMochi(mochiCanvas, p.phase === "work" && !p.paused ? "#3B9EFF" : "#22D3EE", p.phase === "work" && !p.paused ? "working" : "idle");

    clear(pomoBox);
    pomoBox.append(
      h("div", { class: "room-pomo-head" }, h("span", { class: "room-clock", text: clock }), h("span", { class: "detail", text: phaseLabel })),
      h(
        "div",
        { class: "room-pomo-actions" },
        button(p.phase === "idle" || p.paused ? t("Start") : t("Pause"), () => Coucoudoro.toggleStartPause(), "primary", true),
        p.phase !== "idle" ? button(t("Reset"), () => Coucoudoro.stop(), "", true) : null,
      ),
    );
  }

  const unsubPomo = Coucoudoro.subscribe(renderPomo);
  renderPomo();
  renderTelemetry();

  async function refresh() {
    if (!active) return;
    const res = await Bridge.dailySnapshot();
    if (res && active) {
      snap = res;
      renderTelemetry();
    }
  }
  void refresh();
  const timer = window.setInterval(() => void refresh(), 30_000);

  ctx.onLeave = () => {
    active = false;
    window.clearInterval(timer);
    unsubPomo();
  };
};
