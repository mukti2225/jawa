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
        "flex flex-col gap-3 pb-2 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {(meta || badge) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {meta && <span className="text-xs font-medium">{meta}</span>}
            {badge && (
              <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
                {badge}
              </span>
            )}
          </div>
        )}
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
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
