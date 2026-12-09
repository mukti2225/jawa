import * as React from "react";
import { AlertCircle, Gauge, WifiOff } from "lucide-react";
import { cn } from "cn";

type BannerKind = "offline" | "error" | "quota-exhausted";

interface StatusBannerProps {
  kind: BannerKind;
  title: string;
  description: string;
  meta?: string;
  action?: React.ReactNode;
  className?: string;
}

const BANNER_ICON = {
  offline: WifiOff,
  error: AlertCircle,
  "quota-exhausted": Gauge,
} as const;

export function StatusBanner({
  kind,
  title,
  description,
  meta,
  action,
  className,
}: StatusBannerProps) {
  const Icon = BANNER_ICON[kind];

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
        kind === "error"
          ? "border-destructive/40 bg-destructive/5"
          : kind === "quota-exhausted"
            ? "border-lavender/40 bg-lavender-soft"
            : "border-border bg-surface-subtle",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={cn(
            "mt-0.5 size-4 shrink-0",
            kind === "error"
              ? "text-destructive"
              : kind === "quota-exhausted"
                ? "text-lavender"
                : "text-muted-foreground"
          )}
        />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
          {meta && (
            <p className="pt-0.5 font-mono text-[11px] text-muted-foreground/80">
              {meta}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
