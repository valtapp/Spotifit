/**
 * The Android shell loads this same bundle in a WebView and adds a native
 * bridge object. When it is there the app is a real app, not a stray browser
 * tab: no Electron warning, no desktop window buttons.
 */
interface NativeShellWindow {
  SpotifitNativeBridge?: { fetch?: unknown };
}

export function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  const candidate = window as unknown as NativeShellWindow;
  return Boolean(candidate.SpotifitNativeBridge?.fetch);
}

/** Tags the document so the stylesheets can adapt to the phone shell. */
export function markNativeShell(): void {
  if (typeof document === "undefined" || !isNativeShell()) return;
  document.documentElement.dataset.shell = "android";
}
