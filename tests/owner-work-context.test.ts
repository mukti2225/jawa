import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyCoreContextMemoryType,
  containsSensitiveSecret,
  EMPTY_OWNER_WORK_PROFILE,
  formatOwnerWorkProfileForPrompt,
  hasOwnerWorkProfileContent,
  isSystemMemoryTags,
  OWNER_WORK_PROFILE_TAG,
  parseOwnerWorkProfile,
  serializeOwnerWorkProfile,
} from "../src/core/ai/owner-context-pure.ts";

test("owner work profile serializes, parses, and formats for AI prompt", () => {
  const serialized = serializeOwnerWorkProfile({
    role: "Product Engineer",
    organization: "Tim SEVA",
    currentFocus: "Rilis fitur planner & stabilisasi mobile",
    skillsAndTools: "Next.js, TypeScript, Neon",
    workRoutine: "Deep work 09.00–12.00 WIB",
    communicationStyle: "Ringkas, langsung langkah nyata",
    personalNotes: "Utamakan solusi gratis (Rp0)",
  });

  const parsed = parseOwnerWorkProfile(serialized);
  assert.equal(parsed.role, "Product Engineer");
  assert.equal(parsed.organization, "Tim SEVA");
  assert.equal(hasOwnerWorkProfileContent(parsed), true);
  assert.equal(hasOwnerWorkProfileContent(EMPTY_OWNER_WORK_PROFILE), false);

  const prompt = formatOwnerWorkProfileForPrompt(parsed, "Raehan");
  assert.ok(prompt.includes("Nama pemilik: Raehan"));
  assert.ok(prompt.includes("Peran / Pekerjaan: Product Engineer"));
  assert.ok(prompt.includes("Fokus & prioritas kerja saat ini: Rilis fitur planner"));
  assert.ok(prompt.includes("Gaya jawaban AI yang diinginkan: Ringkas"));
});

test("owner work profile secret guard blocks API keys and tokens", () => {
  assert.equal(containsSensitiveSecret("Next.js, TypeScript, Figma"), false);
  assert.equal(containsSensitiveSecret("api_key=sk-1234567890abcdef"), true);
  assert.equal(containsSensitiveSecret("Bearer eyJhbGciOiJIUzI1NiJ9.abc"), true);
});

test("core context memory classifier handles singular and plural memory types and system tags", () => {
  assert.equal(classifyCoreContextMemoryType("personal_profile"), "profile_work");
  assert.equal(classifyCoreContextMemoryType("work_context"), "profile_work");
  assert.equal(classifyCoreContextMemoryType("routines"), "profile_work");
  assert.equal(classifyCoreContextMemoryType("preference"), "preference");
  assert.equal(classifyCoreContextMemoryType("preferences"), "preference");
  assert.equal(classifyCoreContextMemoryType("decision"), "decision");
  assert.equal(classifyCoreContextMemoryType("decisions"), "decision");
  assert.equal(classifyCoreContextMemoryType("general_knowledge"), null);

  assert.equal(isSystemMemoryTags([OWNER_WORK_PROFILE_TAG]), true);
  assert.equal(isSystemMemoryTags(["__system_planner_preferences"]), true);
  assert.equal(isSystemMemoryTags(["kerja", "proyek"]), false);
});
