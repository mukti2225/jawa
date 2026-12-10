"use client";

import * as React from "react";
import {
  Check,
  Lock,
  Send,
  ShieldCheck,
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
import type { PendingActionData } from "@/db/schema";
import { cn } from "cn";

export interface AssistantMessageView {
  id: string;
  role: string;
  content: string;
  provenance: string;
  toolCalls: string[] | null;
  pendingAction: PendingActionData | null;
  timestamp: string;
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
}

const QUICK_PROMPTS = [
  "What tasks need my attention right now?",
  "Summarize my active projects",
  "Suggest a priority task for today",
] as const;

export function AssistantView({
  conversationId,
  messages,
  quota,
  aiConfig,
  excludedSensitiveCount,
}: AssistantViewProps) {
  const [input, setInput] = React.useState("");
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
    setInput("");
    const result = await sendAssistantCommandAction({ prompt: trimmed });
    setSending(false);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await sendPrompt(input);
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
        meta={`Gemini (${aiConfig.model}) · ${quota.usedToday}/${quota.dailyLimit} today · ${quota.tokensToday} tokens`}
        badge={aiConfig.configured ? "Gemini Connected" : "Key Missing"}
        title="Jarvis"
        description="Contextual command interface with deterministic-first routing, tool calling, and explicit confirmations."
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
              <span>{clearing ? "Clearing..." : "Clear"}</span>
            </Button>
          ) : undefined
        }
      />

      {quota.exhausted && (
        <StatusBanner
          kind="quota-exhausted"
          title={`Daily AI quota reached (${quota.usedToday}/${quota.dailyLimit})`}
          description="New Gemini calls are paused to preserve free-first limits. Non-AI workspace features remain active."
        />
      )}

      {!aiConfig.configured && (
        <StatusBanner
          kind="error"
          title="GEMINI_API_KEY not configured"
          description="Add GEMINI_API_KEY on the server to enable AI responses. Deterministic commands ('quota', 'hi') still work."
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <Lock className="size-3.5 text-lavender" />
          <span>
            {excludedSensitiveCount} sensitive memor
            {excludedSensitiveCount === 1 ? "y" : "ies"} excluded from AI
          </span>
        </span>
        <span className="font-mono text-[11px]">
          Max {aiConfig.maxSteps} tool steps
        </span>
      </div>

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
        aria-label="Conversation history"
        className="space-y-4 border-y border-border py-6"
      >
        {messages.length === 0 ? (
          <EmptyState
            title="Start a focused command"
            description="Ask about your projects, open tasks, or non-sensitive memories. Any suggested mutation requires your explicit confirmation."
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
                    {msg.role === "owner" ? "You" : "Jarvis"}
                  </span>
                  <span className="font-mono">
                    {msg.provenance} · {msg.timestamp}
                  </span>
                </div>

                <p className="whitespace-pre-wrap">{msg.content}</p>

                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Tools: {msg.toolCalls.join(", ")}
                  </p>
                )}

                {msg.pendingAction && (
                  <div className="mt-3 rounded-lg border border-lavender/35 bg-lavender-soft p-3.5">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-lavender" />
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-medium text-foreground">
                          Confirmation required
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
                          Confirm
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
                          Dismiss
                        </Button>
                      </div>
                    ) : (
                      <p className="mt-2.5 font-mono text-[11px] text-foreground">
                        Status:{" "}
                        {msg.pendingAction.status === "confirmed"
                          ? "Confirmed & executed"
                          : "Dismissed"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Command composer */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <label htmlFor="assistant-command" className="sr-only">
          Send a command to Jarvis
        </label>
        <div className="flex gap-2">
          <Input
            id="assistant-command"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
            placeholder="Ask for context or propose an action..."
            className="min-h-11 flex-1 bg-surface"
          />
          <Button
            type="submit"
            disabled={!input.trim() || sending}
            className="min-h-11 shrink-0 gap-1.5 px-4"
          >
            <Send className="size-4" />
            <span className="hidden sm:inline">
              {sending ? "Sending..." : "Send"}
            </span>
          </Button>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          Gemini Free Tier notice: avoid sending secrets; mark private notes as
          Sensitive in Memory.
        </p>
      </form>
    </PageContainer>
  );
}
