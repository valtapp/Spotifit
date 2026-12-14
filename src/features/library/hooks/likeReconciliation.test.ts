import { describe, expect, it } from "vitest";
import {
  createLikeReconciliation,
  forgetConfirmedLikes,
  isLikeListStale,
  snapshotsMatch,
} from "./likeReconciliation";

describe("like reconciliation", () => {
  it("matches snapshots by total and first ids", () => {
    expect(
      snapshotsMatch(
        { total: 2, firstIds: ["a", "b"] },
        { total: 2, firstIds: ["a", "b"] },
      ),
    ).toBe(true);
    expect(
      snapshotsMatch(
        { total: 2, firstIds: ["a", "b"] },
        { total: 3, firstIds: ["a", "b"] },
      ),
    ).toBe(false);
    expect(
      snapshotsMatch(
        { total: 2, firstIds: ["a", "b"] },
        { total: 2, firstIds: ["b", "a"] },
      ),
    ).toBe(false);
  });

  it("forgets confirmed likes when a new list replaces the old one", () => {
    const state = createLikeReconciliation();
    forgetConfirmedLikes(state, { total: 2, firstIds: ["a", "b"] });
    expect([...state.seen.keys()]).toEqual(["a", "b"]);

    forgetConfirmedLikes(state, { total: 1, firstIds: ["b"] });
    expect([...state.seen.keys()]).toEqual(["b"]);
  });

  it("keeps likes that are still syncing or still wanted", () => {
    const state = createLikeReconciliation();
    forgetConfirmedLikes(state, { total: 2, firstIds: ["a", "b"] });
    state.pending.add("a");
    state.wanted.set("b", true);

    forgetConfirmedLikes(state, { total: 0, firstIds: [] });
    expect([...state.seen.keys()]).toEqual(["a", "b"]);
  });

  it("detects a stale list when the total shrinks or a like is missing", () => {
    const state = createLikeReconciliation();
    forgetConfirmedLikes(state, { total: 2, firstIds: ["a", "b"] });

    expect(
      isLikeListStale(state, { total: 2, firstIds: ["a", "b"] }, () => true),
    ).toBe(false);
    expect(
      isLikeListStale(state, { total: 1, firstIds: ["a"] }, () => true),
    ).toBe(true);
    expect(
      isLikeListStale(
        state,
        { total: 2, firstIds: ["a", "b"] },
        (id) => id !== "b",
      ),
    ).toBe(true);
  });

  it("does not call a list stale while a like is syncing", () => {
    const state = createLikeReconciliation();
    state.pending.add("a");
    expect(
      isLikeListStale(state, { total: 0, firstIds: [] }, () => false),
    ).toBe(false);
  });
});
