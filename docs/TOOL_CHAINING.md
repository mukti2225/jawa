# JAWIR — Tool Chaining & Parallelism

Diimplementasikan melalui `AgentPlanStep.dependsOn` (`src/core/agent/planner.ts` & `src/core/agent/orchestrator.ts`):
- Setiap langkah terikat oleh `dependsOn`, `maxSteps` (`5`), dan `perRunAiLimit` (`4`).
- Langkah `read_only` independen dapat dieksekusi aman tanpa efek samping; langkah mutasi internal selalu dijeda pada status `awaiting_approval` dengan `paramsHash`, `planHash`, dan `idempotencyKey`.
- Tool tidak diizinkan memanggil tool lain secara rekursif di luar kendali orkestrator.
