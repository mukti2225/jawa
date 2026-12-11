# JAWIR — Tool Execution Engine

Diimplementasikan di `src/core/tools/executor.ts` (`executeNormalizedTool`), `src/core/agent/registry.ts` (`executeAuthorizedAgentTool`), dan `src/core/ai/tools.ts` (`createJarvisTools`).

## Pipeline 10 Tahap
1. **Tool selection** (`selectToolsForPrompt`)
2. **Permission validation** (default-deny per agen)
3. **Input validation** (Zod `inputSchema.safeParse`)
4. **Budget reservation** (Neon `checkAtomicSearchBudget()` untuk fetch/AI; `0` AI call untuk utilitas deterministik)
5. **Approval check** (mutasi internal wajib `owner_confirmation`)
6. **Bounded execution** (`timeoutMs` & `AbortSignal`)
7. **Output validation**
8. **Result normalization** (`NormalizedToolResult` dengan 10 status: `success`, `partial_success`, `unavailable`, `permission_denied`, `approval_required`, `invalid_input`, `timeout`, `budget_exceeded`, `failed`, `cancelled`)
9. **Audit logging** (`agentSteps`, `agentExecutionEvents`, `activityLogs`)
10. **Return result**
