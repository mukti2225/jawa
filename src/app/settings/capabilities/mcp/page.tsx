import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { listMcpServersForOwner } from "@/core/mcp/registry";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { LoadingState } from "@/components/shared/loading-state";
import { McpConnectionsView } from "@/components/settings/mcp-connections-view";
import { requireOwnerForPage } from "@/lib/auth/owner";

async function McpSettingsContent() {
  const owner = await requireOwnerForPage();
  const { servers, tools } = await listMcpServersForOwner(owner.userId);

  return (
    <PageContainer className="space-y-5">
      <div className="flex items-center gap-2">
        <Link
          href="/settings/capabilities"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Kemampuan JAWIR
        </Link>
      </div>

      <PageHeader
        title="Koneksi MCP"
        description="Kelola server Model Context Protocol jarak jauh, otorisasi per alat, dan batas keamanan."
      />

      <McpConnectionsView servers={servers} tools={tools} />
    </PageContainer>
  );
}

export default function McpCapabilitiesPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <LoadingState />
        </PageContainer>
      }
    >
      <McpSettingsContent />
    </Suspense>
  );
}
