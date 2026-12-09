import * as React from "react";
import { cn } from "cn";

interface SectionHeaderProps {
  title: string;
  count?: number | string;
  action?: React.ReactNode;
  className?: string;
}

export function SectionHeader({
  title,
  count,
  action,
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 pb-3",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <h2 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
          {title}
        </h2>
        {count !== undefined && (
          <span className="font-mono text-xs text-muted-foreground/80">
            {count}
          </span>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
