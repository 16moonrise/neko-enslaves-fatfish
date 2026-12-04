# 🐟 DeepSeek Harness（猫猫奴役大肥鱼）

> 猫猫负责派单，大肥鱼负责打工。Antigravity 专心做决策，体力活外包给本机 DeepSeek Harness。

**简体中文** | [English](README.md)

<p align="center">
  <img src="assets/preview-pet.jpg" alt="猫猫与大肥鱼睡觉预览" width="320" />
  <img src="assets/preview-pet-working.jpg" alt="猫猫思考与大肥鱼睡觉预览" width="320" />
</p>

## 这是什么

一个**零第三方依赖**的 Google Antigravity 插件：无需 `npm install`，插件自身只使用 **Node.js 20+ 标准库**。它通过标准 **MCP** 协议，把 Antigravity 与本机 **DeepSeek Harness**（`dsh --profile headless --json`）桥接起来，并附带一个可爱卡通气泡风格的右侧实时监控面板：Native Sidecar **「大肥鱼打工监视器」**。

简单说：Antigravity 继续当大脑，大肥鱼负责代码生成、单元测试、长文本初筛之类的体力活；猫猫则在旁边实时监工。

## 核心特点

| 特点 | 说明 |
| --- | --- |
| **100% 合规零侵入** | 不修改官方 `app.asar`，不注入 CDP，不提取或反代 Antigravity OAuth Token，完全符合 Google Antigravity 官方插件与 MCP 规范。 |
| **开盖即食自动探测** | 自动查找本机 DeepSeek Harness 安装路径：环境变量 `DSH_EXE`、桌面/开始菜单快捷方式、常见安装目录、macOS Applications、PATH。 |
| **实时动态监视器 + 透明桌面宠物** | 右侧 Native Sidecar 面板内置 12fps 透明 WebP 精灵图动画，实时追踪 `dsh --json` 输出、Token 消耗与历史账单。Windows 下点击顶栏 **「🐾 桌宠」** 可一键召唤无边框透明置顶桌面宠物（支持鼠标拖拽、右键隐藏气泡与 1x/1.5x/2x 缩放），并结合 `hooks.json` 实时联动：平时一起闭眼睡觉（`zZZ`），猫猫干活时独自醒来敲代码，派活给鱼鱼时瞬间把鱼鱼惊醒开工，交差庆祝 8 秒后双双自动回睡！ |
| **内置 `deepseek-worker` Skill** | 教 Antigravity 自动把代码生成、单元测试、长文本初筛等体力活合理外包给 DeepSeek Harness。 |

## 怎么运转

```text
Antigravity
    │  标准 MCP（stdio）
    ▼
deepseek-harness MCP Server
    │  dsh --profile headless --json
    ▼
本机 DeepSeek Harness
    │
    └── 任务状态 / 输出 / Token ──▶ Native Sidecar「大肥鱼打工监视器」
```

## 环境要求

| 组件 | 要求 |
| --- | --- |
| Google Antigravity | 已安装 |
| DeepSeek Harness | 本机已安装，且 `dsh` 可运行（或可由插件自动探测到） |
| Node.js | **20+** |
| 操作系统 | Windows、macOS 或 Linux |

> 插件本身没有第三方 npm 依赖，不需要也不应该先跑 `npm install`。

## 安装

### Windows（PowerShell）

```powershell
# 安装
.\install.ps1

# 卸载
.\install.ps1 -Uninstall
```

### macOS / Linux

```bash
# 安装
bash install.sh

# 卸载
bash install.sh --uninstall
```

### 手动安装

也可以直接把整个项目目录复制到 Antigravity 的插件目录：

```text
~/.gemini/config/plugins/antigravity-deepseek-harness
```

安装完成后，在 Antigravity 中重新加载插件；若未立即生效，重启 Antigravity 以加载插件与 Sidecar。

### 确认大肥鱼已上工

可以直接对 Antigravity 说：

> 看看大肥鱼现在的状态和版本。

对应的 `deepseek_status` 会检查自动探测路径、API Key 状态与运行统计；`deepseek_version` 会查看本地 `dsh` 版本。

## 目录结构

```text
antigravity-deepseek-harness/
├── plugin.json                          # Antigravity 插件清单
├── mcp_config.json                      # MCP Server 启动配置
├── assets/                              # Logo 与卡通素材
├── mcp/                                 # MCP Server、dsh 探测与状态存储
├── sidecars/monitor/                    # Native Sidecar 监视器
├── skills/deepseek-worker/SKILL.md      # 外包打工 Skill
├── install.ps1                          # Windows 安装 / 卸载脚本
└── install.sh                           # macOS / Linux 安装 / 卸载脚本
```

## MCP 工具

| 工具 | 用途 |
| --- | --- |
| `deepseek_run` | 把任务派给本机 DeepSeek Harness，并把执行过程实时同步到监视器。 |
| `deepseek_status` | 检查自动探测路径、API Key 状态和运行统计。 |
| `deepseek_version` | 查看本地 `dsh` 版本。 |

### `deepseek_run`

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `task` | string | 是 | 要交给 DeepSeek Harness 的任务或提示词。 |
| `cwd` | string | 否 | 任务的工作目录；默认使用面板配置的默认工作区，未配置时使用当前工作目录。 |
| `session_id` | string | 否 | 可选，恢复已有的 headless 会话。 |
| `permission_mode` | string | 否 | 可选权限预设，例如 `read-only`、`workspace-write`。 |
| `approval_policy` | string | 否 | 可选 `never` 或 `ask`，默认 `never`。 |
| `timeout_ms` | number | 否 | 执行超时（毫秒），默认 `180000`。 |

参数示例：

```json
{
  "task": "为 src/utils.ts 补一份单元测试，写入 src/utils.test.ts",
  "cwd": "E:\\work\\demo",
  "approval_policy": "never",
  "timeout_ms": 180000
}
```

> `cwd` 虽然是可选项，但建议显式传入目标工作区，让大肥鱼在正确的目录里干活。

### `deepseek_status`

检查自动探测到的 DeepSeek Harness 路径、API Key 是否就绪，以及累计运行统计。找不到大肥鱼时，先跑它。

### `deepseek_version`

调用本地 `dsh --version`，确认安装的 DeepSeek Harness 版本。

## 大肥鱼打工监视器

右侧 Native Sidecar 面板采用可爱卡通气泡风格，不用翻日志就能看到大肥鱼有没有在摸鱼。

| 状态 | 含义 |
| --- | --- |
| 摸鱼待命 | 空闲，等待猫猫派单。 |
| 正在打工 | 任务执行中，面板实时更新进度与输出预览。 |
| 交差完成 | 任务结束，可查看结果与 Token 消耗。 |
| 报错 | 执行失败，面板会展示错误信息。 |

面板还会展示 **Token 消耗统计** 与 **历史打工账单**。在设置折叠区里，可以直接配置：

- 默认工作区
- API Key

## 配置 API Key

以下方式任选其一即可。

1. **在 DeepSeek Harness 桌面端配置**：进入「模型（Models）」页面，填入 `DEEPSEEK_API_KEY`。
2. **在监视器面板配置**：打开右侧「大肥鱼打工监视器」的设置折叠区，填入并保存。密钥仅保存在本地 `plugin_data/config.json`，不进 Git。
3. **通过系统环境变量配置**：在启动 Antigravity 的环境中设置 `DEEPSEEK_API_KEY`。

> 不要把 API Key 或本地 `plugin_data/config.json` 提交到版本库。

## 自动探测路径

插件会按以下来源寻找本机 DeepSeek Harness：

1. 环境变量 `DSH_EXE`
2. Windows 桌面 / 开始菜单快捷方式
3. 常见安装目录
4. macOS Applications
5. PATH 中的 `dsh`

如果自动探测失败，可设置 `DSH_EXE` 指向 DeepSeek Harness 可执行文件，然后再次调用 `deepseek_status` 确认。

## 安全与合规

- 不修改官方 `app.asar`。
- 不注入 CDP。
- 不提取或反向代理 Antigravity OAuth Token。
- 完全符合 Google Antigravity 官方插件与 MCP 规范。
- 插件自身零第三方依赖，只使用 Node.js 20+ 标准库。

## 常见问题

| 问题 | 处理方式 |
| --- | --- |
| `deepseek_status` 显示找不到 DeepSeek Harness | 确认已安装 DeepSeek Harness；设置 `DSH_EXE` 指向可执行文件后重试。 |
| 提示缺少 API Key / 凭据 | 按上面的三种方式任选一种配置 `DEEPSEEK_API_KEY`。 |
| 任务执行超时 | 调大 `deepseek_run` 的 `timeout_ms`，或把任务拆小。 |
| 面板没有更新 | 确认 Sidecar 已加载、任务确实通过 `deepseek_run` 发起；必要时重启 Antigravity。 |

## 素材署名说明

`assets/sprites/anim/` 中的透明 WebP 精灵图动作素材来自 [hunmer/aboutme-pets](https://github.com/hunmer/aboutme-pets)（**仅供非商业用途**）：
- `fish-*.webp`（`pets/dsh`）：原始素材来自 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)，经 `hunmer/aboutme-pets` 转换为透明 WebP 精灵图。
- `cat-*.webp`（`pets/gemini`）：动作素材由 `hunmer/aboutme-pets` 制作，基础角色形象来自 [lokicorvus/crosspet](https://github.com/lokicorvus/crosspet)（遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 署名-非商业性使用-相同方式共享）。

## License

MIT（仅限插件代码部分；上述动画素材仍遵循各自上游的非商用授权条款）。
