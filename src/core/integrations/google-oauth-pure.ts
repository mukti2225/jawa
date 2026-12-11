export type GoogleServiceId = "google_calendar" | "gmail" | "google_drive";

export const GOOGLE_OAUTH_CALLBACK_PATH = "/api/integrations/google/callback";

export const GOOGLE_CALENDAR_WRITE_SCOPE =
  "https://www.googleapis.com/auth/calendar.events.owned";

export const GOOGLE_SERVICE_CONFIG: Record<
  GoogleServiceId,
  { label: string; scope: string }
> = {
  google_calendar: {
    label: "Google Calendar",
    scope: "https://www.googleapis.com/auth/calendar.readonly",
  },
  gmail: {
    label: "Gmail",
    scope: "https://www.googleapis.com/auth/gmail.readonly",
  },
  google_drive: {
    label: "Google Drive",
    scope: "https://www.googleapis.com/auth/drive.metadata.readonly",
  },
};

export const GOOGLE_SERVICE_IDS = Object.keys(
  GOOGLE_SERVICE_CONFIG
) as GoogleServiceId[];

export function isGoogleServiceId(value: string): value is GoogleServiceId {
  return value in GOOGLE_SERVICE_CONFIG;
}

function parseHttpUrl(raw?: string): URL | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1" ||
    normalized === "[::1]" ||
    normalized === "0.0.0.0"
  );
}

function normalizeRedirectUri(url: URL): string {
  const cleanPath =
    url.pathname.replace(/\/+$/, "") || GOOGLE_OAUTH_CALLBACK_PATH;
  return `${url.origin}${cleanPath}`;
}

/**
 * Resolves the canonical Google OAuth redirect_uri.
 * - On Vercel (production/preview), never falls back to localhost or temporary VERCEL_URL.
 * - Prefers explicit non-localhost GOOGLE_REDIRECT_URI, then NEXT_PUBLIC_APP_URL,
 *   then VERCEL_PROJECT_PRODUCTION_URL.
 */
export function resolveGoogleRedirectUri(
  env: Record<string, string | undefined> = process.env
): string | null {
  const isVercel =
    env.VERCEL === "1" || Boolean(env.VERCEL_ENV?.trim());

  const explicit = parseHttpUrl(env.GOOGLE_REDIRECT_URI);
  if (explicit) {
    if (!isVercel || !isLoopbackHost(explicit.hostname)) {
      return normalizeRedirectUri(explicit);
    }
  }

  const appUrl = parseHttpUrl(env.NEXT_PUBLIC_APP_URL);
  if (appUrl && (!isVercel || !isLoopbackHost(appUrl.hostname))) {
    return `${appUrl.origin}${GOOGLE_OAUTH_CALLBACK_PATH}`;
  }

  const vercelProdHost = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProdHost) {
    const prodCandidate = vercelProdHost.includes("://")
      ? vercelProdHost
      : `https://${vercelProdHost}`;
    const prodUrl = parseHttpUrl(prodCandidate);
    if (prodUrl && !isLoopbackHost(prodUrl.hostname)) {
      return `${prodUrl.origin}${GOOGLE_OAUTH_CALLBACK_PATH}`;
    }
  }

  return null;
}

export function isGoogleOAuthConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    env.GOOGLE_CLIENT_ID?.trim() &&
      env.GOOGLE_CLIENT_SECRET?.trim() &&
      resolveGoogleRedirectUri(env) &&
      env.INTEGRATION_ENCRYPTION_KEY?.trim()
  );
}

export function getGoogleOAuthCredentials(
  env: Record<string, string | undefined> = process.env
): { clientId: string; clientSecret: string; redirectUri: string } {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = resolveGoogleRedirectUri(env);
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google OAuth client credentials are not configured.");
  }
  return { clientId, clientSecret, redirectUri };
}

export function buildGoogleAuthUrl(
  input: {
    service: GoogleServiceId;
    state: string;
    forceConsent?: boolean;
    extraScopes?: string[];
  },
  env: Record<string, string | undefined> = process.env
): string {
  const { clientId, redirectUri } = getGoogleOAuthCredentials(env);
  const scopeSet = new Set([
    "openid",
    "email",
    GOOGLE_SERVICE_CONFIG[input.service].scope,
    ...(input.extraScopes ?? []),
  ]);
  const scope = Array.from(scopeSet).join(" ");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope,
    state: input.state,
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: input.forceConsent ? "consent" : "consent select_account",
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}
