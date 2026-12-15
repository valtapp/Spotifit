import { useEffect } from "react";
import { playerEngine } from "../engine/playerEngine";
import { usePlayerStore } from "../store/playerStore";
import { useSleepTimerStore } from "../store/sleepTimerStore";
import { stopForSleep } from "../lib/sleepStop";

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
        stopForSleep(() => playerEngine.pause());
      }
    };
    const interval = window.setInterval(check, 1000);
    const unsubscribe = usePlayerStore.subscribe((state, previous) => {
      const store = useSleepTimerStore.getState();
      if (store.mode !== "track-end" || !store.trackId) return;
      const previousId = previous.currentTrack?.id ?? null;
      if (previousId !== store.trackId) return;
      const currentId = state.currentTrack?.id ?? null;
      if (currentId === store.trackId) return;
      // the armed track left without reaching its natural end (manual skip,
      // another playlist, a failed load): never stop the next song.
      // A natural end is handled before the engine moves to the next track.
      store.cancel();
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
