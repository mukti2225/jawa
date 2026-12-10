"use client";

import * as React from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { quickCaptureAction } from "@/lib/workspace/actions";
import { cn } from "cn";

type CaptureKind = "note" | "task" | "idea";

interface QuickCaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialKind?: CaptureKind;
  onCapture?: (entry: { kind: CaptureKind; text: string }) => void;
}

const CAPTURE_KINDS: { value: CaptureKind; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "task", label: "Task" },
  { value: "idea", label: "Idea" },
];

export function QuickCaptureDialog({
  open,
  onOpenChange,
  initialKind,
  onCapture,
}: QuickCaptureDialogProps) {
  const [kindOverride, setKindOverride] = React.useState<CaptureKind | null>(
    null
  );
  const kind: CaptureKind = kindOverride ?? initialKind ?? "note";
  const setKind = (next: CaptureKind) => setKindOverride(next);
  const [text, setText] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setKindOverride(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setPending(true);
    setError(null);
    const result = await quickCaptureAction({ kind, text: trimmed });
    setPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    onCapture?.({ kind, text: trimmed });
    setText("");
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onOpenChange(false);
    }, 550);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Quick Capture</DialogTitle>
          <DialogDescription>
            Save a note, task, or idea directly to your Neon PostgreSQL
            workspace.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex gap-1.5" role="radiogroup" aria-label="Capture type">
            {CAPTURE_KINDS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={kind === option.value}
                onClick={() => setKind(option.value)}
                className={cn(
                  "min-h-11 flex-1 rounded-lg border px-3 text-sm font-medium transition-colors",
                  kind === option.value
                    ? "border-lavender/50 bg-lavender-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quick-capture-input" className="sr-only">
              Capture text
            </label>
            <Input
              id="quick-capture-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                kind === "task"
                  ? "e.g., Review RLS policy before Friday"
                  : kind === "idea"
                    ? "e.g., Add weekly briefing archive view"
                    : "e.g., Meeting note or quick context..."
              }
              className="min-h-11"
              autoFocus
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="sm:justify-between">
            <span className="self-center font-mono text-[11px] text-muted-foreground">
              Persisted · 0 AI calls
            </span>
            <Button
              type="submit"
              disabled={!text.trim() || pending || savedNotice}
              className="min-h-11 gap-2 px-4"
            >
              {savedNotice ? (
                <>
                  <Check className="size-4" />
                  Saved
                </>
              ) : (
                <>
                  <Plus className="size-4" />
                  {pending ? "Saving..." : `Save ${kind}`}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
