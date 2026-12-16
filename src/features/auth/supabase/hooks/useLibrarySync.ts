import { useEffect } from "react";
import { subscribeLocalLibraryChanges } from "@/shared/api/localGuestBackend";
import { AccountRequestError } from "../lib/rest";
import { readSession } from "../lib/session";
import { syncLibrary } from "../lib/librarySync";
import { useAccountStore } from "../store/accountStore";

const SYNC_INTERVAL_MS = 30_000;
const CHANGE_DELAY_MS = 400;

export function useLibrarySync(): void {
  const userId = useAccountStore((state) => state.user?.id ?? null);

  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      if (disposed) return;
      let session = readSession();
      if (!session || session.user.id !== userId) return;
      if (session.expires_at - 60 <= Date.now() / 1000) {
        await useAccountStore.getState().initialize();
        session = readSession();
        if (!session || session.user.id !== userId) return;
      }
      try {
        await syncLibrary(session);
      } catch (err) {
        if (
          err instanceof AccountRequestError &&
          (err.status === 401 || err.status === 403)
        ) {
          void useAccountStore.getState().initialize();
        }
      }
    };

    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => void run(), CHANGE_DELAY_MS);
    };

    const onFocus = () => void run();
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };

    void run();
    const unsubscribe = subscribeLocalLibraryChanges(schedule);
    const interval = window.setInterval(() => void run(), SYNC_INTERVAL_MS);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      unsubscribe();
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);
}
