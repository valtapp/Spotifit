import type { ComponentType } from "react";
import { Search2Line, CloseCircleFill } from "@mingcute/react";
import { useScrollFade } from "@/shared/hooks";
import { isNativeShell } from "@/shared/utils/nativeShell";
import { cn } from "@/shared/lib";
import TextInput from "@/shared/ui/TextInput";
import { useTranslation } from "@/languages";
import {
  NavItem,
  GroupLabel,
  type SettingsNavIconProps,
} from "./SettingsNavItem";

export type { SettingsNavIconProps };

interface SettingsSidebarProps<T extends string> {
  groups: { labelKey: string; ids: T[] }[];
  activeTab: T;
  onSelect: (id: T) => void;
  labels: Record<T, string>;
  icons: Record<T, ComponentType<SettingsNavIconProps>>;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onClose: () => void;
}

export function SettingsSidebar<T extends string>({
  groups,
  activeTab,
  onSelect,
  labels,
  icons,
  searchQuery,
  onSearchChange,
}: SettingsSidebarProps<T>) {
  const { t } = useTranslation();
  const { attach, onScroll, style } = useScrollFade<HTMLElement>();
  // a phone shows the tabs as a row of chips above the page
  const phone = isNativeShell();

  if (phone) {
    return (
      <aside className="flex w-full shrink-0 flex-col font-sans">
        <div className="flex gap-[6px] overflow-x-auto px-[12px] pt-[12px] pb-[10px]">
          {groups
            .flatMap((group) => group.ids)
            .map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={id === activeTab}
                onClick={() => onSelect(id)}
                className={cn(
                  "shrink-0 cursor-pointer whitespace-nowrap rounded-full border-0 px-[13px] py-[7px] text-[12.5px] font-[600] transition-colors",
                  id === activeTab
                    ? "bg-white/[0.12] text-text-primary"
                    : "bg-fill/60 text-text-tertiary",
                )}
              >
                {labels[id]}
              </button>
            ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex min-h-0 w-[240px] shrink-0 flex-col font-sans">
      <div className="px-[12px] pt-[12px] pb-[12px]">
        <TextInput
          size="sm"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("settings.search_placeholder")}
          aria-label={t("settings.search_placeholder")}
          className="!gap-[8px] !rounded-item !border-transparent !bg-fill"
          icon={<Search2Line size={14} className="text-text-tertiary" />}
          rightSlot={
            searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-text-tertiary hover:text-text-primary"
              >
                <CloseCircleFill size={14} />
              </button>
            ) : null
          }
        />
      </div>

      <nav
        ref={attach}
        onScroll={onScroll}
        style={style}
        role="tablist"
        aria-label={t("settings.title")}
        className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-[10px] pt-[4px] pb-[12px]"
      >
        {groups.length === 0 ? (
          <p className="m-0 px-[8px] text-caption text-text-tertiary">
            {t("search.no_results")}
          </p>
        ) : (
          groups.map((group) => (
            <div
              key={group.labelKey}
              className="flex shrink-0 flex-col gap-[1px]"
            >
              <GroupLabel>{t(`settings.groups.${group.labelKey}`)}</GroupLabel>
              {group.ids.map((id) => (
                <NavItem
                  key={id}
                  role="tab"
                  icon={icons[id]}
                  label={labels[id]}
                  active={id === activeTab}
                  onClick={() => onSelect(id)}
                />
              ))}
            </div>
          ))
        )}
      </nav>
    </aside>
  );
}
