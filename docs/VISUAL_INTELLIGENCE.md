# Visual Intelligence System — JAWIR (Phase 10B)

## Ringkasan
Visual Intelligence System memungkinkan JAWIR menganalisis gambar, screenshot, dan perbandingan desain melalui Gemini (`gemini-3.5-flash-lite`) menggunakan infrastruktur AI Core, Agent Orchestrator, Knowledge Graph, dan AI Budget Manager yang sudah ada.

- **UI Workspace:** Tab **Analisis Visual** pada `/assistant` (`src/components/assistant/visual-analysis-panel.tsx`) mendukung upload file, *drag & drop*, *clipboard paste*, *mobile image picker*, dan *camera capture* eksplisit.
- **Penyimpanan:** Hanya metadata analisis (`visual_analyses` pada `drizzle/0016_slow_junta.sql`) yang disimpan di Neon PostgreSQL; gambar asli Base64 **tidak disimpan permanen**.
- **Persetujuan:** Penyimpanan hasil analisis ke ingatan (`memories`) hanya dilakukan jika pemilik menekan **Simpan ke Ingatan**.
