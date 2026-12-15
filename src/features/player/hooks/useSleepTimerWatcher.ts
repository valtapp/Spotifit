import { useEffect } from "react";
import { showToast } from "@/shared/ui";
import { playerEngine } from "../engine/playerEngine";
import { usePlayerStore } from "../store/playerStore";
import { useSleepTimerStore } from "../store/sleepTimerStore";

type PlayerSnapshot = ReturnType<typeof usePlayerStore.getState>;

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

function stopForSleep() {
  const store = useSleepTimerStore.getState();
  if (store.mode === "off") return;
  store.cancel();
  playerEngine.pause();
  showToast("Minuteur de veille", "info", {
    description: "Lecture arrêtée. Le minuteur est terminé.",
  });
  closeAndroidShell();
}

function armedTrackEnded(
  state: PlayerSnapshot,
  previous: PlayerSnapshot,
  armedTrackId: string,
): boolean {
  const previousId = previous.currentTrack?.id ?? null;
  const currentId = state.currentTrack?.id ?? null;
  if (previousId !== armedTrackId) return false;
  if (currentId !== armedTrackId) return true;
  // repeat one replays the same track: the position goes back to the start
  return (
    previous.positionMs > 0 &&
    state.positionMs === 0 &&
    previous.durationMs > 0 &&
    previous.positionMs >= previous.durationMs - 2000
  );
}

export function useSleepTimerWatcher() {
  useEffect(() => {
    const armed = useSleepTimerStore.getState();
    if (armed.mode === "track-end" && armed.trackId) {
      const playing = usePlayerStore.getState().currentTrack?.id ?? null;
      // a timer restored from another session must not stop the next song
      if (playing !== armed.trackId) armed.cancel();
    }

    const check = () => {
      const store = useSleepTimerStore.getState();
      if (
        store.mode === "countdown" &&
        store.endsAt &&
        Date.now() >= store.endsAt
      ) {
        stopForSleep();
      }
    };
    const interval = window.setInterval(check, 1000);
    const unsubscribe = usePlayerStore.subscribe((state, previous) => {
      const store = useSleepTimerStore.getState();
      if (store.mode !== "track-end" || !store.trackId) return;
      if (armedTrackEnded(state, previous, store.trackId)) stopForSleep();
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
