"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  FileText,
  Gauge,
  GitBranch,
  Link2,
  LogOut,
  Mail,
  Mic,
  Moon,
  Palette,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Unplug,
  User,
  Wrench,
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
import { VoiceSettingsPanel } from "@/components/settings/voice-settings-panel";
import type { VoiceSettingsConfig } from "@/core/voice/types";
import { authClient } from "@/lib/auth/client";
import { updateProfileSettingsAction } from "@/lib/workspace/actions";
import {
  disconnectGoogleServiceAction,
  syncGitHubAction,
  syncGoogleServiceAction,
  toggleGoogleCalendarWriteAction,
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
  updateNotificationPreferencesAction,
} from "@/lib/workspace/notification-actions";
import { sendTestNotificationAction } from "@/lib/workspace/diagnostic-actions";
import {
  cancelAllPendingProposalsAction,
  emergencyPauseAiAction,
  emergencyPauseJobsAction,
} from "@/lib/workspace/safety-actions";
import {
  toggleSpecializedAgentAction,
  updateAgentSettingsAction,
} from "@/lib/workspace/agent-actions";
import type { DetailedAiMonitoringData } from "@/core/ai/budget-manager";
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

export interface SystemHealthSummary {
  databaseStatus: string;
  schedulerStatus: string;
  aiStatus: string;
  integrationsStatus: string;
  pushStatus: string;
  lastSuccessAt: string | null;
  failedJobsCount: number;
  pendingProposalsCount: number;
  allJobsPaused: boolean;
  aiPaused: boolean;
}

export interface SpecializedAgentSettingsItem {
  agentId: string;
  name: string;
  description: string;
  version: string;
  enabled: boolean;
  emergencyPaused: boolean;
  allowedCapabilities: string[];
  allowedTools: string[];
  limitations: string[];
}

export interface AgentSettingsItem {
  name: string;
  version: string;
  enabled: boolean;
  emergencyPaused: boolean;
  dailyRunLimit: number;
  perRunAiLimit: number;
  maxSteps: number;
  approvalPolicy: string;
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
    detailed: DetailedAiMonitoringData;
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
  agentSettings: AgentSettingsItem;
  specializedAgents: SpecializedAgentSettingsItem[];
  systemHealth: SystemHealthSummary;
  voiceSettings: VoiceSettingsConfig;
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
  agentSettings,
  specializedAgents,
  systemHealth,
  voiceSettings,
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
  const [safetyBusy, setSafetyBusy] = React.useState<string | null>(null);
  const [agentEnabled, setAgentEnabled] = React.useState(agentSettings.enabled);
  const [agentEmergencyPaused, setAgentEmergencyPaused] = React.useState(
    agentSettings.emergencyPaused
  );
  const [agentDailyLimit, setAgentDailyLimit] = React.useState(
    String(agentSettings.dailyRunLimit)
  );
  const [agentPerRunAi, setAgentPerRunAi] = React.useState(
    String(agentSettings.perRunAiLimit)
  );
  const [agentMaxSteps, setAgentMaxSteps] = React.useState(
    String(agentSettings.maxSteps)
  );
  const [savingAgent, setSavingAgent] = React.useState(false);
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
  const [swStatus, setSwStatus] = React.useState<
    "checking" | "active" | "missing" | "unsupported"
  >("checking");
  const [subStatus, setSubStatus] = React.useState<
    "checking" | "subscribed" | "unsubscribed" | "unsupported"
  >("checking");

  const refreshPushClientStatus = React.useCallback(async () => {
    await Promise.resolve();
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setSwStatus("unsupported");
      setSubStatus("unsupported");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        setSwStatus("missing");
        setSubStatus("unsubscribed");
        return;
      }
      setSwStatus(reg.active ? "active" : "missing");
      const sub = await reg.pushManager.getSubscription();
      setSubStatus(sub ? "subscribed" : "unsubscribed");
    } catch {
      setSwStatus("missing");
      setSubStatus("unsubscribed");
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    const check = async () => {
      await Promise.resolve();
      if (!active) return;
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        setSwStatus("unsupported");
        setSubStatus("unsupported");
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!active) return;
        if (!reg) {
          setSwStatus("missing");
          setSubStatus("unsubscribed");
          return;
        }
        setSwStatus(reg.active ? "active" : "missing");
        const sub = await reg.pushManager.getSubscription();
        if (!active) return;
        setSubStatus(sub ? "subscribed" : "unsubscribed");
      } catch {
        if (!active) return;
        setSwStatus("missing");
        setSubStatus("unsubscribed");
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  const handleEnableBrowserPush = async () => {
    if (!vapidConfig.publicKey) {
      setFeedback({
        type: "error",
        message: "NEXT_PUBLIC_VAPID_PUBLIC_KEY belum dikonfigurasi di server.",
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
          message:
            "Izin notifikasi browser tidak diberikan. Aktifkan izin di pengaturan situs Chrome.",
        });
        return;
      }
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js");
      }
      reg = await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const padding = "=".repeat((4 - (vapidConfig.publicKey.length % 4)) % 4);
        const base64 = (vapidConfig.publicKey + padding)
          .replace(/-/g, "+")
          .replace(/_/g, "/");
        const raw = atob(base64);
        const keyArray = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) keyArray[i] = raw.charCodeAt(i);

        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyArray,
        });
      }

      const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
      const ua = navigator.userAgent;
      const deviceLabel = /Android/i.test(ua)
        ? isStandalone
          ? "Android Chrome (PWA)"
          : "Android Chrome"
        : /Mobile|iPhone|iPad/i.test(ua)
          ? isStandalone
            ? "Mobile Browser (PWA)"
            : "Mobile Browser"
          : isStandalone
            ? "Desktop (PWA)"
            : "Desktop Browser";

      const json = sub.toJSON();
      const res = await fetch("/api/notifications/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          deviceLabel,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Gagal menyimpan langganan push.");
      }
      await refreshPushClientStatus();
      setFeedback({
        type: "ok",
        message: `Notifikasi perangkat (${deviceLabel}) aktif dan tersimpan.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal mengaktifkan notifikasi perangkat.",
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
  const activeSection =
    searchParams.get("section") ||
    (oauthConnectedParam || oauthErrorParam ? "integrations" : null);
  const selectedApp = searchParams.get("app");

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
        badge="Terhubung"
        title="Profil & Pengaturan"
        description="Kelola aplikasi terhubung, notifikasi, suara, personalisasi, penggunaan AI, privasi, dan kondisi sistem."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/activity"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <span>Riwayat Pekerjaan</span>
            </Link>
            <Button
              type="button"
              variant="outline"
              disabled={signingOut}
              onClick={handleSignOut}
              className="min-h-11 gap-2"
            >
              <LogOut className="size-4" />
              <span>{signingOut ? "Keluar..." : "Keluar"}</span>
            </Button>
          </div>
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
              ? `Terhubung ke ${oauthConnectedParam} dengan izin baca-saja terverifikasi.`
              : `Pemberitahuan Google OAuth: ${oauthErrorParam}`)}
        </div>
      )}

      {!activeSection ? (
        <div className="space-y-6">
          {[
            {
              group: "Preferensi",
              items: [
                { id: "account", label: "Akun dan personalisasi", icon: User },
                {
                  id: "integrations",
                  label: "Aplikasi terhubung",
                  icon: Link2,
                  badge: `${
                    googleServices.filter((s) => s.status === "connected")
                      .length + (github.status === "connected" ? 1 : 0)
                  }/4`,
                },
                { id: "notifications", label: "Notifikasi", icon: Bell },
                { id: "voice", label: "Suara dan bahasa", icon: Mic },
                { id: "appearance", label: "Tampilan", icon: Palette },
              ],
            },
            {
              group: "Sistem",
              items: [
                { id: "automation", label: "Otomatisasi", icon: Clock },
                { id: "agents", label: "Aktivitas agen", icon: Sparkles },
                { id: "capabilities", label: "Kemampuan JAWIR", icon: Wrench, href: "/settings/capabilities" },
                { id: "diagnostics", label: "Diagnostik", icon: Gauge, href: "/settings/diagnostics" },
                { id: "ai_usage", label: "Penggunaan AI", icon: Gauge },
                {
                  id: "privacy",
                  label: "Privasi dan keamanan",
                  icon: Shield,
                },
                {
                  id: "advanced",
                  label: "Pengaturan lanjutan",
                  icon: SlidersHorizontal,
                },
              ],
            },
          ].map((grp) => (
            <section key={grp.group} className="space-y-2">
              <h2 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {grp.group}
              </h2>
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        router.push(
                          "href" in item && typeof item.href === "string"
                            ? item.href
                            : `/settings?section=${item.id}`
                        )
                      }
                      className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate text-sm font-medium text-foreground">
                          {item.label}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {"badge" in item && item.badge && (
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                selectedApp
                  ? router.push("/settings?section=integrations")
                  : router.push("/settings")
              }
              className="min-h-11 gap-2 px-2 text-sm font-medium"
            >
              <ArrowLeft className="size-4" />
              <span>
                {selectedApp
                  ? "Kembali ke Aplikasi terhubung"
                  : "Kembali ke Pengaturan"}
              </span>
            </Button>
          </div>

      {/* 1. Connected Applications */}
      {activeSection === "integrations" && (
      <section aria-labelledby="integrations-heading">
        <SectionHeader
          title="Aplikasi Terhubung (Baca-Saja)"
          action={
            <span className="font-mono text-[11px] text-lavender">
              0 panggilan AI untuk sinkronisasi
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
                            ? "Terhubung"
                            : isError
                              ? "Perlu Hubungkan Ulang"
                              : googleOAuthReady
                                ? "Belum Terhubung"
                                : "OAuth Belum Siap"}
                        </span>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {svc.accountLabel
                          ? `Akun: ${svc.accountLabel}`
                          : "Google OAuth baca-saja bertahap"}
                        {svc.lastSyncAt
                          ? ` · Sinkron terakhir: ${svc.lastSyncAt}`
                          : " · Belum disinkronkan"}
                      </p>

                      <p className="break-all font-mono text-[11px] text-muted-foreground/90">
                        Izin:{" "}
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
                            ? "Menyinkronkan..."
                            : "Sinkronkan Sekarang"}
                        </span>
                      </Button>
                    )}

                    {googleOAuthReady && (
                      <a
                        href={`/api/integrations/google/connect?service=${svc.id}${isConnected || isError ? "&reconnect=1" : ""}`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                      >
                        <span>
                          {isConnected || isError ? "Hubungkan Ulang" : "Hubungkan"}
                        </span>
                      </a>
                    )}

                    {svc.id === "google_calendar" && isConnected && googleOAuthReady && (
                      svc.grantedScopes.includes("https://www.googleapis.com/auth/calendar.events.owned") ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={googleBusy !== null}
                          onClick={async () => {
                            setGoogleBusy("cal-write-off");
                            await toggleGoogleCalendarWriteAction(false);
                            setGoogleBusy(null);
                            router.refresh();
                          }}
                          className="min-h-11 gap-1.5"
                        >
                          <span>Nonaktifkan Hak Tulis</span>
                        </Button>
                      ) : (
                        <a
                          href="/api/integrations/google/connect?service=google_calendar&capability=calendar_write"
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 text-sm font-medium text-foreground transition-colors hover:bg-primary/20"
                        >
                          <span>Aktifkan Pengelolaan Agenda</span>
                        </a>
                      )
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
                        <span>Putuskan</span>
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
                        ? "Terhubung"
                        : github.status === "error"
                          ? "Galat"
                          : github.tokenConfigured
                            ? "Siap Diverifikasi"
                            : "Token Belum Ada"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {github.accountLabel
                      ? `Akun: @${github.accountLabel}`
                      : github.configuredUsername
                        ? `Pengguna terkonfigurasi: @${github.configuredUsername}`
                        : "Token baca-saja fine-grained"}
                    {github.lastSyncAt
                      ? ` · Sinkron terakhir: ${github.lastSyncAt}`
                      : " · Belum disinkronkan"}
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
                    {githubBusy === "verify" ? "Memverifikasi..." : "Verifikasi"}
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
                  <span>{githubBusy === "sync" ? "Menyinkronkan..." : "Sinkronkan Sekarang"}</span>
                </Button>
              </div>
            </div>

            {github.accessibleRepos.length > 0 && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-foreground">
                    Repositori dipantau (maks {selectedRepos.length}/5)
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={githubBusy !== null}
                    onClick={handleSaveRepos}
                    className="min-h-10"
                  >
                    {githubBusy === "repos" ? "Menyimpan..." : "Simpan Pilihan"}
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
      )}

      {/* 2. Proactive Rules & Observer Engine */}
      {activeSection === "automation" && (
      <section aria-labelledby="rules-heading">
        <SectionHeader
          title="Pengamat & Mesin Aturan"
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
              <span>{runningCheck ? "Menjalankan..." : "Periksa (0 AI)"}</span>
            </Button>
          }
        />
        <div id="rules-heading" className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-4 text-xs text-muted-foreground sm:p-5">
            {lastExecution ? (
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span>Pemeriksaan terakhir: {lastExecution.executedAt}</span>
                <span>
                  {lastExecution.rulesEvaluated} aturan ·{" "}
                  {lastExecution.eventsObserved} diamati ·{" "}
                  {lastExecution.insightsCreated} baru ·{" "}
                  {lastExecution.insightsResolved} selesai
                </span>
              </div>
            ) : (
              <p className="font-mono">
                Belum ada pemeriksaan kecerdasan. Klik &ldquo;Periksa (0 AI)&rdquo; untuk mengevaluasi seluruh aturan secara deterministik.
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
                        Simpan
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
                    {rule.enabled ? "Aktif" : "Nonaktif"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* 3. Automation & Background Jobs */}
      {activeSection === "automation" && (
      <section aria-labelledby="jobs-heading">
        <SectionHeader
          title="Otomatisasi & Pekerjaan Latar"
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
                {dispatchingJobs ? "Menjalankan..." : "Jalankan Jatuh Tempo (0 AI)"}
              </span>
            </Button>
          }
        />

        <div id="jobs-heading" className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-border bg-surface p-4 text-xs text-muted-foreground sm:grid-cols-3 sm:p-5">
            <div>
              <p className="font-mono text-[11px]">Pekerjaan Aktif</p>
              <p className="mt-0.5 font-mono text-foreground">
                {jobs.filter((j) => j.enabled).length} / {jobs.length}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Pekerjaan Gagal</p>
              <p className="mt-0.5 font-mono text-foreground">
                {jobs.filter((j) => j.status === "failed").length}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px]">Eksekusi Terakhir</p>
              <p className="mt-0.5 font-mono text-foreground">
                {jobExecutions[0]?.startedAt ?? "Belum ada"}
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
                    Simpan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={jobBusyId !== null}
                    onClick={() => handleRunJobNow(job)}
                    className="min-h-10 px-2.5 text-xs"
                  >
                    {jobBusyId === `run-${job.jobId}` ? "..." : "Jalankan"}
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
                    {job.enabled ? "Aktif" : "Dijeda"}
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
      )}

      {/* 3B. Daily Intelligence & Schedules */}
      {activeSection === "automation" && (
      <section aria-labelledby="daily-intelligence-heading">
        <SectionHeader
          title="Kecerdasan Harian & Jadwal"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              Asia/Jakarta · Deterministik lebih dulu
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
                              message: `${item.label}: ringkasan AI ${!item.aiEnabled ? "diaktifkan" : "dinonaktifkan"}.`,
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
                    {item.aiEnabled ? "AI Aktif" : "AI Nonaktif"}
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
                              message: `${item.label} ${!item.enabled ? "diaktifkan" : "dijeda"}.`,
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
                    {item.enabled ? "Aktif" : "Dijeda"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* 3C. Proactive Recommendations & Preferences */}
      {activeSection === "automation" && (
      <section aria-labelledby="proactive-prefs-heading">
        <SectionHeader
          title="Rekomendasi Proaktif"
          action={
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Pemeringkatan deterministik · Kendali di pemilik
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
                Zona Waktu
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
                Kuota AI Proaktif / hari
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
                Min. Sampel Pola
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
                Proyek Tidak Aktif (hari)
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
                Maks. Rekomendasi Beranda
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
                Kategori Rekomendasi Aktif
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
                        message: "Preferensi rekomendasi proaktif disimpan.",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {savingProactivePrefs ? "Menyimpan..." : "Simpan preferensi proaktif"}
            </Button>
          </div>
        </div>
      </section>
      )}

      {/* 3D. Notifications & Web Push */}
      {activeSection === "notifications" && (
      <section aria-labelledby="notifications-settings-heading">
        <SectionHeader
          title="Notifikasi & Web Push"
          action={
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Web Push VAPID · Cadangan dalam aplikasi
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
              title="Kredensial VAPID Web Push belum aktif"
              description="Notifikasi dalam aplikasi tetap aktif. Untuk mengaktifkan Web Push, buat kunci VAPID dengan `npx web-push generate-vapid-keys` lalu isi NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, dan WEB_PUSH_ENABLED=true di .env.local."
            />
          )}

          {browserPushState === "unsupported" && (
            <p className="font-mono text-xs text-muted-foreground">
              Web Push tidak didukung di browser ini; menggunakan kotak masuk dalam aplikasi.
            </p>
          )}
          {browserPushState === "denied" && (
            <p className="font-mono text-xs text-amber-500">
              Izin notifikasi diblokir di pengaturan browser; aktifkan kembali di izin situs untuk memakai Web Push.
            </p>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface-subtle px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Izin Browser</p>
              <p className="font-mono text-xs font-medium text-foreground">
                {browserPushState === "granted"
                  ? "Diizinkan (granted)"
                  : browserPushState === "denied"
                    ? "Diblokir (denied)"
                    : browserPushState === "unsupported"
                      ? "Tidak didukung"
                      : browserPushState === "checking"
                        ? "Memeriksa..."
                        : "Belum diminta"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-subtle px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Service Worker</p>
              <p className="font-mono text-xs font-medium text-foreground">
                {swStatus === "active"
                  ? "Aktif (/sw.js)"
                  : swStatus === "missing"
                    ? "Belum terdaftar"
                    : swStatus === "unsupported"
                      ? "Tidak didukung"
                      : "Memeriksa..."}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-subtle px-3 py-2">
              <p className="text-[11px] text-muted-foreground">
                Push Subscription
              </p>
              <p className="font-mono text-xs font-medium text-foreground">
                {subStatus === "subscribed"
                  ? `Terdaftar (${pushDevices.length} perangkat)`
                  : subStatus === "unsubscribed"
                    ? `Belum terdaftar (${pushDevices.length} di DB)`
                    : subStatus === "unsupported"
                      ? "Tidak didukung"
                      : "Memeriksa..."}
              </p>
            </div>
          </div>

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
                    Aktifkan Notifikasi Perangkat
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={pushBusy}
                    onClick={handleDisableBrowserPush}
                    className="min-h-10 text-xs"
                  >
                    Nonaktifkan Push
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
                setFeedback({
                  type: res.ok ? "ok" : "error",
                  message: res.message,
                });
                router.refresh();
              }}
              className="min-h-10 text-xs"
            >
              Kirim Notifikasi Pengujian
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
                          ? `Terkirim terakhir: ${dev.lastSuccessAt}`
                          : "Siap menerima")}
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
                    Hapus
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
                Mulai Jam Tenang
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
                Akhir Jam Tenang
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
                Min. Prioritas Push
              </label>
              <select
                id="notif-min-priority"
                value={minPushPriority}
                onChange={(e) => setMinPushPriority(e.target.value)}
                className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground"
              >
                <option value="critical">kritis</option>
                <option value="high">tinggi</option>
                <option value="medium">sedang</option>
                <option value="low">rendah</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="notif-max-day" className="text-xs font-medium text-foreground">
                Maks. Push Non-Mendesak / hari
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
              { label: "Notifikasi Aplikasi", val: notifInApp, set: setNotifInApp },
              { label: "Notifikasi Perangkat (Push)", val: notifWebPush, set: setNotifWebPush },
              { label: "Briefing Pagi & Rekap Malam", val: notifDailyBriefing, set: setNotifDailyBriefing },
              { label: "Pengingat Tugas & Deadline", val: notifDeadlines, set: setNotifDeadlines },
              { label: "Pengingat Agenda", val: notifCalendar, set: setNotifCalendar },
              { label: "Progress & Saran Harian", val: notifRecs, set: setNotifRecs },
              { label: "Peringatan Sistem", val: notifSystem, set: setNotifSystem },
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
                        message: "Preferensi notifikasi & Web Push disimpan.",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {savingNotifPrefs ? "Menyimpan..." : "Simpan preferensi notifikasi"}
            </Button>
          </div>
        </div>
      </section>
      )}

      {/* 4. Owner Profile & Preferences — Persisted to Neon */}
      {(activeSection === "account" || activeSection === "ai_usage") && (
      <section aria-labelledby="profile-heading">
        <SectionHeader
          title="Profil Pemilik & Preferensi"
          action={
            <span className="font-mono text-[11px] text-lavender">
              Tersimpan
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
                Nama tampilan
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
                Zona Waktu (IANA)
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
              Batas permintaan AI harian (Batas Gratis Gemini)
            </label>
            <Input
              id="settings-ai-limit"
              type="number"
              min={0}
              max={500}
              value={aiDailyLimit}
              onChange={(e) => setAiDailyLimit(e.target.value)}
              className="min-h-11 max-w-44 bg-background font-mono"
            />
          </div>

          {/* Model & AI Usage Budget Section */}
          <div className="space-y-3 rounded-lg border border-border bg-surface-subtle p-4 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                Model &amp; Penggunaan AI ({aiMonitoring.detailed.model})
              </span>
              <span className="font-mono text-[11px] text-lavender">
                Status:{" "}
                {aiMonitoring.detailed.rateLimitStatus === "normal"
                  ? "Normal"
                  : aiMonitoring.detailed.rateLimitStatus === "throttled"
                    ? "Terbatas Sementara"
                    : aiMonitoring.detailed.rateLimitStatus === "exhausted"
                      ? "Kuota Internal Habis"
                      : "Dijeda"}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <p className="font-mono text-[11px]">Request Harian (Reset PT: {aiMonitoring.detailed.pacificResetDateKey})</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {aiMonitoring.detailed.usedToday} / {aiMonitoring.detailed.dailyLimit} (sisa {aiMonitoring.detailed.remainingToday})
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px]">Request per Menit (RPM)</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {aiMonitoring.detailed.requestsLastMinute} / {aiMonitoring.detailed.rpmLimit} RPM
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px]">Token (Menit / Hari)</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {aiMonitoring.detailed.tokensLastMinute} / {aiMonitoring.detailed.tpmLimit} TPM · {aiMonitoring.detailed.tokensToday} total
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 border-t border-border pt-2.5">
              <div>
                <p className="font-mono text-[11px]">Cadangan Chat Manual</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {aiMonitoring.detailed.manualChatReserve} request
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px]">Penggunaan Otomatisasi</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {aiMonitoring.detailed.automationRequestsToday} request hari ini
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px]">Asumsi Kuota Provider (Bukan Real-Time)</p>
                <p className="mt-0.5 font-mono text-foreground">
                  {aiMonitoring.detailed.providerQuotaAssumption.rpd} RPD · {aiMonitoring.detailed.providerQuotaAssumption.rpm} RPM
                </p>
              </div>
            </div>

            {aiMonitoring.detailed.perAgentUsage.length > 0 && (
              <div className="border-t border-border pt-2.5">
                <p className="mb-1 font-mono text-[11px] text-foreground">Statistik Penggunaan per Agen</p>
                <div className="flex flex-wrap gap-2">
                  {aiMonitoring.detailed.perAgentUsage.map((ag) => (
                    <span
                      key={ag.agentId}
                      className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-foreground"
                    >
                      {ag.agentId}: {ag.requests} req ({ag.tokens} tok)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {aiMonitoring.detailed.recentHistory.length > 0 && (
              <div className="border-t border-border pt-2.5">
                <p className="mb-1 font-mono text-[11px] text-foreground">Riwayat Penggunaan AI Terbaru</p>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {aiMonitoring.detailed.recentHistory.slice(0, 5).map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="truncate">
                        {h.route}
                        {h.agentId ? ` (${h.agentId})` : ""} · {h.status} · {h.totalTokens} tok
                      </span>
                      <span className="shrink-0">{h.createdAt}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end border-t border-border pt-3">
            <Button type="submit" disabled={saving} className="min-h-11 px-4">
              {saving ? "Menyimpan..." : "Simpan pengaturan"}
            </Button>
          </div>
        </form>
      </section>
      )}

      {/* 3. Appearance */}
      {activeSection === "appearance" && (
      <section aria-labelledby="appearance-heading">
        <SectionHeader title="Tampilan" />
        <div
          id="appearance-heading"
          className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">Tema warna</p>
            <p className="text-xs text-muted-foreground">
              Mode gelap adalah bawaan; mode terang tetap mempertahankan hierarki
              kontras monokrom dan aksen lavender yang sama.
            </p>
          </div>
          <div
            className="flex shrink-0 gap-2"
            role="radiogroup"
            aria-label="Tema warna"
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
              Gelap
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
              Terang
            </button>
          </div>
        </div>
      </section>
      )}

      {/* 4. Security & Isolation */}
      {activeSection === "privacy" && (
      <section aria-labelledby="privacy-heading">
        <SectionHeader
          title="Keamanan & Isolasi"
          action={
            <span className="font-mono text-[11px] text-lavender">Aktif</span>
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
                Isolasi pemilik tunggal &amp; privasi Google Workspace
              </p>
              <p>
                Seluruh rute dan mutasi server memverifikasi sesi terautentikasi
                di server. Token OAuth dienkripsi AES-256-GCM sebelum disimpan.
                Data Gmail dan Google Drive dikecualikan dari pemrosesan AI
                Gemini eksternal secara bawaan.
              </p>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 5. Mandatory UI States Preview */}
      {activeSection === "advanced" && (
      <section aria-labelledby="states-preview-heading">
        <SectionHeader
          title="Pratinjau Status Sistem"
          action={
            <span className="font-mono text-[11px] text-muted-foreground">
              QA Antarmuka
            </span>
          }
        />
        <div id="states-preview-heading" className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "none", label: "Sembunyikan" },
                { id: "loading", label: "Memuat" },
                { id: "empty", label: "Kosong" },
                { id: "offline", label: "Luring" },
                { id: "error", label: "Galat" },
                { id: "quota", label: "Kuota Habis" },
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
              title="Belum ada item tercatat"
              description="Catat ide atau tugas singkat untuk mulai membangun ingatan personalmu."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewState("none")}
                  className="min-h-11"
                >
                  Tutup pratinjau
                </Button>
              }
            />
          )}
          {previewState === "offline" && (
            <StatusBanner
              kind="offline"
              title="Kamu sedang offline"
              description="Menampilkan kerangka aplikasi tersimpan. Perubahan dijeda sampai koneksi kembali."
            />
          )}
          {previewState === "error" && (
            <StatusBanner
              kind="error"
              title="Tidak dapat menyelesaikan permintaan"
              description="Data yang ada tetap aman. Coba lagi atau lanjutkan mengelola tugas lokal."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewState("none")}
                  className="min-h-11"
                >
                  Tutup
                </Button>
              }
            />
          )}
          {previewState === "quota" && (
            <StatusBanner
              kind="quota-exhausted"
              title="Kuota AI harian tercapai"
              description="Panggilan AI baru dijeda hingga besok. Ringkasan memakai template deterministik dan seluruh fitur CRUD tetap aktif."
            />
          )}
        </div>
      </section>
      )}

      {/* Data & Backup */}
      {(activeSection === "privacy" || activeSection === "advanced") && (
      <section aria-labelledby="backup-heading" className="space-y-4">
        <SectionHeader title="Aplikasi & Data" />
        <InstallCard />
        <div
          id="backup-heading"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">
              Ekspor JSON Ruang Kerja Personal
            </p>
            <p className="text-xs text-muted-foreground">
              Unduh proyek, tugas, tujuan, ingatan, ringkasan, rekomendasi, dan log aktivitasmu. Token OAuth dan rahasia dikecualikan.
            </p>
          </div>
          <a
            href="/api/export"
            download
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-subtle px-4 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            Unduh Cadangan JSON
          </a>
        </div>
      </section>
      )}

      {/* System Health & Emergency Controls */}
      {(activeSection === "advanced" || activeSection === "ai_usage") && (
      <section aria-labelledby="system-health-heading" className="space-y-4">
        <SectionHeader
          title="Kesehatan Sistem & Kontrol Darurat"
          action={
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Terverifikasi pemilik · Ditegakkan server
            </span>
          }
        />
        <div
          id="system-health-heading"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Neon DB", value: systemHealth.databaseStatus },
              { label: "Penjadwal", value: systemHealth.schedulerStatus },
              { label: "Alur Kerja AI", value: systemHealth.aiStatus },
              { label: "Integrasi", value: systemHealth.integrationsStatus },
              { label: "Web Push", value: systemHealth.pushStatus },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border bg-background p-3"
              >
                <p className="font-mono text-[11px] text-muted-foreground">
                  {item.label}
                </p>
                <p className="mt-0.5 font-mono text-xs font-medium text-foreground">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <p className="font-mono text-[11px] text-muted-foreground">
            Pekerjaan sukses terakhir: {systemHealth.lastSuccessAt ?? "Belum tercatat"} · Gagal terbaru: {systemHealth.failedJobsCount} · Usulan tertunda: {systemHealth.pendingProposalsCount}
          </p>

          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safetyBusy !== null}
              onClick={async () => {
                setSafetyBusy("jobs");
                const nextPaused = !systemHealth.allJobsPaused;
                const res = await emergencyPauseJobsAction(nextPaused);
                setSafetyBusy(null);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: nextPaused
                          ? "Semua pekerjaan latar dijeda."
                          : "Pekerjaan latar dilanjutkan.",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {systemHealth.allJobsPaused
                ? "Lanjutkan Semua Pekerjaan"
                : "Jeda Semua Pekerjaan"}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safetyBusy !== null}
              onClick={async () => {
                setSafetyBusy("ai");
                const nextPaused = !systemHealth.aiPaused;
                const res = await emergencyPauseAiAction(nextPaused);
                setSafetyBusy(null);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: nextPaused
                          ? "Alur kerja AI dijeda (batas harian = 0)."
                          : "Alur kerja AI dilanjutkan (batas = 20/hari).",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {systemHealth.aiPaused
                ? "Lanjutkan Alur AI"
                : "Jeda Alur AI"}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                safetyBusy !== null || systemHealth.pendingProposalsCount === 0
              }
              onClick={async () => {
                setSafetyBusy("proposals");
                const res = await cancelAllPendingProposalsAction();
                setSafetyBusy(null);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: `Membatalkan ${res.data.cancelledCount} usulan aksi tertunda.`,
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              Batalkan Usulan Tertunda ({systemHealth.pendingProposalsCount})
            </Button>
          </div>
        </div>
      </section>
      )}

      {/* Agent Orchestrator Settings */}
      {activeSection === "agents" && (
      <section aria-labelledby="agent-settings-heading" className="space-y-4">
        <SectionHeader
          title="Orkestrator Agen"
          action={
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              {agentSettings.name} v{agentSettings.version} · {agentSettings.approvalPolicy}
            </span>
          }
        />
        <div
          id="agent-settings-heading"
          className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="agent-daily-runs" className="text-xs font-medium text-foreground">
                Batas Eksekusi Agen Harian
              </label>
              <Input
                id="agent-daily-runs"
                type="number"
                min={1}
                max={10}
                value={agentDailyLimit}
                onChange={(e) => setAgentDailyLimit(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="agent-per-run-ai" className="text-xs font-medium text-foreground">
                Batas Permintaan AI per Eksekusi
              </label>
              <Input
                id="agent-per-run-ai"
                type="number"
                min={0}
                max={6}
                value={agentPerRunAi}
                onChange={(e) => setAgentPerRunAi(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="agent-max-steps" className="text-xs font-medium text-foreground">
                Maks. Langkah per Eksekusi
              </label>
              <Input
                id="agent-max-steps"
                type="number"
                min={1}
                max={5}
                value={agentMaxSteps}
                onChange={(e) => setAgentMaxSteps(e.target.value)}
                className="min-h-10 bg-background font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={agentEnabled}
                onClick={() => setAgentEnabled((v) => !v)}
                className={cn(
                  "min-h-9 rounded-lg border px-2.5 font-mono text-xs transition-colors",
                  agentEnabled
                    ? "border-lavender/40 bg-lavender/10 text-foreground"
                    : "border-border bg-background text-muted-foreground"
                )}
              >
                Mode Agen: {agentEnabled ? "Aktif" : "Nonaktif"}
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={agentEmergencyPaused}
                onClick={() => setAgentEmergencyPaused((v) => !v)}
                className={cn(
                  "min-h-9 rounded-lg border px-2.5 font-mono text-xs transition-colors",
                  agentEmergencyPaused
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                    : "border-border bg-background text-muted-foreground"
                )}
              >
                Jeda Darurat: {agentEmergencyPaused ? "Aktif" : "Nonaktif"}
              </button>
            </div>

            <Button
              type="button"
              disabled={savingAgent}
              onClick={async () => {
                setSavingAgent(true);
                const res = await updateAgentSettingsAction({
                  enabled: agentEnabled,
                  emergencyPaused: agentEmergencyPaused,
                  dailyRunLimit: Number(agentDailyLimit) || 3,
                  perRunAiLimit: Number(agentPerRunAi) || 4,
                  maxSteps: Number(agentMaxSteps) || 5,
                });
                setSavingAgent(false);
                setFeedback(
                  res.ok
                    ? {
                        type: "ok",
                        message: "Pengaturan Orkestrator Agen disimpan.",
                      }
                    : { type: "error", message: res.error }
                );
              }}
              className="min-h-10 text-xs"
            >
              {savingAgent ? "Menyimpan..." : "Simpan pengaturan agen"}
            </Button>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-medium text-foreground">
              Daftar Agen Khusus &amp; Umum ({specializedAgents.length})
            </p>
            <div className="divide-y divide-border rounded-lg border border-border bg-background">
              {specializedAgents.map((ag) => (
                <div
                  key={ag.agentId}
                  className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {ag.name}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {ag.agentId} · v{ag.version}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {ag.description}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground/80">
                      Alat: {ag.allowedTools.join(", ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ag.enabled}
                    onClick={async () => {
                      const res = await toggleSpecializedAgentAction({
                        agentId: ag.agentId,
                        enabled: !ag.enabled,
                      });
                      setFeedback(
                        res.ok
                          ? {
                              type: "ok",
                              message: `${ag.name} ${!ag.enabled ? "diaktifkan" : "dinonaktifkan"}.`,
                            }
                          : { type: "error", message: res.error }
                      );
                    }}
                    className={cn(
                      "min-h-9 shrink-0 rounded-lg border px-3 font-mono text-xs transition-colors",
                      ag.enabled
                        ? "border-lavender/50 bg-lavender/15 text-foreground"
                        : "border-border bg-surface-subtle text-muted-foreground"
                    )}
                  >
                    {ag.enabled ? "Aktif" : "Nonaktif"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      )}

      {activeSection === "voice" && (
        <VoiceSettingsPanel initialSettings={voiceSettings} />
      )}
        </div>
      )}
    </PageContainer>
  );
}
