import { useEffect, useSyncExternalStore } from "react";
import { playerEngine } from "../engine/playerEngine";
import { createSleepTimer } from "../engine/sleepTimer";

const KEEP_AWAKE_KEY = "liner_sleep_timer_keep_awake";
const DEBOUNCE_MS = 400;

function readKeepAwake(): boolean {
  try {
    return localStorage.getItem(KEEP_AWAKE_KEY) === "1";
  } catch {
    return false;
  }
}

let sleepsAfterMinutes = 0;
let debounce: ReturnType<typeof setTimeout> | null = null;

function applyKeepAwake() {
  if (debounce) clearTimeout(debounce);
  if (sleepsAfterMinutes <= 0) return;
  debounce = setTimeout(() => {
    debounce = null;
    if (sleepsAfterMinutes > 0) void window.linerElectron?.sleepHold?.(0);
  }, DEBOUNCE_MS);
}

function receiveStatus(status: string) {
  if (status === "playing" || status === "buffering" || status === "loading") {
    applyKeepAwake();
    return;
  }
  sleepsAfterMinutes = 0;
  if (debounce) clearTimeout(debounce);
  debounce = null;
  void window.linerElectron?.sleepHold?.(0);
}

let keepAwakeValue = readKeepAwake();
const keepAwakeListeners = new Set<() => void>();

function subscribeKeepAwake(listener: () => void) {
  keepAwakeListeners.add(listener);
  return () => keepAwakeListeners.delete(listener);
}

function getKeepAwake() {
  return keepAwakeValue;
}

function setKeepAwake(enabled: boolean) {
  keepAwakeValue = enabled;
  try {
    localStorage.setItem(KEEP_AWAKE_KEY, enabled ? "1" : "0");
  } catch {
    void 0;
  }
  if (!enabled) {
    if (debounce) clearTimeout(debounce);
    debounce = null;
    void window.linerElectron?.sleepHold?.(0);
  }
  keepAwakeListeners.forEach((listener) => listener());
}

function requestSleepHold(minutes: number) {
  sleepsAfterMinutes = minutes;
  if (getKeepAwake()) {
    void window.linerElectron?.sleepHold?.(minutes);
    return;
  }
  applyKeepAwake();
}

export const sleepTimer = createSleepTimer({
  keepAwake: requestSleepHold,
  pause: () => {
    void playerEngine.pause();
  },
  closeApp: () => {
    void window.linerElectron?.close?.();
  },
});

playerEngine.subscribe(() => {
  receiveStatus(playerEngine.getSnapshot().status);
});

function subscribe(listener: () => void) {
  return sleepTimer.subscribe(listener);
}

function snapshot() {
  return sleepTimer.getEndsAt();
}

export function useSleepTimer() {
  const startAt = useSyncExternalStore(subscribe, snapshot, snapshot);
  const keepAwake = useSyncExternalStore(
    subscribeKeepAwake,
    getKeepAwake,
    getKeepAwake,
  );

  return {
    start: sleepTimer.start,
    cancel: sleepTimer.cancel,
    active: startAt > 0,
    remainingMs: Math.max(0, startAt - Date.now()),
    keepAwake,
    setKeepAwake,
  };
}

let restored = false;

export function useSleepTimerLifecycle() {
  useEffect(() => {
    if (!restored) {
      restored = true;
      sleepTimer.restore();
    }
  }, []);
}
