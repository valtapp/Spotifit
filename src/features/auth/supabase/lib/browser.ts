import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

function nativeBridge(): { openUrl?: (url: string) => void } | undefined {
  return (
    window as unknown as { SpotifitAuth?: { openUrl?: (url: string) => void } }
  ).SpotifitAuth;
}

export async function authRedirectUrl(fallback: string): Promise<string> {
  const electron = (
    window as unknown as {
      linerElectron?: { authCallbackUrl?: () => Promise<string | null> };
    }
  ).linerElectron;
  if (typeof electron?.authCallbackUrl !== "function") return fallback;
  try {
    const url = await electron.authCallbackUrl();
    if (url && /^http:\/\/127\.0\.0\.1:\d+\/callback$/.test(url)) return url;
  } catch {
    // no local server: the deep link stays as the fallback
  }
  return fallback;
}

export function openInBrowser(url: string): void {
  const bridge = nativeBridge();
  if (bridge?.openUrl) {
    bridge.openUrl(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export function authorizeUrl(
  redirectTo: string,
  challenge: string,
  state: string,
): string {
  const params = new URLSearchParams({
    provider: "google",
    redirect_to: redirectTo,
    code_challenge: challenge,
    code_challenge_method: "s256",
    state,
    apikey: SUPABASE_ANON_KEY,
  });
  return `${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`;
}
