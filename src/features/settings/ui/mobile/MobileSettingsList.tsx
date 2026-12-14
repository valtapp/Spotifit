import { useMemo, useState, type ComponentType } from "react";
import { CloseLine, Search2Line } from "@mingcute/react";
import TextInput from "@/shared/ui/TextInput";
import { PANEL_FILL_CLASS } from "@/shared/ui";
import { useTranslation } from "@/languages";
import { cn } from "@/shared/lib";
import type { SettingsNavIconProps } from "../SettingsNavItem";

/**
 * The phone entry screen: one list of settings, grouped like the mockup.
 * A tap opens one page. There is no sidebar and no column layout.
 */
export function MobileSettingsList<T extends string>({
  groups,
  labels,
  icons,
  values,
  onSelect,
  onClose,
}: {
  groups: { labelKey: string; ids: T[] }[];
  labels: Record<T, string>;
  icons: Record<T, ComponentType<SettingsNavIconProps>>;
  values?: Partial<Record<T, string>>;
  onSelect: (id: T) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const visibleGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .map((group) => ({
        ...group,
        ids: group.ids.filter(
          (id) => !q || labels[id].toLowerCase().includes(q),
        ),
      }))
      .filter((group) => group.ids.length > 0);
  }, [groups, labels, query]);

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col bg-bg-canvas font-sans">
      <div className="flex shrink-0 items-center justify-between gap-[12px] px-[18px] pt-[18px] pb-[4px]">
        <h2 className="m-0 text-[22px] leading-[28px] font-[600] tracking-[-0.015em] text-text-primary">
          {t("settings.title")}
        </h2>
        <button
          type="button"
          aria-label={t("common.close") || "Close"}
          onClick={onClose}
          className="inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-[14px] border-0 bg-transparent p-0 text-text-tertiary active:bg-fill"
        >
          <CloseLine size={20} />
        </button>
      </div>

      <div className="shrink-0 px-[14px] pt-[8px]">
        <TextInput
          size="sm"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("settings.search_placeholder")}
          aria-label={t("settings.search_placeholder")}
          className="!gap-[9px] !rounded-[15px] !border-transparent !bg-fill !px-[14px] !py-[12px]"
          icon={<Search2Line size={16} className="text-text-tertiary" />}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-[14px] pt-[18px] pb-[28px]">
        {visibleGroups.length === 0 ? (
          <p className="m-0 px-[6px] text-caption text-text-tertiary">
            {t("search.no_results")}
          </p>
        ) : (
          visibleGroups.map((group) => (
            <section key={group.labelKey} className="mb-[22px] last:mb-0">
              <p className="m-0 mb-[8px] ml-[6px] text-[12.5px] font-[600] text-text-tertiary">
                {t(`settings.groups.${group.labelKey}`)}
              </p>
              <div
                className={cn(
                  PANEL_FILL_CLASS,
                  "overflow-hidden rounded-[18px] p-0",
                )}
              >
                {group.ids.map((id, index) => {
                  const Icon = icons[id] as ComponentType<SettingsNavIconProps>;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelect(id)}
                      className={cn(
                        "flex min-h-[56px] w-full cursor-pointer items-center gap-[13px] border-0 bg-transparent px-[14px] py-[10px] text-left active:bg-white/[0.04]",
                        index > 0 && "border-t border-white/[0.07]",
                      )}
                    >
                      <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[10px] bg-black/[0.18] text-text-tertiary dark:bg-white/[0.06]">
                        <Icon size={15} weight="Bold" />
                      </span>
                      <span className="flex-1 truncate text-[15px] font-[500] text-text-primary">
                        {labels[id]}
                      </span>
                      {values?.[id] ? (
                        <span className="shrink-0 text-[13.5px] text-text-tertiary">
                          {values[id]}
                        </span>
                      ) : null}
                      <svg
                        aria-hidden
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        className="shrink-0 text-text-tertiary/70"
                      >
                        <path d="M9 6l6 6-6 6" />
                      </svg>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
