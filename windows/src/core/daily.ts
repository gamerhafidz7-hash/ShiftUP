// TypeScript types & helpers for Coucou Personal Edition daily modules.

export interface PrayerConfig {
  latitude: number;
  longitude: number;
  cityLabel: string;
  method: "kemenag" | "mwl" | "isna" | "umm_al_qura";
  tzOffsetMin: number;
  ikhtiyatMin: number;
  notifyBeforeMin: number;
}

export interface PrayerTime {
  key: string;
  name: string;
  hhmm: string;
  minutesFromMidnight: number;
}

export interface PrayerSchedule {
  dateLabel: string;
  city: string;
  method: string;
  times: PrayerTime[];
  nextKey: string;
  nextName: string;
  nextHhmm: string;
  nextInSecs: number;
}

export interface WeatherInfo {
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  weatherCode: number;
  conditionLabel: string;
  iconKey: string;
  city: string;
  fetchedAtMs: number;
}

export interface PcStats {
  cpuPct: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPct: number;
  diskCFreeGb: number;
  diskCTotalGb: number;
}

export interface YtMusicState {
  running: boolean;
  title: string;
  artist: string;
  album: string;
  playing: boolean;
  position: number;
  positionAt: number;
  duration: number;
  sourceApp: string;
}

export interface UserNote {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  tag: string;
  color: string;
  updatedAtMs: number;
  deletedAtMs?: number | null;
  originDevice: string;
}

export interface ScheduleEvent {
  id: string;
  title: string;
  startAtMs: number;
  endAtMs?: number | null;
  isAllDay: boolean;
  isTodo: boolean;
  isDone: boolean;
  reminderOffsetMin: number;
  repeatRule: string;
  updatedAtMs: number;
  deletedAtMs?: number | null;
  originDevice: string;
}

export interface ClipboardEntry {
  id: string;
  contentHash: string;
  preview: string;
  fullText: string;
  contentType: "text" | "link" | "code" | string;
  isPinned: boolean;
  sourceDevice: string;
  createdAtMs: number;
}

export interface DailySnapshot {
  prayer: PrayerSchedule;
  prayerConfig: PrayerConfig;
  weather: WeatherInfo | null;
  pcStats: PcStats;
  ytmusic: YtMusicState;
  pinnedNotes: UserNote[];
  upcomingSchedule: ScheduleEvent[];
}

export function formatCountdown(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `-${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return `-${String(m).padStart(2, "0")}m`;
}
