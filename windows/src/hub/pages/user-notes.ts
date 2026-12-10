// Full-window Notes & Schedule workspace in the Hub window.
// Backed by SQLite WAL + FTS5 (Bridge.dailyNotes* & Bridge.dailySchedule*).

import { h, clear } from "../../views/dom";
import { Bridge } from "../../core/bridge";
import type { ScheduleEvent, UserNote } from "../../core/daily";
import { t } from "../../i18n/i18n";
import { button, card, label } from "../ui";
import type { FlowPageRenderer } from "../shell";

function renderMarkdownLite(body: string, onToggleCheck: (lineIdx: number) => void): HTMLElement {
  const wrap = h("div", { class: "unotes-preview" });
  const lines = body.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const m = /^\s*-\s*\[( |x|X)\]\s*(.*)$/.exec(line);
    if (m) {
      const checked = m[1].toLowerCase() === "x";
      const row = h(
        "button",
        { class: `unotes-chk ${checked ? "done" : ""}`, onclick: () => onToggleCheck(idx) },
        h("span", { text: checked ? "☑" : "☐" }),
        h("span", { text: m[2] }),
      );
      wrap.append(row);
    } else if (line.startsWith("# ")) {
      wrap.append(h("h3", { text: line.slice(2) }));
    } else if (line.trim().length > 0) {
      wrap.append(h("p", { text: line }));
    }
  });
  return wrap;
}

export const userNotesPage: FlowPageRenderer = async (container, ctx) => {
  container.append(
    ctx.hero("userNotes", t("Notes"), t("Personal notes with checklist support, FTS5 search, and daily schedule.")),
  );

  let notes: UserNote[] = [];
  let events: ScheduleEvent[] = [];
  let selectedId: string | null = null;
  let searchQuery = "";
  let lightReader = false;

  const searchIn = h("input", {
    class: "hub-input unotes-search",
    type: "text",
    placeholder: t("Search notes…"),
  }) as HTMLInputElement;
  const newBtn = button(`+ ${t("New")}`, () => {
    selectedId = "";
    titleIn.value = "";
    bodyIn.value = "";
    renderPreview();
  }, "primary", true);
  const themeBtn = button(t("Theme"), () => {
    lightReader = !lightReader;
    editorCard.classList.toggle("light-reader", lightReader);
  }, "", true);

  const listEl = h("div", { class: "unotes-list" });
  const titleIn = h("input", { class: "hub-input", type: "text", placeholder: t("Title") }) as HTMLInputElement;
  const bodyIn = h("textarea", { class: "hub-textarea unotes-body", placeholder: t("Write markdown or - [ ] checklist…") }) as HTMLTextAreaElement;
  const previewEl = h("div", {});

  function renderPreview() {
    clear(previewEl);
    previewEl.append(
      renderMarkdownLite(bodyIn.value, (lineIdx) => {
        if (selectedId) {
          void Bridge.dailyNotesToggleCheck(selectedId, lineIdx).then((updated) => {
            if (updated) {
              bodyIn.value = updated.body;
              renderPreview();
              void loadData();
            }
          });
        }
      }),
    );
  }
  bodyIn.addEventListener("input", renderPreview);

  const saveBtn = button(t("Save"), () => {
    const prev = notes.find((n) => n.id === selectedId);
    void Bridge.dailyNotesUpsert({
      id: selectedId ?? "",
      title: titleIn.value.trim() || t("Untitled"),
      body: bodyIn.value,
      isPinned: prev?.isPinned ?? false,
      tag: prev?.tag ?? "note",
      color: prev?.color ?? "",
      updatedAtMs: Date.now(),
      originDevice: "pc",
    }).then((saved) => {
      if (saved) selectedId = saved.id;
      void loadData();
    });
  }, "primary", true);

  const editorCard = card(
    h("div", { class: "unotes-bar" }, searchIn, newBtn, themeBtn),
    h("div", { class: "unotes-split" }, listEl, h("div", { class: "unotes-editor" }, titleIn, bodyIn, h("div", { class: "unotes-actions" }, saveBtn), previewEl)),
  );

  // Schedule section
  const schedList = h("div", { class: "unotes-sched-list" });
  const schedIn = h("input", { class: "hub-input", type: "text", placeholder: t("Add schedule item…") }) as HTMLInputElement;
  const schedAddBtn = button(t("Add"), () => {
    const title = schedIn.value.trim();
    if (!title) return;
    schedIn.value = "";
    void Bridge.dailyScheduleUpsert({
      id: "",
      title,
      startAtMs: Date.now() + 3600_000,
      isAllDay: false,
      isTodo: true,
      isDone: false,
      reminderOffsetMin: 10,
      repeatRule: "",
      updatedAtMs: Date.now(),
      originDevice: "pc",
    }).then(() => loadData());
  }, "primary", true);

  const schedCard = card(
    label(t("Schedule")),
    h("div", { class: "unotes-bar" }, schedIn, schedAddBtn),
    schedList,
  );

  container.append(editorCard, schedCard);

  function renderList() {
    clear(listEl);
    if (notes.length === 0) {
      listEl.append(h("div", { class: "detail", text: t("No notes yet") }));
      return;
    }
    for (const n of notes) {
      const item = h(
        "div",
        { class: `unotes-item ${n.id === selectedId ? "on" : ""}` },
        h("button", {
          class: "unotes-item-btn",
          onclick: () => {
            selectedId = n.id;
            titleIn.value = n.title;
            bodyIn.value = n.body;
            renderList();
            renderPreview();
          },
        }, h("div", { class: "title", text: n.title || t("Untitled") })),
        h("button", {
          class: `unotes-pin ${n.isPinned ? "on" : ""}`,
          title: t("Pin"),
          onclick: () => {
            void Bridge.dailyNotesUpsert({ ...n, isPinned: !n.isPinned, updatedAtMs: Date.now() }).then(() => loadData());
          },
          text: "★",
        }),
        h("button", {
          class: "unotes-del",
          title: t("Delete"),
          onclick: () => {
            void Bridge.dailyNotesDelete(n.id).then(() => {
              if (selectedId === n.id) {
                selectedId = null;
                titleIn.value = "";
                bodyIn.value = "";
                renderPreview();
              }
              void loadData();
            });
          },
          text: "✕",
        }),
      );
      listEl.append(item);
    }
  }

  function renderSchedule() {
    clear(schedList);
    if (events.length === 0) {
      schedList.append(h("div", { class: "detail", text: t("Nothing scheduled") }));
      return;
    }
    for (const ev of events) {
      const d = new Date(ev.startAtMs);
      const tm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const row = h(
        "div",
        { class: "unotes-sched-row tabular-nums" },
        h("button", {
          class: "unotes-chk",
          onclick: () => void Bridge.dailyScheduleToggleDone(ev.id).then(() => loadData()),
        }, h("span", { text: ev.isDone ? "☑" : "☐" }), h("span", { class: "detail", text: tm }), h("span", { text: ev.title })),
        h("button", {
          class: "unotes-del",
          title: t("Delete"),
          onclick: () => void Bridge.dailyScheduleDelete(ev.id).then(() => loadData()),
          text: "✕",
        }),
      );
      schedList.append(row);
    }
  }

  async function loadData() {
    const [nRes, sRes] = await Promise.all([
      searchQuery ? Bridge.dailyNotesSearch(searchQuery) : Bridge.dailyNotesList(),
      Bridge.dailyScheduleList(),
    ]);
    notes = nRes ?? [];
    events = sRes ?? [];
    if (selectedId === null && notes.length > 0) {
      selectedId = notes[0].id;
      titleIn.value = notes[0].title;
      bodyIn.value = notes[0].body;
      renderPreview();
    }
    renderList();
    renderSchedule();
  }

  searchIn.addEventListener("input", () => {
    searchQuery = searchIn.value.trim();
    void loadData();
  });

  await loadData();
};
