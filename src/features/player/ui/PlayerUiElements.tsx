import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/shared/lib";
import { isNativeShell } from "@/shared/utils/nativeShell";
import { VolumePicker } from "./VolumePicker";
import { FullscreenCoverArt } from "./FullscreenCoverArt";
import { FullscreenTrackInfo } from "./FullscreenTrackInfo";
import { FullscreenTimeline } from "./FullscreenTimeline";
import { FullscreenTransportControls } from "./FullscreenTransportControls";
import {
  BASE_COLUMN_WIDTH,
  fullscreenColumnScale,
} from "../lib/fullscreenScale";

function useFullscreenColumnScale(): number {
  const [scale, setScale] = useState(() =>
    fullscreenColumnScale(window.innerWidth, window.innerHeight),
  );

  useEffect(() => {
    const update = () =>
      setScale(fullscreenColumnScale(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return scale;
}

function useViewportSize(): { width: number; height: number } {
  const [size, setSize] = useState(() => ({
    width: typeof window === "undefined" ? 390 : window.innerWidth,
    height: typeof window === "undefined" ? 800 : window.innerHeight,
  }));

  useEffect(() => {
    const update = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return size;
}

/** Cover size on a phone: one column that fits the screen width and height. */
export function phoneColumnWidth(width: number, height: number): number {
  return Math.max(220, Math.min(340, width - 32, height - 300));
}

interface PlayerUiElementsProps {
  onDuration?: (duration: number) => void;
  onClose?: () => void;
  layout?: "vertical" | "horizontal";
}

const LAYOUT_TRANSITION = {
  duration: 0.5,
  ease: [0.22, 1, 0.36, 1],
} as const;

export function PlayerUiElements({
  onClose,
  layout = "vertical",
}: PlayerUiElementsProps) {
  const phone = isNativeShell();
  const viewport = useViewportSize();
  const scale = useFullscreenColumnScale();
  const scaled = scale > 1;
  const horizontal = !phone && layout === "horizontal";
  const columnWidth = phone
    ? phoneColumnWidth(viewport.width, viewport.height)
    : Math.round(BASE_COLUMN_WIDTH * scale);
  const columnStyle = scaled ? { width: columnWidth } : undefined;
  const columnClass = cn(
    "min-w-[240px]",
    !scaled &&
      (horizontal
        ? "w-[min(360px,34vw,calc(100vh-200px))]"
        : "w-[min(340px,32vw,calc(100vh-340px))]"),
  );

  // a phone has one narrow column: cover, text, timeline, controls and volume
  // must all stay inside the screen, and the cover must fit the height too
  if (phone) {
    return (
      <motion.div
        layout
        transition={LAYOUT_TRANSITION}
        className="my-auto flex shrink-0 flex-col items-stretch"
        style={{ width: columnWidth }}
      >
        <motion.div
          layout
          transition={LAYOUT_TRANSITION}
          className="relative aspect-square w-full shrink-0"
        >
          <FullscreenCoverArt sizes={`${Math.round(columnWidth)}px`} />
        </motion.div>

        <motion.div
          layout="position"
          transition={LAYOUT_TRANSITION}
          className="flex w-full min-w-0 flex-col"
        >
          <div className="mt-[18px] w-full min-w-0">
            <FullscreenTrackInfo onClose={onClose} />
          </div>

          <div className="mt-[16px] w-full min-w-0">
            <FullscreenTimeline />
          </div>

          <div className="mt-[14px] w-full min-w-0">
            <FullscreenTransportControls />
          </div>

          <div className="mt-[16px] flex w-full justify-center">
            <VolumePicker
              className="w-[70%] max-w-[240px]"
              size="sm"
              iconSize={22}
              iconClassName="text-white opacity-80 hover:opacity-100"
            />
          </div>
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      transition={LAYOUT_TRANSITION}
      className={cn(
        "flex",
        horizontal ? "flex-row items-stretch gap-[56px]" : "flex-col",
        !horizontal && columnClass,
      )}
      style={horizontal ? undefined : columnStyle}
    >
      <motion.div
        layout
        transition={LAYOUT_TRANSITION}
        className={cn("relative", horizontal && "aspect-square shrink-0")}
      >
        <FullscreenCoverArt sizes={`${columnWidth}px`} />
      </motion.div>

      <motion.div
        layout="position"
        transition={LAYOUT_TRANSITION}
        className={cn("flex flex-col", horizontal && columnClass)}
        style={horizontal ? columnStyle : undefined}
      >
        <div className={horizontal ? undefined : "mt-[24px]"}>
          <FullscreenTrackInfo onClose={onClose} />
        </div>

        <div className="mt-[22px]">
          <FullscreenTimeline />
        </div>

        <div className="mt-[20px]">
          <FullscreenTransportControls />
        </div>

        <div className="mt-[22px] flex justify-center">
          <VolumePicker
            className="w-[60%]"
            size="sm"
            iconSize={22}
            iconClassName="text-white opacity-80 hover:opacity-100"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

export default PlayerUiElements;
