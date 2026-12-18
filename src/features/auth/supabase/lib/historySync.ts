import {
  readActiveListeningHistory,
  writeActiveListeningHistory,
  type ListeningHistoryEntry,
} from "@/shared/history/localListeningHistory";
import { supabaseFetch } from "./rest";
import { localSettings } from "./profileSync";
import { readSession, userFromSession } from "./session";
import type { AccountSession } from "./config";
import { mergeHistory, parseHistoryEntries } from "./historyMerge";

/** Key inside the `user_data.settings` jsonb column of the Google account row. */
export const HISTORY_SETTINGS_KEY = "spotifit_listening_history_v1";

const OWNER_KEY = "spotifit_listening_history_owner_v1";
const ACCOUNT_KEY = "spotifit_listening_history_v1:";

let queue: Promise<void> = Promise.resolve();

function parseStored(raw: string | null): ListeningHistoryEntry[] | null {
  if (!raw) return null;
  try {
    return parseHistoryEntries(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function persistSnapshot(
  userId: string,
  entries: ListeningHistoryEntry[],
): void {
  try {
    localStorage.setItem(
      `${ACCOUNT_KEY}${userId}`,
      JSON.stringify({ entries }),
    );
  } catch {
    return;
  }
}

function activateAccountHistory(userId: string): void {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner === userId) return;
    if (owner) {
      localStorage.setItem(
        `${ACCOUNT_KEY}${owner}`,
        JSON.stringify({ entries: readActiveListeningHistory() }),
      );
    }
    const stored = parseStored(localStorage.getItem(`${ACCOUNT_KEY}${userId}`));
    if (stored) writeActiveListeningHistory(stored, true);
    else if (owner) writeActiveListeningHistory([], true);
    localStorage.setItem(OWNER_KEY, userId);
  } catch {
    return;
  }
}

function sessionStillActive(userId: string): boolean {
  return readSession()?.user.id === userId;
}

function settingsRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

async function runSync(session: AccountSession): Promise<void> {
  const user = userFromSession(session);
  if (!sessionStillActive(user.id)) return;
  activateAccountHistory(user.id);
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/user_data?user_id=eq.${encodeURIComponent(user.id)}&select=settings`,
    { token: session.access_token },
  );
  if (!sessionStillActive(user.id)) return;
  const row = Array.isArray(rows) ? rows[0] : undefined;
  const settings = settingsRecord(row?.settings);
  const remoteEntries = parseHistoryEntries(settings[HISTORY_SETTINGS_KEY]);
  const local = readActiveListeningHistory();
  const merged = mergeHistory(local, remoteEntries);
  if (merged.localChanged) {
    writeActiveListeningHistory(merged.entries, true);
  }
  if (merged.remoteChanged) {
    const value = {
      entries: merged.entries,
      updatedAt: new Date().toISOString(),
    };
    const nextSettings = { ...settings, [HISTORY_SETTINGS_KEY]: value };
    const updatedAt = new Date().toISOString();
    if (row) {
      await supabaseFetch(
        `/rest/v1/user_data?user_id=eq.${encodeURIComponent(user.id)}`,
        {
          method: "PATCH",
          token: session.access_token,
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            settings: nextSettings,
            updated_at: updatedAt,
          }),
        },
      );
    } else {
      await supabaseFetch("/rest/v1/user_data?on_conflict=user_id", {
        method: "POST",
        token: session.access_token,
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: user.id,
          settings: { ...localSettings(), ...nextSettings },
          updated_at: updatedAt,
        }),
      });
    }
  }
  if (sessionStillActive(user.id)) persistSnapshot(user.id, merged.entries);
}

export function syncListeningHistory(session: AccountSession): Promise<void> {
  const task = queue.catch(() => undefined).then(() => runSync(session));
  queue = task.catch(() => undefined);
  return task;
}
