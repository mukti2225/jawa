import { z } from "zod";
import {
  AGENT_REGISTRY_SPECS,
  AGENT_TOOL_CATALOG,
  type AgentId,
  type AgentPlanSpec,
} from "./types.ts";
import type { IntentClassification } from "./intent.ts";

export const AgentPlanStepSchema = z.object({
  index: z.number().int().min(0),
  title: z.string().min(2).max(120),
  toolId: z.string().min(2).max(80),
  dependsOn: z.array(z.number().int().min(0)),
  requiresApproval: z.boolean(),
  expectedOutput: z.string().min(2).max(200),
  params: z.record(z.string(), z.unknown()),
});

export const AgentPlanSchema = z.object({
  objective: z.string().min(4).max(300),
  successCriteria: z.array(z.string().min(2).max(200)).min(1).max(6),
  requiredContext: z.array(z.string().min(2).max(80)).min(1).max(8),
  steps: z.array(AgentPlanStepSchema).min(1).max(5),
  stopConditions: z.array(z.string().min(2).max(200)).min(1).max(5),
});

/**
 * Validates a generated plan against server-side schemas, tool allowlists,
 * capability permissions, step limits, and DAG dependencies.
 * Plans are proposals only — never authorization.
 */
export function validateAgentPlan(input: {
  plan: unknown;
  allowedTools: string[];
  maxSteps: number;
}): { ok: true; plan: AgentPlanSpec } | { ok: false; error: string } {
  const parsed = AgentPlanSchema.safeParse(input.plan);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Skema rencana tidak valid.",
    };
  }

  const plan = parsed.data;
  if (plan.steps.length > input.maxSteps) {
    return {
      ok: false,
      error: `Rencana melebihi batas langkah (${plan.steps.length} > ${input.maxSteps}).`,
    };
  }

  const allowedSet = new Set(input.allowedTools);
  const seenIndexes = new Set<number>();

  for (let i = 0; i < plan.steps.length; i++) {
    const step = plan.steps[i];
    if (step.index !== i) {
      return {
        ok: false,
        error: `Indeks langkah harus berurutan (diharapkan ${i}, didapat ${step.index}).`,
      };
    }
    seenIndexes.add(step.index);

    const catalogSpec = AGENT_TOOL_CATALOG[step.toolId];
    if (!catalogSpec || !allowedSet.has(step.toolId)) {
      return {
        ok: false,
        error: `Alat tidak didukung atau tidak diizinkan dalam rencana: ${step.toolId}`,
      };
    }

    if (catalogSpec.riskClassification === "prohibited_external_write") {
      return {
        ok: false,
        error: `Alat tulis eksternal terlarang dalam rencana: ${step.toolId}`,
      };
    }

    if (
      catalogSpec.riskClassification === "internal_mutation" &&
      !step.requiresApproval
    ) {
      return {
        ok: false,
        error: `Alat mutasi ${step.toolId} wajib memerlukan persetujuan pemilik.`,
      };
    }

    for (const dep of step.dependsOn) {
      if (dep >= step.index || !seenIndexes.has(dep)) {
        return {
          ok: false,
          error: `Dependensi langkah ${dep} tidak valid pada langkah ${step.index}.`,
        };
      }
    }
  }

  return { ok: true, plan };
}

/**
 * Builds a deterministic, bounded execution plan for the selected agent
 * and classified scenario (0 AI calls required).
 */
export function buildDeterministicPlan(input: {
  objective: string;
  classification: IntentClassification;
  agentId?: AgentId;
  allowedTools?: string[];
}): AgentPlanSpec {
  const { objective, classification, agentId, allowedTools } = input;
  const effectiveAllowedTools =
    allowedTools ??
    AGENT_REGISTRY_SPECS[agentId ?? "jawir_general"].allowedTools;
  const allowSet = new Set(effectiveAllowedTools);
  const canUse = (toolId: string) => allowSet.has(toolId);

  if (classification.scenario === "action_proposal") {
    const cleanTitle =
      objective
        .replace(
          /^(please\s+|tolong\s+)?(create|prepare|add|propose|buat|siapkan|tambah|usulkan)\s+(a\s+)?(task(s)?|tugas\s*(untuk)?\s*)/i,
          ""
        )
        .trim()
        .slice(0, 120) || "Tindak lanjut evaluasi proyek";

    return {
      objective,
      successCriteria: [
        "Periksa proyek yang ada dan tugas terbuka",
        "Siapkan usulan tugas yang memerlukan persetujuan pemilik",
      ],
      requiredContext: ["projects", "tasks"],
      steps: [
        {
          index: 0,
          title: "Baca proyek yang ada",
          toolId: "read_projects",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Daftar proyek target yang tersedia",
          params: {},
        },
        {
          index: 1,
          title: "Baca tugas terbuka untuk hindari duplikasi",
          toolId: "read_tasks",
          dependsOn: [0],
          requiresApproval: false,
          expectedOutput: "Daftar tugas terbuka saat ini",
          params: { onlyOpen: true },
        },
        {
          index: 2,
          title: "Usulkan tugas baru (perlu persetujuan pemilik)",
          toolId: "propose_create_task",
          dependsOn: [0, 1],
          requiresApproval: true,
          expectedOutput: "Catatan usulan menunggu persetujuan pemilik",
          params: {
            title: cleanTitle,
            isPriority: false,
          },
        },
      ],
      stopConditions: [
        "Jeda untuk persetujuan eksplisit pemilik sebelum membuat tugas",
        "Kuota habis",
      ],
    };
  }

  if (
    agentId === "planning_agent" ||
    classification.scenario === "personal_planning"
  ) {
    const steps: AgentPlanSpec["steps"] = [
      {
        index: 0,
        title: "Baca tugas terbuka dan tenggat",
        toolId: "read_tasks",
        dependsOn: [],
        requiresApproval: false,
        expectedOutput: "Daftar tugas terbuka beserta prioritas dan tenggat",
        params: { onlyOpen: true },
      },
      {
        index: 1,
        title: "Baca agenda kalender mendatang",
        toolId: "read_calendar",
        dependsOn: [],
        requiresApproval: false,
        expectedOutput: "Jadwal kalender mendatang",
        params: { limit: 10 },
      },
      {
        index: 2,
        title: canUse("find_free_calendar_windows")
          ? "Deteksi waktu kosong di kalender"
          : "Baca insight kecerdasan aktif",
        toolId: canUse("find_free_calendar_windows")
          ? "find_free_calendar_windows"
          : "read_insights",
        dependsOn: [0, 1],
        requiresApproval: false,
        expectedOutput: canUse("find_free_calendar_windows")
          ? "Blok waktu kosong dan potensi bentrok jadwal"
          : "Peringatan mendesak dan pengingat tenggat",
        params: {},
      },
    ];

    if (canUse("read_insights") && steps[2].toolId !== "read_insights") {
      steps.push({
        index: 3,
        title: "Baca insight kecerdasan aktif",
        toolId: "read_insights",
        dependsOn: [0, 1],
        requiresApproval: false,
        expectedOutput: "Peringatan mendesak dan tenggat",
        params: { limit: 8 },
      });
    }

    return {
      objective,
      successCriteria: [
        "Ambil daftar tugas terbuka dan tenggat waktu",
        "Periksa agenda kalender dan waktu kosong",
        "Susun rencana prioritas beserta kendala yang teridentifikasi",
      ],
      requiredContext: ["tasks", "google_calendar", "intelligence_insights"],
      steps,
      stopConditions: ["Seluruh langkah perencanaan selesai", "Kuota habis"],
    };
  }

  if (
    agentId === "creative_agent" ||
    classification.scenario === "creative_ideation"
  ) {
    return {
      objective,
      successCriteria: [
        "Kumpulkan konteks proyek dan brand yang tersimpan",
        "Cari catatan & preferensi kreatif non-sensitif",
        "Susun ide konten Instagram berbasis konteks nyata",
      ],
      requiredContext: ["projects", "goals", "memories_non_sensitive"],
      steps: [
        {
          index: 0,
          title: "Baca konteks proyek aktif",
          toolId: "read_projects",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Ringkasan proyek dan konteks brand",
          params: {},
        },
        {
          index: 1,
          title: "Cari catatan brand dan ide tersimpan",
          toolId: canUse("search_memories") ? "search_memories" : "read_memories",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Referensi brand dan preferensi konten",
          params: { query: objective },
        },
        {
          index: 2,
          title: "Baca tujuan terkait konten/kampanye",
          toolId: canUse("read_goals") ? "read_goals" : "read_memories",
          dependsOn: [0],
          requiresApproval: false,
          expectedOutput: "Target audiens atau sasaran kampanye",
          params: {},
        },
      ],
      stopConditions: [
        "Konteks brand dan catatan kreatif terkumpul",
        "Kuota habis",
      ],
    };
  }

  if (
    agentId === "coding_agent" ||
    classification.scenario === "project_intelligence"
  ) {
    return {
      objective,
      successCriteria: [
        "Periksa proyek aktif dan progres tugas",
        "Periksa aktivitas GitHub read-only (commit, issue, PR)",
        "Pisahkan temuan aktual dari rekomendasi teknis",
      ],
      requiredContext: ["projects", "tasks", "github"],
      steps: [
        {
          index: 0,
          title: "Baca daftar proyek",
          toolId: "read_projects",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Daftar proyek dan statusnya",
          params: {},
        },
        {
          index: 1,
          title: "Analisis progres tugas proyek",
          toolId: "analyze_project_progress",
          dependsOn: [0],
          requiresApproval: false,
          expectedOutput: "Jumlah tugas selesai per proyek",
          params: {},
        },
        {
          index: 2,
          title: "Baca aktivitas GitHub read-only terbaru",
          toolId: "read_github",
          dependsOn: [0],
          requiresApproval: false,
          expectedOutput: "Metadata commit, issue, dan PR terbaru",
          params: { limit: 10 },
        },
      ],
      stopConditions: [
        "Progres proyek dan aktivitas GitHub telah dievaluasi",
        "Kuota habis",
      ],
    };
  }

  if (
    agentId === "research_agent" ||
    classification.scenario === "reference_research"
  ) {
    return {
      objective,
      successCriteria: [
        "Cari referensi relevan dari ingatan non-sensitif",
        "Periksa konteks proyek dan aktivitas GitHub terkait",
        "Bandingkan sumber beserta atribusi dan keterbatasan pencarian internet",
      ],
      requiredContext: ["memories_non_sensitive", "projects", "github"],
      steps: [
        {
          index: 0,
          title: "Cari referensi dalam ingatan non-sensitif",
          toolId: canUse("search_memories") ? "search_memories" : "read_memories",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Referensi tersimpan lengkap dengan sumber dan tanggal",
          params: { query: objective },
        },
        {
          index: 1,
          title: "Baca konteks proyek terkait",
          toolId: "read_projects",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Daftar proyek untuk atribusi konteks",
          params: {},
        },
        {
          index: 2,
          title: "Periksa insight atau catatan aktivitas GitHub terkait",
          toolId: canUse("read_insights") ? "read_insights" : "read_github",
          dependsOn: [0],
          requiresApproval: false,
          expectedOutput: "Referensi tambahan internal",
          params: {},
        },
      ],
      stopConditions: [
        "Seluruh referensi internal selesai dibandingkan",
        "Kuota habis",
      ],
    };
  }

  if (
    agentId === "analyst_agent" ||
    classification.scenario === "productivity_analysis"
  ) {
    return {
      objective,
      successCriteria: [
        "Hitung metrik penyelesaian tugas 7 hari secara deterministik",
        "Evaluasi progres proyek dan pencapaian tujuan",
        "Kumpulkan ringkasan aktivitas tercatat beserta batas sampel",
      ],
      requiredContext: ["tasks", "projects", "goals", "activity_logs"],
      steps: [
        {
          index: 0,
          title: "Hitung metrik penyelesaian tugas mingguan",
          toolId: canUse("analyze_task_metrics")
            ? "analyze_task_metrics"
            : "read_tasks",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Statistik tugas selesai, terbuka, dan terlambat",
          params: {},
        },
        {
          index: 1,
          title: "Analisis progres per proyek",
          toolId: "analyze_project_progress",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Rasio penyelesaian tugas tiap proyek",
          params: {},
        },
        {
          index: 2,
          title: "Evaluasi progres tujuan personal",
          toolId: canUse("read_goals") ? "read_goals" : "read_projects",
          dependsOn: [1],
          requiresApproval: false,
          expectedOutput: "Persentase pencapaian tujuan",
          params: {},
        },
        ...(canUse("read_activity_summary")
          ? [
              {
                index: 3,
                title: "Baca ringkasan aktivitas 7 hari",
                toolId: "read_activity_summary",
                dependsOn: [0],
                requiresApproval: false,
                expectedOutput: "Jumlah dan daftar aktivitas terbaru",
                params: {},
              },
            ]
          : []),
      ],
      stopConditions: [
        "Perhitungan statistik deterministik selesai",
        "Kuota habis",
      ],
    };
  }

  if (
    agentId === "memory_agent" ||
    classification.scenario === "memory_retrieval"
  ) {
    return {
      objective,
      successCriteria: [
        "Cari catatan dan keputusan proyek di ingatan non-sensitif",
        "Deteksi potensi duplikasi catatan",
        "Tautkan konteks proyek tanpa mengubah data",
      ],
      requiredContext: ["memories_non_sensitive", "projects"],
      steps: [
        {
          index: 0,
          title: "Cari ingatan non-sensitif berdasarkan kata kunci",
          toolId: canUse("search_memories") ? "search_memories" : "read_memories",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Daftar ingatan terkait dengan sumber dan tanggal",
          params: { query: objective },
        },
        {
          index: 1,
          title: "Deteksi potensi duplikasi ingatan",
          toolId: canUse("detect_memory_duplicates")
            ? "detect_memory_duplicates"
            : "read_memories",
          dependsOn: [0],
          requiresApproval: false,
          expectedOutput: "Kandidat duplikasi atau catatan serupa",
          params: {},
        },
        {
          index: 2,
          title: "Baca daftar proyek untuk pengelompokan konteks",
          toolId: "read_projects",
          dependsOn: [],
          requiresApproval: false,
          expectedOutput: "Daftar proyek aktif",
          params: {},
        },
      ],
      stopConditions: [
        "Pencarian ingatan dan analisis duplikasi selesai",
        "Kuota habis",
      ],
    };
  }

  // Default: intelligence_review (jawir_general)
  return {
    objective,
    successCriteria: [
      "Kumpulkan insight kecerdasan aktif",
      "Kumpulkan tugas prioritas terbuka",
      "Ambil ingatan non-sensitif yang relevan",
    ],
    requiredContext: [
      "intelligence_insights",
      "tasks",
      "memories_non_sensitive",
    ],
    steps: [
      {
        index: 0,
        title: "Baca insight kecerdasan aktif",
        toolId: "read_insights",
        dependsOn: [],
        requiresApproval: false,
        expectedOutput: "Insight perhatian terurut prioritas",
        params: { limit: 10 },
      },
      {
        index: 1,
        title: "Baca tugas prioritas terbuka",
        toolId: "read_tasks",
        dependsOn: [],
        requiresApproval: false,
        expectedOutput: "Tugas terbuka dan tenggat waktu",
        params: { onlyOpen: true },
      },
      {
        index: 2,
        title: "Ambil ingatan non-sensitif",
        toolId: "read_memories",
        dependsOn: [0],
        requiresApproval: false,
        expectedOutput: "Konteks non-sensitif yang relevan",
        params: { limit: 5 },
      },
    ],
    stopConditions: [
      "Seluruh langkah evaluasi kecerdasan selesai",
      "Kuota habis",
    ],
  };
}
