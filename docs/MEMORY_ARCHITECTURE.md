# Memory Architecture — JAWIR (Phase 09)

## Kategori Ingatan (`memories.memory_type`)
1. `semantic` — Fakta & pengetahuan umum.
2. `episodic` — Kejadian & pengalaman.
3. `procedural` — Langkah kerja & kebiasaan.
4. `preference` — Preferensi desain, gaya, & pilihan pribadi.
5. `project` — Konteks proyek.
6. `goal` — Konteks tujuan pribadi.

## Siklus Hidup & Temporal Knowledge
- **Capture & Normalize:** Input manual atau hasil persetujuan disimpan dengan `provenance`, `verificationStatus`, `accessScope`, `aiProcessingAllowed`, dan `retentionPolicy`.
- **Koreksi Temporal (`correctMemoryWithTemporalHistory`):** Membuat versi ingatan baru yang `confirmed` lalu menandai versi lama sebagai `outdated`, mengisi `validUntil`, dan menautkan `supersededBy` agar riwayat perubahan tidak hilang.
- **Secure Deletion (`secureDeleteMemory`):** Menghapus ingatan beserta `knowledge_sources` dan `knowledge_embeddings` terkait secara permanen dan mencatat log audit minimal tanpa menyisakan salinan isi pribadi yang telah dihapus.
