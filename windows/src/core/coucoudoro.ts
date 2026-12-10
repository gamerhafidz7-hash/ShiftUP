// Coucoudoro focus & rest timer — pure deadline-anchored engine + lightweight controller.
// Port of NotchBuddy/Sources/App/CoucoudoroEngine.swift.
// Runs a 1s interval ONLY while actively counting down (0% CPU when idle or paused).

import { Sound } from "./sound";

export interface CoucoudoroConfig {
  workSec: number;
  restSec: number;
}

export type CoucoudoroPhase = "idle" | "work" | "rest";
export type CoucoudoroEvent = "workStarts" | "restStarts";

export interface CoucoudoroSnapshot {
  phase: CoucoudoroPhase;
  paused: boolean;
  deadlineMs: number | null;
  pausedRemainingSec: number | null;
  notice: CoucoudoroEvent | null;
}

export const DEFAULT_WORK_MIN = 25;
export const DEFAULT_REST_MIN = 5;

export function clampMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_WORK_MIN;
  return Math.min(60, Math.max(1, Math.round(minutes)));
}

export const IDLE_SNAPSHOT: CoucoudoroSnapshot = {
  phase: "idle",
  paused: false,
  deadlineMs: null,
  pausedRemainingSec: null,
  notice: null,
};

export function sanitizeConfig(raw: CoucoudoroConfig): CoucoudoroConfig {
  return {
    workSec: Math.max(1, Number.isFinite(raw.workSec) ? raw.workSec : 1),
    restSec: Math.max(1, Number.isFinite(raw.restSec) ? raw.restSec : 1),
  };
}

export function startCoucoudoro(
  raw: CoucoudoroConfig,
  nowMs: number,
): [CoucoudoroSnapshot, CoucoudoroEvent[]] {
  const config = sanitizeConfig(raw);
  const snap: CoucoudoroSnapshot = {
    phase: "work",
    paused: false,
    deadlineMs: nowMs + config.workSec * 1000,
    pausedRemainingSec: null,
    notice: "workStarts",
  };
  return [snap, ["workStarts"]];
}

export function stopCoucoudoro(): CoucoudoroSnapshot {
  return { ...IDLE_SNAPSHOT };
}

export function pauseCoucoudoro(s: CoucoudoroSnapshot, nowMs: number): CoucoudoroSnapshot {
  if (s.phase === "idle" || s.paused) return s;
  const leftSec = s.deadlineMs !== null ? Math.max(0, (s.deadlineMs - nowMs) / 1000) : 0;
  return {
    ...s,
    paused: true,
    pausedRemainingSec: leftSec,
    deadlineMs: null,
  };
}

export function resumeCoucoudoro(s: CoucoudoroSnapshot, nowMs: number): CoucoudoroSnapshot {
  if (!s.paused) return s;
  const leftSec = Math.max(0, s.pausedRemainingSec ?? 0);
  return {
    ...s,
    paused: false,
    pausedRemainingSec: null,
    deadlineMs: nowMs + leftSec * 1000,
  };
}

function landPhase(
  fromPhase: CoucoudoroPhase,
  phaseEndMs: number,
  nowMs: number,
  config: CoucoudoroConfig,
): { phase: CoucoudoroPhase; deadlineMs: number; event: CoucoudoroEvent } {
  const work = Math.max(1, Math.round(config.workSec));
  const rest = Math.max(1, Math.round(config.restSec));
  const cycle = work + rest;

  if (fromPhase === "work") {
    const restEndMs = phaseEndMs + rest * 1000;
    if (nowMs < restEndMs) {
      return { phase: "rest", deadlineMs: restEndMs, event: "restStarts" };
    }
    const over = Math.max(0, Math.floor((nowMs - restEndMs) / 1000));
    const cycles = Math.floor(over / cycle);
    const into = over % cycle;
    const originMs = restEndMs + cycles * cycle * 1000;
    if (into < work) {
      return { phase: "work", deadlineMs: originMs + work * 1000, event: "workStarts" };
    }
    return { phase: "rest", deadlineMs: originMs + (work + rest) * 1000, event: "restStarts" };
  }

  if (fromPhase === "rest") {
    const workEndMs = phaseEndMs + work * 1000;
    if (nowMs < workEndMs) {
      return { phase: "work", deadlineMs: workEndMs, event: "workStarts" };
    }
    const over = Math.max(0, Math.floor((nowMs - workEndMs) / 1000));
    const cycles = Math.floor(over / cycle);
    const into = over % cycle;
    const originMs = workEndMs + cycles * cycle * 1000;
    if (into < rest) {
      return { phase: "rest", deadlineMs: originMs + rest * 1000, event: "restStarts" };
    }
    return { phase: "work", deadlineMs: originMs + (rest + work) * 1000, event: "workStarts" };
  }

  return { phase: "work", deadlineMs: phaseEndMs + work * 1000, event: "workStarts" };
}

export function tickCoucoudoro(
  s: CoucoudoroSnapshot,
  raw: CoucoudoroConfig,
  nowMs: number,
): [CoucoudoroSnapshot, CoucoudoroEvent[]] {
  if (s.phase === "idle" || s.paused || s.deadlineMs === null) return [s, []];
  if (nowMs < s.deadlineMs) return [s, []];
  const config = sanitizeConfig(raw);
  const landed = landPhase(s.phase, s.deadlineMs, nowMs, config);
  return [
    {
      ...s,
      phase: landed.phase,
      deadlineMs: landed.deadlineMs,
      notice: landed.event,
    },
    [landed.event],
  ];
}

export function remainingSeconds(s: CoucoudoroSnapshot, nowMs: number): number | null {
  if (s.paused) return s.pausedRemainingSec;
  if (s.phase === "idle" || s.deadlineMs === null) return null;
  return Math.max(0, (s.deadlineMs - nowMs) / 1000);
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  const mm = m >= 100 ? String(m) : String(m).padStart(2, "0");
  return `${mm}:${String(s).padStart(2, "0")}`;
}

class CoucoudoroController {
  private workMin = DEFAULT_WORK_MIN;
  private restMin = DEFAULT_REST_MIN;
  private snap: CoucoudoroSnapshot = { ...IDLE_SNAPSHOT };
  private timer: number | null = null;
  private listeners = new Set<(snap: CoucoudoroSnapshot) => void>();

  getSnapshot(): CoucoudoroSnapshot {
    return this.snap;
  }

  getConfig(): CoucoudoroConfig {
    return { workSec: this.workMin * 60, restSec: this.restMin * 60 };
  }

  getMinutes(): { workMin: number; restMin: number } {
    return { workMin: this.workMin, restMin: this.restMin };
  }

  setMinutes(workMin: number, restMin: number) {
    this.workMin = clampMinutes(workMin);
    this.restMin = clampMinutes(restMin);
    this.emit();
  }

  start() {
    const [next] = startCoucoudoro(this.getConfig(), Date.now());
    this.snap = next;
    this.syncTimer();
    this.emit();
  }

  pause() {
    this.snap = pauseCoucoudoro(this.snap, Date.now());
    this.syncTimer();
    this.emit();
  }

  resume() {
    this.snap = resumeCoucoudoro(this.snap, Date.now());
    this.syncTimer();
    this.emit();
  }

  stop() {
    this.snap = stopCoucoudoro();
    this.syncTimer();
    this.emit();
  }

  toggleStartPause() {
    if (this.snap.phase === "idle") this.start();
    else if (this.snap.paused) this.resume();
    else this.pause();
  }

  subscribe(fn: (snap: CoucoudoroSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private syncTimer() {
    const shouldRun = this.snap.phase !== "idle" && !this.snap.paused;
    if (shouldRun && this.timer === null && typeof window !== "undefined") {
      this.timer = window.setInterval(() => {
        const [next, events] = tickCoucoudoro(this.snap, this.getConfig(), Date.now());
        this.snap = next;
        if (events.length > 0 && typeof window !== "undefined") {
          Sound.play("finish");
        }
        this.emit();
      }, 1000);
      (this.timer as unknown as { unref?: () => void })?.unref?.();
    } else if (!shouldRun && this.timer !== null && typeof window !== "undefined") {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private emit() {
    for (const fn of this.listeners) fn(this.snap);
  }
}

export const Coucoudoro = new CoucoudoroController();
