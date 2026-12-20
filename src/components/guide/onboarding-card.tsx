"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  GUIDE_STORAGE_KEY,
  ONBOARDING_STEPS,
} from "@/lib/i18n/guide";

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed() {
  try {
    window.localStorage.setItem(GUIDE_STORAGE_KEY, "1");
  } catch {
    // Storage may be blocked (private mode); the card simply reappears next visit.
  }
  listeners.forEach((listener) => listener());
}

/**
 * First-run checklist for Beranda. Dismissal is stored only on this device.
 * Server snapshot is `true` (hidden) to avoid a flash of the card before hydration.
 */
export function OnboardingCard() {
  const dismissed = React.useSyncExternalStore(
    subscribe,
    readDismissed,
    () => true
  );

  if (dismissed) return null;

  return (
    <section
      aria-labelledby="onboarding-title"
      className="rounded-[24px] bg-surface p-4 shadow-sm ring-1 ring-border sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-primary">
            <BookOpen className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="onboarding-title"
              className="text-base font-semibold text-foreground"
            >
              Mulai dari sini
            </h2>
            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
              Empat langkah singkat agar JAWIR langsung berguna. Kamu bisa
              menutup kartu ini kapan saja.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={writeDismissed}
          aria-label="Tutup panduan awal"
          className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <ol className="-mx-4 mt-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
        {ONBOARDING_STEPS.map((step, index) => (
          <li
            key={step.id}
            className="flex w-[76%] min-w-0 shrink-0 snap-start flex-col gap-2 rounded-2xl border border-border bg-surface-subtle p-3.5 sm:w-auto"
          >
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <h3 className="text-sm font-semibold text-foreground">
                {step.title}
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {step.description}
            </p>
            <Link
              href={step.href}
              className="mt-auto inline-flex min-h-11 items-center gap-1.5 self-start rounded-full text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {step.cta}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Link
          href="/guide"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          Lihat panduan lengkap semua fitur
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
        <Button
          type="button"
          variant="ghost"
          onClick={writeDismissed}
          className="min-h-11 rounded-full px-4 text-sm text-muted-foreground"
        >
          Sudah paham, sembunyikan
        </Button>
      </div>
    </section>
  );
}
