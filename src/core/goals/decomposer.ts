import {
  AGENT_REGISTRY_SPECS,
  isAgentId,
  type AgentId,
} from "../agent/types.ts";
import {
  validateGoalDecomposition,
  type GoalDecompositionPlan,
} from "./types.ts";

/**
 * Deterministic-first Goal Decomposition Engine.
 * Breaks a goal into Goal -> Milestones -> Work Items -> Deliverables
 * assigned to a single primary agent without calling any AI provider.
 */
export function decomposeGoalDeterministically(input: {
  title: string;
  description?: string;
  preferredAgentId?: string | null;
}): GoalDecompositionPlan {
  const combined = `${input.title} ${input.description ?? ""}`.toLowerCase();

  let agentId: AgentId = "planning_agent";
  if (input.preferredAgentId && isAgentId(input.preferredAgentId)) {
    agentId = input.preferredAgentId;
  } else if (
    /\b(konten|instagram|carousel|reels|story|copywriting|brand|kreatif|creative|kampanye)\b/i.test(
      combined
    )
  ) {
    agentId = "creative_agent";
  } else if (
    /\b(github|repo|coding|pengembangan|development|deploy|code|bug|fitur|api)\b/i.test(
      combined
    )
  ) {
    agentId = "coding_agent";
  } else if (
    /\b(belajar|learning|riset|research|referensi|kursus|materi|studi)\b/i.test(
      combined
    )
  ) {
    agentId = "research_agent";
  } else if (
    /\b(analisis|evaluasi|statistik|metrik|produktivitas|laporan)\b/i.test(
      combined
    )
  ) {
    agentId = "analyst_agent";
  } else if (
    /\b(ingatan|memory|catatan|arsip|keputusan)\b/i.test(combined)
  ) {
    agentId = "memory_agent";
  }

  const spec = AGENT_REGISTRY_SPECS[agentId];
  let plan: GoalDecompositionPlan;

  if (agentId === "creative_agent") {
    plan = {
      primaryAgentId: "creative_agent",
      milestones: [
        {
          orderIndex: 0,
          title: "Kumpulkan Konteks Brand & Preferensi",
          description: "Mengambil catatan brand, proyek aktif, dan target kampanye yang diizinkan.",
          successIndicator: "Konteks proyek dan catatan brand non-sensitif terkumpul.",
          dependsOnIndices: [],
          priority: "high",
          weight: 1,
        },
        {
          orderIndex: 1,
          title: "Susun Konsep & Ide Konten Mingguan",
          description: "Menghasilkan konsep konten Instagram dan creative brief terstruktur.",
          successIndicator: "Deliverable ide konten & brief tersimpan untuk ditinjau.",
          dependsOnIndices: [0],
          priority: "high",
          weight: 2,
        },
      ],
      workItems: [
        {
          orderIndex: 0,
          milestoneIndex: 0,
          title: "Audit konteks brand & proyek tersimpan",
          objective: `Kumpulkan konteks brand dan proyek terkait untuk tujuan: ${input.title}`,
          agentId: "creative_agent",
          requiredCapabilities: ["read_projects", "search_memories"],
          allowedTools: ["read_projects", "search_memories", "read_goals"],
          expectedOutput: "Ringkasan konteks brand dan target konten",
          deliverableType: "creative_brief",
          dependsOnIndices: [],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Konteks brand terkumpul atau keterbatasan tercatat"],
        },
        {
          orderIndex: 1,
          milestoneIndex: 1,
          title: "Susun draf ide konten mingguan",
          objective: `Buat ide konten Instagram Feed/Carousel/Reels untuk: ${input.title}`,
          agentId: "creative_agent",
          requiredCapabilities: ["read_projects", "read_memories"],
          allowedTools: ["read_projects", "read_memories"],
          expectedOutput: "Daftar ide konten mingguan dan copywriting awal",
          deliverableType: "content_ideas",
          dependsOnIndices: [0],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Deliverable ide konten tersimpan"],
        },
      ],
    };
  } else if (agentId === "coding_agent") {
    plan = {
      primaryAgentId: "coding_agent",
      milestones: [
        {
          orderIndex: 0,
          title: "Evaluasi Proyek & Aktivitas GitHub Read-Only",
          description: "Mengumpulkan status proyek, tugas terbuka, dan commit/issue/PR terbaru.",
          successIndicator: "Status repositori dan tugas tertunda terpetakan.",
          dependsOnIndices: [],
          priority: "high",
          weight: 1,
        },
        {
          orderIndex: 1,
          title: "Susun Development Plan & Technical Brief",
          description: "Memisahkan temuan aktual dari rekomendasi langkah pengembangan.",
          successIndicator: "Deliverable development plan siap ditinjau pemilik.",
          dependsOnIndices: [0],
          priority: "medium",
          weight: 2,
        },
      ],
      workItems: [
        {
          orderIndex: 0,
          milestoneIndex: 0,
          title: "Tinjau proyek dan aktivitas GitHub",
          objective: `Tinjau progres proyek dan aktivitas repositori untuk: ${input.title}`,
          agentId: "coding_agent",
          requiredCapabilities: ["read_projects", "read_github", "analyze_progress"],
          allowedTools: ["read_projects", "analyze_project_progress", "read_github"],
          expectedOutput: "Temuan aktual progres tugas dan aktivitas GitHub",
          deliverableType: "project_analysis",
          dependsOnIndices: [],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Data proyek dan GitHub terkumpul"],
        },
        {
          orderIndex: 1,
          milestoneIndex: 1,
          title: "Susun rencana pengembangan teknis",
          objective: `Susun development plan berdasarkan temuan untuk: ${input.title}`,
          agentId: "coding_agent",
          requiredCapabilities: ["read_projects", "read_tasks"],
          allowedTools: ["read_projects", "read_tasks"],
          expectedOutput: "Development plan terstruktur tanpa modifikasi repo",
          deliverableType: "development_plan",
          dependsOnIndices: [0],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Development plan tersimpan"],
        },
      ],
    };
  } else if (agentId === "research_agent") {
    plan = {
      primaryAgentId: "research_agent",
      milestones: [
        {
          orderIndex: 0,
          title: "Inventarisasi Referensi & Catatan Internal",
          description: "Mengumpulkan referensi dan catatan non-sensitif yang tersedia.",
          successIndicator: "Sumber referensi terhimpun lengkap dengan atribusi.",
          dependsOnIndices: [],
          priority: "high",
          weight: 1,
        },
        {
          orderIndex: 1,
          title: "Susun Rencana Belajar / Laporan Riset",
          description: "Merangkum temuan, membandingkan sumber, dan mencatat topik lanjutan.",
          successIndicator: "Deliverable riset/rencana belajar siap ditinjau.",
          dependsOnIndices: [0],
          priority: "medium",
          weight: 2,
        },
      ],
      workItems: [
        {
          orderIndex: 0,
          milestoneIndex: 0,
          title: "Kumpulkan referensi & catatan terkait",
          objective: `Cari dan kumpulkan referensi tersimpan untuk: ${input.title}`,
          agentId: "research_agent",
          requiredCapabilities: ["search_memories", "read_projects"],
          allowedTools: ["search_memories", "read_projects"],
          expectedOutput: "Daftar referensi dengan atribusi sumber",
          deliverableType: "research_summary",
          dependsOnIndices: [],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Referensi internal terkumpul"],
        },
        {
          orderIndex: 1,
          milestoneIndex: 1,
          title: "Susun rencana aktivitas belajar / evaluasi",
          objective: `Susun rencana belajar dan evaluasi berdasarkan referensi untuk: ${input.title}`,
          agentId: "research_agent",
          requiredCapabilities: ["read_memories", "read_projects"],
          allowedTools: ["read_memories", "read_projects"],
          expectedOutput: "Rencana belajar terstruktur beserta keterbatasan sumber",
          deliverableType: "learning_plan",
          dependsOnIndices: [0],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Rencana belajar tersimpan"],
        },
      ],
    };
  } else {
    // planning_agent, analyst_agent, memory_agent, jawir_general
    const readTool = spec.allowedTools[0] ?? "read_projects";
    const secondTool = spec.allowedTools[1] ?? readTool;
    const deliverableType =
      agentId === "analyst_agent"
        ? "activity_report"
        : "personal_schedule_proposal";

    plan = {
      primaryAgentId: agentId,
      milestones: [
        {
          orderIndex: 0,
          title: "Kumpulkan Data Tugas, Jadwal & Konteks",
          description: "Mengambil data terbaru yang diizinkan untuk tujuan ini.",
          successIndicator: "Data konteks dasar terkumpul dan terverifikasi.",
          dependsOnIndices: [],
          priority: "high",
          weight: 1,
        },
        {
          orderIndex: 1,
          title: "Susun Rencana Prioritas & Rekomendasi Aksi",
          description: "Menghasilkan usulan prioritas dan langkah tindak lanjut.",
          successIndicator: "Deliverable prioritas siap ditinjau pemilik.",
          dependsOnIndices: [0],
          priority: "high",
          weight: 2,
        },
      ],
      workItems: [
        {
          orderIndex: 0,
          milestoneIndex: 0,
          title: "Evaluasi kondisi & data saat ini",
          objective: `Kumpulkan data relevan untuk tujuan: ${input.title}`,
          agentId,
          requiredCapabilities: spec.allowedCapabilities.slice(0, 2),
          allowedTools: [readTool, secondTool],
          expectedOutput: "Ringkasan kondisi saat ini berbasis fakta",
          deliverableType,
          dependsOnIndices: [],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Data terkumpul tanpa galat"],
        },
        {
          orderIndex: 1,
          milestoneIndex: 1,
          title: "Susun proposal prioritas / tindak lanjut",
          objective: `Susun prioritas dan langkah eksekusi untuk: ${input.title}`,
          agentId,
          requiredCapabilities: spec.allowedCapabilities.slice(0, 2),
          allowedTools: [readTool, secondTool],
          expectedOutput: "Proposal prioritas dan jadwal kerja",
          deliverableType,
          dependsOnIndices: [0],
          requiresApproval: false,
          maxSteps: 3,
          estimatedAiBudget: 1,
          stopConditions: ["Deliverable prioritas tersimpan"],
        },
      ],
    };
  }

  const check = validateGoalDecomposition(plan);
  if (!check.ok) {
    throw new Error(check.error);
  }
  return check.plan;
}

/**
 * Bounded adaptive replanning helper (preserves original goal & never expands permissions).
 */
export function buildAdaptiveReplanNote(input: {
  reason: string;
  currentVersion: number;
  failedWorkItemTitle?: string;
}): { nextVersion: number; changeSummary: string } {
  const nextVersion = input.currentVersion + 1;
  const target = input.failedWorkItemTitle
    ? ` pada langkah "${input.failedWorkItemTitle}"`
    : "";
  return {
    nextVersion,
    changeSummary: `Penyesuaian rencana v${nextVersion}${target}: ${input.reason}`,
  };
}
