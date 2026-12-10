# Personal Knowledge Graph — JAWIR (Phase 09)

## Arsitektur
Personal Knowledge Graph JAWIR dibangun langsung di atas **Neon PostgreSQL + Drizzle ORM** tanpa database graph eksternal tambahan:

- **`knowledge_entities`**: 14 jenis entitas (`person`, `organization`, `brand`, `project`, `task`, `goal`, `topic`, `concept`, `technology`, `preference`, `decision`, `event`, `document_ref`, `deliverable_ref`).
- **`knowledge_aliases`**: alias ternormalisasi untuk pencocokan entitas.
- **`knowledge_relationships`**: 12 jenis hubungan berarah dengan `evidence`, `generationMethod` (`deterministic`, `user`, `ai_suggested`), `verificationStatus`, serta dukungan temporal (`validFrom`, `validUntil`, `supersededBy`).
- **`knowledge_sources`**: atribusi sumber untuk setiap entitas, hubungan, dan ingatan.
- **`knowledge_suggestions`**: antrean saran hubungan, penggabungan entitas ambigu, dan koreksi yang wajib disetujui pemilik sebelum mengubah graph.
- **`knowledge_embeddings`**: tabel persiapan opsional (non-aktif secara default).

## Visualisasi & Halaman Ingatan
Halaman `/memory` menyediakan tab **Peta Pengetahuan** (`src/components/memory/knowledge-graph-panel.tsx`):
- **Desktop:** Kanvas SVG ringan (maks. 40 node bersamaan), kontrol zoom, filter jenis entitas & hubungan, mode Fokus Entitas, serta panel detail sumber & relasi.
- **Mobile:** Tampilan daftar terstruktur yang ramah sentuhan (`min-h-[44px]`).
