import { useEffect } from "react";
import { showToast } from "@/shared/ui";
import { playerEngine } from "../engine/playerEngine";
import { usePlayerStore } from "../store/playerStore";
import { useSleepTimerStore } from "../store/sleepTimerStore";

/**
 * Stops playback when the sleep timer ends, then closes the Android shell.
 * Timers use wall clock time, so time in the background counts normally.
 */
function stopForSleep() {
  const store = useSleepTimerStore.getState();
  if (store.mode === "off") return;
  store.cancel();
  playerEngine.pause();
  showToast("Minuteur de veille", "info", {
    description: "Lecture arrêtée. Le minuteur est terminé.",
  });
  const shell = (
    window as unknown as {
      spotifitShell?: { closeApp?: () => void };
    }
  ).spotifitShell;
  if (shell?.closeApp) {
    window.setTimeout(() => shell.closeApp?.(), 600);
  }
}

export function useSleepTimerWatcher() {
  useEffect(() => {
    const check = () => {
      const store = useSleepTimerStore.getState();
      if (store.mode === "countdown" && store.endsAt && Date.now() >= store.endsAt) {
        stopForSleep();
      }
    };
    const interval = window.setInterval(check, 1000);
    const unsubscribe = usePlayerStore.subscribe((state, previous) => {
      const store = useSleepTimerStore.getState();
      if (store.mode !== "track-end") return;
      const changed =
        state.currentTrack?.id !== previous.currentTrack?.id ||
        (state.currentTrack === null && previous.currentTrack !== null);
      if (!changed) return;
      if (store.trackId && state.currentTrack?.id === store.trackId) return;
      stopForSleep();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
