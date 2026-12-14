import { useId } from "react";
import { motion } from "framer-motion";
import { cn } from "@/shared/lib/utils";
import { isNativeShell } from "@/shared/utils/nativeShell";

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  const pillId = useId();
  // on a phone the track takes the whole width and the labels wrap, so a long
  // choice is never cut off; three choices or more get one line each
  const phone = isNativeShell();
  const vertical = phone && options.length >= 3;

  return (
    <div
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      className={cn(
        phone
          ? cn(
              "flex w-full items-stretch rounded-item bg-fill p-[3px]",
              vertical ? "flex-col gap-[2px]" : "min-h-[36px]",
            )
          : "inline-flex h-[34px] w-fit shrink-0 items-center rounded-item bg-fill p-[3px]",
        disabled && "pointer-events-none cursor-not-allowed opacity-50",
      )}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => !disabled && onChange(opt.value)}
            aria-pressed={isActive}
            className={cn(
              "relative inline-flex cursor-pointer items-center rounded-control border-0 bg-transparent text-body transition-colors",
              phone
                ? "min-w-0 flex-1 justify-center px-[8px] py-[8px] text-center leading-[16px] whitespace-normal"
                : "h-full px-[12px] leading-none whitespace-nowrap",
              isActive
                ? "text-text-primary"
                : "text-text-secondary hover:text-text-primary",
            )}
            style={{ fontWeight: 500 }}
          >
            {isActive ? (
              <motion.span
                layoutId={pillId}
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-control bg-fill-hover"
              />
            ) : null}
            <span className="relative">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
