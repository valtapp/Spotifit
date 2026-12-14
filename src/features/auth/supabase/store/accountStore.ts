import { create } from "zustand";
import {
  AUTH_REDIRECT_URL,
  PENDING_KEY,
  type AccountSession,
  type AccountUser,
} from "../lib/config";
import { authorizeUrl, openInBrowser } from "../lib/browser";
import { createChallenge, createState, createVerifier } from "../lib/pkce";
import { callbackCode } from "../lib/callback";
import { supabaseFetch } from "../lib/rest";
import { readSession, userFromSession, writeSession } from "../lib/session";
import { syncAccount } from "../lib/profileSync";

export type AccountStatus = "idle" | "opening" | "signed-in" | "error";

type Pending = { verifier: string; state: string };

function readPending(): Pending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

function clearPending(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    return;
  }
}

async function exchange(
  code: string,
  verifier: string,
): Promise<AccountSession> {
  const body = await supabaseFetch<Record<string, unknown>>(
    "/auth/v1/token?grant_type=pkce",
    {
      method: "POST",
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    },
  );
  return {
    access_token: String(body.access_token ?? ""),
    refresh_token: String(body.refresh_token ?? ""),
    expires_at: Date.now() / 1000 + (Number(body.expires_in ?? 3600) as number),
    user: body.user as AccountSession["user"],
  };
}

async function refresh(session: AccountSession): Promise<AccountSession> {
  const body = await supabaseFetch<Record<string, unknown>>(
    "/auth/v1/token?grant_type=refresh_token",
    {
      method: "POST",
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    },
  );
  return {
    access_token: String(body.access_token ?? ""),
    refresh_token: String(body.refresh_token ?? session.refresh_token),
    expires_at: Date.now() / 1000 + (Number(body.expires_in ?? 3600) as number),
    user: (body.user as AccountSession["user"]) ?? session.user,
  };
}

type State = {
  status: AccountStatus;
  user: AccountUser | null;
  error: string | null;
  initialize: () => Promise<void>;
  signIn: () => Promise<void>;
  complete: (url: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
};

export const useAccountStore = create<State>((set, get) => ({
  status: "idle",
  user: null,
  error: null,
  initialize: async () => {
    const stored = readSession();
    if (!stored) return;
    set({ status: "signed-in", user: userFromSession(stored) });
    if (stored.expires_at - 60 > Date.now() / 1000) return;
    try {
      const next = await refresh(stored);
      writeSession(next);
      set({ status: "signed-in", user: userFromSession(next) });
    } catch {
      writeSession(null);
      set({ status: "idle", user: null });
    }
  },
  signIn: async () => {
    set({ status: "opening", error: null });
    try {
      const verifier = createVerifier();
      const state = createState();
      const challenge = await createChallenge(verifier);
      localStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state }));
      openInBrowser(authorizeUrl(AUTH_REDIRECT_URL, challenge, state));
    } catch {
      set({ status: "error", error: "google_sign_in_failed" });
    }
  },
  complete: async (url) => {
    if (get().status === "signed-in") return;
    const pending = readPending();
    const code = callbackCode(url);
    if (!pending || !code) {
      set({ status: "error", error: "google_callback_failed" });
      return;
    }
    try {
      const session = await exchange(code, pending.verifier);
      clearPending();
      writeSession(session);
      set({ status: "signed-in", user: userFromSession(session), error: null });
      void syncAccount(session).catch(() => undefined);
    } catch {
      clearPending();
      set({ status: "error", error: "google_sign_in_failed" });
    }
  },
  signOut: async () => {
    const stored = readSession();
    if (stored) {
      void supabaseFetch("/auth/v1/logout", {
        method: "POST",
        token: stored.access_token,
      }).catch(() => undefined);
    }
    writeSession(null);
    clearPending();
    set({ status: "idle", user: null, error: null });
  },
  clearError: () =>
    set({ error: null, status: get().user ? "signed-in" : "idle" }),
}));
