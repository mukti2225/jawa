# Document Storage & Retention — JAWIR (Phase 10C)

## Strategi Penyimpanan (`drizzle/0017_cool_juggernaut.sql`)
- **`multimodal_documents`:** Menyimpan metadata dokumen, `contentHash` (SHA-256 untuk deduplikasi), `spreadsheetSummary`, dan `retentionPolicy: "extracted_only"`. Berkas biner asli tidak disimpan permanen.
- **`document_chunks`:** Menyimpan potongan teks terindeks dengan *foreign key cascade delete* ke `multimodal_documents` sehingga penghapusan dokumen otomatis menghapus seluruh chunk-nya.
