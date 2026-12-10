"use client";

import * as React from "react";
import {
  Activity as ActivityIcon,
  Calendar,
  ExternalLink,
  Search,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import {
  ActivityItem,
  type ActivityItemData,
} from "@/components/shared/activity-item";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { linkDriveFileProjectAction } from "@/lib/workspace/integration-actions";

export interface ActivityEventRow extends ActivityItemData {
  category: string;
}

export interface GitHubActivityRow {
  id: string;
  eventType: string;
  repoFullName: string;
  title: string;
  summary: string;
  url: string | null;
  timestamp: string;
}

export interface GmailActivityRow {
  messageId: string;
  sender: string;
  subject: string;
  snippet: string;
  labels: string[];
  isUnread: boolean;
  isImportant: boolean;
  isStarred: boolean;
  webUrl: string;
  timestamp: string;
}

export interface DriveActivityRow {
  id: string;
  name: string;
  mimeType: string;
  webUrl: string;
  projectId: string | null;
  timestamp: string;
}

export interface CalendarActivityRow {
  id: string;
  title: string;
  summary: string;
  url: string | null;
  timestamp: string;
}

export interface ObserverActivityRow {
  id: string;
  source: string;
  eventType: string;
  title: string;
  summary: string;
  timestamp: string;
}

export interface RuleExecutionRow {
  id: string;
  trigger: string;
  rulesEvaluated: number;
  eventsObserved: number;
  insightsCreated: number;
  insightsResolved: number;
  aiCallsUsed: number;
  status: string;
  durationMs: number;
  timestamp: string;
}

type FilterValue =
  | "all"
  | "intelligence"
  | "gmail"
  | "drive"
  | "github"
  | "automation"
  | "update"
  | "alert"
  | "error";

const FILTERS: { value: FilterValue; label: string }[] = [
  { value: "all", label: "All" },
  { value: "intelligence", label: "Intelligence" },
  { value: "gmail", label: "Gmail" },
  { value: "drive", label: "Drive" },
  { value: "github", label: "GitHub" },
  { value: "automation", label: "Automations" },
  { value: "update", label: "Updates" },
  { value: "alert", label: "Alerts" },
  { value: "error", label: "Errors" },
];

export function ActivityView({
  events,
  githubEvents,
  calendarEvents,
  gmailMessages,
  driveFiles,
  projects,
  observerEvents,
  ruleExecutions,
}: {
  events: ActivityEventRow[];
  githubEvents: GitHubActivityRow[];
  calendarEvents: CalendarActivityRow[];
  gmailMessages: GmailActivityRow[];
  driveFiles: DriveActivityRow[];
  projects: { id: string; name: string }[];
  observerEvents: ObserverActivityRow[];
  ruleExecutions: RuleExecutionRow[];
}) {
  const [filter, setFilter] = React.useState<FilterValue>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [linkingId, setLinkingId] = React.useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredEmails = React.useMemo(() => {
    if (!normalizedQuery) return gmailMessages;
    return gmailMessages.filter(
      (m) =>
        m.subject.toLowerCase().includes(normalizedQuery) ||
        m.sender.toLowerCase().includes(normalizedQuery) ||
        m.snippet.toLowerCase().includes(normalizedQuery)
    );
  }, [gmailMessages, normalizedQuery]);

  const filteredDrive = React.useMemo(() => {
    if (!normalizedQuery) return driveFiles;
    return driveFiles.filter((f) =>
      f.name.toLowerCase().includes(normalizedQuery)
    );
  }, [driveFiles, normalizedQuery]);

  const filteredLogs = React.useMemo(() => {
    if (filter === "all") return events;
    if (filter === "github") {
      return events.filter((item) => item.engine === "GitHub Sync");
    }
    if (filter === "gmail") {
      return events.filter((item) => item.engine === "Gmail Sync");
    }
    if (filter === "drive") {
      return events.filter((item) => item.engine === "Drive Sync");
    }
    if (filter === "intelligence") {
      return events.filter((item) => item.engine === "Rule Engine");
    }
    return events.filter((item) => item.category === filter);
  }, [events, filter]);

  const handleLinkProject = async (driveRowId: string, projectId: string) => {
    setLinkingId(driveRowId);
    await linkDriveFileProjectAction({
      driveRowId,
      projectId: projectId || null,
    });
    setLinkingId(null);
  };

  const deterministicCount = events.filter(
    (item) => item.aiCallsUsed === 0
  ).length;
  const aiCount = events.length - deterministicCount;

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${deterministicCount} deterministic · ${aiCount} AI-assisted · ${gmailMessages.length} Gmail · ${driveFiles.length} Drive · ${githubEvents.length} GitHub`}
        badge="Neon Logs"
        title="Activity"
        description="Normalized external signals (Gmail metadata, Drive metadata, Calendar, GitHub) and system audit logs."
      />

      <div className="space-y-6">
        <div className="overflow-x-auto pb-1">
          <Tabs
            value={filter}
            onValueChange={(value) => setFilter(value as FilterValue)}
          >
            <TabsList className="h-auto flex-nowrap gap-1 bg-surface-subtle p-1">
              {FILTERS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="min-h-10 px-3 text-xs sm:text-sm"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {filter === "intelligence" && (
          <div className="space-y-8">
            <section aria-label="Rule engine executions">
              <SectionHeader
                title="Rule Execution Runs"
                count={ruleExecutions.length}
              />
              {ruleExecutions.length === 0 ? (
                <EmptyState
                  title="No rule executions recorded"
                  description="Run an intelligence check from Home or Settings to evaluate all deterministic rules."
                />
              ) : (
                <div className="divide-y divide-border border-y border-border">
                  {ruleExecutions.map((run) => (
                    <div
                      key={run.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {run.trigger} check · {run.rulesEvaluated} rules
                          evaluated
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {run.eventsObserved} observed · {run.insightsCreated}{" "}
                          new · {run.insightsResolved} resolved ·{" "}
                          {run.aiCallsUsed} AI calls · {run.durationMs}ms
                        </p>
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">
                        {run.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section aria-label="Observer snapshots">
              <SectionHeader
                title="Observer Events"
                count={observerEvents.length}
              />
              {observerEvents.length === 0 ? (
                <EmptyState
                  title="No observer events yet"
                  description="Normalized observations from tasks, projects, and integrations will appear here."
                />
              ) : (
                <div className="divide-y divide-border border-y border-border">
                  {observerEvents.map((obs) => (
                    <div
                      key={obs.id}
                      className="flex items-start justify-between gap-3 py-3.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {obs.title}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {obs.source} · {obs.eventType}
                          {obs.summary ? ` · ${obs.summary}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {obs.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {(filter === "gmail" || filter === "drive") && (
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                filter === "gmail"
                  ? "Search synced email subjects or senders..."
                  : "Search synced Drive filenames..."
              }
              aria-label="Search synced metadata"
              className="min-h-11 bg-surface pl-10"
            />
          </div>
        )}

        {filter === "gmail" && (
          <section aria-label="Synced Gmail metadata">
            <SectionHeader
              title="Gmail Metadata"
              count={filteredEmails.length}
            />
            {filteredEmails.length === 0 ? (
              <EmptyState
                title="No Gmail metadata synced"
                description="Connect and sync Gmail in Settings to view unread and important email metadata."
              />
            ) : (
              <div className="divide-y divide-border border-y border-border">
                {filteredEmails.map((msg) => (
                  <div
                    key={msg.messageId}
                    className="flex items-start justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.isUnread && (
                          <span className="rounded-md border border-lavender/40 bg-lavender-soft px-2 py-0.5 font-mono text-[10px] text-foreground">
                            UNREAD
                          </span>
                        )}
                        {(msg.isImportant || msg.isStarred) && (
                          <span className="rounded-md border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                            IMPORTANT
                          </span>
                        )}
                        <p className="text-sm font-medium text-foreground">
                          {msg.subject}
                        </p>
                      </div>
                      <p className="font-mono text-xs text-muted-foreground">
                        {msg.sender}
                      </p>
                      {msg.snippet && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {msg.snippet}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {msg.timestamp}
                      </span>
                      <a
                        href={msg.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${msg.subject} in Gmail`}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="size-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {filter === "drive" && (
          <section aria-label="Synced Google Drive metadata">
            <SectionHeader
              title="Drive File Metadata"
              count={filteredDrive.length}
            />
            {filteredDrive.length === 0 ? (
              <EmptyState
                title="No Drive files synced"
                description="Connect and sync Google Drive in Settings to index recent document metadata."
              />
            ) : (
              <div className="divide-y divide-border border-y border-border">
                {filteredDrive.map((file) => (
                  <div
                    key={file.id}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium text-foreground">
                        {file.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {file.mimeType.replace("application/vnd.google-apps.", "Google ")} · {file.timestamp}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        value={file.projectId ?? ""}
                        disabled={linkingId === file.id}
                        onChange={(e) =>
                          handleLinkProject(file.id, e.target.value)
                        }
                        aria-label={`Link ${file.name} to project`}
                        className="min-h-10 rounded-lg border border-input bg-background px-2.5 font-mono text-xs text-foreground"
                      >
                        <option value="">No project</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <a
                        href={file.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${file.name} in Drive`}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <ExternalLink className="size-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {(filter === "github" || filter === "all") &&
          githubEvents.length > 0 && (
            <section aria-label="Synced GitHub activity">
              <SectionHeader
                title="Synced GitHub Events"
                count={githubEvents.length}
              />
              <div className="divide-y divide-border border-y border-border">
                {githubEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-start justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                          {evt.eventType}
                        </span>
                        <p className="text-sm font-medium text-foreground">
                          {evt.title}
                        </p>
                      </div>
                      <p className="font-mono text-xs text-muted-foreground">
                        {evt.repoFullName} · {evt.summary}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {evt.timestamp}
                      </span>
                      {evt.url && (
                        <a
                          href={evt.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${evt.title} on GitHub`}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

        {filter === "all" && calendarEvents.length > 0 && (
          <section aria-label="Synced Calendar events">
            <SectionHeader
              title="Upcoming Calendar Events"
              count={calendarEvents.length}
            />
            <div className="divide-y divide-border border-y border-border">
              {calendarEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-start justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Calendar className="size-3.5 shrink-0 text-lavender" />
                      <span>{evt.title}</span>
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {evt.summary}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {evt.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Activity events">
          <SectionHeader
            title={
              filter === "all"
                ? "System & Workspace Logs"
                : `${filter} logs`
            }
            count={filteredLogs.length}
          />
          {filteredLogs.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No matching events"
              description={
                events.length === 0
                  ? "Workspace actions will be logged here automatically."
                  : "There are no recorded events in this category."
              }
              action={
                filter !== "all" ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFilter("all")}
                    className="min-h-11"
                  >
                    Show all activity
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-border border-y border-border">
              {filteredLogs.map((event) => (
                <ActivityItem key={event.id} event={event} />
              ))}
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
