export const SUPABASE_URL = "https://fjhkgsmxvecnxoocdnbk.supabase.co";

export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZqaGtnc214dmVjbnhvb2NkbmJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxOTM2OTgsImV4cCI6MjExMjc2OTY5OH0.a9T4AKSF68ooRsAyt_xu2iLDSPZMyL0W0jLlk20Bi9U";

export const AUTH_REDIRECT_URL = "spotifit://auth-callback";

export const SESSION_KEY = "spotifit_supabase_session_v1";
export const PENDING_KEY = "spotifit_supabase_pending_v1";

export const CALLBACK_GLOBAL = "__spotifitAuthCallback";

export type AccountUser = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
};

export type AccountSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  };
};
