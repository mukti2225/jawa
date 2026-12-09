import * as React from "react";
import { cn } from "cn";

interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: string;
  badge?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  meta,
  badge,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {(meta || badge) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {meta && <span className="font-mono">{meta}</span>}
            {badge && (
              <span className="inline-flex items-center rounded-full border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {badge}
              </span>
            )}
          </div>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  );
}
