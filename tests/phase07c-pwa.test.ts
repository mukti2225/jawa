import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../src/app/manifest.ts";
import {
  isApprovedStaticCachePath,
  parseCaptureShortcut,
} from "../src/lib/pwa/shortcuts.ts";

test("parseCaptureShortcut accepts only task, note, and idea", () => {
  assert.equal(parseCaptureShortcut("task"), "task");
  assert.equal(parseCaptureShortcut("NOTE"), "note");
  assert.equal(parseCaptureShortcut(" idea "), "idea");
  assert.equal(parseCaptureShortcut("delete"), null);
  assert.equal(parseCaptureShortcut(""), null);
  assert.equal(parseCaptureShortcut(null), null);
});

test("isApprovedStaticCachePath excludes private APIs, auth, and HTML pages", () => {
  assert.equal(isApprovedStaticCachePath("/offline.html"), true);
  assert.equal(isApprovedStaticCachePath("/icons/icon-192.png"), true);
  assert.equal(isApprovedStaticCachePath("/_next/static/chunks/app.js"), true);

  assert.equal(isApprovedStaticCachePath("/api/export"), false);
  assert.equal(isApprovedStaticCachePath("/api/cron/dispatch"), false);
  assert.equal(isApprovedStaticCachePath("/auth/sign-in"), false);
  assert.equal(isApprovedStaticCachePath("/"), false);
  assert.equal(isApprovedStaticCachePath("/settings"), false);
  assert.equal(isApprovedStaticCachePath("/notifications"), false);
});

test("manifest configures JAWIR standalone PWA, PNG/maskable icons, and safe shortcuts", () => {
  const m = manifest();
  assert.equal(m.name, "JAWIR");
  assert.equal(m.short_name, "JAWIR");
  assert.equal(m.start_url, "/");
  assert.equal(m.scope, "/");
  assert.equal(m.display, "standalone");

  const sizes = new Set((m.icons ?? []).map((i) => `${i.sizes}:${i.purpose}`));
  assert.ok(sizes.has("192x192:any"));
  assert.ok(sizes.has("512x512:any"));
  assert.ok(sizes.has("512x512:maskable"));

  assert.equal((m.shortcuts ?? []).length, 4);
  for (const s of m.shortcuts ?? []) {
    assert.ok(s.url.startsWith("/"), `Shortcut must be relative: ${s.url}`);
  }
});
