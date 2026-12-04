# 🐟 DeepSeek Harness (Cat Bosses the Big Fat Fish)

> The cat dispatches; the big fat fish does the work. Antigravity makes the decisions, while your local DeepSeek Harness handles the grunt work.

**English** | [简体中文完整文档](README.zh-CN.md)

<p align="center">
  <img src="assets/preview-pet.jpg" alt="Neko &amp; FatFish Sleeping Preview" width="320" />
  <img src="assets/preview-pet-working.jpg" alt="Neko Working &amp; FatFish Sleeping Preview" width="320" />
</p>

> **中文简介**：`neko-enslaves-fatfish`（猫猫奴役大肥鱼）是一个零第三方依赖的 Google Antigravity 插件，通过标准 MCP 协议把写单测、提取、局部编码等体力活外包给本机 **DeepSeek Harness (`dsh`)**。内置 **12fps 透明动态 Sidecar 监视器** + **Windows 原生透明置顶桌面宠物（🐾 一键召唤，支持拖拽与 1x/1.5x/2x 缩放）** + **Antigravity 生命周期钩子联动**：平时两只一起闭眼呼呼大睡（`zZZ`），猫猫干活时自己醒来敲代码，派单给大肥鱼时瞬间把鱼鱼惊醒开工，交差庆祝 8 秒后双双回去睡觉！完整中文说明见 [README.zh-CN.md](README.zh-CN.md)。

## What This Is

A **zero-third-party-dependency** Google Antigravity plugin. No `npm install` is required: the plugin itself runs entirely on the **Node.js 20+ standard library**. It bridges Antigravity to a local **DeepSeek Harness** over the standard **MCP** protocol (`dsh --profile headless --json`) and ships with a cute, cartoon speech-bubble-style real-time monitor on the right: the Native Sidecar **“大肥鱼打工监视器”** (Big Fat Fish Work Monitor).

In short: Antigravity stays the brain, the big fat fish takes on code generation, unit tests, long-document triage, and other grunt work, and the cat watches the whole shift in real time.

## Highlights

| Feature | What it does |
| --- | --- |
| **100% compliant, zero intrusion** | Does not modify the official `app.asar`, inject CDP, or extract/reverse-proxy Antigravity OAuth tokens. Fully compliant with Google Antigravity's official plugin and MCP specifications. |
| **Ready out of the box** | Automatically locates the local DeepSeek Harness installation via the `DSH_EXE` environment variable, Desktop/Start Menu shortcuts, common install directories, macOS Applications, and PATH. |
| **Real-time streaming work monitor & Desktop Pet** | The right-side Native Sidecar panel renders 12fps transparent animated WebP sprites and tracks `dsh --json` in real time. On Windows, click **🐾 桌宠** to summon a frameless, always-on-top, draggable Desktop Pet (1x / 1.5x / 2x) synced via `hooks.json` (`PreInvocation` / `PreToolUse` / `Stop`): both sleep peacefully (`zZZ`) when idle, the cat wakes up to code when Antigravity works, and the fish jolts awake when dispatched! |
| **Built-in `deepseek-worker` skill** | Teaches Antigravity to delegate the right kind of grunt work—code generation, unit tests, initial long-text triage—to DeepSeek Harness. |

## How It Works

```text
Antigravity
    │  standard MCP (stdio)
    ▼
deepseek-harness MCP server
    │  dsh --profile headless --json
    ▼
Local DeepSeek Harness
    │
    └── status / output / tokens ──▶ Native Sidecar "大肥鱼打工监视器"
```

## Requirements

| Component | Requirement |
| --- | --- |
| Google Antigravity | Installed |
| DeepSeek Harness | Installed locally, with `dsh` runnable (or discoverable by the plugin) |
| Node.js | **20+** |
| OS | Windows, macOS, or Linux |

> The plugin has no third-party npm dependencies. You do not need to—and should not have to—run `npm install`.

## Installation

### Windows (PowerShell)

```powershell
# Install
.\install.ps1

# Uninstall
.\install.ps1 -Uninstall
```

### macOS / Linux

```bash
# Install
bash install.sh

# Uninstall
bash install.sh --uninstall
```

### Manual Installation

You can also copy the whole project directory into Antigravity's plugin directory:

```text
~/.gemini/config/plugins/antigravity-deepseek-harness
```

After installation, reload plugins in Antigravity. If the plugin and Sidecar do not appear immediately, restart Antigravity.

### Check That the Fish Clocked In

You can simply ask Antigravity:

> Check the big fat fish's status and version.

`deepseek_status` reports the auto-detected path, API key readiness, and run statistics. `deepseek_version` shows the installed `dsh` version.

## Directory Layout

```text
antigravity-deepseek-harness/
├── plugin.json                          # Antigravity plugin manifest
├── mcp_config.json                      # MCP server launch configuration
├── assets/                              # Logo and cartoon assets
├── mcp/                                 # MCP server, dsh discovery, state storage
├── sidecars/monitor/                    # Native Sidecar monitor
├── skills/deepseek-worker/SKILL.md      # Delegation skill
├── install.ps1                          # Windows install / uninstall script
└── install.sh                           # macOS / Linux install / uninstall script
```

## MCP Tools

| Tool | Purpose |
| --- | --- |
| `deepseek_run` | Dispatch a task to the local DeepSeek Harness and stream progress to the monitor. |
| `deepseek_status` | Check the auto-detected path, API key status, and run statistics. |
| `deepseek_version` | Check the local `dsh` version. |

### `deepseek_run`

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `task` | string | Yes | The task or prompt to send to DeepSeek Harness. |
| `cwd` | string | No | Working directory for the task. Defaults to the configured default workspace, then the current working directory. |
| `session_id` | string | No | Resume an existing headless session. |
| `permission_mode` | string | No | Optional permission preset, such as `read-only` or `workspace-write`. |
| `approval_policy` | string | No | `never` or `ask`; defaults to `never`. |
| `timeout_ms` | number | No | Execution timeout in milliseconds; defaults to `180000`. |

Example arguments:

```json
{
  "task": "Add unit tests for src/utils.ts and write them to src/utils.test.ts",
  "cwd": "E:\\work\\demo",
  "approval_policy": "never",
  "timeout_ms": 180000
}
```

> `cwd` is optional, but passing the target workspace explicitly is recommended so the big fat fish works in the right directory.

### `deepseek_status`

Checks the auto-detected DeepSeek Harness path, API key readiness, and recent run statistics. Run this first if the fish cannot be found.

### `deepseek_version`

Runs the local `dsh --version` and returns the installed DeepSeek Harness version.

## The Work Monitor

The right-side Native Sidecar panel uses a cute cartoon speech-bubble style, so you can see whether the big fat fish is slacking off without digging through logs.

| Status | Meaning |
| --- | --- |
| 摸鱼待命 | Idle, waiting for the cat to dispatch a task. |
| 正在打工 | Working; progress and output preview update live. |
| 交差完成 | Done; the result and token usage are available. |
| 报错 | Failed; the panel shows the error. |

The panel also displays **token usage** and a **run history (the “work ledger”)**. In the collapsible settings section, you can configure:

- The default workspace
- The API key

## API Key Configuration

Use any one of the following methods.

1. **In the DeepSeek Harness desktop app**: open the **Models** page and enter `DEEPSEEK_API_KEY`.
2. **In the monitor panel**: open the settings section of the right-side **“大肥鱼打工监视器”**, enter the key, and save. The key is stored only in the local `plugin_data/config.json` and is not checked into Git.
3. **Via a system environment variable**: set `DEEPSEEK_API_KEY` in the environment that launches Antigravity.

> Do not commit your API key or the local `plugin_data/config.json` to version control.

## Auto-Detection

The plugin looks for the local DeepSeek Harness installation in this order:

1. The `DSH_EXE` environment variable
2. Windows Desktop / Start Menu shortcuts
3. Common installation directories
4. macOS Applications
5. `dsh` on PATH

If auto-detection fails, point `DSH_EXE` at the DeepSeek Harness executable and run `deepseek_status` again.

## Security and Compliance

- Does not modify the official `app.asar`.
- Does not inject CDP.
- Does not extract or reverse-proxy Antigravity OAuth tokens.
- Fully complies with Google Antigravity's official plugin and MCP specifications.
- Has zero third-party dependencies and relies only on the Node.js 20+ standard library.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| `deepseek_status` cannot find DeepSeek Harness | Make sure DeepSeek Harness is installed; set `DSH_EXE` to the executable and retry. |
| Missing API key / credential error | Configure `DEEPSEEK_API_KEY` using any of the three methods above. |
| The task times out | Increase `timeout_ms` for `deepseek_run`, or split the task into smaller pieces. |
| The panel does not update | Make sure the Sidecar is loaded and the task was dispatched through `deepseek_run`; restart Antigravity if needed. |

## Asset Attributions

The animated WebP spritesheets in `assets/sprites/anim/` are sourced from [hunmer/aboutme-pets](https://github.com/hunmer/aboutme-pets) (non-commercial use only):
- `fish-*.webp` (`pets/dsh`): originally from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet), converted by `hunmer/aboutme-pets`.
- `cat-*.webp` (`pets/gemini`): animated by `hunmer/aboutme-pets` based on character designs from [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet) ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)).

## License

MIT (code only; animated sprite assets remain under their respective upstream non-commercial terms above).
