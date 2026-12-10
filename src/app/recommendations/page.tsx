import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionProposals,
  detectedPatterns,
  goals,
  projects,
  recommendations,
} from "@/db/schema";
import { discoverContextConnections } from "@/core/proactive/context-connection-engine";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { RecommendationsView } from "@/components/recommendations/recommendations-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function RecommendationsContent() {
  const owner = await requireOwnerForPage();
  const [
    projectRows,
    goalRows,
    patternRows,
    recRows,
    proposalRows,
    connections,
  ] = await Promise.all([
    db
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(eq(projects.ownerId, owner.userId)),
    db
      .select()
      .from(goals)
      .where(eq(goals.ownerId, owner.userId))
      .orderBy(desc(goals.updatedAt)),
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
      goals={goalRows.map((g) => ({
        id: g.id,
        title: g.title,
        description: g.description,
        status: g.status,
        progressPercent: g.progressPercent,
        targetDate: g.targetDate
          ? formatJakartaTimestamp(g.targetDate, owner.profile.timezone)
          : null,
        reviewNotes: Array.isArray(g.reviewNotes) ? g.reviewNotes : [],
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
