export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly requestId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Real error text (status, code, message) for the user, not a silent state. */
export function describeApiError(err: unknown): string {
  if (err instanceof ApiError) {
    const parts = [
      err.status ? `HTTP ${err.status}` : null,
      err.code ?? null,
      err.message || null,
    ];
    return parts.filter(Boolean).join(" · ") || "Erreur inconnue";
  }
  if (err instanceof Error) return err.message || err.name;
  return String(err);
}

type Translate = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

export function resolveApiErrorMessage(
  err: unknown,
  t: Translate,
  fallbackKey: string,
): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return t("common.error_network");
    if (err.status === 401 || err.status === 403)
      return t("common.error_session_expired");
    if (err.status === 404) return t("common.error_not_found");
    if (err.status === 429) return t("common.error_too_many");
    if (err.status >= 500) return t("common.error_server");
    return t(fallbackKey);
  }
  return t(fallbackKey);
}
