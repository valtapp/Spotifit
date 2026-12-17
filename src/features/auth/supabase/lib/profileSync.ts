import { supabaseFetch } from "./rest";
import { userFromSession } from "./session";
import type { AccountSession } from "./config";

const SETTING_KEYS = [
  "liner_accent_v1",
  "liner_motion_prefs_v1",
  "liner_sidebar_prefs_v1",
  "liner_youtube_preferences",
  "liner_overlay_settings_v1",
  "liner_discord_settings_v1",
  "liner_wave_prefs_v2",
];

export function localSettings(): Record<string, unknown> {
  const settings: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) settings[key] = JSON.parse(raw);
    } catch {
      continue;
    }
  }
  return settings;
}

export async function syncAccount(session: AccountSession): Promise<void> {
  const user = userFromSession(session);
  await supabaseFetch("/rest/v1/profiles?on_conflict=id", {
    method: "POST",
    token: session.access_token,
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: user.id,
      email: user.email,
      display_name: user.name,
      avatar_url: user.avatarUrl,
    }),
  });
  let existingSettings: Record<string, unknown> = {};
  try {
    const rows = await supabaseFetch<Record<string, unknown>[]>(
      `/rest/v1/user_data?user_id=eq.${encodeURIComponent(user.id)}&select=settings`,
      { token: session.access_token },
    );
    const current = Array.isArray(rows) ? rows[0]?.settings : undefined;
    if (current && typeof current === "object" && !Array.isArray(current)) {
      existingSettings = current as Record<string, unknown>;
    }
  } catch {
    existingSettings = {};
  }
  await supabaseFetch("/rest/v1/user_data?on_conflict=user_id", {
    method: "POST",
    token: session.access_token,
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      user_id: user.id,
      settings: { ...existingSettings, ...localSettings() },
      updated_at: new Date().toISOString(),
    }),
  });
}
