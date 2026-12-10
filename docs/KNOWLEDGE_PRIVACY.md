# Knowledge Privacy & Security — JAWIR (Phase 09)

## Prinsip Kontrol Pemilik
- **Isolasi Pemilik:** Seluruh query Knowledge Graph dan ingatan memfilter `ownerId` di sisi server.
- **Sensitivitas & Izin AI:** Ingatan bertanda `isSensitive = true`, `accessScope = "owner" | "restricted"`, atau `aiProcessingAllowed = false` dikecualikan secara ketat dari Context Engine dan Gemini.
- **Isolasi Izin Per-Agen (`isAgentAllowedForKnowledgeCandidate`):** Setiap agen khusus hanya dapat mengakses jenis entitas yang relevan dengan kapabilitasnya (mis. `coding_agent` tidak dapat mengakses entitas `brand`).
- **Anti-Memory Poisoning:** Semua teks dari ingatan dan deskripsi entitas diperlakukan sebagai *untrusted data* dan disanitasi sebelum disisipkan ke prompt model.
- **Pembatasan Gmail & Google Drive:** Konten email/dokumen Drive tidak diekstrak menjadi embedding maupun dikirim ke AI eksternal.
