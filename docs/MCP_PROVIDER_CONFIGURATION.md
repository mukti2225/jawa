# JAWIR — MCP Provider Configuration & Free-First Policy

- **Free-First:** Server MCP dengan `costClassification = "potential_paid"` diblokir secara default (`allowPaid = false`).
- **Budget Accounting:** Eksekusi MCP non-AI dicatat sebagai `model = "mcp_remote"`, `route = "mcp_execution"` di tabel `aiUsage` tanpa mengurangi kuota token Gemini.
- **Scheduled MCP Actions:** Dinonaktifkan pada Phase 11C.
