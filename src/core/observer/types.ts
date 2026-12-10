import type {
  ActivityLogRow,
  DriveFileRow,
  ExternalEventRow,
  GmailMessageRow,
  IntegrationRow,
  ProjectRow,
  TaskRow,
} from "@/db/schema";

export interface ObservedSnapshot {
  ownerId: string;
  timezone: string;
  now: Date;
  projects: ProjectRow[];
  tasks: TaskRow[];
  memoriesCount: number;
  recentActivityLogs: ActivityLogRow[];
  calendarEvents: ExternalEventRow[];
  githubEvents: ExternalEventRow[];
  gmailMessages: GmailMessageRow[];
  driveFiles: DriveFileRow[];
  integrations: IntegrationRow[];
  aiQuota: {
    usedToday: number;
    dailyLimit: number;
    exhausted: boolean;
  };
}

export interface NormalizedObserverEvent {
  source: string;
  eventType: string;
  resourceType: string;
  resourceId: string;
  dedupKey: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  occurredAt: Date;
}

export interface ObserverRunResult {
  snapshot: ObservedSnapshot;
  eventsDetected: number;
  eventsRecorded: number;
}
