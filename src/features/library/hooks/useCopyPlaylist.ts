import { useCallback, useRef, useState } from "react";
import { api } from "@/shared/api";
import { describeApiError } from "@/shared/api/apiError";
import { showToast } from "@/shared/ui";
import { useTranslation } from "@/languages";
import { rememberCreatedPlaylist } from "@/entities/playlist";
import { refreshLibrary } from "@/shared/cache/libraryCache";

export function useCopyPlaylist() {
  const { t } = useTranslation();
  const [isCopying, setIsCopying] = useState(false);
  const pending = useRef(false);

  const copyPlaylist = useCallback(
    async (id: string) => {
      if (pending.current) return;
      pending.current = true;
      setIsCopying(true);
      try {
        const copy = await api.copyPlaylist(id);
        rememberCreatedPlaylist(copy);
        showToast(t("playlist.saved_to_library"), "checkmark", {
          description: copy.title,
        });
        refreshLibrary();
      } catch (err) {
        showToast(t("playlist.save_failed"), "error", {
          description: describeApiError(err),
        });
        refreshLibrary();
      } finally {
        pending.current = false;
        setIsCopying(false);
      }
    },
    [t],
  );

  return { copyPlaylist, isCopying };
}
