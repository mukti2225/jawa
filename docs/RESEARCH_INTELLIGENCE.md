# JAWIR — Research Intelligence (Phase 11A)

- **Research Modes:**
  - **Quick Research:** Pencarian singkat atau pembacaan maksimal 2 URL publik (target <= 1 AI request).
  - **Deep Research:** Analisis hingga 3 URL publik / RSS feed / grounding (target <= 3 AI requests, dibatasi AI Budget Manager).
  - **Scheduled Research:** Pemantauan topik terjadwal via `run_scheduled_research` di `src/core/jobs/registry.ts` (nonaktif sampai diotorisasi pemilik).
- **Personal Context Isolation:** Query pencarian publik (`buildPublicSafeSearchQuery`) disanitasi dari email, token, dan data pribadi, terpisah dari konteks proyek internal (`ContextEngine`).
- **Source Credibility:** `evaluateSourceCredibility()` memprioritaskan dokumentasi resmi (`official_docs`), sumber primer (`primary`), lalu sumber web umum.
