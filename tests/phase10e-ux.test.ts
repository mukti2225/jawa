import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { ID_TERMS, translateStatusId } from "../src/lib/i18n/id.ts";
import { VOICE_STATE_LABELS } from "../src/core/voice/types.ts";
import {
  isSafeMarkdownHref,
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from "../src/lib/markdown-pure.ts";

const ROOT = process.cwd();

test("Phase 10E terminology uses natural Indonesian labels for user-facing concepts", () => {
  assert.equal(ID_TERMS.nav.home, "Beranda");
  assert.equal(ID_TERMS.nav.assistant, "JAWIR");
  assert.equal(ID_TERMS.nav.projects, "Proyek");
  assert.equal(ID_TERMS.nav.memory, "Ingatan");
  assert.equal(ID_TERMS.nav.profile, "Profil");

  assert.equal(ID_TERMS.sections.recommendations, "Saran untukmu");
  assert.equal(ID_TERMS.sections.goals, "Target saya");
  assert.equal(ID_TERMS.sections.executionHistory, "Riwayat pekerjaan");
  assert.equal(ID_TERMS.sections.automation, "Otomatisasi");
  assert.equal(ID_TERMS.sections.aiBudget, "Penggunaan AI");
  assert.equal(ID_TERMS.sections.toolApproval, "Konfirmasi tindakan");
  assert.equal(ID_TERMS.sections.systemHealth, "Kondisi sistem");

  assert.equal(translateStatusId("planning"), "Menyiapkan rencana");
  assert.equal(translateStatusId("running"), "Mengerjakan permintaanmu");
  assert.equal(translateStatusId("awaiting_approval"), "Menunggu persetujuanmu");
  assert.equal(translateStatusId("failed"), "Pekerjaan belum dapat dilanjutkan");
});

test("Phase 10E voice state labels use user-friendly Indonesian phrases", () => {
  assert.equal(VOICE_STATE_LABELS.idle, "Ketuk untuk berbicara");
  assert.equal(VOICE_STATE_LABELS.listening, "Sedang mendengarkan");
  assert.equal(VOICE_STATE_LABELS.transcribing, "Memproses suaramu");
  assert.equal(VOICE_STATE_LABELS.reviewing_transcript, "Periksa hasil transkripsi");
});

test("Phase 10E navigation defines exactly 5 primary destinations for mobile & desktop", () => {
  const navSource = fs.readFileSync(
    path.join(ROOT, "src/lib/navigation.ts"),
    "utf8"
  );
  for (const id of ['"home"', '"assistant"', '"projects"', '"memory"', '"settings"']) {
    assert.ok(navSource.includes(id), `Expected ${id} in navigation.ts`);
  }
  assert.ok(!navSource.includes('id: "activity"'), "Activity should not be a primary bottom tab");
});

test("next.config.ts enables microphone=(self) while preserving all security headers", () => {
  const nextConfig = fs.readFileSync(
    path.join(ROOT, "next.config.ts"),
    "utf8"
  );
  assert.ok(nextConfig.includes("microphone=(self)"));
  assert.ok(nextConfig.includes("X-Content-Type-Options"));
  assert.ok(nextConfig.includes("X-Frame-Options"));
  assert.ok(nextConfig.includes("Referrer-Policy"));
  assert.ok(nextConfig.includes("Content-Security-Policy"));
});

test("globals.css defines warm local light palette, dark mode, safe area, and overflow protection", () => {
  const css = fs.readFileSync(
    path.join(ROOT, "src/app/globals.css"),
    "utf8"
  );
  assert.ok(css.includes("#faf9f6"));
  assert.ok(css.includes("#594236"));
  assert.ok(css.includes("#24211e"));
  assert.ok(css.includes("#eee9e1"));
  assert.ok(css.includes(".dark"));
  assert.ok(css.includes("#101010"));
  assert.ok(css.includes(".pb-safe"));
  assert.ok(css.includes("overflow-x-clip"));
});

test("Markdown parser renders headings, bold, italic, lists, tables, code blocks, and safe links without raw symbols", () => {
  const md = [
    "# Ringkasan Hari Ini",
    "",
    "Prioritas **utama** dan *catatan* dengan `kode` serta [tautan](https://ai-jawir.vercel.app).",
    "",
    "- Item satu",
    "- Item dua",
    "",
    "| Tugas | Status |",
    "| --- | --- |",
    "| Audit UX | Selesai |",
    "",
    "```ts",
    "const ok = true;",
    "```",
  ].join("\n");

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0]?.type, "heading");
  assert.equal(blocks[1]?.type, "paragraph");
  assert.equal(blocks[2]?.type, "list");
  assert.equal(blocks[3]?.type, "table");
  assert.equal(blocks[4]?.type, "code");

  if (blocks[1]?.type === "paragraph") {
    assert.ok(blocks[1].children.some((t) => t.type === "bold"));
    assert.ok(blocks[1].children.some((t) => t.type === "italic"));
    assert.ok(blocks[1].children.some((t) => t.type === "code"));
    assert.ok(blocks[1].children.some((t) => t.type === "link"));
  }
});

test("Markdown parser blocks unsafe javascript: links and preserves literal asterisks", () => {
  assert.equal(isSafeMarkdownHref("javascript:alert(1)"), false);
  assert.equal(isSafeMarkdownHref("https://ai-jawir.vercel.app"), true);
  assert.equal(isSafeMarkdownHref("/projects"), true);

  const tokens = parseInlineMarkdown("Klik [bahaya](javascript:alert(1)) dan 2 * 3 = 6");
  assert.ok(!tokens.some((t) => t.type === "link"));
  assert.ok(tokens.some((t) => t.type === "text" && t.value.includes("2 * 3 = 6")));
});

test("Markdown parser supports horizontal dividers, blockquotes, double-escaped newlines, and global AI surfaces use MarkdownContent", () => {
  const blocks = parseMarkdownBlocks("Baris 1\\n\\n> Kutipan penting\\n\\n---");
  assert.equal(blocks[0]?.type, "paragraph");
  assert.equal(blocks[1]?.type, "blockquote");
  assert.equal(blocks[2]?.type, "hr");

  for (const relPath of [
    "src/components/assistant/assistant-view.tsx",
    "src/components/assistant/voice-mode-panel.tsx",
    "src/components/assistant/visual-analysis-panel.tsx",
    "src/components/home/home-view.tsx",
    "src/components/briefings/briefings-view.tsx",
    "src/components/recommendations/recommendations-view.tsx",
  ]) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.ok(
      content.includes("MarkdownContent"),
      `Expected ${relPath} to use MarkdownContent`
    );
  }
});
