/**
 * Pure AI Budget Manager & Model Capability definitions.
 * Zero `@/` imports so unit tests can import directly.
 */

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export const DEFAULT_AI_BUDGET_LIMITS = {
  dailyRequestLimit: 400,
  requestsPerMinute: 12,
  tokensPerMinute: 200_000,
  maxConcurrentRequests: 2,
  maxToolSteps: 5,
  manualChatReserve: 20,
} as const;

export const PROVIDER_QUOTA_ASSUMPTION = {
  provider: "Google Gemini",
  rpd: 500,
  rpm: 15,
  tpm: 250_000,
  resetTimezone: "America/Los_Angeles",
  resetNote:
    "Kuota harian Gemini API direset mengikuti tengah malam Waktu Pasifik (America/Los_Angeles), bukan pergantian hari WIB.",
} as const;

export interface ModelCapabilitySpec {
  modelId: string;
  provider: "gemini";
  supportsToolCalling: boolean;
  supportsStructuredOutput: boolean;
  freeTierEligible: boolean;
}

export const MODEL_CAPABILITY_CATALOG: Record<string, ModelCapabilitySpec> = {
  "gemini-3.5-flash-lite": {
    modelId: "gemini-3.5-flash-lite",
    provider: "gemini",
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    freeTierEligible: true,
  },
  "gemini-2.5-flash": {
    modelId: "gemini-2.5-flash",
    provider: "gemini",
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    freeTierEligible: true,
  },
  "gemini-2.5-flash-lite": {
    modelId: "gemini-2.5-flash-lite",
    provider: "gemini",
    supportsToolCalling: true,
    supportsStructuredOutput: true,
    freeTierEligible: true,
  },
};

export function validateModelCapabilities(modelId: string): {
  valid: boolean;
  spec: ModelCapabilitySpec | null;
  reason: string;
} {
  const spec = MODEL_CAPABILITY_CATALOG[modelId] ?? null;
  if (!spec) {
    return {
      valid: false,
      spec: null,
      reason: `Model "${modelId}" belum terverifikasi di katalog kemampuan JAWIR.`,
    };
  }
  if (!spec.supportsToolCalling || !spec.supportsStructuredOutput) {
    return {
      valid: false,
      spec,
      reason: `Model "${modelId}" tidak memenuhi syarat tool calling & structured output.`,
    };
  }
  return { valid: true, spec, reason: "Model terverifikasi mendukung tool calling dan structured output." };
}

/**
 * Computes the start of the current Gemini API quota day in America/Los_Angeles (PT).
 * Gemini RPD resets at midnight Pacific Time, not midnight Asia/Jakarta.
 */
export function getGeminiProviderResetWindow(now: Date = new Date()): {
  windowStartUtc: Date;
  pacificDateKey: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "America/Los_Angeles",
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const pacificDateKey = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number.parseInt(get("hour"), 10) % 24;
  const minute = Number.parseInt(get("minute"), 10);
  const second = Number.parseInt(get("second"), 10);

  const elapsedMsInPacificDay = ((hour * 60 + minute) * 60 + second) * 1000;
  const windowStartUtc = new Date(
    Math.floor((now.getTime() - elapsedMsInPacificDay) / 1000) * 1000
  );

  return { windowStartUtc, pacificDateKey };
}

export interface BudgetEvaluationInput {
  usedToday: number;
  dailyLimit: number;
  requestsLastMinute: number;
  requestsPerMinuteLimit: number;
  tokensLastMinute: number;
  tokensPerMinuteLimit: number;
  activeConcurrent: number;
  maxConcurrentRequests: number;
  callerMode: "manual" | "scheduled" | "collaboration";
  manualChatReserve: number;
}

export interface BudgetEvaluationResult {
  allowed: boolean;
  code:
    | "ok"
    | "emergency_paused"
    | "daily_limit_reached"
    | "manual_reserve_protected"
    | "rpm_exceeded"
    | "tpm_exceeded"
    | "concurrency_limit";
  reason: string;
  retryAfterMs: number;
}

export function evaluateBudgetDecision(
  input: BudgetEvaluationInput
): BudgetEvaluationResult {
  if (input.dailyLimit <= 0) {
    return {
      allowed: false,
      code: "emergency_paused",
      reason: "Alur kerja AI sedang dijeda darurat (batas harian = 0).",
      retryAfterMs: 0,
    };
  }

  if (input.usedToday >= input.dailyLimit) {
    return {
      allowed: false,
      code: "daily_limit_reached",
      reason: `Batas permintaan AI harian tercapai (${input.usedToday}/${input.dailyLimit}).`,
      retryAfterMs: 0,
    };
  }

  if (input.callerMode === "scheduled") {
    const remainingAfterCall = input.dailyLimit - (input.usedToday + 1);
    if (remainingAfterCall < input.manualChatReserve) {
      return {
        allowed: false,
        code: "manual_reserve_protected",
        reason: `Sisa kuota (${input.dailyLimit - input.usedToday}) dicadangkan untuk interaksi manual pemilik.`,
        retryAfterMs: 0,
      };
    }
  }

  if (input.activeConcurrent >= input.maxConcurrentRequests) {
    return {
      allowed: false,
      code: "concurrency_limit",
      reason: `Batas permintaan AI paralel (${input.maxConcurrentRequests}) sedang penuh.`,
      retryAfterMs: 1500,
    };
  }

  if (input.requestsLastMinute >= input.requestsPerMinuteLimit) {
    return {
      allowed: false,
      code: "rpm_exceeded",
      reason: `Batas RPM (${input.requestsLastMinute}/${input.requestsPerMinuteLimit} per menit) tercapai.`,
      retryAfterMs: 15_000,
    };
  }

  if (input.tokensLastMinute >= input.tokensPerMinuteLimit) {
    return {
      allowed: false,
      code: "tpm_exceeded",
      reason: `Batas TPM (${input.tokensLastMinute}/${input.tokensPerMinuteLimit} token/menit) tercapai.`,
      retryAfterMs: 20_000,
    };
  }

  return {
    allowed: true,
    code: "ok",
    reason: "Anggaran AI tersedia.",
    retryAfterMs: 0,
  };
}

export function isTransientProviderError(error: unknown): {
  transient: boolean;
  status: 429 | 503 | null;
} {
  if (!(error instanceof Error)) return { transient: false, status: null };
  const msg = error.message.toLowerCase();
  if (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota")
  ) {
    return { transient: true, status: 429 };
  }
  if (
    msg.includes("503") ||
    msg.includes("service unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("temporarily unavailable")
  ) {
    return { transient: true, status: 503 };
  }
  return { transient: false, status: null };
}

/**
 * Bounded exponential backoff with jitter for transient 429/503 retries.
 */
export function computeRetryDelayMs(
  attempt: number,
  baseMs = 600,
  maxMs = 5000,
  randomFactor = Math.random()
): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, attempt));
  const jitter = Math.round(exp * 0.25 * randomFactor);
  return Math.min(maxMs, exp + jitter);
}
