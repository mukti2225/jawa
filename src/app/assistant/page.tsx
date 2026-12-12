import { Suspense } from "react";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memories, projects } from "@/db/schema";
import {
  getConversationMessages,
  getOrCreateActiveConversation,
} from "@/core/ai/conversation-engine";
import { getActiveAIProvider } from "@/core/ai/gemini-provider";
import { getAIConfig } from "@/core/ai/provider";
import { getDailyAiUsage } from "@/core/ai/usage";
import { getAgentWorkspaceData } from "@/core/agent/orchestrator";
import { getAgentSpec } from "@/core/agent/types";
import { getCollaborationWorkspaceData } from "@/core/collaboration/orchestrator";
import { getRecentVisualAnalyses } from "@/core/visual/analyzer";
import { getRecentMultimodalDocuments } from "@/core/documents/engine";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { AssistantView } from "@/components/assistant/assistant-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { formatJakartaTimestamp } from "@/lib/workspace/queries";

async function AssistantContent({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; projectId?: string }>;
}) {
  const resolved = await searchParams;
  const owner = await requireOwnerForPage();
  const config = getAIConfig(owner.profile.aiDailyLimit);
  const provider = getActiveAIProvider(config.model);

  const [conversation, quota, sensitiveRow, agentData, collabBundles, visualRows, docRows, projectRows] = await Promise.all([
    getOrCreateActiveConversation(owner.userId, resolved?.c),
    getDailyAiUsage(owner.userId, owner.profile.timezone, config.dailyLimit),
    db
      .select({ total: count() })
      .from(memories)
      .where(
        and(eq(memories.ownerId, owner.userId), eq(memories.isSensitive, true))
      ),
    getAgentWorkspaceData(owner.userId),
    getCollaborationWorkspaceData(owner.userId),
    getRecentVisualAnalyses(owner.userId, 8),
    getRecentMultimodalDocuments(owner.userId, 12),
    db
      .select({ id: projects.id, name: projects.name, status: projects.status })
      .from(projects)
      .where(eq(projects.ownerId, owner.userId))
      .orderBy(desc(projects.updatedAt)),
  ]);

  const messageRows = await getConversationMessages(
    owner.userId,
    conversation.id,
    40
  );

  return (
    <AssistantView
      conversationId={conversation.id}
      projects={projectRows}
      initialProjectId={resolved?.projectId ?? null}
      messages={messageRows.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        provenance: m.provenance,
        toolCalls: m.toolCalls,
        pendingAction: m.pendingAction,
        sourceCitations: m.sourceCitations ?? [],
        timestamp: formatJakartaTimestamp(m.createdAt, owner.profile.timezone),
      }))}
      quota={{
        usedToday: quota.usedToday,
        dailyLimit: quota.dailyLimit,
        tokensToday: quota.tokensToday,
        exhausted: quota.exhausted,
      }}
      aiConfig={{
        model: config.model,
        maxSteps: config.maxSteps,
        configured: provider.isConfigured(),
      }}
      excludedSensitiveCount={sensitiveRow[0]?.total ?? 0}
      agentWorkspace={{
        enabled: agentData.definition.enabled,
        emergencyPaused: agentData.definition.emergencyPaused,
        agentName: agentData.definition.name,
        agentVersion: agentData.definition.version,
        dailyRunLimit: agentData.definition.dailyRunLimit,
        perRunAiLimit: agentData.definition.perRunAiLimit,
        maxSteps: agentData.definition.maxSteps,
        agents: agentData.definitions.map((d) => {
          const spec = getAgentSpec(d.agentId);
          return {
            agentId: d.agentId,
            name: d.name,
            icon: spec.icon,
            description: d.description,
            version: d.version,
            enabled: d.enabled,
            emergencyPaused: d.emergencyPaused,
            allowedCapabilities: d.allowedCapabilities,
            allowedTools: d.allowedTools,
            limitations: spec.limitations,
          };
        }),
        runs: agentData.runs.map((r) => ({
          id: r.id,
          agentId: r.agentId,
          agentName: getAgentSpec(r.agentId).name,
          selectionMode: r.selectionMode,
          selectionReason: r.selectionReason,
          objective: r.objective,
          intentType: r.intentType,
          status: r.status,
          aiCallsUsed: r.aiCallsUsed,
          stepsExecuted: r.stepsExecuted,
          outcomeSummary: r.outcomeSummary,
          failureReason: r.failureReason,
          createdAt: formatJakartaTimestamp(r.createdAt, owner.profile.timezone),
          steps: r.steps.map((s) => ({
            stepIndex: s.stepIndex,
            title: s.title,
            toolId: s.toolId,
            status: s.status,
            summary: s.summary,
          })),
          approvals: r.approvals.map((a) => ({
            id: a.id,
            actionType: a.actionType,
            targetResource: a.targetResource,
            previewSummary: a.previewSummary,
            reason: a.reason,
            expectedSideEffects: a.expectedSideEffects,
            paramsHash: a.paramsHash,
            status: a.status,
            expiresAt: formatJakartaTimestamp(a.expiresAt, owner.profile.timezone),
          })),
        })),
      }}
      collaborationWorkflows={collabBundles.map((b) => ({
        id: b.workflow.id,
        title: b.workflow.title,
        objective: b.workflow.objective,
        scenario: b.workflow.scenario,
        executionMode: b.workflow.executionMode,
        status: b.workflow.status,
        planApproved: b.workflow.planApproved,
        aiCallsUsed: b.workflow.aiCallsUsed,
        maxAiBudget: b.workflow.maxAiBudget,
        stepsExecuted: b.workflow.stepsExecuted,
        maxSteps: b.workflow.maxSteps,
        aggregatedResult: b.workflow.aggregatedResult,
        evaluationSummary: b.workflow.evaluationSummary,
        conflictsDetected: b.workflow.conflictsDetected,
        createdAt: formatJakartaTimestamp(b.workflow.createdAt, owner.profile.timezone),
        members: b.members.map((m) => ({
          agentId: m.agentId,
          agentName: m.agentName,
          roleSummary: m.roleSummary,
          allowedTools: m.allowedTools,
        })),
        tasks: b.tasks.map((t) => ({
          id: t.id,
          orderIndex: t.orderIndex,
          assignedAgentId: t.assignedAgentId,
          agentName: getAgentSpec(t.assignedAgentId).name,
          title: t.title,
          status: t.status,
          dependsOnIndices: t.dependsOnIndices,
          parallelGroup: t.parallelGroup,
          outputSummary: t.outputSummary,
        })),
        handoffs: b.handoffs.map((h) => ({
          id: h.id,
          fromAgentName: getAgentSpec(h.fromAgentId).name,
          toAgentName: getAgentSpec(h.toAgentId).name,
          relevantOutput: h.relevantOutput,
          expectedNextAction: h.expectedNextAction,
        })),
      }))}
      voiceSettings={owner.profile.voiceSettings}
      visualHistory={visualRows.map((v) => ({
        id: v.id,
        analysisMode: v.analysisMode,
        agentId: v.agentId,
        prompt: v.prompt,
        resultStructured: v.resultStructured,
        tokensUsed: v.tokensUsed,
        createdAt: formatJakartaTimestamp(v.createdAt, owner.profile.timezone),
      }))}
      existingDocuments={docRows.map((d) => ({
        id: d.id,
        fileName: d.fileName,
        documentKind: d.documentKind,
        chunkCount: d.chunkCount,
      }))}
    />
  );
}

export default function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <PageContainer size="narrow" className="space-y-8">
          <LoadingState variant="briefing" />
          <LoadingState variant="list" rows={3} />
        </PageContainer>
      }
    >
      <AssistantContent searchParams={searchParams} />
    </Suspense>
  );
}
