import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  driveFiles,
  externalEvents,
  gmailMessages,
  integrations,
  oauthTokens,
} from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/core/integrations/crypto";

export type GoogleServiceId = "google_calendar" | "gmail" | "google_drive";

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

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_REDIRECT_URI?.trim() &&
      process.env.INTEGRATION_ENCRYPTION_KEY?.trim()
  );
}

function getGoogleOAuthCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google OAuth client credentials are not configured.");
  }
  return { clientId, clientSecret, redirectUri };
}

export function buildGoogleAuthUrl(input: {
  service: GoogleServiceId;
  state: string;
  forceConsent?: boolean;
}): string {
  const { clientId, redirectUri } = getGoogleOAuthCredentials();
  const scope = [
    "openid",
    "email",
    GOOGLE_SERVICE_CONFIG[input.service].scope,
  ].join(" ");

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

export async function exchangeGoogleCode(code: string): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  scopeString: string;
}> {
  const { clientId, clientSecret, redirectUri } = getGoogleOAuthCredentials();

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "grant_type_placeholder",
  });
  body.set("grant_type", "authorization_code");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Google token exchange failed (HTTP ${response.status}): ${errText.slice(0, 140)}`
    );
  }

  const json = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    expiresIn: json.expires_in ?? 3600,
    scopeString: json.scope ?? "",
  };
}

export async function fetchGoogleUserEmailAndScopes(accessToken: string): Promise<{
  email: string;
  verifiedScopes: string[];
}> {
  const [userRes, tokenInfoRes] = await Promise.all([
    fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    }),
    fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(8000) }
    ),
  ]);

  let email = "";
  if (userRes.ok) {
    const userJson = (await userRes.json()) as { email?: string };
    email = userJson.email ?? "";
  }

  let verifiedScopes: string[] = [];
  if (tokenInfoRes.ok) {
    const infoJson = (await tokenInfoRes.json()) as { scope?: string };
    verifiedScopes = (infoJson.scope ?? "")
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return { email, verifiedScopes };
}

export async function saveGoogleOAuthGrant(input: {
  ownerId: string;
  requestedService: GoogleServiceId;
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  grantedScopes: string[];
  accountEmail: string;
}): Promise<{ grantedRequestedScope: boolean; connectedServices: GoogleServiceId[] }> {
  const existingToken = await db
    .select()
    .from(oauthTokens)
    .where(
      and(
        eq(oauthTokens.ownerId, input.ownerId),
        eq(oauthTokens.provider, "google")
      )
    )
    .limit(1);

  const mergedScopes = Array.from(
    new Set([
      ...(existingToken[0]?.grantedScopes ?? []),
      ...input.grantedScopes,
    ])
  );

  // Preserve valid refresh token if Google omitted it during incremental consent
  const encryptedAccessToken = encryptSecret(input.accessToken);
  const encryptedRefreshToken = input.refreshToken
    ? encryptSecret(input.refreshToken)
    : existingToken[0]?.encryptedRefreshToken ?? null;

  const expiresAt = new Date(Date.now() + Math.max(input.expiresIn - 60, 60) * 1000);

  if (existingToken.length === 0) {
    await db.insert(oauthTokens).values({
      ownerId: input.ownerId,
      provider: "google",
      accountEmail: input.accountEmail,
      encryptedAccessToken,
      encryptedRefreshToken,
      expiresAt,
      grantedScopes: mergedScopes,
      revokedAt: null,
    });
  } else {
    await db
      .update(oauthTokens)
      .set({
        accountEmail: input.accountEmail || existingToken[0].accountEmail,
        encryptedAccessToken,
        encryptedRefreshToken,
        expiresAt,
        grantedScopes: mergedScopes,
        revokedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(oauthTokens.id, existingToken[0].id));
  }

  const requiredScope = GOOGLE_SERVICE_CONFIG[input.requestedService].scope;
  const grantedRequestedScope = mergedScopes.includes(requiredScope);

  const connectedServices: GoogleServiceId[] = [];
  for (const serviceId of GOOGLE_SERVICE_IDS) {
    const scope = GOOGLE_SERVICE_CONFIG[serviceId].scope;
    const hasScope = mergedScopes.includes(scope);
    if (!hasScope && serviceId !== input.requestedService) {
      continue;
    }

    const existingInteg = await db
      .select()
      .from(integrations)
      .where(
        and(
          eq(integrations.ownerId, input.ownerId),
          eq(integrations.provider, serviceId)
        )
      )
      .limit(1);

    const status = hasScope ? "connected" : "error";
    const lastError = hasScope
      ? null
      : `Permission "${scope}" was not granted during OAuth consent.`;

    if (hasScope) {
      connectedServices.push(serviceId);
    }

    if (existingInteg.length === 0) {
      await db.insert(integrations).values({
        ownerId: input.ownerId,
        provider: serviceId,
        accountLabel: input.accountEmail,
        scopes: hasScope ? [scope] : [],
        status,
        lastError,
      });
    } else {
      await db
        .update(integrations)
        .set({
          accountLabel: input.accountEmail || existingInteg[0].accountLabel,
          scopes: hasScope ? [scope] : existingInteg[0].scopes,
          status,
          lastError,
          updatedAt: new Date(),
        })
        .where(eq(integrations.id, existingInteg[0].id));
    }
  }

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: grantedRequestedScope
      ? `Connected ${GOOGLE_SERVICE_CONFIG[input.requestedService].label}`
      : `${GOOGLE_SERVICE_CONFIG[input.requestedService].label} permission incomplete`,
    detail: grantedRequestedScope
      ? `Account: ${input.accountEmail || "Google"} · Incremental read-only scope verified.`
      : "Requested read-only scope was denied or partially granted.",
    category: grantedRequestedScope ? "update" : "alert",
    engine: "Google OAuth",
    status: grantedRequestedScope ? "ok" : "warning",
    aiCallsUsed: 0,
  });

  return { grantedRequestedScope, connectedServices };
}

export async function getValidGoogleAccessToken(
  ownerId: string,
  requiredService: GoogleServiceId
): Promise<{ accessToken: string; accountEmail: string }> {
  const [tokenRow] = await db
    .select()
    .from(oauthTokens)
    .where(
      and(eq(oauthTokens.ownerId, ownerId), eq(oauthTokens.provider, "google"))
    )
    .limit(1);

  if (!tokenRow || tokenRow.revokedAt) {
    throw new Error(
      `${GOOGLE_SERVICE_CONFIG[requiredService].label} is not connected. Please connect via Settings.`
    );
  }

  const requiredScope = GOOGLE_SERVICE_CONFIG[requiredService].scope;
  if (!tokenRow.grantedScopes.includes(requiredScope)) {
    throw new Error(
      `Missing required read-only permission for ${GOOGLE_SERVICE_CONFIG[requiredService].label}. Please reconnect and grant access.`
    );
  }

  const isExpired =
    !tokenRow.expiresAt || tokenRow.expiresAt.getTime() <= Date.now() + 60_000;

  if (!isExpired) {
    return {
      accessToken: decryptSecret(tokenRow.encryptedAccessToken),
      accountEmail: tokenRow.accountEmail,
    };
  }

  if (!tokenRow.encryptedRefreshToken) {
    await db
      .update(integrations)
      .set({
        status: "error",
        lastError: "Access token expired and no refresh token is stored. Please reconnect.",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrations.ownerId, ownerId),
          eq(integrations.provider, requiredService)
        )
      );
    throw new Error("Google session expired. Please reconnect in Settings.");
  }

  const { clientId, clientSecret } = getGoogleOAuthCredentials();
  const refreshToken = decryptSecret(tokenRow.encryptedRefreshToken);

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10000),
  });

  if (!refreshRes.ok) {
    await db
      .update(integrations)
      .set({
        status: "error",
        lastError: "Refresh token rejected or expired. Please reconnect.",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(integrations.ownerId, ownerId),
          inArray(integrations.provider, GOOGLE_SERVICE_IDS)
        )
      );
    throw new Error("Google authorization expired. Please reconnect in Settings.");
  }

  const refreshed = (await refreshRes.json()) as {
    access_token: string;
    expires_in?: number;
  };

  const expiresAt = new Date(
    Date.now() + Math.max((refreshed.expires_in ?? 3600) - 60, 60) * 1000
  );

  await db
    .update(oauthTokens)
    .set({
      encryptedAccessToken: encryptSecret(refreshed.access_token),
      expiresAt,
      updatedAt: new Date(),
    })
    .where(eq(oauthTokens.id, tokenRow.id));

  return {
    accessToken: refreshed.access_token,
    accountEmail: tokenRow.accountEmail,
  };
}

/**
 * Disconnects a single Google service and cleans its cached metadata.
 * Only revokes the shared Google OAuth token when NO Google services remain connected.
 */
export async function disconnectGoogleService(
  ownerId: string,
  service: GoogleServiceId
): Promise<{ revokedSharedToken: boolean }> {
  await db
    .update(integrations)
    .set({
      status: "disconnected",
      lastError: null,
      scopes: [],
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(integrations.ownerId, ownerId),
        eq(integrations.provider, service)
      )
    );

  if (service === "gmail") {
    await db
      .delete(gmailMessages)
      .where(eq(gmailMessages.ownerId, ownerId));
  } else if (service === "google_drive") {
    await db.delete(driveFiles).where(eq(driveFiles.ownerId, ownerId));
  } else if (service === "google_calendar") {
    await db
      .delete(externalEvents)
      .where(
        and(
          eq(externalEvents.ownerId, ownerId),
          eq(externalEvents.provider, "google_calendar")
        )
      );
  }

  const remainingGoogle = await db
    .select({ provider: integrations.provider, status: integrations.status })
    .from(integrations)
    .where(
      and(
        eq(integrations.ownerId, ownerId),
        inArray(integrations.provider, GOOGLE_SERVICE_IDS)
      )
    );

  const anyStillConnected = remainingGoogle.some(
    (row) => row.status === "connected"
  );

  let revokedSharedToken = false;
  if (!anyStillConnected) {
    const [tokenRow] = await db
      .select()
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.ownerId, ownerId),
          eq(oauthTokens.provider, "google")
        )
      )
      .limit(1);

    if (tokenRow && !tokenRow.revokedAt) {
      try {
        const tokenToRevoke = tokenRow.encryptedRefreshToken
          ? decryptSecret(tokenRow.encryptedRefreshToken)
          : decryptSecret(tokenRow.encryptedAccessToken);

        await fetch(
          `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
          { method: "POST", signal: AbortSignal.timeout(5000) }
        );
      } catch {
        // Ignore upstream revocation errors while still clearing local token state
      }

      await db
        .update(oauthTokens)
        .set({
          revokedAt: new Date(),
          grantedScopes: [],
          updatedAt: new Date(),
        })
        .where(eq(oauthTokens.id, tokenRow.id));
      revokedSharedToken = true;
    }
  }

  await db.insert(activityLogs).values({
    ownerId,
    title: `Disconnected ${GOOGLE_SERVICE_CONFIG[service].label}`,
    detail: revokedSharedToken
      ? "Cleared cached metadata and revoked shared Google OAuth grant."
      : "Cleared cached metadata; shared Google OAuth grant preserved for other active Google services.",
    category: "update",
    engine: "Google OAuth",
    status: "ok",
    aiCallsUsed: 0,
  });

  return { revokedSharedToken };
}
