import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api, mediaUrl, toClientTrack, type ApiTrack } from "@/shared/api";
import {
  readLocalLibrary,
  subscribeLocalLibraryChanges,
} from "@/shared/api/localGuestBackend";
import {
  readActiveListeningHistory,
  subscribeListeningHistory,
  type ListeningHistoryEntry,
} from "@/shared/history/localListeningHistory";
import type { Track } from "@/shared/types";
import { freshFor, useCachedResource } from "@/shared/cache/useCachedResource";
import { useSessionOwner } from "./sessionAwareLoad";
import {
  interleaveTracks,
  normalizeHistoryTrack,
  pickForYouTracks,
  pickResumeCollections,
  rankHistoryArtists,
  type ResumeCollectionItem,
} from "../lib/adaptiveHome";

let adaptiveVersion = 0;

function subscribeAdaptive(listener: () => void): () => void {
  const offHistory = subscribeListeningHistory(() => {
    adaptiveVersion += 1;
    listener();
  });
  const offLibrary = subscribeLocalLibraryChanges(() => {
    adaptiveVersion += 1;
    listener();
  });
  return () => {
    offHistory();
    offLibrary();
  };
}

function adaptiveSnapshot(): number {
  return adaptiveVersion;
}

function useAdaptiveVersion(): number {
  return useSyncExternalStore(
    subscribeAdaptive,
    adaptiveSnapshot,
    adaptiveSnapshot,
  );
}

const FOR_YOU_POLICY = {
  isFresh: freshFor(10 * 60_000),
  maxAgeMs: 24 * 60 * 60_000,
  revalidateOnFocus: true,
};

const EMPTY_TRACKS: Track[] = [];

function historyFingerprint(entries: ListeningHistoryEntry[]): string {
  const first = entries[0];
  return `${entries.length}:${first?.playedAt ?? ""}:${entries
    .slice(0, 3)
    .map((entry) => entry.trackId)
    .join(",")}`;
}

async function loadForYou(history: ListeningHistoryEntry[]): Promise<Track[]> {
  if (history.length === 0) return [];
  const artists = rankHistoryArtists(history, 3);
  if (artists.length === 0) {
    const available = history
      .map((entry) => normalizeHistoryTrack(entry.track))
      .filter((track): track is Track => Boolean(track));
    return pickForYouTracks(available, new Set(), 12);
  }
  const playedIds = new Set(history.map((entry) => entry.trackId));
  const lists = await Promise.all(
    artists.map(async (artist) => {
      try {
        const response = await api.search(artist, "track");
        return response.items
          .filter(
            (item): item is ApiTrack & { type: "track" } =>
              item.type === "track",
          )
          .map((item) => toClientTrack(item));
      } catch {
        return [] as Track[];
      }
    }),
  );
  const fresh = pickForYouTracks(interleaveTracks(lists), playedIds, 12);
  if (fresh.length >= 4) return fresh;
  const seen = new Set(fresh.map((track) => track.id));
  for (const entry of history) {
    const track = normalizeHistoryTrack(entry.track);
    if (!track || seen.has(track.id)) continue;
    seen.add(track.id);
    fresh.push(track);
    if (fresh.length >= 12) break;
  }
  return fresh;
}

export function useForYouTracks() {
  const owner = useSessionOwner();
  const version = useAdaptiveVersion();
  const history = useMemo(() => {
    void version;
    return readActiveListeningHistory();
  }, [version]);
  const fingerprint = historyFingerprint(history);
  const { data, isLoading } = useCachedResource(
    `home:for-you:${owner}:${fingerprint}`,
    () => loadForYou(history),
    FOR_YOU_POLICY,
  );
  return {
    tracks: data ?? EMPTY_TRACKS,
    isLoading: history.length > 0 && isLoading,
  };
}

const playlistMetaCache = new Map<
  string,
  { title: string; coverUrl: string }
>();

export function useResumeCollections() {
  const version = useAdaptiveVersion();
  const history = useMemo(() => {
    void version;
    return readActiveListeningHistory();
  }, [version]);
  const playlists = useMemo(() => {
    void version;
    return readLocalLibrary().playlists;
  }, [version]);
  const baseItems = useMemo(
    () => pickResumeCollections(history, playlists),
    [history, playlists],
  );
  const [meta, setMeta] = useState<
    Record<string, { title: string; coverUrl: string }>
  >(() => Object.fromEntries(playlistMetaCache));
  const pendingKey = baseItems
    .filter(
      (item) =>
        item.type === "playlist" &&
        !item.isOwn &&
        !item.title &&
        !playlistMetaCache.has(item.id),
    )
    .map((item) => item.id)
    .slice(0, 5)
    .join(",");

  useEffect(() => {
    if (!pendingKey) return;
    let active = true;
    const ids = pendingKey.split(",");
    void Promise.allSettled(
      ids.map(async (id) => {
        try {
          const playlist = await api.getPlaylist(id);
          const cover = playlist.cover ? mediaUrl(playlist.cover.url) : "";
          playlistMetaCache.set(id, {
            title: playlist.title || "",
            coverUrl: cover,
          });
        } catch {
          playlistMetaCache.set(id, { title: "", coverUrl: "" });
        }
      }),
    ).then(() => {
      if (active) setMeta(Object.fromEntries(playlistMetaCache));
    });
    return () => {
      active = false;
    };
  }, [pendingKey]);

  const items = useMemo<ResumeCollectionItem[]>(
    () =>
      baseItems.map((item) => {
        if (item.resolved) return item;
        const found = meta[item.id];
        if (!found?.title) return item;
        return {
          ...item,
          title: found.title,
          coverUrl: item.coverUrl || found.coverUrl,
          resolved: true,
        };
      }),
    [baseItems, meta],
  );

  return { items, isLoading: false };
}
