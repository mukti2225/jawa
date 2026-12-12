import * as webpush from "web-push";
import { isSafeSameOriginUrl, validatePushEndpointUrl } from "./policy.ts";
import type { VapidConfigStatus } from "./types.ts";

export function validateVapidKeyFormat(
  publicKey: string | null,
  privateKey: string | null,
  subject: string | null
): boolean {
  if (!publicKey || !privateKey || !subject) return false;
  if (!subject.startsWith("mailto:") && !subject.startsWith("https://")) {
    return false;
  }
  try {
    const pubBuf = Buffer.from(publicKey, "base64url");
    const privBuf = Buffer.from(privateKey, "base64url");
    return pubBuf.length === 65 && pubBuf[0] === 0x04 && privBuf.length === 32;
  } catch {
    return false;
  }
}

export function getVapidConfigStatus(): VapidConfigStatus {
  const notificationsEnabled =
    process.env.NOTIFICATIONS_ENABLED?.trim().toLowerCase() !== "false";
  const webPushEnabled =
    process.env.WEB_PUSH_ENABLED?.trim().toLowerCase() === "true";
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || null;
  const subject = process.env.VAPID_SUBJECT?.trim() || null;
  const validFormat = validateVapidKeyFormat(publicKey, privateKey, subject);

  return {
    notificationsEnabled,
    webPushEnabled,
    hasPublicKey: Boolean(publicKey),
    hasPrivateKey: Boolean(privateKey),
    hasSubject: Boolean(subject),
    ready: Boolean(notificationsEnabled && webPushEnabled && validFormat),
    publicKey,
  };
}

export async function sendWebPushPayload(input: {
  subscription: {
    endpoint: string;
    p256dh: string;
    auth: string;
  };
  payload: {
    title: string;
    body: string;
    url: string;
    tag: string;
  };
}): Promise<
  | { ok: true; statusCode: number }
  | { ok: false; expired: boolean; errorCode: string; sanitizedError: string }
> {
  const config = getVapidConfigStatus();
  if (!config.ready || !config.publicKey) {
    return {
      ok: false,
      expired: false,
      errorCode: "VAPID_NOT_CONFIGURED",
      sanitizedError: "Web Push VAPID credentials are not configured.",
    };
  }

  const endpointCheck = validatePushEndpointUrl(input.subscription.endpoint);
  if (!endpointCheck.ok) {
    return {
      ok: false,
      expired: false,
      errorCode: "INVALID_ENDPOINT",
      sanitizedError: endpointCheck.error,
    };
  }

  const privateKey = process.env.VAPID_PRIVATE_KEY!.trim();
  const subject = process.env.VAPID_SUBJECT!.trim();

  webpush.setVapidDetails(subject, config.publicKey, privateKey);

  const safePayload = JSON.stringify({
    title: input.payload.title.slice(0, 100),
    body: input.payload.body.slice(0, 180),
    url: isSafeSameOriginUrl(input.payload.url),
    tag: input.payload.tag.slice(0, 64),
  });

  try {
    const res = await webpush.sendNotification(
      {
        endpoint: input.subscription.endpoint,
        keys: {
          p256dh: input.subscription.p256dh,
          auth: input.subscription.auth,
        },
      },
      safePayload,
      { TTL: 3600, timeout: 4000 }
    );
    return { ok: true, statusCode: res.statusCode };
  } catch (error) {
    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof (error as { statusCode: unknown }).statusCode === "number"
        ? (error as { statusCode: number }).statusCode
        : 0;

    const expired = statusCode === 404 || statusCode === 410;
    return {
      ok: false,
      expired,
      errorCode: expired ? `HTTP_${statusCode}` : "PUSH_SEND_FAILED",
      sanitizedError: expired
        ? "Push subscription expired or unsubscribed."
        : "Push service rejected or failed delivery.",
    };
  }
}
