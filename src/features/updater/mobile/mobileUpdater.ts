/**
 * Android only: the release file, the download and the install run in the app
 * process, through the `SpotifitUpdater` native bridge. The desktop keeps its
 * Electron updater; nothing here runs in a browser or on the desktop.
 */

export const RELEASE_JSON_URL =
  "https://valtapp.github.io/nartya-updates/spotifit-release.json";

export interface MobileUpdaterBridge {
  installedVersion?: () => string;
  canInstall?: () => boolean;
  openInstallSettings?: () => void;
  checkForUpdate?: () => void;
  downloadAndInstall?: () => void;
}

export interface MobileUpdateCheck {
  available: boolean;
  version?: string;
  current?: string;
  sha256?: string;
  notes?: string;
  code?: string;
  error?: string;
}

export interface MobileUpdateProgress {
  percent: number;
  transferred: number;
  total: number;
}

export interface MobileInstallResult {
  ok: boolean;
  code?: string;
  message?: string;
  version?: string;
}

export type MobileUpdaterEvent =
  | ({ type: "check" } & MobileUpdateCheck)
  | ({ type: "progress" } & MobileUpdateProgress)
  | ({ type: "install" } & MobileInstallResult);

type CheckEvent = Extract<MobileUpdaterEvent, { type: "check" }>;
type InstallEvent = Extract<MobileUpdaterEvent, { type: "install" }>;

interface NativeUpdaterWindow {
  SpotifitUpdater?: MobileUpdaterBridge;
  __spotifitUpdaterEvent?: (raw: string) => void;
}

export function getMobileUpdater(): MobileUpdaterBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as NativeUpdaterWindow).SpotifitUpdater;
  if (!bridge?.checkForUpdate || !bridge.downloadAndInstall) return null;
  return bridge;
}

export function isMobileUpdaterAvailable(): boolean {
  return getMobileUpdater() !== null;
}

const listeners = new Set<(event: MobileUpdaterEvent) => void>();
let bound = false;

/** The native side answers through one global function; fan it out here. */
function bindNativeEvents(): void {
  if (bound || typeof window === "undefined") return;
  bound = true;
  (window as unknown as NativeUpdaterWindow).__spotifitUpdaterEvent = (
    raw: string,
  ) => {
    let event: MobileUpdaterEvent;
    try {
      event = JSON.parse(raw) as MobileUpdaterEvent;
    } catch {
      return;
    }
    if (!event || typeof event.type !== "string") return;
    for (const listener of listeners) {
      try {
        listener(event);
      } catch {
        // one broken listener must not stop the others
      }
    }
  };
}

export function subscribeMobileUpdater(
  listener: (event: MobileUpdaterEvent) => void,
): () => void {
  bindNativeEvents();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function nextEvent<T>(
  type: MobileUpdaterEvent["type"],
  timeoutMs: number,
): Promise<T | null> {
  bindNativeEvents();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      listeners.delete(listener);
      resolve(value);
    };
    const listener = (event: MobileUpdaterEvent) => {
      if (event.type === type) finish(event as T);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    listeners.add(listener);
  });
}

/** Asks Android if a newer version is published. Resolves when it answers. */
export async function checkMobileUpdate(): Promise<CheckEvent | null> {
  const bridge = getMobileUpdater();
  if (!bridge?.checkForUpdate) return null;
  const answer = nextEvent<CheckEvent>("check", 25_000);
  bridge.checkForUpdate();
  return answer;
}

/**
 * Downloads the APK, checks its sha256 and hands it to the installer.
 * Resolves once the installer is open or the install already failed.
 */
export async function downloadAndInstallMobile(): Promise<InstallEvent | null> {
  const bridge = getMobileUpdater();
  if (!bridge?.downloadAndInstall) return null;
  // a 7 MB APK on a slow network needs more than two minutes
  const answer = nextEvent<InstallEvent>("install", 300_000);
  bridge.downloadAndInstall();
  return answer;
}

/** False when the user must allow "install unknown apps" for Spotifit. */
export function canInstallApks(): boolean {
  const bridge = getMobileUpdater();
  if (!bridge?.canInstall) return true;
  try {
    return bridge.canInstall();
  } catch {
    return true;
  }
}

/** Opens the Android screen where Spotifit may be allowed to install apps. */
export function openInstallPermissionSettings(): void {
  getMobileUpdater()?.openInstallSettings?.();
}
