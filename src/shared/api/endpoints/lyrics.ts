import { ApiError } from "../apiError";
import { getAuthSession, getValidAccessToken } from "../auth-session";
import { clientCatalog } from "../clientCatalog";
import { getApiBaseUrl } from "../baseUrl";
import { heldEdgeKey } from "../edgeKey";
import { CLIENT_HEADERS } from "../http/clientHeaders";
import { call } from "../call";
import { signApiRequest, syncServerTime } from "../requestSigner";
import { buildRoute } from "../route";
import { instrumentalAnswer, readLyricsEvents } from "./lyricsEvents";
import type {
  ApiBody,
  LyricsSearchResult,
  LyricsStreamEvent,
} from "@/shared/contracts";

const LYRICS_CONNECT_TIMEOUT_MS = 12000;

type LyricsReport = Omit<
  ApiBody<"PUT /v1/me/lyrics/reports/:id">,
  "title" | "artist" | "durationMs"
>;

type LyricsHint = { title: string; artist: string; durationMs?: number };

function hintQuery(hint: LyricsHint) {
  return {
    title: hint.title.trim(),
    artist: hint.artist.trim(),
    durationMs:
      hint.durationMs && hint.durationMs > 0
        ? String(Math.round(hint.durationMs))
        : undefined,
  };
}

async function connect(
  path: string,
  signal: AbortSignal | undefined,
  heldEtag: string | undefined,
): Promise<Response> {
  const signedHeaders = await signApiRequest("GET", path);
  const accessToken = await getValidAccessToken();
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), LYRICS_CONNECT_TIMEOUT_MS);
  const edgeKey = heldEdgeKey();
  try {
    return await fetch(`${getApiBaseUrl()}${path}`, {
      credentials: "include",
      signal: signal
        ? AbortSignal.any([signal, timeout.signal])
        : timeout.signal,
      headers: {
        ...CLIENT_HEADERS,
        ...(edgeKey ? { "x-liner-edge": edgeKey } : {}),
        Accept: "application/json, text/event-stream",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(heldEtag ? { "If-None-Match": heldEtag } : {}),
        ...signedHeaders,
      },
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    if (timeout.signal.aborted)
      throw new ApiError(0, "Lyrics request timed out.", "TIMEOUT_ERROR");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLrclib(
  title: string,
  artist: string,
  durationMs?: number,
  signal?: AbortSignal,
): Promise<{ syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean } | null> {
  const cleanTitle = title.replace(/\s*\(.*?(official|video|audio|lyrics|hd|4k).*?\)/gi, "").trim();
  const cleanArtist = artist.split(/[,&]|feat\.?|ft\.?/i)[0].trim();
  try {
    const params = new URLSearchParams({ track_name: cleanTitle, artist_name: cleanArtist });
    if (durationMs && durationMs > 0) params.set("duration", String(Math.round(durationMs / 1000)));
    const r = await fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal });
    if (r.ok) return (await r.json()) as { syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean };
  } catch {}
  try {
    const params = new URLSearchParams({ q: `${cleanTitle} ${cleanArtist}`.trim() });
    const r = await fetch(`https://lrclib.net/api/search?${params.toString()}`, { signal });
    if (r.ok) {
      const arr = (await r.json()) as { syncedLyrics?: string | null; plainLyrics?: string | null; instrumental?: boolean }[];
      if (Array.isArray(arr) && arr.length > 0) {
        return arr.find((x) => x.syncedLyrics) ?? arr[0];
      }
    }
  } catch {}
  return null;
}

export const lyricsApi = {
  async searchLyrics(
    hint: LyricsHint,
    signal?: AbortSignal,
  ): Promise<LyricsSearchResult | null> {
    if (!getAuthSession()) {
      const found = await fetchLrclib(hint.title, hint.artist, hint.durationMs, signal);
      if (!found || (!found.syncedLyrics && !found.plainLyrics)) return null;
      const synced = Boolean(found.syncedLyrics);
      return {
        provider: "lrclib",
        cached: false,
        candidate: {
          provider: "lrclib",
          contentKind: synced ? "line_synced" : "plain",
          syncLevel: synced ? "line_level" : "plain",
          lyrics: {
            format: synced ? "lrc" : "plain",
            content: (found.syncedLyrics || found.plainLyrics || "").trim(),
          },
          quality: { total: synced ? 90 : 60, match: 90, content: 90, sync: synced ? 90 : 0, source: 80, reasons: [] },
        },
      };
    }
    try {
      const answer = await call(
        "GET /v1/me/lyrics/search",
        { query: hintQuery(hint) },
        { signal },
      );
      return answer as unknown as LyricsSearchResult;
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 404 &&
        err.code === "LYRICS_NOT_FOUND"
      ) {
        return null;
      }
      throw err;
    }
  },

  async reportLyrics(
    track: { id: string; title: string; artist: string; durationMs?: number },
    report: LyricsReport,
  ): Promise<void> {
    await call("PUT /v1/me/lyrics/reports/:id", {
      params: { id: track.id },
      body: {
        ...report,
        title: track.title.trim().slice(0, 300),
        artist: track.artist.trim().slice(0, 300),
        ...(track.durationMs && track.durationMs > 0
          ? { durationMs: Math.round(track.durationMs) }
          : {}),
      },
    });
  },

  async lyricsChangesSince(
    since: string,
    signal?: AbortSignal,
  ): Promise<{ ids: string[]; now: string; reset: boolean }> {
    return call("GET /v1/me/lyrics/changes", { query: { since } }, { signal });
  },

  async *streamLyrics(
    id: string,
    signal?: AbortSignal,
    hint?: LyricsHint,
    heldEtag?: string,
  ): AsyncGenerator<LyricsStreamEvent> {
    if (!getAuthSession()) {
      let title = hint?.title || "";
      let artist = hint?.artist || "";
      let durationMs = hint?.durationMs;
      if (!title) {
        try {
          const t = await clientCatalog.getTrack(id);
          title = t.title || "";
          artist = t.artists?.[0]?.name || "";
          durationMs = t.durationMs ?? undefined;
        } catch {}
      }
      if (!title) {
        yield { type: "done", cached: false, status: "not_found" } as LyricsStreamEvent;
        return;
      }
      const found = await fetchLrclib(title, artist, durationMs, signal);
      if (!found || found.instrumental || (!found.syncedLyrics && !found.plainLyrics)) {
        yield { type: "done", cached: false, status: "not_found", ...(found?.instrumental ? { instrumental: true } : {}) } as LyricsStreamEvent;
        return;
      }
      const synced = Boolean(found.syncedLyrics);
      const syncLevel = synced ? "line_level" : "plain";
      yield {
        type: "provider",
        provider: "lrclib",
        status: "found",
        syncLevel,
        candidate: {
          provider: "lrclib",
          contentKind: synced ? "line_synced" : "plain",
          syncLevel,
          lyrics: {
            format: synced ? "lrc" : "plain",
            content: (found.syncedLyrics || found.plainLyrics || "").trim(),
          },
          quality: { total: synced ? 90 : 60, match: 90, content: 90, sync: synced ? 90 : 0, source: 80, reasons: [] },
        },
      };
      yield {
        type: "done",
        cached: false,
        best: { provider: "lrclib", quality: synced ? 90 : 60, syncLevel },
      } as LyricsStreamEvent;
      return;
    }
    const { path } = buildRoute("GET /v1/tracks/:id/lyrics", {
      params: { id },
      query: {},
    });
    const res = await connect(path, signal, heldEtag);
    const date = res.headers?.get?.("date");
    if (date) syncServerTime(date);

    if (res.status === 304) {
      yield { type: "unchanged" };
      return;
    }
    if (!res.ok || !res.body) {
      const requestId = res.headers?.get?.("x-request-id") ?? undefined;
      throw new ApiError(res.status, res.statusText, undefined, requestId);
    }
    const etag = res.headers.get("etag");
    if (etag) yield { type: "validator", etag };
    if (res.headers.get("content-type")?.includes("application/json")) {
      yield instrumentalAnswer(await res.json());
      return;
    }
    yield* readLyricsEvents(res.body);
  },
};
