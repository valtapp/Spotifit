import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

function nativeBridge(): { openUrl?: (url: string) => void } | undefined {
  return (
    window as unknown as { SpotifitAuth?: { openUrl?: (url: string) => void } }
  ).SpotifitAuth;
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
