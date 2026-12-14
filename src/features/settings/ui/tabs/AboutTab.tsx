import { useMemo } from "react";
import { Refresh1Line } from "@mingcute/react";
import { useTranslation, getTranslationsForAllLocales } from "@/languages";
import logo from "@/assets/logo.svg";
import { AboutBackdrop } from "./AboutBackdrop";
import { useAboutAppVersion } from "./useAboutAppVersion";
import UpdateNotificationCard from "@/features/updater/ui/UpdateNotificationCard";
import { cn } from "@/shared/lib/utils";
import { isNativeShell } from "@/shared/utils/nativeShell";

export function AboutTab({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  // a narrow screen gets the same card, with tighter padding
  const phone = isNativeShell();
  const { appVersion, checkingUpdate, lastCheckedTime, handleCheckUpdates } =
    useAboutAppVersion();

  const isMatch = useMemo(() => {
    if (!searchQuery?.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const searchableKeys = [
      "settings.about.liner",
      "settings.about.tagline",
      "settings.about.updates_title",
      "settings.about.build_info",
    ];
    return searchableKeys.some((k) =>
      getTranslationsForAllLocales(k).some((txt) =>
        txt.toLowerCase().includes(q),
      ),
    );
  }, [searchQuery]);

  if (!isMatch) return null;

  return (
    <div className="flex w-full flex-col">
      <UpdateNotificationCard />
      <div
        className={cn(
          "relative flex w-full flex-col overflow-hidden bg-fill-subtle",
          phone
            ? "min-h-[240px] rounded-[16px] p-[20px]"
            : "min-h-[340px] rounded-panel p-[28px]",
        )}
      >
        <AboutBackdrop />
        <div className="relative flex items-start justify-between">
          <div className="flex flex-col items-start gap-[8px]">
            <img
              src={logo}
              alt="Spotifit"
              width={40}
              height={40}
              className="h-[40px] w-[40px]"
              draggable={false}
            />
            <span className="font-montserrat text-[22px] font-[700] leading-none text-text-primary">
              {t("settings.about.liner")}
            </span>
          </div>
          <span className="inline-flex h-[34px] items-center gap-[8px] rounded-full bg-fill-hover px-[14px] text-label font-[600] text-text-primary select-none">
            <span className="size-[8px] rounded-full bg-emerald-400" />v
            {appVersion}
          </span>
        </div>

        <div className="relative mt-auto flex flex-col items-start gap-[10px] pt-[40px]">
          <span className="text-body text-text-secondary select-none">
            {`Client ${appVersion}`}
            {lastCheckedTime ? ` · ${lastCheckedTime}` : ""}
          </span>
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={checkingUpdate}
            className={cn(
              "flex h-[42px] items-center gap-[10px] rounded-item border-0 bg-text-primary/85 px-[18px] text-title font-[500] text-bg-primary transition-colors hover:bg-text-primary disabled:cursor-default disabled:opacity-70",
              phone && "w-full justify-center",
            )}
          >
            <Refresh1Line
              size={18}
              className={checkingUpdate ? "animate-spin" : undefined}
            />
            {checkingUpdate
              ? t("settings.about.checking_updates")
              : t("settings.about.check_updates")}
          </button>
        </div>
      </div>
    </div>
  );
}
