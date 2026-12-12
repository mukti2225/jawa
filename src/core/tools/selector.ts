export type ChatToolKey =
  | "listProjects"
  | "listTasks"
  | "searchMemories"
  | "listGitHubRepositories"
  | "getGitHubActivity"
  | "proposeCreateTask"
  | "proposeCompleteTask"
  | "proposeCreateMemory"
  | "listCalendarEvents"
  | "checkCalendarConflicts"
  | "proposeCalendarEvent"
  | "proposeUpdateCalendarEvent"
  | "proposeDeleteCalendarEvent"
  | "proposeCreateReminder"
  | "calculateMath"
  | "calculateDateTime"
  | "getDailyPlan"
  | "getProductivityAnalytics";

export interface ToolSelectionDecision {
  needsTools: boolean;
  selectedChatTools: ChatToolKey[];
  selectedAgentTools: string[];
  reason: string;
}

const SIMPLE_GREETING_RE =
  /^(halo|hai|hi|hello|pagi|siang|sore|malam|terima kasih|makasih|ok|oke|siap)(?:,?\s+(?:jawir|pagi|siang|sore|malam))*[!.?\s]*$/i;

/**
 * Deterministic Intelligent Tool Selection (Minimum Necessary Tool Principle).
 * Avoids sending the entire tool catalog to Gemini on every request,
 * skips tools for trivial greetings, and never exposes Gmail/Drive to model tools.
 */
export function selectToolsForPrompt(input: {
  prompt: string;
  agentAllowedTools?: string[];
}): ToolSelectionDecision {
  const text = input.prompt.trim();
  const lower = text.toLowerCase();

  if (!text || SIMPLE_GREETING_RE.test(text)) {
    return {
      needsTools: false,
      selectedChatTools: [],
      selectedAgentTools: [],
      reason: "Sapaan atau balasan singkat tidak memerlukan pemanggilan tool.",
    };
  }

  const chatTools = new Set<ChatToolKey>();
  const agentTools = new Set<string>();

  if (/\b(proyek|project|seva|milestone|progres|progress)\b/i.test(lower)) {
    chatTools.add("listProjects");
    agentTools.add("read_projects");
    agentTools.add("read_project_detail");
    agentTools.add("analyze_project_progress");
  }

  if (/\b(tugas|task|todo|deadline|terlambat|overdue|prioritas|kerjaan)\b/i.test(lower)) {
    chatTools.add("listTasks");
    agentTools.add("read_tasks");
    agentTools.add("find_overdue_tasks");
    agentTools.add("analyze_task_metrics");
  }

  if (/\b(jadwal|agenda|kalender|calendar|konflik|kosong|meeting|rapat|slot|acara)\b/i.test(lower)) {
    chatTools.add("listCalendarEvents");
    chatTools.add("checkCalendarConflicts");
    agentTools.add("read_calendar");
    agentTools.add("find_free_calendar_windows");
    chatTools.add("calculateDateTime");
    agentTools.add("calculate_datetime");
  }

  if (/\b(github|repo|repositori|commit|pr|pull request|issue|branch|kode|coding)\b/i.test(lower)) {
    chatTools.add("listGitHubRepositories");
    chatTools.add("getGitHubActivity");
    agentTools.add("read_github");
  }

  if (/\b(ingat|ingatan|memory|preferensi|catatan|keputusan|knowledge)\b/i.test(lower)) {
    chatTools.add("searchMemories");
    agentTools.add("read_memories");
    agentTools.add("search_memories");
    agentTools.add("read_knowledge_graph");
    agentTools.add("read_preferences");
  }

  if (/\b(target|goal|tujuan|capaian)\b/i.test(lower)) {
    agentTools.add("read_goals");
  }

  if (/\b(hitung|persen|persentase|rata-rata|jumlah|selisih|rasio|pertumbuhan|kalkulasi|\d+\s*[+\-*/]\s*\d+)\b/i.test(lower)) {
    chatTools.add("calculateMath");
    agentTools.add("calculate_math");
  }

  if (/\b(tanggal|hari|jam|durasi|wib|timezone|zona waktu|minggu|bulan)\b/i.test(lower)) {
    chatTools.add("calculateDateTime");
    agentTools.add("calculate_datetime");
  }

  if (/\b(dokumen|pdf|docx|xlsx|spreadsheet|lampiran|gambar|visual)\b/i.test(lower)) {
    agentTools.add("read_document_summary");
    agentTools.add("read_visual_analysis");
  }

  if (/https?:\/\/\S+/i.test(text) || /\b(rss|feed|riset|artikel|web)\b/i.test(lower)) {
    agentTools.add("read_public_web");
    agentTools.add("fetch_rss_feed");
    agentTools.add("run_research_synthesis");
  }

  if (/\b(buat tugas|tambah tugas|catat tugas|selesaikan tugas|tutup tugas|simpan ingatan|ingat bahwa|pengingat|reminder)\b/i.test(lower)) {
    chatTools.add("proposeCreateTask");
    chatTools.add("proposeCompleteTask");
    chatTools.add("proposeCreateMemory");
    chatTools.add("proposeCreateReminder");
    agentTools.add("propose_create_task");
    agentTools.add("propose_update_task_status");
    agentTools.add("propose_create_memory");
    agentTools.add("propose_create_reminder");
  }

  if (/\b(produktivitas|produktif|evaluasi|bandingkan|perbandingan|sering tertunda|tertunda|paling banyak|completion|progres minggu|minggu lalu|minggu depan|statistik)\b/i.test(lower)) {
    chatTools.add("getProductivityAnalytics");
    agentTools.add("read_tasks");
    agentTools.add("analyze_task_metrics");
  }

  if (/\b(rencana|plan|planner|dahulukan|prioritas|padat|beban|sesuaikan rencana|atur pekerjaan|waktu kosong|besok)\b/i.test(lower)) {
    chatTools.add("getDailyPlan");
    chatTools.add("listTasks");
    chatTools.add("listCalendarEvents");
    chatTools.add("checkCalendarConflicts");
    agentTools.add("read_tasks");
    agentTools.add("read_calendar");
    agentTools.add("find_free_calendar_windows");
  }

  if (/\b(agenda|meeting|rapat|kalender|calendar|jadwal|acara)\b/i.test(lower) && /\b(buat|buatkan|jadwalkan|tambah|tambahkan|pindahkan|ubah|ganti|geser|hapus|batalkan)\b/i.test(lower)) {
    chatTools.add("listCalendarEvents");
    chatTools.add("checkCalendarConflicts");
    chatTools.add("proposeCalendarEvent");
    chatTools.add("proposeUpdateCalendarEvent");
    chatTools.add("proposeDeleteCalendarEvent");
    chatTools.add("calculateDateTime");
  }

  if (chatTools.size === 0 && agentTools.size === 0) {
    // Minimal safe fallback for ambiguous workspace questions
    chatTools.add("listProjects");
    chatTools.add("listTasks");
    agentTools.add("read_projects");
    agentTools.add("read_tasks");
  }

  const allowedSet = input.agentAllowedTools ? new Set(input.agentAllowedTools) : null;
  const filteredAgentTools = allowedSet
    ? Array.from(agentTools).filter((id) => allowedSet.has(id))
    : Array.from(agentTools);

  return {
    needsTools: chatTools.size > 0 || filteredAgentTools.length > 0,
    selectedChatTools: Array.from(chatTools),
    selectedAgentTools: filteredAgentTools,
    reason: `Memilih ${chatTools.size} tool chat & ${filteredAgentTools.length} tool agen yang relevan.`,
  };
}
