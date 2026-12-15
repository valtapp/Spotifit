import { create } from "zustand";
import type { UpdateInfo, UpdateDownloadProgress } from "@/../electron/preload";
import {
  canInstallApks,
  checkMobileUpdate,
  downloadAndInstallMobile,
  getMobileUpdater,
  openInstallPermissionSettings,
  subscribeMobileUpdater,
} from "../mobile/mobileUpdater";

export type UpdaterStatus =
  "idle" | "checking" | "available" | "downloading" | "downloaded" | "error";

export interface UpdaterState {
  status: UpdaterStatus;
  updateInfo: UpdateInfo | null;
  isDialogOpen: boolean;
  downloadProgress: UpdateDownloadProgress | null;
  error: string | null;
  dismissedVersion: string | null;

  // actions
  checkForUpdates: () => Promise<void>;
  skipUpdate: () => void;
  openDialog: () => void;
  startDownload: () => Promise<void>;
  installUpdate: () => Promise<void>;
  reset: () => void;
  initUpdaterListeners: () => () => void;
  /** Android only: binds the native update events. Safe to call twice. */
  initMobileUpdater: () => void;
  /** Android only: true when the user must allow installs for Spotifit. */
  installPermissionMissing: () => boolean;
  openInstallSettings: () => void;
}

function messageOf(err: unknown, fallback: string): string {
  return (err instanceof Error && err.message) || fallback;
}

/** The message the phone shows: the system code first, then its detail. */
function installErrorText(code?: string, message?: string): string {
  const label = code?.trim() || "INSTALL_FAILED";
  const detail = message?.trim();
  return detail ? `${label} · ${detail}` : label;
}

let mobileBound = false;

export const useUpdaterStore = create<UpdaterState>((set, get) => ({
  status: "idle",
  updateInfo: null,
  isDialogOpen: false,
  downloadProgress: null,
  error: null,
  dismissedVersion: null,

  checkForUpdates: async () => {
    // a phone has no Electron bridge: Android answers through its own bridge
    if (getMobileUpdater()) {
      set({ status: "checking", error: null });
      const res = await checkMobileUpdate();
      if (!res) {
        set({
          status: "error",
          error: "the app did not answer the update check",
        });
        return;
      }
      if (res.error) {
        set({ status: "error", error: installErrorText(res.code, res.error) });
        return;
      }
      if (res.available && res.version) {
        set({
          status: "available",
          updateInfo: {
            version: res.version,
            releaseNotes: res.notes,
          },
          isDialogOpen: false,
          error: null,
        });
      } else {
        set({ status: "idle", updateInfo: null, error: null });
      }
      return;
    }

    const electron = window.linerElectron;
    if (!electron?.checkForUpdates) return;

    set({ status: "checking", error: null });
    try {
      const res = await electron.checkForUpdates();
      if (res.available && res.version) {
        const info: UpdateInfo = {
          version: res.version,
          releaseNotes: res.releaseNotes,
        };
        const isDismissed = get().dismissedVersion === res.version;
        set({
          status: "available",
          updateInfo: info,
          isDialogOpen: !isDismissed,
          error: null,
        });
      } else {
        set({ status: "idle", error: res.error || null });
      }
    } catch (err) {
      set({
        status: "error",
        error: messageOf(err, "Failed to check for updates"),
      });
    }
  },

  skipUpdate: () => {
    const version = get().updateInfo?.version ?? null;
    set({ isDialogOpen: false, dismissedVersion: version });
  },

  openDialog: () => {
    if (get().updateInfo) {
      set({ isDialogOpen: true });
    }
  },

  startDownload: async () => {
    if (getMobileUpdater()) {
      set({
        isDialogOpen: false,
        status: "downloading",
        downloadProgress: null,
        error: null,
      });
      const res = await downloadAndInstallMobile();
      if (!res) {
        // no answer in time: say so instead of staying on "downloading" forever
        set({
          status: "error",
          error: "UPDATE_TIMEOUT · the Android updater did not answer",
        });
        return;
      }
      if (!res.ok) {
        set({
          status: "error",
          error: installErrorText(res.code, res.message),
        });
      }
      return;
    }

    const electron = window.linerElectron;
    if (!electron?.downloadUpdate) return;

    set({ isDialogOpen: false, status: "downloading", error: null });
    try {
      const res = await electron.downloadUpdate();
      if (!res.success && res.error) {
        set({ status: "error", error: res.error });
      }
    } catch (err) {
      set({ status: "error", error: messageOf(err, "Download failed") });
    }
  },

  installUpdate: async () => {
    if (getMobileUpdater()) {
      // the APK is verified and kept: Android opens its installer again
      await get().startDownload();
      return;
    }

    const electron = window.linerElectron;
    if (!electron?.quitAndInstall) return;
    try {
      await electron.quitAndInstall();
    } catch (err) {
      set({ status: "error", error: messageOf(err, "Installation failed") });
    }
  },

  reset: () => {
    set({
      status: "idle",
      updateInfo: null,
      isDialogOpen: false,
      downloadProgress: null,
      error: null,
    });
  },

  initMobileUpdater: () => {
    if (mobileBound || !getMobileUpdater()) return;
    mobileBound = true;
    subscribeMobileUpdater((event) => {
      if (event.type === "check") {
        if (event.available && event.version) {
          set({
            status: "available",
            updateInfo: {
              version: event.version,
              releaseNotes: event.notes,
            },
            error: null,
          });
        } else if (event.error) {
          set({
            status: "error",
            error: installErrorText(event.code, event.error),
          });
        } else {
          set({ status: "idle", updateInfo: null, error: null });
        }
        return;
      }
      if (event.type === "progress") {
        set({
          status: "downloading",
          downloadProgress: {
            percent: Math.max(0, Math.min(100, event.percent ?? 0)),
            transferred: event.transferred ?? 0,
            total: event.total ?? 0,
            bytesPerSecond: 0,
          },
        });
        return;
      }
      if (event.type === "install") {
        if (event.ok) {
          set({ status: "downloaded", error: null });
        } else {
          const known = get().updateInfo;
          const info =
            known ??
            (event.version
              ? { version: event.version, releaseNotes: "" }
              : null);
          set({
            status: "error",
            error: installErrorText(event.code, event.message),
            ...(info ? { updateInfo: info } : {}),
          });
        }
      }
    });
  },

  installPermissionMissing: () => !canInstallApks(),

  openInstallSettings: () => {
    openInstallPermissionSettings();
  },

  initUpdaterListeners: () => {
    const electron = window.linerElectron;
    if (!electron) return () => {};

    const unsubAvailable = electron.onUpdateAvailable?.((info) => {
      const isDismissed = get().dismissedVersion === info.version;
      set({
        status: "available",
        updateInfo: info,
        isDialogOpen: !isDismissed,
        error: null,
      });
    });

    const unsubProgress = electron.onUpdateDownloadProgress?.((progress) => {
      set({
        status: "downloading",
        downloadProgress: progress,
      });
    });

    const unsubDownloaded = electron.onUpdateDownloaded?.((info) => {
      set({
        status: "downloaded",
        updateInfo: {
          version: info.version,
          ...get().updateInfo,
        },
      });
    });

    const unsubError = electron.onUpdateError?.((err) => {
      set({
        status: "error",
        error: err.message,
      });
    });

    return () => {
      unsubAvailable?.();
      unsubProgress?.();
      unsubDownloaded?.();
      unsubError?.();
    };
  },
}));
