import { Suspense } from "react";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getUnreadNotificationCount } from "@/core/notifications/engine";
import { isSafeSameOriginUrl } from "@/core/notifications/policy";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { NotificationsView } from "@/components/notifications/notifications-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function NotificationsContent() {
  const owner = await requireOwnerForPage();
  const [rows, unreadCount] = await Promise.all([
    db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.ownerId, owner.userId),
          isNull(notifications.dismissedAt)
        )
      )
      .orderBy(desc(notifications.createdAt))
      .limit(60),
    getUnreadNotificationCount(owner.userId),
  ]);

  return (
    <NotificationsView
      timezone={owner.profile.timezone}
      unreadCount={unreadCount}
      items={rows.map((n) => ({
        id: n.id,
        category: n.category,
        title: n.title,
        message: n.message,
        priority: n.priority,
        sourceType: n.sourceType,
        relatedUrl: isSafeSameOriginUrl(n.relatedUrl),
        deliveryStatus: n.deliveryStatus,
        isRead: n.readAt !== null,
        createdAt: formatJakartaTimestamp(n.createdAt, owner.profile.timezone),
      }))}
    />
  );
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-8">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}
