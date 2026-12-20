"use client";

import * as React from "react";
import { Briefcase, Check, Pencil, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  hasOwnerWorkProfileContent,
  type OwnerWorkProfile,
} from "@/core/ai/owner-context-pure";
import { saveOwnerWorkProfileAction } from "@/lib/workspace/owner-context-actions";

interface OwnerWorkContextCardProps {
  initialProfile: OwnerWorkProfile;
}

export function OwnerWorkContextCard({
  initialProfile,
}: OwnerWorkContextCardProps) {
  const [profile, setProfile] = React.useState<OwnerWorkProfile>(initialProfile);
  const [draft, setDraft] = React.useState<OwnerWorkProfile>(initialProfile);
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const isFilled = hasOwnerWorkProfileContent(profile);

  const handleOpen = () => {
    setDraft(profile);
    setError(null);
    setOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const res = await saveOwnerWorkProfileAction(draft);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setProfile(res.data);
    setOpen(false);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3500);
  };

  return (
    <>
      <section
        aria-labelledby="owner-work-context-heading"
        className="rounded-[24px] border border-border bg-surface p-4 shadow-sm sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-primary">
              <Briefcase className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="owner-work-context-heading"
                className="text-base font-semibold text-foreground"
              >
                Konteks Saya &amp; Pekerjaan
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {isFilled
                  ? "Selalu dibaca JAWIR di setiap obrolan agar saran sesuai peran dan pekerjaanmu."
                  : "Isi peran, fokus kerja, dan alat yang kamu pakai agar JAWIR langsung paham konteks pekerjaanmu."}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant={isFilled ? "outline" : "default"}
            size="sm"
            onClick={handleOpen}
            className="h-10 shrink-0 gap-1.5 rounded-full px-3.5"
          >
            {isFilled ? (
              <>
                <Pencil className="size-3.5" aria-hidden="true" />
                <span>Ubah</span>
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>Atur</span>
              </>
            )}
          </Button>
        </div>

        {savedNotice && (
          <p
            role="status"
            className="mt-3 flex items-center gap-1.5 rounded-xl bg-success-container px-3 py-2 text-xs font-medium text-success"
          >
            <Check className="size-3.5 shrink-0" aria-hidden="true" />
            Konteks kerja tersimpan dan langsung aktif untuk JAWIR AI.
          </p>
        )}

        {isFilled && (
          <dl className="mt-3.5 grid gap-2 rounded-2xl bg-surface-subtle p-3.5 text-sm sm:grid-cols-2">
            {profile.role && (
              <div className="min-w-0">
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Peran / Pekerjaan
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {profile.role}
                  {profile.organization ? ` · ${profile.organization}` : ""}
                </dd>
              </div>
            )}
            {profile.currentFocus && (
              <div className="min-w-0">
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Fokus Saat Ini
                </dt>
                <dd className="mt-0.5 text-foreground">
                  {profile.currentFocus}
                </dd>
              </div>
            )}
            {profile.skillsAndTools && (
              <div className="min-w-0">
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Keahlian &amp; Alat Kerja
                </dt>
                <dd className="mt-0.5 text-foreground">
                  {profile.skillsAndTools}
                </dd>
              </div>
            )}
            {profile.workRoutine && (
              <div className="min-w-0">
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Ritme Kerja
                </dt>
                <dd className="mt-0.5 text-foreground">
                  {profile.workRoutine}
                </dd>
              </div>
            )}
            {profile.communicationStyle && (
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Gaya Jawaban JAWIR
                </dt>
                <dd className="mt-0.5 text-foreground">
                  {profile.communicationStyle}
                </dd>
              </div>
            )}
          </dl>
        )}
      </section>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] overflow-y-auto rounded-t-[28px] px-4 pb-8 pt-6 sm:mx-auto sm:max-w-xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>Konteks Saya &amp; Pekerjaan</SheetTitle>
            <SheetDescription>
              Informasi ini selalu disertakan sebagai konteks dasar saat kamu
              mengobrol dengan JAWIR. Jangan masukkan password, token, atau API
              key.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="ctx-role"
                className="text-xs font-medium text-foreground"
              >
                Peran / Pekerjaan
              </label>
              <Input
                id="ctx-role"
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                placeholder="Contoh: Software Engineer, Product Designer, Founder"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctx-org"
                className="text-xs font-medium text-foreground"
              >
                Tim / Perusahaan / Klien Utama (opsional)
              </label>
              <Input
                id="ctx-org"
                value={draft.organization}
                onChange={(e) =>
                  setDraft({ ...draft, organization: e.target.value })
                }
                placeholder="Contoh: Tim Produk SEVA / Freelance Web"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctx-focus"
                className="text-xs font-medium text-foreground"
              >
                Fokus &amp; Prioritas Kerja Saat Ini
              </label>
              <textarea
                id="ctx-focus"
                rows={2}
                value={draft.currentFocus}
                onChange={(e) =>
                  setDraft({ ...draft, currentFocus: e.target.value })
                }
                placeholder="Contoh: Menyelesaikan rilis fitur Q1, merapikan backlog proyek utama"
                className="w-full rounded-xl border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctx-skills"
                className="text-xs font-medium text-foreground"
              >
                Keahlian, Bidang, &amp; Alat Kerja
              </label>
              <Input
                id="ctx-skills"
                value={draft.skillsAndTools}
                onChange={(e) =>
                  setDraft({ ...draft, skillsAndTools: e.target.value })
                }
                placeholder="Contoh: Next.js, TypeScript, Figma, Google Workspace"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctx-routine"
                className="text-xs font-medium text-foreground"
              >
                Ritme &amp; Jam Kerja
              </label>
              <Input
                id="ctx-routine"
                value={draft.workRoutine}
                onChange={(e) =>
                  setDraft({ ...draft, workRoutine: e.target.value })
                }
                placeholder="Contoh: Fokus kerja 09.00–12.00 WIB, rapat sore"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctx-style"
                className="text-xs font-medium text-foreground"
              >
                Gaya Jawaban JAWIR yang Diinginkan
              </label>
              <Input
                id="ctx-style"
                value={draft.communicationStyle}
                onChange={(e) =>
                  setDraft({ ...draft, communicationStyle: e.target.value })
                }
                placeholder="Contoh: Langsung ke inti, sertakan langkah konkret & contoh"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctx-notes"
                className="text-xs font-medium text-foreground"
              >
                Catatan Konteks Tambahan (opsional)
              </label>
              <textarea
                id="ctx-notes"
                rows={2}
                value={draft.personalNotes}
                onChange={(e) =>
                  setDraft({ ...draft, personalNotes: e.target.value })
                }
                placeholder="Hal lain yang penting diketahui JAWIR tentang caramu bekerja"
                className="w-full rounded-xl border border-input bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Konteks"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
