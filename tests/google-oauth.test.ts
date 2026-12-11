import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGoogleAuthUrl,
  getGoogleOAuthCredentials,
  GOOGLE_OAUTH_CALLBACK_PATH,
  GOOGLE_SERVICE_CONFIG,
  isGoogleOAuthConfigured,
  resolveGoogleRedirectUri,
} from "../src/core/integrations/google-oauth-pure.ts";

test("resolveGoogleRedirectUri uses explicit localhost URI in local development", () => {
  const uri = resolveGoogleRedirectUri({
    NODE_ENV: "development",
    GOOGLE_REDIRECT_URI: "http://localhost:3010/api/integrations/google/callback",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  });

  assert.equal(uri, "http://localhost:3010/api/integrations/google/callback");
});

test("resolveGoogleRedirectUri normalizes trailing slash on explicit URI", () => {
  const uri = resolveGoogleRedirectUri({
    VERCEL: "1",
    VERCEL_ENV: "production",
    GOOGLE_REDIRECT_URI: "https://ai-jawir.vercel.app/api/integrations/google/callback/",
  });

  assert.equal(uri, "https://ai-jawir.vercel.app/api/integrations/google/callback");
});

test("resolveGoogleRedirectUri ignores localhost GOOGLE_REDIRECT_URI on Vercel and falls back to NEXT_PUBLIC_APP_URL", () => {
  const uri = resolveGoogleRedirectUri({
    VERCEL: "1",
    VERCEL_ENV: "production",
    GOOGLE_REDIRECT_URI: "http://localhost:3010/api/integrations/google/callback",
    NEXT_PUBLIC_APP_URL: "https://ai-jawir.vercel.app",
    VERCEL_URL: "jarvis-preview-abc123.vercel.app",
  });

  assert.equal(uri, `https://ai-jawir.vercel.app${GOOGLE_OAUTH_CALLBACK_PATH}`);
});

test("resolveGoogleRedirectUri falls back to VERCEL_PROJECT_PRODUCTION_URL and never uses temporary VERCEL_URL", () => {
  const uri = resolveGoogleRedirectUri({
    VERCEL: "1",
    VERCEL_ENV: "preview",
    VERCEL_URL: "jarvis-preview-xyz999.vercel.app",
    VERCEL_PROJECT_PRODUCTION_URL: "ai-jawir.vercel.app",
  });

  assert.equal(uri, `https://ai-jawir.vercel.app${GOOGLE_OAUTH_CALLBACK_PATH}`);
});

test("resolveGoogleRedirectUri returns null on Vercel when only localhost or temporary VERCEL_URL is present", () => {
  const uri = resolveGoogleRedirectUri({
    VERCEL: "1",
    VERCEL_ENV: "production",
    GOOGLE_REDIRECT_URI: "http://localhost:3000/api/integrations/google/callback",
    NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
    VERCEL_URL: "jarvis-preview-xyz999.vercel.app",
  });

  assert.equal(uri, null);
});

test("buildGoogleAuthUrl and getGoogleOAuthCredentials produce identical redirect_uri for all Google services", () => {
  const env: Record<string, string | undefined> = {
    VERCEL: "1",
    VERCEL_ENV: "production",
    GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
    GOOGLE_REDIRECT_URI: "https://ai-jawir.vercel.app/api/integrations/google/callback",
    INTEGRATION_ENCRYPTION_KEY: "0".repeat(64),
  };

  assert.equal(isGoogleOAuthConfigured(env), true);
  const creds = getGoogleOAuthCredentials(env);

  for (const service of ["google_calendar", "gmail", "google_drive"] as const) {
    const url = new URL(
      buildGoogleAuthUrl({ service, state: "state-nonce-123" }, env)
    );
    assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
    assert.equal(url.searchParams.get("client_id"), creds.clientId);
    assert.equal(url.searchParams.get("redirect_uri"), creds.redirectUri);
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("state"), "state-nonce-123");
    assert.equal(url.searchParams.get("access_type"), "offline");
    assert.equal(url.searchParams.get("include_granted_scopes"), "true");
    assert.equal(
      url.searchParams.get("scope"),
      `openid email ${GOOGLE_SERVICE_CONFIG[service].scope}`
    );
  }
});
