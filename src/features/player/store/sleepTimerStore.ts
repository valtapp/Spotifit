import { create } from "zustand";

export type SleepTimerMode = "off" | "countdown" | "track-end";

export const SLEEP_TIMER_MINUTES = [5, 10, 15, 30, 45, 60] as const;

const STORAGE_KEY = "spotifit_sleep_timer";

interface SleepTimerState {
  mode: SleepTimerMode;
  /** Wall clock time when playback must stop (countdown mode). */
  endsAt: number | null;
  /** Track that must finish (end-of-track mode). */
  trackId: string | null;
  totalMs: number;
  startMinutes: (minutes: number) => void;
  startEndOfTrack: (trackId: string | null) => void;
  cancel: () => void;
}

function restore(): Pick<SleepTimerState, "mode" | "endsAt" | "trackId" | "totalMs"> {
  const empty = { mode: "off" as SleepTimerMode, endsAt: null, trackId: null, totalMs: 0 };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SleepTimerState>;
    if (parsed.mode === "countdown" && parsed.endsAt && parsed.endsAt > Date.now()) {
      return {
        mode: "countdown",
        endsAt: parsed.endsAt,
        trackId: null,
        totalMs: parsed.totalMs ?? 0,
      };
    }
    if (parsed.mode === "track-end" && parsed.trackId) {
      return { mode: "track-end", endsAt: null, trackId: parsed.trackId, totalMs: 0 };
    }
  } catch {
    // ignore a broken store
  }
  return empty;
}

function persist(state: Pick<SleepTimerState, "mode" | "endsAt" | "trackId" | "totalMs">) {
  if (typeof window === "undefined") return;
  try {
    if (state.mode === "off") {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage is optional
  }
}

const initial = restore();

export const useSleepTimerStore = create<SleepTimerState>((set, get) => {
  const save = () => {
    const { mode, endsAt, trackId, totalMs } = get();
    persist({ mode, endsAt, trackId, totalMs });
  };
  return {
    ...initial,
    startMinutes: (minutes: number) => {
      const totalMs = Math.round(minutes * 60_000);
      set({ mode: "countdown", endsAt: Date.now() + totalMs, trackId: null, totalMs });
      save();
    },
    startEndOfTrack: (trackId: string | null) => {
      set({ mode: "track-end", endsAt: null, trackId, totalMs: 0 });
      save();
    },
    cancel: () => {
      set({ mode: "off", endsAt: null, trackId: null, totalMs: 0 });
      save();
    },
  };
});
