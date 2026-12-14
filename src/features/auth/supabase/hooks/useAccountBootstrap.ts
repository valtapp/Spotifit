import { useEffect } from "react";
import { onAuthCallback } from "../lib/callback";
import { useAccountStore } from "../store/accountStore";

export function useAccountBootstrap(): void {
  const initialize = useAccountStore((state) => state.initialize);
  const complete = useAccountStore((state) => state.complete);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => onAuthCallback((url) => void complete(url)), [complete]);
}
