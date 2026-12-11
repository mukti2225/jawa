import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  buildGoogleAuthUrl,
  isGoogleOAuthConfigured,
  isGoogleServiceId,
} from "@/core/integrations/google-oauth-pure";
import { getOwnerContext } from "@/lib/auth/owner";

const STATE_COOKIE_NAME = "jarvis_google_oauth_state";

export async function GET(request: NextRequest) {
  const owner = await getOwnerContext().catch(() => null);
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/settings?google_error=oauth_not_configured", request.url)
    );
  }

  const serviceParam = request.nextUrl.searchParams.get("service") ?? "";
  if (!isGoogleServiceId(serviceParam)) {
    return NextResponse.redirect(
      new URL("/settings?google_error=invalid_service", request.url)
    );
  }

  const nonce = randomBytes(24).toString("hex");
  const statePayload = JSON.stringify({
    nonce,
    ownerId: owner.userId,
    service: serviceParam,
  });

  const capability = request.nextUrl.searchParams.get("capability") ?? "";
  const extraScopes =
    serviceParam === "google_calendar" && capability === "calendar_write"
      ? [GOOGLE_CALENDAR_WRITE_SCOPE]
      : undefined;

  const authUrl = buildGoogleAuthUrl({
    service: serviceParam,
    state: nonce,
    forceConsent:
      request.nextUrl.searchParams.get("reconnect") === "1" ||
      Boolean(extraScopes),
    extraScopes,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(STATE_COOKIE_NAME, statePayload, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      request.nextUrl.protocol === "https:" ||
      process.env.VERCEL_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return response;
}
