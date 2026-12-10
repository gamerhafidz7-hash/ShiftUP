// YouTube Music card (Windows SMTC) — shown when the integration_ytmusic pill is focused.

import { h, clear } from "./dom";
import { Bridge, onEvent } from "../core/bridge";
import type { YtMusicState } from "../core/daily";
import { tl } from "../i18n/i18n";
import type { ViewHost } from "./views";

export const YTMUSIC_ID = "integration_ytmusic";

function fmtSecs(s: number): string {
  const sec = Math.max(0, Math.floor(s));
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function buildYtMusicCard(): ViewHost {
  const el = h("div", { class: "ytm-card" });
  let state: YtMusicState | null = null;

  function render() {
    clear(el);
    if (!state || !state.running) {
      el.append(
        h("div", { class: "ytm-title", text: tl("YouTube Music") }),
        h("div", { class: "home-empty", text: tl("Nothing playing") }),
      );
      return;
    }

    const pct = state.duration > 0 ? Math.min(100, Math.max(0, (state.position / state.duration) * 100)) : 0;
    const controls = h(
      "div",
      { class: "ytm-controls" },
      h("button", { class: "ytm-btn", onclick: () => void Bridge.dailyYtMusicControl("previous"), text: "⏮" }),
      h("button", {
        class: "ytm-btn ytm-play",
        onclick: () => void Bridge.dailyYtMusicControl("playPause"),
        text: state.playing ? "⏸" : "▶",
      }),
      h("button", { class: "ytm-btn", onclick: () => void Bridge.dailyYtMusicControl("next"), text: "⏭" }),
    );

    const bar = h("div", { class: "ytm-bar" }, h("div", { class: "ytm-fill", style: `width:${pct.toFixed(1)}%` }));
    const times = h(
      "div",
      { class: "ytm-times tabular-nums" },
      h("span", { text: fmtSecs(state.position) }),
      h("span", { text: fmtSecs(state.duration) }),
    );

    el.append(
      h("div", { class: "ytm-title", text: state.title || tl("YouTube Music") }),
      h("div", { class: "ytm-artist", text: [state.artist, state.album].filter(Boolean).join(" · ") }),
      bar,
      times,
      controls,
    );
  }

  async function refresh() {
    const next = await Bridge.dailyYtMusicState();
    if (next) {
      state = next;
      render();
    }
  }

  void onEvent<YtMusicState>("daily-ytmusic", (next) => {
    state = next;
    render();
  });

  return {
    el,
    sync() {
      void refresh();
    },
  };
}
