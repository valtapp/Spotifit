import { Link, useLocation } from "react-router-dom";
import { sidebarNavItems } from "@/features/navigation/data/navigation";
import { useTranslation } from "@/languages";
import { useModalStore } from "@/features/library";
import { cn } from "@/shared/lib";

export interface MobileTabBarProps {
  searchOpen: boolean;
  onSearchToggle: () => void;
}

// the desktop sidebar, laid out as a bar at the bottom of a phone screen
export function MobileTabBar({
  searchOpen,
  onSearchToggle,
}: MobileTabBarProps) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const settingsOpen = useModalStore((state) => state.settingsOpen);
  const toggleSettings = useModalStore((state) => state.toggleSettings);

  const isRouteActive = (href?: string) => {
    if (!href) return false;
    if (href === "/") return pathname === "/" || pathname === "/home";
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  return (
    <nav
      data-mobile-tab-bar
      className="relative z-[60] flex w-full shrink-0 items-stretch justify-around rounded-[14px] bg-bg-primary px-1 py-1"
    >
      {sidebarNavItems.map((item) => {
        const Icon = item.Icon;
        const label = t(`common.sidebar.${item.id}`) || item.label;
        const active =
          item.id === "search"
            ? searchOpen
            : item.id === "settings"
              ? settingsOpen
              : isRouteActive(item.href);

        const content = (
          <>
            <Icon
              size={24}
              className={cn(
                "transition-opacity duration-150 ease-out",
                active ? "opacity-100" : "opacity-60",
              )}
            />
            <span className="max-w-full truncate text-[10.5px] leading-none font-[600]">
              {label}
            </span>
          </>
        );

        const tabClass = cn(
          "flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] rounded-control border-0 bg-transparent py-[7px] cursor-pointer active:scale-[0.97] transition-[transform,color] duration-150",
          active ? "text-[#1ED760]" : "text-text-primary",
        );

        if (item.id === "search") {
          return (
            <button
              key={item.id}
              type="button"
              data-search-trigger
              aria-pressed={searchOpen}
              onClick={onSearchToggle}
              className={tabClass}
            >
              {content}
            </button>
          );
        }

        if (item.id === "settings") {
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={settingsOpen}
              onClick={toggleSettings}
              className={tabClass}
            >
              {content}
            </button>
          );
        }

        return (
          <Link
            key={item.id}
            to={item.href!}
            draggable={false}
            aria-current={active ? "page" : undefined}
            className={tabClass}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}
