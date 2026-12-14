// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

async function loadModule() {
  vi.resetModules();
  return import("./useLikedTracks");
}

function storedLikes(): string[] {
  const raw = localStorage.getItem("spotifit_local_db_v1");
  if (!raw) return [];
  const parsed = JSON.parse(raw) as { likes?: { trackId: string }[] };
  return (parsed.likes ?? []).map((entry) => entry.trackId);
}

describe("likes without an account", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it("saves the like locally, lists it, and finds it again after a restart", async () => {
    const first = await loadModule();
    await first.loadLikedTracks();
    await flush();
    expect(first.likedTracksSnapshot().tracks).toHaveLength(0);

    await first.setTrackLiked("yt-guest-1", true);
    await flush();

    expect(storedLikes()).toContain("yt-guest-1");
    expect(
      first.likedTracksSnapshot().tracks.map((track) => track.id),
    ).toContain("yt-guest-1");
    expect(first.isTrackLikedNow("yt-guest-1")).toBe(true);

    const restarted = await loadModule();
    await restarted.loadLikedTracks();
    await flush();

    expect(
      restarted.likedTracksSnapshot().tracks.map((track) => track.id),
    ).toContain("yt-guest-1");
    expect(restarted.isTrackLikedNow("yt-guest-1")).toBe(true);
  });

  it("removes the like locally and forgets it after a restart", async () => {
    const first = await loadModule();
    await first.setTrackLiked("yt-guest-2", true);
    await flush();
    await first.setTrackLiked("yt-guest-2", false);
    await flush();

    expect(storedLikes()).not.toContain("yt-guest-2");
    expect(first.isTrackLikedNow("yt-guest-2")).toBe(false);

    const restarted = await loadModule();
    await restarted.loadLikedTracks();
    await flush();

    expect(
      restarted.likedTracksSnapshot().tracks.map((track) => track.id),
    ).not.toContain("yt-guest-2");
  });
});
