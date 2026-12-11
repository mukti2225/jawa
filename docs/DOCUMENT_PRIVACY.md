# Document Privacy — JAWIR (Phase 10C)

## Kebijakan Privasi Dokumen
- **Isolasi Pemilik:** Seluruh query pada `multimodal_documents` dan `document_chunks` memfilter `ownerId`.
- **Kontrol AI:** Kolom `ai_processing_allowed` menentukan apakah isi dokumen boleh dikirim ke Gemini.
- **Sanitasi Prompt Injection:** `sanitizeDocumentExcerpt` menyaring pola instruksi berbahaya sebelum kutipan disisipkan ke konteks model.
- **Pembatasan Gmail & Drive:** Dokumen upload manual tetap terpisah dari batasan Gmail & Google Drive yang sudah ada.
