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
import { cn } from "cn";

type CaptureKind = "note" | "task" | "idea";

interface QuickCaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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
  onCapture,
}: QuickCaptureDialogProps) {
  const [kind, setKind] = React.useState<CaptureKind>("note");
  const [text, setText] = React.useState("");
  const [savedNotice, setSavedNotice] = React.useState(false);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onCapture?.({ kind, text: trimmed });
    setText("");
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onOpenChange(false);
    }, 650);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Quick Capture</DialogTitle>
          <DialogDescription>
            Capture a note, task, or idea in seconds. Stored in local session
            state only (mock preview).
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

          <DialogFooter className="sm:justify-between">
            <span className="self-center font-mono text-[11px] text-muted-foreground">
              Mock session · 0 AI calls
            </span>
            <Button
              type="submit"
              disabled={!text.trim() || savedNotice}
              className="min-h-11 gap-2 px-4"
            >
              {savedNotice ? (
                <>
                  <Check className="size-4" />
                  Captured
                </>
              ) : (
                <>
                  <Plus className="size-4" />
                  Save {kind}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
