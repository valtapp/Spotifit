import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { runBackHandlers } from "@/shared/lib/backStack";
import { useModalStore } from "@/features/library";

/**
 * Android back button bridge. The native shell asks `window.spotifitHandleBack`:
 * true means the app handled the press, false means "leave the app".
 * Overlays close first, then the router history, then the home screen exits.
 */
export function AppBackHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleBack = () => {
      if (runBackHandlers()) return true;
      const modals = useModalStore.getState();
      if (modals.searchOpen) {
        modals.closeSearch();
        return true;
      }
      if (modals.settingsOpen) {
        modals.closeSettings();
        return true;
      }
      const state = window.history.state as { idx?: number } | null;
      const index = state?.idx ?? 0;
      if (index > 0) {
        navigate(-1);
        return true;
      }
      return false;
    };

    const target = window as unknown as {
      spotifitHandleBack?: () => boolean;
    };
    target.spotifitHandleBack = handleBack;
    return () => {
      if (target.spotifitHandleBack === handleBack) delete target.spotifitHandleBack;
    };
  }, [navigate]);

  return null;
}
