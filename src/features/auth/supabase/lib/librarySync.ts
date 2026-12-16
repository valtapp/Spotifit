import {
  readLocalLibrary,
  writeLocalLibrary,
  type LocalLibrarySnapshot,
} from "@/shared/api/localGuestBackend";
import { refreshLibrary } from "@/shared/cache/libraryCache";
import { supabaseFetch } from "./rest";
import { localSettings } from "./profileSync";
import { userFromSession } from "./session";
import { readSession } from "./session";
import type { AccountSession } from "./config";
import { mergeLibrary, serializeRemote } from "./libraryMerge";

const OWNER_KEY = "spotifit_local_library_owner_v1";
const ACCOUNT_KEY = "spotifit_local_library_v1:";

let queue: Promise<void> = Promise.resolve();

function emptySnapshot(): LocalLibrarySnapshot {
  return {
    likes: [],
    playlists: [],
    trackCache: {},
    likeTombstones: {},
    playlistTombstones: {},
  };
}

function parseSnapshot(raw: string | null): LocalLibrarySnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalLibrarySnapshot>;
    const strings = (value: unknown) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, string>)
        : {};
    return {
      likes: Array.isArray(parsed.likes) ? parsed.likes : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      trackCache:
        parsed.trackCache &&
        typeof parsed.trackCache === "object" &&
        !Array.isArray(parsed.trackCache)
          ? parsed.trackCache
          : {},
      likeTombstones: strings(parsed.likeTombstones),
      playlistTombstones: strings(parsed.playlistTombstones),
    };
  } catch {
    return null;
  }
}

function persistSnapshot(userId: string, snapshot: LocalLibrarySnapshot): void {
  try {
    localStorage.setItem(`${ACCOUNT_KEY}${userId}`, JSON.stringify(snapshot));
  } catch {
    return;
  }
}

function activateAccountLibraries(userId: string): void {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner === userId) return;
    if (owner) {
      localStorage.setItem(
        `${ACCOUNT_KEY}${owner}`,
        JSON.stringify(readLocalLibrary()),
      );
    }
    const stored = parseSnapshot(
      localStorage.getItem(`${ACCOUNT_KEY}${userId}`),
    );
    if (stored) writeLocalLibrary(stored);
    else if (owner) writeLocalLibrary(emptySnapshot());
    localStorage.setItem(OWNER_KEY, userId);
    refreshLibrary();
  } catch {
    return;
  }
}

function sessionStillActive(userId: string): boolean {
  return readSession()?.user.id === userId;
}

async function runSync(session: AccountSession): Promise<void> {
  const user = userFromSession(session);
  if (!sessionStillActive(user.id)) return;
  activateAccountLibraries(user.id);
  const rows = await supabaseFetch<Record<string, unknown>[]>(
    `/rest/v1/user_data?user_id=eq.${encodeURIComponent(user.id)}&select=user_id,settings,favorites,playlists`,
    { token: session.access_token },
  );
  if (!sessionStillActive(user.id)) return;
  const row = Array.isArray(rows) ? rows[0] : undefined;
  const local = readLocalLibrary();
  const merged = mergeLibrary(local, {
    favorites: row?.favorites,
    playlists: row?.playlists,
  });
  if (merged.localChanged) {
    writeLocalLibrary(merged.snapshot);
    refreshLibrary();
  }
  if (merged.remoteChanged) {
    const payload = serializeRemote(merged.snapshot);
    const body = JSON.stringify({
      favorites: payload.favorites,
      playlists: payload.playlists,
      updated_at: new Date().toISOString(),
    });
    if (row) {
      await supabaseFetch(
        `/rest/v1/user_data?user_id=eq.${encodeURIComponent(user.id)}`,
        {
          method: "PATCH",
          token: session.access_token,
          headers: { Prefer: "return=minimal" },
          body,
        },
      );
    } else {
      await supabaseFetch("/rest/v1/user_data?on_conflict=user_id", {
        method: "POST",
        token: session.access_token,
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: user.id,
          settings: localSettings(),
          favorites: payload.favorites,
          playlists: payload.playlists,
          updated_at: new Date().toISOString(),
        }),
      });
    }
  }
  if (sessionStillActive(user.id)) persistSnapshot(user.id, merged.snapshot);
}

export function syncLibrary(session: AccountSession): Promise<void> {
  const task = queue.catch(() => undefined).then(() => runSync(session));
  queue = task.catch(() => undefined);
  return task;
}
