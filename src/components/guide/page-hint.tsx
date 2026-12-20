import Link from "next/link";
import { Info } from "lucide-react";
import { GUIDE_FEATURES, type GuideIconKey } from "@/lib/i18n/guide";
import { cn } from "cn";

interface PageHintProps {
  /** Which catalog entry explains this page. */
  feature: GuideIconKey;
  className?: string;
}

/**
 * One-line "what is this page for" under a page title, with a link to the full guide.
 * Reads from the shared catalog so wording matches the sidebar and /guide.
 */
export function PageHint({ feature, className }: PageHintProps) {
  const entry = GUIDE_FEATURES.find((item) => item.id === feature);
  if (!entry) return null;

  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-2xl bg-secondary/70 px-3.5 py-2.5 text-[13px] leading-relaxed text-muted-foreground",
        className
      )}
    >
      <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <span>
        {entry.summary}{" "}
        <Link
          href={`/guide#${entry.id}`}
          className="-my-2 inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        >
          Cara memakainya
        </Link>
      </span>
    </p>
  );
}
