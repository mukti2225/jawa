import { AGENT_REGISTRY_SPECS } from "../agent/types.ts";
import {
  validateCollaborationPlan,
  type CollaborationPlanSpec,
  type CollaborationScenario,
} from "./types.ts";

/**
 * Determines whether an objective genuinely needs multi-agent collaboration
 * rather than a single specialized agent.
 */
export function shouldUseMultiAgent(objective: string): boolean {
  const lower = objective.toLowerCase();
  const multiSignals = [
    "kolaborasi",
    "tim",
    "gabung",
    "paralel",
    "multi",
    "konten",
    "kampanye",
    "kalender produksi",
    "proyek dan evaluasi",
    "riset dan analisis",
    "milestone berikutnya",
  ];
  return multiSignals.some((kw) => lower.includes(kw)) || objective.trim().length > 45;
}

/**
 * Deterministic Team Formation & Collaboration Plan Builder.
 * Selects the minimum set of specialized agents (max 3) and validates DAG & permissions.
 */
export function buildCollaborationPlanDeterministically(input: {
  objective: string;
  scenarioOverride?: CollaborationScenario;
  executionModeOverride?: "sequential" | "parallel_bounded";
}): CollaborationPlanSpec {
  const objective = input.objective.trim();
  const lower = objective.toLowerCase();

  let scenario: CollaborationScenario = input.scenarioOverride ?? "project_collaboration";
  if (!input.scenarioOverride) {
    if (/\b(paralel|parallel|independen|bersamaan)\b/i.test(lower)) {
      scenario = "parallel_collaboration";
    } else if (/\b(kreatif|creative|konten|instagram|brand|kampanye|produksi)\b/i.test(lower)) {
      scenario = "creative_collaboration";
    } else if (/\b(riset|research|referensi|literatur|bandingkan)\b/i.test(lower)) {
      scenario = "research_collaboration";
    } else {
      scenario = "project_collaboration";
    }
  }

  let plan: CollaborationPlanSpec;

  if (scenario === "creative_collaboration") {
    const mem = AGENT_REGISTRY_SPECS.memory_agent;
    const cre = AGENT_REGISTRY_SPECS.creative_agent;
    const pln = AGENT_REGISTRY_SPECS.planning_agent;

    plan = {
      title: `Kolaborasi Kreatif: ${objective.slice(0, 80)}`,
      objective,
      scenario,
      executionMode: input.executionModeOverride ?? "sequential",
      successCriteria: [
        "Konteks brand non-sensitif terkumpul dari Ingatan",
        "Ide konten dan creative brief tersusun tanpa mengarang fakta brand",
        "Jadwal produksi konten selaras dengan agenda dan tugas",
      ],
      members: [
        {
          agentId: mem.agentId,
          agentName: mem.name,
          roleSummary: "Mengumpulkan konteks brand dan catatan non-sensitif",
          allowedTools: ["search_memories", "read_projects"],
          allowedDataSources: ["memories_non_sensitive", "projects"],
          orderIndex: 0,
        },
        {
          agentId: cre.agentId,
          agentName: cre.name,
          roleSummary: "Menghasilkan ide konten dan creative brief",
          allowedTools: ["read_projects", "read_memories"],
          allowedDataSources: ["projects", "memories_non_sensitive"],
          orderIndex: 1,
        },
        {
          agentId: pln.agentId,
          agentName: pln.name,
          roleSummary: "Menyusun kalender produksi konten",
          allowedTools: ["read_tasks", "read_calendar", "find_free_calendar_windows"],
          allowedDataSources: ["tasks", "google_calendar"],
          orderIndex: 2,
        },
      ],
      tasks: [
        {
          orderIndex: 0,
          assignedAgentId: "memory_agent",
          title: "Kumpulkan konteks brand dari Ingatan",
          objective: `Cari catatan brand dan referensi non-sensitif untuk: ${objective}`,
          dependsOnIndices: [],
          parallelGroup: null,
          allowedCapabilities: ["search_memories", "read_projects"],
          allowedTools: ["search_memories", "read_projects"],
          expectedOutput: "Ringkasan konteks brand terverifikasi",
          aiBudget: 1,
        },
        {
          orderIndex: 1,
          assignedAgentId: "creative_agent",
          title: "Susun ide konten & creative brief",
          objective: `Buat konsep konten dan creative brief berdasarkan handoff konteks brand untuk: ${objective}`,
          dependsOnIndices: [0],
          parallelGroup: null,
          allowedCapabilities: ["read_projects", "read_memories"],
          allowedTools: ["read_projects", "read_memories"],
          expectedOutput: "Ide konten & creative brief terstruktur",
          aiBudget: 2,
        },
        {
          orderIndex: 2,
          assignedAgentId: "planning_agent",
          title: "Susun kalender produksi",
          objective: `Jadwalkan produksi konten sesuai waktu kosong dan tugas terbuka untuk: ${objective}`,
          dependsOnIndices: [1],
          parallelGroup: null,
          allowedCapabilities: ["read_tasks", "read_calendar", "find_free_windows"],
          allowedTools: ["read_tasks", "read_calendar", "find_free_calendar_windows"],
          expectedOutput: "Usulan jadwal produksi konten",
          aiBudget: 1,
        },
      ],
      maxAiBudget: 6,
      maxSteps: 10,
      stopConditions: ["Seluruh handoff dan agregasi selesai", "Batas AI tercapai"],
    };
  } else if (scenario === "research_collaboration") {
    const res = AGENT_REGISTRY_SPECS.research_agent;
    const ana = AGENT_REGISTRY_SPECS.analyst_agent;

    plan = {
      title: `Kolaborasi Riset: ${objective.slice(0, 80)}`,
      objective,
      scenario,
      executionMode: input.executionModeOverride ?? "sequential",
      successCriteria: [
        "Referensi internal terkumpul dengan atribusi sumber",
        "Temuan dievaluasi secara objektif beserta keterbatasan pencarian internet",
      ],
      members: [
        {
          agentId: res.agentId,
          agentName: res.name,
          roleSummary: "Mengumpulkan & membandingkan referensi internal tersedia",
          allowedTools: ["search_memories", "read_projects", "read_insights"],
          allowedDataSources: ["memories_non_sensitive", "projects", "intelligence_insights"],
          orderIndex: 0,
        },
        {
          agentId: ana.agentId,
          agentName: ana.name,
          roleSummary: "Mengevaluasi konsistensi temuan dan data metrik terkait",
          allowedTools: ["analyze_project_progress", "read_activity_summary"],
          allowedDataSources: ["projects", "tasks", "activity_logs"],
          orderIndex: 1,
        },
      ],
      tasks: [
        {
          orderIndex: 0,
          assignedAgentId: "research_agent",
          title: "Kumpulkan dan bandingkan referensi",
          objective: `Bandingkan referensi yang tersedia untuk: ${objective}`,
          dependsOnIndices: [],
          parallelGroup: null,
          allowedCapabilities: ["search_memories", "read_projects"],
          allowedTools: ["search_memories", "read_projects"],
          expectedOutput: "Ringkasan perbandingan sumber internal",
          aiBudget: 2,
        },
        {
          orderIndex: 1,
          assignedAgentId: "analyst_agent",
          title: "Evaluasi temuan dan konteks aktivitas",
          objective: `Evaluasi keterkaitan temuan riset dengan data proyek untuk: ${objective}`,
          dependsOnIndices: [0],
          parallelGroup: null,
          allowedCapabilities: ["analyze_progress", "read_activity"],
          allowedTools: ["analyze_project_progress", "read_activity_summary"],
          expectedOutput: "Evaluasi objektif beserta catatan keterbatasan sumber",
          aiBudget: 2,
        },
      ],
      maxAiBudget: 6,
      maxSteps: 10,
      stopConditions: ["Laporan gabungan dengan sumber tersimpan", "Batas AI tercapai"],
    };
  } else if (scenario === "parallel_collaboration") {
    const cod = AGENT_REGISTRY_SPECS.coding_agent;
    const ana = AGENT_REGISTRY_SPECS.analyst_agent;

    plan = {
      title: `Kolaborasi Paralel Terbatas: ${objective.slice(0, 80)}`,
      objective,
      scenario,
      executionMode: "parallel_bounded",
      successCriteria: [
        "Dua task read-only independen berjalan dengan shared budget atomik",
        "Hasil digabungkan tanpa melampaui batas kuota AI",
      ],
      members: [
        {
          agentId: cod.agentId,
          agentName: cod.name,
          roleSummary: "Membaca aktivitas repositori GitHub read-only",
          allowedTools: ["read_projects", "read_github"],
          allowedDataSources: ["projects", "github"],
          orderIndex: 0,
        },
        {
          agentId: ana.agentId,
          agentName: ana.name,
          roleSummary: "Menghitung metrik penyelesaian tugas mingguan",
          allowedTools: ["analyze_task_metrics", "read_goals"],
          allowedDataSources: ["tasks", "goals"],
          orderIndex: 1,
        },
      ],
      tasks: [
        {
          orderIndex: 0,
          assignedAgentId: "coding_agent",
          title: "Tinjau aktivitas GitHub proyek (Paralel A)",
          objective: `Ambil ringkasan aktivitas GitHub untuk: ${objective}`,
          dependsOnIndices: [],
          parallelGroup: "group_a",
          allowedCapabilities: ["read_projects", "read_github"],
          allowedTools: ["read_projects", "read_github"],
          expectedOutput: "Ringkasan commit/issue/PR terbaru",
          aiBudget: 1,
        },
        {
          orderIndex: 1,
          assignedAgentId: "analyst_agent",
          title: "Hitung metrik tugas & tujuan (Paralel B)",
          objective: `Hitung statistik tugas dan progres tujuan untuk: ${objective}`,
          dependsOnIndices: [],
          parallelGroup: "group_a",
          allowedCapabilities: ["analyze_metrics", "read_goals"],
          allowedTools: ["analyze_task_metrics", "read_goals"],
          expectedOutput: "Statistik penyelesaian tugas deterministik",
          aiBudget: 1,
        },
      ],
      maxAiBudget: 4,
      maxSteps: 8,
      stopConditions: ["Kedua task paralel selesai dan teragregasi", "Batas AI tercapai"],
    };
  } else {
    // project_collaboration: coding_agent -> analyst_agent -> planning_agent
    const cod = AGENT_REGISTRY_SPECS.coding_agent;
    const ana = AGENT_REGISTRY_SPECS.analyst_agent;
    const pln = AGENT_REGISTRY_SPECS.planning_agent;

    plan = {
      title: `Kolaborasi Proyek: ${objective.slice(0, 80)}`,
      objective,
      scenario: "project_collaboration",
      executionMode: input.executionModeOverride ?? "sequential",
      successCriteria: [
        "Aktivitas proyek & GitHub terpetakan",
        "Perkembangan & metrik tugas dievaluasi deterministik",
        "Milestone & prioritas berikutnya tersusun",
      ],
      members: [
        {
          agentId: cod.agentId,
          agentName: cod.name,
          roleSummary: "Menganalisis proyek dan aktivitas GitHub read-only",
          allowedTools: ["read_projects", "read_github"],
          allowedDataSources: ["projects", "github"],
          orderIndex: 0,
        },
        {
          agentId: ana.agentId,
          agentName: ana.name,
          roleSummary: "Mengevaluasi perkembangan dan metrik tugas",
          allowedTools: ["analyze_project_progress", "analyze_task_metrics"],
          allowedDataSources: ["projects", "tasks"],
          orderIndex: 1,
        },
        {
          agentId: pln.agentId,
          agentName: pln.name,
          roleSummary: "Menyusun milestone dan prioritas berikutnya",
          allowedTools: ["read_tasks", "read_calendar"],
          allowedDataSources: ["tasks", "google_calendar"],
          orderIndex: 2,
        },
      ],
      tasks: [
        {
          orderIndex: 0,
          assignedAgentId: "coding_agent",
          title: "Analisis aktivitas proyek & GitHub",
          objective: `Tinjau status proyek dan aktivitas GitHub untuk: ${objective}`,
          dependsOnIndices: [],
          parallelGroup: null,
          allowedCapabilities: ["read_projects", "read_github"],
          allowedTools: ["read_projects", "read_github"],
          expectedOutput: "Temuan proyek dan metadata GitHub",
          aiBudget: 1,
        },
        {
          orderIndex: 1,
          assignedAgentId: "analyst_agent",
          title: "Evaluasi metrik perkembangan",
          objective: `Evaluasi statistik tugas dan progres proyek berdasarkan temuan awal untuk: ${objective}`,
          dependsOnIndices: [0],
          parallelGroup: null,
          allowedCapabilities: ["analyze_progress", "analyze_metrics"],
          allowedTools: ["analyze_project_progress", "analyze_task_metrics"],
          expectedOutput: "Metrik perkembangan proyek yang objektif",
          aiBudget: 1,
        },
        {
          orderIndex: 2,
          assignedAgentId: "planning_agent",
          title: "Susun milestone & prioritas berikutnya",
          objective: `Susun milestone dan jadwal prioritas berikutnya untuk: ${objective}`,
          dependsOnIndices: [1],
          parallelGroup: null,
          allowedCapabilities: ["read_tasks", "read_calendar"],
          allowedTools: ["read_tasks", "read_calendar"],
          expectedOutput: "Rencana milestone dan prioritas kerja",
          aiBudget: 2,
        },
      ],
      maxAiBudget: 6,
      maxSteps: 10,
      stopConditions: ["Seluruh 3 agen selesai dan hasil teragregasi", "Batas AI tercapai"],
    };
  }

  const check = validateCollaborationPlan(plan);
  if (!check.ok) {
    throw new Error(check.error);
  }
  return check.plan;
}
