import { useMemo } from "react";
import { useLikedTracks } from "./useLikedTracks";

export function useIsTrackLiked(trackId: string | undefined): boolean {
  const { data, isLoading } = useLikedTracks();
  return useMemo(() => {
    if (!trackId || isLoading) return false;
    return data.tracks.some((t) => t.id === trackId);
  }, [trackId, isLoading, data]);
}
