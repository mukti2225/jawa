# JAWIR — Tool Permissions (Least Privilege)

Setiap agen hanya menerima subset tool sesuai perannya di `AGENT_REGISTRY_SPECS` (`src/core/agent/types.ts`):
- **Creative Agent:** konteks proyek, ingatan non-sensitif, dokumen, analisis visual, pemrosesan teks/data, riset terverifikasi.
- **Coding Agent:** metadata GitHub read-only, konteks proyek, dokumen terproses, Public Web Reader, kalkulator.
- **Planning Agent:** Calendar read-only, tugas, target, tanggal/waktu, kalkulator, ingatan non-sensitif, usulan mutasi bertahap.
- **Analysis Agent:** data terotorisasi, kalkulator, pemrosesan data, dokumen, metrik tugas & proyek, kondisi sistem.
- **Research Agent:** Public Web Reader, RSS, Research Cache, verifikasi sumber (`GEMINI_SEARCH_GROUNDING_ENABLED="false"`).
- **Memory Agent:** Knowledge Graph, pencarian ingatan non-sensitif, deteksi duplikat, pemrosesan teks, usulan simpan ingatan.

Mutasi eksternal dan handoff yang memperluas izin diblokir secara keras.
