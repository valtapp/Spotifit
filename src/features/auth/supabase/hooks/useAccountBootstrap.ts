import { useEffect } from "react";
import { onAuthCallback } from "../lib/callback";
import { readSession } from "../lib/session";
import { useAccountStore } from "../store/accountStore";

/** How often the app looks at the stored session while it runs. */
const SESSION_CHECK_MS = 60_000;

export function useAccountBootstrap(): void {
  const initialize = useAccountStore((state) => state.initialize);
  const complete = useAccountStore((state) => state.complete);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => onAuthCallback((url) => void complete(url)), [complete]);

  // an expired or removed session sends the app back to its sign-in screen
  useEffect(() => {
    const check = () => {
      const stored = readSession();
      if (!stored) {
        const { user, expire } = useAccountStore.getState();
        if (user) expire("session_expired");
        return;
      }
      if (stored.expires_at - 60 <= Date.now() / 1000) {
        void initialize();
      }
    };
    const timer = window.setInterval(check, SESSION_CHECK_MS);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [initialize]);
}
