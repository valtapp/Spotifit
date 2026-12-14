import { useCallback, useEffect, useSyncExternalStore } from "react";
import { showToast } from "@/shared/ui";
import { useTranslation } from "@/languages";
import { isTrackLikedNow, setTrackLiked } from "./useLikedTracks";

const FOLLOW_UP_DELAY_MS = 700;
const RETRY_DELAYS_MS = [1_500, 4_000, 9_000];

const running = new Map<string, number>();
const listeners = new Set<() => void>();
let watchers = 0;

function publish() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return running;
}

function setRunning(trackId: string, count: number) {
  if (count > 0) running.set(trackId, count);
  else running.delete(trackId);
  publish();
}

function retryLater(trackId: string, wanted: boolean, attempt: number) {
  const delay = RETRY_DELAYS_MS[attempt];
  if (delay === undefined) return;
  setTimeout(() => {
    if (isTrackLikedNow(trackId) === wanted || running.has(trackId)) return;
    void sendTrackLike(trackId, wanted, attempt + 1).catch(() => undefined);
  }, delay);
}

export async function sendTrackLike(
  trackId: string,
  wanted: boolean,
  attempt = 0,
): Promise<void> {
  setRunning(trackId, (running.get(trackId) ?? 0) + 1);
  try {
    await setTrackLiked(trackId, wanted);
  } catch (error) {
    retryLater(trackId, wanted, attempt);
    throw error;
  } finally {
    setRunning(trackId, (running.get(trackId) ?? 1) - 1);
  }
}

export function useToggleTrackLike() {
  const { t } = useTranslation();

  const toggleLike = useCallback(
    (trackId: string) => {
      const wanted = !isTrackLikedNow(trackId);
      void sendTrackLike(trackId, wanted).catch(() => {
        showToast(t("common.like_failed"), "error");
      });
    },
    [t],
  );

  const pending = useSyncExternalStore(subscribe, snapshot, snapshot);
  const isPending = useCallback(
    (trackId: string | undefined) => Boolean(trackId && pending.has(trackId)),
    [pending],
  );

  return { toggleLike, isPending };
}

export function useLikeWatcher(): void {
  useEffect(() => {
    watchers += 1;
    return () => {
      watchers = Math.max(0, watchers - 1);
      if (watchers > 0 || running.size === 0) return;
      for (const trackId of running.keys()) {
        const wanted = isTrackLikedNow(trackId);
        void sendTrackLike(trackId, wanted).catch(() => undefined);
      }
    };
  }, []);
}
