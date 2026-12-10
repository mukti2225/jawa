# Hybrid Knowledge Retrieval — JAWIR (Phase 09)

## Strategi Pencarian (`retrieveHybridKnowledge`)
Menggabungkan beberapa sinyal deterministik tanpa biaya API eksternal:
1. **Exact Match:** Kecocokan nama kanonik atau alias ternormalisasi.
2. **Keyword / Full-Text Matching:** Pencocokan kata kunci pada judul, isi, dan tag.
3. **Bounded Graph Traversal:** Penelusuran graf maksimal kedalaman **2 hop** (`MAX_GRAPH_TRAVERSAL_DEPTH = 2`) dan maksimal **25 node** (`MAX_GRAPH_NODES_PER_QUERY = 25`).
4. **Verification Status:** Memprioritaskan `confirmed` > `source_backed` > `unverified` > `suggested`.
5. **Temporal & Recency:** Mengecualikan record `outdated`, `archived`, `supersededBy != null`, atau yang melewati `validUntil`.

Setiap hasil menyertakan atribusi sumber (`sourceLabel`) dan disaring dari potensi *prompt injection* melalui `sanitizeUntrustedKnowledgeText`.
