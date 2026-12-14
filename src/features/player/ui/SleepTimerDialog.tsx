import { useState } from "react";
import { LuMoon } from "react-icons/lu";
import { useTranslation } from "@/languages";
import { Dialog } from "@/shared/ui";
import { SLEEP_TIMER_OPTIONS } from "../engine/sleepTimer";

interface SleepTimerActions {
  start: (minutes: number) => void;
  cancel: () => void;
  active: boolean;
}

export function formatSleepRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

interface SleepTimerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timer: SleepTimerActions;
  remainingMs: number;
  keepAwake: boolean;
  onKeepAwakeChange: (enabled: boolean) => void;
}

export function SleepTimerDialog({
  open,
  onOpenChange,
  timer,
  remainingMs,
  keepAwake,
  onKeepAwakeChange,
}: SleepTimerDialogProps) {
  const { t } = useTranslation();
  const [minutes, setMinutes] = useState(30);

  const start = () => {
    timer.start(minutes);
    onOpenChange(false);
  };

  const active = timer.active;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} maxWidth={420}>
      <div className="flex flex-col gap-[16px] px-[20px] pb-[20px]">
        <div className="flex items-center gap-[10px]">
          <LuMoon size={20} />
          <h2 className="m-0 text-title font-[600] text-text-primary">
            {t("player.sleep_timer.title")}
          </h2>
        </div>
        <p className="m-0 text-body text-text-secondary">
          {t("player.sleep_timer.description")}
        </p>

        {active ? (
          <div className="flex flex-col gap-[12px]">
            <div className="flex items-baseline justify-between">
              <span className="text-body text-text-secondary">
                {t("player.sleep_timer.remaining")}
              </span>
              <span className="text-title font-[600] tabular-nums text-text-primary">
                {formatSleepRemaining(remainingMs)}
              </span>
            </div>
            <button
              type="button"
              className="h-[40px] cursor-pointer rounded-item border-none bg-white/10 text-body text-text-primary hover:bg-white/15"
              onClick={() => {
                timer.cancel();
                onOpenChange(false);
              }}
            >
              {t("player.sleep_timer.cancel")}
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-[8px]">
              {SLEEP_TIMER_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMinutes(option)}
                  className={`h-[36px] min-w-[64px] cursor-pointer rounded-item border text-body transition-colors ${
                    minutes === option
                      ? "border-accent-brand-text bg-accent-brand-bg text-accent-brand-text"
                      : "border-white/10 bg-white/5 text-text-secondary hover:bg-white/10"
                  }`}
                >
                  {t("player.sleep_timer.minutes", { count: option })}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-[10px] text-body text-text-secondary">
              {t("player.sleep_timer.keep_awake")}
              <input
                type="checkbox"
                checked={keepAwake}
                onChange={(event) => onKeepAwakeChange(event.target.checked)}
              />
            </label>
            <p className="m-0 text-label text-text-tertiary">
              {t("player.sleep_timer.keep_awake_hint")}
            </p>
            <button
              type="button"
              className="h-[40px] cursor-pointer rounded-item border-none bg-btn-primary-bg text-body text-btn-primary-text hover:opacity-90"
              onClick={start}
            >
              {t("player.sleep_timer.start")}
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
