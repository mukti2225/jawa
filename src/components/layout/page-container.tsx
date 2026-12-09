import * as React from "react";
import { cn } from "cn";

interface PageContainerProps {
  children: React.ReactNode;
  size?: "default" | "narrow" | "wide";
  className?: string;
}

export function PageContainer({
  children,
  size = "default",
  className,
}: PageContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-10",
        size === "narrow" && "max-w-3xl",
        size === "default" && "max-w-4xl",
        size === "wide" && "max-w-5xl",
        className
      )}
    >
      {children}
    </div>
  );
}
