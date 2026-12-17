import { memo, useState } from "react";
import ScrollableRow from "@/shared/ui/ScrollableRow";
import CoverPlayOverlay from "@/shared/ui/CoverPlayOverlay";
import { CoverImage } from "@/entities/cover";
import { useTranslation } from "@/languages";
import type { ResumeCollectionItem } from "../lib/adaptiveHome";
import SectionHeading from "./SectionHeading";

function ResumeCard({
  item,
  onOpen,
  onPlay,
  onPrefetch,
}: {
  item: ResumeCollectionItem;
  onOpen: (item: ResumeCollectionItem) => void;
  onPlay: (item: ResumeCollectionItem) => void;
  onPrefetch: (item: ResumeCollectionItem) => void;
}) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const { t } = useTranslation();
  const title = item.title || "Playlist";
  const subtitle = item.isOwn ? t("common.playlists") : item.subtitle;

  return (
    <div
      className="group relative flex-shrink-0 w-[175px] cursor-pointer select-none transition-transform duration-150 active:scale-[0.98]"
      onPointerDown={() => onPrefetch(item)}
      onClick={() => onOpen(item)}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-control bg-border-alpha-14">
        {item.coverUrl ? (
          <CoverImage
            src={item.coverUrl}
            alt={title}
            fill
            sizes="175px"
            className={`object-cover transition-[transform,opacity] duration-300 ease-out group-hover:scale-105 ${
              imageLoaded ? "opacity-100" : "opacity-0"
            }`}
            onLoad={() => setImageLoaded(true)}
          />
        ) : null}
      </div>
      <CoverPlayOverlay onPlay={() => onPlay(item)} />
      <div className="flex flex-col mt-[8px]">
        <span className="truncate text-label font-[500] text-text-primary">
          {title}
        </span>
        {subtitle ? (
          <span className="truncate text-body text-text-tertiary">
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export interface ResumeSectionProps {
  items: ResumeCollectionItem[];
  headingMarginTop?: string;
  onOpen: (item: ResumeCollectionItem) => void;
  onPlay: (item: ResumeCollectionItem) => void;
  onPrefetch: (item: ResumeCollectionItem) => void;
}

function ResumeSection({
  items,
  headingMarginTop = "mt-[22px]",
  onOpen,
  onPlay,
  onPrefetch,
}: ResumeSectionProps) {
  const { locale } = useTranslation();
  const title = locale.startsWith("fr") ? "Reprendre" : "Pick up";
  return (
    <div className="flex flex-col">
      <SectionHeading title={title} marginTop={headingMarginTop} />
      <ScrollableRow className="flex gap-[28px] px-[24px] mt-[12px] overflow-x-auto pb-[2px]">
        {items.map((item) => (
          <ResumeCard
            key={item.key}
            item={item}
            onOpen={onOpen}
            onPlay={onPlay}
            onPrefetch={onPrefetch}
          />
        ))}
      </ScrollableRow>
    </div>
  );
}

export default memo(ResumeSection);
