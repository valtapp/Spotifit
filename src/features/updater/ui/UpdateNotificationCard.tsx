import { useTranslation } from "@/languages";
import { isNativeShell } from "@/shared/utils/nativeShell";
import { useUpdaterStore } from "../store/updaterStore";
import {
  canInstallApks,
  isMobileUpdaterAvailable,
  openInstallPermissionSettings,
} from "../mobile/mobileUpdater";

/**
 * In-app update notification shown in Settings → About.
 * The download and the install both happen inside Spotifit, no browser.
 */
export default function UpdateNotificationCard() {
  const { t } = useTranslation();
  const status = useUpdaterStore((state) => state.status);
  const updateInfo = useUpdaterStore((state) => state.updateInfo);
  const progress = useUpdaterStore((state) => state.downloadProgress);
  const error = useUpdaterStore((state) => state.error);
  const startDownload = useUpdaterStore((state) => state.startDownload);
  const installUpdate = useUpdaterStore((state) => state.installUpdate);

  // a phone installs through Android: the wording names the system installer
  const phone = isNativeShell() && isMobileUpdaterAvailable();
  const canInstall = phone ? canInstallApks() : true;

  if (!updateInfo || status === "idle" || status === "checking") return null;

  const version = `v${updateInfo.version}`;
  const percent = Math.max(0, Math.min(100, progress?.percent ?? 0));
  const ready = status === "downloaded";
  const failed = status === "error";

  return (
    <div className="mb-[16px] flex w-full flex-col gap-[10px] rounded-panel border border-emerald-400/40 bg-emerald-400/10 p-[18px]">
      <div className="flex items-center gap-[8px]">
        <span className="size-[8px] rounded-full bg-emerald-400" />
        <span className="text-title font-[600] text-text-primary">
          {ready
            ? t("updater.card_ready_title") || "Mise à jour prête"
            : t("updater.card_title") || "Mise à jour disponible"}
        </span>
        <span className="rounded-full bg-fill-hover px-[8px] py-[1px] text-label font-[600] text-text-primary">
          {version}
        </span>
      </div>

      <span className="text-body text-text-secondary">
        {failed
          ? `${t("updater.card_error") || "La mise à jour a échoué."} ${error ?? ""}`
          : ready
            ? phone
              ? t("updater.phone_ready_desc") ||
                "L'installateur Android est ouvert. Confirme l'installation."
              : t("updater.card_ready_desc", { version }) ||
                `Redémarre Spotifit pour installer la version ${version}.`
            : status === "downloading"
              ? t("updater.card_downloading_desc", { version }) ||
                `Téléchargement de ${version}…`
              : t("updater.card_desc", { version }) ||
                `Spotifit ${version} est prête. Installe-la directement depuis l'application.`}
      </span>

      {status === "downloading" && (
        <div className="h-[6px] w-full overflow-hidden rounded-full bg-fill-hover">
          <div
            className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {phone && !canInstall && !failed && (
        <button
          type="button"
          onClick={openInstallPermissionSettings}
          className="w-full cursor-pointer rounded-item border border-emerald-400/40 bg-transparent px-[12px] py-[8px] text-left text-label font-[500] text-text-secondary"
        >
          {t("updater.phone_permission") ||
            "Autorise Spotifit à installer des applications."}
        </button>
      )}

      <div className="flex flex-wrap items-center gap-[8px]">
        {ready ? (
          <button
            type="button"
            onClick={() => void installUpdate()}
            className="flex h-[38px] items-center rounded-item border-0 bg-emerald-400 px-[16px] text-title font-[600] text-black transition-colors hover:bg-emerald-300"
          >
            {phone
              ? t("updater.phone_install") || "Installer la mise à jour"
              : t("updater.card_restart") || "Redémarrer et installer"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startDownload()}
            disabled={status === "downloading"}
            className="flex h-[38px] items-center rounded-item border-0 bg-emerald-400 px-[16px] text-title font-[600] text-black transition-colors hover:bg-emerald-300 disabled:cursor-default disabled:opacity-60"
          >
            {status === "downloading"
              ? `${percent}%`
              : failed
                ? t("updater.card_retry") || "Réessayer"
                : t("updater.card_download") || "Télécharger et installer"}
          </button>
        )}
      </div>
    </div>
  );
}
