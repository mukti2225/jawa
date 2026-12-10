export const NOTIFICATION_CATEGORIES = [
  "task_deadline",
  "calendar_event",
  "schedule_conflict",
  "daily_briefing",
  "daily_recap",
  "weekly_review",
  "recommendation",
  "external_activity",
  "integration_failure",
  "ai_warning",
  "system_alert",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_PRIORITIES = [
  "critical",
  "high",
  "medium",
  "low",
] as const;

export type NotificationPriority = (typeof NOTIFICATION_PRIORITIES)[number];

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> =
  {
    task_deadline: "Tenggat Tugas",
    calendar_event: "Agenda Kalender",
    schedule_conflict: "Bentrok Jadwal",
    daily_briefing: "Ringkasan Pagi",
    daily_recap: "Ringkasan Harian",
    weekly_review: "Evaluasi Mingguan",
    recommendation: "Rekomendasi",
    external_activity: "Aktivitas Eksternal",
    integration_failure: "Kegagalan Integrasi",
    ai_warning: "Peringatan Kuota AI",
    system_alert: "Peringatan Sistem",
  };

export function isNotificationCategory(
  value: string
): value is NotificationCategory {
  return (NOTIFICATION_CATEGORIES as readonly string[]).includes(value);
}

export function isNotificationPriority(
  value: string
): value is NotificationPriority {
  return (NOTIFICATION_PRIORITIES as readonly string[]).includes(value);
}

export interface NotificationCreateInput {
  ownerId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  priority: NotificationPriority;
  sourceType: string;
  sourceId?: string | null;
  relatedUrl?: string;
  expiresAt?: Date | null;
  deduplicationKey: string;
  groupKey?: string | null;
}

export interface VapidConfigStatus {
  notificationsEnabled: boolean;
  webPushEnabled: boolean;
  hasPublicKey: boolean;
  hasPrivateKey: boolean;
  hasSubject: boolean;
  ready: boolean;
  publicKey: string | null;
}
