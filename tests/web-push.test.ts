import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { validateVapidKeyFormat } from "../src/core/notifications/web-push.ts";

test("validateVapidKeyFormat accepts valid P-256 base64url VAPID keypair and mailto/https subject", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const pubJwk = publicKey.export({ format: "jwk" });
  const privJwk = privateKey.export({ format: "jwk" });
  const rawPub = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(pubJwk.x!, "base64url"),
    Buffer.from(pubJwk.y!, "base64url"),
  ]).toString("base64url");
  const rawPriv = Buffer.from(privJwk.d!, "base64url").toString("base64url");

  assert.equal(
    validateVapidKeyFormat(rawPub, rawPriv, "mailto:owner@example.com"),
    true
  );
  assert.equal(
    validateVapidKeyFormat(rawPub, rawPriv, "https://ai-jawir.vercel.app"),
    true
  );
  assert.equal(validateVapidKeyFormat("short", rawPriv, "mailto:a@b.com"), false);
  assert.equal(validateVapidKeyFormat(rawPub, rawPriv, "invalid-subject"), false);
});

test("Service Worker implements push waitUntil showNotification and notificationclick navigation", () => {
  const sw = fs.readFileSync(
    path.join(process.cwd(), "public/sw.js"),
    "utf8"
  );
  assert.ok(sw.includes('self.addEventListener("push"'));
  assert.ok(sw.includes("event.waitUntil("));
  assert.ok(sw.includes("self.registration.showNotification("));
  assert.ok(sw.includes('self.addEventListener("notificationclick"'));
  assert.ok(sw.includes("sanitizeRelativePath("));
});
