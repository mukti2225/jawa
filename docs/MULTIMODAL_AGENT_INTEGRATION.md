# Multimodal Agent Integration — JAWIR (Phase 10D)

## Capability Registry & Routing (`src/core/multimodal/types.ts` & `pure.ts`)
- **8 Kapabilitas Terdaftar:** `text_understanding`, `voice_transcript_processing`, `image_understanding`, `document_retrieval`, `spreadsheet_analysis`, `knowledge_retrieval`, `multimodal_synthesis`, `voice_response`.
- **Routing Deterministik (`routeMultimodalIntent`):**
  - Desain/Brand + Gambar → `creative_agent`
  - Error/Screenshot UI + Gambar → `coding_agent`
  - Spreadsheet atau Gambar + Dokumen → `analyst_agent`
  - Dokumen → `research_agent`
  - Agenda/Deadline → `planning_agent`
  - Pemilik tetap dapat memilih agen secara manual melalui dropdown.
