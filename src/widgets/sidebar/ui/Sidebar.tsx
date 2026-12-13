import { memo } from "react";
import { Link } from "react-router-dom";
import { SidebarStatusBadge } from "@/features/connectivity";
import { SidebarLibrary } from "./SidebarLibrary";
import { SidebarNavItems } from "./SidebarNavItems";
import { SidebarSettingsButton } from "./SidebarSettingsButton";

export interface SidebarProps {
  searchOpen: boolean;
  onSearchToggle: () => void;
}

function Sidebar({ searchOpen, onSearchToggle }: SidebarProps) {
  return (
    <div className="h-full w-[56px] flex flex-col items-center gap-[6px]">
      <div className="w-full min-h-0 flex flex-col">
        <nav className="shrink-0 flex flex-col items-center gap-[8px] pt-[11px] pb-[14px]">
          <Link
            to="/"
            aria-label="Spotifit"
            draggable={false}
            className="mb-[9px] flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 48 48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Spotifit"
              className="h-[30px] w-[30px] select-none"
            >
              <circle cx="24" cy="24" r="22" fill="#1ED760" />
              <path
                d="M13.5 19.2C20.2 17.2 29.5 17.6 35.4 21.1"
                stroke="#111111"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M15.4 25.6C20.9 24.0 28.4 24.4 33.4 27.3"
                stroke="#111111"
                strokeWidth="3.0"
                strokeLinecap="round"
              />
              <path
                d="M17.2 31.6C21.6 30.3 27.6 30.7 31.5 33.0"
                stroke="#111111"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </Link>
          <SidebarNavItems
            searchOpen={searchOpen}
            onSearchToggle={onSearchToggle}
          />
          <SidebarSettingsButton />
        </nav>

        <SidebarLibrary />
      </div>

      <div className="mt-auto shrink-0 flex flex-col items-center pb-[6px]">
        <SidebarStatusBadge />
      </div>
    </div>
  );
}

export default memo(Sidebar);
