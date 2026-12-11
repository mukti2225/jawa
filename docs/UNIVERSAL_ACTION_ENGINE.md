# JAWIR — Universal Action Engine

Diimplementasikan di `src/core/actions/engine.ts` (`prepareUniversalActionProposal`, `executeApprovedUniversalAction`).

- **Alur:** `Understand → Plan → Validate → Prepare → Approve → Execute → Verify → Report`.
- **Provider-Independent:** Core engine hanya mengenal `ActionAdapter` (`src/core/actions/adapter.ts`) dan `UNIVERSAL_ACTION_REGISTRY` (`src/core/actions/registry.ts`).
- **Adapter Aktif Fase 11B.1:** `JawirInternalActionAdapter` dan `GoogleCalendarActionAdapter`.
