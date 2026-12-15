import { showToast } from "@/shared/ui";
import { useSleepTimerStore } from "../store/sleepTimerStore";

function closeAndroidShell() {
  const shell = window as unknown as {
    SpotifitShell?: { closeApp?: () => void };
    spotifitShell?: { closeApp?: () => void };
  };
  const bridge = shell.SpotifitShell ?? shell.spotifitShell;
  if (bridge?.closeApp) {
    window.setTimeout(() => bridge.closeApp?.(), 600);
  }
}

/** True when the timer must stop playback at the natural end of this track. */
export function isEndOfTrackTimerArmed(trackId: string | null): boolean {
  if (!trackId) return false;
  const timer = useSleepTimerStore.getState();
  return timer.mode === "track-end" && timer.trackId === trackId;
}

/** Stops playback for the sleep timer, tells the user, closes the phone shell. */
export function stopForSleep(pause: () => void) {
  const store = useSleepTimerStore.getState();
  if (store.mode === "off") return;
  store.cancel();
  pause();
  showToast("Minuteur de veille", "info", {
    description: "Lecture arrêtée. Le minuteur est terminé.",
  });
  closeAndroidShell();
}
