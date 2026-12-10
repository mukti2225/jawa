import {
  AGENT_REGISTRY_SPECS,
  isAgentId,
  type AgentId,
} from "./types.ts";
import type { IntentClassification } from "./intent.ts";

export interface AgentRoutingCandidate {
  agentId: string;
  name: string;
  enabled: boolean;
  emergencyPaused: boolean;
  allowedCapabilities: string[];
  allowedTools: string[];
}

export type AgentRoutingResult =
  | {
      ok: true;
      agentId: AgentId;
      agentName: string;
      selectionMode: "auto" | "manual";
      selectionReason: string;
      ambiguous: boolean;
    }
  | {
      ok: false;
      error: string;
    };

const SCENARIO_TO_AGENT: Record<string, AgentId> = {
  personal_planning: "planning_agent",
  action_proposal: "planning_agent",
  creative_ideation: "creative_agent",
  project_intelligence: "coding_agent",
  reference_research: "research_agent",
  productivity_analysis: "analyst_agent",
  memory_retrieval: "memory_agent",
  intelligence_review: "jawir_general",
};

/**
 * Deterministic-first Agent Router.
 * 1. Rejects simple/clarification/unsupported intents before agent execution.
 * 2. Honors manual selection when enabled & permitted.
 * 3. Matches capability & scenario to specialized agents, falling back to jawir_general.
 * Never grants new permissions based on model output.
 */
export function selectAgentForObjective(input: {
  objective: string;
  classification: IntentClassification;
  definitions: AgentRoutingCandidate[];
  manualAgentId?: string | null;
}): AgentRoutingResult {
  const { classification, definitions, manualAgentId } = input;

  if (
    classification.intentType === "unsupported_request" ||
    classification.intentType === "needs_clarification" ||
    classification.intentType === "simple_question"
  ) {
    return { ok: false, error: classification.reason };
  }

  const byId = new Map<string, AgentRoutingCandidate>(
    definitions.map((d) => [d.agentId, d])
  );

  // Manual agent selection path
  if (manualAgentId && manualAgentId !== "auto") {
    if (!isAgentId(manualAgentId)) {
      return { ok: false, error: `Agen tidak dikenal: ${manualAgentId}.` };
    }
    const def = byId.get(manualAgentId);
    const spec = AGENT_REGISTRY_SPECS[manualAgentId];
    if (!def || !def.enabled) {
      return {
        ok: false,
        error: `${spec.name} saat ini nonaktif. Aktifkan di Pengaturan -> Orkestrator Agen terlebih dahulu.`,
      };
    }
    if (def.emergencyPaused) {
      return {
        ok: false,
        error: `${spec.name} sedang dijeda darurat di Pengaturan.`,
      };
    }
    if (
      classification.intentType === "requires_approval" &&
      !def.allowedTools.includes("propose_create_task")
    ) {
      return {
        ok: false,
        error: `${spec.name} bersifat baca-saja dan tidak memiliki izin untuk mengusulkan perubahan tugas. Gunakan Agen Perencanaan atau Agen Umum JAWIR.`,
      };
    }

    return {
      ok: true,
      agentId: manualAgentId,
      agentName: spec.name,
      selectionMode: "manual",
      selectionReason: `Dipilih manual oleh pemilik: ${spec.name} (${classification.reason}).`,
      ambiguous: false,
    };
  }

  // Automatic capability-matched routing
  const preferredId = SCENARIO_TO_AGENT[classification.scenario] ?? "jawir_general";
  const preferredDef = byId.get(preferredId);
  const preferredSpec = AGENT_REGISTRY_SPECS[preferredId];

  if (preferredDef && preferredDef.enabled && !preferredDef.emergencyPaused) {
    return {
      ok: true,
      agentId: preferredId,
      agentName: preferredSpec.name,
      selectionMode: "auto",
      selectionReason: `Dipilih otomatis ke ${preferredSpec.name}: ${classification.reason}`,
      ambiguous: classification.scenario === "intelligence_review",
    };
  }

  // Fallback to JAWIR General Agent if enabled & capable
  const generalDef = byId.get("jawir_general");
  if (generalDef && generalDef.enabled && !generalDef.emergencyPaused) {
    return {
      ok: true,
      agentId: "jawir_general",
      agentName: AGENT_REGISTRY_SPECS.jawir_general.name,
      selectionMode: "auto",
      selectionReason: `${preferredSpec.name} nonaktif; dialihkan ke Agen Umum JAWIR sebagai fallback (${classification.reason}).`,
      ambiguous: false,
    };
  }

  if (preferredDef?.emergencyPaused || generalDef?.emergencyPaused) {
    return {
      ok: false,
      error: "Orkestrator Agen sedang dijeda darurat di Pengaturan.",
    };
  }

  return {
    ok: false,
    error: `${preferredSpec.name} dan Agen Umum JAWIR masih nonaktif. Aktifkan agen yang dibutuhkan di Pengaturan -> Orkestrator Agen.`,
  };
}
