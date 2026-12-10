import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionProposals,
  detectedPatterns,
  projects,
  recommendations,
} from "@/db/schema";
import { discoverContextConnections } from "@/core/proactive/context-connection-engine";
import { getGoalsWorkspaceBundles } from "@/core/goals/executor";
import { getAgentSpec } from "@/core/agent/types";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { RecommendationsView } from "@/components/recommendations/recommendations-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function RecommendationsContent() {
  const owner = await requireOwnerForPage();
  const [
    projectRows,
    goalBundles,
    patternRows,
    recRows,
    proposalRows,
    connections,
  ] = await Promise.all([
    db
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.ownerId, owner.userId)),
    getGoalsWorkspaceBundles(owner.userId),
    db
      .select()
      .from(detectedPatterns)
      .where(eq(detectedPatterns.ownerId, owner.userId))
      .orderBy(desc(detectedPatterns.lastDetectedAt)),
    db
      .select()
      .from(recommendations)
      .where(eq(recommendations.ownerId, owner.userId))
      .orderBy(desc(recommendations.rankScore), desc(recommendations.updatedAt))
      .limit(30),
    db
      .select()
      .from(actionProposals)
      .where(eq(actionProposals.ownerId, owner.userId))
      .orderBy(desc(actionProposals.createdAt))
      .limit(20),
    discoverContextConnections(owner.userId),
  ]);

  return (
    <RecommendationsView
      timezone={owner.profile.timezone}
      projects={projectRows}
      goals={goalBundles.map((b) => ({
        id: b.goal.id,
        title: b.goal.title,
        description: b.goal.description,
        priority: b.goal.priority,
        status: b.goal.status,
        selectedAgentId: b.goal.selectedAgentId,
        selectedAgentName: getAgentSpec(b.goal.selectedAgentId).name,
        executionPolicyMode: b.goal.executionPolicyMode,
        planApproved: b.goal.planApproved,
        planVersion: b.goal.planVersion,
        progressPercent: b.goal.progressPercent,
        targetDate: b.goal.targetDate
          ? formatJakartaTimestamp(b.goal.targetDate, owner.profile.timezone)
          : null,
        reviewNotes: Array.isArray(b.goal.reviewNotes) ? b.goal.reviewNotes : [],
        checkpointsCount: b.checkpointsCount,
        milestones: b.milestones.map((m) => ({
          id: m.id,
          orderIndex: m.orderIndex,
          title: m.title,
          status: m.status,
          completionEvidence: m.completionEvidence,
        })),
        workItems: b.workItems.map((w) => ({
          id: w.id,
          orderIndex: w.orderIndex,
          title: w.title,
          status: w.status,
          deliverableType: w.deliverableType,
          requiresApproval: w.requiresApproval,
        })),
        policy: b.policy
          ? {
              mode: b.policy.mode,
              scheduledEnabled: b.policy.scheduledEnabled,
              expiresAt: b.policy.expiresAt
                ? formatJakartaTimestamp(b.policy.expiresAt, owner.profile.timezone)
                : null,
              runsExecuted: b.policy.runsExecuted,
              maxRunCount: b.policy.maxRunCount,
              revokedAt: b.policy.revokedAt ? true : false,
            }
          : null,
        deliverables: b.deliverables.map((d) => ({
          id: d.id,
          title: d.title,
          deliverableType: d.deliverableType,
          content: d.content,
          generationMethod: d.generationMethod,
          version: d.version,
          reviewStatus: d.reviewStatus,
          createdAt: formatJakartaTimestamp(d.createdAt, owner.profile.timezone),
        })),
      }))}
      patterns={patternRows.map((p) => ({
        id: p.id,
        patternType: p.patternType,
        title: p.title,
        description: p.description,
        confidence: p.confidence,
        insufficientData: p.insufficientData,
        sampleSize: p.sampleSize,
        lastDetectedAt: formatJakartaTimestamp(
          p.lastDetectedAt,
          owner.profile.timezone
        ),
      }))}
      connections={connections}
      recommendations={recRows.map((r) => ({
        id: r.id,
        category: r.category,
        title: r.title,
        description: r.description,
        priority: r.priority,
        rankScore: r.rankScore,
        status: r.status,
        generationMethod: r.generationMethod,
        supportingEvidence: r.supportingEvidence,
        updatedAt: formatJakartaTimestamp(r.updatedAt, owner.profile.timezone),
      }))}
      proposals={proposalRows.map((p) => ({
        id: p.id,
        title: p.title,
        previewSummary: p.previewSummary,
        status: p.status,
        paramsHash: p.paramsHash,
        executionResult: p.executionResult,
        createdAt: formatJakartaTimestamp(p.createdAt, owner.profile.timezone),
      }))}
    />
  );
}

export default function RecommendationsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer size="wide" className="space-y-8">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <RecommendationsContent />
    </Suspense>
  );
}
