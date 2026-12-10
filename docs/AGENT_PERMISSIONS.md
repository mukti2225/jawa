# JAWIR — Agent Permissions & Approval Model

1. **Default-Deny Authorization:** `executeAuthorizedAgentTool()` and `evaluateToolCapability()` reject any tool not present in `AGENT_TOOL_CATALOG` and the agent's `allowedTools` list.
2. **Parameter-Bound Approvals:** Every `agent_approvals` row stores `paramsHash` (SHA-256 of sorted params), `planHash`, and `expiresAt` (`24h`). `verifyApprovalBinding()` rejects replays (`status !== "pending"`), expired approvals, and tampered parameters.
3. **Untrusted Data Isolation:** Tool outputs passed to Gemini are wrapped with `frameUntrustedData()` (`<untrusted_data>`) with prompt-injection control directives stripped.
4. **No Hidden Chain-of-Thought or Memory Poisoning:** Only observable step summaries and sanitized references are persisted; agent outputs are never automatically promoted into trusted personal memories.
