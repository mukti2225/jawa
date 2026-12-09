export type ProvenanceType = "fact" | "inference" | "suggestion";

export type ActivityCategory = "automation" | "update" | "alert" | "error";

export type ActivityEngine = "Rule Engine" | "Calendar Sync" | "GitHub Sync" | "AI Draft" | "Manual";

export interface BriefingSignal {
  id: string;
  text: string;
  kind: ProvenanceType;
  source: string;
}

export interface DailyBriefing {
  periodLabel: string;
  generatedAt: string;
  timezone: string;
  mode: "Template Fallback" | "AI Summary (Mock)";
  headline: string;
  summary: string;
  signals: BriefingSignal[];
}

export interface AttentionItem {
  id: string;
  title: string;
  reason: string;
  dueLabel: string;
  severity: "urgent" | "warning" | "info";
  source: string;
  href: string;
}

export interface PriorityItem {
  id: string;
  title: string;
  project: string;
  dueLabel: string;
  kind: ProvenanceType;
  completed: boolean;
}

export interface ActivityEvent {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  category: ActivityCategory;
  engine: ActivityEngine;
  aiCallsUsed: number;
  status: "ok" | "warning" | "failed";
}

export interface MemoryItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  source: "Quick Capture" | "Meeting Note" | "Project Context" | "Manual";
  createdAt: string;
  project?: string;
}

export interface ProjectTask {
  id: string;
  title: string;
  dueLabel: string;
  threshold?: "Today" | "H-1" | "Upcoming";
  completed: boolean;
}

export interface ProjectItem {
  id: string;
  name: string;
  summary: string;
  status: "Active" | "Monitoring" | "Paused";
  lastActivity: string;
  sourceNote: string;
  tasks: ProjectTask[];
}

export interface AssistantMessage {
  id: string;
  role: "owner" | "jarvis";
  content: string;
  timestamp: string;
  provenance?: ProvenanceType;
  requiresConfirmation?: {
    actionLabel: string;
    target: string;
    impact: string;
    status: "pending" | "confirmed" | "dismissed";
  };
}

export interface IntegrationPreview {
  id: string;
  name: string;
  scope: string;
  status: "Mock Connected" | "Not Connected";
  lastSync: string;
}

export const OWNER_PROFILE = {
  name: "Alex",
  timezone: "Asia/Jakarta (WIB)",
  dateLabel: "Thursday, 10 Dec 2026",
  greeting: "Good morning",
  syncStatus: "Preview data · Last mock sync 07:00 WIB",
} as const;

export const MOCK_DAILY_BRIEFING: DailyBriefing = {
  periodLabel: "Morning Briefing",
  generatedAt: "07:00 WIB",
  timezone: "Asia/Jakarta",
  mode: "AI Summary (Mock)",
  headline: "Two deadlines need focus before 17:00 WIB; calendar is clear after 14:00.",
  summary:
    "Your H-1 deadline rule flagged the Q4 client architecture review for tomorrow morning, and one personal project milestone is due today. Deep work window is open from 14:00 to 17:30 WIB.",
  signals: [
    {
      id: "sig-1",
      text: "2 calendar events scheduled between 10:00 and 13:30 WIB.",
      kind: "fact",
      source: "Google Calendar (Mock)",
    },
    {
      id: "sig-2",
      text: "JARVIS UI Foundation has 3 remaining tasks before Phase 02 wrap-up.",
      kind: "fact",
      source: "Projects",
    },
    {
      id: "sig-3",
      text: "Best uninterrupted block for implementation is 14:00–17:30 WIB.",
      kind: "inference",
      source: "Schedule Analysis",
    },
  ],
};

export const MOCK_ATTENTION_ITEMS: AttentionItem[] = [
  {
    id: "att-1",
    title: "Finalize API contract review",
    reason: "H-1 deadline rule triggered — due tomorrow at 10:00 WIB",
    dueLabel: "H-1",
    severity: "urgent",
    source: "Rule Engine",
    href: "/projects",
  },
  {
    id: "att-2",
    title: "Confirm Phase 02 responsive QA checklist",
    reason: "Due today · 5 viewport widths to verify",
    dueLabel: "Today",
    severity: "warning",
    source: "Projects",
    href: "/projects",
  },
  {
    id: "att-3",
    title: "Pending action confirmation in Jarvis",
    reason: "Draft follow-up note ready for review before saving",
    dueLabel: "Review",
    severity: "info",
    source: "Jarvis",
    href: "/assistant",
  },
];

export const MOCK_PRIORITIES: PriorityItem[] = [
  {
    id: "pri-1",
    title: "Complete responsive shell and light/dark token audit",
    project: "JARVIS Personal System",
    dueLabel: "Today · 16:00",
    kind: "fact",
    completed: false,
  },
  {
    id: "pri-2",
    title: "Review Q4 API contract comments before sync",
    project: "Client Architecture",
    dueLabel: "Tomorrow · 10:00",
    kind: "suggestion",
    completed: false,
  },
  {
    id: "pri-3",
    title: "Consolidate Supabase RLS notes into Memory",
    project: "JARVIS Personal System",
    dueLabel: "Fri · 18:00",
    kind: "suggestion",
    completed: true,
  },
];

export const MOCK_ACTIVITIES: ActivityEvent[] = [
  {
    id: "act-1",
    title: "Morning briefing generated",
    detail: "Compiled 2 calendar events and 3 active tasks into a concise summary.",
    timestamp: "07:00 WIB",
    category: "automation",
    engine: "AI Draft",
    aiCallsUsed: 1,
    status: "ok",
  },
  {
    id: "act-2",
    title: "H-1 deadline alert created",
    detail: "Matched task 'Finalize API contract review' against 24-hour threshold.",
    timestamp: "07:00 WIB",
    category: "alert",
    engine: "Rule Engine",
    aiCallsUsed: 0,
    status: "ok",
  },
  {
    id: "act-3",
    title: "Calendar events synchronized",
    detail: "Read-only sync fetched 2 upcoming events for today. No duplicates found.",
    timestamp: "06:45 WIB",
    category: "update",
    engine: "Calendar Sync",
    aiCallsUsed: 0,
    status: "ok",
  },
  {
    id: "act-4",
    title: "GitHub commit timeline updated",
    detail: "Recorded 2 commits on jarvis/main without invoking AI.",
    timestamp: "Yesterday · 22:14",
    category: "update",
    engine: "GitHub Sync",
    aiCallsUsed: 0,
    status: "ok",
  },
  {
    id: "act-5",
    title: "Evening recap skipped — quota guard test",
    detail: "Simulated fallback to deterministic template when daily limit is reached.",
    timestamp: "Yesterday · 21:00",
    category: "error",
    engine: "Rule Engine",
    aiCallsUsed: 0,
    status: "warning",
  },
  {
    id: "act-6",
    title: "Quick capture saved to Memory",
    detail: "Added note on single-owner RLS testing strategy.",
    timestamp: "Yesterday · 15:30",
    category: "update",
    engine: "Manual",
    aiCallsUsed: 0,
    status: "ok",
  },
];

export const MOCK_MEMORIES: MemoryItem[] = [
  {
    id: "mem-1",
    title: "RLS testing checklist for single-owner tables",
    content:
      "Before shipping any Supabase table, verify three cases: owner read/write succeeds, anonymous access is denied, and a second authenticated test user receives zero rows.",
    tags: ["security", "supabase", "rls"],
    source: "Project Context",
    createdAt: "Yesterday · 15:30 WIB",
    project: "JARVIS Personal System",
  },
  {
    id: "mem-2",
    title: "Free-first AI budget discipline",
    content:
      "Keep deterministic rules for deadlines, sync deduplication, and CRUD. Reserve the 20 daily AI requests for morning briefing, evening recap, and concise contextual commands.",
    tags: ["architecture", "free-first"],
    source: "Quick Capture",
    createdAt: "08 Dec · 11:20 WIB",
    project: "JARVIS Personal System",
  },
  {
    id: "mem-3",
    title: "Client API pagination decision",
    content:
      "Agreed to use cursor-based pagination for the activity feed endpoint to avoid offset drift during scheduled syncs.",
    tags: ["api", "client"],
    source: "Meeting Note",
    createdAt: "07 Dec · 14:15 WIB",
    project: "Client Architecture",
  },
  {
    id: "mem-4",
    title: "Mobile ergonomics reminder",
    content:
      "Test every screen at 360px and 390px. Keep primary actions reachable by thumb and ensure minimum 44x44px hit areas.",
    tags: ["design", "mobile"],
    source: "Quick Capture",
    createdAt: "06 Dec · 09:40 WIB",
    project: "JARVIS Personal System",
  },
];

export const MOCK_PROJECTS: ProjectItem[] = [
  {
    id: "proj-1",
    name: "JARVIS Personal System",
    summary: "Single-user mobile-first personal intelligence PWA.",
    status: "Active",
    lastActivity: "Updated 2 hours ago",
    sourceNote: "Local workspace · Mock",
    tasks: [
      {
        id: "t-1",
        title: "Build responsive shell with desktop sidebar and mobile bottom nav",
        dueLabel: "Today",
        threshold: "Today",
        completed: true,
      },
      {
        id: "t-2",
        title: "Verify dark and light mode contrast across all 6 screens",
        dueLabel: "Today · 16:00",
        threshold: "Today",
        completed: false,
      },
      {
        id: "t-3",
        title: "Confirm Phase 02 responsive QA checklist (360–1440px)",
        dueLabel: "Today · 18:00",
        threshold: "Today",
        completed: false,
      },
    ],
  },
  {
    id: "proj-2",
    name: "Client Architecture",
    summary: "Q4 backend review, API contracts, and reliability audit.",
    status: "Active",
    lastActivity: "Updated yesterday",
    sourceNote: "Calendar + Notes · Mock",
    tasks: [
      {
        id: "t-4",
        title: "Finalize API contract review",
        dueLabel: "Tomorrow · 10:00",
        threshold: "H-1",
        completed: false,
      },
      {
        id: "t-5",
        title: "Share cursor pagination notes",
        dueLabel: "Fri · 14:00",
        threshold: "Upcoming",
        completed: false,
      },
    ],
  },
  {
    id: "proj-3",
    name: "Personal Admin & Finance",
    summary: "Recurring monthly bills, tax documents, and renewals.",
    status: "Monitoring",
    lastActivity: "Updated 4 days ago",
    sourceNote: "Manual · Mock",
    tasks: [
      {
        id: "t-6",
        title: "Archive November utility receipts",
        dueLabel: "15 Dec",
        threshold: "Upcoming",
        completed: true,
      },
    ],
  },
];

export const MOCK_ASSISTANT_MESSAGES: AssistantMessage[] = [
  {
    id: "msg-1",
    role: "owner",
    content: "What needs my attention before tonight?",
    timestamp: "08:12 WIB",
  },
  {
    id: "msg-2",
    role: "jarvis",
    content:
      "Two items stand out from your current mock workspace: 'Finalize API contract review' is flagged H-1 for tomorrow at 10:00 WIB, and the Phase 02 responsive QA checklist is due today. Your afternoon is open after 14:00 WIB.",
    timestamp: "08:12 WIB",
    provenance: "inference",
    requiresConfirmation: {
      actionLabel: "Pin API contract review to top of Today's Priorities",
      target: "Local Mock Priorities",
      impact: "No external data will be modified. Preview confirmation flow only.",
      status: "pending",
    },
  },
];

export const MOCK_QUOTA = {
  usedToday: 6,
  dailyLimit: 20,
  maxStepsPerTask: 3,
  provider: "Not connected (Phase 04)",
  fallbackMode: "Deterministic template active",
} as const;

export const MOCK_INTEGRATIONS: IntegrationPreview[] = [
  {
    id: "int-calendar",
    name: "Google Calendar",
    scope: "Read-only events (Planned Phase 05)",
    status: "Mock Connected",
    lastSync: "06:45 WIB (Mock)",
  },
  {
    id: "int-github",
    name: "GitHub",
    scope: "Read-only commits & PRs (Planned Phase 05)",
    status: "Not Connected",
    lastSync: "Not configured",
  },
];
