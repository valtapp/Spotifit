import { describe, it, expect } from "vitest";
import {
  pickForYouTracks,
  pickResumeCollections,
  rankHistoryArtists,
} from "./adaptiveHome";
import type { ListeningHistoryEntry } from "@/shared/history/localListeningHistory";
import type { Track } from "@/shared/types";

function track(id: string, title: string, artists: string): Track {
  return {
    id,
    title,
    artists,
    artistList: artists.split(", ").map((name) => ({ id: "", name })),
    coverUrl: `https://covers/${id}.jpg`,
    durationMs: 180_000,
    playCount: 0,
  };
}

function history(
  trackId: string,
  trackData: Track,
  playedAt: string,
  context: ListeningHistoryEntry["context"],
): ListeningHistoryEntry {
  return {
    id: `h_${trackId}_${playedAt}`,
    trackId,
    playedAt,
    context,
    track: trackData,
  };
}

describe("adaptive home helpers", () => {
  it("ranks artists by recent and repeated listening", () => {
    const entries = [
      history("1", track("1", "One", "Artist A"), "2026-12-16T10:00:00.000Z", {
        type: "album",
        id: "al1",
      }),
      history("2", track("2", "Two", "Artist B"), "2026-12-15T10:00:00.000Z", {
        type: "album",
        id: "al2",
      }),
      history(
        "3",
        track("3", "Three", "Artist A"),
        "2026-12-14T10:00:00.000Z",
        { type: "album", id: "al1" },
      ),
    ];
    expect(rankHistoryArtists(entries, 2)).toEqual(["Artist A", "Artist B"]);
  });

  it("builds resume rows from album and playlist contexts only once", () => {
    const entries = [
      history("1", track("1", "One", "Artist A"), "2026-12-16T10:00:00.000Z", {
        type: "album",
        id: "al1",
      }),
      history("2", track("2", "Two", "Artist A"), "2026-12-15T10:00:00.000Z", {
        type: "album",
        id: "al1",
      }),
      history(
        "3",
        track("3", "Three", "Artist B"),
        "2026-12-14T10:00:00.000Z",
        { type: "playlist", id: "local_pl_1" },
      ),
      history("4", track("4", "Four", "Artist B"), "2026-12-13T10:00:00.000Z", {
        type: "search",
      }),
    ];
    const items = pickResumeCollections(entries, [
      { id: "local_pl_1", name: "My Mix", coverUrl: null },
    ]);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ type: "album", id: "al1", trackId: "1" });
    expect(items[1]).toMatchObject({
      type: "playlist",
      id: "local_pl_1",
      title: "My Mix",
      isOwn: true,
    });
  });

  it("drops already played tracks and duplicates from for-you picks", () => {
    const candidates = [
      track("played", "Played", "Artist"),
      track("new", "New", "Artist"),
      track("new", "New", "Artist"),
      track("other", "Other", "Artist"),
    ];
    const picked = pickForYouTracks(candidates, new Set(["played"]), 5);
    expect(picked.map((item) => item.id)).toEqual(["new", "other"]);
  });
});
