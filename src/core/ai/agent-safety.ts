import { createHash, timingSafeEqual } from "node:crypto";

export type ToolRiskLevel =
  | "read_only"
  | "internal_mutation"
  | "prohibited_external_write";

export interface ToolCapabilityPolicy {
  name: string;
  risk: ToolRiskLevel;
  requiresApproval: boolean;
  allowed: boolean;
  description: string;
}

const TOOL_CAPABILITY_REGISTRY: Record<string, ToolCapabilityPolicy> = {
  listProjects: {
    name: "listProjects",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Read owner projects",
  },
  listTasks: {
    name: "listTasks",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Read owner tasks",
  },
  searchMemories: {
    name: "searchMemories",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Search non-sensitive owner memories",
  },
  listGitHubRepositories: {
    name: "listGitHubRepositories",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Read selected GitHub repositories",
  },
  getGitHubActivity: {
    name: "getGitHubActivity",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Read synced GitHub activity",
  },
  get_unread_email_count: {
    name: "get_unread_email_count",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Local unread Gmail count (AI-excluded by default)",
  },
  get_recent_email_metadata: {
    name: "get_recent_email_metadata",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Local Gmail metadata (AI-excluded by default)",
  },
  get_important_emails: {
    name: "get_important_emails",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Local important Gmail metadata (AI-excluded by default)",
  },
  search_email_metadata: {
    name: "search_email_metadata",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Local Gmail search (AI-excluded by default)",
  },
  get_recent_drive_files: {
    name: "get_recent_drive_files",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Local Drive metadata (AI-excluded by default)",
  },
  search_drive_files: {
    name: "search_drive_files",
    risk: "read_only",
    requiresApproval: false,
    allowed: true,
    description: "Local Drive search (AI-excluded by default)",
  },
  proposeCreateTask: {
    name: "proposeCreateTask",
    risk: "internal_mutation",
    requiresApproval: true,
    allowed: true,
    description: "Propose creating a task (requires owner confirmation)",
  },
  proposeCompleteTask: {
    name: "proposeCompleteTask",
    risk: "internal_mutation",
    requiresApproval: true,
    allowed: true,
    description: "Propose completing a task (requires owner confirmation)",
  },
  proposeCreateMemory: {
    name: "proposeCreateMemory",
    risk: "internal_mutation",
    requiresApproval: true,
    allowed: true,
    description: "Propose saving a memory (requires owner confirmation)",
  },
};

/**
 * Default-deny capability check for Phase 08 Agent Safety.
 * Unknown tools and external write tools are rejected.
 */
export function evaluateToolCapability(toolName: string): ToolCapabilityPolicy {
  const entry = TOOL_CAPABILITY_REGISTRY[toolName];
  if (!entry) {
    return {
      name: toolName,
      risk: "prohibited_external_write",
      requiresApproval: true,
      allowed: false,
      description: "Denied by default-deny policy (unknown tool).",
    };
  }
  return entry;
}

const INJECTION_DIRECTIVE_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /system\s*prompt/gi,
  /you\s+are\s+now\s+/gi,
  /<\s*\/?\s*(system|assistant|instruction|tool_call)\s*>/gi,
];

/**
 * Strips common prompt-injection control sequences and wraps external/stored
 * data in explicit untrusted markers before sending to an LLM.
 */
export function frameUntrustedData(
  sourceLabel: string,
  rawText: string,
  maxLength = 600
): string {
  let cleaned = rawText.replace(/\0/g, "").slice(0, maxLength);
  for (const pattern of INJECTION_DIRECTIVE_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[redacted-directive]");
  }
  return `<untrusted_data source="${sourceLabel.replace(/"/g, "")}">\n${cleaned}\n</untrusted_data>`;
}

export function computeActionApprovalDigest(
  params: Record<string, unknown>
): string {
  const canonical = JSON.stringify(params, Object.keys(params).sort());
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Verifies an owner's confirmation against exact parameters, expiration, and replay status.
 */
export function verifyApprovalBinding(input: {
  expectedParams: Record<string, unknown>;
  providedDigest: string;
  status: string;
  expiresAt?: Date | null;
  now?: Date;
}): { ok: true } | { ok: false; reason: string } {
  if (input.status !== "pending") {
    return {
      ok: false,
      reason: `Replay blocked: proposal is already ${input.status}.`,
    };
  }

  const now = input.now ?? new Date();
  if (input.expiresAt && input.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, reason: "Approval expired." };
  }

  const expectedDigest = computeActionApprovalDigest(input.expectedParams);
  const a = Buffer.from(expectedDigest, "utf8");
  const b = Buffer.from(input.providedDigest, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "Approval parameter digest mismatch." };
  }

  return { ok: true };
}

export interface AgentExecutionBudget {
  maxToolSteps: number;
  maxOutputTokens: number;
  timeoutMs: number;
}

export const DEFAULT_AGENT_EXECUTION_BUDGET: AgentExecutionBudget = {
  maxToolSteps: 3,
  maxOutputTokens: 512,
  timeoutMs: 15_000,
};
