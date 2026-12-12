import type {
  BriefingType,
  DeterministicBriefingOutput,
  StructuredBriefingContext,
} from "@/core/intelligence/types";

export function buildDeterministicBriefing(
  type: BriefingType,
  ctx: StructuredBriefingContext
): DeterministicBriefingOutput {
  const { stats } = ctx;
  const staleSources = ctx.dataFreshness
    .filter((f) => f.stale)
    .map((f) => f.provider);

  const freshnessLine =
    staleSources.length > 0
      ? `Integrasi perlu sinkron ulang: ${staleSources.join(", ")}.`
      : null;

  if (type === "morning_briefing") {
    const headline =
      stats.overdueTasks > 0 || stats.dueWithin24h > 0
        ? `${ctx.greeting}, ${ctx.ownerName}. Ada ${stats.overdueTasks} tugas terlambat dan ${stats.dueWithin24h} jatuh tempo dalam 24 jam.`
        : stats.openTasks === 0
          ? `${ctx.greeting}, ${ctx.ownerName}. Ruang kerjamu bersih tanpa tugas terbuka.`
          : `${ctx.greeting}, ${ctx.ownerName}. Ada ${stats.openTasks} tugas terbuka di ${stats.activeProjects} proyek aktif.`;

    const lines: string[] = [
      `• Agenda hari ini: ${ctx.agendaToday.length > 0 ? ctx.agendaToday.map((a) => `${a.title} (${a.timeLabel})`).join(", ") : "Tidak ada jadwal kalender tersinkron hari ini."}`,
      `• Tenggat waktu: ${ctx.upcomingDeadlines.length > 0 ? ctx.upcomingDeadlines.slice(0, 4).map((d) => `${d.title} [${d.dueLabel}]`).join(", ") : "Tidak ada tenggat mendatang."}`,
      `• Insight terbuka: ${stats.activeInsights} aktif (${stats.criticalOrHighInsights} tinggi/kritis).`,
      `• Tugas prioritas: ${ctx.priorityTasks.length > 0 ? ctx.priorityTasks.map((p) => p.title).join(", ") : "Belum ada yang ditandai."}`,
    ];
    if (ctx.plannerSummary) {
      lines.push(
        `• Rencana hari ini: ${ctx.plannerSummary.suggestedBlocksCount} blok waktu disarankan, sisa waktu luang ${ctx.plannerSummary.freeRemainingMinutes} menit${ctx.plannerSummary.conflictCount > 0 ? `, ${ctx.plannerSummary.conflictCount} potensi konflik jadwal` : ""}.`
      );
    }
    if (stats.unreadEmailsLocal > 0) {
      lines.push(`• Sinyal Gmail lokal: ${stats.unreadEmailsLocal} pesan belum dibaca tersinkron.`);
    }
    if (ctx.integrationWarnings.length > 0) {
      lines.push(`• Peringatan integrasi: ${ctx.integrationWarnings.join("; ")}`);
    }
    if (freshnessLine) lines.push(`• ${freshnessLine}`);

    return { headline, deterministicSummary: lines.join("\n") };
  }

  if (type === "midday_check") {
    const headline = `Evaluasi Siang: ${stats.completedToday} selesai hari ini, ${stats.openTasks} tugas masih terbuka.`;
    const lines: string[] = [
      `• Selesai hari ini: ${ctx.completedTasksToday.length > 0 ? ctx.completedTasksToday.join(", ") : "Belum ada."}`,
      `• Sisa prioritas: ${ctx.priorityTasks.length > 0 ? ctx.priorityTasks.map((p) => p.title).join(", ") : "Tidak ada tugas prioritas tertunda."}`,
      `• Agenda hari ini: ${ctx.agendaToday.length > 0 ? ctx.agendaToday.map((a) => a.title).join(", ") : "Kosong."}`,
      `• Insight aktif: ${stats.activeInsights} perlu ditinjau.`,
    ];
    if (ctx.plannerSummary) {
      lines.push(
        `• Sisa waktu kerja: ~${ctx.plannerSummary.freeRemainingMinutes} menit tersedia${ctx.plannerSummary.conflictCount > 0 ? ` (${ctx.plannerSummary.conflictCount} konflik perlu ditinjau)` : ""}.`
      );
    }
    if (freshnessLine) lines.push(`• ${freshnessLine}`);
    return { headline, deterministicSummary: lines.join("\n") };
  }

  if (type === "progress_review") {
    const inactive = ctx.projectSummaries.filter((p) => p.inactiveDays >= 7);
    const headline = `Evaluasi Progres Proyek: ${stats.activeProjects} proyek aktif (${inactive.length} tidak aktif 7+ hari).`;
    const lines: string[] = [
      ...ctx.projectSummaries.slice(0, 5).map(
        (p) =>
          `• ${p.name} [${p.status}]: ${p.completedTasks} selesai, ${p.openTasks} terbuka (${p.inactiveDays}h sejak pembaruan).`
      ),
      `• Aktivitas GitHub (fakta saja, bukan % selesai): ${ctx.githubHighlights.length > 0 ? ctx.githubHighlights.slice(0, 3).map((g) => `${g.repo}: ${g.title}`).join("; ") : "Belum ada aktivitas GitHub tersinkron."}`,
      `• Tenggat mendatang: ${ctx.upcomingDeadlines.length > 0 ? ctx.upcomingDeadlines.slice(0, 3).map((d) => `${d.title} [${d.dueLabel}]`).join(", ") : "Tidak ada."}`,
    ];
    if (ctx.projectSummaries.length === 0) {
      lines.unshift("• Belum ada proyek yang dibuat.");
    }
    return { headline, deterministicSummary: lines.join("\n") };
  }

  if (type === "daily_recap") {
    const headline = `Ringkasan Harian: ${stats.completedToday} tugas selesai hari ini, ${stats.openTasks} terbuka untuk besok.`;
    const lines: string[] = [
      `• Pencapaian hari ini: ${ctx.completedTasksToday.length > 0 ? ctx.completedTasksToday.join(", ") : "Belum ada tugas yang ditandai selesai hari ini."}`,
      `• Aktivitas tercatat: ${ctx.recentActivityTitles.length > 0 ? ctx.recentActivityTitles.slice(0, 4).join("; ") : "Belum ada aktivitas terbaru."}`,
      `• Prioritas belum selesai: ${ctx.priorityTasks.length > 0 ? ctx.priorityTasks.map((p) => p.title).join(", ") : "Tidak ada."}`,
      `• Agenda besok: ${ctx.agendaTomorrow.length > 0 ? ctx.agendaTomorrow.map((a) => `${a.title} (${a.timeLabel})`).join(", ") : "Tidak ada jadwal kalender tersinkron untuk besok."}`,
    ];
    if (ctx.plannerSummary) {
      lines.push(
        `• Persiapan besok: ${ctx.plannerSummary.carryoverCount ?? 0} tugas perlu ditinjau ulang, estimasi beban besok ${ctx.plannerSummary.tomorrowLoadMinutes ?? 0} menit (tinjau di Rencana Hari Ini sebelum diterapkan).`
      );
    }
    if (ctx.productivitySummary) {
      const p = ctx.productivitySummary;
      lines.push(
        `• Produktivitas hari ini: ${p.completedTasks}/${p.totalTasks} tugas selesai (${p.completionRate}%), ${p.pendingTasks} tersisa, ${p.overdueTasks} melewati tenggat.`,
        `• Rencana vs penyelesaian: ${p.completedPlannedCount} dari ${p.plannedTasksCount} tugas terjadwal hari ini selesai.`
      );
      if (p.topProjects.length > 0) {
        lines.push(
          `• Progres proyek terkait: ${p.topProjects.map((tp) => `${tp.name} (${tp.completed}/${tp.total})`).join(", ")}.`
        );
      }
    }
    return { headline, deterministicSummary: lines.join("\n") };
  }

  // weekly_review
  const headline = `Evaluasi Mingguan (${ctx.reportingPeriod}): ${stats.completedThisWeek} tugas selesai minggu ini, ${stats.openTasks} tersisa.`;
  const lines: string[] = [
    `• Statistik mingguan: ${stats.completedThisWeek} tugas selesai, ${stats.activeProjects} proyek aktif, ${stats.activeInsights} insight terbuka.`,
    `• Progres proyek: ${ctx.projectSummaries.length > 0 ? ctx.projectSummaries.slice(0, 4).map((p) => `${p.name} (${p.completedTasks}/${p.completedTasks + p.openTasks})`).join(", ") : "Belum ada proyek."}`,
    `• Ringkasan GitHub: ${ctx.githubHighlights.length > 0 ? `${ctx.githubHighlights.length} aktivitas tersinkron terbaru` : "Belum ada aktivitas GitHub tersinkron."}`,
    `• Fokus berikutnya: ${ctx.upcomingDeadlines.length > 0 ? ctx.upcomingDeadlines.slice(0, 4).map((d) => `${d.title} [${d.dueLabel}]`).join(", ") : "Tinjau dan rencanakan prioritas minggu depan."}`,
  ];
  if (ctx.productivitySummary) {
    const p = ctx.productivitySummary;
    lines.push(
      `• Produktivitas mingguan: ${p.completedTasks}/${p.totalTasks} tugas (${p.completionRate}%), ${p.delayedTasks} tertunda, ${p.overdueTasks} melewati tenggat; minggu lalu ${p.previousCompletedTasks} selesai.`
    );
    const attention = p.topProjects.filter((tp) => tp.overdue > 0);
    if (attention.length > 0) {
      lines.push(
        `• Proyek perlu perhatian: ${attention.map((tp) => `${tp.name} (${tp.overdue} lewat tenggat)`).join(", ")}.`
      );
    }
    lines.push(
      `• Deadline minggu depan: ${p.nextWeekDeadlines.length > 0 ? p.nextWeekDeadlines.join(", ") : "Tidak ada."}`
    );
  }
  return { headline, deterministicSummary: lines.join("\n") };
}
