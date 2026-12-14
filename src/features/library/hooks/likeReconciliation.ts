export type LikeSnapshot = {
  total: number;
  firstIds: string[];
};

export type LikeReconciliation = {
  seen: Map<string, number>;
  wanted: Map<string, boolean>;
  pending: Set<string>;
};

export function createLikeReconciliation(): LikeReconciliation {
  return { seen: new Map(), wanted: new Map(), pending: new Set() };
}

export function snapshotsMatch(a: LikeSnapshot, b: LikeSnapshot): boolean {
  if (a.total !== b.total) return false;
  return a.firstIds.every((id, index) => id === b.firstIds[index]);
}

export function forgetConfirmedLikes(
  state: LikeReconciliation,
  snapshot: LikeSnapshot,
): void {
  for (const id of [...state.seen.keys()]) {
    if (state.pending.has(id) || state.wanted.has(id)) continue;
    state.seen.delete(id);
  }
  for (const [id, index] of snapshot.firstIds.map(
    (id, i) => [id, i] as const,
  )) {
    state.seen.set(id, index);
  }
}

export function isLikeListStale(
  state: LikeReconciliation,
  snapshot: LikeSnapshot,
  isLiked: (trackId: string) => boolean,
): boolean {
  if (snapshot.total < state.seen.size) return true;
  for (const [id] of state.seen) {
    if (!state.pending.has(id) && !state.wanted.has(id) && !isLiked(id)) {
      return true;
    }
  }
  return false;
}
