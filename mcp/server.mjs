import { spawn } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import readline from "node:readline";
import { locateDsh, resolveApiKey, resolveDefaultCwd } from "./dsh-locate.mjs";
import { MonitorStateStore } from "./state-store.mjs";

function parseDataDirArg() {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--data-dir=")) {
      return arg.slice("--data-dir=".length);
    }
  }
  return (
    process.env.DEEPSEEK_HARNESS_DATA_DIR ||
    path.join(homedir(), ".gemini", "config", "plugin_data", "antigravity-deepseek-harness")
  );
}

const DATA_DIR = parseDataDirArg();
const store = new MonitorStateStore(DATA_DIR);

const SERVER_INFO = {
  name: "antigravity-deepseek-harness",
  version: "1.0.0",
};

const TOOLS = [
  {
    name: "deepseek_run",
    description:
      "Dispatch a task to the local DeepSeek Harness (dsh headless) with real-time progress streaming to the Sidecar monitor panel. Always pass `cwd` for the target workspace.",
    inputSchema: {
      type: "object",
      properties: {
        task: {
          type: "string",
          description: "The prompt or task instruction to send to DeepSeek Harness.",
        },
        cwd: {
          type: "string",
          description: "Working directory for the task (defaults to configured default or current workspace).",
        },
        session_id: {
          type: "string",
          description: "Optional existing headless session ID to resume.",
        },
        permission_mode: {
          type: "string",
          description: "Optional permission preset (e.g. read-only, workspace-write).",
        },
        approval_policy: {
          type: "string",
          enum: ["never", "ask"],
          description: 'Approval policy for headless execution (defaults to "never").',
        },
        timeout_ms: {
          type: "number",
          description: "Execution timeout in milliseconds (default 180000).",
        },
      },
      required: ["task"],
    },
  },
  {
    name: "deepseek_status",
    description:
      "Check auto-detected DeepSeek Harness installation path, API key readiness, and recent worker statistics.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "deepseek_version",
    description: "Check the installed DeepSeek Harness (dsh) CLI version.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

function spawnDsh(dshInfo, args, { cwd, apiKeyValue } = {}) {
  const env = { ...process.env };
  if (apiKeyValue && !env.DEEPSEEK_API_KEY) {
    env.DEEPSEEK_API_KEY = apiKeyValue;
  }

  if (dshInfo.mode === "electron-node") {
    env.ELECTRON_RUN_AS_NODE = "1";
    return spawn(dshInfo.exePath, ["--expose-internals", dshInfo.cliJsPath, ...args], {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
  }

  return spawn(dshInfo.exePath, args, {
    cwd,
    env,
    shell: process.platform === "win32",
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
}

function runSimpleDsh(args, timeoutMs = 15000) {
  const dshInfo = locateDsh(DATA_DIR);
  if (!dshInfo.found) {
    return Promise.resolve({
      code: -1,
      stdout: "",
      stderr: "DeepSeek Harness not found. Set DSH_EXE or install DeepSeek Harness.",
    });
  }
  const keyInfo = resolveApiKey(DATA_DIR);
  return new Promise((resolve) => {
    const child = spawnDsh(dshInfo, args, { apiKeyValue: keyInfo.value });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: err.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout: stdout.trim(), stderr: stderr.trim() });
    });
    child.stdin.end();
  });
}

function runStreamingTask({ task, cwd, sessionId, permissionMode, approvalPolicy, timeoutMs }) {
  const dshInfo = locateDsh(DATA_DIR);
  const runId = `run-${Date.now()}`;
  const resolvedCwd = path.resolve(cwd || resolveDefaultCwd(DATA_DIR));

  store.startRun({ id: runId, task, cwd: resolvedCwd });

  if (!dshInfo.found) {
    const msg = "未找到 DeepSeek Harness 安装路径，请在右侧面板或环境变量 DSH_EXE 中指定路径。";
    store.finishRun({ ok: false, error: msg });
    return Promise.resolve({ ok: false, error: msg });
  }

  const keyInfo = resolveApiKey(DATA_DIR);
  const cliArgs = ["--profile", "headless", "--json"];
  if (sessionId) cliArgs.push("--session-id", String(sessionId));
  if (permissionMode) cliArgs.push("--permission-mode", String(permissionMode));
  cliArgs.push("--approval-policy", approvalPolicy === "ask" ? "ask" : "never");
  cliArgs.push("-");

  return new Promise((resolve) => {
    const child = spawnDsh(dshInfo, cliArgs, {
      cwd: resolvedCwd,
      apiKeyValue: keyInfo.value,
    });

    let stderr = "";
    let rawStdout = "";
    let accText = "";
    let accThinking = "";
    let finalText = "";
    let activeSessionId = sessionId || "";
    let timedOut = false;
    const totalUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      totalTokens: 0,
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    const outRl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    outRl.on("line", (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      rawStdout += `${trimmed}\n`;
      let ev;
      try {
        ev = JSON.parse(trimmed);
      } catch {
        accText += (accText ? "\n" : "") + trimmed;
        store.pushEvent("text", trimmed.slice(0, 140), { liveText: accText });
        return;
      }

      if (ev.type === "session") {
        activeSessionId = ev.sessionId || activeSessionId;
        store.pushEvent("session", `大肥鱼已进入工作区：${ev.cwd || resolvedCwd}`, {
          sessionId: activeSessionId,
          phase: "connected",
        });
      } else if (ev.type === "status") {
        const phase = ev.phase || "working";
        if (phase === "turn_start") {
          store.pushEvent("status", `开始第 ${ev.turn || 1} 轮思考...`, {
            phase: "thinking",
            turn: ev.turn || 1,
          });
        } else if (phase === "step_start") {
          store.pushEvent("status", `执行步骤 #${ev.step || 1}...`, {
            phase: "working",
            step: ev.step || 1,
          });
        } else if (phase === "step_end" && ev.usage) {
          totalUsage.inputTokens += Number(ev.usage.inputTokens || 0);
          totalUsage.outputTokens += Number(ev.usage.outputTokens || 0);
          totalUsage.cacheReadTokens += Number(ev.usage.cacheReadTokens || 0);
          totalUsage.totalTokens += Number(ev.usage.totalTokens || 0);
          store.pushEvent(
            "usage",
            `步骤 #${ev.step || 1} 完成（本步 ${ev.usage.totalTokens || 0} tok）`,
            { usage: { ...totalUsage } }
          );
        } else if (phase === "turn_end") {
          store.pushEvent("status", "本轮处理完成，准备交差...", { phase: "finishing" });
        }
      } else if (ev.type === "thinking" && ev.text) {
        accThinking += ev.text;
        store.pushEvent("thinking", `思考中：${ev.text.slice(0, 100)}`, {
          phase: "thinking",
          liveThinking: accThinking.slice(-1500),
        });
      } else if (ev.type === "text" && ev.text) {
        accText += ev.text;
        store.pushEvent("text", `输出中（已生成 ${accText.length} 字）`, {
          phase: "writing",
          liveText: accText.slice(-4000),
        });
      } else if (ev.type === "tool_call" || ev.type === "tool_use") {
        const toolName = ev.name || ev.tool || "tool";
        store.pushEvent("tool", `大肥鱼调用了工具：${toolName}`, { phase: "tool" });
      } else if (ev.type === "final") {
        activeSessionId = ev.sessionId || activeSessionId;
        if (typeof ev.text === "string" && ev.text) {
          finalText = ev.text;
        }
      }
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      const errMsg = err.message;
      store.finishRun({ ok: false, error: errMsg, sessionId: activeSessionId, usage: totalUsage });
      resolve({ ok: false, error: errMsg });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        const msg = `DeepSeek Harness timed out after ${timeoutMs}ms.`;
        store.finishRun({ ok: false, error: msg, sessionId: activeSessionId, usage: totalUsage });
        resolve({ ok: false, error: msg });
        return;
      }

      const output = (finalText || accText || "").trim();
      if (code !== 0) {
        const errMsg = [stderr.trim(), output || rawStdout.trim()].filter(Boolean).join("\n");
        store.finishRun({ ok: false, error: errMsg, sessionId: activeSessionId, usage: totalUsage });
        resolve({ ok: false, error: errMsg });
        return;
      }

      store.finishRun({
        ok: true,
        output: output || "(empty response)",
        sessionId: activeSessionId,
        usage: totalUsage,
      });
      resolve({
        ok: true,
        output: output || "(empty response)",
        sessionId: activeSessionId,
        usage: totalUsage,
      });
    });

    child.stdin.write(task);
    child.stdin.end();
  });
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}
function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}
function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleToolCall(name, args = {}) {
  if (name === "deepseek_version") {
    const res = await runSimpleDsh(["--version"], 15000);
    const text = res.code === 0 ? res.stdout || "(no output)" : `Error (${res.code}): ${res.stderr}`;
    return { content: [{ type: "text", text }], isError: res.code !== 0 };
  }

  if (name === "deepseek_status") {
    const dshInfo = locateDsh(DATA_DIR);
    const keyInfo = resolveApiKey(DATA_DIR);
    const current = store.load();
    const summary = {
      dshFound: dshInfo.found,
      dshPath: dshInfo.exePath || null,
      dshSource: dshInfo.source,
      apiKeyConfigured: keyInfo.configured,
      apiKeySource: keyInfo.source,
      defaultCwd: resolveDefaultCwd(DATA_DIR),
      monitorStatus: current.status,
      stats: current.stats,
    };
    return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }], isError: false };
  }

  if (name === "deepseek_run") {
    const task = typeof args.task === "string" ? args.task : "";
    if (!task.trim()) {
      return { content: [{ type: "text", text: "Missing required parameter: task" }], isError: true };
    }
    const timeoutMs = typeof args.timeout_ms === "number" && args.timeout_ms > 0 ? args.timeout_ms : 180000;
    const res = await runStreamingTask({
      task,
      cwd: args.cwd,
      sessionId: args.session_id,
      permissionMode: args.permission_mode,
      approvalPolicy: args.approval_policy,
      timeoutMs,
    });
    if (!res.ok) {
      return { content: [{ type: "text", text: res.error }], isError: true };
    }
    return { content: [{ type: "text", text: res.output }], isError: false };
  }

  return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === "notifications/initialized" || id === undefined) return;

  try {
    if (method === "initialize") {
      sendResult(id, {
        protocolVersion: params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      });
    } else if (method === "ping") {
      sendResult(id, {});
    } else if (method === "tools/list") {
      sendResult(id, { tools: TOOLS });
    } else if (method === "tools/call") {
      const result = await handleToolCall(params?.name, params?.arguments);
      sendResult(id, result);
    } else {
      sendError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    sendError(id, -32603, err instanceof Error ? err.message : String(err));
  }
});
