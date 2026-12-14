import { api, getAuthSession } from "@/shared/api";
import { logger } from "@/shared/utils/logger";

export interface FeedProbeResult {
  path: string;
  ok: boolean;
  status?: number;
  code?: string;
  message: string;
}

interface ProbeError {
  status?: number;
  code?: string;
  message?: string;
}

function countOf(value: unknown): number {
  const items = (value as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? items.length : 0;
}

/**
 * Runs the home queries again and keeps what each one answered.
 * The screen itself only knows "nothing loaded"; this shows the real status
 * and code behind an empty feed.
 */
export async function probeHomeFeed(): Promise<FeedProbeResult[]> {
  const checks: { path: string; run: () => Promise<unknown> }[] = [
    {
      path: "GET /v1/charts/tracks?window=12h",
      run: () => api.getPopularTracks("12h", 9),
    },
    {
      path: "GET /v1/charts/tracks?window=all",
      run: () => api.getPopularTracks("all", 20),
    },
    {
      path: "GET /v1/charts/albums",
      run: () => api.getPopularAlbums("7d", 40),
    },
    { path: "GET /v1/charts/saved", run: () => api.getMostSaved("all", 20) },
    { path: "GET /v1/me/history", run: () => api.getHistory(undefined, 60) },
    { path: "GET /v1/me/mixes", run: () => api.getDailyMixes() },
  ];

  const results = await Promise.all(
    checks.map(async ({ path, run }): Promise<FeedProbeResult> => {
      try {
        const data = await run();
        return { path, ok: true, message: `${countOf(data)} items` };
      } catch (err) {
        const error = err as ProbeError;
        logger.warn("home", `${path} failed`, err);
        return {
          path,
          ok: false,
          status: error?.status,
          code: error?.code,
          message: error?.message ?? String(err),
        };
      }
    }),
  );

  logger.info(
    "home",
    "feed probe",
    `session: ${getAuthSession() ? "spotifit" : "none"}`,
    results,
  );
  return results;
}

export function probeLines(results: FeedProbeResult[]): string[] {
  const session = getAuthSession() ? "session: spotifit" : "session: none";
  return [
    session,
    ...results.map((result) =>
      result.ok
        ? `${result.path} ok (${result.message})`
        : `${result.path} ${result.status ?? "?"} ${result.code ?? ""} ${result.message}`.trim(),
    ),
  ];
}
