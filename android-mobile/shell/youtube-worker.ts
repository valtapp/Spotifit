/*
 * YouTube worker for the Android shell.
 *
 * The desktop app mints PO tokens and runs the player's decipher snippet in a
 * hidden Electron window. A phone has no Electron, so this bundle does the same
 * work inside the app page and calls the network through the native bridge
 * (native-bridge.js). It must load after native-bridge.js.
 */
import { BotGuardClient } from "bgutils-js/botguard";
import { WebPoMinter } from "bgutils-js/webpo";
import { buildURL, GOOG_API_KEY } from "bgutils-js/utils";

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const WEB_CLIENT_VERSION = "2.20250925.01.00";
const AT_GET_URL =
  "https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false";
const REFRESH_MARGIN_MS = 10 * 60 * 1000;
const DEFAULT_TTL_SECONDS = 6 * 60 * 60;
const INTERPRETER_HOSTS = ["www.google.com", "www.gstatic.com"];
const MAX_CACHED_SCRIPTS = 4;
const SNAPSHOT_TIMEOUT_MS = 30_000;

interface Challenge {
  program: string;
  globalName: string;
  interpreterUrl?: string;
  interpreterScript?: string;
}

interface RawChallenge {
  interpreterUrl?: {
    privateDoNotAccessOrElseTrustedResourceUrlWrappedValue?: string;
  };
  interpreterJavascript?: {
    privateDoNotAccessOrElseSafeScriptWrappedValue?: string;
  };
  program?: string;
  globalName?: string;
}

interface MinterEntry {
  minter: WebPoMinter;
  expiresAt: number;
}

type PlayerProcess = (n: string, sp: string, sig: string) => unknown;

function readChallenge(raw: RawChallenge | undefined): Challenge {
  const interpreterUrl =
    raw?.interpreterUrl?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
  const interpreterScript =
    raw?.interpreterJavascript?.privateDoNotAccessOrElseSafeScriptWrappedValue;
  if (
    !raw?.program ||
    !raw.globalName ||
    !(interpreterUrl || interpreterScript)
  )
    throw new Error("BotGuard challenge is missing");
  return {
    program: raw.program,
    globalName: raw.globalName,
    ...(interpreterUrl ? { interpreterUrl } : {}),
    ...(interpreterScript ? { interpreterScript } : {}),
  };
}

async function fetchChallenge(): Promise<Challenge> {
  const response = await fetch(AT_GET_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      context: {
        client: {
          clientName: "WEB",
          clientVersion: WEB_CLIENT_VERSION,
          hl: "en",
          gl: "US",
        },
      },
      engagementType: "ENGAGEMENT_TYPE_UNBOUND",
    }),
  });
  if (!response.ok) throw new Error(`att/get returned ${response.status}`);
  const body = (await response.json()) as { bgChallenge?: RawChallenge };
  return readChallenge(body.bgChallenge);
}

async function loadInterpreter(challenge: Challenge): Promise<string> {
  if (challenge.interpreterScript) return challenge.interpreterScript;
  const raw = challenge.interpreterUrl ?? "";
  const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
  if (!INTERPRETER_HOSTS.includes(url.hostname))
    throw new Error("interpreter host not allowed");
  const response = await fetch(url.toString());
  if (!response.ok)
    throw new Error(`interpreter download failed with ${response.status}`);
  return response.text();
}

async function generateIntegrityToken(
  botguardResponse: string,
): Promise<{ token: string; ttlSeconds?: number }> {
  // the desktop worker runs on a youtube.com page, so Google sees that origin.
  // this page is an app origin: say the same thing or GenerateIT refuses.
  const response = await fetch(buildURL("GenerateIT", true), {
    method: "POST",
    headers: {
      "content-type": "application/json+protobuf",
      "x-goog-api-key": GOOG_API_KEY,
      "x-user-agent": "grpc-web-javascript/0.1",
      origin: "https://www.youtube.com",
      referer: "https://www.youtube.com/",
    },
    body: JSON.stringify([REQUEST_KEY, botguardResponse]),
  });
  if (!response.ok) throw new Error(`GenerateIT returned ${response.status}`);
  const raw = await response.text();
  let parsed: [string | null, number?];
  try {
    parsed = JSON.parse(raw) as [string | null, number?];
  } catch {
    throw new Error(`GenerateIT gave no JSON: ${raw.slice(0, 120)}`);
  }
  const [token, ttlSeconds] = parsed;
  if (!token)
    throw new Error(
      `GenerateIT returned no integrity token: ${raw.slice(0, 120)}`,
    );
  return { token, ...(ttlSeconds ? { ttlSeconds } : {}) };
}

async function createMinter(): Promise<MinterEntry> {
  const challenge = await fetchChallenge();
  new Function(await loadInterpreter(challenge))();
  const botguard = await BotGuardClient.create({
    program: challenge.program,
    globalName: challenge.globalName,
    globalObject: globalThis,
  });
  const webPoSignalOutput: Parameters<typeof WebPoMinter.create>[1] = [];
  // the library defaults to 3 s, a phone needs longer for the first snapshot
  const botguardResponse = await botguard.snapshot(
    { webPoSignalOutput },
    SNAPSHOT_TIMEOUT_MS,
  );
  const { token, ttlSeconds } = await generateIntegrityToken(botguardResponse);
  const minter = await WebPoMinter.create(
    { integrityToken: token.replace(/\+/g, "-").replace(/\//g, "_") },
    webPoSignalOutput,
  );
  const ttlMs =
    (ttlSeconds && ttlSeconds > 0 ? ttlSeconds : DEFAULT_TTL_SECONDS) * 1000;
  return {
    minter,
    expiresAt: Date.now() + Math.max(ttlMs - REFRESH_MARGIN_MS, 60_000),
  };
}

let currentMinter: MinterEntry | null = null;
let pendingMinter: Promise<MinterEntry> | null = null;

async function getMinter(): Promise<MinterEntry> {
  if (currentMinter && Date.now() < currentMinter.expiresAt)
    return currentMinter;
  pendingMinter ??= createMinter()
    .then((entry) => {
      currentMinter = entry;
      return entry;
    })
    .finally(() => {
      pendingMinter = null;
    });
  return pendingMinter;
}

async function mintPoToken(identifier: string): Promise<string> {
  try {
    const { minter } = await getMinter();
    return await minter.mintAsWebsafeString(identifier);
  } catch (error) {
    currentMinter = null;
    throw error;
  }
}

const compiled = new Map<string, PlayerProcess>();

function compile(script: string): PlayerProcess {
  const cached = compiled.get(script);
  if (cached) return cached;
  const fn = new Function(
    "__linerN",
    "__linerSp",
    "__linerSig",
    `${script}\nreturn process(__linerN, __linerSp, __linerSig);`,
  );
  const run = fn as PlayerProcess;
  compiled.set(script, run);
  while (compiled.size > MAX_CACHED_SCRIPTS) {
    const oldest = compiled.keys().next().value;
    if (oldest === undefined) break;
    compiled.delete(oldest);
  }
  return run;
}

function playerEval(
  script: string,
  env: { n: string; sp: string; sig: string },
): Record<string, string> {
  const result = compile(String(script ?? ""))(
    String(env?.n ?? ""),
    String(env?.sp ?? ""),
    String(env?.sig ?? ""),
  );
  const out: Record<string, string> = {};
  if (result && typeof result === "object") {
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === "string") out[key] = value;
    }
  }
  return out;
}

interface YoutubeWorkerWindow {
  __spotifitYoutube?: {
    mintPoToken: typeof mintPoToken;
    playerEval: typeof playerEval;
  };
}

(window as unknown as YoutubeWorkerWindow).__spotifitYoutube = {
  mintPoToken,
  playerEval,
};
