# Unified Multimodal System — JAWIR (Phase 10D)

## Arsitektur Terpadu (`src/core/multimodal/`)
Phase 10D menyatukan **Text + Voice + Image + Document + Knowledge Graph + Specialized Agents** ke dalam satu alur kerja di `/assistant`:
- **Unified Composer (`src/components/assistant/unified-composer.tsx`):** Satu komposer untuk input teks, mikrofon suara (`SpeechRecognition`), lampiran gambar (`JPEG/PNG/WEBP`), lampiran dokumen (`.txt/.md/.csv/.tsv/.json`), pilihan agen otomatis/manual, dan pembacaan respons suara (`SpeechSynthesis`).
- **Unified Message Schema (`drizzle/0018_faulty_gabe_jones.sql`):** Menambahkan `content_parts` dan `source_citations` pada `messages` secara non-destruktif.
- **Orchestrator (`src/core/multimodal/orchestrator.ts`):** Menggabungkan konteks lintas modality, menegakkan AI Budget Manager Phase 08E, dan mencatat sitasi sumber aktual.
