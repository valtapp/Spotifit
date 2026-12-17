import { playerEngine } from "@/features/player";
import { fetchArtist } from "@/features/artist/hooks/useArtist";
import { fetchCollection } from "../hooks/useCollection";
import { api, mediaUrl, toClientTrack } from "@/shared/api";
import type { Track } from "@/shared/types";

async function playTracks(
  tracks: Track[],
  context: string,
  coverUrl: string,
): Promise<void> {
  const [first] = tracks;
  if (!first) return;
  playerEngine.clearQueue();
  await playerEngine.playTrack(first, tracks, context, coverUrl);
}

/** Plays an album or a playlist from the start, queue included. */
export function playCollection(
  type: "album" | "playlist",
  id: string,
): Promise<void> {
  playerEngine.primeUserGesture();
  return fetchCollection(type, id)
    .then((data) => playTracks(data.tracks, `${type}:${id}`, data.coverUrl))
    .catch(() => undefined);
}

async function loadResumeTracks(
  type: "album" | "playlist",
  id: string,
): Promise<{ tracks: Track[]; coverUrl: string } | null> {
  if (type === "playlist" && id.startsWith("local_pl_")) {
    const response = await api.readUserPlaylist(id, { limit: 500 });
    if (response.notModified) return null;
    const tracks = response.items.map((item) => ({
      ...toClientTrack(item.track),
      playlistItemId: item.id,
      addedAt: item.addedAt,
    }));
    const ownCover = response.playlist.coverUrl
      ? mediaUrl(response.playlist.coverUrl)
      : "";
    return {
      tracks,
      coverUrl:
        ownCover || tracks.find((track) => track.coverUrl)?.coverUrl || "",
    };
  }
  const collection = await fetchCollection(type, id);
  return { tracks: collection.tracks, coverUrl: collection.coverUrl };
}

/** Continues an album or playlist where the last played track left it. */
export async function resumeCollection(
  type: "album" | "playlist",
  id: string,
  lastTrackId?: string,
): Promise<void> {
  playerEngine.primeUserGesture();
  try {
    const data = await loadResumeTracks(type, id);
    if (!data || data.tracks.length === 0) return;
    const found = lastTrackId
      ? data.tracks.findIndex((track) => track.id === lastTrackId)
      : -1;
    const start = found >= 0 ? data.tracks[found] : data.tracks[0];
    if (!start) return;
    playerEngine.clearQueue();
    await playerEngine.playTrack(
      start,
      data.tracks,
      `${type}:${id}`,
      data.coverUrl,
    );
  } catch {
    return;
  }
}

/** Plays an artist's tracks from the start, queue included. */
export function playArtist(id: string): Promise<void> {
  playerEngine.primeUserGesture();
  return fetchArtist(id)
    .then((data) => playTracks(data.tracks, `artist:${id}`, data.coverUrl))
    .catch(() => undefined);
}
