import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, MessageSquareQuote } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { GUIDE_ICONS } from "@/components/guide/guide-icons";
import { GUIDE_FEATURES, GUIDE_TERMS } from "@/lib/i18n/guide";
import { requireOwnerForPage } from "@/lib/auth/owner";

export const metadata = { title: "Panduan · JAWIR" };

export default function GuidePage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-6">
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <GuideContent />
    </Suspense>
  );
}

async function GuideContent() {
  await requireOwnerForPage();

  return (
    <PageContainer size="wide" className="space-y-8 pb-32 md:pb-12">
      <PageHeader
        title="Panduan JAWIR"
        description="JAWIR membantumu melihat apa yang terjadi hari ini, apa yang perlu dikerjakan, dan mengambil tindakan. Semua perubahan ke luar aplikasi selalu menunggu persetujuanmu."
      />

      <section aria-labelledby="guide-flow" className="space-y-3">
        <h2 id="guide-flow" className="text-lg font-semibold text-foreground">
          Alur pemakaian sehari-hari
        </h2>
        <ol className="grid gap-2 sm:grid-cols-3">
          {[
            ["Pagi", "Buka Beranda, baca ringkasan, dan lihat yang perlu perhatian."],
            ["Siang", "Catat tugas baru atau minta Planner menata jam kerja."],
            ["Malam", "Cek Produktivitas dan siapkan rencana untuk besok."],
          ].map(([time, text]) => (
            <li
              key={time}
              className="rounded-2xl border border-border bg-surface p-4"
            >
              <p className="text-sm font-semibold text-primary">{time}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="guide-features" className="space-y-3">
        <h2
          id="guide-features"
          className="text-lg font-semibold text-foreground"
        >
          Peta fitur
        </h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {GUIDE_FEATURES.map((feature) => {
            const Icon = GUIDE_ICONS[feature.id];
            return (
              <li
                key={feature.id}
                id={feature.id}
                className="flex min-w-0 scroll-mt-20 flex-col gap-3 rounded-[24px] border border-border bg-surface p-4 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-primary">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold text-foreground">
                    {feature.label}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-foreground">
                  {feature.summary}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Kapan dipakai:{" "}
                  </span>
                  {feature.whenToUse}
                </p>
                {feature.example && (
                  <p className="flex items-start gap-2 rounded-xl bg-surface-subtle px-3 py-2 text-sm text-muted-foreground">
                    <MessageSquareQuote
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      Coba ketik ke JAWIR:{" "}
                      <span className="font-medium text-foreground">
                        &ldquo;{feature.example}&rdquo;
                      </span>
                    </span>
                  </p>
                )}
                <Link
                  href={feature.href}
                  className="mt-auto inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  Buka {feature.label}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="guide-terms" className="space-y-3">
        <h2 id="guide-terms" className="text-lg font-semibold text-foreground">
          Istilah yang sering muncul
        </h2>
        <dl className="divide-y divide-border rounded-[24px] border border-border bg-surface">
          {GUIDE_TERMS.map((item) => (
            <div
              key={item.term}
              className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4"
            >
              <dt className="text-sm font-semibold text-foreground">
                {item.term}
              </dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">
                {item.meaning}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </PageContainer>
  );
}
