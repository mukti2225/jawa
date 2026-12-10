"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Check,
  FileText,
  GitBranch,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Unplug,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { LoadingState } from "@/components/shared/loading-state";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBanner } from "@/components/shared/status-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/components/theme/theme-provider";
import { InstallCard } from "@/components/pwa/install-card";
import { authClient } from "@/lib/auth/client";
import { updateProfileSettingsAction } from "@/lib/workspace/actions";
import {
  disconnectGoogleServiceAction,
  syncGitHubAction,
  syncGoogleServiceAction,
  updateGitHubReposAction,
  verifyGitHubAction,
} from "@/lib/workspace/integration-actions";
import {
  runIntelligenceCheckAction,
  updateRuleConfigAction,
} from "@/lib/workspace/intelligence-actions";
import {
  dispatchDueJobsManualAction,
  runJobNowAction,
  toggleJobAction,
  updateJobIntervalAction,
} from "@/lib/workspace/job-actions";
import { updateBriefingScheduleAction } from "@/lib/workspace/intelligence-briefing-actions";
import { updateRecommendationPreferencesAction } from "@/lib/workspace/proactive-actions";
import {
  removePushSubscriptionAction,
  sendTestNotificationAction,
  updateNotificationPreferencesAction,
} from "@/lib/workspace/notification-actions";
import type { VapidConfigStatus } from "@/core/notifications/types";
import {
  RECOMMENDATION_CATEGORIES,
  RECOMMENDATION_CATEGORY_META,
} from "@/core/proactive/types";
import type { GitHubRepoSummary } from "@/core/integrations/github";
import type { GoogleServiceId } from "@/core/integrations/google-oauth";
import { cn } from "cn";

type PreviewState = "none" | "loading" | "empty" | "offline" | "error" | "quota";

export interface GoogleServiceCardData {
  id: GoogleServiceId;
  label: string;
  requiredScope: string;
  status: string;
  accountLabel: string | null;
  grantedScopes: string[];
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface RuleConfigItem {
  ruleId: string;
  name: string;
  description: string;
  source: string;
  priority: string;
  enabled: boolean;
  threshold?: number;
  thresholdUnit?: string;
}

export interface BackgroundJobItem {
  jobId: string;
  name: string;
  description: string;
  intervalMinutes: number;
  enabled: boolean;
  status: string;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  nextRunAt: string;
  lastErrorCode: string | null;
  lastSummary: string | null;
}

export interface JobExecutionHistoryItem {
  id: string;
  jobId: string;
  trigger: string;
  status: string;
  durationMs: number;
  sanitizedSummary: string;
  errorCode: string | null;
  startedAt: string;
}

export interface BriefingScheduleItem {
  briefingType: string;
  label: string;
  description: string;
  enabled: boolean;
  aiEnabled: boolean;
  localTime: string;
  timezone: string;
  dayOfWeek: number | null;
  dailyAiBudget: number;
  lastGeneratedAt: string | null;
}

export interface ProactivePreferencesItem {
  disabledCategories: string[];
  proactiveAiEnabled: boolean;
  proactiveAiDailyBudget: number;
  minPatternSampleSize: number;
  inactivityThresholdDays: number;
  maxHomeRecommendations: number;
}

export interface NotificationPreferencesItem {
  inAppEnabled: boolean;
  webPushEnabled: boolean;
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  minPushPriority: string;
  maxNonUrgentPushPerDay: number;
  disabledCategories: string[];
  dailyBriefingEnabled: boolean;
  deadlineRemindersEnabled: boolean;
  calendarRemindersEnabled: boolean;
  recommendationNotificationsEnabled: boolean;
  systemAlertsEnabled: boolean;
}

export interface PushDeviceItem {
  id: string;
  deviceLabel: string;
  status: string;
  lastSuccessAt: string | null;
  lastError: string | null;
}

interface SettingsViewProps {
  profile: {
    displayName: string;
    email: string;
    timezone: string;
    themePreference: string;
    aiDailyLimit: number;
  };
  aiMonitoring: {
    model: string;
    maxSteps: number;
    usedToday: number;
    dailyLimit: number;
    tokensToday: number;
  };
  github: {
    tokenConfigured: boolean;
    configuredUsername: string | null;
    status: string;
    accountLabel: string | null;
    selectedRepos: string[];
    lastSyncAt: string | null;
    lastError: string | null;
    accessibleRepos: GitHubRepoSummary[];
  };
  googleOAuthReady: boolean;
  googleServices: GoogleServiceCardData[];
  rules: RuleConfigItem[];
  lastExecution: {
    executedAt: string;
    rulesEvaluated: number;
    eventsObserved: number;
    insightsCreated: number;
    insightsResolved: number;
    status: string;
  } | null;
  jobs: BackgroundJobItem[];
  jobExecutions: JobExecutionHistoryItem[];
  briefingSchedules: BriefingScheduleItem[];
  proactivePreferences: ProactivePreferencesItem;
  notificationPreferences: NotificationPreferencesItem;
  pushDevices: PushDeviceItem[];
  vapidConfig: VapidConfigStatus;
}

const GOOGLE_SERVICE_ICON: Record<GoogleServiceId, typeof Calendar> = {
  google_calendar: Calendar,
  gmail: Mail,
  google_drive: FileText,
};

export function SettingsView({
  profile,
  aiMonitoring,
  github,
  googleOAuthReady,
  googleServices,
  rules,
  lastExecution,
  jobs,
  jobExecutions,
  briefingSchedules,
  proactivePreferences,
  notificationPreferences,
  pushDevices,
  vapidConfig,
}: SettingsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, setTheme } = useTheme();
  const [displayName, setDisplayName] = React.useState(profile.displayName);
  const [timezone, setTimezone] = React.useState(profile.timezone);
  const [aiDailyLimit, setAiDailyLimit] = React.useState(
    String(profile.aiDailyLimit)
  );
  const [selectedRepos, setSelectedRepos] = React.useState<string[]>(
    github.selectedRepos
  );
  const [saving, setSaving] = React.useState(false);
  const [githubBusy, setGithubBusy] = React.useState<
    "verify" | "sync" | "repos" | null
  >(null);
  const [googleBusy, setGoogleBusy] = React.useState<string | null>(null);
  const [ruleBusyId, setRuleBusyId] = React.useState<string | null>(null);
  const [runningCheck, setRunningCheck] = React.useState(false);
  const [jobBusyId, setJobBusyId] = React.useState<string | null>(null);
  const [dispatchingJobs, setDispatchingJobs] = React.useState(false);
  const [scheduleBusyType, setScheduleBusyType] = React.useState<string | null>(
    null
  );
  const [disabledCategories, setDisabledCategories] = React.useState<string[]>(
    proactivePreferences.disabledCategories
  );
  const [proactiveAiEnabled, setProactiveAiEnabled] = React.useState(
    proactivePreferences.proactiveAiEnabled
  );
  const [proactiveAiBudget, setProactiveAiBudget] = React.useState(
    String(proactivePreferences.proactiveAiDailyBudget)
  );
  const [minSampleSize, setMinSampleSize] = React.useState(
    String(proactivePreferences.minPatternSampleSize)
  );
  const [inactivityDays, setInactivityDays] = React.useState(
    String(proactivePreferences.inactivityThresholdDays)
  );
  const [maxHomeRecs, setMaxHomeRecs] = React.useState(
    String(proactivePreferences.maxHomeRecommendations)
  );
  const [savingProactivePrefs, setSavingProactivePrefs] = React.useState(false);
  const [notifInApp, setNotifInApp] = React.useState(
    notificationPreferences.inAppEnabled
  );
  const [notifWebPush, setNotifWebPush] = React.useState(
    notificationPreferences.webPushEnabled
  );
  const [notifTimezone, setNotifTimezone] = React.useState(
    notificationPreferences.timezone
  );
  const [quietStart, setQuietStart] = React.useState(
    notificationPreferences.quietHoursStart
  );
  const [quietEnd, setQuietEnd] = React.useState(
    notificationPreferences.quietHoursEnd
  );
  const [minPushPriority, setMinPushPriority] = React.useState(
    notificationPreferences.minPushPriority
  );
  const [maxPushPerDay, setMaxPushPerDay] = React.useState(
    String(notificationPreferences.maxNonUrgentPushPerDay)
  );
  const [notifDailyBriefing, setNotifDailyBriefing] = React.useState(
    notificationPreferences.dailyBriefingEnabled
  );
  const [notifDeadlines, setNotifDeadlines] = React.useState(
    notificationPreferences.deadlineRemindersEnabled
  );
  const [notifCalendar, setNotifCalendar] = React.useState(
    notificationPreferences.calendarRemindersEnabled
  );
  const [notifRecs, setNotifRecs] = React.useState(
    notificationPreferences.recommendationNotificationsEnabled
  );
  const [notifSystem, setNotifSystem] = React.useState(
    notificationPreferences.systemAlertsEnabled
  );
  const [savingNotifPrefs, setSavingNotifPrefs] = React.useState(false);
  const [pushBusy, setPushBusy] = React.useState(false);
  const [permissionOverride, setPermissionOverride] = React.useState<
    "default" | "granted" | "denied" | null
  >(null);
  const detectedPushState = React.useSyncExternalStore(
    () => () => {},
    () => {
      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        return "unsupported" as const;
      }
      return Notification.permission;
    },
    () => "checking" as const
  );
  const browserPushState = permissionOverride ?? detectedPushState;

  const handleEnableBrowserPush = async () => {
    if (!vapidConfig.publicKey) {
      setFeedback({
        type: "error",
        message: "NEXT_PUBLIC_VAPID_PUBLIC_KEY is not configured on the server.",
      });
      return;
    }
    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      setPermissionOverride(permission);
      if (permission !== "granted") {
        setFeedback({
          type: "error",
          message: "Browser notification permission was not granted.",
        });
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const padding = "=".repeat((4 - (vapidConfig.publicKey.length % 4)) % 4);
      const base64 = (vapidConfig.publicKey + padding)
        .replace(/-/g, "+")
        .replace(/_/g, "/");
      const raw = atob(base64);
      const keyArray = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) keyArray[i] = raw.charCodeAt(i);

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyArray,
      });
      const json = sub.toJSON();
      const res = await fetch("/api/notifications/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Subscription registration failed.");
      }
      setFeedback({
        type: "ok",
        message: "Web Push enabled for this browser device.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to enable push.",
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableBrowserPush = async () => {
    setPushBusy(true);
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/notifications/subscriptions", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
      }
      setFeedback({
        type: "ok",
        message: "Web Push disabled for this browser device.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Failed to unsubscribe browser push.",
      });
    } finally {
      setPushBusy(false);
    }
  };
  const [scheduleEdits, setScheduleEdits] = React.useState<
    Record<string, { localTime: string; dailyAiBudget: string }>
  >(() =>
    Object.fromEntries(
      briefingSchedules.map((s) => [
        s.briefingType,
        {
          localTime: s.localTime,
          dailyAiBudget: String(s.dailyAiBudget),
        },
      ])
    )
  );
  const [jobIntervals, setJobIntervals] = React.useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        jobs.map((j) => [j.jobId, String(j.intervalMinutes)])
      )
  );
  const [ruleThresholds, setRuleThresholds] = React.useState<
    Record<string, string>
  >(() =>
    Object.fromEntries(
      rules
        .filter((r) => r.threshold !== undefined)
        .map((r) => [r.ruleId, String(r.threshold)])
    )
  );
  const [signingOut, setSigningOut] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);
  const [previewState, setPreviewState] = React.useState<PreviewState>("none");

  const oauthConnectedParam = searchParams.get("google_connected");
  const oauthErrorParam = searchParams.get("google_error");

  const handleSaveProfile = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    const result = await updateProfileSettingsAction({
      displayName,
      timezone,
      themePreference: theme,
      aiDailyLimit: Number.parseInt(aiDailyLimit, 10) || 20,
    });
    setSaving(false);

    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }

    setFeedback({
      type: "ok",
      message: "Settings saved to Neon PostgreSQL.",
    });
  };

  const handleVerifyGitHub = async () => {
    setGithubBusy("verify");
    setFeedback(null);
    const result = await verifyGitHubAction();
    setGithubBusy(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setSelectedRepos(result.data.selectedRepos);
    setFeedback({
      type: "ok",
      message: `Verified GitHub (@${result.data.login}). Tracking ${result.data.selectedRepos.length} repositories.`,
    });
  };

  const handleSyncGitHub = async () => {
    setGithubBusy("sync");
    setFeedback(null);
    const result = await syncGitHubAction();
    setGithubBusy(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `Synced ${result.data.syncedRepos} repos: ${result.data.insertedEvents} new events (${result.data.totalFetched} checked, 0 AI calls).`,
    });
  };

  const toggleRepoSelection = (fullName: string) => {
    setSelectedRepos((prev) => {
      if (prev.includes(fullName)) {
        return prev.filter((item) => item !== fullName);
      }
      if (prev.length >= 5) {
        return prev;
      }
      return [...prev, fullName];
    });
  };

  const handleSaveRepos = async () => {
    setGithubBusy("repos");
    setFeedback(null);
    const result = await updateGitHubReposAction({ repos: selectedRepos });
    setGithubBusy(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `Saved ${result.data.selectedRepos.length} tracked repositories.`,
    });
  };

  const handleSyncGoogle = async (service: GoogleServiceId) => {
    setGoogleBusy(`sync-${service}`);
    setFeedback(null);
    const result = await syncGoogleServiceAction({ service });
    setGoogleBusy(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setFeedback({ type: "ok", message: result.data.summary });
  };

  const handleDisconnectGoogle = async (service: GoogleServiceId) => {
    setGoogleBusy(`disconnect-${service}`);
    setFeedback(null);
    const result = await disconnectGoogleServiceAction({ service });
    setGoogleBusy(null);
    if (!result.ok) {
      setFeedback({ type: "error", message: result.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: result.data.revokedSharedToken
        ? "Disconnected and revoked shared Google OAuth token."
        : "Disconnected service; shared Google OAuth grant preserved for active Google services.",
    });
  };

  const handleRunIntelligenceCheck = async () => {
    setRunningCheck(true);
    setFeedback(null);
    const res = await runIntelligenceCheckAction();
    setRunningCheck(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `Observer + Rule Engine complete: ${res.data.rulesEvaluated} rules, ${res.data.insightsCreated} new, ${res.data.insightsResolved} resolved (0 AI calls).`,
    });
  };

  const handleToggleRule = async (rule: RuleConfigItem) => {
    setRuleBusyId(rule.ruleId);
    setFeedback(null);
    const thresholdRaw = ruleThresholds[rule.ruleId];
    const threshold = thresholdRaw ? Number.parseInt(thresholdRaw, 10) : undefined;
    const res = await updateRuleConfigAction({
      ruleId: rule.ruleId,
      enabled: !rule.enabled,
      threshold,
    });
    setRuleBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
    }
  };

  const handleSaveRuleThreshold = async (rule: RuleConfigItem) => {
    setRuleBusyId(rule.ruleId);
    setFeedback(null);
    const threshold = Number.parseInt(ruleThresholds[rule.ruleId] ?? "", 10);
    const res = await updateRuleConfigAction({
      ruleId: rule.ruleId,
      enabled: rule.enabled,
      threshold,
    });
    setRuleBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `Updated threshold for "${rule.name}".`,
    });
  };

  const handleDispatchDueJobs = async () => {
    setDispatchingJobs(true);
    setFeedback(null);
    const res = await dispatchDueJobsManualAction();
    setDispatchingJobs(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `Dispatcher (${res.data.status}): ${res.data.executed.length} executed, ${res.data.deferredCount} deferred (0 AI calls).`,
    });
  };

  const handleToggleJob = async (job: BackgroundJobItem) => {
    setJobBusyId(job.jobId);
    setFeedback(null);
    const res = await toggleJobAction({
      jobId: job.jobId,
      enabled: !job.enabled,
    });
    setJobBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
    }
  };

  const handleSaveJobInterval = async (job: BackgroundJobItem) => {
    setJobBusyId(job.jobId);
    setFeedback(null);
    const minutes = Number.parseInt(jobIntervals[job.jobId] ?? "", 10);
    const res = await updateJobIntervalAction({
      jobId: job.jobId,
      intervalMinutes: minutes,
    });
    setJobBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `Updated "${job.name}" interval to ${minutes}m.`,
    });
  };

  const handleRunJobNow = async (job: BackgroundJobItem) => {
    setJobBusyId(`run-${job.jobId}`);
    setFeedback(null);
    const res = await runJobNowAction({ jobId: job.jobId });
    setJobBusyId(null);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setFeedback({
      type: "ok",
      message: `${job.name}: ${res.data.status} — ${res.data.summary}`,
    });
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.replace("/auth/sign-in");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <PageContainer size="narrow" className="space-y-10">
      <PageHeader
        meta={`${profile.email} · ${timezone}`}
        badge="Neon Connected"
        title="Settings"
        description="Manage connected applications, owner profile, appearance, free-first quota limits, and security."
        actions={
          <Button
            type="button"
            variant="outline"
            disabled={signingOut}
            onClick={handleSignOut}
            className="min-h-11 gap-2"
          >
            <LogOut className="size-4" />
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </Button>
        }
      />

      {(feedback || oauthConnectedParam || oauthErrorParam) && (
        <div
          role={feedback?.type === "error" || oauthErrorParam ? "alert" : "status"}
          className={cn(
            "rounded-lg border px-3.5 py-2.5 font-mono text-xs",
            feedback?.type === "error" || oauthErrorParam
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-lavender/40 bg-lavender-soft text-foreground"
          )}
        >
          {feedback?.message ??
            (oauthConnectedParam
              ? `Connected ${oauthConnectedParam} with verified read-only scope.`
              : `Google OAuth notice: ${oauthErrorParam}`)}
        </div>
      )}

      {/* 1. Connected Applications */}
      <section aria-labelledby="integrations-heading">
        <SectionHeader
          title="Connected Applications (Read-Only)"
          action={
            <span className="font-mono text-[11px] text-lavender">
              0 AI calls for sync
            </span>
          }
        />

        <div id="integrations-heading" className="space-y-4">
          {/* Google Calendar, Gmail, Google Drive */}
          {googleServices.map((svc) => {
            const Icon = GOOGLE_SERVICE_ICON[svc.id];
            const isConnected = svc.status === "connected";
            const isError = svc.status === "error";

            return (
              <div
                key={svc.id}
                className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <Icon className="mt-0.5 size-4 shrink-0 text-lavender" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-foreground">
                          {svc.label}
                        </p>
                        <span
                          className={cn(
                            "rounded-md border px-2 py-0.5 font-mono text-[11px]",
                            isConnected
                              ? "border-lavender/40 bg-lavender-soft text-foreground"
                              : isError
                                ? "border-destructive/40 bg-destructive/10 text-destructive"
                                : "border-border bg-surface-subtle text-muted-foreground"
                          )}
                        >
                          {isConnected
                            ? "Connected"
                            : isError
                              ? "Reconnect Needed"
                              : googleOAuthReady
                                ? "Not Connected"
                                : "OAuth Missing"}
                        </span>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {svc.accountLabel
                          ? `Account: ${svc.accountLabel}`
                          : "Incremental read-only Google OAuth"}
                        {svc.lastSyncAt
                          ? ` · Last sync: ${svc.lastSyncAt}`
                          : " · Not synced yet"}
                      </p>

                      <p className="break-all font-mono text-[11px] text-muted-foreground/90">
                        Scope:{" "}
                        {svc.grantedScopes.length > 0
                          ? svc.grantedScopes.join(", ")
                          : svc.requiredScope}
                      </p>

                      {svc.lastError && (
                        <p className="font-mono text-[11px] text-destructive">
                          {svc.lastError}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    {isConnected && (
                      <Button
                        type="button"
                        disabled={googleBusy !== null}
                        onClick={() => handleSyncGoogle(svc.id)}
                        className="min-h-11 gap-1.5"
                      >
                        <RefreshCw
                          className={cn(
                            "size-4",
                            googleBusy === `sync-${svc.id}` && "animate-spin"
                          )}
                        />
                        <span>
                          {googleBusy === `sync-${svc.id}`
                            ? "Syncing..."
                            : "Sync Now"}
                        </span>
                      </Button>
                    )}

                    {googleOAuthReady && (
                      <a
                        href={`/api/integrations/google/connect?service=${svc.id}${isConnected || isError ? "&reconnect=1" : ""}`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                      >
                        <span>
                          {isConnected || isError ? "Reconnect" : "Connect"}
                        </span>
                      </a>
                    )}

                    {(isConnected || isError) && (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={googleBusy !== null}
                        onClick={() => handleDisconnectGoogle(svc.id)}
                        className="min-h-11 gap-1.5 text-muted-foreground hover:text-destructive"
                      >
                        <Unplug className="size-4" />
                        <span>Disconnect</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* GitHub */}
          <div className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <GitBranch className="mt-0.5 size-4 shrink-0 text-lavender" />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">
                      GitHub
                    </p>
                    <span
                      className={cn(
                        "rounded-md border px-2 py-0.5 font-mono text-[11px]",
                        github.status === "connected"
                          ? "border-lavender/40 bg-lavender-soft text-foreground"
                          : github.status === "error"
                            ? "border-destructive/40 bg-destructive/10 text-destructive"
                            : "border-border bg-surface-subtle text-muted-foreground"
                      )}
                    >
                      {github.status === "connected"
                        ? "Connected"
                        : github.status === "error"
                          ? "Error"
                          : github.tokenConfigured
                            ? "Ready to Verify"
                            : "Token Missing"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {github.accountLabel
                      ? `Account: @${github.accountLabel}`
                      : github.configuredUsername
                        ? `Configured user: @${github.configuredUsername}`
                        : "Fine-grained read-only token"}
                    {github.lastSyncAt
                      ? ` · Last sync: ${github.lastSyncAt}`
                      : " · Not synced yet"}
                  </p>
                  {github.lastError && (
                    <p className="font-mono text-[11px] text-destructive">
                      {github.lastError}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!github.tokenConfigured || githubBusy !== null}
                  onClick={handleVerifyGitHub}
                  className="min-h-11 gap-1.5"
                >
                  <Check className="size-4" />
                  <span>
                    {githubBusy === "verify" ? "Verifying..." : "Verify"}
                  </span>
                </Button>
                <Button
                  type="button"
                  disabled={!github.tokenConfigured || githubBusy !== null}
                  onClick={handleSyncGitHub}
                  className="min-h-11 gap-1.5"
                >
                  <RefreshCw
                    className={cn(
                      "size-4",
                      githubBusy === "sync" && "animate-spin"
                    )}
                  />
                  <span>{githubBusy === "sync" ? "Syncing..." : "Sync Now"}</span>
                </Button>
              </div>
            </div>

            {github.accessibleRepos.length > 0 && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-foreground">
                    Tracked repositories ({selectedRepos.length}/5 max)
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={githubBusy !== null}
                    onClick={handleSaveRepos}
                    className="min-h-10"
                  >
                    {githubBusy === "repos" ? "Saving..." : "Save Selection"}
                  </Button>
                </div>

                <div className="grid max-h-56 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {github.accessibleRepos.map((repo) => {
                    const checked = selectedRepos.includes(repo.fullName);
                    return (
                      <button
                        key={repo.fullName}
                        type="button"
                        onClick={() => toggleRepoSelection(repo.fullName)}
                        aria-pressed={checked}
                        className={cn(
                          "flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                          checked
                            ? "border-lavender/50 bg-lavender-soft text-foreground"
                            : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="truncate font-mono">
                          {repo.fullName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px]">
                          {repo.isPrivate ? "Private" : "Public"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Proactive Rules & Observer Engine */}
      <section aria-labelledby="rules-heading">
        <SectionHeader
          title="Observer & Rule Engine"
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={runningCheck}
              onClick={handleRunIntelligenceCheck}
              className="min-h-10 gap-1.5"
            >
              <RefreshCw
                className={cn("size-3.5", runningCheck && "animate-spin")}
              />
              <span>{runningCheck ? "Running..." : "Run Check (0 AI)"}</span>
            </Button>
          }
        />
        <div id="rules-heading" className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-4 text-xs text-muted-foreground sm:p-5">
            {lastExecution ? (
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span>Last check: {lastExecution.executedAt}</span>
                <span>
                  {lastExecution.rulesEvaluated} rules ·{" "}
                  {lastExecution.eventsObserved} observed ·{" "}
                  {lastExecution.insightsCreated} new ·{" "}
                  {lastExecution.insightsResolved} resolved
                </span>
              </div>
            ) : (
              <p className="font-mono">
                No intelligence check executed yet. Click &ldquo;Run Check&rdquo; to evaluate all enabled rules deterministically.
              </p>
            )}
          </div>

          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {rules.map((rule) => (
              <div
                key={rule.ruleId}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {rule.name}
                    </p>
                    <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {rule.source} · {rule.priority}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {rule.description}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {rule.threshold !== undefined && (
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={1}
                        max={365}
                        value={ruleThresholds[rule.ruleId] ?? ""}
                        onChange={(e) =>
                          setRuleThresholds((prev) => ({
                            ...prev,
                            [rule.ruleId]: e.target.value,
                          }))
                        }
                        aria-label={`Threshold for ${rule.name}`}
                        className="min-h-10 w-20 bg-background font-mono text-xs"
                      />
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {rule.thresholdUnit}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={ruleBusyId === rule.ruleId}
                        onClick={() => handleSaveRuleThreshold(rule)}
                        className="min-h-10 px-2 text-xs"
                      >
                        Set
                      </Button>
                    </div>
                  )}

                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    disabled={ruleBusyId === rule.ruleId}
                    onClick={() => handleToggleRule(rule)}
                    className={cn(
                      "min-h-10 rounded-lg border px-3 font-mono text-xs transition-colors",
                      rule.enabled
                        ? "border-lavender/50 bg-lavender-soft text-foreground"
                        : "border-border bg-surface-subtle text-muted-foreground"
                    )}
                  >
                    {rule.enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Automation & Background Jobs */}
      <section aria-labelledby="jobs-heading">
        <SectionHeader
          title="Automation & Background Jobs"
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={dispatchingJobs}
              onClick={handleDispatchDueJobs}
              className="min-h-10 gap-1.5"
            >
              <RefreshCw
                className={cn("size-3.5", dispatchingJobs && "animate-spin")}
              />
              <span>
                {dispatchingJobs ? "Dispatching..." : "Dispatch Due (0 AI)"}
              </span>
            </Button>
          }
        />

        <div id="jobs-heading" className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-border bg-surface p-4 text-xs text-muted-foreground sm:grid-cols-3 sm:p-5">
            <div>
              <p className="font-mono text-[11px]">Enabled Jobs</p>
              <p className="mt-0.5 font-mono text-foreground">
                {jobs.filter((j) => j.enabled).length} / {jobs.length}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Failed Jobs</p>
              <p className="mt-0.5 font-mono text-foreground">
                {jobs.filter((j) => j.status === "failed").length}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Last Execution</p>
              <p className="mt-0.5 font-mono text-foreground">
                {jobExecutions[0]?.startedAt ?? "None yet"}
              </p>
            </div>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {jobs.map((job) => (
              <div
                key={job.jobId}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {job.name}
                    </p>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-mono text-[10px]",
                        job.status === "failed"
                          ? "bg-destructive/10 text-destructive"
                          : job.enabled
                            ? "bg-surface-subtle text-muted-foreground"
                            : "bg-surface-subtle text-muted-foreground/70"
                      )}
                    >
                      {job.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {job.description}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Next: {job.nextRunAt}
                    {job.lastSuccessAt ? ` · Last OK: ${job.lastSuccessAt}` : ""}
                    {job.lastSummary ? ` · ${job.lastSummary}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <Input
                    type="number"
                    min={5}
                    max={10080}
                    value={jobIntervals[job.jobId] ?? ""}
                    onChange={(e) =>
                      setJobIntervals((prev) => ({
                        ...prev,
                        [job.jobId]: e.target.value,
                      }))
                    }
                    aria-label={`Interval minutes for ${job.name}`}
                    className="min-h-10 w-20 bg-background font-mono text-xs"
                  />
                  <span className="font-mono text-[11px] text-muted-foreground">
                    m
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={jobBusyId !== null}
                    onClick={() => handleSaveJobInterval(job)}
                    className="min-h-10 px-2 text-xs"
                  >
                    Set
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={jobBusyId !== null}
                    onClick={() => handleRunJobNow(job)}
                    className="min-h-10 px-2.5 text-xs"
                  >
                    {jobBusyId === `run-${job.jobId}` ? "..." : "Run"}
                  </Button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={job.enabled}
                    disabled={jobBusyId !== null}
                    onClick={() => handleToggleJob(job)}
                    className={cn(
                      "min-h-10 rounded-lg border px-2.5 font-mono text-xs transition-colors",
                      job.enabled
                        ? "border-lavender/50 bg-lavender-soft text-foreground"
                        : "border-border bg-surface-subtle text-muted-foreground"
                    )}
                  >
                    {job.enabled ? "Active" : "Paused"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {jobExecutions.length > 0 && (
            <div className="divide-y divide-border rounded-xl border border-border bg-surface">
              <div className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground sm:px-5">
                Recent Job Executions (0 AI calls)
              </div>
              {jobExecutions.slice(0, 6).map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-mono text-foreground">
                      {ex.jobId} · {ex.status} ({ex.trigger})
                    </p>
                    <p className="truncate text-muted-foreground">
                      {ex.sanitizedSummary || ex.errorCode || "Completed"}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {ex.durationMs}ms · {ex.startedAt}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3B. Daily Intelligence & Schedules */}
      <section aria-labelledby="daily-intelligence-heading">
        <SectionHeader
          title="Daily Intelligence & Schedules"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              Asia/Jakarta · Deterministic first
            </span>
          }
        />
        <div
          id="daily-intelligence-heading"
          className="divide-y divide-border rounded-xl border border-border bg-surface"
        >
          {briefingSchedules.map((item) => {
            const edit = scheduleEdits[item.briefingType] ?? {
              localTime: item.localTime,
              dailyAiBudget: String(item.dailyAiBudget),
            };
            const isBusy = scheduleBusyType === item.briefingType;
            return (
              <div
                key={item.briefingType}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {item.label}
                    </p>
                    {item.dayOfWeek === 0 && (
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        Sundays
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.lastGeneratedAt
                        ? `Last: ${item.lastGeneratedAt}`
                        : "Not generated yet"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="time"
                    aria-label={`${item.label} local time`}
                    value={edit.localTime}
                    onChange={(e) =>
                      setScheduleEdits((prev) => ({
                        ...prev,
                        [item.briefingType]: {
                          ...edit,
                          localTime: e.target.value,
                        },
                      }))
                    }
                    className="min-h-10 w-28 bg-background font-mono text-xs"
                  />
                  <Input
                    type="number"
                    min={0}
                    max={20}
                    aria-label={`${item.label} daily AI budget`}
                    value={edit.dailyAiBudget}
                    onChange={(e) =>
                      setScheduleEdits((prev) => ({
                        ...prev,
                        [item.briefingType]: {
                          ...edit,
                          dailyAiBudget: e.target.value,
                        },
                      }))
                    }
                    className="min-h-10 w-16 bg-background font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={async () => {
                      setScheduleBusyType(item.briefingType);
                      const res = await updateBriefingScheduleAction({
                        briefingType: item.briefingType,
                        enabled: item.enabled,
                        aiEnabled: item.aiEnabled,
                        localTime: edit.localTime,
                        dailyAiBudget: Number(edit.dailyAiBudget) || 0,
                      });
                      setScheduleBusyType(null);
                      setFeedback(
                        res.ok
                          ? {
                              type: "ok",
                              message: `Saved ${item.label} schedule (${edit.localTime}).`,
                            }
                          : { type: "error", message: res.error }
                      );
                    }}
                    className="min-h-10 text-xs"
                  >
                    Save
                  </Button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.aiEnabled}
                    disabled={isBusy}
                    onClick={async () => {
                      setScheduleBusyType(item.briefingType);
                      const res = await updateBriefingScheduleAction({
                        briefingType: item.briefingType,
                        enabled: item.enabled,
                        aiEnabled: !item.aiEnabled,
                        localTime: edit.localTime,
                        dailyAiBudget: Number(edit.dailyAiBudget) || 0,
                      });
                      setScheduleBusyType(null);
                      setFeedback(
                        res.ok
                          ? {
                              type: "ok",
                              message: `${item.label}: AI summary ${!item.aiEnabled ? "enabled" : "disabled"}.`,
                            }
                          : { type: "error", message: res.error }
                      );
                    }}
                    className={cn(
                      "min-h-10 rounded-lg border px-2.5 font-mono text-xs transition-colors",
                      item.aiEnabled
                        ? "border-lavender/50 bg-lavender-soft text-foreground"
                        : "border-border bg-surface-subtle text-muted-foreground"
                    )}
                  >
                    {item.aiEnabled ? "AI On" : "AI Off"}
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.enabled}
                    disabled={isBusy}
                    onClick={async () => {
                      setScheduleBusyType(item.briefingType);
                      const res = await updateBriefingScheduleAction({
                        briefingType: item.briefingType,
                        enabled: !item.enabled,
                        aiEnabled: item.aiEnabled,
                        localTime: edit.localTime,
                        dailyAiBudget: Number(edit.dailyAiBudget) || 0,
                      });
                      setScheduleBusyType(null);
                      setFeedback(
                        res.ok
                          ? {
                              type: "ok",
                              message: `${item.label} ${!item.enabled ? "enabled" : "paused"}.`,
                            }
                          : { type: "error", message: res.error }
                      );
                    }}
                    className={cn(
                      "min-h-10 rounded-lg border px-2.5 font-mono text-xs transition-colors",
                      item.enabled
                        ? "border-lavender/50 bg-lavender-soft text-foreground"
                        : "border-border bg-surface-subtle text-muted-foreground"
                    )}
                  >
                    {item.enabled ? "Active" : "Paused"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3C. Proactive Recommendations & Preferences */}
      <section aria-labelledby="proactive-prefs-heading">
        <SectionHeader
          title="Proactive Recommendations"
          action={
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Deterministic ranking · Human in control
            </span>
          }
        />
        <div
          id="proactive-prefs-heading"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label htmlFor="notif-timezone" className="text-xs font-medium text-foreground">
                Timezone
              </label>
              <Input
                id="notif-timezone"
                type="text"
                value={notifTimezone}
                onChange={(e) => setNotifTimezone(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="proactive-ai-budget" className="text-xs font-medium text-foreground">
                Proactive AI Budget / day
              </label>
              <Input
                id="proactive-ai-budget"
                type="number"
                min={0}
                max={10}
                value={proactiveAiBudget}
                onChange={(e) => setProactiveAiBudget(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="proactive-min-sample" className="text-xs font-medium text-foreground">
                Min Pattern Sample Size
              </label>
              <Input
                id="proactive-min-sample"
                type="number"
                min={2}
                max={20}
                value={minSampleSize}
                onChange={(e) => setMinSampleSize(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="proactive-inactivity-days" className="text-xs font-medium text-foreground">
                Project Inactivity (days)
              </label>
              <Input
                id="proactive-inactivity-days"
                type="number"
                min={1}
                max={60}
                value={inactivityDays}
                onChange={(e) => setInactivityDays(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="proactive-max-home" className="text-xs font-medium text-foreground">
                Max Home Recommendations
              </label>
              <Input
                id="proactive-max-home"
                type="number"
                min={1}
                max={10}
                value={maxHomeRecs}
                onChange={(e) => setMaxHomeRecs(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Enabled Recommendation Categories
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={proactiveAiEnabled}
                onClick={() => setProactiveAiEnabled((v) => !v)}
                className={cn(
                  "min-h-9 rounded-lg border px-2.5 font-mono text-xs transition-colors",
                  proactiveAiEnabled
                    ? "border-lavender/50 bg-lavender-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground"
                )}
              >
                Proactive AI: {proactiveAiEnabled ? "On" : "Off"}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RECOMMENDATION_CATEGORIES.map((cat) => {
                const disabled = disabledCategories.includes(cat);
                const meta = RECOMMENDATION_CATEGORY_META[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setDisabledCategories((prev) =>
                        prev.includes(cat)
                          ? prev.filter((c) => c !== cat)
                          : [...prev, cat]
                      )
                    }
                    className={cn(
                      "min-h-9 rounded-lg border px-2.5 text-xs transition-colors",
                      !disabled
                        ? "border-lavender/40 bg-lavender/10 text-foreground"
                        : "border-border bg-background text-muted-foreground line-through"
                    )}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
              disabled={savingProactivePrefs}
              onClick={async () => {
                setSavingProactivePrefs(true);
                const res = await updateRecommendationPreferencesAction({
                  disabledCategories,
                  proactiveAiEnabled,
                  proactiveAiDailyBudget: Number(proactiveAiBudget) || 0,
                  minPatternSampleSize: Number(minSampleSize) || 3,
                  inactivityThresholdDays: Number(inactivityDays) || 7,
                  maxHomeRecommendations: Number(maxHomeRecs) || 5,
                });
                setSavingProactivePrefs(false);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: "Saved proactive recommendation preferences.",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {savingProactivePrefs ? "Saving..." : "Save proactive preferences"}
            </Button>
          </div>
        </div>
      </section>

      {/* 3D. Notifications & Web Push */}
      <section aria-labelledby="notifications-settings-heading">
        <SectionHeader
          title="Notifications & Web Push"
          action={
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              VAPID Web Push · In-app fallback
            </span>
          }
        />
        <div
          id="notifications-settings-heading"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          {!vapidConfig.ready && (
            <StatusBanner
              kind="offline"
              title="Web Push VAPID credentials not active"
              description="In-app notifications remain active. To enable Web Push, generate VAPID keys once with `npx web-push generate-vapid-keys` and set NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, and WEB_PUSH_ENABLED=true in .env.local."
            />
          )}

          {browserPushState === "unsupported" && (
            <p className="font-mono text-xs text-muted-foreground">
              Browser Web Push is unsupported in this browser context; using in-app inbox only.
            </p>
          )}
          {browserPushState === "denied" && (
            <p className="font-mono text-xs text-amber-500">
              Notification permission is blocked in browser settings; re-enable it in site permissions to use Web Push.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {browserPushState !== "unsupported" &&
              browserPushState !== "denied" && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pushBusy || !vapidConfig.ready}
                    onClick={handleEnableBrowserPush}
                    className="min-h-10 text-xs"
                  >
                    Enable Push on This Device
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={pushBusy}
                    onClick={handleDisableBrowserPush}
                    className="min-h-10 text-xs"
                  >
                    Disable Push
                  </Button>
                </>
              )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pushBusy}
              onClick={async () => {
                setPushBusy(true);
                const res = await sendTestNotificationAction();
                setPushBusy(false);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: `Test notification created (Web Push accepted by ${res.data.sent} device(s)).`,
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              Send Test Notification
            </Button>
          </div>

          {pushDevices.length > 0 && (
            <div className="divide-y divide-border rounded-lg border border-border bg-background">
              {pushDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {dev.deviceLabel}{" "}
                      <span className="font-mono text-[10px] text-muted-foreground">
                        ({dev.status})
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {dev.lastError ||
                        (dev.lastSuccessAt
                          ? `Last delivered: ${dev.lastSuccessAt}`
                          : "Ready for delivery")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await removePushSubscriptionAction(dev.id);
                      router.refresh();
                    }}
                    className="min-h-9 text-xs text-muted-foreground"
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label htmlFor="notif-timezone" className="text-xs font-medium text-foreground">
                Timezone
              </label>
              <Input
                id="notif-timezone"
                type="text"
                value={notifTimezone}
                onChange={(e) => setNotifTimezone(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="notif-quiet-start" className="text-xs font-medium text-foreground">
                Quiet Hours Start
              </label>
              <Input
                id="notif-quiet-start"
                type="time"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="notif-quiet-end" className="text-xs font-medium text-foreground">
                Quiet Hours End
              </label>
              <Input
                id="notif-quiet-end"
                type="time"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="notif-min-priority" className="text-xs font-medium text-foreground">
                Min Push Priority
              </label>
              <select
                id="notif-min-priority"
                value={minPushPriority}
                onChange={(e) => setMinPushPriority(e.target.value)}
                className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground"
              >
                <option value="critical">critical</option>
                <option value="high">high</option>
                <option value="medium">medium</option>
                <option value="low">low</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="notif-max-day" className="text-xs font-medium text-foreground">
                Max Non-Urgent Push / day
              </label>
              <Input
                id="notif-max-day"
                type="number"
                min={0}
                max={50}
                value={maxPushPerDay}
                onChange={(e) => setMaxPushPerDay(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
            {[
              { label: "In-App", val: notifInApp, set: setNotifInApp },
              { label: "Web Push", val: notifWebPush, set: setNotifWebPush },
              { label: "Briefings", val: notifDailyBriefing, set: setNotifDailyBriefing },
              { label: "Deadlines", val: notifDeadlines, set: setNotifDeadlines },
              { label: "Calendar", val: notifCalendar, set: setNotifCalendar },
              { label: "Recommendations", val: notifRecs, set: setNotifRecs },
              { label: "System Alerts", val: notifSystem, set: setNotifSystem },
            ].map((toggle) => (
              <button
                key={toggle.label}
                type="button"
                role="switch"
                aria-checked={toggle.val}
                onClick={() => toggle.set((v) => !v)}
                className={cn(
                  "min-h-9 rounded-lg border px-2.5 text-xs transition-colors",
                  toggle.val
                    ? "border-lavender/40 bg-lavender/10 text-foreground"
                    : "border-border bg-background text-muted-foreground"
                )}
              >
                {toggle.label}: {toggle.val ? "On" : "Off"}
              </button>
            ))}
          </div>

          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
              disabled={savingNotifPrefs}
              onClick={async () => {
                setSavingNotifPrefs(true);
                const res = await updateNotificationPreferencesAction({
                  inAppEnabled: notifInApp,
                  webPushEnabled: notifWebPush,
                  timezone: notifTimezone,
                  quietHoursStart: quietStart,
                  quietHoursEnd: quietEnd,
                  minPushPriority,
                  maxNonUrgentPushPerDay: Number(maxPushPerDay) || 5,
                  disabledCategories: notificationPreferences.disabledCategories,
                  dailyBriefingEnabled: notifDailyBriefing,
                  deadlineRemindersEnabled: notifDeadlines,
                  calendarRemindersEnabled: notifCalendar,
                  recommendationNotificationsEnabled: notifRecs,
                  systemAlertsEnabled: notifSystem,
                });
                setSavingNotifPrefs(false);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: "Saved notification & Web Push preferences.",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {savingNotifPrefs ? "Saving..." : "Save notification preferences"}
            </Button>
          </div>
        </div>
      </section>

      {/* 4. Owner Profile & Preferences — Persisted to Neon */}
      <section aria-labelledby="profile-heading">
        <SectionHeader
          title="Owner Profile & Preferences"
          action={
            <span className="font-mono text-[11px] text-lavender">
              Persisted
            </span>
          }
        />
        <form
          id="profile-heading"
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="settings-display-name"
                className="text-xs font-medium text-foreground"
              >
                Display name
              </label>
              <Input
                id="settings-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="min-h-11 bg-background"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-timezone"
                className="text-xs font-medium text-foreground"
              >
                Timezone (IANA)
              </label>
              <Input
                id="settings-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Asia/Jakarta"
                className="min-h-11 bg-background font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-ai-limit"
              className="text-xs font-medium text-foreground"
            >
              Daily AI request limit (Gemini Free-First Guardrail)
            </label>
            <Input
              id="settings-ai-limit"
              type="number"
              min={0}
              max={200}
              value={aiDailyLimit}
              onChange={(e) => setAiDailyLimit(e.target.value)}
              className="min-h-11 max-w-44 bg-background font-mono"
            />
          </div>

          <div className="grid gap-3 rounded-lg border border-border bg-surface-subtle p-3.5 text-xs text-muted-foreground sm:grid-cols-3">
            <div>
              <p className="font-mono text-[11px]">Today&apos;s Requests</p>
              <p className="mt-0.5 font-mono text-foreground">
                {aiMonitoring.usedToday} / {aiMonitoring.dailyLimit}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Tokens Today</p>
              <p className="mt-0.5 font-mono text-foreground">
                {aiMonitoring.tokensToday}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Active Model</p>
              <p className="mt-0.5 font-mono text-foreground">
                {aiMonitoring.model} (max {aiMonitoring.maxSteps} steps)
              </p>
            </div>
          </div>

          <div className="flex justify-end border-t border-border pt-3">
            <Button type="submit" disabled={saving} className="min-h-11 px-4">
              {saving ? "Saving..." : "Save settings"}
            </Button>
          </div>
        </form>
      </section>

      {/* 3. Appearance */}
      <section aria-labelledby="appearance-heading">
        <SectionHeader title="Appearance" />
        <div
          id="appearance-heading"
          className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">Color theme</p>
            <p className="text-xs text-muted-foreground">
              Dark mode is the Blueprint default; light mode preserves the same
              monochrome + lavender contrast hierarchy.
            </p>
          </div>
          <div
            className="flex shrink-0 gap-2"
            role="radiogroup"
            aria-label="Color theme"
          >
            <button
              type="button"
              role="radio"
              aria-checked={theme === "dark"}
              onClick={() => setTheme("dark")}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors",
                theme === "dark"
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              <Moon className="size-4" />
              Dark
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={theme === "light"}
              onClick={() => setTheme("light")}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors",
                theme === "light"
                  ? "border-lavender/50 bg-lavender-soft text-foreground"
                  : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
              )}
            >
              <Sun className="size-4" />
              Light
            </button>
          </div>
        </div>
      </section>

      {/* 4. Security & Isolation */}
      <section aria-labelledby="privacy-heading">
        <SectionHeader
          title="Security & Isolation"
          action={
            <span className="font-mono text-[11px] text-lavender">Active</span>
          }
        />
        <div
          id="privacy-heading"
          className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <Shield className="mt-0.5 size-4 shrink-0 text-lavender" />
            <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
              <p className="text-sm font-medium text-foreground">
                Single-owner isolation &amp; Google Workspace privacy
              </p>
              <p>
                All routes and server mutations verify your authenticated
                session on the server. OAuth tokens are AES-256-GCM encrypted
                before storage. Gmail and Google Drive data are excluded from
                external Gemini AI processing by default.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Mandatory UI States Preview */}
      <section aria-labelledby="states-preview-heading">
        <SectionHeader
          title="System State Previews"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              UI QA
            </span>
          }
        />
        <div id="states-preview-heading" className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "none", label: "Hidden" },
                { id: "loading", label: "Loading" },
                { id: "empty", label: "Empty" },
                { id: "offline", label: "Offline" },
                { id: "error", label: "Error" },
                { id: "quota", label: "Quota Exhausted" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreviewState(item.id)}
                className={cn(
                  "min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors",
                  previewState === item.id
                    ? "border-lavender/50 bg-lavender-soft text-foreground"
                    : "border-border bg-surface-subtle text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {previewState === "loading" && <LoadingState variant="briefing" />}
          {previewState === "empty" && (
            <EmptyState
              title="No items captured yet"
              description="Capture a quick note or task to start building your personal memory."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewState("none")}
                  className="min-h-11"
                >
                  Dismiss preview
                </Button>
              }
            />
          )}
          {previewState === "offline" && (
            <StatusBanner
              kind="offline"
              title="You are currently offline"
              description="Showing cached app shell. Changes will pause until connection returns."
            />
          )}
          {previewState === "error" && (
            <StatusBanner
              kind="error"
              title="Unable to complete request"
              description="Existing records are preserved. Retry safely or continue managing local tasks."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewState("none")}
                  className="min-h-11"
                >
                  Dismiss
                </Button>
              }
            />
          )}
          {previewState === "quota" && (
            <StatusBanner
              kind="quota-exhausted"
              title="Daily AI quota reached"
              description="New AI calls are paused until tomorrow. Briefings use deterministic templates and all CRUD features remain active."
            />
          )}
        </div>
      </section>

      {/* Data & Backup */}
      <section aria-labelledby="backup-heading" className="space-y-4">
        <SectionHeader title="App & Data" />
        <InstallCard />
        <div
          id="backup-heading"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">
              Personal Workspace JSON Export
            </p>
            <p className="text-xs text-muted-foreground">
              Download your projects, tasks, goals, memories, briefings, recommendations, and activity logs. OAuth tokens and secrets are excluded.
            </p>
          </div>
          <a
            href="/api/export"
            download
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-subtle px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            Download JSON Backup
          </a>
        </div>
      </section>
    </PageContainer>
  );
}
