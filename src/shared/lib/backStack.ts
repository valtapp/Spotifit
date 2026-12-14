/**
 * Small stack of back handlers for open overlays (settings, search, dialogs).
 * The Android back button asks the newest handler first, then falls back to
 * the router history, then leaves the app.
 */
export type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

export function registerBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const index = handlers.indexOf(handler);
    if (index >= 0) handlers.splice(index, 1);
  };
}

export function runBackHandlers(): boolean {
  for (let index = handlers.length - 1; index >= 0; index -= 1) {
    try {
      if (handlers[index]()) return true;
    } catch {
      // a broken overlay must not block the back button
    }
  }
  return false;
}
