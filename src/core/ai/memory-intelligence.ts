/**
 * Pure deterministic Intelligent Memory extraction, classification, and consolidation.
 * Zero DB/AI/React dependencies.
 */

export const INTELLIGENT_MEMORY_CATEGORIES = [
  { id: "personal_profile", label: "Profil Pribadi" },
  { id: "preferences", label: "Preferensi" },
  { id: "project_knowledge", label: "Pengetahuan Proyek" },
  { id: "work_context", label: "Konteks Pekerjaan" },
  { id: "routines", label: "Rutinitas" },
  { id: "decisions", label: "Keputusan" },
  { id: "general_knowledge", label: "Pengetahuan Umum" },
] as const;

export type IntelligentMemoryCategory =
  (typeof INTELLIGENT_MEMORY_CATEGORIES)[number]["id"];

export interface ExtractedMemoryProposal {
  title: string;
  content: string;
  category: IntelligentMemoryCategory;
  projectId: string | null;
  projectName: string | null;
  reason: string;
}

const SECRET_PATTERN =
  /(api[_-]?key|secret|password|token|bearer\s+[a-z0-9._-]+|sk-[a-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,})/i;

export function extractLongTermMemoryCandidate(
  prompt: string,
  projects: Array<{ id: string; name: string }> = []
): ExtractedMemoryProposal | null {
  const trimmed = prompt.trim();
  if (trimmed.length < 18 || trimmed.length > 420) return null;
  if (trimmed.endsWith("?")) return null;
  if (SECRET_PATTERN.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();

  // Match project name if explicitly mentioned
  const matchedProject =
    projects.find((p) => {
      const name = p.name.trim().toLowerCase();
      return name.length >= 2 && lower.includes(name);
    }) ?? null;

  let category: IntelligentMemoryCategory | null = null;
  let reason = "";

  if (
    /\b(saya\s+(lebih\s+)?suka|preferensi|selalu\s+gunakan|jangan\s+gunakan|gaya\s+bahasa|desain\s+minimalis)\b/i.test(
      trimmed
    )
  ) {
    category = matchedProject ? "project_knowledge" : "preferences";
    reason = "Preferensi jangka panjang terdeteksi.";
  } else if (
    /\b(tidak\s+boleh|harus\s+menggunakan|wajib\s+|aturan\s+|ketentuan\s+|standar\s+|guideline)\b/i.test(
      trimmed
    )
  ) {
    category = matchedProject ? "project_knowledge" : "decisions";
    reason = "Aturan atau keputusan kerja terdeteksi.";
  } else if (
    /\b(setiap\s+(hari|pagi|malam|senin|minggu)|rutinitas|jadwal\s+tetap)\b/i.test(
      trimmed
    )
  ) {
    category = "routines";
    reason = "Rutinitas berkala terdeteksi.";
  } else if (
    /\b(ingat(kan)?\s+bahwa|catat\s+sebagai\s+ingatan|simpan\s+preferensi)\b/i.test(
      trimmed
    )
  ) {
    category = matchedProject ? "project_knowledge" : "general_knowledge";
    reason = "Permintaan penyimpanan informasi jangka panjang.";
  }

  if (!category) return null;

  const title =
    trimmed.length > 64 ? `${trimmed.slice(0, 61).trim()}...` : trimmed;

  return {
    title,
    content: trimmed,
    category,
    projectId: matchedProject?.id ?? null,
    projectName: matchedProject?.name ?? null,
    reason,
  };
}

export interface MemoryConsolidationCandidate {
  kind: "duplicate" | "conflict" | "expired";
  primaryId: string;
  secondaryId?: string;
  title: string;
  detail: string;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) {
    if (b.has(w)) inter += 1;
  }
  return inter / (a.size + b.size - inter);
}

export function detectMemoryConsolidationCandidates(
  items: Array<{
    id: string;
    title: string;
    content: string;
    projectId: string | null;
    verificationStatus: string;
    validUntil: Date | null;
  }>,
  now: Date = new Date()
): MemoryConsolidationCandidate[] {
  const results: MemoryConsolidationCandidate[] = [];
  const active = items.filter(
    (m) => m.verificationStatus !== "archived" && m.verificationStatus !== "outdated"
  );

  for (const m of active) {
    if (m.validUntil && m.validUntil.getTime() <= now.getTime()) {
      results.push({
        kind: "expired",
        primaryId: m.id,
        title: `Kedaluwarsa: ${m.title}`,
        detail: "Masa berlaku ingatan telah habis; disarankan untuk diarsipkan.",
      });
    }
  }

  const tokens = active.map((m) => ({
    item: m,
    set: tokenize(`${m.title} ${m.content}`),
  }));

  for (let i = 0; i < tokens.length; i++) {
    for (let j = i + 1; j < tokens.length; j++) {
      const a = tokens[i];
      const b = tokens[j];
      if (a.item.projectId !== b.item.projectId) continue;
      const sim = jaccard(a.set, b.set);
      if (sim >= 0.72) {
        results.push({
          kind: "duplicate",
          primaryId: a.item.id,
          secondaryId: b.item.id,
          title: `Serupa / Duplikat: "${a.item.title}"`,
          detail: `Mirip dengan "${b.item.title}" (${Math.round(sim * 100)}% kemiripan kata).`,
        });
      }
    }
  }

  return results.slice(0, 8);
}
