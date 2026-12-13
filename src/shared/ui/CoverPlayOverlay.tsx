import { useEffect, useRef } from "react";
import { LuPlay } from "react-icons/lu";
import { cn } from "@/shared/lib";
import { useTranslation } from "@/languages";

export interface CoverPlayOverlayProps {
  /** Starts playback for the cover the overlay sits on. */
  onPlay?: () => void;
  /** Accessible name of the play button. */
  label?: string;
  /** Corner shape of the cover, `rounded-control` by default. */
  rounded?: string;
  /**
   * Positioning of the overlay. Defaults to a square pinned to the top of a
   * card (the cover sits there); pass `inset-0` when the parent is the cover.
   */
  className?: string;
  /** `sm` fits the 40-48px thumbnails of a track row. */
  size?: "sm" | "md";
  /** Turns the card toward the pointer. Off for list rows. */
  tilt?: boolean;
}

/** Maximum tip of the card toward the pointer, in degrees. */
const TILT_DEG = 9;

/**
 * Hover treatment shared by every cover tile: a thin white halo around the
 * cover, a light dimmed cover, a small white light that follows the cursor, a
 * slight tilt toward it and a play button that scales in. The overlay itself
 * never swallows clicks, so the card underneath keeps working.
 */
function CoverPlayOverlay({
  onPlay,
  label,
  rounded = "rounded-control",
  className,
  size = "md",
  tilt = true,
}: CoverPlayOverlayProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const card = root?.parentElement;
    if (!root || !card) return;

    const move = (event: Event) => {
      const pointer = event as PointerEvent;
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = pointer.clientX - rect.left;
      const y = pointer.clientY - rect.top;
      root.style.setProperty("--cover-halo-x", `${x}px`);
      root.style.setProperty("--cover-halo-y", `${y}px`);

      if (!tilt) return;
      const tiltX = (0.5 - y / rect.height) * TILT_DEG;
      const tiltY = (x / rect.width - 0.5) * TILT_DEG;
      card.style.transform =
        `perspective(900px) rotateX(${tiltX.toFixed(2)}deg) ` +
        `rotateY(${tiltY.toFixed(2)}deg)`;
    };

    const reset = () => {
      card.style.transform = "";
    };

    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", reset);
    return () => {
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", reset);
      card.style.transform = "";
    };
  }, [tilt]);

  return (
    <div
      ref={rootRef}
      aria-hidden={!onPlay}
      className={cn(
        "pointer-events-none absolute z-20 overflow-hidden transition-shadow duration-200",
        "group-hover:shadow-[0_0_14px_rgba(255,255,255,0.4)]",
        rounded,
        className ?? "top-0 left-0 aspect-square w-full",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 ring-[3px] ring-inset ring-white/15 transition-colors duration-200 group-hover:ring-[#1ED760]",
          rounded,
        )}
      />
      {onPlay && (
        <>
          <div className="absolute inset-0 bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
          <span
            aria-hidden
            className="absolute inset-0 opacity-0 mix-blend-screen transition-opacity duration-200 group-hover:opacity-100"
            style={{
              background:
                "radial-gradient(circle 90px at var(--cover-halo-x, 50%) var(--cover-halo-y, 50%), rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.14) 40%, rgba(255,255,255,0) 70%)",
            }}
          />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <button
              type="button"
              aria-label={label ?? t("common.play")}
              tabIndex={-1}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onPlay();
              }}
              className={cn(
                "pointer-events-auto flex scale-75 cursor-pointer items-center justify-center rounded-full border-0 bg-[#1ED760] p-0 text-black shadow-[0_10px_28px_rgba(30,215,96,0.7)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-100",
                size === "sm" ? "h-7 w-7" : "h-12 w-12",
              )}
            >
              <LuPlay
                size={size === "sm" ? 13 : 20}
                className="ml-0.5 fill-current"
              />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default CoverPlayOverlay;
