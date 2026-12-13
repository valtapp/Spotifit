import { Innertube, Platform } from "youtubei.js/web";
import { getClientVisitorData } from "../session/visitorSession";
import { InnertubeError } from "./innertubeClient";
import {
  selectBestAudioFormat,
  toResolvedStream,
  type AudioFormat,
  type ResolvedAudioStream,
} from "./innertubeAudioFormats";

interface WebRemixSession {
  visitorData: string;
  innertube: Innertube;
}

let sessionPromise: Promise<WebRemixSession> | null = null;
let evaluatorInstalled = false;

/** the Android shell has no Electron: its worker runs in the page instead */
interface NativeYoutubeWorker {
  mintPoToken: (identifier: string) => Promise<string>;
  playerEval: (
    script: string,
    env: { n: string; sp: string; sig: string },
  ) => Record<string, string>;
}

function nativeYoutubeWorker(): NativeYoutubeWorker | undefined {
  if (typeof window === "undefined") return undefined;
  const worker = (window as unknown as Record<string, unknown>)
    .__spotifitYoutube as Partial<NativeYoutubeWorker> | undefined;
  if (!worker?.mintPoToken || !worker.playerEval) return undefined;
  return worker as NativeYoutubeWorker;
}

function installPlayerEvaluator(): void {
  if (evaluatorInstalled) return;
  Platform.shim.eval = async (data, env) => {
    const evaluate =
      window.linerElectron?.youtubePlayerEval ??
      nativeYoutubeWorker()?.playerEval;
    if (!evaluate)
      throw new InnertubeError(
        "YouTube playback needs a newer Spotifit app version.",
        501,
      );
    return evaluate(data.output, {
      n: String(env.n ?? ""),
      sp: String(env.sp ?? ""),
      sig: String(env.sig ?? ""),
    });
  };
  evaluatorInstalled = true;
}

async function createSession(visitorData: string): Promise<WebRemixSession> {
  const innertube = await Innertube.create({
    visitor_data: visitorData,
    user_agent: navigator.userAgent,
    generate_session_locally: true,
    retrieve_player: true,

    fetch: (input, init) => fetch(input, { ...init, credentials: "omit" }),
  });
  return { visitorData, innertube };
}

async function getSession(visitorData: string): Promise<WebRemixSession> {
  const existing = sessionPromise
    ? await sessionPromise.catch(() => null)
    : null;
  if (existing && existing.visitorData === visitorData) return existing;
  sessionPromise = createSession(visitorData);
  sessionPromise.catch(() => {
    sessionPromise = null;
  });
  return sessionPromise;
}

export function resetWebRemixSession(): void {
  sessionPromise = null;
}

export type WebPlayer = NonNullable<Innertube["session"]["player"]>;

export async function getWebPlayer(): Promise<WebPlayer> {
  installPlayerEvaluator();
  const { innertube } = await getSession(await getClientVisitorData());
  const player = innertube.session.player;
  if (!player)
    throw new InnertubeError("YouTube player script is unavailable.", 502);
  return player;
}

async function mintContentPoToken(videoId: string): Promise<string> {
  const mint =
    typeof window === "undefined"
      ? undefined
      : (window.linerElectron?.mintPoToken ??
        nativeYoutubeWorker()?.mintPoToken);
  if (!mint)
    throw new InnertubeError(
      "PO tokens need a newer Spotifit app version.",
      501,
    );
  return mint(videoId);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted)
    throw signal.reason ?? new DOMException("Aborted", "AbortError");
}

export async function resolveWebRemixAudioStream(
  videoId: string,
  options: { signal?: AbortSignal; preferredCodec?: "opus" | "aac" } = {},
): Promise<ResolvedAudioStream> {
  installPlayerEvaluator();
  const [poToken, visitorData] = await Promise.all([
    mintContentPoToken(videoId),
    getClientVisitorData(),
  ]);
  throwIfAborted(options.signal);
  const { innertube } = await getSession(visitorData);
  throwIfAborted(options.signal);
  const info = await innertube.getBasicInfo(videoId, {
    client: "YTMUSIC",
    po_token: poToken,
  });
  throwIfAborted(options.signal);
  const status = info.playability_status?.status;
  if (status !== "OK")
    throw new InnertubeError(
      info.playability_status?.reason || `WEB_REMIX: ${status}`,
      403,
    );

  const audioFormats = (info.streaming_data?.adaptive_formats ?? []).filter(
    (format) =>
      format.has_audio &&
      !format.has_video &&
      format.mime_type.startsWith("audio/"),
  );
  const candidates: AudioFormat[] = audioFormats.map((format) => ({
    itag: format.itag,
    url: "",
    mimeType: format.mime_type,
    bitrate: format.bitrate || format.average_bitrate || 0,
    ...(Number(format.content_length) > 0
      ? { contentLength: Number(format.content_length) }
      : {}),
  }));
  const best = selectBestAudioFormat(candidates, options.preferredCodec);
  const source = best
    ? audioFormats.find((format) => format.itag === best.itag)
    : undefined;
  if (!best || !source)
    throw new InnertubeError("WEB_REMIX returned no audio formats.", 502);

  const deciphered = await source.decipher(innertube.session.player);
  throwIfAborted(options.signal);
  const url = new URL(deciphered);
  url.searchParams.set("pot", poToken);
  return toResolvedStream({ ...best, url: url.toString() });
}
