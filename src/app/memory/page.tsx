import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { MemoryView } from "@/components/memory/memory-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { getKnowledgeWorkspaceSnapshot } from "@/core/knowledge/retrieval";
import { getRecentMultimodalDocuments } from "@/core/documents/engine";
import {
  isSystemMemoryTags,
  OWNER_WORK_PROFILE_TAG,
  parseOwnerWorkProfile,
} from "@/core/ai/owner-context-pure";
import {
  formatJakartaTimestamp,
  getMemories,
  getProjectsWithTasks,
} from "@/lib/workspace/queries";

async function MemoryContent() {
  const owner = await requireOwnerForPage();
  const [memoryRows, projectRows, graphSnapshot, documentRows] = await Promise.all([
    getMemories(owner.userId),
    getProjectsWithTasks(owner.userId),
    getKnowledgeWorkspaceSnapshot(owner.userId),
    getRecentMultimodalDocuments(owner.userId, 24),
  ]);

  const projectNames = new Map(projectRows.map((p) => [p.id, p.name]));

  const workProfileRow = memoryRows.find(
    (row) => row.tags.includes(OWNER_WORK_PROFILE_TAG) && !row.supersededBy
  );
  const workProfile = parseOwnerWorkProfile(workProfileRow?.content);

  const visibleMemories = memoryRows.filter(
    (row) => !isSystemMemoryTags(row.tags)
  );

  return (
    <MemoryView
      workProfile={workProfile}
      memories={visibleMemories.map((row) => ({
        id: row.id,
        title: row.title,
        content: row.content,
        tags: row.tags,
        source: row.source,
        isSensitive: row.isSensitive,
        memoryType: row.memoryType,
        provenance: row.provenance,
        verificationStatus: row.verificationStatus,
        accessScope: row.accessScope,
        aiProcessingAllowed: row.aiProcessingAllowed,
        supersededBy: row.supersededBy,
        createdAt: formatJakartaTimestamp(
          row.createdAt,
          owner.profile.timezone
        ),
        updatedAt: formatJakartaTimestamp(
          row.updatedAt,
          owner.profile.timezone
        ),
        projectId: row.projectId,
        validUntilIso: row.validUntil ? row.validUntil.toISOString() : null,
        projectName:
          (row.projectId && projectNames.get(row.projectId)) || null,
      }))}
      projects={projectRows.map((p) => ({ id: p.id, name: p.name }))}
      graphNodes={graphSnapshot.nodes}
      graphEdges={graphSnapshot.edges}
      suggestions={graphSnapshot.suggestions}
      documents={documentRows.map((d) => ({
        id: d.id,
        fileName: d.fileName,
        documentKind: d.documentKind,
        sizeBytes: d.sizeBytes,
        chunkCount: d.chunkCount,
        status: d.status,
        aiProcessingAllowed: d.aiProcessingAllowed,
        retentionPolicy: d.retentionPolicy,
        spreadsheetSummary: d.spreadsheetSummary,
        createdAt: formatJakartaTimestamp(d.createdAt, owner.profile.timezone),
      }))}
    />
  );
}

export default function MemoryPage() {
  return (
    <Suspense
      fallback={
        <PageContainer className="space-y-8">
          <LoadingState variant="list" rows={4} />
        </PageContainer>
      }
    >
      <MemoryContent />
    </Suspense>
  );
}
