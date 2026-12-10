# Entity Relationships & Resolution — JAWIR (Phase 09)

## Jenis Hubungan (`knowledge_relationships`)
`belongs_to`, `related_to`, `works_on`, `depends_on`, `uses`, `supports`, `has_preference`, `has_goal`, `references`, `derived_from`, `supersedes`, `contradicts`.

## Resolusi Entitas (`resolveEntityCandidate`)
- Kecocokan ID resource (`linkedResourceId`) langsung menggunakan ulang entitas yang ada.
- Entitas bertipe **`person`**, **`organization`**, dan **`project`** **tidak pernah digabungkan otomatis** hanya karena kesamaan nama; kecocokan serupa otomatis masuk ke `knowledge_suggestions` (`entity_merge`) untuk persetujuan pemilik.
- Ekstraksi deterministik (`syncDeterministicKnowledgeGraph`) berjalan dengan **0 panggilan AI**; ekstraksi opsional berbasis Gemini (`suggestKnowledgeFromMemoryWithGemini`) selalu menghasilkan status `suggested` dan divalidasi dengan Zod.
