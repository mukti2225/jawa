# JAWIR — Agent Capabilities & Tool Matrix

**Last Updated:** 2026-12-11

## Tool Allowlists per Agent

| Tool ID | Risk | Planning | Creative | Coding | Research | Analyst | Memory | General |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `read_projects` | `read_only` | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| `read_tasks` | `read_only` | Yes | - | Yes | - | Yes | - | Yes |
| `read_goals` | `read_only` | Yes | Yes | - | - | Yes | Yes | - |
| `read_calendar` | `read_only` | Yes | - | - | - | - | - | Yes |
| `find_free_calendar_windows` | `read_only` | Yes | - | - | - | - | - | - |
| `read_github` | `read_only` | - | - | Yes | Yes | Yes | - | Yes |
| `read_memories` | `read_only` | Yes | Yes | Yes | Yes | - | Yes | Yes |
| `search_memories` | `read_only` | - | Yes | - | Yes | - | Yes | - |
| `detect_memory_duplicates` | `read_only` | - | - | - | - | - | Yes | - |
| `read_insights` | `read_only` | Yes | - | - | Yes | - | - | Yes |
| `analyze_project_progress` | `read_only` | - | - | Yes | - | Yes | - | Yes |
| `analyze_task_metrics` | `read_only` | - | - | - | - | Yes | - | - |
| `read_activity_summary` | `read_only` | - | - | - | - | Yes | - | - |
| `propose_create_task` | `internal_mutation` | Yes | - | - | - | - | - | Yes |
| `propose_update_task_priority` | `internal_mutation` | Yes | - | - | - | - | - | Yes |

## Shared Execution & AI Budget

- **Global Daily Agent Run Limit:** Maksimum `3` agent runs per hari (berlaku bersama untuk seluruh agen).
- **Per-Run AI Limit:** Maksimum `4` panggilan Gemini aktual per eksekusi.
- **Max Steps:** Maksimum `5` langkah per eksekusi (`1` retry, `1` replanning).
