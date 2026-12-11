# JAWIR — MCP Architecture

Alur integrasi Model Context Protocol:
`JAWIR Interface → Agent Orchestrator → Universal Tool Registry (mcp.<server>.<tool>) → MCP Client / Action Adapter → Universal Action Engine → Execution & Verification`

- Native tools (`calendar.*`, `internal.*`) selalu diprioritaskan daripada MCP bila kapabilitasnya setara (`shouldPreferNativeOverMcp()`).
- Seluruh remote MCP tool dinonaktifkan secara default dan harus diotorisasi eksplisit oleh pemilik.
