import type { AuthUser } from "../contracts";
import type { RequestInput } from "./http/executeRequest";
import { ApiError } from "./apiError";

const LOCAL_UNSUPPORTED = new ApiError(
  501,
  "This action needs the Spotifit account service.",
  "LOCAL_MODE_UNSUPPORTED",
);

async function getCatalog() {
  const mod = await import("./clientCatalog");
  return mod.clientCatalog;
}

const DB_KEY = "spotifit_local_db_v1";

export const LOCAL_GUEST_USER: AuthUser = {
  id: "spotifit-local",
  email: "local@spotifit.app",
  username: "spotifit",
  displayName: "Spotifit",
  avatarUrl: null,
  passwordChangedAt: null,
  hasPassword: false,
  createdAt: "2026-01-01T00:00:00.000Z",
};

interface StoredPlaylist {
  id: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
  trackIds: string[];
}

interface StoredHistoryItem {
  id: string;
  trackId: string;
  playedAt: string;
  context?: unknown;
}

interface LocalDb {
  likes: { trackId: string; likedAt: string }[];
  savedArtists: string[];
  savedAlbums: string[];
  savedPlaylists: string[];
  playlists: StoredPlaylist[];
  history: StoredHistoryItem[];
  hidden: { kind: string; id: string; hiddenAt: string }[];
  trackCache: Record<string, unknown>;
}

function emptyDb(): LocalDb {
  return {
    likes: [],
    savedArtists: [],
    savedAlbums: [],
    savedPlaylists: [],
    playlists: [],
    history: [],
    hidden: [],
    trackCache: {},
  };
}

function loadDb(): LocalDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return emptyDb();
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    return {
      likes: Array.isArray(parsed.likes) ? parsed.likes : [],
      savedArtists: Array.isArray(parsed.savedArtists)
        ? parsed.savedArtists
        : [],
      savedAlbums: Array.isArray(parsed.savedAlbums) ? parsed.savedAlbums : [],
      savedPlaylists: Array.isArray(parsed.savedPlaylists)
        ? parsed.savedPlaylists
        : [],
      playlists: Array.isArray(parsed.playlists)
        ? parsed.playlists.map((playlist) => ({
            ...playlist,
            revision: Number(playlist.revision) || 1,
            trackIds: Array.isArray(playlist.trackIds) ? playlist.trackIds : [],
          }))
        : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
      trackCache:
        parsed.trackCache && typeof parsed.trackCache === "object"
          ? parsed.trackCache
          : {},
    };
  } catch {
    return emptyDb();
  }
}

function saveDb(db: LocalDb): void {
  try {
    // Cap trackCache to 300 entries to keep localStorage fast
    const keys = Object.keys(db.trackCache);
    if (keys.length > 300) {
      for (const k of keys.slice(0, keys.length - 300)) {
        delete db.trackCache[k];
      }
    }
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {}
}

function parseJsonBody(body: RequestInput["body"]): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

async function resolveTrack(
  db: LocalDb,
  id: string,
): Promise<Record<string, unknown>> {
  const cached = db.trackCache[id] as Record<string, unknown> | undefined;
  if (cached && cached.title) return cached;
  try {
    const catalog = await getCatalog();
    const t = (await catalog.getTrack(id)) as unknown as Record<
      string,
      unknown
    >;
    if (t && t.id) {
      db.trackCache[id] = t;
      saveDb(db);
      return t;
    }
  } catch {}
  return {
    id,
    title: id,
    artists: [{ id: null, name: "Artiste" }],
    durationMs: 0,
    cover: null,
  };
}

function toPlaylistSummary(p: StoredPlaylist) {
  return {
    id: p.id,
    ownerId: LOCAL_GUEST_USER.id,
    author: null,
    sourcePlaylistId: null,
    title: p.name,
    description: p.description,
    isPublic: p.isPublic,
    revision: p.revision,
    trackCount: p.trackIds.length,
    durationMs: 0,
    coverUrl: p.coverUrl,
    coverUrls: [] as string[],
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

let cachedPopularTracks: unknown[] | null = null;
let cachedPopularAlbums: unknown[] | null = null;
let cachedWaveTracks: unknown[] | null = null;

async function fetchPopularTracksLocal(): Promise<unknown[]> {
  if (cachedPopularTracks && cachedPopularTracks.length > 0)
    return cachedPopularTracks;
  try {
    const catalog = await getCatalog();
    const res = await catalog.search("top hits pop rap 2026", "track");
    const tracks = (res.items || [])
      .filter((it: any) => it && it.type === "track" && it.id)
      .slice(0, 20)
      .map((it: any, idx: number) => ({
        track: {
          id: it.id,
          title: it.title,
          artists: it.artists || [],
          album: it.album || null,
          durationMs: it.durationMs ?? 0,
          cover: it.cover || null,
          explicit: Boolean(it.explicit),
        },
        playCount: 10000 - idx * 250,
      }));
    if (tracks.length > 0) cachedPopularTracks = tracks;
    return tracks;
  } catch (err) {
    console.error("[Spotifit local] fetchPopularTracksLocal failed:", err);
    return [];
  }
}

async function fetchPopularAlbumsLocal(): Promise<unknown[]> {
  if (cachedPopularAlbums && cachedPopularAlbums.length > 0)
    return cachedPopularAlbums;
  try {
    const catalog = await getCatalog();
    const res = await catalog.search("popular albums 2026", "album");
    const albums = (res.items || [])
      .filter((it: any) => it && it.type === "album" && it.id)
      .slice(0, 16)
      .map((it: any, idx: number) => ({
        id: it.id,
        title: it.title,
        artist: it.artists?.[0]?.name || it.artist || "Artiste",
        artists: it.artists || [],
        coverUrl: it.cover?.url || "",
        trackCount: 10,
        playCount: 6000 - idx * 200,
      }));
    if (albums.length > 0) cachedPopularAlbums = albums;
    return albums;
  } catch (err) {
    console.error("[Spotifit local] fetchPopularAlbumsLocal failed:", err);
    return [];
  }
}

async function fetchWaveTracksLocal(): Promise<unknown[]> {
  if (cachedWaveTracks && cachedWaveTracks.length > 0) return cachedWaveTracks;
  try {
    const catalog = await getCatalog();
    const res = await catalog.search("chill vibes hits music", "track");
    const tracks = (res.items || [])
      .filter((it: any) => it && it.type === "track" && it.id)
      .slice(0, 20)
      .map((it: any) => ({
        id: it.id,
        title: it.title,
        artists: it.artists || [],
        album: it.album || null,
        durationMs: it.durationMs ?? 0,
        cover: it.cover || null,
        explicit: Boolean(it.explicit),
      }));
    if (tracks.length > 0) cachedWaveTracks = tracks;
    return tracks;
  } catch (err) {
    console.error("[Spotifit local] fetchWaveTracksLocal failed:", err);
    return [];
  }
}

export async function handleLocalGuestRequest(
  input: RequestInput,
): Promise<unknown> {
  const method = input.method.toUpperCase();
  const [rawPath] = input.path.split("?");
  const path = rawPath.replace(/\/+$/, "") || "/";
  const db = loadDb();
  const body = parseJsonBody(input.body);

  // Edge challenge / Auth / Account
  if (path === "/v1/edge/challenge") {
    return { challenge: null, rotatesAt: null };
  }
  if (path === "/v1/me") {
    if (method !== "GET") throw LOCAL_UNSUPPORTED;
    return LOCAL_GUEST_USER;
  }
  if (
    path === "/v1/me/password" ||
    path === "/v1/me/email" ||
    path === "/v1/me/username"
  ) {
    // the local mode has no account service: never pretend the change worked
    throw LOCAL_UNSUPPORTED;
  }
  if (path === "/v1/me/profile") {
    if (method !== "GET") throw LOCAL_UNSUPPORTED;
    return {
      revision: 1,
      layout: { columns: [] },
      activity: { listeningHistory: true },
      identity: {
        displayName: LOCAL_GUEST_USER.displayName,
        username: LOCAL_GUEST_USER.username,
        bio: "Mode local Spotifit (sans compte)",
        avatarUrl: null,
        nameFont: null,
        telegramHandle: null,
      },
      incomingFriendRequests: 0,
    };
  }
  if (path.startsWith("/v1/profiles/")) {
    return {
      user: {
        id: LOCAL_GUEST_USER.id,
        username: LOCAL_GUEST_USER.username,
        displayName: LOCAL_GUEST_USER.displayName,
        avatarUrl: null,
        bio: "Mode local Spotifit (sans compte)",
        nameFont: null,
        telegramHandle: null,
        discord: null,
        badges: [],
      },
      isOwner: true,
      friends: { count: 0, preview: [] },
      friendship: null,
      columns: [],
    };
  }
  if (path === "/v1/profile-modules") return { items: [] };
  if (path.startsWith("/v1/me/sessions")) {
    if (method !== "GET") throw LOCAL_UNSUPPORTED;
    return { items: [] };
  }
  if (path === "/v1/me/connections") {
    if (method !== "GET") throw LOCAL_UNSUPPORTED;
    return { items: [] };
  }

  // Likes
  if (path === "/v1/me/likes" && method === "GET") {
    const items = await Promise.all(
      db.likes.map(async (entry) => ({
        likedAt: entry.likedAt,
        track: await resolveTrack(db, entry.trackId),
      })),
    );
    return { items, nextCursor: null, total: items.length };
  }
  const likeMatch = /^\/v1\/me\/likes\/([^/]+)$/.exec(path);
  if (likeMatch) {
    const trackId = decodeURIComponent(likeMatch[1]);
    if (method === "PUT") {
      if (!db.likes.some((l) => l.trackId === trackId)) {
        db.likes.unshift({ trackId, likedAt: new Date().toISOString() });
        saveDb(db);
        void resolveTrack(db, trackId);
      }
      return { ok: true };
    }
    if (method === "DELETE") {
      db.likes = db.likes.filter((l) => l.trackId !== trackId);
      saveDb(db);
      return { ok: true };
    }
  }

  // Saved collections (artists / albums / playlists)
  if (path === "/v1/me/saved/artists" && method === "GET") {
    return {
      items: db.savedArtists.map((id) => ({
        id,
        savedAt: new Date().toISOString(),
      })),
    };
  }
  if (path === "/v1/me/saved/albums" && method === "GET") {
    return {
      items: db.savedAlbums.map((id) => ({
        id,
        savedAt: new Date().toISOString(),
      })),
    };
  }
  if (path === "/v1/me/saved/playlists" && method === "GET") {
    return {
      items: db.savedPlaylists.map((id) => ({
        id,
        savedAt: new Date().toISOString(),
      })),
    };
  }
  const savedMatch =
    /^\/v1\/me\/saved\/(artists|albums|playlists)\/([^/]+)$/.exec(path);
  if (savedMatch) {
    const kind = savedMatch[1];
    const id = decodeURIComponent(savedMatch[2]);
    const list =
      kind === "artists"
        ? db.savedArtists
        : kind === "albums"
          ? db.savedAlbums
          : db.savedPlaylists;
    if (method === "PUT") {
      if (!list.includes(id)) list.unshift(id);
      saveDb(db);
      return { ok: true };
    }
    if (method === "DELETE") {
      const idx = list.indexOf(id);
      if (idx >= 0) list.splice(idx, 1);
      saveDb(db);
      return { ok: true };
    }
  }

  // User Playlists
  if (path === "/v1/me/playlists" && method === "GET") {
    return { items: db.playlists.map(toPlaylistSummary) };
  }
  if (
    (path === "/v1/me/playlists" || path === "/v1/playlists") &&
    method === "POST"
  ) {
    const now = new Date().toISOString();
    const pl: StoredPlaylist = {
      id: `local_pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: String(body.title || body.name || "Ma playlist"),
      description: body.description ? String(body.description) : null,
      isPublic: false,
      coverUrl: null,
      createdAt: now,
      updatedAt: now,
      revision: 1,
      trackIds: [],
    };
    db.playlists.unshift(pl);
    saveDb(db);
    return toPlaylistSummary(pl);
  }
  if (path === "/v1/playlists" && method === "GET") {
    return { items: [] };
  }
  const plItemsMatch = /^\/v1\/playlists\/([^/]+)\/items(?:\/([^/]+))?$/.exec(
    path,
  );
  if (plItemsMatch) {
    const plId = decodeURIComponent(plItemsMatch[1]);
    const pl = db.playlists.find((p) => p.id === plId);
    if (!pl) return { added: 0, skipped: 0, items: [] };
    if (method === "POST") {
      const ids = Array.isArray(body.trackIds)
        ? (body.trackIds as string[])
        : body.trackId
          ? [String(body.trackId)]
          : [];
      let added = 0;
      for (const tid of ids) {
        if (!pl.trackIds.includes(tid)) {
          pl.trackIds.push(tid);
          added++;
          void resolveTrack(db, tid);
        }
      }
      pl.updatedAt = new Date().toISOString();
      pl.revision += 1;
      saveDb(db);
      return {
        added,
        duplicates: ids.length - added,
        rejected: 0,
        overLimit: 0,
        playlist: toPlaylistSummary(pl),
      };
    }
    if (method === "DELETE") {
      const itemId = plItemsMatch[2]
        ? decodeURIComponent(plItemsMatch[2])
        : String(body.trackId || "");
      pl.trackIds = pl.trackIds.filter((t) => t !== itemId);
      pl.updatedAt = new Date().toISOString();
      pl.revision += 1;
      saveDb(db);
      return { ok: true };
    }
  }
  const plVisibilityMatch = /^\/v1\/playlists\/([^/]+)\/visibility$/.exec(path);
  if (plVisibilityMatch && method === "PUT") {
    const pl = db.playlists.find(
      (p) => p.id === decodeURIComponent(plVisibilityMatch[1]),
    );
    if (!pl)
      throw new ApiError(404, "Playlist was not found.", "PLAYLIST_NOT_FOUND");
    pl.isPublic = Boolean(body.public);
    pl.updatedAt = new Date().toISOString();
    pl.revision += 1;
    saveDb(db);
    return toPlaylistSummary(pl);
  }

  const plCopyMatch = /^\/v1\/playlists\/([^/]+)\/copies$/.exec(path);
  if (plCopyMatch && method === "POST") {
    const source = db.playlists.find(
      (p) => p.id === decodeURIComponent(plCopyMatch[1]),
    );
    if (!source)
      throw new ApiError(404, "Playlist was not found.", "PLAYLIST_NOT_FOUND");
    const now = new Date().toISOString();
    const copy: StoredPlaylist = {
      ...source,
      id: `local_pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${source.name} (copie)`,
      isPublic: false,
      coverUrl: null,
      createdAt: now,
      updatedAt: now,
      revision: 1,
      trackIds: [...source.trackIds],
    };
    db.playlists.unshift(copy);
    saveDb(db);
    return toPlaylistSummary(copy);
  }

  const plMoveMatch = /^\/v1\/playlists\/([^/]+)\/items\/([^/]+)\/move$/.exec(
    path,
  );
  if (plMoveMatch && method === "POST") {
    const pl = db.playlists.find(
      (p) => p.id === decodeURIComponent(plMoveMatch[1]),
    );
    if (!pl)
      throw new ApiError(404, "Playlist was not found.", "PLAYLIST_NOT_FOUND");
    const itemId = decodeURIComponent(plMoveMatch[2]);
    const from = pl.trackIds.indexOf(itemId);
    if (from < 0)
      throw new ApiError(404, "Playlist item was not found.", "ITEM_NOT_FOUND");
    pl.trackIds.splice(from, 1);
    const before = body.beforeItemId ? String(body.beforeItemId) : null;
    const at = before ? pl.trackIds.indexOf(before) : -1;
    pl.trackIds.splice(at >= 0 ? at : pl.trackIds.length, 0, itemId);
    pl.updatedAt = new Date().toISOString();
    pl.revision += 1;
    saveDb(db);
    return toPlaylistSummary(pl);
  }

  const plCoverMatch = /^\/v1\/playlists\/([^/]+)\/cover$/.exec(path);
  if (plCoverMatch) {
    const pl = db.playlists.find(
      (p) => p.id === decodeURIComponent(plCoverMatch[1]),
    );
    if (!pl)
      throw new ApiError(404, "Playlist was not found.", "PLAYLIST_NOT_FOUND");
    if (method === "DELETE") {
      pl.coverUrl = null;
      pl.updatedAt = new Date().toISOString();
      pl.revision += 1;
      saveDb(db);
    }
    return toPlaylistSummary(pl);
  }
  if (/^\/v1\/playlists\/([^/]+)\/cover\/uploads$/.test(path)) {
    // an image upload needs the account service; say so instead of faking it
    throw LOCAL_UNSUPPORTED;
  }

  const plMatch = /^\/v1\/playlists\/([^/]+)$/.exec(path);
  if (plMatch) {
    const plId = decodeURIComponent(plMatch[1]);
    const pl = db.playlists.find((p) => p.id === plId);
    if (method === "GET") {
      if (!pl) return { playlist: null, items: [], nextCursor: null };
      const items = await Promise.all(
        pl.trackIds.map(async (tid, idx) => ({
          id: tid,
          position: idx,
          addedAt: pl.updatedAt,
          track: await resolveTrack(db, tid),
        })),
      );
      return {
        playlist: toPlaylistSummary(pl),
        owner: {
          username: LOCAL_GUEST_USER.username,
          displayName: LOCAL_GUEST_USER.displayName,
          avatarUrl: null,
        },
        items,
        nextCursor: null,
      };
    }
    if (method === "PATCH" && pl) {
      const title = typeof body.title === "string" ? body.title : body.name;
      if (typeof title === "string") pl.name = title;
      if (typeof body.description === "string" || body.description === null) {
        pl.description = body.description as string | null;
      }
      pl.updatedAt = new Date().toISOString();
      pl.revision += 1;
      saveDb(db);
      return toPlaylistSummary(pl);
    }
    if (method === "DELETE") {
      db.playlists = db.playlists.filter((p) => p.id !== plId);
      saveDb(db);
      return { ok: true };
    }
  }

  // History
  if (path === "/v1/me/history" && method === "POST") {
    const trackId = String(body.trackId || "");
    if (trackId) {
      db.history = db.history.filter((h) => h.trackId !== trackId);
      db.history.unshift({
        id: `hist_${Date.now()}`,
        trackId,
        playedAt: new Date().toISOString(),
        context: body.context,
      });
      if (db.history.length > 100) db.history.length = 100;
      saveDb(db);
      void resolveTrack(db, trackId);
    }
    return { ok: true };
  }
  if (path === "/v1/me/history" && method === "GET") {
    const items = await Promise.all(
      db.history.slice(0, 30).map(async (h) => ({
        id: h.id,
        playedAt: h.playedAt,
        track: await resolveTrack(db, h.trackId),
      })),
    );
    return { items, nextCursor: null };
  }

  // Hidden
  if (path === "/v1/me/hidden" && method === "GET") {
    return { items: db.hidden };
  }

  // Lyrics changes / reports
  if (path === "/v1/me/lyrics/changes") {
    return { ids: [], now: new Date().toISOString(), reset: false };
  }

  // Charts, Mixes, Wave, Friends, Notifications, Imports, etc.
  if (path === "/v1/charts/tracks") {
    return {
      items: await fetchPopularTracksLocal(),
      updatedAt: new Date().toISOString(),
    };
  }
  if (path === "/v1/charts/albums") {
    return {
      items: await fetchPopularAlbumsLocal(),
      updatedAt: new Date().toISOString(),
    };
  }
  if (path.startsWith("/v1/charts/"))
    return { items: [], updatedAt: new Date().toISOString() };
  if (path === "/v1/me/mixes")
    return { items: [], generatedAt: new Date().toISOString() };
  if (path === "/v1/me/wave/styles") return { items: [] };
  if (path === "/v1/me/wave")
    return { batchId: "local-wave", items: await fetchWaveTracksLocal() };
  if (path.startsWith("/v1/me/friends") || path.startsWith("/v1/friends"))
    return { items: [] };
  if (path.startsWith("/v1/me/notifications"))
    return { items: [], unreadCount: 0 };
  if (path.startsWith("/v1/me/imports")) return { items: [] };

  return { ok: true, items: [] };
}
