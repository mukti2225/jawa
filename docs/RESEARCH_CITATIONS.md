# JAWIR — Research Citations

Seluruh klaim riset yang berasal dari web atau RSS wajib menyertakan `ResearchCitation` terverifikasi:
- `sourceId`, `title`, `url`, `domain`, `publishedAt`, `retrievedAt`, `providerId`, dan `readFullPage`.
- Grounding metadata dari Gemini diekstrak dari `providerMetadata.google.groundingMetadata.groundingChunks`.
- JAWIR dilarang mengarang URL, judul, penulis, atau tanggal, dan wajib membedakan pembacaan halaman penuh (`readFullPage: true`) dari ringkasan/snippet (`readFullPage: false`).
