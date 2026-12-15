import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { LuEllipsisVertical, LuTimer, LuCheck } from "react-icons/lu";
import { Notch } from "@/shared/ui";
import { registerBackHandler } from "@/shared/lib/backStack";
import { usePlayerStore } from "../store/playerStore";
import {
  SLEEP_TIMER_MINUTES,
  useSleepTimerStore,
} from "../store/sleepTimerStore";

function formatRemaining(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** The menu sits in the player screen only. */
export function SleepTimerHud() {
  const location = useLocation();
  // the phone opens the player as an overlay, not as the /player route
  const fullscreen = usePlayerStore((state) => state.fullscreen);
  if (location.pathname !== "/player" && !fullscreen) return null;
  return (
    <div className="fixed right-1.5 top-1.5 z-[85]">
      <Notch align="end" tone="glass" blur>
        <SleepTimerMenu />
      </Notch>
    </div>
  );
}

/** Three-dot menu in the player: sleep timer durations and cancel. */
export function SleepTimerMenu() {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const rootRef = useRef<HTMLDivElement>(null);

  const mode = useSleepTimerStore((state) => state.mode);
  const endsAt = useSleepTimerStore((state) => state.endsAt);
  const startMinutes = useSleepTimerStore((state) => state.startMinutes);
  const startEndOfTrack = useSleepTimerStore((state) => state.startEndOfTrack);
  const cancel = useSleepTimerStore((state) => state.cancel);
  const currentTrack = usePlayerStore((state) => state.currentTrack);

  useEffect(() => {
    if (mode !== "countdown") return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [mode, endsAt]);

  useEffect(() => {
    if (!open) return;
    return registerBackHandler(() => {
      setOpen(false);
      return true;
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const remainingMs = mode === "countdown" && endsAt ? endsAt - now : 0;
  const indicator =
    mode === "countdown"
      ? formatRemaining(remainingMs)
      : mode === "track-end"
        ? "fin"
        : null;

  const itemClass =
    "flex h-[32px] w-full cursor-pointer items-center gap-[8px] rounded-[6px] border-0 bg-transparent px-[8px] text-left text-[12.5px] text-text-secondary transition-colors hover:bg-black/[0.06] hover:text-text-primary dark:hover:bg-white/[0.08]";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Minuteur de veille"
        title="Minuteur de veille"
        onClick={() => {
          setNow(Date.now());
          setOpen((value) => !value);
        }}
        className="inline-flex h-[26px] cursor-pointer items-center gap-[4px] rounded-control border-none bg-transparent px-[6px] text-white/70 transition-colors select-none hover:bg-white/10 hover:text-white active:scale-95"
      >
        {indicator && (
          <span className="text-[11px] font-[600] tabular-nums text-white/80">
            {indicator}
          </span>
        )}
        <LuEllipsisVertical size={16} />
      </button>

      {open && (
        <div className="absolute right-0 top-[32px] z-[120] w-[214px] rounded-[12px] border-[0.5px] border-border-tertiary bg-bg-primary p-[6px] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.45)]">
          <p className="m-0 flex items-center gap-[6px] px-[8px] pb-[6px] pt-[4px] text-[11px] font-[600] uppercase tracking-[0.04em] text-text-tertiary">
            <LuTimer size={13} />
            Minuteur de veille
          </p>
          <div className="grid grid-cols-3 gap-[4px] px-[2px] pb-[4px]">
            {SLEEP_TIMER_MINUTES.map((minutes) => {
              const active =
                mode === "countdown" &&
                endsAt !== null &&
                Math.abs(endsAt - now - minutes * 60_000) < 1500;
              return (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => {
                    startMinutes(minutes);
                    setOpen(false);
                  }}
                  className={`h-[30px] cursor-pointer rounded-[7px] border-0 text-[12px] font-[600] transition-colors ${
                    active
                      ? "bg-accent-brand text-white"
                      : "bg-black/[0.06] text-text-secondary hover:text-text-primary dark:bg-white/[0.07]"
                  }`}
                >
                  {minutes} min
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className={`${itemClass} disabled:cursor-default disabled:opacity-50`}
            disabled={!currentTrack}
            onClick={() => {
              startEndOfTrack(currentTrack?.id ?? null);
              setOpen(false);
            }}
          >
            {mode === "track-end" ? (
              <LuCheck size={14} className="text-accent-brand-text" />
            ) : (
              <span className="h-[14px] w-[14px]" />
            )}
            Fin de la piste en cours
          </button>
          {mode !== "off" && (
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                cancel();
                setOpen(false);
              }}
            >
              <span className="h-[14px] w-[14px]" />
              Annuler le minuteur
            </button>
          )}
          {mode === "countdown" && (
            <p className="m-0 px-[8px] pb-[2px] pt-[4px] text-[11px] text-text-tertiary">
              Reste {formatRemaining(remainingMs)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
