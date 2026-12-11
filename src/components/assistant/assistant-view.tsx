"use client";

import * as React from "react";
import {
  BarChart3,
  Bookmark,
  Calendar,
  Check,
  Code2,
  Cpu,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBanner } from "@/components/shared/status-banner";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  clearAssistantHistoryAction,
  resolveAssistantAction,
  sendAssistantCommandAction,
} from "@/lib/workspace/ai-actions";
import {
  cancelAgentRunAction,
  resolveAgentApprovalAction,
  startAgentRunAction,
  toggleSpecializedAgentAction,
} from "@/lib/workspace/agent-actions";
import {
  approveCollaborationWorkflowAction,
  createCollaborationWorkflowAction,
  executeCollaborationWorkflowAction,
  updateCollaborationStatusAction,
} from "@/lib/workspace/collaboration-actions";
import type {
  MessageSourceCitationData,
  PendingActionData,
} from "@/db/schema";
import { VoiceModePanel } from "@/components/assistant/voice-mode-panel";
import {
  VisualAnalysisPanel,
  type VisualAnalysisHistoryItem,
} from "@/components/assistant/visual-analysis-panel";
import {
  UnifiedComposer,
  type ExistingDocumentOption,
} from "@/components/assistant/unified-composer";
import type { VoiceSettingsConfig } from "@/core/voice/types";
import { translateStatusId } from "@/lib/i18n/id";
import { cn } from "cn";

export interface AssistantMessageView {
  id: string;
  role: string;
  content: string;
  provenance: string;
  toolCalls: string[] | null;
  pendingAction: PendingActionData | null;
  sourceCitations?: MessageSourceCitationData[];
  timestamp: string;
}

export interface SpecializedAgentView {
  agentId: string;
  name: string;
  icon: "calendar" | "sparkles" | "code" | "search" | "bar-chart" | "bookmark" | "cpu";
  description: string;
  version: string;
  enabled: boolean;
  emergencyPaused: boolean;
  allowedCapabilities: string[];
  allowedTools: string[];
  limitations: string[];
}

export interface AgentRunView {
  id: string;
  agentId: string;
  agentName: string;
  selectionMode: string;
  selectionReason: string | null;
  objective: string;
  intentType: string;
  status: string;
  aiCallsUsed: number;
  stepsExecuted: number;
  outcomeSummary: string | null;
  failureReason: string | null;
  createdAt: string;
  steps: {
    stepIndex: number;
    title: string;
    toolId: string;
    status: string;
    summary: string;
  }[];
  approvals: {
    id: string;
    actionType: string;
    targetResource: string;
    previewSummary: string;
    reason: string;
    expectedSideEffects: string;
    paramsHash: string;
    status: string;
    expiresAt: string;
  }[];
}

export interface CollaborationWorkflowView {
  id: string;
  title: string;
  objective: string;
  scenario: string;
  executionMode: string;
  status: string;
  planApproved: boolean;
  aiCallsUsed: number;
  maxAiBudget: number;
  stepsExecuted: number;
  maxSteps: number;
  aggregatedResult: string | null;
  evaluationSummary: string | null;
  conflictsDetected: string[];
  createdAt: string;
  members: {
    agentId: string;
    agentName: string;
    roleSummary: string;
    allowedTools: string[];
  }[];
  tasks: {
    id: string;
    orderIndex: number;
    assignedAgentId: string;
    agentName: string;
    title: string;
    status: string;
    dependsOnIndices: number[];
    parallelGroup: string | null;
    outputSummary: string | null;
  }[];
  handoffs: {
    id: string;
    fromAgentName: string;
    toAgentName: string;
    relevantOutput: string;
    expectedNextAction: string;
  }[];
}

interface AssistantViewProps {
  conversationId: string;
  messages: AssistantMessageView[];
  quota: {
    usedToday: number;
    dailyLimit: number;
    tokensToday: number;
    exhausted: boolean;
  };
  aiConfig: {
    model: string;
    maxSteps: number;
    configured: boolean;
  };
  excludedSensitiveCount: number;
  agentWorkspace: {
    enabled: boolean;
    emergencyPaused: boolean;
    agentName: string;
    agentVersion: string;
    dailyRunLimit: number;
    perRunAiLimit: number;
    maxSteps: number;
    agents: SpecializedAgentView[];
    runs: AgentRunView[];
  };
  collaborationWorkflows: CollaborationWorkflowView[];
  voiceSettings: VoiceSettingsConfig;
  visualHistory: VisualAnalysisHistoryItem[];
  existingDocuments: ExistingDocumentOption[];
}

const AGENT_ICONS = {
  calendar: Calendar,
  sparkles: Sparkles,
  code: Code2,
  search: Search,
  "bar-chart": BarChart3,
  bookmark: Bookmark,
  cpu: Cpu,
} as const;

const QUICK_PROMPTS = [
  "Tugas apa yang perlu perhatianku sekarang?",
  "Rangkum proyek aktifku",
  "Sarankan tugas prioritas untuk hari ini",
] as const;

export function AssistantView({
  conversationId,
  messages,
  quota,
  aiConfig,
  excludedSensitiveCount,
  agentWorkspace,
  collaborationWorkflows,
  voiceSettings,
  visualHistory,
  existingDocuments,
}: AssistantViewProps) {
  const [mode, setMode] = React.useState<"chat" | "agent" | "team" | "voice" | "visual">("chat");
  const [collabObjective, setCollabObjective] = React.useState("");
  const [collabScenario, setCollabScenario] = React.useState("");
  const [collabExecMode, setCollabExecMode] = React.useState<"sequential" | "parallel_bounded">("sequential");
  const [collabBusy, setCollabBusy] = React.useState(false);
  const [collabNotice, setCollabNotice] = React.useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = React.useState<string>("auto");
  const [showAgentDirectory, setShowAgentDirectory] = React.useState(false);
  const [togglingAgentId, setTogglingAgentId] = React.useState<string | null>(
    null
  );
  const [objective, setObjective] = React.useState("");
  const [startingRun, setStartingRun] = React.useState(false);
  const [agentNotice, setAgentNotice] = React.useState<string | null>(null);
  const [approvalBusyId, setApprovalBusyId] = React.useState<string | null>(
    null
  );
  const [sending, setSending] = React.useState(false);
  const [resolvingId, setResolvingId] = React.useState<string | null>(null);
  const [clearing, setClearing] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const sendPrompt = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setFeedback(null);
    const result = await sendAssistantCommandAction({ prompt: trimmed });
    setSending(false);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    }
  };

  const handleConfirm = async (
    messageId: string,
    decision: "confirmed" | "dismissed"
  ) => {
    setResolvingId(messageId);
    setFeedback(null);
    const result = await resolveAssistantAction({ messageId, decision });
    setResolvingId(null);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }

    setFeedback({ type: "ok", message: result.data.summary });
  };

  const handleClear = async () => {
    setClearing(true);
    setFeedback(null);
    const result = await clearAssistantHistoryAction({ conversationId });
    setClearing(false);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    }
  };

  return (
    <PageContainer size="narrow" className="flex flex-col gap-6">
      <PageHeader
        meta={`Gemini (${aiConfig.model}) · ${quota.usedToday}/${quota.dailyLimit} hari ini · ${quota.tokensToday} token`}
        badge={aiConfig.configured ? "Gemini Terhubung" : "Kunci Belum Ada"}
        title="JAWIR"
        description="Antarmuka perintah kontekstual dengan perutean deterministik lebih dulu, tool calling, dan konfirmasi eksplisit."
        actions={
          messages.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              disabled={clearing}
              onClick={handleClear}
              className="min-h-11 gap-1.5"
            >
              <Trash2 className="size-4" />
              <span>{clearing ? "Menghapus..." : "Hapus Riwayat"}</span>
            </Button>
          ) : undefined
        }
      />

      {quota.exhausted && (
        <StatusBanner
          kind="quota-exhausted"
          title={`Kuota AI harian tercapai (${quota.usedToday}/${quota.dailyLimit})`}
          description="Panggilan Gemini baru dijeda untuk menjaga batas gratis. Fitur ruang kerja non-AI tetap berjalan."
        />
      )}

      {!aiConfig.configured && (
        <StatusBanner
          kind="error"
          title="GEMINI_API_KEY belum dikonfigurasi"
          description="Tambahkan GEMINI_API_KEY di server untuk mengaktifkan respons AI. Perintah deterministik ('kuota', 'halo') tetap berfungsi."
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <Lock className="size-3.5 text-lavender" />
          <span>
            {excludedSensitiveCount} ingatan sensitif &amp; data Gmail/Drive dikecualikan dari AI
          </span>
        </span>
        <div className="flex items-center gap-1" role="tablist" aria-label="Mode ruang kerja">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "chat"}
            onClick={() => setMode("chat")}
            className={cn(
              "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
              mode === "chat"
                ? "border-lavender/50 bg-lavender/15 text-foreground"
                : "border-border bg-surface text-muted-foreground"
            )}
          >
            Obrolan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "agent"}
            onClick={() => setMode("agent")}
            className={cn(
              "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
              mode === "agent"
                ? "border-lavender/50 bg-lavender/15 text-foreground"
                : "border-border bg-surface text-muted-foreground"
            )}
          >
            Mode Agen
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "team"}
            onClick={() => setMode("team")}
            className={cn(
              "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
              mode === "team"
                ? "border-lavender/50 bg-lavender/15 text-foreground"
                : "border-border bg-surface text-muted-foreground"
            )}
          >
            Kolaborasi Tim
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "voice"}
            onClick={() => setMode("voice")}
            className={cn(
              "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
              mode === "voice"
                ? "border-lavender/50 bg-lavender/15 text-foreground"
                : "border-border bg-surface text-muted-foreground"
            )}
          >
            Mode Suara
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "visual"}
            onClick={() => setMode("visual")}
            className={cn(
              "min-h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
              mode === "visual"
                ? "border-lavender/50 bg-lavender/15 text-foreground"
                : "border-border bg-surface text-muted-foreground"
            )}
          >
            Analisis Visual
          </button>
        </div>
      </div>

      {mode === "visual" ? (
        <VisualAnalysisPanel history={visualHistory} />
      ) : mode === "voice" ? (
        <VoiceModePanel voiceSettings={voiceSettings} />
      ) : mode === "team" ? (
        <div className="space-y-5">
          <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Orkestrasi Kolaborasi Multi-Agen (Maks 3 Agen · 2 Paralel)
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                Maks 1 workflow/hari · 6 AI · 10 langkah
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!collabObjective.trim()) return;
                setCollabBusy(true);
                setCollabNotice(null);
                const res = await createCollaborationWorkflowAction({
                  objective: collabObjective,
                  scenarioOverride: collabScenario || undefined,
                  executionModeOverride: collabExecMode,
                });
                setCollabBusy(false);
                if (!res.ok) {
                  setCollabNotice(res.error);
                  return;
                }
                setCollabObjective("");
                setCollabNotice(
                  `Rencana kolaborasi "${res.data.title}" dibuat. Tinjau dan setujui sebelum dijalankan.`
                );
              }}
              className="space-y-2.5"
            >
              <Input
                value={collabObjective}
                onChange={(e) => setCollabObjective(e.target.value)}
                placeholder="cth., Siapkan ide konten kreatif dan kalender produksi minggu ini"
                className="min-h-11 bg-background"
              />
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Skenario kolaborasi"
                  value={collabScenario}
                  onChange={(e) => setCollabScenario(e.target.value)}
                  className="min-h-10 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="">Otomatis (Pencocokan Tim)</option>
                  <option value="creative_collaboration">Kolaborasi Kreatif (Ingatan -&gt; Kreatif -&gt; Perencanaan)</option>
                  <option value="project_collaboration">Kolaborasi Proyek (Pengembangan -&gt; Analisis -&gt; Perencanaan)</option>
                  <option value="research_collaboration">Kolaborasi Riset (Riset -&gt; Analisis)</option>
                  <option value="parallel_collaboration">Kolaborasi Paralel (2 Task Independen)</option>
                </select>
                <select
                  aria-label="Mode eksekusi tim"
                  value={collabExecMode}
                  onChange={(e) =>
                    setCollabExecMode(e.target.value as "sequential" | "parallel_bounded")
                  }
                  className="min-h-10 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="sequential">Berurutan (Default)</option>
                  <option value="parallel_bounded">Paralel Terbatas (Maks 2)</option>
                </select>
                <Button type="submit" disabled={collabBusy} className="min-h-10">
                  {collabBusy ? "Menyusun..." : "Bentuk Tim & Rencana"}
                </Button>
              </div>
            </form>

            {collabNotice && (
              <p className="font-mono text-xs text-lavender">{collabNotice}</p>
            )}
          </div>

          {collaborationWorkflows.length === 0 ? (
            <EmptyState
              title="Belum ada kolaborasi multi-agen"
              description="Bentuk tim di atas untuk menjalankan kolaborasi berurutan atau paralel terbatas antar agen khusus JAWIR."
            />
          ) : (
            <div className="space-y-4">
              {collaborationWorkflows.map((wf) => (
                <div
                  key={wf.id}
                  className="space-y-3 rounded-xl border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-lavender/15 px-2 py-0.5 font-mono text-[10px] uppercase text-lavender">
                        {translateStatusId(wf.status)}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {wf.executionMode === "parallel_bounded" ? "Paralel Terbatas" : "Berurutan"} · {wf.aiCallsUsed}/{wf.maxAiBudget} AI · {wf.stepsExecuted}/{wf.maxSteps} langkah
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {wf.createdAt}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-foreground">{wf.title}</p>

                  {/* Team Members */}
                  <div className="flex flex-wrap gap-1.5">
                    {wf.members.map((m) => (
                      <span
                        key={m.agentId}
                        className="rounded-md border border-border bg-background px-2 py-1 text-[11px] text-foreground"
                      >
                        {m.agentName}: <span className="text-muted-foreground">{m.roleSummary}</span>
                      </span>
                    ))}
                  </div>

                  {/* Controls */}
                  <div className="flex flex-wrap gap-2">
                    {!wf.planApproved && wf.status !== "cancelled" && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={collabBusy}
                          onClick={async () => {
                            setCollabBusy(true);
                            const res = await approveCollaborationWorkflowAction({
                              workflowId: wf.id,
                              approved: true,
                            });
                            setCollabBusy(false);
                            setCollabNotice(res.ok ? "Rencana kolaborasi disetujui." : res.error);
                          }}
                          className="min-h-9 text-xs"
                        >
                          Setujui Rencana
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={collabBusy}
                          onClick={async () => {
                            setCollabBusy(true);
                            await approveCollaborationWorkflowAction({
                              workflowId: wf.id,
                              approved: false,
                            });
                            setCollabBusy(false);
                          }}
                          className="min-h-9 text-xs"
                        >
                          Tolak
                        </Button>
                      </>
                    )}
                    {wf.planApproved &&
                      (wf.status === "draft" || wf.status === "paused") && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={collabBusy}
                          onClick={async () => {
                            setCollabBusy(true);
                            const res = await executeCollaborationWorkflowAction(wf.id);
                            setCollabBusy(false);
                            setCollabNotice(
                              res.ok
                                ? `Kolaborasi selesai (${translateStatusId(res.data.status)}, ${res.data.aiCallsUsed} AI).`
                                : res.error
                            );
                          }}
                          className="min-h-9 text-xs"
                        >
                          {collabBusy ? "Menjalankan..." : wf.status === "paused" ? "Lanjutkan" : "Jalankan Kolaborasi"}
                        </Button>
                      )}
                    {wf.status !== "completed" && wf.status !== "cancelled" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={collabBusy}
                        onClick={async () => {
                          setCollabBusy(true);
                          await updateCollaborationStatusAction({
                            workflowId: wf.id,
                            status: "cancelled",
                          });
                          setCollabBusy(false);
                        }}
                        className="min-h-9 text-xs text-muted-foreground hover:text-destructive"
                      >
                        Batalkan
                      </Button>
                    )}
                  </div>

                  {/* Subtasks */}
                  <ul className="space-y-1 border-t border-border pt-2.5 text-xs">
                    {wf.tasks.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-foreground/90">
                          {t.orderIndex + 1}. {t.title}{" "}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            ({t.agentName}{t.parallelGroup ? ` · ${t.parallelGroup}` : ""})
                          </span>
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {translateStatusId(t.status)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Handoffs */}
                  {wf.handoffs.length > 0 && (
                    <div className="space-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                      <p className="font-mono text-[10px] uppercase tracking-wider">
                        Ringkasan Handoff ({wf.handoffs.length})
                      </p>
                      {wf.handoffs.map((h) => (
                        <p key={h.id}>
                          {h.fromAgentName} -&gt; {h.toAgentName}: {h.expectedNextAction}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Aggregated Result & Evaluation */}
                  {wf.evaluationSummary && (
                    <p className="font-mono text-[11px] text-lavender">
                      {wf.evaluationSummary}
                    </p>
                  )}
                  {wf.aggregatedResult && (
                    <div className="rounded-lg border border-border bg-background p-3 text-xs whitespace-pre-line text-foreground/90">
                      {wf.aggregatedResult}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : mode === "agent" ? (
        <div className="space-y-5">
          {(!agentWorkspace.agents.some((a) => a.enabled && !a.emergencyPaused) ||
            agentWorkspace.emergencyPaused) && (
            <StatusBanner
              kind="offline"
              title={
                agentWorkspace.emergencyPaused
                  ? "Orkestrator Agen dijeda darurat"
                  : "Semua agen nonaktif secara default"
              }
              description="Aktifkan minimal satu agen di bagian Agen JAWIR di bawah atau di Pengaturan -> Orkestrator Agen sebelum menjalankan alur kerja."
            />
          )}

          <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="agent-selector"
                  className="text-xs font-medium text-foreground"
                >
                  Pemilihan Agen:
                </label>
                <select
                  id="agent-selector"
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  className="min-h-9 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="auto">Otomatis (Router Cerdas JAWIR)</option>
                  {agentWorkspace.agents.map((ag) => (
                    <option key={ag.agentId} value={ag.agentId}>
                      {ag.name} {ag.enabled ? "(Aktif)" : "(Nonaktif)"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-muted-foreground">
                  Batas: {agentWorkspace.dailyRunLimit}/hari · {agentWorkspace.perRunAiLimit} AI · {agentWorkspace.maxSteps} langkah
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAgentDirectory((v) => !v)}
                  className="min-h-8 text-xs text-lavender"
                >
                  {showAgentDirectory ? "Tutup Daftar Agen" : "Agen JAWIR (7)"}
                </Button>
              </div>
            </div>

            {showAgentDirectory && (
              <div className="grid gap-2.5 border-t border-border pt-3 sm:grid-cols-2">
                {agentWorkspace.agents.map((ag) => {
                  const Icon = AGENT_ICONS[ag.icon] ?? Cpu;
                  return (
                    <div
                      key={ag.agentId}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-background p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <Icon className="size-3.5 text-lavender" />
                            <span>{ag.name}</span>
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ag.enabled}
                            disabled={togglingAgentId === ag.agentId}
                            onClick={async () => {
                              setTogglingAgentId(ag.agentId);
                              const res = await toggleSpecializedAgentAction({
                                agentId: ag.agentId,
                                enabled: !ag.enabled,
                              });
                              setTogglingAgentId(null);
                              setAgentNotice(
                                res.ok
                                  ? `${ag.name} ${!ag.enabled ? "diaktifkan" : "dinonaktifkan"}.`
                                  : res.error
                              );
                            }}
                            className={cn(
                              "min-h-7 rounded border px-2 font-mono text-[10px]",
                              ag.enabled
                                ? "border-lavender/50 bg-lavender/15 text-foreground"
                                : "border-border bg-surface text-muted-foreground"
                            )}
                          >
                            {ag.enabled ? "Aktif" : "Nonaktif"}
                          </button>
                        </div>
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          {ag.description}
                        </p>
                        <p className="font-mono text-[10px] text-muted-foreground/80">
                          Alat: {ag.allowedTools.join(", ")}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!objective.trim()) return;
                setStartingRun(true);
                setAgentNotice(null);
                const res = await startAgentRunAction({
                  objective,
                  manualAgentId: selectedAgentId === "auto" ? null : selectedAgentId,
                });
                setStartingRun(false);
                if (!res.ok) {
                  setAgentNotice(res.error);
                  return;
                }
                setObjective("");
                setAgentNotice(
                  `Eksekusi agen (${res.data.agentId}): ${translateStatusId(res.data.status)}.`
                );
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <Input
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="cth., Susun prioritas pekerjaan saya untuk besok"
                className="min-h-11 bg-background"
              />
              <Button
                type="submit"
                disabled={
                  startingRun ||
                  agentWorkspace.emergencyPaused ||
                  !agentWorkspace.agents.some((a) => a.enabled && !a.emergencyPaused)
                }
                className="min-h-11 shrink-0"
              >
                {startingRun ? "Berjalan..." : "Jalankan Agen"}
              </Button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {[
                "Susun prioritas pekerjaan saya untuk besok berdasarkan agenda dan tugas yang tersedia",
                "Buatkan lima ide konten Instagram berdasarkan konteks brand yang tersimpan",
                "Tinjau perkembangan proyek dan aktivitas repository yang tersedia",
                "Bandingkan beberapa referensi yang tersedia dan tampilkan sumbernya",
                "Evaluasi penyelesaian tugas dalam satu minggu berdasarkan data aktual",
                "Temukan kembali catatan dan keputusan yang berkaitan dengan proyek tertentu",
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setObjective(preset)}
                  className="min-h-8 rounded-md border border-border bg-background px-2 py-1 text-left text-[11px] text-muted-foreground hover:text-foreground"
                >
                  {preset}
                </button>
              ))}
            </div>

            {agentNotice && (
              <p className="font-mono text-xs text-lavender">{agentNotice}</p>
            )}
          </div>

          {agentWorkspace.runs.length === 0 ? (
            <EmptyState
              title="Belum ada eksekusi agen"
              description="Masukkan tujuan di atas untuk menjalankan alur kerja bertahap yang terukur dan dapat diaudit."
            />
          ) : (
            <div className="space-y-4">
              {agentWorkspace.runs.map((run) => (
                <div
                  key={run.id}
                  className="space-y-3 rounded-xl border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-lavender/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-lavender">
                        {translateStatusId(run.status)}
                      </span>
                      <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-foreground">
                        {run.agentName} ({run.selectionMode === "manual" ? "Manual" : "Otomatis"})
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {run.stepsExecuted} langkah · {run.aiCallsUsed} AI
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {run.createdAt}
                      </span>
                      {(run.status === "running" ||
                        run.status === "awaiting_approval") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => cancelAgentRunAction(run.id)}
                          className="min-h-8 text-xs text-muted-foreground"
                        >
                          Batalkan
                        </Button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-medium text-foreground">
                    {run.objective}
                  </p>
                  {run.selectionReason && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Alasan pemilihan: {run.selectionReason}
                    </p>
                  )}

                  {run.outcomeSummary && (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                      {run.outcomeSummary}
                    </p>
                  )}

                  {run.steps.length > 0 && (
                    <ul className="space-y-1 border-t border-border pt-2.5 text-xs">
                      {run.steps.map((st) => (
                        <li
                          key={st.stepIndex}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-foreground/90">
                            {st.stepIndex + 1}. {st.title}{" "}
                            <span className="font-mono text-[10px] text-muted-foreground">
                              ({st.toolId})
                            </span>
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {translateStatusId(st.status)}
                            {st.summary ? ` · ${st.summary}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {run.approvals
                    .filter((a) => a.status === "pending")
                    .map((app) => (
                      <div
                        key={app.id}
                        className="space-y-2 rounded-lg border border-lavender/30 bg-lavender/5 p-3"
                      >
                        <p className="font-mono text-[10px] uppercase tracking-wider text-lavender">
                          Menunggu Persetujuan · Kedaluwarsa {app.expiresAt}
                        </p>
                        <p className="text-xs font-medium text-foreground">
                          {app.previewSummary}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {app.expectedSideEffects}
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={approvalBusyId === app.id}
                            onClick={async () => {
                              setApprovalBusyId(app.id);
                              const res = await resolveAgentApprovalAction({
                                approvalId: app.id,
                                decision: "approved",
                                expectedParamsHash: app.paramsHash,
                              });
                              setApprovalBusyId(null);
                              setAgentNotice(
                                res.ok ? res.data.summary : res.error
                              );
                            }}
                            className="min-h-9 text-xs"
                          >
                            Setujui
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={approvalBusyId === app.id}
                            onClick={async () => {
                              setApprovalBusyId(app.id);
                              const res = await resolveAgentApprovalAction({
                                approvalId: app.id,
                                decision: "rejected",
                                expectedParamsHash: app.paramsHash,
                              });
                              setApprovalBusyId(null);
                              setAgentNotice(
                                res.ok ? res.data.summary : res.error
                              );
                            }}
                            className="min-h-9 text-xs"
                          >
                            Tolak
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "rounded-lg border px-3.5 py-2.5 font-mono text-xs",
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-lavender/40 bg-lavender-soft text-foreground"
          )}
        >
          {feedback.message}
        </div>
      )}

      {/* Quick contextual prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => sendPrompt(prompt)}
            className="min-h-11 rounded-lg border border-border bg-surface-subtle px-3 text-left text-xs font-medium text-foreground transition-colors hover:border-lavender/40 hover:bg-surface disabled:opacity-60"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Persistent conversation timeline */}
      <section
        aria-label="Riwayat percakapan"
        className="space-y-4 border-y border-border py-6"
      >
        {messages.length === 0 ? (
          <EmptyState
            title="Mulai perintah terarah"
            description="Tanyakan tentang proyek, tugas terbuka, atau ingatan non-sensitif. Setiap perubahan data tetap memerlukan persetujuanmu."
          />
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col gap-2",
                msg.role === "owner" ? "items-end" : "items-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[92%] space-y-2 rounded-xl border px-4 py-3.5 text-sm leading-relaxed sm:max-w-[85%]",
                  msg.role === "owner"
                    ? "border-border bg-surface-subtle text-foreground"
                    : "border-border bg-surface text-foreground"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
                  <span className="font-mono font-medium uppercase">
                    {msg.role === "owner" ? "Kamu" : "JAWIR"}
                  </span>
                  <span className="font-mono">
                    {msg.provenance} · {msg.timestamp}
                  </span>
                </div>

                <p className="whitespace-pre-wrap">{msg.content}</p>

                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Alat: {msg.toolCalls.join(", ")}
                  </p>
                )}

                {msg.sourceCitations && msg.sourceCitations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.sourceCitations.map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-border/70 bg-background/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                      >
                        Sumber: {c.label}
                        {c.locator ? ` (${c.locator})` : ""}
                      </span>
                    ))}
                  </div>
                )}

                {msg.pendingAction && (
                  <div className="mt-3 rounded-lg border border-lavender/35 bg-lavender-soft p-3.5">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-lavender" />
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-medium text-foreground">
                          Konfirmasi diperlukan
                        </p>
                        <p className="text-xs text-foreground/90">
                          {msg.pendingAction.actionLabel}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {msg.pendingAction.target} · {msg.pendingAction.impact}
                        </p>
                      </div>
                    </div>

                    {msg.pendingAction.status === "pending" ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={resolvingId === msg.id}
                          onClick={() => handleConfirm(msg.id, "confirmed")}
                          className="min-h-11 gap-1.5 px-3.5"
                        >
                          <Check className="size-3.5" />
                          Setujui
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={resolvingId === msg.id}
                          onClick={() => handleConfirm(msg.id, "dismissed")}
                          className="min-h-11 gap-1.5 px-3.5"
                        >
                          <X className="size-3.5" />
                          Tolak
                        </Button>
                      </div>
                    ) : (
                      <p className="mt-2.5 font-mono text-[11px] text-foreground">
                        Status:{" "}
                        {msg.pendingAction.status === "confirmed"
                          ? "Disetujui & dijalankan"
                          : "Ditolak"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Unified Multimodal Command Composer */}
      <div className="space-y-2">
        <UnifiedComposer
          voiceSettings={voiceSettings}
          existingDocuments={existingDocuments}
          latestAssistantContent={
            [...messages].reverse().find((m) => m.role === "jarvis")?.content
          }
          onSuccessFeedback={(msg) => setFeedback({ type: "ok", message: msg })}
          onErrorFeedback={(msg) =>
            setFeedback(msg ? { type: "error", message: msg } : null)
          }
        />
        <p className="font-mono text-[11px] text-muted-foreground">
          Catatan Gemini Free Tier: hindari mengirim rahasia; tandai catatan
          pribadi sebagai Sensitif di Ingatan. Gambar & audio mentah tidak disimpan permanen.
        </p>
      </div>
        </>
      )}
    </PageContainer>
  );
}
