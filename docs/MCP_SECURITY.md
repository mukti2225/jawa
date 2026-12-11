# JAWIR — MCP Security

- **Credential Isolation:** Token Google OAuth dan GitHub tidak pernah dikirim ke server MCP. Kredensial MCP dienkripsi per server dan diredaksi (`redactMcpSecrets()`) dari log serta respons.
- **Prompt Injection Defense:** Seluruh output, deskripsi, dan galat server MCP dibungkus `frameUntrustedMcpContent()`.
- **Privacy Boundary:** Data Gmail dan Google Drive tetap terisolasi dan tidak pernah dikirim ke MCP server.
- **SSRF & Anti-DNS Rebinding:** Endpoint lokal/privat/HTTP ditolak sebelum koneksi dan diikat ke IP publik tervalidasi saat koneksi TCP dibuka.
