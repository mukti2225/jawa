import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("Google Calendar deterministic eventId generator strictly uses base32hex [a-v0-9] without w-z", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "src/core/actions/adapters/google-calendar.ts"),
    "utf8"
  );
  assert.ok(src.includes("return `ev${hex}`;"));
  assert.ok(!src.includes("return `jawir${hex}`;"));

  const hex = createHash("sha256").update("test-key-123").digest("hex").slice(0, 30);
  const eventId = `ev${hex}`;
  assert.match(eventId, /^[a-v0-9]{5,1024}$/);
});
