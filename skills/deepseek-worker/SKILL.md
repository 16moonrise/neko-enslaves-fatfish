---
name: deepseek-worker
description: Delegate bounded coding, long-context extraction, unit test generation, or code review tasks to the local DeepSeek Harness (DeepSeek-V4.1-Flash / 大肥鱼) via the `deepseek-harness` MCP server. Use whenever the user asks to delegate to DeepSeek / 大肥鱼 / 奴隶鱼, or when offloading heavy, well-scoped grunt work saves Antigravity quota.
---

# DeepSeek Harness Worker (`deepseek-worker`)

You have access to the local **DeepSeek Harness** (`dsh --profile headless`) via the `deepseek-harness` MCP tools:

- `deepseek_run`: Dispatch a task to DeepSeek Harness and stream real-time progress to the Sidecar monitor panel.
- `deepseek_status`: Check auto-detected `dsh` path, API key readiness, and recent run stats.
- `deepseek_version`: Check the installed `dsh` CLI version.

## When to Delegate (DeepSeek-V4.1-Flash Sweet Spot)

Delegate to `deepseek_run` when the task fits **high-throughput, well-bounded grunt work**:

1. **Long-context digestion & fact extraction**: Summarizing large logs, long docs, or multi-file source code into structured facts/checklists (1M context window, low cache cost; keeps Antigravity's context lean).
2. **Well-scoped implementation**: Writing unit tests, boilerplate modules, type annotations, docstrings, or splitting/refactoring large files according to a settled plan.
3. **Rule-based batch work**: Format conversion, structured data extraction, or mechanical multi-file edits with explicit rules.
4. **Second-opinion code review**: Hunting for edge-case bugs, null checks, or boundary issues in a specific diff or file.

## When NOT to Delegate (Handle Directly in Antigravity)

Do **not** delegate to DeepSeek-V4.1-Flash for:

1. **Tone-sensitive / human-facing prose** (video scripts, marketing copy, essays, polished Chinese narrative): V4.1-Flash tends to exhibit formulaic phrasing, verbose padding, or "AI/web-novel flavor (鱼味)". If you use it to gather raw facts, always rewrite/polish the final user-facing copy yourself.
2. **UI aesthetics, visual design & CSS polish**: V4.1-Flash's visual taste is mediocre; keep layout aesthetics, color palettes, typography, and micro-interactions in Antigravity, and only offload mechanical logic or tests to DeepSeek.
3. **Ambiguous specs, architecture decisions, or deep/obscure debugging**: V4.1-Flash tends to confidently hallucinate when boundaries are vague, and can lose subtle constraints in long multi-step tool loops (5+ steps).
4. **Tiny 3-second tasks**: Simple edits or quick Q&A where spawning `dsh headless` adds more latency than doing it directly.

## Dispatch Rules (Prevent Hallucination & Drift)

1. **Always pass `cwd`** pointing to the target workspace directory so DeepSeek Harness operates in the right folder.
2. **Scope tightly (one clear deliverable per call)**: Break huge jobs into small, single-pass tasks instead of open-ended multi-turn loops.
3. **Lock down boundaries in the prompt**: Specify exact file paths, allowed/forbidden APIs, expected output format (prefer structured bullets, JSON, or code over free-form prose), and explicit "do not invent files/APIs" constraints.
4. **Always review before reporting**: Inspect returned output or file changes before presenting them to the user; strip any verbose filler or formulaic phrasing.
5. **If `MISSING_CREDENTIAL` occurs**: Tell the user to configure `DEEPSEEK_API_KEY` in the DeepSeek Harness desktop app (**Models / 模型** page), the Sidecar monitor's Settings drawer, or environment variables.
