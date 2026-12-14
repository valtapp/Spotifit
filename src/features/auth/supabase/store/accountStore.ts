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

/** The real text of a failure: the http status, the api code, then its message. */
function errorText(err: unknown): string {
  const error = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
  } | null;
  const status = typeof error?.status === "number" ? error.status : 0;
  const code = typeof error?.code === "string" ? error.code : "";
  const message =
    error instanceof Error ? error.message : String(error?.message ?? "");
  const parts = [
    status > 0 ? String(status) : "",
    code,
    message && message !== "undefined" ? message : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "unknown error";
}

function isExpiredSession(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return status === 401 || status === 403;
}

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
  /** false until the stored session has been read once at launch */
  hydrated: boolean;
  user: AccountUser | null;
  error: string | null;
  initialize: () => Promise<void>;
  signIn: () => Promise<void>;
  complete: (url: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
  /** the session is gone: back to the sign-in screen, local settings stay */
  expire: (reason: string) => void;
};

export const useAccountStore = create<State>((set, get) => ({
  status: "idle",
  hydrated: false,
  user: null,
  error: null,
  initialize: async () => {
    const stored = readSession();
    if (!stored) {
      set({ status: "idle", user: null, hydrated: true });
      return;
    }
    set({ status: "signed-in", user: userFromSession(stored) });
    if (stored.expires_at - 60 > Date.now() / 1000) {
      set({ hydrated: true });
      return;
    }
    try {
      const next = await refresh(stored);
      writeSession(next);
      set({
        status: "signed-in",
        user: userFromSession(next),
        hydrated: true,
      });
    } catch (err) {
      writeSession(null);
      set({
        status: "idle",
        user: null,
        hydrated: true,
        error: isExpiredSession(err) ? errorText(err) : null,
      });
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
    } catch (err) {
      set({ status: "error", error: errorText(err) });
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
      set({
        status: "signed-in",
        user: userFromSession(session),
        error: null,
      });
      void syncAccount(session).catch((err) => {
        if (isExpiredSession(err)) get().expire(errorText(err));
      });
    } catch (err) {
      clearPending();
      set({ status: "error", error: errorText(err) });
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
  expire: (reason) => {
    writeSession(null);
    clearPending();
    set({ status: "idle", user: null, error: reason });
  },
}));
