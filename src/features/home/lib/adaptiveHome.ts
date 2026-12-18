import { toClientTrack } from "@/shared/api";
import type { Track } from "@/shared/types";
import type { ListeningHistoryEntry } from "@/shared/history/localListeningHistory";

export type ResumeCollectionType = "album" | "playlist";

export interface ResumeCollectionItem {
  key: string;
  type: ResumeCollectionType;
  id: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  trackId: string;
  playedAt: string;
  isOwn: boolean;
  resolved: boolean;
}

export interface LocalPlaylistMeta {
  id: string;
  name: string;
  coverUrl?: string | null;
}

function timeOf(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function newestFirst(
  entries: ListeningHistoryEntry[],
): ListeningHistoryEntry[] {
  return [...entries].sort((a, b) => timeOf(b.playedAt) - timeOf(a.playedAt));
}

export function normalizeHistoryTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.id !== "string" || !candidate.id) return null;
  const track = toClientTrack(raw as Parameters<typeof toClientTrack>[0]);
  if (!track.title.trim()) return null;
  return track;
}

function artistNamesOf(track: Track): string[] {
  const names =
    track.artistList && track.artistList.length > 0
      ? track.artistList.map((artist) => artist.name)
      : track.artists.split(",");
  return names.map((name) => name.trim()).filter(Boolean);
}

function ignoredArtist(name: string): boolean {
  const key = name.toLowerCase();
  return key === "unknown" || key === "artiste" || key === "artist";
}

/**
 * Artists heard most recently and most often. Used to ask the existing
 * catalog for nearby tracks, never a new recommendation service.
 */
export function rankHistoryArtists(
  entries: ListeningHistoryEntry[],
  limit = 3,
): string[] {
  const scores = new Map<
    string,
    { name: string; score: number; firstSeen: number }
  >();
  newestFirst(entries).forEach((entry, index) => {
    const track = normalizeHistoryTrack(entry.track);
    if (!track) return;
    const weight = 1 + Math.max(0, 1 - index / 20);
    for (const rawName of artistNamesOf(track)) {
      if (ignoredArtist(rawName)) continue;
      const key = rawName.toLowerCase();
      const current = scores.get(key);
      if (current) {
        current.score += weight;
      } else {
        scores.set(key, { name: rawName, score: weight, firstSeen: index });
      }
    }
  });
  return [...scores.values()]
    .sort((a, b) => b.score - a.score || a.firstSeen - b.firstSeen)
    .slice(0, limit)
    .map((item) => item.name);
}

export function interleaveTracks(lists: Track[][]): Track[] {
  const out: Track[] = [];
  const max = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < max; index += 1) {
    for (const list of lists) {
      const track = list[index];
      if (track) out.push(track);
    }
  }
  return out;
}

export function pickForYouTracks(
  candidates: Track[],
  excludedIds: Set<string>,
  limit = 12,
): Track[] {
  const seen = new Set(excludedIds);
  const picked: Track[] = [];
  for (const track of candidates) {
    if (!track?.id || !track.title?.trim()) continue;
    if (seen.has(track.id)) continue;
    seen.add(track.id);
    picked.push(track);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function pickResumeCollections(
  entries: ListeningHistoryEntry[],
  playlists: LocalPlaylistMeta[],
  limit = 10,
): ResumeCollectionItem[] {
  const playlistById = new Map(
    playlists.map((playlist) => [playlist.id, playlist]),
  );
  const seen = new Set<string>();
  const items: ResumeCollectionItem[] = [];

  for (const entry of newestFirst(entries)) {
    const context = entry.context;
    if (!context || !context.id) continue;
    if (context.type !== "album" && context.type !== "playlist") continue;
    if (context.type === "playlist" && context.id === "likes") continue;
    const key = `${context.type}:${context.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const track = normalizeHistoryTrack(entry.track);
    if (context.type === "album") {
      if (!track) continue;
      const albumTitle =
        typeof track.album?.title === "string" ? track.album.title.trim() : "";
      items.push({
        key,
        type: "album",
        id: context.id,
        title: albumTitle || track.title,
        subtitle: track.artists,
        coverUrl: track.coverUrl,
        trackId: track.id,
        playedAt: entry.playedAt,
        isOwn: false,
        resolved: true,
      });
    } else {
      const own = playlistById.get(context.id);
      if (!own && !track) continue;
      const title = own?.name?.trim() ?? "";
      items.push({
        key,
        type: "playlist",
        id: context.id,
        title,
        subtitle: track?.artists ?? "",
        coverUrl: own?.coverUrl ?? track?.coverUrl ?? "",
        trackId: track?.id ?? entry.trackId,
        playedAt: entry.playedAt,
        isOwn: Boolean(own),
        resolved: Boolean(title),
      });
    }
    if (items.length >= limit) break;
  }
  return items;
}
