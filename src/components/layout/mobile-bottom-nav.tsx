"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Folder, Home, Settings } from "lucide-react";
import { cn } from "cn";

const PILL_ITEMS = [
  { id: "home", label: "Beranda", href: "/", icon: Home },
  { id: "projects", label: "Proyek", href: "/projects", icon: Folder },
  { id: "memory", label: "Ingatan", href: "/memory", icon: Bookmark },
  { id: "settings", label: "Pengaturan", href: "/settings", icon: Settings },
] as const;

const HOME_WORKSPACE_ROUTES = new Set([
  "/", "/agenda", "/tasks", "/planner", "/productivity", "/activity", "/briefings", "/notifications",
]);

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

  // On /assistant, the conversational composer owns the bottom viewport
  if (keyboardOpen || pathname.startsWith("/assistant")) return null;

  return (
    <nav
      aria-label="Navigasi seluler"
      className="pb-safe fixed inset-x-0 bottom-3 z-40 px-3 md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-0.5 rounded-[23px] border border-border bg-surface/95 p-1 shadow-lg shadow-black/15 backdrop-blur-xl">
          {PILL_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? HOME_WORKSPACE_ROUTES.has(pathname)
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? (pathname === item.href ? "page" : "location") : undefined}
                className={cn(
                  "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-[17px] text-center text-[10px] leading-none font-medium motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  isActive
                    ? "bg-secondary font-semibold text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-[18px]" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>

        <Link
          href="/assistant"
          aria-label="Buka JAWIR"
          className="flex size-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[21px] border border-border bg-secondary text-[10px] leading-none font-semibold text-primary shadow-lg shadow-black/15 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/Icon%20Jawir%20app.png"
            alt=""
            aria-hidden="true"
            className="size-7 rounded-full object-contain"
          />
          JAWIR
        </Link>
      </div>
    </nav>
  );
}
