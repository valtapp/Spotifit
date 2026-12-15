import http from "node:http";
import type { AddressInfo } from "node:net";

// A temporary HTTP server on 127.0.0.1 receives the Google sign-in code.
// Supabase always accepts a loopback IP with any port (RFC 8252), so the
// desktop return does not depend on the browser handing a custom scheme to
// Spotifit.
const CALLBACK_PATH = "/callback";
const IDLE_LIMIT_MS = 5 * 60_000;

export interface AuthLoopback {
  /** the address given to Supabase as redirect_to */
  url: string;
  port: number;
  /** stops the server; safe to call several times */
  close: () => Promise<void>;
}

/** True for the deep link and for the local server return address. */
export function isAuthCallbackUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "spotifit:") {
      return parsed.hostname.toLowerCase().includes("auth-callback");
    }
    return (
      parsed.protocol === "http:" &&
      parsed.hostname === "127.0.0.1" &&
      parsed.pathname === CALLBACK_PATH
    );
  } catch {
    return false;
  }
}

function page(title: string, text: string, accent: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Spotifit</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b0c;color:#f4f4f5;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:420px;padding:32px;text-align:center}
i{display:block;width:48px;height:48px;margin:0 auto 18px;border-radius:50%;background:${accent}}
h1{margin:0 0 10px;font-size:22px}
p{margin:0;color:#a1a1aa;font-size:14px;line-height:1.5}
small{display:block;margin-top:14px;color:#71717a;font-size:12px}
</style>
</head>
<body>
<main>
<i></i>
<h1>${title}</h1>
<p>${text}</p>
<small>Vous pouvez fermer cet onglet. · You can close this tab.</small>
</main>
</body>
</html>`;
}

const SUCCESS_PAGE = page(
  "Connexion terminée",
  "Spotifit a reçu votre connexion Google. Revenez dans l'application.",
  "#22c55e",
);

const FAILED_PAGE = page(
  "Connexion interrompue",
  "La connexion n'a pas abouti. Revenez dans Spotifit et réessayez.",
  "#ef4444",
);

export async function startAuthLoopback(
  onCallback: (url: string) => void,
  idleLimitMs: number = IDLE_LIMIT_MS,
): Promise<AuthLoopback> {
  let port = 0;
  let closed = false;
  let timer: NodeJS.Timeout | null = null;
  let finish: () => Promise<void> = async () => {};

  const server = http.createServer((request, response) => {
    if (request.method !== "GET") {
      response.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
      response.end("Method not allowed");
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(request.url || "/", `http://127.0.0.1:${port}`);
    } catch {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      response.end("Bad request");
      return;
    }
    if (parsed.pathname !== CALLBACK_PATH) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }
    const code = parsed.searchParams.get("code");
    const error =
      parsed.searchParams.get("error_description") ||
      parsed.searchParams.get("error");
    const ok = Boolean(code) && !error;
    response.writeHead(ok || error ? 200 : 400, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      connection: "close",
    });
    response.end(ok ? SUCCESS_PAGE : FAILED_PAGE);
    if (ok || error) {
      const callbackUrl = parsed.toString();
      void finish().then(() => onCallback(callbackUrl));
    }
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    server.once("error", onError);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", onError);
      resolve();
    });
  });

  const address = server.address() as AddressInfo | null;
  port = address?.port ?? 0;
  if (!port) {
    server.close();
    throw new Error("the sign-in callback server has no port");
  }
  const url = `http://127.0.0.1:${port}${CALLBACK_PATH}`;

  const close = async (): Promise<void> => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (closed) return;
    closed = true;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  };
  finish = close;
  timer = setTimeout(() => void close(), idleLimitMs);
  timer.unref?.();

  return { url, port, close };
}
