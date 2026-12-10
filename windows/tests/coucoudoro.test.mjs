import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clampMinutes,
  formatClock,
  IDLE_SNAPSHOT,
  pauseCoucoudoro,
  remainingSeconds,
  resumeCoucoudoro,
  startCoucoudoro,
  stopCoucoudoro,
  tickCoucoudoro,
} from "../src/core/coucoudoro.ts";

test("clampMinutes bounds values to 1..60", () => {
  assert.equal(clampMinutes(0), 1);
  assert.equal(clampMinutes(-5), 1);
  assert.equal(clampMinutes(25), 25);
  assert.equal(clampMinutes(120), 60);
  assert.equal(clampMinutes(Number.NaN), 25);
});

test("formatClock formats MM:SS and allows 100+ minutes", () => {
  assert.equal(formatClock(1500), "25:00");
  assert.equal(formatClock(65), "01:05");
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(-3), "00:00");
  assert.equal(formatClock(6005), "100:05");
});

test("start, pause, resume, stop lifecycle", () => {
  const cfg = { workSec: 1500, restSec: 300 };
  const t0 = 1_000_000;
  const [started, evs] = startCoucoudoro(cfg, t0);
  assert.deepEqual(evs, ["workStarts"]);
  assert.equal(started.phase, "work");
  assert.equal(started.paused, false);
  assert.equal(remainingSeconds(started, t0 + 500_000), 1000);

  const paused = pauseCoucoudoro(started, t0 + 500_000);
  assert.equal(paused.paused, true);
  assert.equal(paused.deadlineMs, null);
  assert.equal(remainingSeconds(paused, t0 + 900_000), 1000);

  const resumed = resumeCoucoudoro(paused, t0 + 900_000);
  assert.equal(resumed.paused, false);
  assert.equal(remainingSeconds(resumed, t0 + 900_000), 1000);

  assert.deepEqual(stopCoucoudoro(), IDLE_SNAPSHOT);
});

test("tick transitions work -> rest -> work without drift on late ticks", () => {
  const cfg = { workSec: 25, restSec: 5 };
  const t0 = 10_000;
  const [s0] = startCoucoudoro(cfg, t0);

  // Before deadline: unchanged
  const [sEarly, evEarly] = tickCoucoudoro(s0, cfg, t0 + 24_000);
  assert.deepEqual(evEarly, []);
  assert.equal(sEarly.phase, "work");

  // Crossed into rest
  const [sRest, evRest] = tickCoucoudoro(s0, cfg, t0 + 26_000);
  assert.deepEqual(evRest, ["restStarts"]);
  assert.equal(sRest.phase, "rest");
  assert.equal(sRest.deadlineMs, t0 + 30_000);

  // Long sleep jump across multiple cycles lands in exact phase
  const [sJump, evJump] = tickCoucoudoro(s0, cfg, t0 + 62_000);
  assert.deepEqual(evJump, ["workStarts"]);
  assert.equal(sJump.phase, "work");
  assert.equal(sJump.deadlineMs, t0 + 85_000);
});
