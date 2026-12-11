# Document RAG Engine — JAWIR (Phase 10C)

## Chunking & Retrieval (`src/core/documents/pure.ts` & `engine.ts`)
- **Chunking Terstruktur:** Memecah Markdown berdasarkan heading (`#`), CSV/TSV per batch 20 baris (`Baris 2–21`), dan TXT/JSON per paragraf/blok logis (maks. 60 chunk per dokumen).
- **Retrieval:** Pencarian deterministik berbasis kata kunci dan kesesuaian bagian (`rankDocumentChunks`), mengembalikan maksimal 6 potongan teks relevan beserta `sectionLabel` dan `fileName` tanpa mengirim seluruh dokumen ke model.
