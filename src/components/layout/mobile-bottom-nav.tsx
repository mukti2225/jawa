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
      className="pb-safe fixed inset-x-0 bottom-4 z-40 px-4 md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center gap-3">
        <div className="grid flex-1 grid-cols-4 items-center rounded-full border border-border bg-surface p-1.5 shadow-sm">
          {PILL_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                className={cn(
                  "flex h-10 items-center justify-center rounded-full transition-colors",
                  isActive
                    ? "bg-secondary text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
              </Link>
            );
          })}
        </div>

        <Link
          href="/assistant"
          aria-label="Buka JAWIR"
          className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface shadow-sm transition-colors hover:bg-surface-subtle"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/Icon%20Jawir%20app.png"
            alt=""
            aria-hidden="true"
            className="size-8 rounded-full object-contain"
          />
        </Link>
      </div>
    </nav>
  );
}
