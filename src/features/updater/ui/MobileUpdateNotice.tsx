import { useEffect, useState } from "react";
import { CloseLine, Refresh1Line } from "@mingcute/react";
import { useTranslation } from "@/languages";
import { isNativeShell } from "@/shared/utils/nativeShell";
import { cn } from "@/shared/lib/utils";
import { useUpdaterStore } from "../store/updaterStore";
import {
  canInstallApks,
  isMobileUpdaterAvailable,
  openInstallPermissionSettings,
} from "../mobile/mobileUpdater";

/**
 * The phone banner: a newer version shows up as soon as the app starts, with
 * the version and one Install button. It floats above the tab bar, over the
 * frame, so it never hides the player or the page.
 */
export default function MobileUpdateNotice() {
  const { t } = useTranslation();
  const phone = isNativeShell() && isMobileUpdaterAvailable();

  const status = useUpdaterStore((state) => state.status);
  const updateInfo = useUpdaterStore((state) => state.updateInfo);
  const progress = useUpdaterStore((state) => state.downloadProgress);
  const error = useUpdaterStore((state) => state.error);
  const checkForUpdates = useUpdaterStore((state) => state.checkForUpdates);
  const initMobileUpdater = useUpdaterStore((state) => state.initMobileUpdater);
  const startDownload = useUpdaterStore((state) => state.startDownload);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!phone) return;
    initMobileUpdater();
    // one silent check on launch, the result shows by itself
    void checkForUpdates();
  }, [phone, initMobileUpdater, checkForUpdates]);

  if (!phone || hidden || !updateInfo) return null;
  if (status === "idle" || status === "checking") return null;

  const version = updateInfo.version ? `v${updateInfo.version}` : "";
  const percent = Math.max(0, Math.min(100, progress?.percent ?? 0));
  const failed = status === "error";
  const downloading = status === "downloading";
  const opened = status === "downloaded";
  const canInstall = canInstallApks();

  const description = failed
    ? error || t("updater.card_error")
    : downloading
      ? t("updater.card_downloading_desc", { version }) ||
        `Téléchargement de ${version}…`
      : opened
        ? t("updater.phone_ready_desc") ||
          "L'installateur Android est ouvert. Confirme l'installation."
        : t("updater.card_desc", { version }) ||
          `Spotifit ${version} est prête. Installe-la depuis l'application.`;

  return (
    <div className="fixed inset-x-[10px] bottom-[80px] z-[66]">
      <div className="flex w-full flex-col gap-[10px] rounded-[16px] border border-emerald-400/40 bg-emerald-400/10 p-[14px] backdrop-blur-md">
        <div className="flex items-center gap-[8px]">
          <span
            className={cn(
              "size-[8px] shrink-0 rounded-full",
              failed ? "bg-red-400" : "bg-emerald-400",
            )}
          />
          <span className="min-w-0 flex-1 truncate text-[15px] font-[600] text-text-primary">
            {opened
              ? t("updater.card_ready_title") || "Mise à jour prête"
              : failed
                ? t("updater.error_title") || "Échec de la mise à jour"
                : t("updater.card_title") || "Mise à jour disponible"}
          </span>
          {version ? (
            <span className="shrink-0 rounded-full bg-fill-hover px-[8px] py-[1px] text-[12px] font-[600] text-text-primary">
              {version}
            </span>
          ) : null}
          <button
            type="button"
            aria-label={t("common.close") || "Fermer"}
            onClick={() => setHidden(true)}
            className="inline-flex size-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-text-tertiary active:bg-fill"
          >
            <CloseLine size={16} />
          </button>
        </div>

        <p className="m-0 text-[13px] leading-[1.45] break-words text-text-secondary">
          {description}
        </p>

        {downloading && (
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-fill-hover">
            <div
              className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}

        {!canInstall && !failed && (
          <button
            type="button"
            onClick={openInstallPermissionSettings}
            className="m-0 w-full cursor-pointer rounded-[10px] border-0 bg-transparent p-0 text-left text-[12.5px] font-[500] text-text-secondary underline"
          >
            {t("updater.phone_permission") ||
              "Autorise Spotifit à installer des applications."}
          </button>
        )}

        <div className="flex items-center gap-[8px]">
          <button
            type="button"
            onClick={() => void startDownload()}
            disabled={downloading}
            className="flex h-[40px] flex-1 items-center justify-center gap-[8px] rounded-[12px] border-0 bg-emerald-400 px-[14px] text-[14px] font-[600] text-black active:bg-emerald-300 disabled:cursor-default disabled:opacity-60"
          >
            <Refresh1Line
              size={16}
              className={downloading ? "animate-spin" : undefined}
            />
            {downloading
              ? `${percent}%`
              : failed
                ? t("updater.card_retry") || "Réessayer"
                : opened
                  ? t("updater.phone_install") || "Installer la mise à jour"
                  : t("updater.card_download") || "Télécharger et installer"}
          </button>
        </div>
      </div>
    </div>
  );
}
