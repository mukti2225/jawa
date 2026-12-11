"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MOBILE_NAV_ITEMS } from "@/lib/navigation";
import { cn } from "cn";

export function MobileBottomNav() {
  const pathname = usePathname();
  const [keyboardOpen, setKeyboardOpen] = React.useState(false);

  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const handleResize = () => {
      const activeTag = document.activeElement?.tagName;
      const isTextInput =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        (document.activeElement as HTMLElement | null)?.isContentEditable ===
          true;
      const heightDiff = window.innerHeight - vv.height;
      setKeyboardOpen(isTextInput && heightDiff > 150);
    };

    vv.addEventListener("resize", handleResize);
    window.addEventListener("focusin", handleResize);
    window.addEventListener("focusout", handleResize);
    return () => {
      vv.removeEventListener("resize", handleResize);
      window.removeEventListener("focusin", handleResize);
      window.removeEventListener("focusout", handleResize);
    };
  }, []);

  if (keyboardOpen) return null;

  return (
    <nav
      aria-label="Navigasi seluler"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-5">
        {MOBILE_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          if (item.id === "assistant") {
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] transition-colors",
                  isActive
                    ? "font-semibold text-foreground"
                    : "font-medium text-foreground/85 hover:text-foreground"
                )}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-7 rounded-full bg-lavender"
                  />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/Icon%20Jawir%20app.png"
                  alt=""
                  aria-hidden="true"
                  className="size-6 shrink-0 object-contain"
                />
                <span className="truncate leading-none">{item.mobileLabel}</span>
              </Link>
            );
          }

          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] transition-colors",
                isActive
                  ? "font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-7 rounded-full bg-lavender"
                />
              )}
              <Icon
                className={cn(
                  "size-5 shrink-0",
                  isActive ? "text-lavender" : "text-muted-foreground"
                )}
              />
              <span className="truncate leading-none">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
