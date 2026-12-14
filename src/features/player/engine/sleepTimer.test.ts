// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSleepTimer, SLEEP_TIMER_MARKER } from "./sleepTimer";

function setup() {
  let clock = 1_000;
  const keepAwake = vi.fn();
  const pause = vi.fn();
  const closeApp = vi.fn();
  const timer = createSleepTimer({
    keepAwake,
    pause,
    closeApp,
    now: () => clock,
  });
  return {
    timer,
    keepAwake,
    pause,
    closeApp,
    advance: (ms: number) => {
      clock += ms;
      vi.advanceTimersByTime(ms);
    },
  };
}

describe("sleep timer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("pauses, closes the app and clears itself when the time ends", () => {
    const { timer, pause, closeApp, keepAwake } = setup();
    timer.start(1);
    expect(keepAwake).toHaveBeenCalledWith(1);
    expect(timer.getEndsAt()).toBeGreaterThan(0);

    vi.advanceTimersByTime(60_000);

    expect(pause).toHaveBeenCalledTimes(1);
    expect(closeApp).toHaveBeenCalledTimes(1);
    expect(timer.getEndsAt()).toBe(0);
    expect(localStorage.getItem(SLEEP_TIMER_MARKER)).toBeNull();
  });

  it("reports the remaining time", () => {
    const { timer, advance } = setup();
    timer.start(30);
    advance(5 * 60_000);
    expect(timer.getRemainingMs()).toBe(25 * 60_000);
  });

  it("cancels a running timer without closing the app", () => {
    const { timer, closeApp } = setup();
    timer.start(15);
    timer.cancel();
    vi.advanceTimersByTime(16 * 60_000);
    expect(closeApp).not.toHaveBeenCalled();
    expect(timer.getEndsAt()).toBe(0);
  });

  it("resumes after a reload and fires on time", () => {
    const first = setup();
    first.timer.start(10);
    const storedEnd = first.timer.getEndsAt();
    vi.clearAllTimers();

    const second = setup();
    second.timer.restore();
    expect(second.timer.getEndsAt()).toBe(storedEnd);

    vi.advanceTimersByTime(10 * 60_000);
    expect(second.closeApp).toHaveBeenCalledTimes(1);
  });

  it("ignores a stored timer that already ended", () => {
    const first = setup();
    first.timer.start(1);
    const second = setup();
    second.advance(2 * 60_000);
    second.timer.restore();
    expect(second.timer.getEndsAt()).toBe(0);
    expect(second.closeApp).not.toHaveBeenCalled();
  });
});
