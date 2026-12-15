type Handler = (url: string) => void;

const handlers = new Set<Handler>();
let started = false;
let timer: number | undefined;

declare global {
  interface Window {
    __spotifitAuthCallback?: (url: string) => void;
  }
}

let lastDelivered = "";

function deliver(url: string): void {
  // Android pushes the callback and also keeps it for the poll: one exchange
  if (!url || url === lastDelivered) return;
  lastDelivered = url;
  for (const handler of handlers) handler(url);
}

async function takePending(): Promise<void> {
  const bridge = (
    window as unknown as {
      SpotifitAuth?: { takePendingCallback?: () => string };
    }
  ).SpotifitAuth;
  if (!bridge?.takePendingCallback) return;
  const pending = bridge.takePendingCallback();
  if (pending) deliver(pending);
}

function start(): void {
  if (started) return;
  started = true;
  window.__spotifitAuthCallback = deliver;
  void takePending();
  timer = window.setInterval(() => void takePending(), 1500);
}

export function onAuthCallback(handler: Handler): () => void {
  // the handler must exist before a pending callback is delivered
  handlers.add(handler);
  start();
  return () => {
    handlers.delete(handler);
    if (handlers.size === 0 && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
      started = false;
    }
  };
}

export function callbackCode(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "spotifit:") return null;
    if (!parsed.hostname.includes("auth-callback")) return null;
    return parsed.searchParams.get("code");
  } catch {
    return null;
  }
}
