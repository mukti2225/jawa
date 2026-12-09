"use client";

import * as React from "react";
import { Check, Send, ShieldCheck, X } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MOCK_ASSISTANT_MESSAGES,
  MOCK_QUOTA,
  type AssistantMessage,
} from "@/lib/mock-data";
import { cn } from "cn";

const QUICK_PROMPTS = [
  "What needs my attention today?",
  "Summarize my active projects",
  "Check H-1 deadlines",
] as const;

export default function AssistantPage() {
  const [messages, setMessages] = React.useState<AssistantMessage[]>(
    MOCK_ASSISTANT_MESSAGES
  );
  const [input, setInput] = React.useState("");
  const nextIdRef = React.useRef(100);

  const handleConfirmation = (
    messageId: string,
    decision: "confirmed" | "dismissed"
  ) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId && msg.requiresConfirmation
          ? {
              ...msg,
              requiresConfirmation: {
                ...msg.requiresConfirmation,
                status: decision,
              },
            }
          : msg
      )
    );
  };

  const sendCommand = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const ownerId = `owner-${nextIdRef.current++}`;
    const replyId = `jarvis-${nextIdRef.current++}`;

    const ownerMsg: AssistantMessage = {
      id: ownerId,
      role: "owner",
      content: trimmed,
      timestamp: "Just now",
    };

    const mockReply: AssistantMessage = {
      id: replyId,
      role: "jarvis",
      content:
        "Preview response (no AI API connected in Phase 02): Once Phase 04 is implemented, Jarvis will evaluate deterministic rules first and send only concise workspace context within your daily quota.",
      timestamp: "Just now",
      provenance: "suggestion",
    };

    setMessages((prev) => [...prev, ownerMsg, mockReply]);
    setInput("");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    sendCommand(input);
  };

  return (
    <PageContainer size="narrow" className="flex flex-col gap-6">
      <PageHeader
        meta={`Quota preview: ${MOCK_QUOTA.usedToday}/${MOCK_QUOTA.dailyLimit} requests · Max ${MOCK_QUOTA.maxStepsPerTask} steps`}
        badge="Mock Assistant"
        title="Jarvis"
        description="Supporting command interface for contextual questions, suggested actions, and explicit confirmations."
      />

      {/* Quick contextual prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => sendCommand(prompt)}
            className="min-h-11 rounded-lg border border-border bg-surface-subtle px-3 text-left text-xs font-medium text-foreground transition-colors hover:border-lavender/40 hover:bg-surface"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Conversation timeline */}
      <section
        aria-label="Conversation history"
        className="space-y-4 border-y border-border py-6"
      >
        {messages.map((msg) => (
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
                  {msg.provenance ? `${msg.provenance} · ` : ""}
                  {msg.timestamp}
                </span>
              </div>

              <p>{msg.content}</p>

              {/* Explicit owner confirmation panel */}
              {msg.requiresConfirmation && (
                <div className="mt-3 rounded-lg border border-lavender/35 bg-lavender-soft p-3.5">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-lavender" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-medium text-foreground">
                        Confirmation required
                      </p>
                      <p className="text-xs text-foreground/90">
                        {msg.requiresConfirmation.actionLabel}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Target: {msg.requiresConfirmation.target} ·{" "}
                        {msg.requiresConfirmation.impact}
                      </p>
                    </div>
                  </div>

                  {msg.requiresConfirmation.status === "pending" ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleConfirmation(msg.id, "confirmed")}
                        className="min-h-11 gap-1.5 px-3.5"
                      >
                        <Check className="size-3.5" />
                        Confirm (Mock)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleConfirmation(msg.id, "dismissed")}
                        className="min-h-11 gap-1.5 px-3.5"
                      >
                        <X className="size-3.5" />
                        Dismiss
                      </Button>
                    </div>
                  ) : (
                    <p className="mt-2.5 font-mono text-[11px] text-foreground">
                      Status:{" "}
                      {msg.requiresConfirmation.status === "confirmed"
                        ? "Confirmed in local session (mock)"
                        : "Dismissed"}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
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
            placeholder="Ask for context or issue a short command..."
            className="min-h-11 flex-1 bg-surface"
          />
          <Button
            type="submit"
            disabled={!input.trim()}
            className="min-h-11 shrink-0 gap-1.5 px-4"
          >
            <Send className="size-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          AI adapter not connected yet · Responses are deterministic local
          placeholders.
        </p>
      </form>
    </PageContainer>
  );
}
