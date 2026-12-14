import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

export class AccountRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Options = RequestInit & { token?: string };

export async function supabaseFetch<T>(path: string, options: Options = {}) {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    "content-type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  const { token: _token, ...rest } = options;
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...rest,
    headers,
  });
  const text = await response.text();
  let body: Record<string, unknown> | null = null;
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const code = String(body?.error_code ?? body?.code ?? "");
    const message = String(
      body?.msg ?? body?.message ?? body?.error_description ?? "Request failed",
    );
    throw new AccountRequestError(response.status, code, message);
  }
  return body as T;
}
