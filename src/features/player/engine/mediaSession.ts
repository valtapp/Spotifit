import type { Track } from "@/shared/types";
import { usePlayerStore } from "../store/playerStore";
import { bestEffort } from "@/shared/lib/bestEffort";

type NativeMediaBridge = {
  update?: (json: string) => void;
  clear?: () => void;
  requestNotificationPermission?: () => void;
};

declare global {
  interface Window {
    __spotifitMediaCommand?: (command: string) => void;
  }
}

let nativeTrack: Track | null = null;
let nativeStatus = "idle";
let nativePositionMs = 0;
let nativeDurationMs = 0;
let nativePermissionRequested = false;

function nativeMediaBridge(): NativeMediaBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (
    window as unknown as { SpotifitMedia?: NativeMediaBridge }
  ).SpotifitMedia;
  return bridge && typeof bridge.update === "function" ? bridge : null;
}

function pushNativeMedia(): void {
  const bridge = nativeMediaBridge();
  if (!bridge?.update) return;
  if (!nativeTrack || nativeStatus === "idle") {
    bestEffort(() => bridge.clear?.());
    nativePermissionRequested = false;
    return;
  }
  const playing = nativeStatus === "playing" || nativeStatus === "loading";
  if (playing && !nativePermissionRequested) {
    nativePermissionRequested = true;
    bestEffort(() => bridge.requestNotificationPermission?.());
  }
  const payload = {
    title: nativeTrack.title || "",
    artist: nativeTrack.artists || "",
    artworkUrl: nativeTrack.coverUrl || "",
    playing,
    durationMs: nativeDurationMs || nativeTrack.durationMs || 0,
    positionMs: nativePositionMs,
  };
  bestEffort(() => bridge.update?.(JSON.stringify(payload)));
}

function installNativeCommandHandler(): void {
  if (typeof window === "undefined") return;
  window.__spotifitMediaCommand = (command: string) => {
    const store = usePlayerStore.getState();
    switch (command) {
      case "play":
        store.dispatch({ type: "RESUME_REQUESTED" });
        break;
      case "pause":
        store.dispatch({ type: "PAUSE_REQUESTED" });
        break;
      case "toggle":
        store.dispatch({ type: "TOGGLE_PLAY_PAUSE" });
        break;
      case "next":
        store.dispatch({ type: "SKIP_NEXT" });
        break;
      case "previous":
        store.dispatch({ type: "SKIP_PREVIOUS" });
        break;
      default:
        break;
    }
  };
}

export function setupMediaSessionActions() {
  installNativeCommandHandler();
  if (typeof navigator === "undefined" || !("mediaSession" in navigator))
    return;

  bestEffort(() => {
    navigator.mediaSession.setActionHandler("play", () => {
      usePlayerStore.getState().dispatch({ type: "RESUME_REQUESTED" });
    });
    navigator.mediaSession.setActionHandler("pause", () => {
      usePlayerStore.getState().dispatch({ type: "PAUSE_REQUESTED" });
    });
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      usePlayerStore.getState().dispatch({ type: "SKIP_PREVIOUS" });
    });
    navigator.mediaSession.setActionHandler("nexttrack", () => {
      usePlayerStore.getState().dispatch({ type: "SKIP_NEXT" });
    });
    navigator.mediaSession.setActionHandler("stop", () => {
      usePlayerStore.getState().dispatch({ type: "PAUSE_REQUESTED" });
    });
    const seekBy = (deltaSeconds: number) => {
      const st = usePlayerStore.getState();
      const max = st.durationMs > 0 ? st.durationMs : Number.POSITIVE_INFINITY;
      const next = Math.min(
        max,
        Math.max(0, st.positionMs + deltaSeconds * 1000),
      );
      st.dispatch({ type: "SEEK_COMMITTED", positionMs: Math.round(next) });
    };
    navigator.mediaSession.setActionHandler("seekbackward", (details) => {
      seekBy(-(details.seekOffset ?? 10));
    });
    navigator.mediaSession.setActionHandler("seekforward", (details) => {
      seekBy(details.seekOffset ?? 10);
    });
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (details.seekTime !== undefined && !Number.isNaN(details.seekTime)) {
        usePlayerStore.getState().dispatch({
          type: "SEEK_COMMITTED",
          positionMs: Math.round(details.seekTime * 1000),
        });
      }
    });
  });
}

export function syncMediaSessionState(status: string) {
  nativeStatus = status;
  if (status === "idle") nativeTrack = null;
  pushNativeMedia();
  if (typeof navigator === "undefined" || !("mediaSession" in navigator))
    return;
  bestEffort(() => {
    navigator.mediaSession.playbackState =
      status === "playing" || status === "loading"
        ? "playing"
        : status === "paused"
          ? "paused"
          : "none";
    if (status === "idle") navigator.mediaSession.metadata = null;
  });
}

export function syncMediaSessionPosition(audio: HTMLAudioElement) {
  const duration = audio.duration;
  if (!Number.isFinite(duration) || duration <= 0) return;
  const position = Math.min(duration, Math.max(0, audio.currentTime || 0));
  nativeDurationMs = Math.round(duration * 1000);
  nativePositionMs = Math.round(position * 1000);
  pushNativeMedia();
  if (typeof navigator === "undefined" || !("mediaSession" in navigator))
    return;
  const ms = navigator.mediaSession as MediaSession & {
    setPositionState?: (state?: MediaPositionState) => void;
  };
  if (typeof ms.setPositionState !== "function") return;
  bestEffort(() => {
    ms.setPositionState({
      duration,
      playbackRate: audio.playbackRate > 0 ? audio.playbackRate : 1,
      position,
    });
  });
}

export function updateMediaSessionMetadata(track: Track | null) {
  nativeTrack = track;
  if (track) {
    nativePositionMs = 0;
    nativeDurationMs = track.durationMs || 0;
  }
  pushNativeMedia();
  if (typeof navigator === "undefined" || !("mediaSession" in navigator))
    return;
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }

  bestEffort(() => {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artists,
      album: (track as { albumTitle?: string }).albumTitle || "Spotifit",
      artwork: track.coverUrl
        ? [
            { src: track.coverUrl, sizes: "96x96", type: "image/jpeg" },
            { src: track.coverUrl, sizes: "256x256", type: "image/jpeg" },
            { src: track.coverUrl, sizes: "512x512", type: "image/jpeg" },
          ]
        : [],
    });
  });
}
