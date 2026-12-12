import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { AgendaView } from "@/components/agenda/agenda-view";
import { getGoogleCalendarCapabilityStatus } from "@/core/integrations/google-oauth";
import {
  listGoogleCalendarEventsForRange,
  listWritableGoogleCalendars,
} from "@/core/integrations/google-calendar";
import {
  getJakartaDateKey,
  shiftJakartaDateKey,
} from "@/core/tasks/daily-tasks-pure";
import { requireOwnerForPage } from "@/lib/auth/owner";

function getWeekStartDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map((v) => Number.parseInt(v, 10));
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const wd = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = wd === 0 ? -6 : 1 - wd;
  return shiftJakartaDateKey(dateKey, diffToMon);
}

async function AgendaContent({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; new?: string }>;
}) {
  const params = await searchParams;
  const owner = await requireOwnerForPage();
  const todayDateKey = getJakartaDateKey();
  const selectedDateKey =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : todayDateKey;

  const weekStartKey = getWeekStartDateKey(selectedDateKey);
  const weekEndKey = shiftJakartaDateKey(weekStartKey, 7);
  const timeMinIso = new Date(`${weekStartKey}T00:00:00+07:00`).toISOString();
  const timeMaxIso = new Date(`${weekEndKey}T00:00:00+07:00`).toISOString();

  const cap = await getGoogleCalendarCapabilityStatus(owner.userId);

  const [eventsResult, calendars] = cap.connected
    ? await Promise.all([
        listGoogleCalendarEventsForRange(owner.userId, timeMinIso, timeMaxIso),
        listWritableGoogleCalendars(owner.userId),
      ])
    : [
        { ok: true as const, accountEmail: null, events: [] },
        [{ id: "primary", summary: "Kalender Utama", primary: true }],
      ];

  return (
    <AgendaView
      todayDateKey={todayDateKey}
      selectedDateKey={selectedDateKey}
      weekStartKey={weekStartKey}
      initialOpenCreate={params.new === "1"}
      capability={{
        connected: cap.connected,
        readGranted: cap.readGranted,
        writeGranted: cap.writeScopeGranted,
        writeEnabled: cap.writeCapabilityEnabled,
        accountEmail: cap.accountEmail,
      }}
      calendars={calendars}
      events={eventsResult.ok ? eventsResult.events : []}
      fetchError={eventsResult.ok ? null : eventsResult.error}
    />
  );
}

export default function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; new?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-6">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <AgendaContent searchParams={searchParams} />
    </Suspense>
  );
}
