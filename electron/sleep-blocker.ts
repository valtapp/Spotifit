import type { PowerSaveBlocker } from "electron";

type Blocker = Pick<PowerSaveBlocker, "start" | "stop">;

export function createSleepBlocker(blocker: Blocker) {
  let id: number | null = null;

  const apply = (keepAwake: boolean) => {
    if (keepAwake && id === null) {
      id = blocker.start("prevent-display-sleep");
    } else if (!keepAwake && id !== null) {
      blocker.stop(id);
      id = null;
    }
  };

  const isPlaying = (status: string) =>
    status === "playing" || status === "buffering" || status === "loading";

  const updateStatus = (status: string) => apply(isPlaying(status));

  let holdTimer: ReturnType<typeof setTimeout> | null = null;

  updateStatus.hold = (minutes: number) => {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = null;
    const duration = Math.round(Math.max(0, minutes) * 60_000);
    if (duration === 0) return;
    apply(true);
    holdTimer = setTimeout(() => {
      holdTimer = null;
      apply(false);
    }, duration);
  };

  return updateStatus;
}
