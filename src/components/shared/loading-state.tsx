import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

interface LoadingStateProps {
  variant?: "briefing" | "list" | "panel";
  rows?: number;
  className?: string;
}

export function LoadingState({
  variant = "list",
  rows = 3,
  className,
}: LoadingStateProps) {
  if (variant === "briefing") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading briefing"
        className={cn(
          "space-y-4 rounded-xl border border-border bg-surface p-5",
          className
        )}
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <Skeleton className="h-6 w-4/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }

  if (variant === "panel") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading content"
        className={cn("grid gap-4 sm:grid-cols-2", className)}
      >
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="space-y-3 rounded-xl border border-border bg-surface p-4"
          >
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/4" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Loading list"
      className={cn("divide-y divide-border", className)}
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="space-y-2 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <Skeleton className="h-3.5 w-4/5" />
        </div>
      ))}
    </div>
  );
}
