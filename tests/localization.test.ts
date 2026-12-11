import assert from "node:assert/strict";
import test from "node:test";
import {
  formatCurrencyIdr,
  formatJakartaDate,
  formatJakartaShortDate,
  formatJakartaTime,
  formatJakartaTimestamp,
  formatNumberId,
  formatPercentId,
  formatRelativeTimeId,
  getDueThresholdId,
  getGreetingId,
} from "../src/lib/i18n/format.ts";
import {
  ID_TERMS,
  formatTemplate,
  translatePriorityId,
  translateStatusId,
} from "../src/lib/i18n/id.ts";
import {
  JAWIR_PERSONALITY,
  buildJawirPersonalityPrompt,
} from "../src/core/ai/personality.ts";

test("Indonesian date, time, currency, and number formatters", () => {
  // 2026-12-10T00:00:00Z = 07:00 WIB on Thursday, 10 Dec 2026
  const sample = new Date("2026-12-10T00:00:00.000Z");

  assert.equal(formatJakartaDate(sample), "Kamis, 10 Desember 2026");
  assert.equal(formatJakartaShortDate(sample), "10 Des 2026");
  assert.equal(formatJakartaTime(sample), "07.00 WIB");
  assert.match(formatJakartaTimestamp(sample), /^10 Des, 07\.00 WIB$/);
  assert.equal(formatNumberId(1250), "1.250");
  assert.equal(formatCurrencyIdr(150000), "Rp150.000");
  assert.equal(formatPercentId(75), "75%");
});

test("Indonesian relative time and greeting helpers", () => {
  const now = new Date("2026-12-10T05:00:00.000Z"); // 12:00 WIB
  assert.equal(getGreetingId(now), "Selamat siang");

  const fiveMinsAgo = new Date(now.getTime() - 5 * 60_000);
  assert.equal(formatRelativeTimeId(fiveMinsAgo, now), "5 menit yang lalu");

  const yesterday = new Date("2026-12-09T05:00:00.000Z");
  assert.equal(formatRelativeTimeId(yesterday, now), "Kemarin");

  const tomorrow = new Date("2026-12-11T05:00:00.000Z");
  assert.equal(formatRelativeTimeId(tomorrow, now), "Besok");

  assert.equal(getDueThresholdId(null, now).label, "Tanpa tenggat");
  assert.equal(getDueThresholdId(fiveMinsAgo, now).label, "Terlambat");
});

test("Standard Indonesian terminology and presentation-layer translations", () => {
  assert.equal(ID_TERMS.nav.home, "Beranda");
  assert.equal(ID_TERMS.nav.activity, "Aktivitas");
  assert.equal(ID_TERMS.nav.assistant, "JAWIR");
  assert.equal(ID_TERMS.nav.memory, "Ingatan");
  assert.equal(ID_TERMS.nav.projects, "Proyek");
  assert.equal(ID_TERMS.nav.settings, "Pengaturan");

  assert.equal(translateStatusId("awaiting_approval"), "Menunggu persetujuanmu");
  assert.equal(translatePriorityId("high"), "Tinggi");
  assert.equal(
    formatTemplate("{count} tugas terbuka", { count: 3 }),
    "3 tugas terbuka"
  );
});

test("JAWIR Indonesian personality prompt preserves security boundaries", () => {
  assert.equal(JAWIR_PERSONALITY.defaultLanguage, "Bahasa Indonesia");
  assert.equal(JAWIR_PERSONALITY.pronouns.self, "aku");
  assert.equal(JAWIR_PERSONALITY.pronouns.owner, "kamu");

  const prompt = buildJawirPersonalityPrompt("chat");
  assert.match(prompt, /Bahasa Indonesia/);
  assert.match(prompt, /"aku"/);
  assert.match(prompt, /"kamu"/);
  assert.match(prompt, /TIDAK PERNAH boleh mengesampingkan kebijakan keamanan/);
});
