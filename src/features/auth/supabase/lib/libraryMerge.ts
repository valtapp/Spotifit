import type {
  LocalLibrarySnapshot,
  LocalPlaylist,
} from "@/shared/api/localGuestBackend";

export type RemoteLibraryData = {
  favorites?: unknown;
  playlists?: unknown;
};

export type LibraryMergeResult = {
  snapshot: LocalLibrarySnapshot;
  localChanged: boolean;
  remoteChanged: boolean;
};

type LikeEvent = { likedAt: string; track?: unknown };
type PlaylistEvent = {
  playlist: LocalPlaylist;
  tracks?: Record<string, unknown>;
};

type ParsedEvents = {
  likes: Map<string, LikeEvent>;
  likeRemovals: Map<string, string>;
  playlists: Map<string, PlaylistEvent>;
  playlistRemovals: Map<string, string>;
  tracks: Record<string, unknown>;
};

const EPOCH = new Date(0).toISOString();

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function timestamp(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return "";
}

function timeOf(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function newest(a: string | undefined, b: string | undefined): string {
  const left = timestamp(a) || EPOCH;
  const right = timestamp(b) || EPOCH;
  return timeOf(left) >= timeOf(right) ? left : right;
}

function laterThan(a: string | undefined, b: string | undefined): boolean {
  return timeOf(a) > timeOf(b);
}

function emptyEvents(): ParsedEvents {
  return {
    likes: new Map(),
    likeRemovals: new Map(),
    playlists: new Map(),
    playlistRemovals: new Map(),
    tracks: {},
  };
}

function addLike(
  events: ParsedEvents,
  id: string,
  likedAt: string,
  track?: unknown,
) {
  if (!id) return;
  const previous = events.likes.get(id);
  const next = timestamp(likedAt) || EPOCH;
  if (!previous || laterThan(next, previous.likedAt)) {
    events.likes.set(id, {
      likedAt: next,
      track: track ?? previous?.track,
    });
  } else if (track && !previous.track) {
    events.likes.set(id, { ...previous, track });
  }
}

function addLikeRemoval(events: ParsedEvents, id: string, removedAt: string) {
  if (!id) return;
  events.likeRemovals.set(id, newest(events.likeRemovals.get(id), removedAt));
}

function addPlaylist(
  events: ParsedEvents,
  playlist: LocalPlaylist,
  tracks?: Record<string, unknown>,
) {
  if (!playlist.id) return;
  const previous = events.playlists.get(playlist.id);
  if (!previous || laterThan(playlist.updatedAt, previous.playlist.updatedAt)) {
    events.playlists.set(playlist.id, { playlist, tracks });
  } else if (tracks) {
    previous.tracks = { ...tracks, ...previous.tracks };
  }
}

function addPlaylistRemoval(
  events: ParsedEvents,
  id: string,
  deletedAt: string,
) {
  if (!id) return;
  events.playlistRemovals.set(
    id,
    newest(events.playlistRemovals.get(id), deletedAt),
  );
}

function fillTracks(target: Record<string, unknown>, source: unknown) {
  if (!source || typeof source !== "object" || Array.isArray(source)) return;
  for (const [id, track] of Object.entries(source)) {
    if (!(id in target) && track && typeof track === "object")
      target[id] = track;
  }
}

function listFrom(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const object = value as Record<string, unknown>;
  for (const key of ["items", "likes", "favorites", "playlists", "data"]) {
    if (Array.isArray(object[key])) return object[key] as unknown[];
  }
  return [];
}

function collectFavorite(entry: unknown, events: ParsedEvents) {
  if (typeof entry === "string") {
    addLike(events, entry, EPOCH);
    return;
  }
  if (!entry || typeof entry !== "object") return;
  const object = entry as Record<string, unknown>;
  const id =
    text(object.trackId) ||
    text(object.track_id) ||
    text(object.id) ||
    text(object.track);
  if (!id) return;
  const track =
    object.track && typeof object.track === "object" ? object.track : undefined;
  const likedAt =
    timestamp(object.likedAt) ||
    timestamp(object.liked_at) ||
    timestamp(object.addedAt) ||
    timestamp(object.added_at) ||
    timestamp(object.savedAt) ||
    timestamp(object.createdAt);
  const removedAt = timestamp(object.removedAt) || timestamp(object.removed_at);
  if (track) events.tracks[id] = track;
  if (likedAt) addLike(events, id, likedAt, track);
  if (removedAt) addLikeRemoval(events, id, removedAt);
  if (!likedAt && !removedAt) addLike(events, id, EPOCH, track);
}

function trackIdsFrom(object: Record<string, unknown>): string[] {
  const raw = Array.isArray(object.trackIds)
    ? object.trackIds
    : Array.isArray(object.track_ids)
      ? object.track_ids
      : Array.isArray(object.items)
        ? object.items.map((item) =>
            typeof item === "string"
              ? item
              : ((item as Record<string, unknown> | null)?.trackId ??
                (item as Record<string, unknown> | null)?.id),
          )
        : [];
  const ids: string[] = [];
  for (const value of raw) {
    const id =
      typeof value === "string"
        ? value
        : text((value as Record<string, unknown> | null)?.id);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function collectPlaylist(entry: unknown, events: ParsedEvents) {
  if (!entry || typeof entry !== "object") return;
  const object = entry as Record<string, unknown>;
  const id =
    text(object.id) || text(object.playlistId) || text(object.playlist_id);
  if (!id) return;
  const deletedAt =
    timestamp(object.deletedAt) ||
    timestamp(object.deleted_at) ||
    timestamp(object.removedAt) ||
    timestamp(object.removed_at);
  if (deletedAt) {
    addPlaylistRemoval(events, id, deletedAt);
    return;
  }
  const updatedAt =
    timestamp(object.updatedAt) ||
    timestamp(object.updated_at) ||
    timestamp(object.modifiedAt) ||
    timestamp(object.createdAt) ||
    timestamp(object.created_at) ||
    EPOCH;
  const createdAt =
    timestamp(object.createdAt) || timestamp(object.created_at) || updatedAt;
  const tracks: Record<string, unknown> = {};
  if (Array.isArray(object.tracks)) {
    for (const item of object.tracks) {
      if (!item || typeof item !== "object") continue;
      const itemObject = item as Record<string, unknown>;
      const itemId =
        text(itemObject.trackId) ||
        text(itemObject.id) ||
        text((itemObject.track as Record<string, unknown> | undefined)?.id);
      const track = itemObject.track ?? itemObject;
      if (itemId && track && typeof track === "object") tracks[itemId] = track;
    }
  } else {
    fillTracks(tracks, object.tracks);
    fillTracks(tracks, object.trackCache);
    fillTracks(tracks, object.track_cache);
  }
  fillTracks(events.tracks, tracks);
  const playlist: LocalPlaylist = {
    id,
    name: text(object.name) || text(object.title) || "Playlist",
    description: nullableText(object.description),
    isPublic: Boolean(
      object.isPublic ?? object.is_public ?? object.public ?? false,
    ),
    coverUrl: nullableText(object.coverUrl) ?? nullableText(object.cover_url),
    createdAt,
    updatedAt,
    revision: Number(object.revision) || 1,
    trackIds: trackIdsFrom(object),
  };
  addPlaylist(events, playlist, tracks);
}

function fromLocal(snapshot: LocalLibrarySnapshot): ParsedEvents {
  const events = emptyEvents();
  events.tracks = { ...snapshot.trackCache };
  for (const like of snapshot.likes) {
    addLike(events, like.trackId, like.likedAt);
  }
  for (const [id, removedAt] of Object.entries(snapshot.likeTombstones)) {
    addLikeRemoval(events, id, removedAt);
  }
  for (const playlist of snapshot.playlists) {
    addPlaylist(events, {
      ...playlist,
      trackIds: [...playlist.trackIds],
      updatedAt:
        timestamp(playlist.updatedAt) || timestamp(playlist.createdAt) || EPOCH,
      createdAt:
        timestamp(playlist.createdAt) || timestamp(playlist.updatedAt) || EPOCH,
      revision: Number(playlist.revision) || 1,
    });
  }
  for (const [id, deletedAt] of Object.entries(snapshot.playlistTombstones)) {
    addPlaylistRemoval(events, id, deletedAt);
  }
  return events;
}

function fromRemote(remote: RemoteLibraryData): ParsedEvents {
  const events = emptyEvents();
  for (const entry of listFrom(remote.favorites))
    collectFavorite(entry, events);
  for (const entry of listFrom(remote.playlists))
    collectPlaylist(entry, events);
  return events;
}

function combine(first: ParsedEvents, second: ParsedEvents): ParsedEvents {
  const events = emptyEvents();
  events.tracks = { ...second.tracks, ...first.tracks };
  for (const source of [first, second]) {
    for (const [id, like] of source.likes)
      addLike(events, id, like.likedAt, like.track);
    for (const [id, at] of source.likeRemovals) addLikeRemoval(events, id, at);
    for (const entry of source.playlists.values()) {
      addPlaylist(events, entry.playlist, entry.tracks);
    }
    for (const [id, at] of source.playlistRemovals)
      addPlaylistRemoval(events, id, at);
  }
  return events;
}

function resolve(events: ParsedEvents): LocalLibrarySnapshot {
  const likes: LocalLibrarySnapshot["likes"] = [];
  const likeTombstones: Record<string, string> = {};
  const likeIds = new Set([
    ...events.likes.keys(),
    ...events.likeRemovals.keys(),
  ]);
  for (const id of likeIds) {
    const like = events.likes.get(id);
    const removedAt = events.likeRemovals.get(id);
    if (removedAt && (!like || timeOf(removedAt) >= timeOf(like.likedAt))) {
      likeTombstones[id] = removedAt;
      continue;
    }
    if (like) likes.push({ trackId: id, likedAt: like.likedAt });
  }
  likes.sort(
    (a, b) =>
      timeOf(b.likedAt) - timeOf(a.likedAt) ||
      a.trackId.localeCompare(b.trackId),
  );
  const playlists: LocalPlaylist[] = [];
  const playlistTombstones: Record<string, string> = {};
  const playlistIds = new Set([
    ...events.playlists.keys(),
    ...events.playlistRemovals.keys(),
  ]);
  for (const id of playlistIds) {
    const active = events.playlists.get(id);
    const deletedAt = events.playlistRemovals.get(id);
    if (
      deletedAt &&
      (!active || timeOf(deletedAt) >= timeOf(active.playlist.updatedAt))
    ) {
      playlistTombstones[id] = deletedAt;
      continue;
    }
    if (active) playlists.push(active.playlist);
  }
  playlists.sort(
    (a, b) =>
      timeOf(b.updatedAt) - timeOf(a.updatedAt) || a.id.localeCompare(b.id),
  );
  return {
    likes,
    playlists,
    trackCache: { ...events.tracks },
    likeTombstones,
    playlistTombstones,
  };
}

function canonical(snapshot: LocalLibrarySnapshot): string {
  const likes = [...snapshot.likes]
    .sort((a, b) => a.trackId.localeCompare(b.trackId))
    .map((like) => [like.trackId, timestamp(like.likedAt) || EPOCH]);
  const playlists = [...snapshot.playlists]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((playlist) => [
      playlist.id,
      playlist.name,
      playlist.description,
      playlist.isPublic,
      playlist.coverUrl,
      timestamp(playlist.createdAt) || EPOCH,
      timestamp(playlist.updatedAt) || EPOCH,
      Number(playlist.revision) || 1,
      [...playlist.trackIds],
    ]);
  const likeTombstones = Object.entries(snapshot.likeTombstones)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, at]) => [id, timestamp(at) || EPOCH]);
  const playlistTombstones = Object.entries(snapshot.playlistTombstones)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, at]) => [id, timestamp(at) || EPOCH]);
  return JSON.stringify({
    likes,
    playlists,
    likeTombstones,
    playlistTombstones,
  });
}

export function mergeLibrary(
  local: LocalLibrarySnapshot,
  remote: RemoteLibraryData,
): LibraryMergeResult {
  const localEvents = fromLocal(local);
  const remoteEvents = fromRemote(remote);
  const merged = resolve(combine(localEvents, remoteEvents));
  const mergedTracks = { ...remoteEvents.tracks, ...localEvents.tracks };
  const snapshot: LocalLibrarySnapshot = {
    ...merged,
    trackCache: mergedTracks,
  };
  const localNormalized = resolve(fromLocal(local));
  const remoteNormalized = resolve(remoteEvents);
  const hasNewTracks = Object.keys(mergedTracks).some(
    (id) => !(id in local.trackCache),
  );
  return {
    snapshot,
    localChanged:
      canonical(localNormalized) !== canonical(snapshot) || hasNewTracks,
    remoteChanged: canonical(remoteNormalized) !== canonical(snapshot),
  };
}

export function serializeRemote(snapshot: LocalLibrarySnapshot): {
  favorites: unknown[];
  playlists: unknown[];
} {
  const trackOf = (id: string) => {
    const track = snapshot.trackCache[id];
    return track && typeof track === "object" ? track : undefined;
  };
  const favorites = [
    ...snapshot.likes.map((like) => {
      const track = trackOf(like.trackId);
      return {
        trackId: like.trackId,
        likedAt: like.likedAt,
        ...(track ? { track } : {}),
      };
    }),
    ...Object.entries(snapshot.likeTombstones)
      .sort(([, a], [, b]) => timeOf(b) - timeOf(a))
      .map(([trackId, removedAt]) => ({ trackId, removedAt })),
  ];
  const playlists = [
    ...snapshot.playlists.map((playlist) => {
      const tracks: Record<string, unknown> = {};
      for (const id of playlist.trackIds) {
        const track = trackOf(id);
        if (track) tracks[id] = track;
      }
      return {
        ...playlist,
        ...(Object.keys(tracks).length > 0 ? { tracks } : {}),
      };
    }),
    ...Object.entries(snapshot.playlistTombstones)
      .sort(([, a], [, b]) => timeOf(b) - timeOf(a))
      .map(([id, deletedAt]) => ({ id, deletedAt })),
  ];
  return { favorites, playlists };
}
