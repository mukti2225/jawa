import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  GUIDE_FEATURES,
  GUIDE_TERMS,
  ONBOARDING_STEPS,
} from "../src/lib/i18n/guide.ts";

const appDir = join(process.cwd(), "src", "app");

function routeExists(href: string): boolean {
  const segments = href === "/" ? [] : href.replace(/^\//, "").split("/");
  return existsSync(join(appDir, ...segments, "page.tsx"));
}

test("guide features have unique ids and hrefs that point to real pages", () => {
  const ids = new Set(GUIDE_FEATURES.map((f) => f.id));
  const hrefs = new Set(GUIDE_FEATURES.map((f) => f.href));
  assert.equal(ids.size, GUIDE_FEATURES.length);
  assert.equal(hrefs.size, GUIDE_FEATURES.length);
  for (const feature of GUIDE_FEATURES) {
    assert.ok(routeExists(feature.href), `missing page for ${feature.href}`);
    assert.ok(feature.summary.length > 0 && feature.whenToUse.length > 0);
  }
});

test("onboarding steps link to existing pages and have unique ids", () => {
  const ids = new Set(ONBOARDING_STEPS.map((s) => s.id));
  assert.equal(ids.size, ONBOARDING_STEPS.length);
  for (const step of ONBOARDING_STEPS) {
    assert.ok(routeExists(step.href), `missing page for ${step.href}`);
  }
});

test("guide glossary has no empty entries", () => {
  assert.ok(GUIDE_TERMS.length > 0);
  for (const item of GUIDE_TERMS) {
    assert.ok(item.term.trim() && item.meaning.trim());
  }
});
