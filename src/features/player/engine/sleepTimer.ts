type SleepTimerDeps = {
  keepAwake: (minutes: number) => void;
  pause: () => void;
  closeApp: () => void;
  now?: () => number;
};

export const SLEEP_TIMER_OPTIONS = [15, 30, 45, 60, 90] as const;

export const SLEEP_TIMER_MARKER = "liner_sleep_timer_end";

export function createSleepTimer(deps: SleepTimerDeps) {
  let endsAt = 0;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;
  let closeWindow: Window | null = null;
  const listeners = new Set<() => void>();
  const now = deps.now ?? Date.now;

  const emit = () => listeners.forEach((listener) => listener());

  const stopTicking = () => {
    if (timeout) clearTimeout(timeout);
    if (interval) clearInterval(interval);
    timeout = null;
    interval = null;
  };

  const reset = () => {
    stopTicking();
    endsAt = 0;
    try {
      localStorage.removeItem(SLEEP_TIMER_MARKER);
    } catch {
      void 0;
    }
    emit();
  };

  const finish = () => {
    reset();
    deps.pause();
    if (closeWindow && !closeWindow.closed) closeWindow.close();
    deps.closeApp();
  };

  const start = (minutes: number) => {
    if (!(minutes > 0)) return;
    stopTicking();
    endsAt = now() + minutes * 60_000;
    try {
      localStorage.setItem(SLEEP_TIMER_MARKER, String(endsAt));
    } catch {
      void 0;
    }
    deps.keepAwake(minutes);
    closeWindow = window.open("", "_blank", "width=1,height=1");
    timeout = setTimeout(finish, minutes * 60_000);
    interval = setInterval(emit, 1_000);
    emit();
  };

  const cancel = () => {
    reset();
    try {
      closeWindow?.close();
    } catch {
      void 0;
    }
    closeWindow = null;
  };

  const restore = () => {
    let stored = 0;
    try {
      stored = Number(localStorage.getItem(SLEEP_TIMER_MARKER));
    } catch {
      stored = 0;
    }
    const remaining = stored - now();
    if (!(remaining > 0)) {
      reset();
      return;
    }
    stopTicking();
    endsAt = stored;
    deps.keepAwake(remaining / 60_000);
    timeout = setTimeout(finish, remaining);
    interval = setInterval(emit, 1_000);
    emit();
  };

  const getEndsAt = () => endsAt;

  const getRemainingMs = () => Math.max(0, endsAt - now());

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return { start, cancel, restore, getEndsAt, getRemainingMs, subscribe };
}

export type SleepTimer = ReturnType<typeof createSleepTimer>;
