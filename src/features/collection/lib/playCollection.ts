import { playerEngine } from "@/features/player";
import { fetchArtist } from "@/features/artist/hooks/useArtist";
import { fetchCollection } from "../hooks/useCollection";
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

/** Plays an artist's tracks from the start, queue included. */
export function playArtist(id: string): Promise<void> {
  playerEngine.primeUserGesture();
  return fetchArtist(id)
    .then((data) => playTracks(data.tracks, `artist:${id}`, data.coverUrl))
    .catch(() => undefined);
}
