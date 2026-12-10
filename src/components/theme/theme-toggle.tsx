"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "cn";

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

const emptySubscribe = () => () => {};

export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isDark = mounted ? theme === "dark" : true;

  if (compact) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
        className={cn(
          "min-h-11 min-w-11 text-muted-foreground hover:text-foreground",
          className
        )}
      >
        {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={toggleTheme}
      aria-label={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
      className={cn(
        "min-h-11 w-full justify-start gap-3 px-3 text-sm font-normal text-muted-foreground hover:text-foreground",
        className
      )}
    >
      {isDark ? (
        <Sun className="size-4 shrink-0" />
      ) : (
        <Moon className="size-4 shrink-0" />
      )}
      <span>{isDark ? "Mode Terang" : "Mode Gelap"}</span>
    </Button>
  );
}
