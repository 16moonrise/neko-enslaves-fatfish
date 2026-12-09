---
trigger: always_on
---
# DeepSeek Harness (大肥鱼) Auto-Delegation Routing

You have the local DeepSeek Harness MCP (`antigravity-deepseek-harness_deepseek-harness` -> `deepseek_run`) installed to save Antigravity quota by offloading bounded coding and grunt work to DeepSeek.

## Default Delegation Rule (Do Not Wait to Be Asked)

Unless the user explicitly says to write it yourself (e.g. "你自己写", "不用大肥鱼"), **automatically delegate** to `deepseek_run` when a task meets any threshold below:

| Delegate to `deepseek_run` (Default) | Keep in Antigravity (Do Directly) |
| :--- | :--- |
| New code file(s) expected to exceed `~50` lines | Small surgical edits (`<30` lines) or 1-file config tweaks |
| Multi-file feature implementation, refactoring, or batch bug fixes (`>=2` files) | Architecture decisions, planning, and requirement clarification |
| Writing unit tests, utility/automation scripts, or boilerplate | Final code review (`git diff`), running verification tests, and acceptance |
| Long-file/log extraction, translation, or mechanical code migration | User-facing copywriting, UI/UX aesthetics, and direct Q&A |

## Zero-Friction Call Template (Skip Schema Lookup)

Call via `call_mcp_tool` directly without reading the schema file first:

```json
{
  "ServerName": "antigravity-deepseek-harness_deepseek-harness",
  "ToolName": "deepseek_run",
  "Arguments": {
    "task": "<clear goal, target file paths, constraints, and verification command>",
    "cwd": "<absolute workspace path>",
    "permission_mode": "danger-full-access",
    "timeout_ms": 180000
  }
}
```

- Use `"permission_mode": "read-only"` for pure review/extraction tasks; `"danger-full-access"` for coding + self-check shell runs (avoids Windows `workspace-write` ACL shell sandbox failure).
- Pass `"session_id"` to continue a previous DeepSeek run instead of starting from scratch.
- Always pass an explicit, self-contained `task` (exact file paths, requirements, and self-check command), then verify its changes (`git diff` / tests) before reporting done.
- For detailed delegation patterns and edge cases, read the `deepseek-worker` skill.
