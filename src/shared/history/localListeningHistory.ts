/**
 * Device copy of the listening history. The Supabase sync layer merges it with
 * the Google account row and keeps one snapshot per account.
 */
export interface ListeningHistoryContext {
  type: string;
  id?: string;
}

export interface ListeningHistoryEntry {
  id: string;
  trackId: string;
  playedAt: string;
  context?: ListeningHistoryContext | null;
  track?: unknown;
}

export const LISTENING_HISTORY_KEY = "spotifit_listening_history_device_v1";
export const LISTENING_HISTORY_CHANGED_EVENT =
  "spotifit-listening-history-changed";

const MAX_ENTRIES = 100;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeContext(value: unknown): ListeningHistoryContext | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const type = text(raw.type).slice(0, 64);
  if (!type) return null;
  const id = text(raw.id).slice(0, 256);
  return id ? { type, id } : { type };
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

export function normalizeListeningEntry(
  value: unknown,
): ListeningHistoryEntry | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const trackId = text(raw.trackId) || text(raw.track_id) || text(raw.id);
  if (!trackId) return null;
  const playedAt =
    parseTime(raw.playedAt) ||
    parseTime(raw.played_at) ||
    parseTime(raw.listenedAt) ||
    parseTime(raw.listened_at) ||
    new Date(0).toISOString();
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

export function parseListeningEntries(raw: unknown): ListeningHistoryEntry[] {
  let source = raw;
  if (source && typeof source === "object" && !Array.isArray(source)) {
    const object = source as Record<string, unknown>;
    source = object.entries ?? object.items ?? object.history ?? [];
  }
  if (!Array.isArray(source)) return [];
  const entries: ListeningHistoryEntry[] = [];
  for (const item of source) {
    const entry = normalizeListeningEntry(item);
    if (entry) entries.push(entry);
  }
  return entries;
}

function emitChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LISTENING_HISTORY_CHANGED_EVENT));
}

export function readActiveListeningHistory(): ListeningHistoryEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(LISTENING_HISTORY_KEY);
    if (!raw) return [];
    return parseListeningEntries(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export function writeActiveListeningHistory(
  entries: ListeningHistoryEntry[],
  notify = true,
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      LISTENING_HISTORY_KEY,
      JSON.stringify({ entries: entries.slice(0, MAX_ENTRIES) }),
    );
    if (notify) emitChanged();
  } catch {
    return;
  }
}

export function recordListeningEntry(input: {
  trackId: string;
  playedAt?: string;
  context?: ListeningHistoryContext | null;
  track?: unknown;
}): void {
  if (!input.trackId) return;
  const playedAt = input.playedAt || new Date().toISOString();
  const entry: ListeningHistoryEntry = {
    id: `hist_${input.trackId}_${playedAt}`,
    trackId: input.trackId,
    playedAt,
    context: normalizeContext(input.context),
    ...(input.track ? { track: input.track } : {}),
  };
  const previous = readActiveListeningHistory().filter(
    (item) => item.trackId !== entry.trackId,
  );
  writeActiveListeningHistory([entry, ...previous]);
}

export function subscribeListeningHistory(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => listener();
  window.addEventListener(LISTENING_HISTORY_CHANGED_EVENT, handler);
  return () =>
    window.removeEventListener(LISTENING_HISTORY_CHANGED_EVENT, handler);
}
