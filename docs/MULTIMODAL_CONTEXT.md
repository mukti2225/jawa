# Multimodal Context Builder — JAWIR (Phase 10D)

## Pengumpulan Konteks (`runUnifiedMultimodalInteraction`)
Konteks disusun secara selektif dengan batas token dan izin per agen:
1. Instruksi pengguna (teks atau transkrip suara yang telah disanitasi).
2. Lampiran gambar aktif (tervalidasi *magic bytes* & kompresi klien).
3. Kutipan relevan dari dokumen terlampir atau tersimpan (`retrieveRelevantDocumentChunks`) + ringkasan spreadsheet deterministik.
4. Konteks Knowledge Graph terizinkan per agen (`retrieveAgentKnowledgeContext`).
5. Ringkasan analisis visual terbaru bila tidak ada gambar baru dan konteks percakapan 4 pesan terakhir.
