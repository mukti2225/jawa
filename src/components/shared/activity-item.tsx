import { cn } from "cn";

export interface ActivityItemData {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  engine: string;
  aiCallsUsed: number;
  status: string;
}

interface ActivityItemProps {
  event: ActivityItemData;
  compact?: boolean;
  className?: string;
}

export function ActivityItem({
  event,
  compact = false,
  className,
}: ActivityItemProps) {
  const statusDotClass =
    event.status === "failed"
      ? "bg-destructive"
      : event.status === "warning"
        ? "bg-lavender"
        : "bg-muted-foreground/50";

  return (
    <div
      className={cn(
        "flex items-start gap-3 py-3.5 first:pt-1 last:pb-1",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn("mt-2 size-1.5 shrink-0 rounded-full", statusDotClass)}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-sm font-medium text-foreground">{event.title}</p>
          <span className="shrink-0 font-mono text-xs text-muted-foreground">
            {event.timestamp}
          </span>
        </div>
        {!compact && event.detail && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {event.detail}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
          <span className="font-mono">{event.engine}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">
            {event.aiCallsUsed === 0
              ? "0 AI calls"
              : `${event.aiCallsUsed} AI call${event.aiCallsUsed > 1 ? "s" : ""}`}
          </span>
        </div>
      </div>
    </div>
  );
}
