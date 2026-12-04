import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8").replace(/^\uFEFF/, ""));
const makeTempDir = (prefix) => mkdtempSync(path.join(os.tmpdir(), prefix));
const importLocal = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
// Check 1: plugin, MCP, and sidecar manifests.
{
  const plugin = readJson("plugin.json");
  const mcp = readJson("mcp_config.json");
  const sidecar = readJson("sidecars/monitor/sidecar.json");
  assert.equal(typeof plugin.name, "string");
  assert.ok(plugin.name.length > 0, "plugin.json must contain a name");
  assert.ok(mcp.mcpServers?.["deepseek-harness"], "missing deepseek-harness MCP server");
  assert.equal(sidecar.has_web_ui, true);
}

// Check 2: BOM config loading and monitor state transitions.
{
  const dir = makeTempDir("dsh-smoke-config-");
  try {
    const config = { marker: "bom-ok", apiKey: "smoke-key" };
    writeFileSync(path.join(dir, "config.json"), `\uFEFF${JSON.stringify(config)}`, "utf8");

    const { loadPluginConfig } = await importLocal("mcp/dsh-locate.mjs");
    assert.deepEqual(loadPluginConfig(dir), config);

    const { MonitorStateStore } = await importLocal("mcp/state-store.mjs");
    const store = new MonitorStateStore(dir);
    store.startRun({ id: "smoke-run", task: "smoke test", cwd: dir });
    assert.equal(store.state.status, "running");
    assert.equal(store.state.currentRun.id, "smoke-run");

    store.pushEvent("status", "checkpoint", { phase: "working", step: 1 });
    assert.equal(store.state.currentRun.phase, "working");
    assert.equal(store.state.currentRun.step, 1);

    store.finishRun({
      ok: true,
      output: "ok",
      sessionId: "smoke-session",
      usage: { totalTokens: 5 },
    });
    assert.equal(store.state.status, "done");
    assert.equal(store.state.stats.successRuns, 1);
    assert.equal(store.state.history[0]?.status, "done");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Check 3: JSON-RPC handshake, tool discovery, and deepseek_status.
async function checkMcpServer() {
  const dir = makeTempDir("dsh-smoke-rpc-");
  const serverPath = path.join(ROOT, "mcp", "server.mjs");
  const child = spawn(process.execPath, [serverPath, `--data-dir=${dir}`], {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  const pending = new Map();
  let nextId = 1;
  let buffer = "";
  let stderr = "";

  const rejectPending = (error) => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    pending.clear();
  };

  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let newline;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      const entry = pending.get(message.id);
      if (!entry) continue;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
      else entry.resolve(message.result);
    }
  });
  child.on("error", rejectPending);
  child.on("close", (code) => rejectPending(new Error(`server exited ${code}: ${stderr.trim()}`)));

  const rpc = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`timeout waiting for ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timer, method });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });

  try {
    const init = await rpc("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "smoke-test", version: "1.0.0" },
    });
    assert.equal(init.serverInfo.name, "antigravity-deepseek-harness");

    const list = await rpc("tools/list", {});
    const names = list.tools.map((tool) => tool.name);
    for (const name of ["deepseek_run", "deepseek_status", "deepseek_version"]) {
      assert.ok(names.includes(name), `missing tool: ${name}`);
    }

    const status = await rpc("tools/call", { name: "deepseek_status", arguments: {} });
    assert.notEqual(status.isError, true, "deepseek_status returned an error");
    assert.ok(Array.isArray(status.content) && status.content.length > 0);
  } finally {
    child.kill();
    await new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      const timer = setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 2000);
      child.once("close", () => { clearTimeout(timer); resolve(); });
    });
    rmSync(dir, { recursive: true, force: true });
  }
}

await checkMcpServer();
console.log("ALL SMOKE TESTS PASSED");
