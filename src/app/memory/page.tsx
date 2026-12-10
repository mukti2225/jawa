import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { LoadingState } from "@/components/shared/loading-state";
import { MemoryView } from "@/components/memory/memory-view";
import { requireOwnerForPage } from "@/lib/auth/owner";
import { getKnowledgeWorkspaceSnapshot } from "@/core/knowledge/retrieval";
import {
  formatJakartaTimestamp,
  getMemories,
  getProjectsWithTasks,
} from "@/lib/workspace/queries";

async function MemoryContent() {
  const owner = await requireOwnerForPage();
  const [memoryRows, projectRows, graphSnapshot] = await Promise.all([
    getMemories(owner.userId),
    getProjectsWithTasks(owner.userId),
    getKnowledgeWorkspaceSnapshot(owner.userId),
  ]);

  const projectNames = new Map(projectRows.map((p) => [p.id, p.name]));

  return (
    <MemoryView
      memories={memoryRows.map((row) => ({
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
        projectName:
          (row.projectId && projectNames.get(row.projectId)) || null,
      }))}
      projects={projectRows.map((p) => ({ id: p.id, name: p.name }))}
      graphNodes={graphSnapshot.nodes}
      graphEdges={graphSnapshot.edges}
      suggestions={graphSnapshot.suggestions}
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
