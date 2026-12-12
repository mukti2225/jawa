"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  BarChart3,
  Bookmark,
  Calendar,
  Check,
  Code2,
  Copy,
  Cpu,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { MarkdownContent } from "@/components/shared/markdown-content";
import { StatusBanner } from "@/components/shared/status-banner";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  clearAssistantHistoryAction,
  createNewConversationAction,
  resolveAssistantAction,
  sendAssistantCommandAction,
  submitResponseFeedbackAction,
} from "@/lib/workspace/ai-actions";
import { createMemoryAction } from "@/lib/workspace/actions";
import {
  speakWithBrowserSynthesis,
  stopBrowserSpeech,
} from "@/core/voice/client";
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
  projects?: Array<{ id: string; name: string; status: string }>;
  initialProjectId?: string | null;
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

export function AssistantView({
  conversationId,
  messages,
  quota,
  aiConfig,
  agentWorkspace,
  collaborationWorkflows,
  voiceSettings,
  visualHistory,
  existingDocuments,
  projects = [],
  initialProjectId = null,
}: AssistantViewProps) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"chat" | "agent" | "team" | "voice" | "visual">("chat");
  const [composerSending, setComposerSending] = React.useState(false);
  const [composerStatusLabel, setComposerStatusLabel] = React.useState<string | null>(null);
  const [creatingConv, setCreatingConv] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [speakingId, setSpeakingId] = React.useState<string | null>(null);
  const [savedId, setSavedId] = React.useState<string | null>(null);
  const [feedbackSentId, setFeedbackSentId] = React.useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = React.useState(false);
  const [keyboardOpen, setKeyboardOpen] = React.useState(false);
  const scrollContainerRef = React.useRef<HTMLElement | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = React.useRef(messages.length);

  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleResize = () => {
      const activeTag = document.activeElement?.tagName;
      const isTextInput =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        (document.activeElement as HTMLElement | null)?.isContentEditable ===
          true;
      setKeyboardOpen(isTextInput && window.innerHeight - vv.height > 150);
    };
    vv.addEventListener("resize", handleResize);
    window.addEventListener("focusin", handleResize);
    window.addEventListener("focusout", handleResize);
    return () => {
      vv.removeEventListener("resize", handleResize);
      window.removeEventListener("focusin", handleResize);
      window.removeEventListener("focusout", handleResize);
    };
  }, []);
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
    router.refresh();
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

  const handleNewConversation = async () => {
    if (creatingConv) return;
    setCreatingConv(true);
    const res = await createNewConversationAction();
    setCreatingConv(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setMode("chat");
    router.push(`/assistant?c=${res.data.conversationId}`);
  };

  const handleContainerScroll = React.useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 180);
  }, []);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (messages.length > prevMsgCountRef.current) {
      const distanceFromBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distanceFromBottom < 260) {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const chatQuickPrompts = [
    "Ringkas agendaku hari ini",
    "Apa prioritas tugasku sekarang?",
    "Bantu rapikan ide proyek",
  ];

  return (
    <div
      className={cn(
        "fixed inset-x-0 top-0 bottom-0 z-20 flex flex-col overflow-hidden bg-background md:left-60 lg:left-64",
        keyboardOpen ? "pb-0" : "pb-[env(safe-area-inset-bottom,0px)]"
      )}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-hidden px-4 pt-3 sm:px-6 sm:pt-4">
      {/* Stitch 3-part Conversational Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-border pb-3">
        <div className="flex items-center gap-1.5">
          <Link
            href="/"
            aria-label="Kembali ke Beranda"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle md:hidden"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <Link
            href="/assistant/history"
            aria-label="Riwayat percakapan"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
          >
            <History className="size-4" />
          </Link>
        </div>

        <h1 className="text-base font-semibold tracking-tight text-foreground">
          Obrolan JAWIR
        </h1>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Percakapan baru"
          disabled={creatingConv}
          onClick={handleNewConversation}
          className="size-10 rounded-full border border-border bg-surface text-foreground hover:bg-surface-subtle"
        >
          <SquarePen className="size-4" />
        </Button>
      </header>

      {mode !== "chat" && (
        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMode("chat")}
            className="min-h-11 gap-2 px-2 text-sm font-medium"
          >
            <ArrowLeft className="size-4" />
            <span>Kembali ke Obrolan</span>
          </Button>
          {messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={clearing}
              onClick={handleClear}
              className="min-h-11 gap-1.5 text-xs text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              <span>{clearing ? "Menghapus..." : "Kosongkan"}</span>
            </Button>
          )}
        </div>
      )}

      {quota.exhausted && (
        <StatusBanner
          kind="quota-exhausted"
          title={`Batas penggunaan AI harian tercapai`}
          description="Fitur ruang kerja non-AI tetap dapat digunakan seperti biasa."
        />
      )}

      {!aiConfig.configured && (
        <StatusBanner
          kind="error"
          title="GEMINI_API_KEY belum dikonfigurasi"
          description="Tambahkan GEMINI_API_KEY di server untuk mengaktifkan respons AI."
        />
      )}

      {mode === "visual" ? (
        <div className="min-h-0 flex-1 overflow-y-auto py-4">
          <VisualAnalysisPanel history={visualHistory} />
        </div>
      ) : mode === "voice" ? (
        <div className="min-h-0 flex-1 overflow-y-auto py-4">
          <VoiceModePanel voiceSettings={voiceSettings} />
        </div>
      ) : mode === "team" ? (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto py-4">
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
                    <div className="rounded-lg border border-border bg-background p-3.5">
                      <MarkdownContent content={wf.aggregatedResult} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : mode === "agent" ? (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto py-4">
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
                    <MarkdownContent
                      content={run.outcomeSummary}
                      className="text-sm text-muted-foreground"
                    />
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

      {/* Persistent conversation timeline (only scrollable container) */}
      <section
        ref={scrollContainerRef}
        onScroll={handleContainerScroll}
        aria-label="Percakapan JAWIR"
        className="relative min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain py-4"
      >
        {messages.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center gap-6 py-10 text-center">
            <div className="flex flex-col items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/Icon%20Jawir%20app.png"
                alt="JAWIR"
                className="size-12 rounded-2xl object-contain"
              />
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                Apa yang bisa aku bantu?
              </h2>
            </div>

            <div className="flex w-full max-w-md flex-col gap-2">
              {chatQuickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending || composerSending}
                  onClick={() => sendPrompt(prompt)}
                  className="min-h-11 rounded-xl border border-border bg-surface px-4 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, msgIdx) => {
            const precedingOwner =
              msg.role === "jarvis"
                ? [...messages.slice(0, msgIdx)]
                    .reverse()
                    .find((m) => m.role === "owner")
                : null;

            return (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col gap-1.5",
                  msg.role === "owner" ? "items-end" : "items-start"
                )}
              >
                {msg.role === "owner" ? (
                  <div className="flex items-end justify-end gap-2">
                    <div className="max-w-[78%] rounded-xl bg-primary px-4 py-2.5 text-primary-foreground">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {msg.content}
                      </p>
                    </div>
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                      RM
                    </div>
                  </div>
                ) : (
                  <div className="flex w-full items-start gap-2.5 py-1">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      J
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="rounded-xl border border-border bg-surface p-3.5">
                        <MarkdownContent content={msg.content} />
                      </div>

                    {msg.pendingAction && (
                      <div className="rounded-xl border border-primary/30 bg-lavender-soft p-3.5">
                        <div className="flex items-start gap-2.5">
                          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-medium text-foreground">
                              Menunggu persetujuanmu
                            </p>
                            <p className="text-sm text-foreground/90">
                              {msg.pendingAction.actionLabel}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {msg.pendingAction.target} ·{" "}
                              {msg.pendingAction.impact}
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
                              className="min-h-11 gap-1.5 px-4"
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
                              className="min-h-11 gap-1.5 px-4"
                            >
                              <X className="size-3.5" />
                              Tolak
                            </Button>
                          </div>
                        ) : (
                          <div className="mt-2.5 space-y-1 text-xs">
                            <p className="font-medium text-foreground">
                              {msg.pendingAction.status === "confirmed"
                                ? typeof msg.pendingAction.payload?.__executionSummary === "string"
                                  ? msg.pendingAction.payload.__executionSummary
                                  : "Disetujui & dijalankan"
                                : "Ditolak"}
                            </p>
                            {msg.pendingAction.status === "confirmed" &&
                              typeof msg.pendingAction.payload?.__resourceUrl === "string" && (
                                <a
                                  href={msg.pendingAction.payload.__resourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-block font-medium text-primary underline underline-offset-2"
                                >
                                  Buka di Google Calendar
                                </a>
                              )}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.sourceCitations && msg.sourceCitations.length > 0 && (
                      <details className="text-xs text-muted-foreground">
                        <summary className="cursor-pointer py-1 font-medium hover:text-foreground">
                          Konteks &amp; Sumber ({msg.sourceCitations.length})
                        </summary>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {msg.sourceCitations.map((c, idx) =>
                            c.locator && /^https?:\/\//i.test(c.locator) ? (
                              <a
                                key={idx}
                                href={c.locator}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-8 items-center rounded-md border border-border bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-primary underline underline-offset-2 hover:opacity-80"
                              >
                                {c.label}
                              </a>
                            ) : c.locator && c.locator.startsWith("/") ? (
                              <Link
                                key={idx}
                                href={c.locator}
                                className="inline-flex min-h-8 items-center rounded-md border border-border bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-primary underline underline-offset-2 hover:opacity-80"
                              >
                                {c.label}
                              </Link>
                            ) : (
                              <span
                                key={idx}
                                className="rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-muted-foreground"
                              >
                                {c.label}
                                {c.locator ? ` (${c.locator})` : ""}
                              </span>
                            )
                          )}
                        </div>
                      </details>
                    )}

                    {/* Minimal Response Actions */}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Salin jawaban"
                        title="Salin"
                        onClick={async () => {
                          await navigator.clipboard?.writeText(msg.content);
                          setCopiedId(msg.id);
                          setTimeout(() => setCopiedId(null), 2000);
                        }}
                        className="min-h-10 min-w-10 text-muted-foreground hover:text-foreground"
                      >
                        {copiedId === msg.id ? (
                          <Check className="size-4 text-primary" />
                        ) : (
                          <Copy className="size-4" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={
                          speakingId === msg.id
                            ? "Hentikan suara"
                            : "Bacakan jawaban"
                        }
                        title={
                          speakingId === msg.id ? "Hentikan" : "Bacakan"
                        }
                        onClick={() => {
                          if (speakingId === msg.id) {
                            stopBrowserSpeech();
                            setSpeakingId(null);
                            return;
                          }
                          const ok = speakWithBrowserSynthesis({
                            text: msg.content,
                            settings: voiceSettings,
                            onStart: () => setSpeakingId(msg.id),
                            onEnd: () => setSpeakingId(null),
                            onError: () => setSpeakingId(null),
                          });
                          if (!ok) {
                            setFeedback({
                              type: "error",
                              message:
                                "Fitur suara belum tersedia atau dinonaktifkan di Pengaturan.",
                            });
                          }
                        }}
                        className="min-h-10 min-w-10 text-muted-foreground hover:text-foreground"
                      >
                        {speakingId === msg.id ? (
                          <VolumeX className="size-4 text-primary" />
                        ) : (
                          <Volume2 className="size-4" />
                        )}
                      </Button>

                      {precedingOwner && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Buat ulang jawaban"
                          title="Buat ulang"
                          disabled={sending || composerSending}
                          onClick={() => sendPrompt(precedingOwner.content)}
                          className="min-h-10 min-w-10 text-muted-foreground hover:text-foreground"
                        >
                          <RotateCcw className="size-4" />
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Simpan ke Ingatan"
                        title="Simpan ke Ingatan"
                        onClick={async () => {
                          const res = await createMemoryAction({
                            title:
                              precedingOwner?.content.slice(0, 80) ??
                              "Catatan dari JAWIR",
                            content: msg.content.slice(0, 1500),
                            tags: ["jawir"],
                          });
                          if (res.ok) {
                            setSavedId(msg.id);
                            setTimeout(() => setSavedId(null), 2500);
                          }
                        }}
                        className="min-h-10 min-w-10 text-muted-foreground hover:text-foreground"
                      >
                        {savedId === msg.id ? (
                          <Check className="size-4 text-primary" />
                        ) : (
                          <Bookmark className="size-4" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Jawaban membantu"
                        title="Membantu"
                        onClick={async () => {
                          const res = await submitResponseFeedbackAction({
                            messageId: msg.id,
                            kind: "helpful",
                          });
                          if (res.ok) {
                            setFeedbackSentId(msg.id);
                          }
                        }}
                        className="min-h-10 min-w-10 text-muted-foreground hover:text-foreground"
                      >
                        <ThumbsUp
                          className={cn(
                            "size-4",
                            feedbackSentId === msg.id && "text-primary"
                          )}
                        />
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Kurang relevan atau terlalu panjang"
                        title="Kurang relevan"
                        onClick={async () => {
                          const res = await submitResponseFeedbackAction({
                            messageId: msg.id,
                            kind: "less_relevant",
                          });
                          if (res.ok) {
                            setFeedback({
                              type: "ok",
                              message: res.data.message,
                            });
                          }
                        }}
                        className="min-h-10 min-w-10 text-muted-foreground hover:text-foreground"
                      >
                        <ThumbsDown className="size-4" />
                      </Button>
                    </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        {(composerSending || sending) && (
          <div
            role="status"
            className="flex items-center gap-2 py-2 text-sm text-muted-foreground"
          >
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            <span>{composerStatusLabel ?? "Menyiapkan jawaban..."}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </section>

      {showScrollBottom && (
        <div className="flex shrink-0 justify-center py-1">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Ke pesan terbaru"
            onClick={() =>
              messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
            }
            className="min-h-11 min-w-11 rounded-full border border-border shadow-sm"
          >
            <ArrowDown className="size-4" />
          </Button>
        </div>
      )}

      {/* Standby Unified Multimodal Chat Composer */}
      <div className="shrink-0 bg-background pt-2 pb-2 sm:pb-4">
        <UnifiedComposer
          conversationId={conversationId}
          projects={projects}
          initialProjectId={initialProjectId}
          voiceSettings={voiceSettings}
          existingDocuments={existingDocuments}
          latestAssistantContent={
            [...messages].reverse().find((m) => m.role === "jarvis")?.content
          }
          onSendingChange={(busy, label) => {
            setComposerSending(busy);
            setComposerStatusLabel(label);
          }}
          onSuccessFeedback={(msg) =>
            setFeedback(msg ? { type: "ok", message: msg } : null)
          }
          onErrorFeedback={(msg) =>
            setFeedback(msg ? { type: "error", message: msg } : null)
          }
        />
      </div>
        </>
      )}
      </div>
    </div>
  );
}
