import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  exchangeGoogleCode,
  fetchGoogleUserEmailAndScopes,
  isGoogleServiceId,
  saveGoogleOAuthGrant,
} from "@/core/integrations/google-oauth";
import { getOwnerContext } from "@/lib/auth/owner";

const STATE_COOKIE_NAME = "jarvis_google_oauth_state";

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  const owner = await getOwnerContext().catch(() => null);
  if (!owner) {
    return NextResponse.redirect(new URL("/auth/sign-in", request.url));
  }

  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) {
    const res = NextResponse.redirect(
      new URL(
        `/settings?google_error=${encodeURIComponent(oauthError)}`,
        request.url
      )
    );
    res.cookies.delete(STATE_COOKIE_NAME);
    return res;
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const stateCookie = request.cookies.get(STATE_COOKIE_NAME)?.value;

  if (!code || !state || !stateCookie) {
    const res = NextResponse.redirect(
      new URL("/settings?google_error=invalid_oauth_state", request.url)
    );
    res.cookies.delete(STATE_COOKIE_NAME);
    return res;
  }

  let parsedState: { nonce: string; ownerId: string; service: string };
  try {
    parsedState = JSON.parse(stateCookie) as {
      nonce: string;
      ownerId: string;
      service: string;
    };
  } catch {
    const res = NextResponse.redirect(
      new URL("/settings?google_error=invalid_oauth_state", request.url)
    );
    res.cookies.delete(STATE_COOKIE_NAME);
    return res;
  }

  if (
    typeof parsedState.nonce !== "string" ||
    typeof parsedState.ownerId !== "string" ||
    typeof parsedState.service !== "string" ||
    !constantTimeEquals(parsedState.nonce, state) ||
    !constantTimeEquals(parsedState.ownerId, owner.userId) ||
    !isGoogleServiceId(parsedState.service)
  ) {
    const res = NextResponse.redirect(
      new URL("/settings?google_error=state_mismatch", request.url)
    );
    res.cookies.delete(STATE_COOKIE_NAME);
    return res;
  }

  try {
    const token = await exchangeGoogleCode(code);
    const { email, verifiedScopes } = await fetchGoogleUserEmailAndScopes(
      token.accessToken
    );

    const effectiveScopes =
      verifiedScopes.length > 0
        ? verifiedScopes
        : token.scopeString
            .split(/\s+/)
            .map((s) => s.trim())
            .filter(Boolean);

    const result = await saveGoogleOAuthGrant({
      ownerId: owner.userId,
      requestedService: parsedState.service,
      accessToken: token.accessToken,
      refreshToken: token.refreshToken,
      expiresIn: token.expiresIn,
      grantedScopes: effectiveScopes,
      accountEmail: email,
    });

    const redirectUrl = result.grantedRequestedScope
      ? `/settings?google_connected=${parsedState.service}`
      : `/settings?google_error=partial_scope_denied`;

    const res = NextResponse.redirect(new URL(redirectUrl, request.url));
    res.cookies.delete(STATE_COOKIE_NAME);
    return res;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "oauth_callback_failed";
    const res = NextResponse.redirect(
      new URL(
        `/settings?google_error=${encodeURIComponent(message.slice(0, 120))}`,
        request.url
      )
    );
    res.cookies.delete(STATE_COOKIE_NAME);
    return res;
  }
}
