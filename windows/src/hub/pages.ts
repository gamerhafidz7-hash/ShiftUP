// The ShiftUP Hub window's custom pages (Daily: Mochi's room & personal Notes).

import type { FlowPageRenderer, PageId } from "./shell";
import { roomPage } from "./pages/room";
import { userNotesPage } from "./pages/user-notes";

export const FLOW_PAGE_RENDERERS: Partial<Record<PageId, FlowPageRenderer>> = {
  room: roomPage,
  userNotes: userNotesPage,
};
