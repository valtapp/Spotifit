import { useState, useMemo, useEffect, useRef } from "react";
import { useOverlaySettingsStore } from "@/features/overlay";
import { motion } from "framer-motion";
import {
  CloseLine,
  DiscordFill,
  KeyboardFill,
  YoutubeFill,
} from "@mingcute/react";
import {
  Play,
  Palette,
  InfoCircle,
  Database,
  Widget5,
  UserCircle,
} from "@solar-icons/react";
import Dialog from "@/shared/ui/Dialog";
import { DialogHeader } from "@/shared/ui";
import { useScrollFade } from "@/shared/hooks";
import { cn } from "@/shared/lib/utils";
import { useTranslation, getTranslationsForAllLocales } from "@/languages";
import { useModalStore } from "@/features/library";
import {
  AccountTab,
  PlaybackTab,
  ShortcutsTab,
  AppearanceTab,
  StorageTab,
  AboutTab,
  OverlayTab,
  DiscordTab,
  YoutubeTab,
} from "./tabs";
import { SettingsSidebar, type SettingsNavIconProps } from "./SettingsSidebar";
import { MobileSettingsList } from "./mobile/MobileSettingsList";
import { APP_VERSION } from "@/shared/config/version";
import { registerBackHandler } from "@/shared/lib/backStack";
import { isNativeShell } from "@/shared/utils/nativeShell";

type TabId =
  | "Account"
  | "Playback"
  | "Shortcuts"
  | "Overlay"
  | "Discord"
  | "Youtube"
  | "Appearance"
  | "Storage"
  | "About";

const TAB_ICONS: Record<TabId, React.ComponentType<SettingsNavIconProps>> = {
  Account: UserCircle,
  Playback: Play,
  Shortcuts: KeyboardFill,
  Overlay: Widget5,
  Discord: DiscordFill,
  Youtube: YoutubeFill,
  Appearance: Palette,
  Storage: Database,
  About: InfoCircle,
};

type TabGroupKey =
  "account" | "player" | "interface" | "integrations" | "application";

const TAB_GROUPS: { labelKey: TabGroupKey; ids: TabId[] }[] = [
  { labelKey: "account", ids: ["Account"] },
  { labelKey: "player", ids: ["Playback", "Shortcuts"] },
  { labelKey: "interface", ids: ["Appearance", "Overlay"] },
  { labelKey: "integrations", ids: ["Youtube", "Discord"] },
  { labelKey: "application", ids: ["Storage", "About"] },
];

// a phone has no desktop overlay, no Discord RPC and no keyboard shortcuts
const PHONE_HIDDEN_TABS: TabId[] = ["Shortcuts", "Overlay", "Discord"];

const SETTING_ITEMS: { tabId: TabId; titleKey: string; descKey?: string }[] = [
  { tabId: "Appearance", titleKey: "settings.sidebar.title" },
  {
    tabId: "Appearance",
    titleKey: "settings.sidebar.show_cached.title",
    descKey: "settings.sidebar.show_cached.description",
  },
  {
    tabId: "Appearance",
    titleKey: "settings.sidebar.show_local.title",
    descKey: "settings.sidebar.show_local.description",
  },
  {
    tabId: "Appearance",
    titleKey: "settings.sidebar.pinned_only.title",
    descKey: "settings.sidebar.pinned_only.description",
  },
  // Playback
  {
    tabId: "Playback",
    titleKey: "settings.autoplay_similar.title",
    descKey: "settings.autoplay_similar.description",
  },
  {
    tabId: "Playback",
    titleKey: "settings.track_double_click.title",
    descKey: "settings.track_double_click.description",
  },
  {
    tabId: "Playback",
    titleKey: "settings.default_playback_context.title",
    descKey: "settings.default_playback_context.description",
  },
  {
    tabId: "Playback",
    titleKey: "settings.audio.pause_on_device_change.title",
    descKey: "settings.audio.pause_on_device_change.description",
  },

  // Shortcuts
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.global_section",
    descKey: "settings.shortcuts.global_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.main_app_section",
    descKey: "settings.shortcuts.main_app_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.miniplayer_section",
    descKey: "settings.shortcuts.miniplayer_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.toggle_overlay",
    descKey: "settings.shortcuts.toggle_overlay_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.quick_like_song",
    descKey: "settings.shortcuts.quick_like_song_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.play_pause",
    descKey: "settings.shortcuts.play_pause_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.next_track",
    descKey: "settings.shortcuts.next_track_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.prev_track",
    descKey: "settings.shortcuts.prev_track_desc",
  },
  {
    tabId: "Shortcuts",
    titleKey: "settings.shortcuts.like_track",
    descKey: "settings.shortcuts.like_track_desc",
  },

  // Overlay
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.position.title",
    descKey: "settings.overlay.position.description",
  },
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.show_lyrics.title",
    descKey: "settings.overlay.show_lyrics.description",
  },
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.auto_show_on_minimize.title",
    descKey: "settings.overlay.auto_show_on_minimize.description",
  },
  {
    tabId: "Overlay",
    titleKey: "settings.overlay.always_on_top.title",
    descKey: "settings.overlay.always_on_top.description",
  },

  // Discord
  {
    tabId: "Discord",
    titleKey: "settings.discord.enable.title",
    descKey: "settings.discord.enable.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_timeline.title",
    descKey: "settings.discord.show_timeline.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_artwork.title",
    descKey: "settings.discord.show_artwork.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_artist_image.title",
    descKey: "settings.discord.show_artist_image.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_paused.title",
    descKey: "settings.discord.show_paused.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_button.title",
    descKey: "settings.discord.show_button.description",
  },
  {
    tabId: "Discord",
    titleKey: "settings.discord.show_download_button.title",
    descKey: "settings.discord.show_download_button.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.account_playback.title",
    descKey: "settings.youtube.account_playback.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.prompt_sign_in.title",
    descKey: "settings.youtube.prompt_sign_in.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.sync_library.title",
    descKey: "settings.youtube.sync_library.description",
  },
  {
    tabId: "Youtube",
    titleKey: "settings.youtube.sign_out_with_liner.title",
    descKey: "settings.youtube.sign_out_with_liner.description",
  },

  // Appearance
  {
    tabId: "Appearance",
    titleKey: "settings.language.label",
    descKey: "settings.language.description",
  },
  {
    tabId: "Appearance",
    titleKey: "settings.theme.title",
    descKey: "settings.theme.description",
  },

  // Storage
  {
    tabId: "Storage",
    titleKey: "settings.storage.title",
    descKey: "settings.storage.description",
  },
  { tabId: "Storage", titleKey: "settings.storage.usage_title" },
  {
    tabId: "Storage",
    titleKey: "settings.storage.open_folder",
    descKey: "settings.storage.open_folder_description",
  },
  {
    tabId: "Storage",
    titleKey: "settings.storage.sign_out_choice",
    descKey: "settings.storage.sign_out_choice_ask",
  },
  { tabId: "Storage", titleKey: "settings.storage.downloads_title" },
  { tabId: "Storage", titleKey: "settings.storage.categories.liked" },
  { tabId: "Storage", titleKey: "settings.storage.categories.local" },
  { tabId: "Storage", titleKey: "settings.storage.categories.shared" },
  { tabId: "Storage", titleKey: "settings.storage.downloads_limit" },
  {
    tabId: "Storage",
    titleKey: "settings.storage.cache_row_title",
    descKey: "settings.storage.cache_row_desc",
  },
  { tabId: "Storage", titleKey: "settings.storage.cache_limit" },
  {
    tabId: "Storage",
    titleKey: "settings.storage.cached_in_library",
    descKey: "settings.storage.cached_in_library_desc",
  },

  // About
  {
    tabId: "About",
    titleKey: "settings.about.liner",
    descKey: "common.app.version",
  },
  { tabId: "About", titleKey: "settings.notifications.test_button" },
];

const MASCOT_CLICKS = 5;
const MASCOT_CLICK_GAP_MS = 600;

export default function SettingsModal() {
  const { t } = useTranslation();
  // on a phone the settings take the whole screen, tabs on top
  const phone = isNativeShell();
  const open = useModalStore((state) => state.settingsOpen);
  const close = useModalStore((state) => state.closeSettings);

  const [activeTab, setActiveTab] = useState<TabId>("Playback");
  const [searchQuery, setSearchQuery] = useState("");
  // null shows the phone list screen, a tab id shows one settings page
  const [mobileTab, setMobileTab] = useState<TabId | null>(null);

  const handleClose = () => {
    setSearchQuery("");
    setMobileTab(null);
    close();
  };

  useEffect(() => {
    if (!phone || mobileTab === null) return;
    // on a phone, back returns to the settings list before closing settings
    return registerBackHandler(() => {
      setSearchQuery("");
      setMobileTab(null);
      return true;
    });
  }, [phone, mobileTab]);

  // the easter egg: five quick clicks on the overlay tab reveal the pixel mascot's switch
  const overlayClicks = useRef({ count: 0, at: 0 });
  const selectTab = (id: TabId) => {
    setActiveTab(id);
    const clicks = overlayClicks.current;
    if (id !== "Overlay") {
      clicks.count = 0;
      return;
    }
    const now = Date.now();
    clicks.count = now - clicks.at < MASCOT_CLICK_GAP_MS ? clicks.count + 1 : 1;
    clicks.at = now;
    if (clicks.count >= MASCOT_CLICKS) {
      clicks.count = 0;
      useOverlaySettingsStore.getState().unlockMascot();
    }
  };

  const tabLabels: Record<TabId, string> = {
    Account: t("settings.tabs.account") || "Account",
    Playback: t("settings.tabs.playback"),
    Shortcuts: t("settings.tabs.shortcuts") || "Shortcuts",
    Overlay: t("settings.tabs.overlay") || "Overlay",
    Discord: t("settings.tabs.discord") || "Discord RPC",
    Youtube: t("settings.tabs.youtube") || "YouTube",
    Appearance: t("settings.tabs.appearance"),
    Storage: t("settings.tabs.storage"),
    About: t("settings.tabs.about"),
  };

  const tabDescriptions: Record<TabId, string> = {
    Account: t("settings.account.description"),
    Playback: t("settings.playback.description"),
    Shortcuts:
      t("settings.shortcuts.description") ||
      "System-wide and player keyboard shortcuts.",
    Overlay:
      t("settings.overlay.description") ||
      "Desktop overlay behavior, position and lyrics display.",
    Discord:
      t("settings.discord.description") ||
      "Show what you're listening to on Discord with artwork, artist badge and progress bar.",
    Youtube:
      t("settings.youtube.description") ||
      "Sign in to your YouTube account to prevent playback errors.",
    Appearance: t("settings.theme.description"),
    Storage: t("settings.storage.description"),
    About: t("settings.about.tagline"),
  };

  const matchingTabIds = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const query = searchQuery.toLowerCase().trim();
    const set = new Set<TabId>();

    const TAB_LABEL_KEYS: Record<TabId, string> = {
      Account: "settings.tabs.account",
      Playback: "settings.tabs.playback",
      Shortcuts: "settings.tabs.shortcuts",
      Overlay: "settings.tabs.overlay",
      Discord: "settings.tabs.discord",
      Youtube: "settings.tabs.youtube",
      Appearance: "settings.theme.title",
      Storage: "settings.tabs.storage",
      About: "settings.tabs.about",
    };

    const TAB_DESC_KEYS: Record<TabId, string> = {
      Account: "settings.account.description",
      Playback: "settings.playback.description",
      Shortcuts: "settings.shortcuts.description",
      Overlay: "settings.overlay.description",
      Discord: "settings.discord.description",
      Youtube: "settings.youtube.description",
      Appearance: "settings.theme.description",
      Storage: "settings.storage.description",
      About: "settings.about.tagline",
    };

    (Object.keys(TAB_LABEL_KEYS) as TabId[]).forEach((tabId) => {
      const texts = [
        ...getTranslationsForAllLocales(TAB_LABEL_KEYS[tabId]),
        ...getTranslationsForAllLocales(TAB_DESC_KEYS[tabId]),
      ];
      if (texts.some((txt) => txt.toLowerCase().includes(query))) {
        set.add(tabId);
      }
    });

    SETTING_ITEMS.forEach((item) => {
      const texts = [
        ...getTranslationsForAllLocales(item.titleKey),
        ...(item.descKey ? getTranslationsForAllLocales(item.descKey) : []),
      ];
      if (texts.some((txt) => txt.toLowerCase().includes(query))) {
        set.add(item.tabId);
      }
    });

    return set;
  }, [searchQuery]);

  const visibleGroups = useMemo(() => {
    if (!phone) return TAB_GROUPS;
    return TAB_GROUPS.map((group) => ({
      ...group,
      ids: group.ids.filter((id) => !PHONE_HIDDEN_TABS.includes(id)),
    })).filter((group) => group.ids.length > 0);
  }, [phone]);

  const filteredGroups = useMemo(() => {
    if (!matchingTabIds) return visibleGroups;

    return visibleGroups
      .map((group) => {
        const ids = group.ids.filter((id) => matchingTabIds.has(id));
        return { ...group, ids };
      })
      .filter((group) => group.ids.length > 0);
  }, [matchingTabIds, visibleGroups]);

  useEffect(() => {
    if (!searchQuery.trim()) return;
    if (
      matchingTabIds &&
      matchingTabIds.size > 0 &&
      !matchingTabIds.has(activeTab)
    ) {
      const firstMatch = visibleGroups
        .flatMap((g) => g.ids)
        .find((id) => matchingTabIds.has(id));
      if (firstMatch) {
        setActiveTab(firstMatch);
      }
    }
  }, [searchQuery, matchingTabIds, activeTab, visibleGroups]);

  const {
    attach: attachContentFade,
    onScroll: onContentScroll,
    style: contentFadeStyle,
  } = useScrollFade<HTMLDivElement>();

  const page = (
    <div
      className={
        phone
          ? "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg-surface dark:bg-bg-elevated"
          : "relative my-[8px] mr-[8px] flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] rounded-l-[8px] bg-bg-surface dark:bg-bg-elevated"
      }
    >
      {phone ? (
        <div className="flex shrink-0 items-center gap-[6px] px-[8px] pt-[10px] pb-[4px]">
          <button
            type="button"
            aria-label={t("common.back") || "Retour"}
            onClick={() => {
              setSearchQuery("");
              setMobileTab(null);
            }}
            className="inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-[14px] border-0 bg-transparent p-0 text-text-primary active:bg-fill"
          >
            <svg
              aria-hidden
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <h2 className="m-0 min-w-0 flex-1 truncate text-[19px] font-[600] tracking-[-0.015em] text-text-primary">
            {tabLabels[activeTab]}
          </h2>
          <button
            type="button"
            aria-label={t("common.close") || "Close"}
            onClick={handleClose}
            className="inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-[14px] border-0 bg-transparent p-0 text-text-tertiary active:bg-fill"
          >
            <CloseLine size={18} />
          </button>
        </div>
      ) : (
        <DialogHeader
          className="shrink-0 px-[20px] pt-[20px] pb-[16px]"
          title={tabLabels[activeTab]}
          description={tabDescriptions[activeTab]}
          trailing={
            <button
              type="button"
              aria-label={t("common.close") || "Close"}
              onClick={handleClose}
              className="-mt-[2px] -mr-[6px] inline-flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-control border-0 bg-transparent p-0 text-text-tertiary transition-colors hover:bg-fill hover:text-text-primary"
            >
              <CloseLine size={17} />
            </button>
          }
        />
      )}

      {phone && tabDescriptions[activeTab] ? (
        <p className="m-0 shrink-0 px-[20px] pb-[6px] text-caption leading-[17px] text-text-tertiary">
          {tabDescriptions[activeTab]}
        </p>
      ) : null}

      <div
        ref={attachContentFade}
        onScroll={onContentScroll}
        style={contentFadeStyle}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto",
          phone && "overflow-x-hidden",
        )}
      >
        <div
          className={cn(
            "flex w-full flex-col font-sans",
            phone
              ? "px-[20px] pt-[8px] pb-[28px]"
              : "min-h-full px-[20px] pt-[2px] pb-[20px]",
          )}
        >
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={cn("flex flex-col", !phone && "flex-1")}
          >
            {activeTab === "Account" && (
              <AccountTab searchQuery={searchQuery} />
            )}
            {activeTab === "Playback" && (
              <PlaybackTab searchQuery={searchQuery} />
            )}
            {activeTab === "Shortcuts" && (
              <ShortcutsTab searchQuery={searchQuery} />
            )}
            {activeTab === "Overlay" && (
              <OverlayTab searchQuery={searchQuery} />
            )}
            {activeTab === "Discord" && (
              <DiscordTab searchQuery={searchQuery} />
            )}
            {activeTab === "Youtube" && (
              <YoutubeTab searchQuery={searchQuery} />
            )}
            {activeTab === "Appearance" && (
              <AppearanceTab searchQuery={searchQuery} />
            )}
            {activeTab === "Storage" && (
              <StorageTab searchQuery={searchQuery} />
            )}
            {activeTab === "About" && <AboutTab searchQuery={searchQuery} />}
          </motion.div>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (!next ? handleClose() : undefined)}
      maxWidth={phone ? "100%" : 940}
      fullscreen={phone}
      className={
        phone
          ? "p-0 h-full flex-col overflow-hidden bg-bg-canvas backdrop-blur-none backdrop-saturate-100"
          : "p-0 h-[720px] max-h-[90vh] flex-row overflow-hidden bg-bg-canvas backdrop-blur-none backdrop-saturate-100"
      }
    >
      {phone ? (
        mobileTab === null ? (
          <MobileSettingsList
            groups={filteredGroups}
            labels={tabLabels}
            icons={TAB_ICONS}
            values={{ About: APP_VERSION }}
            onSelect={(id) => {
              // the list picks the page: the header and the body both follow it
              setActiveTab(id);
              setMobileTab(id);
            }}
            onClose={handleClose}
          />
        ) : (
          page
        )
      ) : (
        <>
          {/* the sidebar sits on the black canvas, the page in its own card beside it */}
          <SettingsSidebar
            groups={filteredGroups}
            activeTab={activeTab}
            onSelect={selectTab}
            labels={tabLabels}
            icons={TAB_ICONS}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onClose={handleClose}
          />
          {page}
        </>
      )}
    </Dialog>
  );
}
