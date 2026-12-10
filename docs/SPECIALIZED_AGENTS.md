# JAWIR — Specialized Personal Agents (Phase 08B)

**Last Updated:** 2026-12-11

All specialized agents run through the single shared `Agent Orchestrator`, `Permission Engine`, `Tool Registry`, and `Execution Engine`. All agents are **disabled by default** (`defaultEnabled: false`) until explicitly enabled by the owner.

## 1. Agent Roster

| Agent ID | Nama Tampilan | Kebijakan Risiko | Sumber Informasi Diizinkan |
| --- | --- | --- | --- |
| `planning_agent` | Agen Perencanaan | `read_and_confirm_mutations` | `tasks`, `projects`, `goals`, `google_calendar`, `memories_non_sensitive`, `intelligence_insights` |
| `creative_agent` | Agen Kreatif | `read_only_bounded` | `projects`, `goals`, `memories_non_sensitive` |
| `coding_agent` | Agen Pengembangan | `read_only_bounded` | `projects`, `tasks`, `github`, `memories_non_sensitive` |
| `research_agent` | Agen Riset | `read_only_bounded` | `memories_non_sensitive`, `projects`, `github`, `intelligence_insights` |
| `analyst_agent` | Agen Analisis | `read_only_bounded` | `tasks`, `projects`, `goals`, `activity_logs`, `github` |
| `memory_agent` | Agen Ingatan | `read_only_bounded` | `memories_non_sensitive`, `projects`, `goals` |
| `jawir_general` | Agen Umum JAWIR (Fallback) | `read_and_confirm_mutations` | Semua konteks non-sensitif (kecuali Gmail & Google Drive) |

## 2. Explicit Limitations

- **Semua Agen:** Data Gmail, Google Drive, dan ingatan bertanda `isSensitive = true` dikecualikan secara ketat dari pemrosesan agen dan AI.
- **Agen Perencanaan:** Tidak mengubah kalender eksternal secara otomatis.
- **Agen Kreatif:** Tidak membuat file desain/gambar/video dan tidak mempublikasikan ke media sosial.
- **Agen Pengembangan:** Hanya membaca metadata GitHub read-only; tidak membaca source code penuh, tidak menjalankan terminal, deployment, commit, atau PR.
- **Agen Riset:** Pencarian internet eksternal belum aktif (`DisabledWebSearchAdapter`); hanya menggunakan referensi internal yang tersimpan.
- **Agen Analisis:** Statistik bergantung pada data tercatat di Neon dan tidak menyimpulkan produktivitas dari jumlah commit saja.
- **Agen Ingatan:** Tidak menggabungkan, menghapus, atau mengubah ingatan tanpa persetujuan eksplisit.
