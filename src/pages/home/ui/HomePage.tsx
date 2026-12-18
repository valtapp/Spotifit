import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import PopularTracksSection from "@/features/home/ui/PopularTracksSection";
import DailyMixesSection from "@/features/home/ui/DailyMixesSection";
import MyWaveHero, { MyWaveBackdrop } from "@/features/home/ui/MyWaveHero";
import HomePageSkeleton, { MixesSectionSkeleton } from "./HomePageSkeleton";
import { usePopularTracksAllTime } from "@/features/home/hooks/usePopularTracks";
import { useListeningNow } from "@/features/home/hooks/useListeningNow";
import ListeningNowSection from "@/features/home/ui/ListeningNowSection";
import { useDailyMixes } from "@/features/home/hooks/useDailyMixes";
import {
  useForYouTracks,
  useResumeCollections,
  ResumeSection,
  type ResumeCollectionItem,
} from "@/features/home";
import {
  collectionPath,
  collectionPreviewState,
  prefetchCollection,
  resumeCollection,
} from "@/features/collection";
import {
  useMostSaved,
  usePopularAlbums,
} from "@/features/home/hooks/useExploreCollections";
import { useTranslation } from "@/languages";
import Button from "@/shared/ui/Button";
import { useHomeBackdrop } from "@/features/home/hooks/useHomeBackdrop";
import { probeHomeFeed, probeLines } from "@/features/home";

export default function HomePage() {
  const [attempt, setAttempt] = useState(0);
  return <HomeFeed key={attempt} onRetry={() => setAttempt((n) => n + 1)} />;
}

const PROBE_PRESS_MS = 600;

function HomeFeed({ onRetry }: { onRetry: () => void }) {
  const { t, locale } = useTranslation();
  const forYouTitle = locale.startsWith("fr") ? "Pour toi" : "For you";
  const navigate = useNavigate();
  const openResume = useCallback(
    (item: ResumeCollectionItem) => {
      if (item.type === "playlist" && item.isOwn) {
        navigate(`/library/playlist?id=${encodeURIComponent(item.id)}`);
        return;
      }
      navigate(collectionPath(item.type, item.id), {
        state: collectionPreviewState({
          coverUrl: item.coverUrl,
          title: item.title || "Playlist",
          subtitle: item.subtitle,
        }),
      });
    },
    [navigate],
  );
  const playResume = useCallback((item: ResumeCollectionItem) => {
    void resumeCollection(item.type, item.id, item.trackId);
  }, []);
  const prefetchResume = useCallback((item: ResumeCollectionItem) => {
    if (item.type !== "playlist" || !item.isOwn) {
      prefetchCollection(item.type, item.id);
    }
  }, []);
  // long press on the failure card shows what each feed query really answered
  const [probe, setProbe] = useState<string[] | null>(null);
  const probeTimer = useRef<number | null>(null);
  const startProbe = () => {
    cancelProbe();
    probeTimer.current = window.setTimeout(() => {
      probeTimer.current = null;
      void probeHomeFeed().then((results) => setProbe(probeLines(results)));
    }, PROBE_PRESS_MS);
  };
  const cancelProbe = () => {
    if (probeTimer.current !== null) {
      window.clearTimeout(probeTimer.current);
      probeTimer.current = null;
    }
  };

  const { tracks: listeningNow, isLoading: tracksLoading } = useListeningNow();
  const { data: popularTracksAllTime, isLoading: allTimeLoading } =
    usePopularTracksAllTime(20);
  const { tracks: forYouTracks, isLoading: forYouLoading } = useForYouTracks();
  const { items: resumeItems } = useResumeCollections();
  const { items: popularAlbums, isLoading: albumsLoading } = usePopularAlbums();
  const { items: mostSaved, isLoading: savedLoading } = useMostSaved();
  const { data: dailyMixes, isLoading: mixesLoading } = useDailyMixes();
  const hasMixes = dailyMixes.length > 0;
  const homeBackdrop = useHomeBackdrop(dailyMixes);

  const hasMixesSlot = hasMixes || mixesLoading;
  const isDataLoading =
    tracksLoading ||
    allTimeLoading ||
    forYouLoading ||
    albumsLoading ||
    savedLoading;

  const isReady = !isDataLoading;
  const nothingLoaded =
    !mixesLoading &&
    !hasMixes &&
    popularAlbums.length === 0 &&
    listeningNow.length === 0 &&
    forYouTracks.length === 0 &&
    resumeItems.length === 0 &&
    !popularTracksAllTime?.length &&
    mostSaved.length === 0;
  const [skeletonExited, setSkeletonExited] = useState(() => !isDataLoading);

  useEffect(() => {
    if (isReady && !skeletonExited) {
      const timer = setTimeout(() => {
        setSkeletonExited(true);
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [isReady, skeletonExited]);

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-transparent pt-[10px] pb-(--page-inset-bottom)">
      {isReady && !nothingLoaded && <MyWaveBackdrop />}
      <div className="relative z-1 grid grid-cols-1 items-start w-full">
        {isReady && nothingLoaded && (
          <div
            className="col-start-1 row-start-1 flex min-h-[60vh] w-full flex-col items-center justify-center gap-[6px] px-[24px] text-center"
            onPointerDown={startProbe}
            onPointerUp={cancelProbe}
            onPointerLeave={cancelProbe}
            onPointerCancel={cancelProbe}
          >
            <span className="text-title font-[600] text-text-primary">
              {t("home.load_failed")}
            </span>
            <span className="text-body text-text-secondary">
              {t("playlist.load_failed_desc")}
            </span>
            <Button
              variant="secondary"
              onClick={onRetry}
              className="mt-[10px] !h-[36px] !rounded-[10px] !border-0 px-[16px]"
            >
              {t("offline.try_again")}
            </Button>
            {probe ? (
              <pre className="mt-[10px] max-w-full overflow-x-auto rounded-[10px] bg-fill px-[10px] py-[8px] text-left text-caption whitespace-pre-wrap text-text-tertiary">
                {probe.join("\n")}
              </pre>
            ) : null}
          </div>
        )}

        {isReady && !nothingLoaded && (
          <div className="col-start-1 row-start-1 w-full pb-[16px]">
            <MyWaveHero />
            {mixesLoading ? (
              <MixesSectionSkeleton />
            ) : (
              hasMixes && (
                <div style={{ animation: "page-enter 200ms ease-out" }}>
                  <DailyMixesSection
                    mixes={dailyMixes}
                    headingMarginTop="mt-0"
                    accentCoverUrl={homeBackdrop.cover}
                  />
                </div>
              )
            )}

            {resumeItems.length > 0 && (
              <div style={{ animation: "page-enter 200ms ease-out" }}>
                <ResumeSection
                  items={resumeItems}
                  headingMarginTop={hasMixesSlot ? "mt-[22px]" : "mt-[14px]"}
                  onOpen={openResume}
                  onPlay={playResume}
                  onPrefetch={prefetchResume}
                />
              </div>
            )}

            {forYouTracks.length > 0 && (
              <div style={{ animation: "page-enter 200ms ease-out" }}>
                <PopularTracksSection
                  title={forYouTitle}
                  items={forYouTracks.map((track) => ({
                    type: "track" as const,
                    item: track,
                    playCount: 0,
                  }))}
                  headingMarginTop={
                    hasMixesSlot || resumeItems.length > 0
                      ? "mt-[22px]"
                      : "mt-[14px]"
                  }
                />
              </div>
            )}

            {popularAlbums.length > 0 && (
              <PopularTracksSection
                title={t("home.popularAlbums")}
                items={popularAlbums}
                headingMarginTop={
                  hasMixesSlot ||
                  resumeItems.length > 0 ||
                  forYouTracks.length > 0
                    ? "mt-[22px]"
                    : "mt-[14px]"
                }
              />
            )}

            {listeningNow.length > 0 && (
              <ListeningNowSection
                title={t("home.whatEveryonesOn")}
                tracks={listeningNow}
                headingMarginTop={
                  hasMixesSlot ||
                  resumeItems.length > 0 ||
                  forYouTracks.length > 0 ||
                  popularAlbums.length > 0
                    ? "mt-[22px]"
                    : "mt-[14px]"
                }
              />
            )}

            {popularTracksAllTime && popularTracksAllTime.length > 0 && (
              <PopularTracksSection
                title={t("home.mostListened")}
                items={popularTracksAllTime}
                headingMarginTop="mt-[22px]"
              />
            )}

            {mostSaved.length > 0 && (
              <PopularTracksSection
                title={t("home.mostSaved")}
                items={mostSaved}
                headingMarginTop="mt-[22px]"
              />
            )}
          </div>
        )}

        {!skeletonExited && (
          <div
            className={`col-start-1 row-start-1 w-full z-10 transition-opacity duration-300 ease-out ${
              isReady
                ? "opacity-0 pointer-events-none"
                : "opacity-100 pointer-events-auto"
            }`}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget) setSkeletonExited(true);
            }}
          >
            <HomePageSkeleton />
          </div>
        )}
      </div>
    </div>
  );
}
