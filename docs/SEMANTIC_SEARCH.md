# Semantic Search & pgvector Evaluation — JAWIR (Phase 09)

## Hasil Evaluasi
- **Dukungan PostgreSQL (`pgvector`):** Ekstensi `vector` v`0.8.7` tersedia pada instance Neon PostgreSQL (`pg_available_extensions`), saat ini `installed_version: null` (belum diaktifkan).
- **Kebijakan Free-First:** JAWIR tidak mengaktifkan layanan embedding berbayar secara otomatis. Pencarian utama menggunakan **Hybrid Retrieval** deterministik (Full-Text/Keyword + Exact Match + Bounded Graph Traversal).
- **Kesiapan Tabel (`knowledge_embeddings`):** Tabel `knowledge_embeddings` telah disiapkan dengan kolom `modelIdentifier`, `dimensions`, `contentHash`, `vectorData`, dan `aiProcessingAllowed` serta *foreign key cascade* ke `memories` dan `knowledge_entities` sehingga penghapusan ingatan otomatis menghapus embedding terkait.
- **Keterbatasan:** Semantic similarity berbasis vektor non-aktif secara default hingga pemilik secara eksplisit mengonfigurasi model embedding yang kompatibel dan mengizinkan pemrosesan AI.
