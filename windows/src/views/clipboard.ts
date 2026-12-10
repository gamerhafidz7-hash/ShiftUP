// ShiftUP Clipboard Tab — Stitch Tactile Dark Obsidian list with type badges, pin, and Copy feedback.

import { h, clear, svgEls } from "./dom";
import { Bridge, onEvent } from "../core/bridge";
import type { ClipboardEntry } from "../core/daily";
import { tl } from "../i18n/i18n";
import type { ViewActions, ViewHost } from "./views";

type ClipFilter = "all" | "pinned" | "link" | "code";

function formatAge(ms: number): string {
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function classifyKind(item: ClipboardEntry): "code" | "link" | "text" {
  const k = (item.contentType || "").toLowerCase();
  if (k === "code" || k === "link" || k === "text") return k;
  const txt = (item.fullText || item.preview || "").trim();
  if (/^https?:\/\//i.test(txt)) return "link";
  if (/[{};=]|const |function |import |SELECT |fn /i.test(txt)) return "code";
  return "text";
}

const searchSvg = () => svgEls([["circle", { cx: "11", cy: "11", r: "8" }], ["path", { d: "m21 21-4.3-4.3" }]], 12);

export function buildClipboard(actions: ViewActions): ViewHost {
  const el = h("div", { class: "view su-view su-tab-body su-clipboard" });

  let entries: ClipboardEntry[] = [];
  let filter: ClipFilter = "all";
  let query = "";
  let loaded = false;
  let lastSig = "";

  const searchInput = h("input", {
    class: "su-search-input",
    type: "search",
    placeholder: tl("Search clipboard…"),
    onfocus: () => actions.keyboard(true),
    onblur: () => actions.keyboard(false),
    oninput: (e: Event) => {
      query = (e.target as HTMLInputElement).value.trim().toLowerCase();
      renderList();
    },
  }) as HTMLInputElement;

  const filterDefs: [ClipFilter, ReturnType<typeof tl>][] = [
    ["all", tl("All")],
    ["pinned", tl("Pinned")],
    ["link", tl("Links")],
    ["code", tl("Code")],
  ];
  const filterBtns = new Map<ClipFilter, HTMLElement>();
  const chipsRow = h("div", { class: "su-chips" });
  for (const [f, label] of filterDefs) {
    const b = h("button", {
      class: `su-filter-chip${f === filter ? " on" : ""}`,
      onclick: () => {
        actions.blip();
        filter = f;
        for (const [k, btn] of filterBtns) btn.classList.toggle("on", k === filter);
        renderList();
      },
      text: label,
    });
    filterBtns.set(f, b);
    chipsRow.append(b);
  }

  const listEl = h("div", { class: "su-scroll-list" });
  el.append(
    h("div", { class: "su-clip-bar" }, h("div", { class: "su-search-box" }, searchSvg(), searchInput), chipsRow),
    listEl,
  );

  function filteredItems(): ClipboardEntry[] {
    return entries.filter((item) => {
      const kind = classifyKind(item);
      if (filter === "pinned" && !item.isPinned) return false;
      if (filter === "link" && kind !== "link") return false;
      if (filter === "code" && kind !== "code") return false;
      if (query && !item.preview.toLowerCase().includes(query) && !item.fullText.toLowerCase().includes(query)) return false;
      return true;
    });
  }

  function renderList(force = false) {
    const items = filteredItems();
    const sig = `${filter}|${query}|${items.map((i) => `${i.id}:${i.isPinned ? 1 : 0}`).join(",")}`;
    if (!force && sig === lastSig) return;
    lastSig = sig;
    clear(listEl);

    if (items.length === 0) {
      listEl.append(h("div", { class: "su-empty", text: tl("No clipboard items") }));
      return;
    }

    for (const item of items.slice(0, 40)) {
      const kind = classifyKind(item);
      const badgeLabel = kind === "code" ? "CODE" : kind === "link" ? "LINK" : "TEXT";
      const copyBtn = h("button", {
        class: "su-copy-pill",
        text: tl("Copy"),
        onclick: async () => {
          actions.blip();
          await Bridge.dailyClipboardCopy(item.id);
          copyBtn.textContent = String(tl("Copied"));
          copyBtn.classList.add("copied");
          if (typeof window !== "undefined") {
            window.setTimeout(() => {
              copyBtn.textContent = String(tl("Copy"));
              copyBtn.classList.remove("copied");
            }, 1200);
          }
        },
      });
      const pinBtn = h("button", {
        class: `su-act${item.isPinned ? " on" : ""}`,
        title: tl("Pin"),
        text: item.isPinned ? "★" : "☆",
        onclick: async () => {
          actions.blip();
          await Bridge.dailyClipboardPin(item.id);
          await refresh(true);
        },
      });
      const delBtn = h("button", {
        class: "su-act",
        title: tl("Delete"),
        text: "×",
        onclick: async () => {
          actions.blip();
          await Bridge.dailyClipboardDelete(item.id);
          await refresh(true);
        },
      });

      listEl.append(
        h(
          "div",
          { class: "su-clip-row" },
          h("span", { class: `su-type-badge ${kind}`, text: badgeLabel }),
          h("span", { class: `su-clip-text${kind === "code" ? " mono" : ""}`, text: item.preview }),
          h("span", { class: "su-clip-age tabular-nums", text: formatAge(item.createdAtMs) }),
          pinBtn,
          copyBtn,
          delBtn,
        ),
      );
    }
  }

  async function refresh(force = false) {
    try {
      entries = (await Bridge.dailyClipboardList()) ?? [];
      loaded = true;
      renderList(force);
    } catch {}
  }

  void onEvent("daily-clipboard-changed", () => {
    void refresh(true);
  });

  return {
    el,
    sync() {
      if (!loaded) void refresh();
    },
    focus() {
      void refresh();
    },
  };
}
