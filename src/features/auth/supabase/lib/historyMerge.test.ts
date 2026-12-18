import { describe, it, expect } from "vitest";
import { mergeHistory, parseHistoryEntries } from "./historyMerge";
import type { ListeningHistoryEntry } from "@/shared/history/localListeningHistory";

function entry(
  trackId: string,
  playedAt: string,
  extra: Partial<ListeningHistoryEntry> = {},
): ListeningHistoryEntry {
  return {
    id: `hist_${trackId}`,
    trackId,
    playedAt,
    context: { type: "album", id: "album-1" },
    ...extra,
  };
}

const trackA = { id: "a", title: "Track A", artists: "Artist A" };
const trackB = { id: "b", title: "Track B", artists: "Artist B" };

describe("mergeHistory", () => {
  it("keeps local and remote tracks and takes the newest play date", () => {
    const local = [
      entry("a", "2026-12-10T10:00:00.000Z", { track: trackA }),
      entry("b", "2026-12-12T10:00:00.000Z", { track: trackB }),
    ];
    const remote = [
      entry("a", "2026-12-13T10:00:00.000Z", { track: trackA }),
      entry("c", "2026-12-11T10:00:00.000Z", {
        track: { id: "c", title: "Track C", artists: "Artist C" },
      }),
    ];

    const result = mergeHistory(local, { entries: remote });

    expect(result.entries.map((item) => item.trackId)).toEqual(["a", "b", "c"]);
    expect(result.entries.find((item) => item.trackId === "a")?.playedAt).toBe(
      "2026-12-13T10:00:00.000Z",
    );
    expect(result.localChanged).toBe(true);
    expect(result.remoteChanged).toBe(true);
  });

  it("reports no change when local and remote already agree", () => {
    const entries = [
      entry("a", "2026-12-13T10:00:00.000Z", { track: trackA }),
      entry("b", "2026-12-12T10:00:00.000Z", { track: trackB }),
    ];
    const result = mergeHistory(entries, entries);
    expect(result.localChanged).toBe(false);
    expect(result.remoteChanged).toBe(false);
    expect(result.entries).toHaveLength(2);
  });

  it("keeps context and track snapshots from either side", () => {
    const result = mergeHistory(
      [entry("a", "2026-12-13T10:00:00.000Z")],
      [
        entry("a", "2026-12-13T10:00:00.000Z", {
          context: { type: "playlist", id: "pl-1" },
          track: trackA,
        }),
      ],
    );
    expect(result.entries[0]?.track).toEqual(trackA);
    expect(result.entries[0]?.context).toEqual({
      type: "playlist",
      id: "pl-1",
    });
  });

  it("caps the merged history at 100 entries", () => {
    const local: ListeningHistoryEntry[] = [];
    const remote: ListeningHistoryEntry[] = [];
    for (let index = 0; index < 60; index++) {
      local.push(
        entry(
          `l${index}`,
          `2026-12-01T${String(index).padStart(2, "0")}:00:00.000Z`,
        ),
      );
      remote.push(
        entry(
          `r${index}`,
          `2026-12-02T${String(index).padStart(2, "0")}:00:00.000Z`,
        ),
      );
    }
    const result = mergeHistory(local, remote);
    expect(result.entries).toHaveLength(100);
  });

  it("reads old plain arrays and drops malformed entries", () => {
    const parsed = parseHistoryEntries([
      { trackId: "a", playedAt: "2026-12-13T10:00:00.000Z" },
      null,
      { playedAt: "bad" },
      "nope",
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.trackId).toBe("a");
  });
});
