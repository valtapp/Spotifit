import { app, net, type BrowserWindow } from "electron";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { autoUpdater } from "electron-updater";
import { UPDATES_DISABLED } from "./channel.js";
import { errorText } from "./errors.js";
import { handleTrusted } from "./ipc-guard.js";
import { logger } from "./logger.js";

const MANIFEST_URL =
  "https://valtapp.github.io/nartya-updates/spotifit-release.json";
const CHECK_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 300_000;

interface SpotifitManifest {
  version?: string;
  windowsVersion?: string;
  windowsUrl?: string;
  windowsSha256?: string;
  notes?: string;
  sizeMb?: number;
}

function versionParts(value: string): number[] {
  return value
    .replace(/^v/i, "")
    .split(".")
    .map((part) => parseInt(part, 10) || 0);
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = versionParts(latest);
  const b = versionParts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export function registerUpdaterIpc(getMainWindow: () => BrowserWindow | null) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  // fallback update path: read spotifit-release.json and install the setup
  // ourselves, so builds without app-update.yml can still update in-app
  let manifestUpdate: SpotifitManifest | null = null;
  let manifestInstallerPath: string | null = null;

  const sendProgress = (progress: {
    percent: number;
    transferred: number;
    total: number;
    bytesPerSecond: number;
  }) => {
    getMainWindow()?.webContents.send("updater:download-progress", progress);
  };

  autoUpdater.on("update-available", (info) => {
    getMainWindow()?.webContents.send("updater:update-available", {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes:
        typeof info.releaseNotes === "string" ? info.releaseNotes : undefined,
    });
  });

  autoUpdater.on("download-progress", (progressObj) => {
    sendProgress({
      percent: Math.round(progressObj.percent * 10) / 10,
      transferred: progressObj.transferred,
      total: progressObj.total,
      bytesPerSecond: progressObj.bytesPerSecond,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    getMainWindow()?.webContents.send("updater:update-downloaded", {
      version: info.version,
    });
  });

  autoUpdater.on("error", (err) => {
    logger.error("updater", "autoUpdater error:", err?.message || err);
    getMainWindow()?.webContents.send("updater:error", {
      message: err?.message || "Update check failed",
    });
  });

  const hasUpdateConfig = () =>
    app.isPackaged &&
    fs.existsSync(path.join(process.resourcesPath, "app-update.yml"));

  async function readManifest(): Promise<SpotifitManifest | null> {
    const res = await net.fetch(`${MANIFEST_URL}?t=${Date.now()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    } as RequestInit);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as SpotifitManifest;
  }

  async function checkManifest(): Promise<{
    available: boolean;
    version?: string;
    releaseNotes?: string;
    error?: string;
  }> {
    try {
      const manifest = await readManifest();
      const latest = String(
        manifest?.windowsVersion || manifest?.version || "",
      ).trim();
      if (!latest || !manifest?.windowsUrl) return { available: false };
      if (!isNewerVersion(latest, app.getVersion()))
        return { available: false };
      manifestUpdate = manifest;
      return {
        available: true,
        version: latest.replace(/^v/i, ""),
        releaseNotes: manifest.notes,
      };
    } catch (err) {
      return {
        available: false,
        error: errorText(err) || "Failed to check for updates",
      };
    }
  }

  async function downloadManifestUpdate(): Promise<void> {
    const manifest = manifestUpdate;
    if (!manifest?.windowsUrl) throw new Error("No update manifest loaded");
    const version = String(manifest.version || "latest").replace(/^v/i, "");
    const target = path.join(
      app.getPath("temp"),
      `Spotifit-Setup-${version}.exe`,
    );

    const res = await net.fetch(manifest.windowsUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

    const total = Number(res.headers.get("content-length")) || 0;
    const reader = res.body.getReader();
    const file = fs.createWriteStream(target);
    const hash = createHash("sha256");
    const startedAt = Date.now();
    let transferred = 0;

    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        transferred += chunk.length;
        hash.update(chunk);
        if (!file.write(chunk)) {
          await new Promise<void>((resolve) => file.once("drain", resolve));
        }
        const elapsed = Math.max((Date.now() - startedAt) / 1000, 0.001);
        sendProgress({
          percent:
            total > 0 ? Math.round((transferred / total) * 1000) / 10 : 0,
          transferred,
          total,
          bytesPerSecond: Math.round(transferred / elapsed),
        });
      }
    } finally {
      await new Promise<void>((resolve, reject) => {
        file.end((err?: Error | null) => (err ? reject(err) : resolve()));
      });
    }

    if (transferred < 1024 * 1024) {
      fs.rmSync(target, { force: true });
      throw new Error("Downloaded installer is incomplete");
    }

    const expected = manifest.windowsSha256?.trim().toLowerCase();
    if (expected && hash.digest("hex") !== expected) {
      fs.rmSync(target, { force: true });
      throw new Error("Downloaded installer is corrupt (sha256 mismatch)");
    }

    manifestInstallerPath = target;
    getMainWindow()?.webContents.send("updater:update-downloaded", { version });
  }

  handleTrusted("updater:check-for-updates", async () => {
    if (UPDATES_DISABLED) {
      return { available: false, error: "Updates are off in this build" };
    }
    manifestUpdate = null;
    manifestInstallerPath = null;

    // the manifest is the primary source: it does not depend on which
    // release GitHub marks as latest, so other apps cannot break it
    const fromManifest = await checkManifest();
    if (fromManifest.available) return fromManifest;

    if (!hasUpdateConfig()) return fromManifest;
    try {
      const result = await autoUpdater.checkForUpdates();
      const available = Boolean(
        result?.updateInfo?.version &&
        result.updateInfo.version !== app.getVersion(),
      );
      if (!available) return { available: false };
      return {
        available: true,
        version: result?.updateInfo?.version,
        releaseNotes:
          typeof result?.updateInfo?.releaseNotes === "string"
            ? result.updateInfo.releaseNotes
            : undefined,
      };
    } catch (err) {
      logger.error("updater", "check error:", errorText(err));
      return fromManifest;
    }
  });

  handleTrusted("updater:download-update", async () => {
    if (!app.isPackaged) {
      return { success: false, error: "Updater is disabled in dev mode" };
    }
    if (manifestUpdate) {
      try {
        await downloadManifestUpdate();
        return { success: true };
      } catch (err) {
        return {
          success: false,
          error: errorText(err) || "Failed to download update",
        };
      }
    }
    try {
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: errorText(err) || "Failed to download update",
      };
    }
  });

  handleTrusted("updater:quit-and-install", () => {
    if (manifestInstallerPath) {
      const installer = manifestInstallerPath;
      setImmediate(() => {
        try {
          // NSIS silent install, then the installer restarts Spotifit
          spawn(installer, ["/S"], { detached: true, stdio: "ignore" }).unref();
        } catch (err) {
          logger.error("updater", "installer launch failed:", errorText(err));
        }
        setTimeout(() => app.quit(), 800);
      });
      return true;
    }
    setImmediate(() => {
      autoUpdater.quitAndInstall(false, true);
    });
    return true;
  });

  if (!UPDATES_DISABLED) {
    const runCheck = async () => {
      manifestUpdate = null;
      manifestInstallerPath = null;
      const fromManifest = await checkManifest();
      if (fromManifest.available && fromManifest.version) {
        getMainWindow()?.webContents.send("updater:update-available", {
          version: fromManifest.version,
          releaseNotes: fromManifest.releaseNotes,
        });
        return;
      }
      if (!hasUpdateConfig()) return;
      try {
        await autoUpdater.checkForUpdates();
      } catch (err) {
        logger.error("updater", "background check error:", errorText(err));
      }
    };
    setTimeout(() => void runCheck(), 4000);

    // keep looking for new releases published after launch
    setInterval(() => void runCheck(), 6 * 60 * 60 * 1000);
  }
}
