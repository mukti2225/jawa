import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { integrations, pushSubscriptions } from "@/db/schema";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage } from "@/core/ai/usage";
import {
  ensureDefaultJobs,
  getRecentJobExecutions,
} from "@/core/jobs/dispatcher";
import {
  ensureDefaultRules,
  getLastRuleExecution,
} from "@/core/rules/engine";
import { ensureDefaultBriefingSchedules } from "@/core/intelligence/engine";
import { ensureRecommendationPreferences } from "@/core/proactive/recommendation-engine";
import { ensureNotificationPreferences } from "@/core/notifications/engine";
import { getVapidConfigStatus } from "@/core/notifications/web-push";
import {
  BRIEFING_SPEC_MAP,
  type BriefingType,
} from "@/core/intelligence/types";
import {
  isGitHubConfigured,
  listAccessibleRepositories,
  type GitHubRepoSummary,
} from "@/core/integrations/github";
import {
  GOOGLE_SERVICE_CONFIG,
  GOOGLE_SERVICE_IDS,
  isGoogleOAuthConfigured,
  type GoogleServiceId,
} from "@/core/integrations/google-oauth";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import {
  SettingsView,
  type GoogleServiceCardData,
} from "@/components/settings/settings-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function SettingsContent() {
  const owner = await requireOwnerForPage();
  const config = getAIConfig(owner.profile.aiDailyLimit);

  const [
    quota,
    allIntegrations,
    rules,
    lastRuleExecution,
    jobs,
    jobHistory,
    briefingSchedules,
    proactivePrefs,
    notifPrefs,
    pushSubs,
  ] = await Promise.all([
    getDailyAiUsage(owner.userId, owner.profile.timezone, config.dailyLimit),
    db
      .select()
      .from(integrations)
      .where(eq(integrations.ownerId, owner.userId)),
    ensureDefaultRules(owner.userId),
    getLastRuleExecution(owner.userId),
    ensureDefaultJobs(owner.userId),
    getRecentJobExecutions(owner.userId, 12),
    ensureDefaultBriefingSchedules(owner.userId),
    ensureRecommendationPreferences(owner.userId),
    ensureNotificationPreferences(owner.userId, owner.profile.timezone),
    db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.ownerId, owner.userId)),
  ]);
  const vapidStatus = getVapidConfigStatus();

  const integrationMap = new Map(allIntegrations.map((i) => [i.provider, i]));
  const githubIntegration = integrationMap.get("github");

  const githubTokenConfigured = isGitHubConfigured();
  let accessibleRepos: GitHubRepoSummary[] = [];
  if (githubTokenConfigured) {
    try {
      accessibleRepos = await listAccessibleRepositories(20);
    } catch {
      accessibleRepos = [];
    }
  }

  const googleOAuthReady = isGoogleOAuthConfigured();
  const googleServices: GoogleServiceCardData[] = GOOGLE_SERVICE_IDS.map(
    (id: GoogleServiceId) => {
      const row = integrationMap.get(id);
      return {
        id,
        label: GOOGLE_SERVICE_CONFIG[id].label,
        requiredScope: GOOGLE_SERVICE_CONFIG[id].scope,
        status: row?.status ?? "disconnected",
        accountLabel: row?.accountLabel || null,
        grantedScopes: row?.scopes ?? [],
        lastSyncAt: row?.lastSyncAt
          ? formatJakartaTimestamp(row.lastSyncAt, owner.profile.timezone)
          : null,
        lastError: row?.lastError ?? null,
      };
    }
  );

  return (
    <SettingsView
      profile={{
        displayName: owner.profile.displayName,
        email: owner.profile.email,
        timezone: owner.profile.timezone,
        themePreference: owner.profile.themePreference,
        aiDailyLimit: owner.profile.aiDailyLimit,
      }}
      aiMonitoring={{
        model: config.model,
        maxSteps: config.maxSteps,
        usedToday: quota.usedToday,
        dailyLimit: quota.dailyLimit,
        tokensToday: quota.tokensToday,
      }}
      github={{
        tokenConfigured: githubTokenConfigured,
        configuredUsername: process.env.GITHUB_USERNAME?.trim() || null,
        status: githubIntegration?.status ?? "disconnected",
        accountLabel: githubIntegration?.accountLabel || null,
        selectedRepos: githubIntegration?.selectedRepos ?? [],
        lastSyncAt: githubIntegration?.lastSyncAt
          ? formatJakartaTimestamp(
              githubIntegration.lastSyncAt,
              owner.profile.timezone
            )
          : null,
        lastError: githubIntegration?.lastError ?? null,
        accessibleRepos,
      }}
      googleOAuthReady={googleOAuthReady}
      googleServices={googleServices}
      rules={rules.map((r) => ({
        ruleId: r.ruleId,
        name: r.name,
        description: r.description,
        source: r.source,
        priority: r.priority,
        enabled: r.enabled,
        threshold: r.config?.threshold,
        thresholdUnit: r.config?.thresholdUnit,
      }))}
      lastExecution={
        lastRuleExecution
          ? {
              executedAt: formatJakartaTimestamp(
                lastRuleExecution.executedAt,
                owner.profile.timezone
              ),
              rulesEvaluated: lastRuleExecution.rulesEvaluated,
              eventsObserved: lastRuleExecution.eventsObserved,
              insightsCreated: lastRuleExecution.insightsCreated,
              insightsResolved: lastRuleExecution.insightsResolved,
              status: lastRuleExecution.status,
            }
          : null
      }
      jobs={jobs.map((j) => ({
        jobId: j.jobId,
        name: j.name,
        description: j.description,
        intervalMinutes: j.intervalMinutes,
        enabled: j.enabled,
        status: j.status,
        lastRunAt: j.lastRunAt
          ? formatJakartaTimestamp(j.lastRunAt, owner.profile.timezone)
          : null,
        lastSuccessAt: j.lastSuccessAt
          ? formatJakartaTimestamp(j.lastSuccessAt, owner.profile.timezone)
          : null,
        nextRunAt: formatJakartaTimestamp(j.nextRunAt, owner.profile.timezone),
        lastErrorCode: j.lastErrorCode,
        lastSummary: j.lastSummary,
      }))}
      jobExecutions={jobHistory.map((ex) => ({
        id: ex.id,
        jobId: ex.jobId,
        trigger: ex.trigger,
        status: ex.status,
        durationMs: ex.durationMs,
        sanitizedSummary: ex.sanitizedSummary,
        errorCode: ex.errorCode,
        startedAt: formatJakartaTimestamp(ex.startedAt, owner.profile.timezone),
      }))}
      briefingSchedules={briefingSchedules.map((s) => {
        const spec = BRIEFING_SPEC_MAP.get(s.briefingType as BriefingType);
        return {
          briefingType: s.briefingType,
          label: spec?.label ?? s.briefingType,
          description: spec?.description ?? "",
          enabled: s.enabled,
          aiEnabled: s.aiEnabled,
          localTime: s.localTime,
          timezone: owner.profile.timezone,
          dayOfWeek: s.dayOfWeek,
          dailyAiBudget: s.dailyAiBudget,
          lastGeneratedAt: s.lastGeneratedAt
            ? formatJakartaTimestamp(s.lastGeneratedAt, owner.profile.timezone)
            : null,
        };
      })}
      proactivePreferences={{
        disabledCategories: proactivePrefs.disabledCategories,
        proactiveAiEnabled: proactivePrefs.proactiveAiEnabled,
        proactiveAiDailyBudget: proactivePrefs.proactiveAiDailyBudget,
        minPatternSampleSize: proactivePrefs.minPatternSampleSize,
        inactivityThresholdDays: proactivePrefs.inactivityThresholdDays,
        maxHomeRecommendations: proactivePrefs.maxHomeRecommendations,
      }}
      notificationPreferences={{
        inAppEnabled: notifPrefs.inAppEnabled,
        webPushEnabled: notifPrefs.webPushEnabled,
        timezone: notifPrefs.timezone,
        quietHoursStart: notifPrefs.quietHoursStart,
        quietHoursEnd: notifPrefs.quietHoursEnd,
        minPushPriority: notifPrefs.minPushPriority,
        maxNonUrgentPushPerDay: notifPrefs.maxNonUrgentPushPerDay,
        disabledCategories: notifPrefs.disabledCategories,
        dailyBriefingEnabled: notifPrefs.dailyBriefingEnabled,
        deadlineRemindersEnabled: notifPrefs.deadlineRemindersEnabled,
        calendarRemindersEnabled: notifPrefs.calendarRemindersEnabled,
        recommendationNotificationsEnabled:
          notifPrefs.recommendationNotificationsEnabled,
        systemAlertsEnabled: notifPrefs.systemAlertsEnabled,
      }}
      pushDevices={pushSubs.map((s) => ({
        id: s.id,
        deviceLabel: s.deviceLabel,
        status: s.status,
        lastSuccessAt: s.lastSuccessAt
          ? formatJakartaTimestamp(s.lastSuccessAt, owner.profile.timezone)
          : null,
        lastError: s.lastError,
      }))}
      vapidConfig={vapidStatus}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="narrow" className="space-y-8">
          <LoadingState variant="briefing" />
        </PageContainer>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
