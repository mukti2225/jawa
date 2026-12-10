# JAWIR — Agent Routing Architecture

**Last Updated:** 2026-12-11

Implemented in `src/core/agent/router.ts` (`selectAgentForObjective`) and `src/core/agent/intent.ts` (`classifyAgentObjective`).

## Selection Order

1. **Simple / Clarification / Unsupported Gate:** Sapaan (`halo`, `status`) diarahkan ke Obrolan biasa; input terlalu singkat meminta klarifikasi; mutasi eksternal (kirim email, SQL, terminal, push repo) ditolak sebelum loop agen.
2. **Manual Mode:** Jika pemilik memilih agen tertentu secara manual, router memverifikasi bahwa agen terdaftar, aktif (`enabled = true`), tidak dijeda darurat (`emergencyPaused = false`), dan memiliki izin untuk skenario tersebut (mis. agen baca-saja ditolak untuk mutasi tugas).
3. **Automatic Capability Matching:** Router memetakan skenario ke agen khusus yang sesuai (`planning_agent`, `creative_agent`, `coding_agent`, `research_agent`, `analyst_agent`, `memory_agent`).
4. **General Fallback:** Jika agen khusus nonaktif tetapi `jawir_general` aktif, router mengalihkan ke `jawir_general` dengan alasan transparan.
5. **Auditability:** `selectionMode` (`auto` | `manual`) dan `selectionReason` disimpan di `agent_runs` dan ditampilkan di UI.

Model AI **tidak pernah** diizinkan memberikan izin tool atau hak akses baru di luar konfigurasi server.
