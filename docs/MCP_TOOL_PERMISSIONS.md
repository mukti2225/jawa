# JAWIR — MCP Tool Permissions

- **Default Disabled:** Setiap tool yang baru ditemukan memiliki `approved = false` dan `enabled = false`.
- **Namespace Isolation:** Seluruh tool diberi prefix `mcp.<serverKey>.<toolName>` agar tidak menimpa tool bawaan (*tool shadowing prevention*).
- **Schema Fingerprint Invalidation:** Jika `inputSchema`, `outputSchema`, `name`, atau `description` berubah pada `tools/list` berikutnya, `approved` dan `enabled` otomatis di-reset ke `false`.
- **Unknown Risk Blocking:** Tool berisiko `unknown_risk` tidak dapat diaktifkan.
