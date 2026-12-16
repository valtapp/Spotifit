import { describe, expect, it } from "vitest";
import type { LocalLibrarySnapshot } from "@/shared/api/localGuestBackend";
import { mergeLibrary, serializeRemote } from "./libraryMerge";

function emptyLocal(): LocalLibrarySnapshot {
  return {
    likes: [],
    playlists: [],
    trackCache: {},
    likeTombstones: {},
    playlistTombstones: {},
  };
}

const playlist = {
  id: "pl-1",
  name: "Road trip",
  description: null,
  isPublic: false,
  coverUrl: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  revision: 1,
  trackIds: ["t1"],
};

describe("library merge", () => {
  it("merges local likes with likes already in Supabase", () => {
    const local = {
      ...emptyLocal(),
      likes: [{ trackId: "local-track", likedAt: "2026-12-10T10:00:00.000Z" }],
    };
    const result = mergeLibrary(local, {
      favorites: [
        { trackId: "remote-track", likedAt: "2026-12-09T10:00:00.000Z" },
      ],
      playlists: [],
    });
    expect(result.snapshot.likes.map((like) => like.trackId).sort()).toEqual([
      "local-track",
      "remote-track",
    ]);
    expect(result.localChanged).toBe(true);
    expect(result.remoteChanged).toBe(true);
  });

  it("removes a like everywhere with a newer tombstone", () => {
    const local = {
      ...emptyLocal(),
      likeTombstones: { t1: "2026-12-12T10:00:00.000Z" },
    };
    const result = mergeLibrary(local, {
      favorites: [{ trackId: "t1", likedAt: "2026-12-10T10:00:00.000Z" }],
    });
    expect(result.snapshot.likes).toEqual([]);
    expect(result.snapshot.likeTombstones.t1).toBe("2026-12-12T10:00:00.000Z");
    expect(result.remoteChanged).toBe(true);
  });

  it("applies a remote removal to a local like", () => {
    const local = {
      ...emptyLocal(),
      likes: [{ trackId: "t1", likedAt: "2026-12-10T10:00:00.000Z" }],
    };
    const result = mergeLibrary(local, {
      favorites: [{ trackId: "t1", removedAt: "2026-12-12T10:00:00.000Z" }],
    });
    expect(result.snapshot.likes).toEqual([]);
    expect(result.snapshot.likeTombstones.t1).toBe("2026-12-12T10:00:00.000Z");
    expect(result.localChanged).toBe(true);
  });

  it("keeps a like made again after a removal", () => {
    const local = {
      ...emptyLocal(),
      likes: [{ trackId: "t1", likedAt: "2026-12-13T10:00:00.000Z" }],
    };
    const result = mergeLibrary(local, {
      favorites: [{ trackId: "t1", removedAt: "2026-12-12T10:00:00.000Z" }],
    });
    expect(result.snapshot.likes.map((like) => like.trackId)).toEqual(["t1"]);
    expect(result.snapshot.likeTombstones).toEqual({});
  });

  it("merges playlists from both devices and keeps the newest edit", () => {
    const local = {
      ...emptyLocal(),
      playlists: [playlist, { ...playlist, id: "pl-local", name: "Local" }],
    };
    const result = mergeLibrary(local, {
      favorites: [],
      playlists: [
        {
          ...playlist,
          name: "Renamed on PC",
          updatedAt: "2026-12-14T10:00:00.000Z",
          revision: 2,
        },
        { ...playlist, id: "pl-remote", name: "Remote" },
      ],
    });
    expect(result.snapshot.playlists.map((item) => item.id).sort()).toEqual([
      "pl-1",
      "pl-local",
      "pl-remote",
    ]);
    expect(
      result.snapshot.playlists.find((item) => item.id === "pl-1")?.name,
    ).toBe("Renamed on PC");
    expect(result.localChanged).toBe(true);
    expect(result.remoteChanged).toBe(true);
  });

  it("removes a deleted playlist on the other device", () => {
    const local = { ...emptyLocal(), playlists: [playlist] };
    const result = mergeLibrary(local, {
      playlists: [{ id: "pl-1", deletedAt: "2026-12-15T10:00:00.000Z" }],
    });
    expect(result.snapshot.playlists).toEqual([]);
    expect(result.snapshot.playlistTombstones["pl-1"]).toBe(
      "2026-12-15T10:00:00.000Z",
    );
  });

  it("writes favorites and playlists in a shape it can read again", () => {
    const source = {
      ...emptyLocal(),
      likes: [{ trackId: "t1", likedAt: "2026-12-10T10:00:00.000Z" }],
      playlists: [playlist],
      trackCache: {
        t1: { id: "t1", title: "Song", artists: [{ name: "Artist" }] },
      },
      likeTombstones: { t2: "2026-12-11T10:00:00.000Z" },
      playlistTombstones: { "pl-2": "2026-12-11T10:00:00.000Z" },
    };
    const remote = serializeRemote(source);
    const result = mergeLibrary(emptyLocal(), remote);
    expect(result.snapshot.likes).toEqual(source.likes);
    expect(result.snapshot.playlists[0]).toMatchObject({
      id: "pl-1",
      trackIds: ["t1"],
    });
    expect(result.snapshot.likeTombstones).toEqual(source.likeTombstones);
    expect(result.snapshot.playlistTombstones).toEqual(
      source.playlistTombstones,
    );
    expect(result.snapshot.trackCache.t1).toEqual(source.trackCache.t1);
    expect(result.remoteChanged).toBe(false);
  });
});
