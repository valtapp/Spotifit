import type { ListeningHistoryEntry } from "@/shared/history/localListeningHistory";

export type HistoryMergeResult = {
  entries: ListeningHistoryEntry[];
  localChanged: boolean;
  remoteChanged: boolean;
};

const MAX_HISTORY_ENTRIES = 100;
const EPOCH = new Date(0).toISOString();

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseTime(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return "";
}

function timeOf(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeContext(
  value: unknown,
): { type: string; id?: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const type = text(raw.type).slice(0, 64);
  if (!type) return null;
  const id = text(raw.id).slice(0, 256);
  return id ? { type, id } : { type };
}

function normalizeEntry(value: unknown): ListeningHistoryEntry | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const trackId = text(raw.trackId) || text(raw.track_id) || text(raw.id);
  if (!trackId) return null;
  const playedAt =
    parseTime(raw.playedAt) ||
    parseTime(raw.played_at) ||
    parseTime(raw.listenedAt) ||
    parseTime(raw.listened_at) ||
    EPOCH;
  const track =
    raw.track && typeof raw.track === "object" && !Array.isArray(raw.track)
      ? raw.track
      : undefined;
  return {
    id: text(raw.id) || `hist_${trackId}_${playedAt}`,
    trackId,
    playedAt,
    context: normalizeContext(raw.context),
    ...(track ? { track } : {}),
  };
}

export function parseHistoryEntries(raw: unknown): ListeningHistoryEntry[] {
  let source = raw;
  if (source && typeof source === "object" && !Array.isArray(source)) {
    const object = source as Record<string, unknown>;
    source = object.entries ?? object.items ?? object.history ?? [];
  }
  if (!Array.isArray(source)) return [];
  const entries: ListeningHistoryEntry[] = [];
  for (const item of source) {
    const entry = normalizeEntry(item);
    if (entry) entries.push(entry);
  }
  return entries;
}

function addEntry(
  target: Map<string, ListeningHistoryEntry>,
  entry: ListeningHistoryEntry,
) {
  const previous = target.get(entry.trackId);
  if (!previous) {
    target.set(entry.trackId, entry);
    return;
  }
  const previousTime = timeOf(previous.playedAt);
  const nextTime = timeOf(entry.playedAt);
  if (nextTime > previousTime) {
    target.set(entry.trackId, {
      ...entry,
      track: entry.track ?? previous.track,
      context: entry.context ?? previous.context,
    });
    return;
  }
  if (nextTime === previousTime) {
    target.set(entry.trackId, {
      ...previous,
      track: entry.track ?? previous.track,
      context: entry.context ?? previous.context,
    });
    return;
  }
  if (!previous.track && entry.track) {
    target.set(entry.trackId, { ...previous, track: entry.track });
  }
}

function resolve(entries: ListeningHistoryEntry[]): ListeningHistoryEntry[] {
  const map = new Map<string, ListeningHistoryEntry>();
  for (const entry of entries) addEntry(map, entry);
  return [...map.values()]
    .sort(
      (a, b) =>
        timeOf(b.playedAt) - timeOf(a.playedAt) ||
        a.trackId.localeCompare(b.trackId),
    )
    .slice(0, MAX_HISTORY_ENTRIES);
}

function canonical(entries: ListeningHistoryEntry[]): string {
  return JSON.stringify(
    [...entries]
      .sort((a, b) => a.trackId.localeCompare(b.trackId))
      .map((entry) => [
        entry.id,
        entry.trackId,
        entry.playedAt,
        entry.context?.type ?? "",
        entry.context?.id ?? "",
        entry.track ?? null,
      ]),
  );
}

export function mergeHistory(
  local: ListeningHistoryEntry[],
  remote: unknown,
): HistoryMergeResult {
  const localNormalized = resolve(parseHistoryEntries(local));
  const remoteNormalized = resolve(parseHistoryEntries(remote));
  const merged = resolve([...localNormalized, ...remoteNormalized]);
  const mergedKey = canonical(merged);
  return {
    entries: merged,
    localChanged: canonical(localNormalized) !== mergedKey,
    remoteChanged: canonical(remoteNormalized) !== mergedKey,
  };
}
