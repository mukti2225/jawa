import { createHash } from "node:crypto";

export const AGENT_IDS = [
  "planning_agent",
  "creative_agent",
  "coding_agent",
  "research_agent",
  "analyst_agent",
  "memory_agent",
  "jawir_general",
] as const;

export type AgentId = (typeof AGENT_IDS)[number];

export const SPECIALIZED_AGENT_IDS = [
  "planning_agent",
  "creative_agent",
  "coding_agent",
  "research_agent",
  "analyst_agent",
  "memory_agent",
] as const;

export const AGENT_RUN_STATUSES = [
  "queued",
  "planning",
  "running",
  "awaiting_approval",
  "paused",
  "completed",
  "partially_completed",
  "failed",
  "cancelled",
  "budget_exhausted",
] as const;

export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

export const AGENT_INTENT_TYPES = [
  "simple_question",
  "deterministic_workflow",
  "multi_step_objective",
  "unsupported_request",
  "needs_clarification",
  "requires_approval",
] as const;

export type AgentIntentType = (typeof AGENT_INTENT_TYPES)[number];

export interface AgentToolSpec {
  toolId: string;
  description: string;
  requiredPermission: string;
  riskClassification: "read_only" | "internal_mutation" | "prohibited_external_write";
  timeoutMs: number;
  rateLimitPerRun: number;
  dataScope: string;
  sideEffect: "none" | "internal_db_write";
}

export interface AgentPlanStep {
  index: number;
  title: string;
  toolId: string;
  dependsOn: number[];
  requiresApproval: boolean;
  expectedOutput: string;
  params: Record<string, unknown>;
}

export interface AgentPlanSpec {
  objective: string;
  successCriteria: string[];
  requiredContext: string[];
  steps: AgentPlanStep[];
  stopConditions: string[];
}

export interface AgentDefinitionSpec {
  agentId: AgentId;
  name: string;
  icon: "calendar" | "sparkles" | "code" | "search" | "bar-chart" | "bookmark" | "cpu";
  description: string;
  version: string;
  supportedObjectives: string[];
  allowedCapabilities: string[];
  allowedTools: string[];
  allowedDataSources: string[];
  contextPermissions: string[];
  riskPolicy: "read_only_bounded" | "read_and_confirm_mutations";
  approvalPolicy: "confirm_mutations";
  outputSchemaName: string;
  instructions: string;
  limitations: string[];
  executionLimits: {
    dailyRunLimit: number;
    perRunAiLimit: number;
    maxSteps: number;
    maxRetries: number;
    maxReplans: number;
  };
  defaultEnabled: boolean;
}

const SHARED_EXECUTION_LIMITS = {
  dailyRunLimit: 3,
  perRunAiLimit: 4,
  maxSteps: 5,
  maxRetries: 1,
  maxReplans: 1,
} as const;

export const AGENT_REGISTRY_SPECS: Record<AgentId, AgentDefinitionSpec> = {
  planning_agent: {
    agentId: "planning_agent",
    name: "Agen Perencanaan",
    icon: "calendar",
    description:
      "Menganalisis agenda, tenggat waktu, waktu kosong, dan menyusun prioritas harian atau mingguan tanpa mengubah kalender eksternal.",
    version: "1.0.0",
    supportedObjectives: [
      "personal_planning",
      "schedule_analysis",
      "deadline_triage",
      "action_proposal",
    ],
    allowedCapabilities: [
      "read_projects",
      "read_tasks",
      "read_goals",
      "read_calendar",
      "find_free_windows",
      "read_insights",
      "read_memories",
      "propose_task_changes",
    ],
    allowedTools: [
      "read_projects",
      "read_tasks",
      "read_goals",
      "read_calendar",
      "find_free_calendar_windows",
      "read_insights",
      "read_memories",
      "propose_create_task",
      "propose_update_task_priority",
    ],
    allowedDataSources: ["tasks", "projects", "goals", "google_calendar", "memories_non_sensitive", "intelligence_insights"],
    contextPermissions: ["projects", "tasks", "goals", "google_calendar", "memories_non_sensitive", "intelligence_insights"],
    riskPolicy: "read_and_confirm_mutations",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "PlanningOutput",
    instructions:
      "Susun rencana tindakan, prioritas, usulan jadwal, bukti pendukung, dan kendala yang teridentifikasi dalam Bahasa Indonesia. Jangan mengubah kalender eksternal secara otomatis.",
    limitations: [
      "Hanya membaca agenda Google Calendar yang sudah tersinkron; tidak dapat membuat atau mengubah acara kalender eksternal.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },

  creative_agent: {
    agentId: "creative_agent",
    name: "Agen Kreatif",
    icon: "sparkles",
    description:
      "Mengembangkan ide konten (Instagram Feed, Carousel, Reels, Story), copywriting, headline, creative brief, dan storyboard berbasis konteks tersimpan.",
    version: "1.0.0",
    supportedObjectives: ["creative_ideation", "copywriting", "content_strategy"],
    allowedCapabilities: [
      "read_projects",
      "read_goals",
      "read_memories",
      "search_memories",
    ],
    allowedTools: ["read_projects", "read_goals", "read_memories", "search_memories"],
    allowedDataSources: ["projects", "goals", "memories_non_sensitive"],
    contextPermissions: ["projects", "goals", "memories_non_sensitive"],
    riskPolicy: "read_only_bounded",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "CreativeOutput",
    instructions:
      "Gunakan hanya konteks brand, proyek, dan catatan non-sensitif yang tersedia. Jangan mengarang fakta brand, harga, atau klaim promosi. Jika konteks brand belum ada, nyatakan keterbatasannya. Jangan mengklaim telah menghasilkan file desain, gambar, atau video.",
    limitations: [
      "Tidak membuat file gambar/video dan tidak mempublikasikan konten ke media sosial.",
      "Jika konteks brand belum tersimpan di Proyek atau Ingatan, hasil berupa kerangka konsep dengan catatan keterbatasan.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },

  coding_agent: {
    agentId: "coding_agent",
    name: "Agen Pengembangan",
    icon: "code",
    description:
      "Meninjau proyek pengembangan, aktivitas GitHub read-only (commit, issue, PR), pekerjaan tertunda, dan menyusun technical brief.",
    version: "1.0.0",
    supportedObjectives: ["project_intelligence", "repo_review", "technical_brief"],
    allowedCapabilities: [
      "read_projects",
      "read_tasks",
      "read_github",
      "read_memories",
      "analyze_progress",
    ],
    allowedTools: [
      "read_projects",
      "read_tasks",
      "read_github",
      "read_memories",
      "analyze_project_progress",
    ],
    allowedDataSources: ["projects", "tasks", "github", "memories_non_sensitive"],
    contextPermissions: ["projects", "tasks", "github", "memories_non_sensitive"],
    riskPolicy: "read_only_bounded",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "CodingReviewOutput",
    instructions:
      "Pisahkan temuan aktual dari rekomendasi teknis. Jangan menyatakan telah membaca source code bila hanya metadata repositori/commit/PR yang tersedia. Jangan menjalankan terminal, deployment, atau modifikasi repositori.",
    limitations: [
      "Hanya mengakses metadata GitHub read-only (commit, issue, PR), bukan source code penuh.",
      "Tidak dapat menjalankan terminal, deployment, commit, atau pull request.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },

  research_agent: {
    agentId: "research_agent",
    name: "Agen Riset",
    icon: "search",
    description:
      "Mengumpulkan, membandingkan, dan merangkum referensi yang tersedia di ruang kerja dengan atribusi sumber yang jelas.",
    version: "1.0.0",
    supportedObjectives: ["reference_research", "source_comparison", "knowledge_synthesis"],
    allowedCapabilities: [
      "read_projects",
      "read_memories",
      "search_memories",
      "read_github",
      "read_insights",
    ],
    allowedTools: [
      "read_projects",
      "read_memories",
      "search_memories",
      "read_github",
      "read_insights",
    ],
    allowedDataSources: ["memories_non_sensitive", "projects", "github", "intelligence_insights"],
    contextPermissions: ["memories_non_sensitive", "projects", "github", "intelligence_insights"],
    riskPolicy: "read_only_bounded",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "ResearchOutput",
    instructions:
      "Gunakan hanya sumber dan tools yang benar-benar tersedia. Sertakan atribusi sumber dan waktu pengambilan jika ada. Jangan pernah mengarang URL, kutipan, atau hasil pencarian web. Nyatakan secara eksplisit bahwa pencarian internet belum aktif.",
    limitations: [
      "Pencarian internet eksternal belum aktif pada fase ini; riset hanya menggunakan referensi internal yang tersimpan dan terotorisasi.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },

  analyst_agent: {
    agentId: "analyst_agent",
    name: "Agen Analisis",
    icon: "bar-chart",
    description:
      "Menganalisis penyelesaian tugas, statistik proyek, pola aktivitas, dan pencapaian tujuan secara deterministik terlebih dahulu.",
    version: "1.0.0",
    supportedObjectives: ["productivity_analysis", "task_metrics", "goal_evaluation"],
    allowedCapabilities: [
      "read_projects",
      "read_tasks",
      "read_goals",
      "read_github",
      "analyze_progress",
      "analyze_metrics",
      "read_activity",
    ],
    allowedTools: [
      "read_projects",
      "read_tasks",
      "read_goals",
      "read_github",
      "analyze_project_progress",
      "analyze_task_metrics",
      "read_activity_summary",
    ],
    allowedDataSources: ["tasks", "projects", "goals", "activity_logs", "github"],
    contextPermissions: ["tasks", "projects", "goals", "activity_logs", "github"],
    riskPolicy: "read_only_bounded",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "AnalysisOutput",
    instructions:
      "Utamakan perhitungan deterministik. Cantumkan periode analisis, jumlah data sampel, dan keterbatasan data. Jangan mengarang statistik dan jangan menyimpulkan produktivitas hanya dari jumlah commit atau jumlah aktivitas.",
    limitations: [
      "Statistik bergantung pada data tugas, proyek, tujuan, dan aktivitas yang tercatat di Neon.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },

  memory_agent: {
    agentId: "memory_agent",
    name: "Agen Ingatan",
    icon: "bookmark",
    description:
      "Menemukan kembali catatan, keputusan proyek, mengelompokkan topik, dan mendeteksi potensi duplikasi ingatan tanpa mengubah data tanpa persetujuan.",
    version: "1.0.0",
    supportedObjectives: ["memory_retrieval", "memory_organization", "decision_recall"],
    allowedCapabilities: [
      "read_memories",
      "search_memories",
      "detect_memory_duplicates",
      "read_projects",
      "read_goals",
    ],
    allowedTools: [
      "read_memories",
      "search_memories",
      "detect_memory_duplicates",
      "read_projects",
      "read_goals",
    ],
    allowedDataSources: ["memories_non_sensitive", "projects", "goals"],
    contextPermissions: ["memories_non_sensitive", "projects", "goals"],
    riskPolicy: "read_only_bounded",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "MemoryOutput",
    instructions:
      "Gunakan hanya ingatan non-sensitif yang relevan. Pertahankan sumber dan provenance. Jangan pernah menggabungkan, menghapus, atau mengubah ingatan tanpa persetujuan eksplisit, dan jangan otomatis menyimpan hasil AI sebagai fakta pribadi.",
    limitations: [
      "Ingatan bertanda Sensitif (`isSensitive = true`) dikecualikan secara ketat dari pemrosesan agen dan AI.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },

  jawir_general: {
    agentId: "jawir_general",
    name: "Agen Umum JAWIR",
    icon: "cpu",
    description:
      "Orkestrator umum serbaguna sebagai fallback untuk tinjauan kecerdasan, perencanaan dasar, dan usulan tugas dengan persetujuan pemilik.",
    version: "1.1.0",
    supportedObjectives: [
      "personal_planning",
      "project_intelligence",
      "intelligence_review",
      "action_proposal",
    ],
    allowedCapabilities: [
      "read_projects",
      "read_tasks",
      "read_calendar",
      "read_github",
      "read_memories",
      "read_insights",
      "analyze_progress",
      "propose_task_changes",
    ],
    allowedTools: [
      "read_projects",
      "read_tasks",
      "read_calendar",
      "read_github",
      "read_memories",
      "read_insights",
      "analyze_project_progress",
      "propose_create_task",
      "propose_update_task_priority",
    ],
    allowedDataSources: [
      "projects",
      "tasks",
      "goals",
      "memories_non_sensitive",
      "google_calendar",
      "github",
      "intelligence_insights",
      "activity_logs",
    ],
    contextPermissions: [
      "projects",
      "tasks",
      "goals",
      "memories_non_sensitive",
      "google_calendar",
      "github",
      "intelligence_insights",
      "activity_logs",
    ],
    riskPolicy: "read_and_confirm_mutations",
    approvalPolicy: "confirm_mutations",
    outputSchemaName: "GeneralAgentOutput",
    instructions:
      "Tangani tujuan lintas domain secara ringkas, faktual, dan patuh pada batas izin serta persetujuan pemilik.",
    limitations: [
      "Mutasi data internal tetap memerlukan persetujuan eksplisit pemilik; tidak ada akses tulis eksternal.",
    ],
    executionLimits: { ...SHARED_EXECUTION_LIMITS },
    defaultEnabled: false,
  },
};

export const JAWIR_GENERAL_AGENT: AgentDefinitionSpec =
  AGENT_REGISTRY_SPECS.jawir_general;

export const AGENT_TOOL_CATALOG: Record<string, AgentToolSpec> = {
  read_projects: {
    toolId: "read_projects",
    description: "Read owner projects and current statuses.",
    requiredPermission: "read_projects",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 3,
    dataScope: "owner_projects",
    sideEffect: "none",
  },
  read_tasks: {
    toolId: "read_tasks",
    description: "Read owner open and completed tasks.",
    requiredPermission: "read_tasks",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 3,
    dataScope: "owner_tasks",
    sideEffect: "none",
  },
  read_goals: {
    toolId: "read_goals",
    description: "Read owner personal goals and deterministic progress.",
    requiredPermission: "read_goals",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_goals",
    sideEffect: "none",
  },
  read_calendar: {
    toolId: "read_calendar",
    description: "Read authorized synced Google Calendar events.",
    requiredPermission: "read_calendar",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_calendar_events",
    sideEffect: "none",
  },
  find_free_calendar_windows: {
    toolId: "find_free_calendar_windows",
    description: "Deterministically detect open focus windows in synced calendar events.",
    requiredPermission: "find_free_windows",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_calendar_events",
    sideEffect: "none",
  },
  read_github: {
    toolId: "read_github",
    description: "Read authorized synced GitHub commits, issues, and PRs.",
    requiredPermission: "read_github",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_github_events",
    sideEffect: "none",
  },
  read_memories: {
    toolId: "read_memories",
    description: "Retrieve non-sensitive personal memories.",
    requiredPermission: "read_memories",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_memories_non_sensitive",
    sideEffect: "none",
  },
  search_memories: {
    toolId: "search_memories",
    description: "Keyword-scoped search across non-sensitive personal memories.",
    requiredPermission: "search_memories",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_memories_non_sensitive",
    sideEffect: "none",
  },
  detect_memory_duplicates: {
    toolId: "detect_memory_duplicates",
    description: "Deterministically identify overlapping or duplicate non-sensitive memory candidates.",
    requiredPermission: "detect_memory_duplicates",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_memories_non_sensitive",
    sideEffect: "none",
  },
  read_insights: {
    toolId: "read_insights",
    description: "Read active Rule Engine intelligence insights.",
    requiredPermission: "read_insights",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_insights",
    sideEffect: "none",
  },
  analyze_project_progress: {
    toolId: "analyze_project_progress",
    description: "Deterministically analyze project task completion & GitHub momentum.",
    requiredPermission: "analyze_progress",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_projects_and_tasks",
    sideEffect: "none",
  },
  analyze_task_metrics: {
    toolId: "analyze_task_metrics",
    description: "Deterministically compute weekly task completion, overdue, and priority statistics.",
    requiredPermission: "analyze_metrics",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_tasks",
    sideEffect: "none",
  },
  read_activity_summary: {
    toolId: "read_activity_summary",
    description: "Read bounded activity log counts and recent workspace events.",
    requiredPermission: "read_activity",
    riskClassification: "read_only",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_activity_logs",
    sideEffect: "none",
  },
  propose_create_task: {
    toolId: "propose_create_task",
    description: "Prepare a confirmation-gated proposal to create a task.",
    requiredPermission: "propose_task_changes",
    riskClassification: "internal_mutation",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_tasks",
    sideEffect: "internal_db_write",
  },
  propose_update_task_priority: {
    toolId: "propose_update_task_priority",
    description: "Prepare a confirmation-gated proposal to prioritize an existing task.",
    requiredPermission: "propose_task_changes",
    riskClassification: "internal_mutation",
    timeoutMs: 5000,
    rateLimitPerRun: 2,
    dataScope: "owner_tasks",
    sideEffect: "internal_db_write",
  },
};

export function isAgentId(value: string): value is AgentId {
  return (AGENT_IDS as readonly string[]).includes(value);
}

export function getAgentSpec(agentId: string): AgentDefinitionSpec {
  return isAgentId(agentId)
    ? AGENT_REGISTRY_SPECS[agentId]
    : AGENT_REGISTRY_SPECS.jawir_general;
}

export function computePlanHash(plan: AgentPlanSpec): string {
  return createHash("sha256")
    .update(JSON.stringify(plan))
    .digest("hex");
}
