# JAWIR — Universal Tool Registry

Diimplementasikan di `src/core/tools/registry.ts` (`UNIVERSAL_TOOL_REGISTRY`) dan diproyeksikan ke `AGENT_TOOL_CATALOG` (`src/core/agent/types.ts`).

- **18 Kategori Terstruktur:** `personal_context`, `memory`, `knowledge_graph`, `projects`, `tasks`, `goals`, `calendar`, `github`, `documents`, `visual_analysis`, `research`, `rss`, `public_web_reader`, `calculator`, `date_and_time`, `data_processing`, `notifications`, `system_health`.
- **Metadata Wajib:** `toolId`, `displayName`, `description`, `category`, `version`, `inputSchema` (Zod), `outputSchema` (Zod), `requiredPermissions`, `supportedAgents`, `riskClassification`, `dataSensitivity`, `externalDataRestrictions`, `availability`, `integrationDependencies`, `timeoutMs`, `rateLimitPerRun`, `budgetRequirement`, `approvalRequirement`, dan `errorHandlingPolicy`.
- **Privasi Ketat:** Data Gmail dan Google Drive tidak didaftarkan sebagai tool yang dapat diakses model maupun agen.
