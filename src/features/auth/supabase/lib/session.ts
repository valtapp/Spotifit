import { SESSION_KEY, type AccountSession, type AccountUser } from "./config";

function metaText(
  metadata: Record<string, unknown> | undefined,
  key: string,
): string {
  const value = metadata?.[key];
  return typeof value === "string" ? value : "";
}

export function readSession(): AccountSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccountSession;
    return parsed?.access_token && parsed?.user?.id ? parsed : null;
  } catch {
    return null;
  }
}

export function writeSession(session: AccountSession | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    return;
  }
}

export function userFromSession(session: AccountSession): AccountUser {
  const metadata = session.user.user_metadata;
  const fullName =
    metaText(metadata, "full_name") || metaText(metadata, "name");
  const email = session.user.email ?? "";
  const avatar =
    metaText(metadata, "avatar_url") || metaText(metadata, "picture") || null;
  return {
    id: session.user.id,
    name: fullName || email.split("@")[0] || "Spotifit",
    email,
    avatarUrl: avatar,
  };
}
